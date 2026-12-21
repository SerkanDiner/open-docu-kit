// Preparing the films after install: the MapLibre worker files and placeholder photos.
// Safe to run any number of times. Real photos are never overwritten. Nothing is downloaded.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {listFilms} from '../config/paths.ts';
import {messageOf} from '../core/errors.ts';
import {reconcilePlaceholders} from './photos.ts';
import {generateAssets} from './registry.ts';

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

/** An import of maplibre-gl: `from 'maplibre-gl'`, `import 'maplibre-gl'` or `import('maplibre-gl')`. */
const MAPLIBRE_IMPORT = /(?:from\s*|import\s*\(?\s*)['"]maplibre-gl['"]/;

/** True when a film's code (any .ts/.tsx/.js/.jsx file under src/) imports maplibre-gl, so its public/ folder needs the worker files. */
export function usesMaplibre(filmDir: string): boolean {
  const src = path.join(filmDir, 'src');
  if (!fs.existsSync(src)) return false;
  return fs
    .readdirSync(src, {recursive: true, encoding: 'utf8'})
    .filter((n) => /\.(ts|tsx|js|jsx|mjs)$/.test(n))
    .some((n) => {
      const f = path.join(src, n);
      return fs.statSync(f).isFile() && MAPLIBRE_IMPORT.test(fs.readFileSync(f, 'utf8'));
    });
}

/** True when both files exist and have the same bytes. A missing file on either side is a difference, not an error. */
export const sameFile = (a: string, b: string): boolean =>
  fs.existsSync(a) && fs.existsSync(b) && fs.statSync(a).size === fs.statSync(b).size && fs.readFileSync(a).equals(fs.readFileSync(b));

/** Which MapLibre files in a film's public/ folder are missing or differ from the installed maplibre-gl. */
export function staleMaplibreFiles(filmDir: string, dist: string): string[] {
  return MAPLIBRE_FILES.filter((n) => !sameFile(path.join(dist, n), path.join(filmDir, 'public', n)));
}

/** `models`: files of assets.json that the kit made (generated models). */
export type FilmSetup = {film: string; created: string[]; placeholders: string[]; originals: string[]; models: string[]};
export type SetupResult = {films: FilmSetup[]; problems: string[]};

/** Copies the MapLibre worker files into every film, writes placeholders for missing photos and makes missing generated models. */
export function setupFilms(root: string, {dist = maplibreDist()}: {dist?: string | null} = {}): SetupResult {
  const problems: string[] = [];
  const films: FilmSetup[] = [];
  const missingWorker = dist === null ? MAPLIBRE_FILES : MAPLIBRE_FILES.filter((n) => !fs.existsSync(path.join(dist, n)));
  const anyMap = listFilms(root).some((film) => usesMaplibre(path.join(root, 'films', film)));
  if (missingWorker.length && anyMap)
    problems.push(`maplibre-gl is not installed or has no ${missingWorker.join(', ')}; films with maps cannot render. Run: pnpm install`);
  for (const film of listFilms(root)) {
    const dir = path.join(root, 'films', film);
    const pub = path.join(dir, 'public');
    try {
      fs.mkdirSync(pub, {recursive: true});
      if (dist && !missingWorker.length) for (const n of staleMaplibreFiles(dir, dist)) fs.copyFileSync(path.join(dist, n), path.join(pub, n));
      const made = generateAssets(dir);
      for (const p of made.problems) problems.push(`[${film}] ${p}`);
      films.push({film, ...reconcilePlaceholders(dir), models: made.created});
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
