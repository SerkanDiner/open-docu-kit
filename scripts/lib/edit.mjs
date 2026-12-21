// The edit file (docs/EDIT-FILE.md): reading it, checking every field, filling in the defaults.
// This is the single source of truth for the format; the documentation describes these rules.
import fs from 'node:fs';
import {describe, isPlainObject, numberProblem, ToolError} from './validation.mjs';

export const DEFAULTS = Object.freeze({width: 1920, height: 1080, fps: 30, output: 'out/film.mp4', voiceVolume: 1, musicVolume: 0.6, effectVolume: 0.5});
export const OUTPUT_EXTENSIONS = ['.mp4', '.mov', '.m4v', '.mkv'];
export const SUBTITLE_EXTENSIONS = ['.srt', '.ass', '.ssa', '.vtt'];
export const IMAGE_FILE = /\.(jpe?g|png|webp)$/i;

/** Like the original script: a missing, null, false or empty value means "not used". @param {unknown} v */
const absent = (v) => v === undefined || v === null || v === false || v === '';
const NUMBER_TEXT = /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?\s*$/;

const TOP_KEYS = ['width', 'height', 'fps', 'clips', 'voice', 'music', 'effects', 'subtitles', 'output'];
const CLIP_KEYS = ['file', 'seconds', 'from', 'fadeIn', 'fadeOut'];

/**
 * @typedef {{file: string, seconds: number, from: number, fadeIn: number, fadeOut: number, image: boolean}} Clip
 * @typedef {{file: string, at: number, volume: number}} Voice
 * @typedef {{file: string, from: number, volume: number}} Music
 * @typedef {{file: string, at: number, volume: number}} Effect
 * @typedef {object} Edit
 * @property {number} width
 * @property {number} height
 * @property {number} fps
 * @property {Clip[]} clips
 * @property {Voice | null} voice
 * @property {Music | null} music
 * @property {Effect[]} effects
 * @property {string | null} subtitles
 * @property {string} output
 */

/**
 * Reads and checks an edit file.
 * @param {string} file
 * @returns {{edit: Edit, warnings: string[]}}
 */
export function readEdit(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    throw new ToolError(`Cannot read the edit file ${file}: ${/** @type {Error} */ (e).message}`);
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new ToolError(`${file} is not valid JSON: ${/** @type {Error} */ (e).message}`);
  }
  return validateEdit(raw, file);
}

/**
 * Checks an edit object field by field and fills in the defaults. Collects every problem before failing.
 * @param {unknown} raw
 * @param {string} [label] file name for messages
 * @returns {{edit: Edit, warnings: string[]}}
 */
export function validateEdit(raw, label = 'edit.json') {
  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];
  if (!isPlainObject(raw)) throw new ToolError(`${label} must contain one JSON object ({ … }), got ${describe(raw)}.`);

  /** @param {string} where @param {unknown} v @param {Parameters<typeof numberProblem>[1]} rules @param {number} [dflt] */
  const num = (where, v, rules, dflt) => {
    if (v === undefined && dflt !== undefined) return dflt;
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
    return /** @type {number} */ (v);
  };
  /** @param {string} where @param {unknown} v */
  const str = (where, v) => {
    if (typeof v !== 'string' || v.trim() === '') {
      errors.push(`${where} must be a file name, got ${describe(v)}`);
      return '';
    }
    return v;
  };
  /** @param {string} where @param {Record<string, unknown>} o @param {string[]} known */
  const unknown = (where, o, known) => {
    for (const k of Object.keys(o)) if (!known.includes(k)) warnings.push(`${where}: unknown field "${k}" is ignored`);
  };

  unknown(label, raw, TOP_KEYS);
  const width = num('width', raw.width, {integer: true, min: 16, max: 8192}, DEFAULTS.width);
  const height = num('height', raw.height, {integer: true, min: 16, max: 8192}, DEFAULTS.height);
  if (width % 2) errors.push(`width must be even for yuv420p video, got ${width}`);
  if (height % 2) errors.push(`height must be even for yuv420p video, got ${height}`);
  const fps = num('fps', raw.fps, {positive: true, max: 240}, DEFAULTS.fps);

  /** @type {Clip[]} */
  const clips = [];
  if (!Array.isArray(raw.clips) || raw.clips.length === 0) {
    errors.push(`clips must be a list with at least one clip, got ${describe(raw.clips)}`);
  } else {
    raw.clips.forEach((c, i) => {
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

  /** @param {string} key @param {string} timeKey @param {number} volume */
  const audio = (key, timeKey, volume) => {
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
  const voice = /** @type {Voice | null} */ (audio('voice', 'at', DEFAULTS.voiceVolume));
  const music = /** @type {Music | null} */ (audio('music', 'from', DEFAULTS.musicVolume));

  /** @type {Effect[]} */
  const effects = [];
  if (!absent(raw.effects)) {
    if (!Array.isArray(raw.effects)) errors.push(`effects must be a list, got ${describe(raw.effects)}`);
    else
      raw.effects.forEach((x, i) => {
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

  let subtitles = null;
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
 * @param {number[]} seconds
 * @param {number} fps
 * @returns {{frames: number[], totalFrames: number}}
 */
export function frameTimeline(seconds, fps) {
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
