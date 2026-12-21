// Joining rendered units into the finished film: the units are put end to end without re-cutting (FFmpeg's
// concat demuxer reads each file whole), the sounds are placed on the absolute timeline from their original
// files, and the result is encoded once. Pure: builds the arguments; joinUnits runs them.
import fs from 'node:fs';
import path from 'node:path';
import type {H264Encoder} from '../config/engine.ts';
import {ToolError} from '../core/errors.ts';
import {sha256File} from '../core/hash.ts';
import {discard, publish, stagingPath} from '../files/output.ts';
import {QUICK_MS, run, runSync, tail} from '../process/run.ts';
import {encoderArgs} from './encoders.ts';
import {checkVideo, type Probe, probe, videoStreams} from './probe.ts';

export const SAMPLE_RATE = 48000;
/** Raise when the joining command changes what it produces, so films joined before are joined again. */
export const JOIN_VERSION = 1;

/** What makes the final film besides its inputs: this code's join version and the FFmpeg build. */
export function joinIdentity(): string {
  const r = runSync('ffmpeg', ['-version'], {timeoutMs: QUICK_MS});
  return `join ${JOIN_VERSION}; ${r.ok ? (r.stdout.split('\n')[0] ?? '') : 'ffmpeg unknown'}`;
}

export type JoinSound = {
  file: string;
  /** Frames on the film's timeline: [startFrame, endFrame). */
  startFrame: number;
  endFrame: number;
  trimStartFrames: number;
  gain: number;
  fadeInFrames: number;
  fadeOutFrames: number;
};

export type JoinPlan = {args: string[]; listText: string; filter: string[]};

/** A frame number as a sample number at 48 kHz (exact for every frame rate that divides 48000). */
export const frameToSample = (frame: number, fps: number): number => Math.round((frame * SAMPLE_RATE) / fps);

/** One line of a concat list. Single quotes inside the path are escaped as the concat demuxer expects. */
export const concatLine = (file: string): string => `file '${file.replaceAll("'", "'\\''")}'`;

export function planJoin(o: {
  units: string[];
  listFile: string;
  fps: number;
  totalFrames: number;
  sounds: JoinSound[];
  preset: string;
  crf: number;
  /** libx264 unless another encoder was chosen (encoders.ts). */
  encoder?: H264Encoder;
  output: string;
}): JoinPlan {
  const video = encoderArgs(o.encoder ?? 'libx264', {preset: o.preset, crf: o.crf});
  if (!o.units.length) throw new Error('planJoin: no units');
  const total = frameToSample(o.totalFrames, o.fps);
  const filter: string[] = [];
  const inputs: string[] = ['-f', 'concat', '-safe', '0', '-i', o.listFile];
  o.sounds.forEach((s, i) => {
    inputs.push('-i', s.file);
    const k = i + 1;
    const start = frameToSample(s.startFrame, o.fps);
    const length = frameToSample(s.endFrame, o.fps) - start;
    const trim = frameToSample(s.trimStartFrames, o.fps);
    const fades = [
      s.fadeInFrames ? `afade=t=in:start_sample=0:nb_samples=${frameToSample(s.fadeInFrames, o.fps)}` : '',
      s.fadeOutFrames ? `afade=t=out:start_sample=${length - frameToSample(s.fadeOutFrames, o.fps)}:nb_samples=${frameToSample(s.fadeOutFrames, o.fps)}` : '',
    ].filter(Boolean);
    filter.push(
      [
        `[${k}:a]aresample=${SAMPLE_RATE},aformat=sample_fmts=fltp:channel_layouts=stereo`,
        `atrim=start_sample=${trim}:end_sample=${trim + length}`,
        'asetpts=N/SR/TB',
        // A source shorter than its cue ends early: pad with silence to the cue's length.
        `apad=whole_len=${length}`,
        ...fades,
        `volume=${s.gain}`,
        `adelay=delays=${start}S:all=1`,
        `apad=whole_len=${total}`,
        `atrim=end_sample=${total}[s${i}]`,
      ].join(','),
    );
  });
  let audio: string | null = o.sounds.length ? '[s0]' : null;
  if (o.sounds.length > 1) {
    filter.push(`${o.sounds.map((_, i) => `[s${i}]`).join('')}amix=inputs=${o.sounds.length}:normalize=0:dropout_transition=0[aout]`);
    audio = '[aout]';
  }
  const args = [
    '-v',
    'error',
    '-nostdin',
    '-y',
    ...video.before,
    ...inputs,
    ...(filter.length ? ['-filter_complex', filter.join(';')] : []),
    '-map',
    '0:v:0',
    ...(audio ? ['-map', audio, '-c:a', 'aac', '-b:a', '256k', '-ar', String(SAMPLE_RATE)] : []),
    '-frames:v',
    String(o.totalFrames),
    ...(video.filter ? ['-vf', video.filter] : []),
    ...video.codec,
    '-movflags',
    '+faststart',
    o.output,
  ];
  return {args, listText: `${o.units.map(concatLine).join('\n')}\n`, filter};
}

/** The number of video frames in a file, read from its stream (nb_frames). */
export function frameCount(info: ReturnType<Probe>): number | null {
  const n = Number(videoStreams(info)[0]?.nb_frames);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Joins the units and sounds into `output`. The film is written to a temporary file and replaces the old
 * one only after ffprobe confirms its size, frame rate, exact frame count and sound. Returns the time taken.
 */
export async function joinUnits(o: {
  units: string[];
  workDir: string;
  fps: number;
  totalFrames: number;
  width: number;
  height: number;
  sounds: JoinSound[];
  preset: string;
  crf: number;
  encoder?: H264Encoder;
  output: string;
  probe?: Probe;
}): Promise<{ms: number; sha256: string}> {
  const t0 = Date.now();
  const p = o.probe ?? probe;
  fs.mkdirSync(path.dirname(o.output), {recursive: true});
  const tmp = stagingPath(o.output);
  const listFile = path.join(o.workDir, 'units.txt');
  let sha = '';
  try {
    const plan = planJoin({...o, listFile, output: tmp});
    fs.writeFileSync(listFile, plan.listText);
    const r = await run('ffmpeg', plan.args);
    if (!r.ok) throw new ToolError(`Joining the film failed: ${r.problem}\n${tail(r.stderr)}`);
    const info = p(tmp);
    const problems = checkVideo(info, {
      width: o.width,
      height: o.height,
      fps: o.fps,
      duration: o.totalFrames / o.fps,
      audio: o.sounds.length > 0,
      tolerance: 1.5 / o.fps,
    });
    // Players expect H.264 in 4:2:0; a hardware encoder must give the same kind of file as libx264.
    const v = videoStreams(info)[0];
    if (v && (v.codec_name !== 'h264' || v.pix_fmt !== 'yuv420p'))
      problems.push(`its video is ${v.codec_name ?? '?'} ${v.pix_fmt ?? '?'} instead of h264 yuv420p (encoder ${o.encoder ?? 'libx264'})`);
    const frames = frameCount(info);
    if (frames !== o.totalFrames) problems.push(`it has ${frames ?? 'an unknown number of'} frames instead of ${o.totalFrames}`);
    if (problems.length) throw new ToolError(`The joined film is not right: ${problems.join('; ')}. The previous film was left as it was.`);
    // The checksum of the file that was verified, taken before it is published under its final name.
    sha = (await sha256File(tmp)).sha256;
    publish(tmp, o.output);
  } finally {
    discard(tmp);
  }
  return {ms: Date.now() - t0, sha256: sha};
}
