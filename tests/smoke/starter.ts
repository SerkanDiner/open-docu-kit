// T17/T18 smoke test: real Remotion renders and a real assembly, checked with ffprobe. No accounts, no keys.
//   pnpm test:smoke          list all films, one second of the starter, placeholder stills, assemble, probe,
//                            and the JSON demo project (draft) rendered in units, again from the cache, and
//                            compared frame by frame with the whole composition
//   pnpm test:smoke --full   also the whole `pnpm demo` (8 s; about a minute on 8 cores)
// The first run downloads a headless Chrome (Remotion) unless CHROME_PATH is set.
// Every step has a time limit: a step still running then gets SIGTERM (Remotion closes its browser on it),
// and SIGKILL 10 s later, and fails with its last output, so a hang ends the run instead of stalling it.
import {spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {run} from '../../src/process/run.ts';
import {HAS_SUBTITLES, probeFile, ROOT} from '../helpers.ts';

const full = process.argv.includes('--full');
const requireSubs = process.env.REQUIRE_LIBASS === '1';
let failures = 0;
const results: {label: string; ok: boolean; secs: string}[] = [];

/** Runs one step with a time limit (seconds); a failure prints the reason and the last lines of output. */
async function step(label: string, cmd: string, args: string[], limitSeconds = 300, env: NodeJS.ProcessEnv = process.env) {
  const t0 = Date.now();
  const r = await run(cmd, args, {cwd: ROOT, env, timeoutMs: limitSeconds * 1000});
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${label} (${secs} s)`);
  if (!r.ok) {
    failures++;
    console.log(`     ${r.problem}`);
    console.log((r.stdout + r.stderr).trim().split('\n').slice(-15).join('\n'));
  }
  results.push({label, ok: r.ok, secs});
  return {...r, status: r.ok ? 0 : (r.status ?? 1)};
}

/** Browser processes running now (POSIX only; empty elsewhere): checked before and after for leftovers. */
const browsers = (): Set<string> => {
  if (process.platform === 'win32') return new Set();
  const r = spawnSync('ps', ['-A', '-o', 'pid=,command='], {encoding: 'utf8', timeout: 10_000});
  return new Set(
    (r.stdout ?? '')
      .split('\n')
      .filter((l) => /chrome-headless-shell|Chrome for Testing|chromium/i.test(l))
      .map((l) => l.trim().split(/\s+/)[0] ?? ''),
  );
};
const browsersBefore = browsers();
function check(label: string, ok: boolean, detail: string) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${detail}`);
  if (!ok) failures++;
}
const node = process.execPath;
const render = (...a: string[]) => [path.join(ROOT, 'scripts/render.mjs'), ...a];

// T18: every film bundles and lists its compositions
for (const [film, expect] of [
  ['starter', 'film 1920x1080 8.2 s'],
  ['apple-50', 'film 1080x1920 119.1 s'],
  ['yusuf', 'p1 1920x1080 72 s'],
] as const) {
  const r = await step(`render ${film} list`, node, render(film, 'list'));
  check(`${film} compositions`, r.stdout.includes(expect), r.stdout.trim().split('\n')[0] ?? '');
}

// T18: placeholder stills of the showcase films (photos are placeholders, so only "it draws" is checked)
await step('apple-50 placeholder still at 6 s', node, render('apple-50', 'still', 'film', '6'));
await step('yusuf placeholder still at 2 s', node, render('yusuf', 'still', 'film', '2'));

