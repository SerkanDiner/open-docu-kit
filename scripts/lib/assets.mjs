// The photos a film expects (films/NAME/photos.json) and whether each is the real one or a placeholder.
import fs from 'node:fs';
import path from 'node:path';
import {isPlaceholder, png} from '../png.mjs';
import {writeFileSafely} from './output.mjs';
import {isInside, segmentProblem} from './paths.mjs';
import {describe, isPlainObject, numberProblem, ToolError} from './validation.mjs';

export const KINDS = ['photo', 'cutout', 'depth'];

/**
 * @typedef {{file: string, w: number, h: number, kind: string}} Photo
 * @typedef {{file: string, state: 'missing' | 'placeholder' | 'original'}} PhotoState
 */

/**
 * Reads and checks a film's photos.json. A film without one needs no photos.
 * @param {string} filmDir
 * @returns {Photo[]}
 */
export function readPhotoList(filmDir) {
  const f = path.join(filmDir, 'photos.json');
  if (!fs.existsSync(f)) return [];
  let list;
  try {
    list = JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    throw new ToolError(`${f} is not valid JSON: ${/** @type {Error} */ (e).message}`);
  }
  if (!Array.isArray(list)) throw new ToolError(`${f} must contain a list of photos.`);
  /** @type {string[]} */
  const errors = [];
  const seen = new Set();
  /** @type {Photo[]} */
  const out = [];
  list.forEach((p, i) => {
    const w = `photos.json[${i}]`;
    if (!isPlainObject(p)) {
      errors.push(`${w} must be an object, got ${describe(p)}`);
      return;
    }
    const nameProblem = segmentProblem(p.file);
    if (nameProblem) errors.push(`${w}.file ${describe(p.file)} ${nameProblem}`);
    else if (seen.has(p.file)) errors.push(`${w}.file ${p.file} is listed twice`);
    seen.add(p.file);
    for (const k of /** @type {const} */ (['w', 'h'])) {
      const problem = numberProblem(p[k], {integer: true, min: 1, max: 20000});
      if (problem) errors.push(`${w}.${k} ${problem}`);
    }
    const kind = p.kind ?? 'photo';
    if (!KINDS.includes(String(kind))) errors.push(`${w}.kind must be one of ${KINDS.join(', ')}, got ${describe(kind)}`);
    out.push({file: String(p.file), w: Number(p.w), h: Number(p.h), kind: String(kind)});
  });
  if (errors.length) throw new ToolError(`${f} has problems:\n  ${errors.join('\n  ')}`);
  return out;
}

/**
 * Looks at every listed photo in films/NAME/public.
 * @param {string} filmDir
 * @param {Photo[]} [photos]
 * @returns {PhotoState[]}
 */
export function photoStates(filmDir, photos = readPhotoList(filmDir)) {
  const pub = path.join(filmDir, 'public');
  return photos.map((p) => {
    const f = path.join(pub, p.file);
    if (!fs.existsSync(f)) return {file: p.file, state: 'missing'};
    const stat = fs.statSync(f);
    // A placeholder is at most a few hundred kB; reading huge originals in full is not needed.
    if (stat.size > 8 * 1024 * 1024) return {file: p.file, state: 'original'};
    return {file: p.file, state: isPlaceholder(fs.readFileSync(f), p.w, p.h, p.kind) ? 'placeholder' : 'original'};
  });
}

/**
 * Writes placeholders for missing photos and rewrites public/PLACEHOLDERS to list exactly the
 * placeholders that are still there. Never touches a real photo. Safe to run any number of times.
 * @param {string} filmDir
 * @returns {{created: string[], placeholders: string[], originals: string[]}}
 */
export function reconcilePlaceholders(filmDir) {
  const photos = readPhotoList(filmDir);
  const pub = path.join(filmDir, 'public');
  const marker = path.join(pub, 'PLACEHOLDERS');
  if (photos.length === 0) return {created: [], placeholders: [], originals: []};
  fs.mkdirSync(pub, {recursive: true});
  const created = [];
  for (const p of photos) {
    const f = path.join(pub, p.file);
    if (!isInside(pub, f)) continue; // already refused by readPhotoList; defensive
    // lstat, not exists: a link to a photo on a disk that is not mounted is left alone, not replaced.
    if (fs.existsSync(f) || isLink(f)) continue;
    writeFileSafely(f, png(p.w, p.h, p.kind));
    created.push(p.file);
  }
  const states = photoStates(filmDir, photos);
  const placeholders = states.filter((s) => s.state === 'placeholder').map((s) => s.file);
  const originals = states.filter((s) => s.state === 'original').map((s) => s.file);
  if (placeholders.length) writeFileSafely(marker, placeholders.join('\n') + '\n');
  else fs.rmSync(marker, {force: true});
  return {created, placeholders, originals};
}

/** @param {string} f */
function isLink(f) {
  try {
    return fs.lstatSync(f).isSymbolicLink();
  } catch {
    return false;
  }
}

/**
 * Throws when a film still uses placeholders, for final exports (`--strict-assets` or STRICT_ASSETS=1).
 * @param {string} filmDir
 */
export function requireOriginals(filmDir) {
  const states = photoStates(filmDir);
  const bad = states.filter((s) => s.state !== 'original');
  if (bad.length) {
    const name = path.basename(filmDir);
    throw new ToolError(
      `films/${name} is not ready for a final export; these photos are ${bad.length === states.length ? 'all ' : ''}placeholders or missing:\n  ${bad.map((s) => `${s.file} (${s.state})`).join('\n  ')}`,
      {hint: `Put the real photos in films/${name}/public/ (see films/${name}/photos.json and CREDITS.md), or render without --strict-assets for a preview.`},
    );
  }
}
