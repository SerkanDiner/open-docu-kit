// Comparing two renders of the same frames, frame by frame, within a measured tolerance.
//
// Real renders are not bit-for-bit repeatable: two whole renders of the same composition, same settings and
// same machine, differed on up to 33 of 390 frames (docs/phase-2-implementation-report.md, "Rendering is not
// bit-repeatable"). So equality of hashes is the wrong test, and a tolerance is used instead. A frame passes
// when BOTH hold:
//   - PSNR (all planes) of at least 55 dB. Measured noise between repeated renders: never below 61.47 dB.
//   - the largest difference of any pixel in any plane is at most 20 % of the full range. Measured noise:
//     at most 10.1 % (103 of 1023), twice the 6.9 % first seen, so the limit keeps a margin of two.
// The largest difference is what catches real errors that a PSNR limit alone lets through: a frame one step
// late in a slow zoom or a slow fade scores 57-60 dB PSNR, close to the noise, but differs by 446-771 of 1023
// somewhere. With these limits a one-frame shift made 32 or more frames fail in every scene of the demo (the
// same as with a 12.5 % limit); a 50 dB PSNR limit alone would have passed it in two scenes. Frame counts, size and rate are compared exactly, never with a tolerance.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ToolError} from '../core/errors.ts';
import {type RunSync, runSync, tail} from '../process/run.ts';

export type Tolerance = {
  /** Lowest PSNR in dB (all planes) a frame may have. */
  minPsnr: number;
  /** Largest difference of one sample, as a fraction of the full range (0..1). */
  maxDiff: number;
};

/** Measured tolerance for repeated real renders of the same frames (see the top of this file). */
export const RENDER_TOLERANCE: Tolerance = {minPsnr: 55, maxDiff: 0.2};

/** A video file, or several played one after another (the concat demuxer), as the cached units of a film. */
export type VideoSource = {file: string} | {files: string[]};

export type FrameDifference = {frame: number; psnr: number; maxDiff: number};

export type Comparison = {
  ok: boolean;
  framesA: number;
  framesB: number;
  /** Frames that differ at all (PSNR below infinity), with their measures. */
  differing: FrameDifference[];
  /** Frames outside the tolerance. */
  failing: FrameDifference[];
  /** What is wrong, in words; empty when ok. */
  problems: string[];
};

type Stream = {width: number; height: number; rate: string};

const inputArgs = (s: VideoSource, dir: string, name: string): string[] => {
  // Absolute paths: the comparison runs FFmpeg inside `dir`.
  if ('file' in s) return ['-i', path.resolve(s.file)];
  const list = path.join(dir, `${name}.txt`);
  fs.writeFileSync(list, s.files.map((f) => `file '${path.resolve(f).replaceAll("'", "'\\''")}'`).join('\n'));
  return ['-f', 'concat', '-safe', '0', '-i', list];
};

/** Size, rate and exact number of frames of a source, counted by decoding (slow but exact). */
function describe(s: VideoSource, dir: string, name: string, runner: RunSync): Stream & {frames: number} {
  const r = runner('ffmpeg', ['-v', 'error', ...inputArgs(s, dir, name), '-map', '0:v:0', '-f', 'framemd5', '-'], {timeoutMs: 600_000});
  if (!r.ok) throw new ToolError(`Cannot decode ${name}: ${r.problem}\n${tail(r.stderr, 4)}`);
  const frames = r.stdout.split('\n').filter((l) => l && !l.startsWith('#')).length;
  const file = 'file' in s ? s.file : (s.files[0] ?? '');
  const p = runner('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'csv=p=0', file], {
    timeoutMs: 60_000,
  });
  if (!p.ok) throw new ToolError(`Cannot read ${file}: ${p.problem}`);
  const [width = '0', height = '0', rate = ''] = p.stdout.trim().split(',');
  return {width: Number(width), height: Number(height), rate, frames};
}

