// What `pnpm run doctor` checks. Kept free of printing and exiting so it can be tested.
import fs from 'node:fs';
import path from 'node:path';
import {photoStates} from '../assets/photos.ts';
import {maplibreDist, staleMaplibreFiles, usesMaplibre} from '../assets/setup.ts';
import type {Env, RenderSettings} from '../config/env.ts';
import {listFilms} from '../config/paths.ts';
import {messageOf} from '../core/errors.ts';
import {listNames} from '../ffmpeg/probe.ts';
import {QUICK_MS, type RunSync, runSync} from '../process/run.ts';

export type Level = 'required' | 'optional' | 'note';
export type Check = {level: Level; ok: boolean; label: string; hint?: string | undefined; group: string};

/** The oldest Node.js that is supported. Supported releases: 24 (primary) and 26. */
export const MIN_NODE: readonly [number, number] = [24, 0];
/** The Node.js major releases the kit is tested on. */
export const SUPPORTED_NODE_MAJORS: readonly number[] = [24, 26];

/** Filters `pnpm assemble` uses in every film. */
export const ASSEMBLY_FILTERS = [
  'scale',
  'crop',
  'tpad',
  'trim',
  'fade',
  'concat',
  'amix',
  'loudnorm',
  'sidechaincompress',
  'adelay',
  'apad',
  'atrim',
  'afade',
];

const FFMPEG_HINT = 'macOS: brew install ffmpeg | Windows: winget install Gyan.FFmpeg | Linux: sudo apt install ffmpeg';

/** True when `version` (like process.versions.node) is at least [major, minor]. */
export function versionAtLeast(version: string, [major, minor]: readonly [number, number]): boolean {
  const [a = 0, b = 0] = version.split('.').map(Number);
  return a > major || (a === major && b >= minor);
}

/**
 * True when this Node.js can run the kit: 24 or later (the commands are TypeScript files Node runs directly,
 * which every release from 24 on does without a flag). Only 24 and 26 are tested; see nodeTested.
 */
export const nodeSupported = (version: string): boolean => versionAtLeast(version, MIN_NODE);

/** True for the Node.js majors that are tested (24 and 26). */
export const nodeTested = (version: string): boolean => SUPPORTED_NODE_MAJORS.includes(Number(version.split('.')[0]));

export type DoctorContext = {
  root: string;
  env: Env;
  /** e.g. process.versions.node */
  nodeVersion: string;
  /** bytes */
  totalMem: number;
  cpus: number;
  runner?: RunSync;
  /** placeholders count as failures */
  strictAssets?: boolean;
  settings?: (env: Env) => Pick<RenderSettings, 'errors'>;
  /** the installed maplibre-gl dist folder; found automatically when not given */
  maplibre?: string | null;
};

