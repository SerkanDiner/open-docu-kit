// T06–T10, T19: npm run assemble with real FFmpeg on synthetic media (test patterns, tones, silence).
// Checks actual streams and durations with ffprobe, not only that a file exists.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {ROOT, ffmpegSkip, makeMedia, partialFiles, probeFile, runScript, subtitleSkip, tmpDir, writeEdit} from '../helpers.mjs';

const SRT = '1\n00:00:00,200 --> 00:00:01,500\nOne true sentence.\n\n2\n00:00:01,700 --> 00:00:02,800\nAnd one picture.\n';

/** @param {string} dir @param {unknown} edit */
function assemble(dir, edit) {
  return runScript('assemble.mjs', [writeEdit(dir, edit)]);
}

/** @param {number} a @param {number} b @param {number} tol @param {string} what */
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);

test('T07 video-only film from a video clip and a picture: size, frame rate, length; no audio', {skip: ffmpegSkip}, (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'media/a.mp4'), 'video', {seconds: 2, size: '640x360'});
  makeMedia(path.join(d, 'media/p.png'), 'image', {size: '400x600'});
  const r = assemble(d, {
    width: 640,
    height: 360,
    fps: 25,
    clips: [
      {file: 'media/a.mp4', seconds: 1.5, from: 0.2},
      {file: 'media/p.png', seconds: 1, fadeIn: 0.2, fadeOut: 0.2},
    ],
  });
  assert.equal(r.status, 0, r.output);
  const p = probeFile(path.join(d, 'out/film.mp4'));
  assert.equal(p.video.width, 640);
  assert.equal(p.video.height, 360);
  assert.equal(p.video.avg_frame_rate, '25/1');
  assert.equal(Number(p.video.nb_frames), 63); // 2.5 s × 25 = 62.5 → round(2.5 × 25) = 63
  assert.equal(p.audio, undefined);
  assert.deepEqual(partialFiles(path.join(d, 'out')), []);
});

test('T08 voice, music, effect: one stereo AAC track of the right length, levelled', {skip: ffmpegSkip}, (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'a.mp4'), 'video+audio', {seconds: 3});
  makeMedia(path.join(d, 'voice.wav'), 'tone', {seconds: 1.5});
  makeMedia(path.join(d, 'music.wav'), 'tone', {seconds: 5});
  makeMedia(path.join(d, 'fx.wav'), 'silence', {seconds: 0.5});
  const r = assemble(d, {
    width: 320,
    height: 240,
    clips: [{file: 'a.mp4', seconds: 3}],
    voice: {file: 'voice.wav', at: 0.3},
    music: {file: 'music.wav', from: 1, volume: 0.6},
    effects: [{file: 'fx.wav', at: 2}],
    output: 'out/mix.mp4',
  });
  assert.equal(r.status, 0, r.output);
  const p = probeFile(path.join(d, 'out/mix.mp4'));
  assert.equal(p.audio.codec_type, 'audio');
  near(Number(p.audio.duration), 3, 0.1, 'audio length');
  near(Number(p.video.duration), 3, 1 / 30 + 1e-6, 'video length');
});

test('T09 short source: the last frame is held (≤ 2 s); fractional clip lengths add up without drift', {skip: ffmpegSkip}, (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'short.mp4'), 'video', {seconds: 1});
  const clips = [{file: 'short.mp4', seconds: 2.5}, ...Array(6).fill({file: 'short.mp4', seconds: 1 / 3 + 0.01})];
  const r = assemble(d, {width: 320, height: 240, clips});
  assert.equal(r.status, 0, r.output);
  assert.match(r.stderr, /1\.50 s too short; its last frame is held/);
  const p = probeFile(path.join(d, 'out/film.mp4'));
  // 2.5 + 6 × 0.34333 = 4.56 s → 137 frames (per-clip rounding would give 75 + 6 × 10 = 135).
  assert.equal(Number(p.video.nb_frames), 137);
  const tooShort = assemble(d, {width: 320, height: 240, clips: [{file: 'short.mp4', seconds: 3.5}]});
  assert.equal(tooShort.status, 1);
  assert.match(tooShort.stderr, /needs 3\.50 s but is 1\.00 s long; at most 2 s can be filled/);
});

test('T06 missing subtitles, a clip without picture, music without sound: clear failure, no FFmpeg run', {skip: ffmpegSkip}, (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'a.mp4'), 'video', {seconds: 2});
  makeMedia(path.join(d, 'tone.wav'), 'tone', {seconds: 2});
  let r = assemble(d, {clips: [{file: 'a.mp4', seconds: 1}], subtitles: 'missing.srt'});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Missing files:\n {2}missing\.srt {2}\(subtitles/);
  r = assemble(d, {clips: [{file: 'tone.wav', seconds: 1}], music: {file: 'a.mp4'}});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /tone\.wav has no picture/);
  assert.match(r.stderr, /a\.mp4 has no sound/);
  assert.equal(fs.existsSync(path.join(d, 'out')), false, 'nothing was written');
});

