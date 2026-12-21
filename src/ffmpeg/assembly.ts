// Turns a checked edit (edit.ts) into one FFmpeg call, and checks the inputs before running it.
// Pure command construction (planAssembly) is kept apart from the checks that read files (preflight).
import fs from 'node:fs';
import path from 'node:path';
import {canonical} from '../config/paths.ts';
import {messageOf, ToolError} from '../core/errors.ts';
import {type Edit, frameTimeline} from './edit.ts';
import {audioStreams, type Probe, probe, videoStreams} from './probe.ts';

/** How long a video clip may hold its last frame when its source is too short (FFmpeg tpad). */
export const HOLD_SECONDS = 2;

export type AssemblyPlan = {args: string[]; filter: string[]; seconds: number; totalFrames: number; hasAudio: boolean; output: string};

/** Number text for FFmpeg filter options: plain decimals, never exponent notation. */
export const fmt = (n: number): string => {
  if (!Number.isFinite(n)) throw new Error(`not a finite number: ${n}`);
  return String(Number(n.toFixed(6)));
};

/**
 * Builds the FFmpeg arguments for an edit. Pure: reads no files.
 * baseDir: folder of the edit file; file names in the edit are relative to it.
 * subtitleFile: the name FFmpeg should read the subtitles from, relative to its working folder (see assemble.ts).
 * output: where FFmpeg writes.
 */
export function planAssembly(E: Edit, baseDir: string, options: {subtitleFile?: string | undefined; output?: string} = {}): AssemblyPlan {
  const P = (f: string) => path.resolve(baseDir, f);
  const {width: W, height: H, fps} = E;
  const {frames, totalFrames} = frameTimeline(
    E.clips.map((c) => c.seconds),
    fps,
  );
  frames.forEach((n, i) => {
    if (n < 1) throw new ToolError(`clips[${i}] (${E.clips[i]?.seconds} s) is shorter than one frame at ${fps} fps.`);
  });
  const T = totalFrames / fps;
  const Ts = fmt(T);

  const A: string[] = [];
  const F: string[] = [];
  let n = 0;
  const inp = (f: string, pre: string[] = []) => {
    A.push(...pre, '-i', P(f));
    return n++;
  };

  E.clips.forEach((c, i) => {
    const fr = frames[i] ?? 0;
    const len = fr / fps;
    const k = c.image ? inp(c.file, ['-loop', '1', '-framerate', String(fps), '-t', fmt(len)]) : inp(c.file, c.from ? ['-ss', fmt(c.from)] : []);
    const fades = (c.fadeIn ? `,fade=in:st=0:d=${fmt(c.fadeIn)}` : '') + (c.fadeOut ? `,fade=out:st=${fmt(len - c.fadeOut)}:d=${fmt(c.fadeOut)}` : '');
    F.push(
      `[${k}:v]fps=${String(fps)},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=${HOLD_SECONDS},trim=end_frame=${fr},setpts=PTS-STARTPTS${fades}[v${i}]`,
    );
  });
  F.push(`${E.clips.map((_, i) => `[v${i}]`).join('')}concat=n=${E.clips.length}:v=1:a=0[vc]`);
  let v = '[vc]';
  if (E.subtitles) {
    const name = options.subtitleFile;
    if (!name || !/^[A-Za-z0-9._-]+$/.test(name)) throw new Error('planAssembly needs a plain subtitleFile name (see assemble.ts)');
    F.push(
      `${v}subtitles=${name}:force_style='FontName=Inter,FontSize=${W > H ? 15 : 11},PrimaryColour=&H00FFFFFF,BackColour=&H99000000,BorderStyle=4,Outline=0,Shadow=0,MarginV=${W > H ? 34 : 70}'[vs]`,
    );
    v = '[vs]';
  }
  const af = 'aresample=48000,aformat=channel_layouts=stereo';
  const mix: string[] = [];
  if (E.voice) {
    const k = inp(E.voice.file);
    F.push(`[${k}:a]${af},adelay=${Math.round(E.voice.at * 1000)}:all=1,volume=${fmt(E.voice.volume)},apad,atrim=0:${Ts},asplit=2[vo][key]`);
    mix.push('[vo]');
  }
  if (E.music) {
    const k = inp(E.music.file, E.music.from ? ['-ss', fmt(E.music.from)] : []);
    F.push(`[${k}:a]${af},volume=${fmt(E.music.volume)},apad,atrim=0:${Ts},afade=in:d=0.8,afade=out:st=${fmt(Math.max(0, T - 1.5))}:d=1.5[mu]`);
    if (E.voice) F.push('[mu][key]sidechaincompress=threshold=0.02:ratio=9:attack=60:release=700[md]');
    mix.push(E.voice ? '[md]' : '[mu]');
  } else if (E.voice) F.push('[key]anullsink');
  E.effects.forEach((x, i) => {
    const k = inp(x.file);
    F.push(`[${k}:a]${af},volume=${fmt(x.volume)},adelay=${Math.round(x.at * 1000)}:all=1,apad,atrim=0:${Ts}[fx${i}]`);
    mix.push(`[fx${i}]`);
  });
  if (mix.length) F.push(`${mix.join('')}amix=inputs=${mix.length}:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[ao]`);

  const output = options.output ?? P(E.output);
  const args = [
    '-v',
    'error',
    '-stats',
    '-y',
    '-nostdin',
    ...A,
    '-filter_complex',
    F.join(';'),
    '-map',
    v,
    ...(mix.length ? ['-map', '[ao]', '-c:a', 'aac', '-b:a', '256k'] : []),
    '-t',
    Ts,
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    output,
  ];
  return {args, filter: F, seconds: T, totalFrames, hasAudio: mix.length > 0, output};
}

