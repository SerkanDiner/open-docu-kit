// Preparing the films after install: the MapLibre worker files and placeholder photos.
// Safe to run any number of times. Real photos are never overwritten. Nothing is downloaded.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {listFilms} from '../config/paths.ts';
import {messageOf} from '../core/errors.ts';
import {reconcilePlaceholders} from './photos.ts';

/** The files a film's map needs next to it in public/ (maplibregl.setWorkerUrl loads them at render time). */
export const MAPLIBRE_FILES = ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs'];

/**
 * The installed maplibre-gl dist folder, found by Node's module resolution (so it works with any
 * node_modules layout), or null when maplibre-gl is not installed.
 */
export function maplibreDist(): string | null {
  try {
    return path.join(path.dirname(fileURLToPath(import.meta.resolve('maplibre-gl/package.json'))), 'dist');
  } catch {
    return null;
  }
}

/** True when a film's code imports maplibre-gl, so its public/ folder needs the worker files. */
export function usesMaplibre(filmDir: string): boolean {
  const src = path.join(filmDir, 'src');
  if (!fs.existsSync(src)) return false;
  return fs
    .readdirSync(src)
    .filter((n) => /\.(ts|tsx)$/.test(n))
    .some((n) => /from\s+['"]maplibre-gl['"]/.test(fs.readFileSync(path.join(src, n), 'utf8')));
}

export const sameFile = (a: string, b: string): boolean =>
  fs.existsSync(b) && fs.statSync(a).size === fs.statSync(b).size && fs.readFileSync(a).equals(fs.readFileSync(b));

/** Which MapLibre files in a film's public/ folder are missing or differ from the installed maplibre-gl. */
export function staleMaplibreFiles(filmDir: string, dist: string): string[] {
  return MAPLIBRE_FILES.filter((n) => !sameFile(path.join(dist, n), path.join(filmDir, 'public', n)));
}

export type FilmSetup = {film: string; created: string[]; placeholders: string[]; originals: string[]};
export type SetupResult = {films: FilmSetup[]; problems: string[]};

/** Copies the MapLibre worker files into every film and writes placeholders for missing photos. */
export function setupFilms(root: string, {dist = maplibreDist()}: {dist?: string | null} = {}): SetupResult {
  const problems: string[] = [];
  const films: FilmSetup[] = [];
  const missingWorker = dist === null ? MAPLIBRE_FILES : MAPLIBRE_FILES.filter((n) => !fs.existsSync(path.join(dist, n)));
  if (missingWorker.length)
    problems.push(`maplibre-gl is not installed or has no ${missingWorker.join(', ')}; films with maps cannot render. Run: pnpm install`);
  for (const film of listFilms(root)) {
    const dir = path.join(root, 'films', film);
    const pub = path.join(dir, 'public');
    try {
      fs.mkdirSync(pub, {recursive: true});
      if (dist && !missingWorker.length) for (const n of staleMaplibreFiles(dir, dist)) fs.copyFileSync(path.join(dist, n), path.join(pub, n));
      films.push({film, ...reconcilePlaceholders(dir)});
    } catch (e) {
      problems.push(`[${film}] setup problem: ${messageOf(e)}`);
    }
  }
  // land10.json is shared by two films: the repository keeps one copy.
  const big = path.join(root, 'films/yusuf/public/land10.json');
  const dst = path.join(root, 'films/apple-50/public/land10.json');
  try {
    if (fs.existsSync(big) && fs.existsSync(path.dirname(dst)) && !sameFile(big, dst)) fs.copyFileSync(big, dst);
  } catch (e) {
    problems.push(`copying land10.json: ${messageOf(e)}`);
  }
  return {films, problems};
}