test('T02 bad edit file: non-zero exit, field named, before FFmpeg', {skip: ffmpegSkip}, (t) => {
  const d = tmpDir(t);
  const r = assemble(d, {clips: [{file: 'a.mp4', seconds: -2}], width: 641});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /clips\[0\]\.seconds must be greater than 0/);
  assert.match(r.stderr, /width must be even/);
  assert.equal(runScript('assemble.mjs', []).status, 1);
});

/**
 * Puts a fake "ffmpeg" first on PATH. Capability queries (-filters, -encoders) go to the real one;
 * an assembly run executes `body` (sh) with the output file as $OUT.
 * @param {string} dir @param {string} body
 */
function fakeFfmpeg(dir, body) {
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin, {recursive: true});
  fs.writeFileSync(
    path.join(bin, 'ffmpeg'),
    `#!/bin/sh\ncase "$*" in *-filters*|*-encoders*) exec "$REAL_FFMPEG" "$@";; esac\nfor a in "$@"; do OUT="$a"; done\n${body}\n`,
    {mode: 0o755},
  );
  return {PATH: bin + path.delimiter + process.env.PATH, REAL_FFMPEG: findOnPath('ffmpeg')};
}

const posixSkip = process.platform === 'win32' && 'uses a POSIX shell script as a fake FFmpeg';

test('T19 a failing FFmpeg run keeps the previous good film and removes its partial file', {skip: ffmpegSkip || posixSkip}, (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'a.mp4'), 'video', {seconds: 2});
  const edit = writeEdit(d, {width: 320, height: 240, clips: [{file: 'a.mp4', seconds: 1}]});
  assert.equal(runScript('assemble.mjs', [edit]).status, 0);
  const out = path.join(d, 'out/film.mp4');
  const good = fs.readFileSync(out);
  const env = fakeFfmpeg(d, 'printf half-written > "$OUT"; exit 1');
  const r = runScript('assemble.mjs', [edit], {env});
  assert.equal(r.status, 1, r.output);
  assert.match(r.stderr, /Assembly failed: ffmpeg exited with status 1\. The previous out\/film\.mp4|Assembly failed: ffmpeg exited with status 1/);
  assert.ok(fs.readFileSync(out).equals(good), 'previous film untouched');
  assert.deepEqual(partialFiles(path.join(d, 'out')), []);
});

test('T19 FFmpeg "succeeds" but the result is wrong: refused by the ffprobe check, old film kept', {skip: ffmpegSkip || posixSkip}, (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'a.mp4'), 'video', {seconds: 2});
  const wrong = makeMedia(path.join(d, 'wrong.mp4'), 'video', {seconds: 0.5, size: '160x120'});
  const edit = writeEdit(d, {width: 320, height: 240, clips: [{file: 'a.mp4', seconds: 1}]});
  fs.mkdirSync(path.join(d, 'out'));
  fs.writeFileSync(path.join(d, 'out/film.mp4'), 'previous');
  const r = runScript('assemble.mjs', [edit], {env: fakeFfmpeg(d, `cp "${wrong}" "$OUT"; exit 0`)});
  assert.equal(r.status, 1, r.output);
  assert.match(r.stderr, /the result is not right: width is 160, expected 320; height is 120, expected 240; video lasts 0\.500 s, expected 1\.000 s/);
  assert.equal(fs.readFileSync(path.join(d, 'out/film.mp4'), 'utf8'), 'previous');
  assert.deepEqual(partialFiles(path.join(d, 'out')), []);
});

test('T04 an FFmpeg killed by a signal is a failure, not a success', {skip: ffmpegSkip || posixSkip}, (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'a.mp4'), 'video', {seconds: 2});
  const r = runScript('assemble.mjs', [writeEdit(d, {width: 320, height: 240, clips: [{file: 'a.mp4', seconds: 1}]})], {env: fakeFfmpeg(d, 'kill -9 $$')});
  assert.equal(r.status, 1, r.output);
  assert.match(r.stderr, /ffmpeg was stopped by signal SIGKILL/);
  assert.doesNotMatch(r.stdout, /film\.mp4 .* s/);
  assert.equal(fs.existsSync(path.join(d, 'out/film.mp4')), false);
  assert.deepEqual(partialFiles(path.join(d, 'out')), []);
});