type Input = {file: string; field: string; kind: 'video' | 'audio' | 'subtitles'};

/**
 * Checks everything that can be checked before FFmpeg starts: files exist and are readable, the output
 * does not overwrite an input, videos have a picture, sounds have sound, sources are long enough.
 * Throws a ToolError listing every problem.
 */
export function preflight(E: Edit, baseDir: string, {probe: probeFile = probe}: {probe?: Probe} = {}): {warnings: string[]} {
  const P = (f: string) => path.resolve(baseDir, f);
  const errors: string[] = [];
  const warnings: string[] = [];
  const {frames, totalFrames} = frameTimeline(
    E.clips.map((c) => c.seconds),
    E.fps,
  );
  const T = totalFrames / E.fps;

  const inputs: Input[] = [
    ...E.clips.map((c, i): Input => ({file: c.file, field: `clips[${i}]`, kind: 'video'})),
    ...(E.voice ? [{file: E.voice.file, field: 'voice', kind: 'audio'} as const] : []),
    ...(E.music ? [{file: E.music.file, field: 'music', kind: 'audio'} as const] : []),
    ...E.effects.map((x, i): Input => ({file: x.file, field: `effects[${i}]`, kind: 'audio'})),
    ...(E.subtitles ? [{file: E.subtitles, field: 'subtitles', kind: 'subtitles'} as const] : []),
  ];
  const missing = inputs.filter((x) => !isReadableFile(P(x.file)));
  if (missing.length) {
    throw new ToolError(`Missing files:\n  ${[...new Set(missing.map((x) => `${x.file}  (${x.field}, looked in ${P(x.file)})`))].join('\n  ')}`);
  }

  const out = canonical(P(E.output));
  for (const x of inputs) if (canonical(P(x.file)) === out) errors.push(`output ${E.output} is the same file as ${x.field}; it would be overwritten`);

  E.clips.forEach((c, i) => {
    let info: ReturnType<Probe>;
    try {
      info = probeFile(P(c.file));
    } catch (e) {
      errors.push(`clips[${i}] ${c.file}: ${messageOf(e)}`);
      return;
    }
    if (videoStreams(info).length === 0) {
      errors.push(`clips[${i}] ${c.file} has no picture (no video stream)`);
      return;
    }
    if (c.image) return;
    if (info.duration === null) {
      warnings.push(`clips[${i}] ${c.file}: length unknown, cannot check that it is long enough`);
      return;
    }
    const need = c.from + (frames[i] ?? 0) / E.fps;
    const short = need - info.duration;
    if (c.from >= info.duration) errors.push(`clips[${i}] ${c.file} starts at ${c.from} s, but the file is only ${info.duration.toFixed(2)} s long`);
    else if (short > HOLD_SECONDS + 1e-6)
      errors.push(
        `clips[${i}] ${c.file} needs ${need.toFixed(2)} s but is ${info.duration.toFixed(2)} s long; at most ${HOLD_SECONDS} s can be filled by holding the last frame. Shorten "seconds" or lower "from"`,
      );
    else if (short > 1 / E.fps) warnings.push(`clips[${i}] ${c.file} is ${short.toFixed(2)} s too short; its last frame is held to fill the gap`);
  });

  const sounds: {file: string; field: string; at?: number; from?: number}[] = [
    ...(E.voice ? [{...E.voice, field: 'voice'}] : []),
    ...(E.music ? [{...E.music, field: 'music'}] : []),
    ...E.effects.map((e, i) => ({...e, field: `effects[${i}]`})),
  ];
  for (const x of sounds) {
    let info: ReturnType<Probe>;
    try {
      info = probeFile(P(x.file));
    } catch (e) {
      errors.push(`${x.field} ${x.file}: ${messageOf(e)}`);
      continue;
    }
    if (audioStreams(info).length === 0) errors.push(`${x.field} ${x.file} has no sound (no audio stream)`);
    if (x.at !== undefined && x.at >= T) warnings.push(`${x.field} starts at ${x.at} s, after the film ends (${T.toFixed(2)} s); it will not be heard`);
    if (x.from !== undefined && info.duration !== null && x.from >= info.duration)
      errors.push(`${x.field} starts at ${x.from} s, but ${x.file} is only ${info.duration.toFixed(2)} s long`);
  }

  if (E.subtitles) {
    const text = decodeText(fs.readFileSync(P(E.subtitles)));
    const problem = subtitleProblem(text, path.extname(E.subtitles).toLowerCase());
    if (problem) errors.push(`subtitles ${E.subtitles}: ${problem}`);
  }

  if (errors.length) throw new ToolError(`The edit cannot be assembled:\n  ${errors.join('\n  ')}`);
  return {warnings};
}

/** Text from a file in UTF-8, or UTF-16 with a byte order mark (Windows Notepad's "Unicode"), as FFmpeg reads it. */
export function decodeText(b: Buffer): string {
  if (b[0] === 0xff && b[1] === 0xfe) return b.subarray(2).toString('utf16le');
  if (b[0] === 0xfe && b[1] === 0xff) return Buffer.from(b.subarray(2)).swap16().toString('utf16le');
  return b.toString('utf8');
}

function isReadableFile(p: string): boolean {
  try {
    fs.accessSync(p, fs.constants.R_OK);
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/** A basic sanity check of a subtitle file, or null when it looks usable. */
export function subtitleProblem(text: string, ext: string): string | null {
  const t = text.replace(/^\uFEFF/, '');
  if (t.trim() === '') return 'the file is empty';
  if (ext === '.srt' && !/\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{1,3}/.test(t))
    return 'no "00:00:01,000 --> 00:00:02,000" time line found; is it an SRT file?';
  if (ext === '.vtt' && !/^WEBVTT/.test(t.trimStart())) return 'a WebVTT file must start with WEBVTT';
  if ((ext === '.ass' || ext === '.ssa') && !/\[Events\]/i.test(t)) return 'no [Events] section found';
  return null;
}
