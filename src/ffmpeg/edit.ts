// The edit file (docs/EDIT-FILE.md): reading it, checking every field, filling in the defaults.
// This is the single source of truth for the format; the documentation describes these rules.
import fs from 'node:fs';
import {messageOf, ToolError} from '../core/errors.ts';
import {describe, isPlainObject, NUMBER_TEXT, type NumberRules, numberProblem} from '../core/validation.ts';

export const DEFAULTS = Object.freeze({width: 1920, height: 1080, fps: 30, output: 'out/film.mp4', voiceVolume: 1, musicVolume: 0.6, effectVolume: 0.5});
export const OUTPUT_EXTENSIONS = ['.mp4', '.mov', '.m4v', '.mkv'];
export const SUBTITLE_EXTENSIONS = ['.srt', '.ass', '.ssa', '.vtt'];
export const IMAGE_FILE = /\.(jpe?g|png|webp)$/i;

export type Clip = {file: string; seconds: number; from: number; fadeIn: number; fadeOut: number; image: boolean};
export type Voice = {file: string; at: number; volume: number};
export type Music = {file: string; from: number; volume: number};
export type Effect = {file: string; at: number; volume: number};
export type Edit = {
  width: number;
  height: number;
  fps: number;
  clips: Clip[];
  voice: Voice | null;
  music: Music | null;
  effects: Effect[];
  subtitles: string | null;
  output: string;
};

/** Like the original script: a missing, null, false or empty value means "not used". */
const absent = (v: unknown): boolean => v === undefined || v === null || v === false || v === '';

const TOP_KEYS = ['width', 'height', 'fps', 'clips', 'voice', 'music', 'effects', 'subtitles', 'output'];
const CLIP_KEYS = ['file', 'seconds', 'from', 'fadeIn', 'fadeOut'];

/** Reads and checks an edit file. */
export function readEdit(file: string): {edit: Edit; warnings: string[]} {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    throw new ToolError(`Cannot read the edit file ${file}: ${messageOf(e)}`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new ToolError(`${file} is not valid JSON: ${messageOf(e)}`);
  }
  return validateEdit(raw, file);
}

