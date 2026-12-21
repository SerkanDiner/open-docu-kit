// What `npm run doctor` checks. Kept free of printing and exiting so it can be tested.
import fs from 'node:fs';
import path from 'node:path';
import {photoStates} from './assets.mjs';
import {listNames} from './media.mjs';
import {listFilms} from './paths.mjs';
import {runSync} from './process.mjs';

/**
 * @typedef {'required' | 'optional' | 'note'} Level
 * @typedef {{level: Level, ok: boolean, label: string, hint?: string, group: string}} Check
 */

/** Filters `npm run assemble` uses in every film. */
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

/**
 * @param {object} ctx
 * @param {string} ctx.root
 * @param {NodeJS.ProcessEnv} ctx.env
 * @param {string} ctx.nodeVersion e.g. process.versions.node
 * @param {number} ctx.totalMem bytes
 * @param {number} ctx.cpus
 * @param {typeof runSync} [ctx.runner]
 * @param {boolean} [ctx.strictAssets] placeholders count as failures
 * @param {(env: NodeJS.ProcessEnv) => {errors: string[]}} [ctx.settings]
 * @returns {Check[]}
 */
export function collectChecks({root, env, nodeVersion, totalMem, cpus, runner = runSync, strictAssets = false, settings}) {
  /** @type {Check[]} */
  const checks = [];
  /** @param {Level} level @param {string} group @param {boolean} ok @param {string} label @param {string} [hint] */
  const add = (level, group, ok, label, hint) => checks.push({level, group, ok, label, hint});
  /** @param {string} cmd @param {string[]} args */
  const firstLine = (cmd, args) => {
    const r = runner(cmd, args);
    return r.ok ? (r.stdout || r.stderr).split('\n')[0].trim() : '';
  };

  // Required for every command
  const major = Number(nodeVersion.split('.')[0]);
  add('required', 'everything', major >= 20, `Node.js ${nodeVersion}`, 'Install Node 20 or newer: https://nodejs.org');
  const npmOk = ['remotion', '@remotion/renderer', '@remotion/bundler'].every((p) => fs.existsSync(path.join(root, 'node_modules', p, 'package.json')));
  add('required', 'everything', npmOk, 'npm packages', 'Run: npm ci   (or npm install)');

  // Required for assemble, sheet and checking renders
  const ff = firstLine('ffmpeg', ['-version']);
  add('required', 'assemble, sheet', !!ff, ff ? `FFmpeg ${ff.split(' ')[2] ?? ''}`.trim() : 'FFmpeg', FFMPEG_HINT);
  const fp = firstLine('ffprobe', ['-version']);
  add('required', 'assemble, sheet', !!fp, 'ffprobe', 'It comes with FFmpeg. ' + FFMPEG_HINT);
  if (ff) {
    const enc = runner('ffmpeg', ['-hide_banner', '-encoders']);
    const fil = runner('ffmpeg', ['-hide_banner', '-filters']);
    const encoders = enc.ok ? listNames(enc.stdout) : new Set();
    const filters = fil.ok ? listNames(fil.stdout) : new Set();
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
    let states;
    try {
      states = photoStates(dir);
    } catch (e) {
      add('required', `films/${f}`, false, `films/${f}/photos.json`, /** @type {Error} */ (e).message);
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
  const pyOk = !!pyVer && (Number(pyVer[1]) > 3 || (Number(pyVer[1]) === 3 && Number(pyVer[2]) >= 10));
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
    'npm run pexels',
    !!env.PEXELS_API_KEY,
    'PEXELS_API_KEY in .env',
    'Free key: https://www.pexels.com/api/ (or see docs/PEXELS.md to work by hand)',
  );
  return checks;
}

/**
 * The exit code: 1 when a required check failed.
 * @param {Check[]} checks
 */
export const doctorExitCode = (checks) => (checks.some((c) => c.level === 'required' && !c.ok) ? 1 : 0);
