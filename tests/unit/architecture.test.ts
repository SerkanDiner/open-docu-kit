// The module boundaries of src/ (docs/architecture/ARCHITECTURE.md), checked on every test run:
// which module may import which, no import cycles, and where the environment is read.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {test} from 'vitest';
import {ROOT} from '../helpers.ts';

/** Each module and the modules it may import. The CLI is the top; core imports nothing. */
const ALLOWED: Record<string, string[]> = {
  core: [],
  config: ['core'],
  process: ['core'],
  files: ['core', 'process'],
  ffmpeg: ['core', 'config', 'process', 'files'],
  assets: ['core', 'config', 'process', 'files'],
  renderer: ['core', 'config', 'process', 'files', 'ffmpeg', 'assets'],
  doctor: ['core', 'config', 'process', 'ffmpeg', 'assets'],
  project: ['core', 'config'],
  cache: ['core', 'files'],
  checkpoint: ['core', 'files'],
  resources: ['core', 'process'],
  pipeline: ['core', 'config', 'files', 'ffmpeg', 'renderer', 'project', 'cache', 'checkpoint', 'resources'],
  cli: ['core', 'config', 'process', 'files', 'ffmpeg', 'assets', 'renderer', 'doctor', 'project', 'cache', 'checkpoint', 'pipeline'],
};

/** Packages a module may use besides Node's own. Remotion stays inside the renderer. */
const PACKAGES: Record<string, string[]> = {renderer: ['@remotion/bundler', '@remotion/renderer']};

/**
 * Files outside src/ a module may import. The scene contract is shared by Node (checking a project) and
 * the film bundle (drawing it), so it must stay free of React and Remotion.
 */
const CONTRACT = 'shared/scenes/contract.ts';
/** The rules of assets.json, shared the same way: Node checks the files, the film bundle resolves and loads them. */
const ASSET_MANIFEST = 'shared/assets/manifest.ts';
const OUTSIDE: Record<string, string[]> = {project: [CONTRACT], renderer: [CONTRACT], assets: [ASSET_MANIFEST]};

const SRC = path.join(ROOT, 'src');
const files = (dir: string): string[] =>
  fs
    .readdirSync(dir, {withFileTypes: true})
    .flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : e.name.endsWith('.ts') ? [path.join(dir, e.name)] : []));
const moduleOf = (file: string) => path.relative(SRC, file).split(path.sep)[0] ?? '';
/** Every static and dynamic import specifier in a file. */
/** The code without block comments and whole-line comments, so an import named in documentation does not count. */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const importsOf = (text: string) => [...code(text).matchAll(/(?:from\s+|import\s*\(\s*)'([^']+)'/g)].map((m) => m[1] ?? '');

const sources = files(SRC).map((file) => ({file, module: moduleOf(file), text: fs.readFileSync(file, 'utf8')}));

test('every folder in src/ is a known module', () => {
  assert.deepEqual([...new Set(sources.map((s) => s.module))].sort(), Object.keys(ALLOWED).sort());
});

test('modules import only the modules below them, and only the packages they own', () => {
  const problems: string[] = [];
  for (const s of sources) {
    for (const spec of importsOf(s.text)) {
      const where = path.relative(ROOT, s.file);
      if (spec.startsWith('.')) {
        const target = path.resolve(path.dirname(s.file), spec);
        if (!target.startsWith(SRC + path.sep)) {
          const rel = path.relative(ROOT, target).split(path.sep).join('/');
          if (!OUTSIDE[s.module]?.includes(rel)) problems.push(`${where} imports ${spec}, outside src/`);
          continue;
        }
        const m = moduleOf(target);
        if (m !== s.module && !ALLOWED[s.module]?.includes(m)) problems.push(`${where} (${s.module}) imports ${m}`);
      } else if (!spec.startsWith('node:') && !PACKAGES[s.module]?.includes(spec)) {
        problems.push(`${where} imports the package ${spec}`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('no import cycles between files', () => {
  const graph = new Map(
    sources.map((s) => [
      s.file,
      importsOf(s.text)
        .filter((spec) => spec.startsWith('.'))
        .map((spec) => path.resolve(path.dirname(s.file), spec)),
    ]),
  );
  const state = new Map<string, 'visiting' | 'done'>();
  const cycles: string[] = [];
  const visit = (f: string, trail: string[]) => {
    if (state.get(f) === 'done') return;
    if (state.get(f) === 'visiting') {
      cycles.push([...trail.slice(trail.indexOf(f)), f].map((x) => path.relative(SRC, x)).join(' → '));
      return;
    }
    state.set(f, 'visiting');
    for (const next of graph.get(f) ?? []) visit(next, [...trail, f]);
    state.set(f, 'done');
  };
  for (const f of graph.keys()) visit(f, []);
  assert.deepEqual(cycles, []);
});

test('the scene contract imports nothing, so Node can load it without React or Remotion', () => {
  assert.deepEqual(importsOf(fs.readFileSync(path.join(ROOT, CONTRACT), 'utf8')), []);
});

test('only config and the CLI read the environment', () => {
  const readers = sources.filter((s) => /process\.env\b/.test(s.text)).map((s) => s.module);
  assert.deepEqual(
    [...new Set(readers)].filter((m) => m !== 'config' && m !== 'cli'),
    [],
  );
});

test('the scripts are thin: they only start a command', () => {
  for (const name of fs.readdirSync(path.join(ROOT, 'scripts'))) {
    const text = fs.readFileSync(path.join(ROOT, 'scripts', name), 'utf8');
    if (name === 'start.mjs') continue;
    assert.match(text, /^import \{start\} from '\.\/start\.mjs';$/m, name);
    assert.ok(text.split('\n').filter((l) => l.trim() && !l.startsWith('//')).length <= 3, `${name} holds more than a start call`);
  }
});
