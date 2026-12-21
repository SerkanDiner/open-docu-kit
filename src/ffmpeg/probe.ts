// Reading media facts with ffprobe, checking finished files, and asking FFmpeg what it can do.
import {ToolError} from '../core/errors.ts';
import {QUICK_MS, type RunSync, runSync, tail} from '../process/run.ts';

export type Stream = {
  codec_type: string;
  codec_name?: string;
  pix_fmt?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  avg_frame_rate?: string;
  duration?: string;
  nb_frames?: string;
  disposition?: {attached_pic?: number};
};

export type MediaInfo = {
  streams: Stream[];
  /** seconds, from the container or the longest stream */
  duration: number | null;
  formatName: string;
};

export type Probe = (file: string) => MediaInfo;

export type VideoExpectation = {width?: number; height?: number; fps?: number; duration?: number; audio?: boolean; tolerance?: number};

/** The ffprobe arguments that `probe` uses. */
export const probeArgs = (file: string): string[] => [
  '-v',
  'error',
  '-show_entries',
  'format=duration,format_name:stream=index,codec_type,codec_name,pix_fmt,width,height,r_frame_rate,avg_frame_rate,duration,nb_frames:stream_disposition=attached_pic',
  '-of',
  'json',
  file,
];

/** Reads streams and duration of a media file. */
export function probe(file: string, {runner = runSync}: {runner?: RunSync} = {}): MediaInfo {
  const r = runner('ffprobe', probeArgs(file), {timeoutMs: 4 * QUICK_MS});
  if (!r.ok) throw new ToolError(`Cannot read ${file}: ${r.problem}${r.stderr ? `\n${tail(r.stderr, 4)}` : ''}`);
  return parseProbe(r.stdout, file);
}

/** Interprets ffprobe's JSON output. `file` is only for error messages. */
export function parseProbe(json: string, file: string): MediaInfo {
  let d: unknown;
  try {
    d = JSON.parse(json);
  } catch {
    throw new ToolError(`ffprobe gave unreadable output for ${file}.`);
  }
  const data = (typeof d === 'object' && d !== null ? d : {}) as {streams?: unknown; format?: {duration?: unknown; format_name?: unknown}};
  const streams: Stream[] = Array.isArray(data.streams) ? data.streams : [];
  const fmt = Number(data.format?.duration);
  const longest = Math.max(0, ...streams.map((s) => Number(s.duration)).filter(Number.isFinite));
  const duration = Number.isFinite(fmt) && fmt > 0 ? fmt : longest > 0 ? longest : null;
  return {streams, duration, formatName: String(data.format?.format_name ?? '')};
}

export const videoStreams = (info: MediaInfo): Stream[] => info.streams.filter((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
export const audioStreams = (info: MediaInfo): Stream[] => info.streams.filter((s) => s.codec_type === 'audio');

/** "30000/1001" → 29.97…; null for 0/0 or nonsense. */
export function parseRate(rate: string | undefined): number | null {
  if (!rate) return null;
  const [a, b = '1'] = rate.split('/');
  const n = Number(a) / Number(b);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Checks a finished video against what was asked for. Returns a list of problems (empty = good).
 * Durations may differ by `tolerance` seconds, because containers and AAC audio round to packets.
 */
export function checkVideo(info: MediaInfo, expect: VideoExpectation): string[] {
  const problems: string[] = [];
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
      problems.push(`video lasts ${d === null ? 'an unknown time' : `${d.toFixed(3)} s`}, expected ${expect.duration.toFixed(3)} s (±${tol} s)`);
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

export type Capabilities = {filters: Set<string>; encoders: Set<string>};

/** Which filters and encoders this FFmpeg has. Throws a ToolError if FFmpeg cannot run. */
export function ffmpegCapabilities({runner = runSync}: {runner?: RunSync} = {}): Capabilities {
  const f = runner('ffmpeg', ['-hide_banner', '-filters'], {timeoutMs: QUICK_MS});
  if (!f.ok) throw new ToolError(f.problem ?? 'FFmpeg failed.', {hint: 'Run: pnpm run doctor'});
  const e = runner('ffmpeg', ['-hide_banner', '-encoders'], {timeoutMs: QUICK_MS});
  if (!e.ok) throw new ToolError(e.problem ?? 'FFmpeg failed.', {hint: 'Run: pnpm run doctor'});
  return {filters: listNames(f.stdout), encoders: listNames(e.stdout)};
}

/** Names from the table that `ffmpeg -filters` / `-encoders` print: "flags name …". */
export function listNames(text: string): Set<string> {
  const names = new Set<string>();
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*[A-Z.|]{2,8}\s+([A-Za-z0-9_]+)\s/);
    if (m?.[1]) names.add(m[1]);
  }
  return names;
}