// T17: one second of the starter, then assembly with music (and subtitles where FFmpeg has libass)
await step('render starter vid film smoke 0 1', node, render('starter', 'vid', 'film', 'smoke', '0', '1'));
const piece = path.join(ROOT, 'films/starter/out/smoke.mp4');
if (fs.existsSync(piece)) {
  const p = probeFile(piece);
  check(
    'smoke piece',
    p.video.width === 1920 && p.video.height === 1080 && Number(p.video.nb_frames) === 30 && p.video.avg_frame_rate === '30/1' && !p.audio,
    `${p.video.width}x${p.video.height}, ${p.video.nb_frames} frames at ${p.video.avg_frame_rate}, audio: ${p.audio ? 'yes' : 'no'}`,
  );
}
await step('demo music', node, [path.join(ROOT, 'scripts/demo-music.mjs')]);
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
await step('assemble smoke edit', node, [path.join(ROOT, 'scripts/assemble.mjs'), path.join(dir, 'edit.json')]);
if (fs.existsSync(path.join(dir, 'film.mp4'))) {
  const p = probeFile(path.join(dir, 'film.mp4'));
  check(
    'assembled film',
    Number(p.video.nb_frames) === 30 && !!p.audio && Math.abs(Number(p.audio.duration) - 1) < 0.1,
    `${p.video.width}x${p.video.height}, ${p.video.nb_frames} frames, audio ${p.audio ? `${Number(p.audio.duration).toFixed(3)} s` : 'missing'}`,
  );
}
fs.rmSync(dir, {recursive: true, force: true});

// Phase 2: the project film declared in JSON, rendered in units (draft: half size), with its own state folder.
// Drawn and encoded on the CPU: the units-versus-whole check needs the back end its tolerance was measured on
// (GPU drawings are noisier; docs/phase-2.1-implementation-report.md). GPU-first rendering has its own step below.
const state = fs.mkdtempSync(path.join(os.tmpdir(), 'docu-state-'));
process.env.ODK_STATE_DIR = state;
const userAcceleration = process.env.ODK_ACCELERATION;
process.env.ODK_ACCELERATION = 'cpu';
const project = path.join(ROOT, 'films/declarative-demo/project.json');
const proj = (...a: string[]) => [path.join(ROOT, 'scripts/project.mjs'), ...a];
await step('demo music for the JSON demo', node, [path.join(ROOT, 'scripts/demo-music.mjs'), 'declarative-demo']);
await step('project validate', node, proj('validate', project));
const cold = await step('project render (draft)', node, proj('render', project, '--profile', 'draft', '--json'));
const draftFilm = path.join(ROOT, 'films/declarative-demo/out/declarative-demo.draft.mp4');
if (cold.status === 0 && fs.existsSync(draftFilm)) {
  const p = probeFile(draftFilm);
  check(
    'JSON demo film',
    Number(p.video.nb_frames) === 390 && p.video.width === 960 && p.video.height === 540 && p.video.avg_frame_rate === '30/1' && !!p.audio,
    `${p.video.width}x${p.video.height}, ${p.video.nb_frames} frames at ${p.video.avg_frame_rate}, audio: ${p.audio ? 'yes' : 'no'}`,
  );
  const warm = await step('project render again (draft, unchanged)', node, proj('render', project, '--profile', 'draft', '--json'));
  const w = warm.status === 0 ? (JSON.parse(warm.stdout) as {rendered: {units: number}; film: string}) : null;
  check('nothing rendered again', w?.rendered.units === 0 && w.film === 'unchanged', JSON.stringify(w && {rendered: w.rendered, film: w.film}));
  const same = await step('units equal the whole composition (draft, within the measured tolerance)', node, [
    path.join(ROOT, 'tests/smoke/project-whole.ts'),
    project,
    'draft',
  ]);
  console.log(`     ${same.stdout.trim()}`);
  if (process.platform !== 'win32') await interruptAndResume();
}
fs.rmSync(state, {recursive: true, force: true});
if (userAcceleration === undefined) delete process.env.ODK_ACCELERATION;
else process.env.ODK_ACCELERATION = userAcceleration;
await gpuFirst();

/**
 * The default, GPU-first engine (or what ODK_ACCELERATION asks for): the film must be complete whichever back
 * end drew it and whichever encoder made it, and the summary must say which. Where there is no GPU, this is
 * the CPU fallback being exercised.
 */
