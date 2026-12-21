// The repository root, film names and the folders the commands write into (films/NAME/out, stills, media, public).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {messageOf, ToolError} from '../core/errors.ts';

/** The repository root (this file is src/config/paths.ts). */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * True when child is parent itself or lies inside it. Compares path segments, not string prefixes,
 * so /films/a is not inside /films/ab.
 */
export function isInside(parent: string, child: string): boolean {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

/**
 * Returns why `name` cannot be used as one plain file or folder name, or null.
 * Spaces and Unicode are fine; separators, `.`/`..`, a leading dot and control characters are not.
 */
export function segmentProblem(name: unknown): string | null {
  if (typeof name !== 'string' || name.length === 0) return 'is empty';
  if (name.length > 120) return 'is longer than 120 characters';
  if (/[/\\]/.test(name)) return 'must be a plain name without / or \\';
  if (name.startsWith('.')) return 'must not start with a dot';
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are exactly what this refuses
  if (/[\u0000-\u001f<>:"|?*]/.test(name)) return 'contains a character that is not allowed in file names';
  if (name !== name.trim()) return 'must not start or end with a space';
  return null;
}

/** The films: folders in films/ with a src/index.tsx. Other entries (files, .DS_Store, empty folders) are ignored. */
export function listFilms(root: string): string[] {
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
 */
export function resolveFilm(root: string, name: string | undefined): string {
  const choices = () => `Choose one of: ${listFilms(root).join(', ') || '(none found)'}`;
  const problem = segmentProblem(name);
  if (problem || name === undefined) throw new ToolError(`Film name ${name === undefined ? 'is missing' : `${JSON.stringify(name)} ${problem}`}. ${choices()}`);
  const dir = path.join(root, 'films', name);
  if (!fs.existsSync(path.join(dir, 'src', 'index.tsx'))) throw new ToolError(`Unknown film "${name}". ${choices()}`);
  return dir;
}

/**
 * Creates (if needed) a folder the commands manage inside a film, such as `out` or `stills`.
 * A symbolic link the user made there (for example `out` → an external disk) is followed.
 */
export function managedDir(filmDir: string, sub: string): string {
  const d = path.join(filmDir, sub);
  if (fs.existsSync(d) && !fs.statSync(d).isDirectory()) throw new ToolError(`${path.join(path.basename(filmDir), sub)} exists but is not a folder.`);
  try {
    fs.mkdirSync(d, {recursive: true});
  } catch (e) {
    throw new ToolError(`Cannot create ${d}: ${messageOf(e)}`);
  }
  return d;
}

/** Throws unless `name` can be used as an output file name inside a managed folder. */
export function checkOutputName(name: unknown, label: string): string {
  const problem = segmentProblem(name);
  if (problem) throw new ToolError(`${label} ${JSON.stringify(name)} ${problem}.`);
  return name as string;
}

/** The same path, with symbolic links resolved as far as the path exists. For comparing an output with inputs. */
export function canonical(p: string): string {
  const abs = path.resolve(p);
  let head = abs;
  const rest: string[] = [];
  while (!fs.existsSync(head)) {
    const up = path.dirname(head);
    if (up === head) return abs;
    rest.unshift(path.basename(head));
    head = up;
  }
  return path.join(fs.realpathSync(head), ...rest);
}
