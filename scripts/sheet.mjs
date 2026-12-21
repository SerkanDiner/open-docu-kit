// Contact sheet, to check a film without watching it: node scripts/sheet.mjs video.mp4 [every=2] [columns=5]
// Writes video-sheet.jpg next to the video.
import fs from 'node:fs';
import path from 'node:path';
import {runCli} from './lib/cli.mjs';
import {probe, videoStreams} from './lib/media.mjs';
import {discard, publish, stagingPath} from './lib/output.mjs';
import {canonical} from './lib/paths.mjs';
import {runSync, tail} from './lib/process.mjs';
import {parseNumber, ToolError} from './lib/validation.mjs';

const USAGE = 'Usage: npm run sheet -- video.mp4 [seconds between frames, default 2] [columns, default 5]';

/**
 * How many frames FFmpeg's fps=1/every filter takes from a video of `duration` seconds. It rounds
 * timestamps to the nearest output frame, so this is round(duration / every), at least 1.
 * @param {number} duration
 * @param {number} every
 */
const sheetFrames = (duration, every) => Math.max(1, Math.round(duration / every));

/** @param {string} video */
const sheetPath = (video) => video.replace(/\.\w+$/, '') + '-sheet.jpg';

runCli(() => {
  const [v, everyText = '2', colsText = '5', extra] = process.argv.slice(2);
  if (!v || extra !== undefined) throw new ToolError(USAGE);
  if (!fs.existsSync(v) || !fs.statSync(v).isFile()) throw new ToolError(`${v} does not exist.`);
  const every = parseNumber(everyText, 'Seconds between frames', {positive: true, max: 3600});
  const cols = parseNumber(colsText, 'Columns', {integer: true, min: 1, max: 50});

  const info = probe(v);
  if (videoStreams(info).length === 0) throw new ToolError(`${v} has no picture (no video stream).`);
  if (info.duration === null) throw new ToolError(`Cannot tell how long ${v} is.`);
  const n = sheetFrames(info.duration, every);
  const out = sheetPath(v);
  if (canonical(out) === canonical(v)) throw new ToolError(`The sheet would overwrite ${v}. Rename the video.`);

  const tmp = stagingPath(path.resolve(out));
  try {
    const r = runSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-nostdin',
      '-i',
      v,
      '-vf',
      `fps=1/${every},scale=384:-2,tile=${cols}x${Math.ceil(n / cols)}`,
      '-frames:v',
      '1',
      '-q:v',
      '3',
      tmp,
    ]);
    if (!r.ok) throw new ToolError(`Making the contact sheet failed: ${r.problem}${r.stderr ? '\n' + tail(r.stderr, 6) : ''}`);
    if (!fs.existsSync(tmp) || fs.statSync(tmp).size === 0) throw new ToolError('FFmpeg made no contact sheet.');
    publish(tmp, path.resolve(out));
  } finally {
    discard(tmp);
  }
  console.log(out, `(${n} frame${n === 1 ? '' : 's'}, one every ${every} s)`);
});
