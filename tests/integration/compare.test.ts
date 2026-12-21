// The frame comparison used to check real renders (src/ffmpeg/compare.ts). It allows the measured noise of
// repeated renders and nothing more: each test below makes one kind of real mistake and expects a failure.
// Clips are 60 frames of FFmpeg's moving test pattern (with a frame counter), written as ProRes like units.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {afterAll, beforeAll, describe, test} from 'vitest';
import {compareVideos, parseMeasures, RENDER_TOLERANCE} from '../../src/ffmpeg/compare.ts';
import {ffmpegSkip} from '../helpers.ts';

const N = 60;
let dir = '';

/** Writes N frames of the test pattern through `filter` (applied after the pattern) to NAME.mov. */
function clip(name: string, filter = 'null', {size = '320x180', rate = 30, frames = N} = {}): string {
  const out = path.join(dir, `${name}.mov`);
  const r = spawnSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      `testsrc2=size=${size}:rate=${rate}`,
      '-vf',
      filter,
      '-frames:v',
      String(frames),
      '-c:v',
      'prores_ks',
      '-profile:v',
      '0',
      out,
    ],
    {encoding: 'utf8'},
  );
  if (r.status !== 0) throw new Error(r.stderr);
  return out;
}

/** shuffleframes mapping for N frames: the identity, with `changes` applied (index → source frame). */
const mapping = (changes: Record<number, number>) => Array.from({length: N}, (_, i) => changes[i] ?? i).join(' ');

describe.skipIf(ffmpegSkip)('comparing renders within the measured tolerance', () => {
  let base = '';
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docu-compare-'));
    base = clip('base');
  });
  afterAll(() => fs.rmSync(dir, {recursive: true, force: true}));

  test('the same frames pass', () => {
    const c = compareVideos({file: base}, {file: clip('same')});
    assert.equal(c.ok, true, c.problems.join('; '));
    assert.equal(c.framesA, N);
  });

  test('a faint local difference, like render noise, passes', () => {
    // 5 % of white over a 4x4 block on every frame: about what repeated real renders differ by.
    const c = compareVideos({file: base}, {file: clip('faint', 'drawbox=x=100:y=60:w=4:h=4:color=white@0.05:t=fill')});
    assert.equal(c.ok, true, c.problems.join('; '));
    assert.ok(c.differing.length > 0, 'the change must be measured, not invisible');
  });

  test('the same frames split in two files and joined pass, so units can be checked against the whole', () => {
    const first = clip('first', 'trim=end_frame=25,setpts=PTS-STARTPTS', {frames: 25});
    const second = clip('second', 'trim=start_frame=25,setpts=PTS-STARTPTS', {frames: N - 25});
    const c = compareVideos({file: base}, {files: [first, second]});
    assert.equal(c.ok, true, c.problems.join('; '));
  });

  const failures: [string, () => ReturnType<typeof compareVideos>, RegExp][] = [
    ['a missing frame', () => compareVideos({file: base}, {file: clip('missing', `select='not(eq(n\\,30))'`, {frames: N - 1})}), /60 frames against 59/],
    ['an extra frame', () => compareVideos({file: base}, {file: clip('extra', 'null', {frames: N + 1})}), /60 frames against 61/],
    [
      'a duplicated frame in place of the next',
      () => compareVideos({file: base}, {file: clip('dup', `shuffleframes=${mapping({21: 20})}`)}),
      /1 frame\(s\) differ.*first: 21 /,
    ],
    [
      'two frames in the wrong order',
      () => compareVideos({file: base}, {file: clip('swap', `shuffleframes=${mapping({30: 31, 31: 30})}`)}),
      /2 frame\(s\) differ.*first: 30 /,
    ],
    [
      'the whole clip one frame late',
      () =>
        compareVideos({file: base}, {file: clip('late', `shuffleframes=${mapping(Object.fromEntries(Array.from({length: N - 1}, (_, i) => [i + 1, i])))}`)}),
      /59 frame\(s\) differ/,
    ],
    [
      'a wrong cut: 5 frames of another scene',
      () => compareVideos({file: base}, {file: clip('cut', `drawbox=c=red:t=fill:enable='between(n,40,44)'`)}),
      /5 frame\(s\) differ.*first: 40 /,
    ],
    ['a colour shift of 3 %', () => compareVideos({file: base}, {file: clip('colour', 'eq=brightness=0.03')}), /60 frame\(s\) differ/],
    ['the picture 2 pixels to the side', () => compareVideos({file: base}, {file: clip('moved', 'crop=318:180:0:0,pad=320:180:2:0')}), /60 frame\(s\) differ/],
    [
      'a small wrong patch of content',
      () => compareVideos({file: base}, {file: clip('patch', `drawbox=x=150:y=80:w=12:h=12:color=red:t=fill:enable='eq(n,10)'`)}),
      /1 frame\(s\) differ.*first: 10 /,
    ],
    ['another size', () => compareVideos({file: base}, {file: clip('size', 'null', {size: '322x180'})}), /size 320x180 against 322x180/],
    ['another frame rate', () => compareVideos({file: base}, {file: clip('rate', 'null', {rate: 25})}), /frame rate 30\/1 against 25\/1/],
  ];
  for (const [what, run, expected] of failures)
    test(`fails for ${what}`, () => {
      const c = run();
      assert.equal(c.ok, false, `${what} was accepted`);
      assert.match(c.problems.join('; '), expected);
    });
});

test('the measures are read per frame, and the largest plane difference counts', () => {
  const psnr = 'n:1 mse_avg:0.00 psnr_avg:inf\nn:2 mse_avg:0.30 psnr_avg:63.20\n';
  const stats =
    'frame:0 pts:0\nlavfi.signalstats.YMAX=0\nlavfi.signalstats.UMAX=0\nlavfi.signalstats.VMAX=0\n' +
    'frame:1 pts:1\nlavfi.signalstats.YMAX=10\nlavfi.signalstats.UMAX=256\nlavfi.signalstats.VMAX=3\n';
  const m = parseMeasures(psnr, stats, 1023);
  assert.deepEqual(m[0], {frame: 0, psnr: Number.POSITIVE_INFINITY, maxDiff: 0});
  assert.equal(m[1]?.psnr, 63.2);
  assert.equal(m[1]?.maxDiff, 256 / 1023);
  assert.ok((m[1]?.maxDiff ?? 0) > RENDER_TOLERANCE.maxDiff);
});
