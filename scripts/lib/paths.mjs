// Film names and the folders the scripts write into (films/NAME/out, stills, media, public).
import fs from 'node:fs';
import path from 'node:path';
import {ToolError} from './validation.mjs';

/**
 * True when child is parent itself or lies inside it. Compares path segments, not string prefixes,
 * so /films/a is not inside /films/ab.
 * @param {string} parent
 * @param {string} child
 */
export function isInside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith('..' + path.sep) && rel !== '..' && !path.isAbsolute(rel));
}

/**
 * Returns why `name` cannot be used as one plain file or folder name, or null.
 * Spaces and Unicode are fine; separators, `.`/`..`, a leading dot and control characters are not.
 * @param {unknown} name
 * @returns {string | null}
 */
export function segmentProblem(name) {
  if (typeof name !== 'string' || name.length === 0) return 'is empty';
  if (name.length > 120) return 'is longer than 120 characters';
  if (/[/\\]/.test(name)) return 'must be a plain name without / or \\';
  if (name.startsWith('.')) return 'must not start with a dot';
  if (/[\u0000-\u001f<>:"|?*]/.test(name)) return 'contains a character that is not allowed in file names';
  if (name !== name.trim()) return 'must not start or end with a space';
  return null;
}

/**
 * The films: folders in films/ with a src/index.tsx. Other entries (files, .DS_Store, empty folders) are ignored.
 * @param {string} root repository root
 * @returns {string[]}
 */
export function listFilms(root) {
  const dir = path.join(root, 'films');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, {withFileTypes: true})
    .filter((e) => !e.name.startsWith('.') && (e.isDirectory() || e.isSymbolicLink()))
    .filter((e) => fs.existsSync(path.join(dir, e.name, 'src', 'index.tsx')))
    .map((e) => e.name)
    .sort();
}

/**
 * Resolves a film name to its folder. Only a plain name is accepted, so `..`, separators and absolute paths
 * cannot lead out of films/. A film folder that is a symbolic link the user made (for example to a film kept
 * in another repository) is followed: this is a local tool and the user controls their own files.
 * @param {string} root repository root
 * @param {string | undefined} name
 * @returns {string} absolute film folder
 */
export function resolveFilm(root, name) {
  const choices = () => `Choose one of: ${listFilms(root).join(', ') || '(none found)'}`;
  const problem = segmentProblem(name);
  if (problem || name === undefined) throw new ToolError(`Film name ${name === undefined ? 'is missing' : JSON.stringify(name) + ' ' + problem}. ${choices()}`);
  const filmsDir = path.join(root, 'films');
  const dir = path.join(filmsDir, name);
  if (!fs.existsSync(path.join(dir, 'src', 'index.tsx'))) throw new ToolError(`Unknown film "${name}". ${choices()}`);
  return dir;
}

/**
 * Creates (if needed) a folder the scripts manage inside a film, such as `out` or `stills`.
 * A symbolic link the user made there (for example `out` → an external disk) is followed.
 * @param {string} filmDir
 * @param {string} sub
 * @returns {string} absolute folder
 */
export function managedDir(filmDir, sub) {
  const d = path.join(filmDir, sub);
  if (fs.existsSync(d) && !fs.statSync(d).isDirectory()) throw new ToolError(`${path.join(path.basename(filmDir), sub)} exists but is not a folder.`);
  try {
    fs.mkdirSync(d, {recursive: true});
  } catch (e) {
    throw new ToolError(`Cannot create ${d}: ${/** @type {Error} */ (e).message}`);
  }
  return d;
}

/**
 * Throws unless `name` can be used as an output file name inside a managed folder.
 * @param {unknown} name
 * @param {string} label
 * @returns {string}
 */
export function checkOutputName(name, label) {
  const problem = segmentProblem(name);
  if (problem) throw new ToolError(`${label} ${JSON.stringify(name)} ${problem}.`);
  return /** @type {string} */ (name);
}

/**
 * The same path, with symbolic links resolved as far as the path exists. For comparing an output with inputs.
 * @param {string} p
 */
export function canonical(p) {
  const abs = path.resolve(p);
  let head = abs;
  const rest = [];
  while (!fs.existsSync(head)) {
    const up = path.dirname(head);
    if (up === head) return abs;
    rest.unshift(path.basename(head));
    head = up;
  }
  return path.join(fs.realpathSync(head), ...rest);
}