/** Parses the psnr filter's stats file and the signalstats metadata of the difference picture. */
export function parseMeasures(psnrLog: string, statsLog: string, depthMax: number): FrameDifference[] {
  const psnr = [...psnrLog.matchAll(/psnr_avg:(\S+)/g)].map((m) => (m[1] === 'inf' ? Number.POSITIVE_INFINITY : Number(m[1])));
  const maxima: number[] = [];
  for (const block of statsLog.split(/(?=frame:)/)) {
    const values = [...block.matchAll(/lavfi\.signalstats\.(?:YMAX|UMAX|VMAX)=(\S+)/g)].map((m) => Number(m[1]));
    if (values.length) maxima.push(Math.max(...values) / depthMax);
  }
  return psnr.map((p, i) => ({frame: i, psnr: p, maxDiff: maxima[i] ?? 0}));
}

/**
 * Compares `a` and `b` frame by frame. Size, frame rate and frame count must match exactly; every frame must
 * be within `tolerance`. Both are decoded to 10-bit 4:4:4 first so the measures mean the same for any input.
 */
export function compareVideos(
  a: VideoSource,
  b: VideoSource,
  tolerance: Tolerance = RENDER_TOLERANCE,
  {runner = runSync}: {runner?: RunSync} = {},
): Comparison {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'odk-compare-'));
  try {
    const da = describe(a, dir, 'a', runner);
    const db = describe(b, dir, 'b', runner);
    const problems: string[] = [];
    if (da.width !== db.width || da.height !== db.height) problems.push(`size ${da.width}x${da.height} against ${db.width}x${db.height}`);
    if (da.rate !== db.rate) problems.push(`frame rate ${da.rate} against ${db.rate}`);
    if (da.frames !== db.frames) problems.push(`${da.frames} frames against ${db.frames}`);
    if (problems.length) return {ok: false, framesA: da.frames, framesB: db.frames, differing: [], failing: [], problems};
    // Frames are paired by their number, not their time stamps (joined units are retimed by concat). FFmpeg
    // runs inside `dir` so the log names in the filter need no escaping (a Windows drive letter has a colon).
    const graph = [
      '[0:v]setpts=N/TB,format=yuv444p10le,split[a1][a2]',
      '[1:v]setpts=N/TB,format=yuv444p10le,split[b1][b2]',
      '[a1][b1]psnr=stats_file=psnr.log',
      '[a2][b2]blend=all_mode=difference,signalstats,metadata=print:file=stats.log',
    ].join(';');
    const args = ['-v', 'error', ...inputArgs(a, dir, 'a'), ...inputArgs(b, dir, 'b'), '-lavfi', graph, '-f', 'null', '-'];
    const r = runner('ffmpeg', args, {cwd: dir, timeoutMs: 1_200_000});
    if (!r.ok) throw new ToolError(`Comparing the videos failed: ${r.problem}\n${tail(r.stderr, 4)}`);
    const read = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8');
    const all = parseMeasures(read('psnr.log'), read('stats.log'), 1023);
    if (all.length !== da.frames) problems.push(`only ${all.length} of ${da.frames} frames could be compared`);
    const differing = all.filter((d) => d.psnr !== Number.POSITIVE_INFINITY);
    const failing = differing.filter((d) => d.psnr < tolerance.minPsnr || d.maxDiff > tolerance.maxDiff);
    if (failing.length) {
      const show = failing
        .slice(0, 5)
        .map((d) => `${d.frame} (${d.psnr.toFixed(1)} dB, ${(d.maxDiff * 100).toFixed(1)} %)`)
        .join(', ');
      problems.push(`${failing.length} frame(s) differ more than ${tolerance.minPsnr} dB / ${(tolerance.maxDiff * 100).toFixed(1)} % allows, first: ${show}`);
    }
    return {ok: problems.length === 0, framesA: da.frames, framesB: db.frames, differing, failing, problems};
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
}