async function gpuFirst() {
  const own = fs.mkdtempSync(path.join(os.tmpdir(), 'docu-gpu-'));
  try {
    const env = {...process.env, ODK_STATE_DIR: own};
    const r = await step('project render (draft, default acceleration)', node, proj('render', project, '--profile', 'draft', '--json'), 300, env);
    type Accel = {render: {mode: string; drawnWith: Record<string, number>; renderer: string | null}; encode: {encoder: string}; fallbacks: string[]};
    const j = r.status === 0 ? (JSON.parse(r.stdout) as {acceleration: Accel}) : null;
    const film = path.join(ROOT, 'films/declarative-demo/out/declarative-demo.draft.mp4');
    const p = j && fs.existsSync(film) ? probeFile(film) : null;
    check(
      'film of the default engine',
      !!p && Number(p.video.nb_frames) === 390 && p.video.width === 960 && !!p.audio,
      j
        ? `drawn with ${JSON.stringify(j.acceleration.render.drawnWith)} (${j.acceleration.render.renderer}), encoded with ${j.acceleration.encode.encoder}${j.acceleration.fallbacks.length ? `; fallbacks: ${j.acceleration.fallbacks.join(' | ')}` : ''}`
        : 'no summary',
    );
  } finally {
    fs.rmSync(own, {recursive: true, force: true});
  }
}

/**
 * Ctrl+C during a real render, then --resume: the interrupted run must exit with 130 and record where it
 * stopped, and the resumed run must finish the film. POSIX only (a child cannot be sent SIGINT on Windows).
 */
async function interruptAndResume() {
  const t0 = Date.now();
  // Its own empty state folder: with the units of the render above in the cache, resume would only reuse them.
  const own = fs.mkdtempSync(path.join(os.tmpdir(), 'docu-resume-'));
  const env = {...process.env, ODK_STATE_DIR: own};
  try {
    await interruptThenResume(t0, env);
  } finally {
    fs.rmSync(own, {recursive: true, force: true});
  }
}

async function interruptThenResume(t0: number, env: NodeJS.ProcessEnv) {
  const child = spawn(node, proj('render', project, '--profile', 'draft'), {cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe']});
  let out = '';
  let sent = false;
  const collect = (d: Buffer) => {
    out += d.toString();
    // Interrupt once the second unit has started: the first is complete by then. Exactly once: a second
    // SIGINT means "stop now" to the pipeline.
    if (!sent && /chapter-one: rendering/.test(out)) {
      sent = true;
      setTimeout(() => child.kill('SIGINT'), 1500);
    }
  };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  const limit = setTimeout(() => child.kill('SIGKILL'), 300_000);
  const code = await new Promise<number | null>((resolve) => child.on('close', (c) => resolve(c)));
  clearTimeout(limit);
  const resumeId = out.match(/--resume (\S+)/)?.[1];
  check(
    'Ctrl+C during a real render',
    code === 130 && !!resumeId,
    `exit ${code}, resume hint ${resumeId ?? 'missing'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`,
  );
  if (!resumeId) return;
  const r = await step('project render --resume after Ctrl+C', node, proj('render', project, '--profile', 'draft', '--resume', resumeId, '--json'), 300, env);
  const j = r.status === 0 ? (JSON.parse(r.stdout) as {reused: {units: number}; rendered: {units: number}}) : null;
  check(
    'resume reused the finished unit',
    (j?.reused.units ?? 0) >= 1 && (j?.rendered.units ?? 0) >= 1,
    JSON.stringify(j && {reused: j.reused, rendered: j.rendered}),
  );
}

// Optional: the full demo, exactly as a user runs it
if (full) {
  await step('pnpm demo', process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['run', 'demo']);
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

await new Promise((r) => setTimeout(r, 1000));
const left = [...browsers()].filter((pid) => !browsersBefore.has(pid));
check('no browser processes left behind', left.length === 0, left.length ? `still running: ${left.join(', ')}` : 'none');

console.log(failures ? `\n${failures} smoke check(s) failed.` : `\nAll ${results.length} smoke steps passed.`);
process.exitCode = failures ? 1 : 0;
