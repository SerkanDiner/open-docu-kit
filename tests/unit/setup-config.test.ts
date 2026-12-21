// Setup after install (MapLibre worker files, placeholders), the doctor's map check, settings and `--`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {test} from 'vitest';
import {MAPLIBRE_FILES, maplibreDist, setupFilms, staleMaplibreFiles, usesMaplibre} from '../../src/assets/setup.ts';
import {parseArgs} from '../../src/cli/args.ts';
import {readConfig} from '../../src/config/env.ts';
import {collectChecks} from '../../src/doctor/checks.ts';
import {ROOT, runScript, tmpDir} from '../helpers.ts';

/** A repository with one film that uses a map, one that does not, and a fake maplibre-gl dist folder. */
function repo() {
  const root = tmpDir();
  const dist = path.join(root, 'dist');
  fs.mkdirSync(dist);
  for (const n of MAPLIBRE_FILES) fs.writeFileSync(path.join(dist, n), `worker code ${n}`);
  for (const [film, code] of [
    ['map', "import maplibregl from 'maplibre-gl';\n"],
    ['plain', "import {Composition} from 'remotion';\n"],
  ] as const) {
    fs.mkdirSync(path.join(root, 'films', film, 'src'), {recursive: true});
    fs.writeFileSync(path.join(root, 'films', film, 'src', 'index.tsx'), code);
  }
  return {root, dist};
}

test('the installed maplibre-gl is found by module resolution and has the worker files', () => {
  const dist = maplibreDist();
  assert.ok(dist, 'maplibre-gl is installed');
  for (const n of MAPLIBRE_FILES) assert.ok(fs.existsSync(path.join(dist, n)), n);
  assert.equal(usesMaplibre(path.join(ROOT, 'films/yusuf')), true);
  assert.equal(usesMaplibre(path.join(ROOT, 'films/starter')), false);
});

test('setup copies the worker files into every film, is idempotent, and replaces stale copies', () => {
  const {root, dist} = repo();
  assert.deepEqual(setupFilms(root, {dist}).problems, []);
  for (const film of ['map', 'plain']) assert.deepEqual(staleMaplibreFiles(path.join(root, 'films', film), dist), []);
  const worker = path.join(root, 'films/map/public', MAPLIBRE_FILES[0] ?? '');
  const mtime = fs.statSync(worker).mtimeMs;
  setupFilms(root, {dist});
  assert.equal(fs.statSync(worker).mtimeMs, mtime, 'an identical copy is left alone');
  fs.writeFileSync(worker, 'old version');
  assert.deepEqual(staleMaplibreFiles(path.join(root, 'films/map'), dist), [MAPLIBRE_FILES[0]]);
  setupFilms(root, {dist});
  assert.deepEqual(staleMaplibreFiles(path.join(root, 'films/map'), dist), []);
});

test('setup reports a missing maplibre-gl instead of silently skipping it', () => {
  const {root} = repo();
  const r = setupFilms(root, {dist: null});
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0] ?? '', /maplibre-gl is not installed .* films with maps cannot render/);
});

test('doctor: a film with a map needs current worker files; a film without one does not', () => {
  const {root, dist} = repo();
  const base = {root, env: {}, nodeVersion: '24.0.0', totalMem: 16e9, cpus: 8, maplibre: dist};
  const mapCheck = (checks: ReturnType<typeof collectChecks>) => checks.filter((c) => c.group.startsWith('films/'));
  const before = mapCheck(collectChecks(base));
  assert.deepEqual(
    before.map((c) => [c.group, c.ok]),
    [['films/map', false]],
  );
  assert.match(before[0]?.hint ?? '', /scripts\/setup\.mjs/);
  setupFilms(root, {dist});
  assert.deepEqual(
    mapCheck(collectChecks(base)).map((c) => [c.group, c.ok]),
    [['films/map', true]],
  );
  assert.equal(mapCheck(collectChecks({...base, maplibre: null}))[0]?.ok, false);
});

test('settings are read in one place; the key is kept but never part of an error', () => {
  const c = readConfig({PEXELS_API_KEY: 'secret', STRICT_ASSETS: '1', GL: 'nope'});
  assert.equal(c.pexelsKey, 'secret');
  assert.equal(c.strictAssets, true);
  assert.ok(!c.render.errors.join('').includes('secret'));
  assert.equal(readConfig({STRICT_ASSETS: 'yes'}).strictAssets, false, 'only 1 turns it on, as before');
  assert.equal(readConfig({PEXELS_API_KEY: ''}).pexelsKey, undefined);
});

test('a leading -- (passed on by pnpm) is ignored; a later -- ends the options', () => {
  assert.deepEqual(parseArgs(['--', 'starter', 'list']).positional, ['starter', 'list']);
  // pnpm run doctor -- --strict-assets: the flag must still count (it was silently dropped once).
  assert.ok(parseArgs(['--', '--strict-assets'], {flags: ['strict-assets']}).flags.has('strict-assets'));
  assert.deepEqual(parseArgs(['--', 'camel', '--portrait'], {flags: ['portrait']}).positional, ['camel']);
  const r = parseArgs(['--strict-assets', '--', '--not-an-option'], {flags: ['strict-assets']});
  assert.ok(r.flags.has('strict-assets'));
  assert.deepEqual(r.positional, ['--not-an-option']);
  // The scripts accept both forms.
  assert.equal(runScript('render.mjs', ['--', 'nope', 'list']).status, 1);
  assert.match(runScript('render.mjs', ['--', 'nope', 'list']).stderr, /Unknown film "nope"/);
  assert.match(runScript('doctor.mjs', ['--', '--no-such-flag']).stderr, /Unknown option --no-such-flag/);
});

test('map detection finds imports in nested folders and dynamic imports', () => {
  const {root} = repo();
  fs.mkdirSync(path.join(root, 'films/nested/src/scenes'), {recursive: true});
  fs.writeFileSync(path.join(root, 'films/nested/src/scenes/Map.tsx'), "const m = await import('maplibre-gl');\n");
  assert.equal(usesMaplibre(path.join(root, 'films/nested')), true);
  assert.equal(usesMaplibre(path.join(root, 'films/plain')), false);
});

test('doctor reports, not crashes, when the installed maplibre-gl lacks a file a film still has', () => {
  const {root, dist} = repo();
  setupFilms(root, {dist});
  fs.rmSync(path.join(dist, MAPLIBRE_FILES[1] ?? ''));
  const map = collectChecks({root, env: {}, nodeVersion: '24.0.0', totalMem: 16e9, cpus: 8, maplibre: dist}).find((c) => c.group === 'films/map');
  assert.equal(map?.ok, false);
});

test('setup only warns about a missing maplibre-gl when a film uses maps', () => {
  const root = tmpDir();
  fs.mkdirSync(path.join(root, 'films/plain/src'), {recursive: true});
  assert.deepEqual(setupFilms(root, {dist: null}).problems, []);
});
