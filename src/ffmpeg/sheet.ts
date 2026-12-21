// Contact sheet: one picture with a grid of frames, to check a film without watching it.
import fs from 'node:fs';
import path from 'node:path';
import {canonical} from '../config/paths.ts';
import {ToolError} from '../core/errors.ts';
import {discard, publish, stagingPath} from '../files/output.ts';
import {runSync, tail} from '../process/run.ts';
import {probe, videoStreams} from './probe.ts';

/**
 * How many frames FFmpeg's fps=1/every filter takes from a video of `duration` seconds. It rounds
 * timestamps to the nearest output frame, so this is round(duration / every), at least 1.
 */
export const sheetFrames = (duration: number, every: number): number => Math.max(1, Math.round(duration / every));

/** video.mp4 → video-sheet.jpg */
export const sheetPath = (video: string): string => `${video.replace(/\.\w+$/, '')}-sheet.jpg`;

/** The FFmpeg arguments for a sheet of `frames` frames, one every `every` seconds, in `cols` columns. */
export const sheetArgs = (video: string, every: number, cols: number, frames: number, output: string): string[] => [
  '-v',
  'error',
  '-y',
  '-nostdin',
  '-i',
  video,
  '-vf',
  `fps=1/${every},scale=384:-2,tile=${cols}x${Math.ceil(frames / cols)}`,
  '-frames:v',
  '1',
  '-q:v',
  '3',
  output,
];

/** Writes the contact sheet next to the video. Returns its path (as given, relative or not) and the number of frames. */
export function makeSheet(video: string, every: number, cols: number): {output: string; frames: number} {
  if (!fs.existsSync(video) || !fs.statSync(video).isFile()) throw new ToolError(`${video} does not exist.`);
  const info = probe(video);
  if (videoStreams(info).length === 0) throw new ToolError(`${video} has no picture (no video stream).`);
  if (info.duration === null) throw new ToolError(`Cannot tell how long ${video} is.`);
  const frames = sheetFrames(info.duration, every);
  const output = sheetPath(video);
  if (canonical(output) === canonical(video)) throw new ToolError(`The sheet would overwrite ${video}. Rename the video.`);

  const tmp = stagingPath(path.resolve(output));
  try {
    // No time limit: the time grows with the video. Ctrl+C reaches FFmpeg directly (same process group).
    const r = runSync('ffmpeg', sheetArgs(video, every, cols, frames, tmp));
    if (!r.ok) throw new ToolError(`Making the contact sheet failed: ${r.problem}${r.stderr ? `\n${tail(r.stderr, 6)}` : ''}`);
    if (!fs.existsSync(tmp) || fs.statSync(tmp).size === 0) throw new ToolError('FFmpeg made no contact sheet.');
    publish(tmp, path.resolve(output));
  } finally {
    discard(tmp);
  }
  return {output, frames};
}