test('T19 Ctrl+C during assembly: FFmpeg is stopped, the temporary file removed, the old film kept', {skip: ffmpegSkip || posixSkip}, async (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'a.mp4'), 'video', {seconds: 2});
  fs.mkdirSync(path.join(d, 'out'));
  fs.writeFileSync(path.join(d, 'out/film.mp4'), 'previous');
  const edit = writeEdit(d, {width: 320, height: 240, clips: [{file: 'a.mp4', seconds: 1}]});
  const env = {...process.env, ...fakeFfmpeg(d, 'printf partial > "$OUT"; exec sleep 20')};
  const child = spawn(process.execPath, [path.join(ROOT, 'scripts/assemble.mjs'), edit], {env, stdio: ['ignore', 'pipe', 'pipe']});
  let stderr = '';
  child.stderr.on('data', (b) => (stderr += b));
  // Wait until FFmpeg has started writing, then interrupt only the Node process (as a terminal would, plus forwarding).
  for (let i = 0; i < 100 && partialFiles(path.join(d, 'out')).length === 0; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(partialFiles(path.join(d, 'out')).length, 1, 'FFmpeg started');
  const t0 = Date.now();
  child.kill('SIGINT');
  const code = await new Promise((r) => child.on('close', r));
  assert.equal(code, 130, 'the usual exit code for Ctrl+C');
  assert.ok(Date.now() - t0 < 5000, 'stopped promptly');
  assert.match(stderr, /ffmpeg was interrupted \(SIGINT\)/);
  assert.equal(fs.readFileSync(path.join(d, 'out/film.mp4'), 'utf8'), 'previous');
  assert.deepEqual(partialFiles(path.join(d, 'out')), []);
});

test('T04 FFmpeg missing from PATH is a failure with advice', {skip: ffmpegSkip || posixSkip}, (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'a.mp4'), 'video', {seconds: 2});
  const ffprobeOnly = path.join(d, 'bin');
  fs.mkdirSync(ffprobeOnly);
  fs.symlinkSync(findOnPath('ffprobe'), path.join(ffprobeOnly, 'ffprobe'));
  const r = runScript('assemble.mjs', [writeEdit(d, {width: 320, height: 240, clips: [{file: 'a.mp4', seconds: 1}]})], {env: {PATH: ffprobeOnly}});
  assert.equal(r.status, 1, r.output);
  assert.match(r.stderr, /ffmpeg was not found/);
});

/** @param {string} cmd */
function findOnPath(cmd) {
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    const f = path.join(dir, cmd);
    if (fs.existsSync(f)) return f;
  }
  return cmd;
}

test('subtitles without libass: refused before FFmpeg runs, with advice', {skip: ffmpegSkip || (!subtitleSkip && 'this FFmpeg has libass')}, (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'a.mp4'), 'video', {seconds: 2});
  fs.writeFileSync(path.join(d, 's.srt'), SRT);
  const r = assemble(d, {width: 320, height: 240, clips: [{file: 'a.mp4', seconds: 1}], subtitles: 's.srt'});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /built without libass/);
});

test('T10 subtitles from a file name with spaces, quotes, commas, colons and brackets', {skip: ffmpegSkip || subtitleSkip}, (t) => {
  const d = tmpDir(t, "docu test 'dir', [x]-");
  makeMedia(path.join(d, 'a.mp4'), 'video', {seconds: 3});
  const name = process.platform === 'win32' ? "voice, final [v2] 'ok'.srt" : "voice, final [v2]: 'ok'.srt";
  fs.writeFileSync(path.join(d, name), SRT);
  const r = assemble(d, {width: 320, height: 240, clips: [{file: 'a.mp4', seconds: 3}], subtitles: name});
  assert.equal(r.status, 0, r.output);
  const p = probeFile(path.join(d, 'out/film.mp4'));
  assert.equal(Number(p.video.nb_frames), 90);
});

test('T08 the starter demo edit assembles from synthetic stand-ins (music + subtitles)', {skip: ffmpegSkip || subtitleSkip}, (t) => {
  const d = tmpDir(t);
  makeMedia(path.join(d, 'out/main.mp4'), 'video', {seconds: 8, size: '1920x1080'});
  makeMedia(path.join(d, 'media/demo-music.wav'), 'tone', {seconds: 8});
  fs.copyFileSync(new URL('../../films/starter/script.srt', import.meta.url), path.join(d, 'script.srt'));
  fs.copyFileSync(new URL('../../films/starter/edit.json', import.meta.url), path.join(d, 'edit.json'));
  const r = runScript('assemble.mjs', [path.join(d, 'edit.json')]);
  assert.equal(r.status, 0, r.output);
  const p = probeFile(path.join(d, 'out/film.mp4'));
  assert.equal(p.video.width, 1920);
  assert.equal(Number(p.video.nb_frames), 240);
  near(Number(p.audio.duration), 8, 0.1, 'audio');
});

test('contact sheet: right grid, errors for bad input', {skip: ffmpegSkip}, (t) => {
  const d = tmpDir(t);
  const v = makeMedia(path.join(d, 'my film.mp4'), 'video', {seconds: 7.3});
  const r = runScript('sheet.mjs', [v, '1', '3']);
  assert.equal(r.status, 0, r.output);
  assert.match(r.stdout, /\(7 frames, one every 1 s\)/);
  const sheet = probeFile(path.join(d, 'my film-sheet.jpg'));
  assert.equal(sheet.video.width, 3 * 384);
  assert.equal(sheet.video.height, 3 * 288); // ceil(7 / 3) rows of 384×288
  assert.equal(runScript('sheet.mjs', [v, '0']).status, 1);
  assert.equal(runScript('sheet.mjs', [v, '2', '1.5']).status, 1);
  assert.equal(runScript('sheet.mjs', [path.join(d, 'none.mp4')]).status, 1);
  assert.deepEqual(partialFiles(d), []);
});