/** Checks an edit object field by field and fills in the defaults. Collects every problem before failing. */
export function validateEdit(raw: unknown, label = 'edit.json'): {edit: Edit; warnings: string[]} {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isPlainObject(raw)) throw new ToolError(`${label} must contain one JSON object ({ … }), got ${describe(raw)}.`);

  const num = (where: string, value: unknown, rules: NumberRules, dflt?: number): number => {
    if (value === undefined && dflt !== undefined) return dflt;
    let v = value;
    if (typeof v === 'string' && NUMBER_TEXT.test(v)) {
      // Older edit files sometimes quote numbers; the original script accepted that.
      warnings.push(`${where} is written as text (${JSON.stringify(v)}); read as the number ${Number(v)}`);
      v = Number(v);
    }
    const p = numberProblem(v, rules);
    if (p) {
      errors.push(`${where} ${p}`);
      return dflt ?? 0;
    }
    return v as number;
  };
  const str = (where: string, v: unknown): string => {
    if (typeof v !== 'string' || v.trim() === '') {
      errors.push(`${where} must be a file name, got ${describe(v)}`);
      return '';
    }
    return v;
  };
  const unknown = (where: string, o: Record<string, unknown>, known: string[]): void => {
    for (const k of Object.keys(o)) if (!known.includes(k)) warnings.push(`${where}: unknown field "${k}" is ignored`);
  };

  unknown(label, raw, TOP_KEYS);
  const width = num('width', raw.width, {integer: true, min: 16, max: 8192}, DEFAULTS.width);
  const height = num('height', raw.height, {integer: true, min: 16, max: 8192}, DEFAULTS.height);
  if (width % 2) errors.push(`width must be even for yuv420p video, got ${width}`);
  if (height % 2) errors.push(`height must be even for yuv420p video, got ${height}`);
  const fps = num('fps', raw.fps, {positive: true, max: 240}, DEFAULTS.fps);

  const clips: Clip[] = [];
  if (!Array.isArray(raw.clips) || raw.clips.length === 0) {
    errors.push(`clips must be a list with at least one clip, got ${describe(raw.clips)}`);
  } else {
    raw.clips.forEach((c: unknown, i: number) => {
      const w = `clips[${i}]`;
      if (!isPlainObject(c)) {
        errors.push(`${w} must be an object like {"file": "out/main.mp4", "seconds": 8}, got ${describe(c)}`);
        return;
      }
      unknown(w, c, CLIP_KEYS);
      const file = str(`${w}.file`, c.file);
      const seconds = num(`${w}.seconds`, c.seconds, {positive: true});
      const from = num(`${w}.from`, c.from, {min: 0}, 0);
      const fadeIn = num(`${w}.fadeIn`, c.fadeIn, {min: 0}, 0);
      const fadeOut = num(`${w}.fadeOut`, c.fadeOut, {min: 0}, 0);
      // Allowed, as before (the fade is then only partly seen), but probably a mistake.
      if (seconds > 0 && fadeIn > seconds) warnings.push(`${w}.fadeIn (${fadeIn} s) is longer than the clip (${seconds} s); only part of the fade is seen`);
      if (seconds > 0 && fadeOut > seconds) warnings.push(`${w}.fadeOut (${fadeOut} s) is longer than the clip (${seconds} s); only part of the fade is seen`);
      const image = IMAGE_FILE.test(file);
      if (image && c.from !== undefined) warnings.push(`${w}.from is ignored for a picture`);
      clips.push({file, seconds, from, fadeIn, fadeOut, image});
    });
  }

  const audio = (key: 'voice' | 'music', timeKey: 'at' | 'from', volume: number): Record<string, unknown> | null => {
    const v = raw[key];
    if (absent(v)) return null;
    if (!isPlainObject(v)) {
      errors.push(`${key} must be an object like {"file": "media/${key}.wav"}, got ${describe(v)}`);
      return null;
    }
    unknown(key, v, ['file', timeKey, 'volume']);
    return {
      file: str(`${key}.file`, v.file),
      [timeKey]: num(`${key}.${timeKey}`, v[timeKey], {min: 0}, 0),
      volume: num(`${key}.volume`, v.volume, {min: 0}, volume),
    };
  };
  const voice = audio('voice', 'at', DEFAULTS.voiceVolume) as Voice | null;
  const music = audio('music', 'from', DEFAULTS.musicVolume) as Music | null;

  const effects: Effect[] = [];
  if (!absent(raw.effects)) {
    if (!Array.isArray(raw.effects)) errors.push(`effects must be a list, got ${describe(raw.effects)}`);
    else
      raw.effects.forEach((x: unknown, i: number) => {
        const w = `effects[${i}]`;
        if (!isPlainObject(x)) {
          errors.push(`${w} must be an object like {"file": "media/door.wav", "at": 6.2}, got ${describe(x)}`);
          return;
        }
        unknown(w, x, ['file', 'at', 'volume']);
        effects.push({
          file: str(`${w}.file`, x.file),
          at: num(`${w}.at`, x.at, {min: 0}),
          volume: num(`${w}.volume`, x.volume, {min: 0}, DEFAULTS.effectVolume),
        });
      });
  }

  let subtitles: string | null = null;
  if (!absent(raw.subtitles)) {
    subtitles = str('subtitles', raw.subtitles);
    const ext = subtitles.slice(subtitles.lastIndexOf('.')).toLowerCase();
    if (subtitles && !SUBTITLE_EXTENSIONS.includes(ext))
      errors.push(`subtitles must be one of ${SUBTITLE_EXTENSIONS.join(', ')}, got ${JSON.stringify(subtitles)}`);
  }

  const output = absent(raw.output) ? DEFAULTS.output : str('output', raw.output);
  if (output && !OUTPUT_EXTENSIONS.includes(output.slice(output.lastIndexOf('.')).toLowerCase())) {
    errors.push(`output must end in ${OUTPUT_EXTENSIONS.join(', ')}, got ${JSON.stringify(output)}`);
  }

  if (errors.length)
    throw new ToolError(`${label} has ${errors.length} problem${errors.length > 1 ? 's' : ''}:\n  ${errors.join('\n  ')}`, {
      hint: 'The format is described in docs/EDIT-FILE.md.',
    });
  return {edit: {width, height, fps, clips, voice, music, effects, subtitles, output}, warnings};
}

/**
 * Splits the timeline into whole frames. Each clip ends at round(sum of seconds so far × fps), so
 * rounding never adds up over many clips. Clips whose seconds are whole frames are unchanged.
 */
export function frameTimeline(seconds: number[], fps: number): {frames: number[]; totalFrames: number} {
  let acc = 0;
  let prev = 0;
  const frames = seconds.map((s) => {
    acc += s;
    const end = Math.round(acc * fps);
    const n = end - prev;
    prev = end;
    return n;
  });
  return {frames, totalFrames: prev};
}
