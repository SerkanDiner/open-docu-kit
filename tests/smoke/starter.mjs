// T17/T18 smoke test: real Remotion renders and a real assembly, checked with ffprobe. No accounts, no keys.
//   npm run test:smoke             list all films, one second of the starter, placeholder stills, assemble, probe
//   npm run test:smoke -- --full   also the whole `npm run demo` (8 s; about a minute on 8 cores)
// The first run downloads a headless Chrome (Remotion) unless CHROME_PATH is set.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {HAS_SUBTITLES, ROOT, probeFile} from '../helpers.mjs';

const full = process.argv.includes('--full');
const requireSubs = process.env.REQUIRE_LIBASS === '1';
let failures = 0;
const results = [];

/** @param {string} label @param {string} cmd @param {string[]} args */
function step(label, cmd, args) {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, {cwd: ROOT, encoding: 'utf8', env: process.env});
  const ok = r.status === 0;
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label} (${secs} s)`);
  if (!ok) {
    failures++;
    console.log((r.stdout + r.stderr).trim().split('\n').slice(-15).join('\n'));
  }
  results.push({label, ok, secs});
  return r;
}
/** @param {string} label @param {boolean} ok @param {string} detail */
function check(label, ok, detail) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${detail}`);
  if (!ok) failures++;
}
const node = process.execPath;
const render = (/** @type {string[]} */ ...a) => [path.join(ROOT, 'scripts/render.mjs'), ...a];

// T18: every film bundles and lists its compositions
for (const [film, expect] of /** @type {const} */ ([
  ['starter', 'film 1920x1080 8.2 s'],
  ['apple-50', 'film 1080x1920 119.1 s'],
  ['yusuf', 'p1 1920x1080 72 s'],
])) {
  const r = step(`render ${film} list`, node, render(film, 'list'));
  check(`${film} compositions`, r.stdout.includes(expect), r.stdout.trim().split('\n')[0] ?? '');
}

// T18: placeholder stills of the showcase films (photos are placeholders, so only "it draws" is checked)
step('apple-50 placeholder still at 6 s', node, render('apple-50', 'still', 'film', '6'));
step('yusuf placeholder still at 2 s', node, render('yusuf', 'still', 'film', '2'));

// T17: one second of the starter, then assembly with music (and subtitles where FFmpeg has libass)
step('render starter vid film smoke 0 1', node, render('starter', 'vid', 'film', 'smoke', '0', '1'));
const piece = path.join(ROOT, 'films/starter/out/smoke.mp4');
if (fs.existsSync(piece)) {
  const p = probeFile(piece);
  check(
    'smoke piece',
    p.video.width === 1920 && p.video.height === 1080 && Number(p.video.nb_frames) === 30 && p.video.avg_frame_rate === '30/1' && !p.audio,
    `${p.video.width}x${p.video.height}, ${p.video.nb_frames} frames at ${p.video.avg_frame_rate}, audio: ${p.audio ? 'yes' : 'no'}`,
  );
}
step('demo music', node, [path.join(ROOT, 'scripts/demo-music.mjs')]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docu-smoke-'));
const subs = HAS_SUBTITLES || requireSubs;
const srt = path.join(dir, 'script.srt');
fs.writeFileSync(srt, '1\n00:00:00,100 --> 00:00:00,900\nSmoke test.\n');
const edit = {
  width: 1920,
  height: 1080,
  fps: 30,
  clips: [{file: piece, seconds: 1}],
  music: {file: path.join(ROOT, 'films/starter/media/demo-music.wav'), volume: 0.8},
  ...(subs ? {subtitles: 'script.srt'} : {}),
  output: 'film.mp4',
};
fs.writeFileSync(path.join(dir, 'edit.json'), JSON.stringify(edit));
if (!subs) console.log('note: this FFmpeg has no libass, so the smoke assembly runs without subtitles');
step('assemble smoke edit', node, [path.join(ROOT, 'scripts/assemble.mjs'), path.join(dir, 'edit.json')]);
if (fs.existsSync(path.join(dir, 'film.mp4'))) {
  const p = probeFile(path.join(dir, 'film.mp4'));
  check(
    'assembled film',
    Number(p.video.nb_frames) === 30 && !!p.audio && Math.abs(Number(p.audio.duration) - 1) < 0.1,
    `${p.video.width}x${p.video.height}, ${p.video.nb_frames} frames, audio ${p.audio ? Number(p.audio.duration).toFixed(3) + ' s' : 'missing'}`,
  );
}
fs.rmSync(dir, {recursive: true, force: true});

// Optional: the full demo, exactly as a user runs it
if (full) {
  step('npm run demo', process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'demo']);
  const film = path.join(ROOT, 'films/starter/out/film.mp4');
  if (fs.existsSync(film)) {
    const p = probeFile(film);
    check(
      'demo film',
      Number(p.video.nb_frames) === 240 && !!p.audio && p.video.width === 1920,
      `${p.video.width}x${p.video.height}, ${p.video.nb_frames} frames, ${p.duration.toFixed(2)} s, audio ${p.audio ? 'yes' : 'no'}`,
    );
  }
}

console.log(failures ? `\n${failures} smoke check(s) failed.` : `\nAll ${results.length} smoke steps passed.`);
process.exitCode = failures ? 1 : 0;
