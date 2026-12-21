// Reading media facts with ffprobe and checking finished files.
import {runSync, tail} from './process.mjs';
import {ToolError} from './validation.mjs';

/**
 * @typedef {object} Stream
 * @property {'video' | 'audio' | 'subtitle' | 'data' | string} codec_type
 * @property {string} [codec_name]
 * @property {number} [width]
 * @property {number} [height]
 * @property {string} [r_frame_rate]
 * @property {string} [avg_frame_rate]
 * @property {string} [duration]
 * @property {string} [nb_frames]
 * @property {{attached_pic?: number}} [disposition]
 */
/**
 * @typedef {object} MediaInfo
 * @property {Stream[]} streams
 * @property {number | null} duration seconds, from the container or the longest stream
 * @property {string} formatName
 */

/**
 * Reads streams and duration of a media file.
 * @param {string} file
 * @param {{runner?: typeof runSync}} [options]
 * @returns {MediaInfo}
 */
export function probe(file, {runner = runSync} = {}) {
  const r = runner('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration,format_name:stream=index,codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,duration,nb_frames:stream_disposition=attached_pic',
    '-of',
    'json',
    file,
  ]);
  if (!r.ok) throw new ToolError(`Cannot read ${file}: ${r.problem}${r.stderr ? '\n' + tail(r.stderr, 4) : ''}`);
  return parseProbe(r.stdout, file);
}

/**
 * @param {string} json ffprobe's JSON output
 * @param {string} file for error messages
 * @returns {MediaInfo}
 */
export function parseProbe(json, file) {
  /** @type {any} */
  let d;
  try {
    d = JSON.parse(json);
  } catch {
    throw new ToolError(`ffprobe gave unreadable output for ${file}.`);
  }
  /** @type {Stream[]} */
  const streams = Array.isArray(d.streams) ? d.streams : [];
  const fmt = Number(d.format?.duration);
  const longest = Math.max(0, ...streams.map((s) => Number(s.duration)).filter(Number.isFinite));
  const duration = Number.isFinite(fmt) && fmt > 0 ? fmt : longest > 0 ? longest : null;
  return {streams, duration, formatName: String(d.format?.format_name ?? '')};
}

/** @param {MediaInfo} info */
export const videoStreams = (info) => info.streams.filter((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
/** @param {MediaInfo} info */
export const audioStreams = (info) => info.streams.filter((s) => s.codec_type === 'audio');

/** "30000/1001" → 29.97…; null for 0/0 or nonsense. @param {string | undefined} rate */
export function parseRate(rate) {
  if (!rate) return null;
  const [a, b = '1'] = rate.split('/');
  const n = Number(a) / Number(b);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Checks a finished video against what was asked for. Returns a list of problems (empty = good).
 * Durations may differ by `tolerance` seconds, because containers and AAC audio round to packets.
 * @param {MediaInfo} info
 * @param {{width?: number, height?: number, fps?: number, duration?: number, audio?: boolean, tolerance?: number}} expect
 * @returns {string[]}
 */
export function checkVideo(info, expect) {
  const problems = [];
  const v = videoStreams(info)[0];
  if (!v) return ['it has no video stream'];
  if (expect.width !== undefined && v.width !== expect.width) problems.push(`width is ${v.width}, expected ${expect.width}`);
  if (expect.height !== undefined && v.height !== expect.height) problems.push(`height is ${v.height}, expected ${expect.height}`);
  if (expect.fps !== undefined) {
    const got = parseRate(v.avg_frame_rate) ?? parseRate(v.r_frame_rate);
    if (got === null || Math.abs(got - expect.fps) > 0.01) problems.push(`frame rate is ${got ?? 'unknown'}, expected ${expect.fps}`);
  }
  if (expect.duration !== undefined) {
    const tol = expect.tolerance ?? 0.1;
    const vd = Number(v.duration);
    const d = Number.isFinite(vd) && vd > 0 ? vd : info.duration;
    if (d === null || Math.abs(d - expect.duration) > tol)
      problems.push(`video lasts ${d === null ? 'an unknown time' : d.toFixed(3) + ' s'}, expected ${expect.duration.toFixed(3)} s (±${tol} s)`);
  }
  const hasAudio = audioStreams(info).length > 0;
  if (expect.audio === true && !hasAudio) problems.push('it has no audio stream');
  if (expect.audio === false && hasAudio) problems.push('it has an unexpected audio stream');
  if (expect.audio && expect.duration !== undefined) {
    const a = Number(audioStreams(info)[0]?.duration);
    const tol = (expect.tolerance ?? 0.1) + 0.05;
    if (Number.isFinite(a) && Math.abs(a - expect.duration) > tol) problems.push(`audio lasts ${a.toFixed(3)} s, expected ${expect.duration.toFixed(3)} s`);
  }
  return problems;
}

/**
 * Which filters and encoders this FFmpeg has. Throws a ToolError if FFmpeg cannot run.
 * @param {{runner?: typeof runSync}} [options]
 * @returns {{filters: Set<string>, encoders: Set<string>}}
 */
export function ffmpegCapabilities({runner = runSync} = {}) {
  const f = runner('ffmpeg', ['-hide_banner', '-filters']);
  if (!f.ok) throw new ToolError(f.problem ?? 'FFmpeg failed.', {hint: 'Run npm run doctor.'});
  const e = runner('ffmpeg', ['-hide_banner', '-encoders']);
  if (!e.ok) throw new ToolError(e.problem ?? 'FFmpeg failed.', {hint: 'Run npm run doctor.'});
  return {filters: listNames(f.stdout), encoders: listNames(e.stdout)};
}

/** Names from the table that `ffmpeg -filters` / `-encoders` print: "flags name …". @param {string} text */
export function listNames(text) {
  const names = new Set();
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*[A-Z.|]{2,8}\s+([A-Za-z0-9_]+)\s/);
    if (m) names.add(m[1]);
  }
  return names;
}