export function collectChecks({
  root,
  env,
  nodeVersion,
  totalMem,
  cpus,
  runner = runSync,
  strictAssets = false,
  settings,
  maplibre = maplibreDist(),
}: DoctorContext): Check[] {
  const checks: Check[] = [];
  const add = (level: Level, group: string, ok: boolean, label: string, hint?: string) => checks.push({level, group, ok, label, hint});
  const firstLine = (cmd: string, args: string[]) => {
    const r = runner(cmd, args, {timeoutMs: QUICK_MS});
    return r.ok ? ((r.stdout || r.stderr).split('\n')[0] ?? '').trim() : '';
  };

  // Required for every command
  add('required', 'everything', nodeSupported(nodeVersion), `Node.js ${nodeVersion}`, 'Install Node.js 24 (or 26): https://nodejs.org');
  if (nodeSupported(nodeVersion) && !nodeTested(nodeVersion))
    add('note', 'everything', false, `Node.js ${nodeVersion} is not a tested release`, 'The kit is tested on Node.js 24 and 26.');
  const packagesOk = ['remotion', '@remotion/renderer', '@remotion/bundler'].every((p) => fs.existsSync(path.join(root, 'node_modules', p, 'package.json')));
  add('required', 'everything', packagesOk, 'Installed packages', 'Run: pnpm install');

  // Required for assemble, sheet and checking renders
  const ff = firstLine('ffmpeg', ['-version']);
  add('required', 'assemble, sheet', !!ff, ff ? `FFmpeg ${ff.split(' ')[2] ?? ''}`.trim() : 'FFmpeg', FFMPEG_HINT);
  const fp = firstLine('ffprobe', ['-version']);
  add('required', 'assemble, sheet', !!fp, 'ffprobe', `It comes with FFmpeg. ${FFMPEG_HINT}`);
  if (ff) {
    const enc = runner('ffmpeg', ['-hide_banner', '-encoders'], {timeoutMs: QUICK_MS});
    const fil = runner('ffmpeg', ['-hide_banner', '-filters'], {timeoutMs: QUICK_MS});
    const encoders = enc.ok ? listNames(enc.stdout) : new Set<string>();
    const filters = fil.ok ? listNames(fil.stdout) : new Set<string>();
    add('required', 'assemble', encoders.has('libx264'), 'FFmpeg encoder libx264', 'Install an FFmpeg build with libx264 (the usual packages have it).');
    add('required', 'assemble', encoders.has('aac'), 'FFmpeg encoder aac');
    const missing = ASSEMBLY_FILTERS.filter((f) => !filters.has(f));
    add(
      'required',
      'assemble',
      missing.length === 0,
      missing.length ? `FFmpeg filters missing: ${missing.join(', ')}` : 'FFmpeg filters for assembling',
      'Install a full FFmpeg build.',
    );
    add(
      'required',
      'assemble with subtitles (the demo)',
      filters.has('subtitles'),
      'FFmpeg subtitles filter (libass)',
      'Your FFmpeg was built without libass. macOS: brew install ffmpeg-full | Linux: the distribution package has it. Without it, remove "subtitles" from edit.json.',
    );
  }

  // Settings
  if (settings) {
    const s = settings(env);
    add('required', 'render', s.errors.length === 0, s.errors.length ? s.errors.join(' ') : 'Settings in .env (CHROME_PATH, GL, CONCURRENCY)');
  }

  // Films
  for (const f of listFilms(root)) {
    const dir = path.join(root, 'films', f);
    if (usesMaplibre(dir)) {
      const stale = maplibre ? staleMaplibreFiles(dir, maplibre) : ['maplibre-gl is not installed'];
      add(
        'required',
        `films/${f}`,
        stale.length === 0,
        stale.length ? `films/${f} map files missing or out of date: ${stale.join(', ')}` : `films/${f} map worker files`,
        'Run: node scripts/setup.mjs   (copies them from the installed maplibre-gl)',
      );
    }
    let states: ReturnType<typeof photoStates>;
    try {
      states = photoStates(dir);
    } catch (e) {
      add('required', `films/${f}`, false, `films/${f}/photos.json`, messageOf(e));
      continue;
    }
    const missing = states.filter((s) => s.state === 'missing').map((s) => s.file);
    const ph = states.filter((s) => s.state === 'placeholder').map((s) => s.file);
    if (missing.length) add('required', `films/${f}`, false, `films/${f} is missing photos: ${missing.join(', ')}`, 'Run: node scripts/setup.mjs');
    if (ph.length)
      add(
        strictAssets ? 'required' : 'note',
        `films/${f}`,
        !strictAssets,
        `films/${f} uses placeholders for: ${ph.join(', ')}`,
        strictAssets ? `Put the real photos in films/${f}/public/ before a final export (see photos.json).` : undefined,
      );
  }

  // Optional
  const memGb = totalMem / 1e9;
  add(
    'optional',
    'speed',
    memGb > 7,
    `${memGb.toFixed(0)} GB memory, ${cpus} CPU cores`,
    '8 GB or more is comfortable; use a lower CONCURRENCY in .env if renders run out of memory.',
  );
  const py = firstLine('python3', ['--version']) || firstLine('python', ['--version']);
  const pyVer = py.match(/(\d+)\.(\d+)/);
  const pyOk = !!pyVer && versionAtLeast(`${pyVer[1]}.${pyVer[2]}`, [3, 10]);
  add('optional', 'tools/*.py', pyOk, py || 'Python 3.10+', 'Only for tools/*.py (sculpting meshes, textures, offline voice)');
  const models = ['kokoro-v1.0.onnx', 'voices-v1.0.bin'].every((m) => fs.existsSync(path.join(root, 'tools', m)));
  add(
    'optional',
    'tools/voice.py',
    models,
    'Kokoro voice model in tools/',
    'Only for tools/voice.py; see the top of that file. Nothing is downloaded automatically.',
  );
  add(
    'optional',
    'pnpm pexels',
    !!env.PEXELS_API_KEY,
    'PEXELS_API_KEY in .env',
    'Free key: https://www.pexels.com/api/ (or see docs/PEXELS.md to work by hand)',
  );
  return checks;
}

/** The exit code: 1 when a required check failed. */
export const doctorExitCode = (checks: Check[]): number => (checks.some((c) => c.level === 'required' && !c.ok) ? 1 : 0);
