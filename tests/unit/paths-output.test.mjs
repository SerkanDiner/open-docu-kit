// T05 (paths) and T19 (safe output).
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {discard, ownTemporary, publish, stagingPath, writeFileSafely} from '../../scripts/lib/output.mjs';
import {canonical, checkOutputName, isInside, listFilms, managedDir, resolveFilm, segmentProblem} from '../../scripts/lib/paths.mjs';
import {ToolError} from '../../scripts/lib/validation.mjs';
import {ROOT, partialFiles, tmpDir} from '../helpers.mjs';

/** A repository-like folder with films a, b and an unrelated file. @param {import('node:test').TestContext} t */
function repo(t) {
  const root = tmpDir(t);
  for (const f of ['a', 'my film', 'ab']) {
    fs.mkdirSync(path.join(root, 'films', f, 'src'), {recursive: true});
    fs.writeFileSync(path.join(root, 'films', f, 'src', 'index.tsx'), '');
  }
  fs.mkdirSync(path.join(root, 'films', 'notes'));
  fs.writeFileSync(path.join(root, 'films', '.DS_Store'), '');
  return root;
}

test('isInside compares segments, not string prefixes', () => {
  assert.equal(isInside('/films/a', '/films/a/out'), true);
  assert.equal(isInside('/films/a', '/films/a'), true);
  assert.equal(isInside('/films/a', '/films/ab'), false);
  assert.equal(isInside('/films/a', '/films/a/../b'), false);
  assert.equal(isInside('/films/a', '/films/a/..x'), true);
});

test('T05 film names: plain names work (spaces too), paths are refused', (t) => {
  const root = repo(t);
  assert.deepEqual(listFilms(root), ['a', 'ab', 'my film']);
  assert.equal(resolveFilm(root, 'my film'), path.join(root, 'films', 'my film'));
  for (const bad of ['../a', 'a/b', '..', '.', '', '/etc', 'a\\b', '.hidden']) {
    assert.throws(() => resolveFilm(root, bad), ToolError, bad);
  }
  assert.throws(() => resolveFilm(root, undefined), /Film name is missing/);
  assert.throws(() => resolveFilm(root, 'notes'), /Unknown film "notes". Choose one of: a, ab, my film/);
});

test(
  'T05 links the user made are followed (film kept elsewhere, out/ on another disk); names cannot traverse',
  {skip: process.platform === 'win32' && 'symlinks need rights on Windows'},
  (t) => {
    const root = repo(t);
    const elsewhere = tmpDir(t);
    fs.mkdirSync(path.join(elsewhere, 'src'));
    fs.writeFileSync(path.join(elsewhere, 'src', 'index.tsx'), '');
    fs.symlinkSync(elsewhere, path.join(root, 'films', 'linked'));
    assert.equal(resolveFilm(root, 'linked'), path.join(root, 'films', 'linked'));
    const disk = tmpDir(t);
    fs.symlinkSync(disk, path.join(root, 'films', 'a', 'out'));
    assert.equal(managedDir(path.join(root, 'films', 'a'), 'out'), path.join(root, 'films', 'a', 'out'));
    assert.equal(managedDir(path.join(root, 'films', 'a'), 'stills'), path.join(root, 'films', 'a', 'stills'));
    fs.writeFileSync(path.join(root, 'films', 'a', 'media'), 'a file, not a folder');
    assert.throws(() => managedDir(path.join(root, 'films', 'a'), 'media'), /exists but is not a folder/);
    assert.throws(() => resolveFilm(root, '../films/a'), /plain name/);
  },
);

test('T05 output names must be one plain name', () => {
  assert.equal(checkOutputName('main', 'Piece name'), 'main');
  assert.equal(checkOutputName('part 2_v1.final', 'Piece name'), 'part 2_v1.final');
  for (const bad of ['../x', 'a/b', '.hidden', '', 'x'.repeat(121), 'a:b', ' a']) assert.throws(() => checkOutputName(bad, 'Piece name'), ToolError, bad);
  assert.equal(segmentProblem('ok'), null);
});

test('canonical resolves links in the existing part of a path', (t) => {
  const d = tmpDir(t);
  assert.equal(canonical(path.join(d, 'x', 'y.mp4')), path.join(fs.realpathSync(d), 'x', 'y.mp4'));
});

test('T19 staging: a failed write leaves the old file; a good one replaces it', (t) => {
  const d = tmpDir(t);
  const dest = path.join(d, 'film.mp4');
  fs.writeFileSync(dest, 'old good film');
  const a = stagingPath(dest);
  assert.equal(path.dirname(a), d);
  assert.equal(path.extname(a), '.mp4');
  fs.writeFileSync(a, 'half');
  discard(a);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'old good film');
  assert.deepEqual(partialFiles(d), []);
  const b = stagingPath(dest);
  assert.notEqual(a, b);
  fs.writeFileSync(b, 'new film');
  publish(b, dest);
  assert.equal(fs.readFileSync(dest, 'utf8'), 'new film');
  assert.deepEqual(partialFiles(d), []);
  writeFileSafely(dest, 'third');
  assert.equal(fs.readFileSync(dest, 'utf8'), 'third');
});

test('T19 temporary files are removed when the process exits early', (t) => {
  const d = tmpDir(t);
  const script = `import {stagingPath} from ${JSON.stringify(path.join(ROOT, 'scripts/lib/output.mjs'))};import fs from 'node:fs';
    const p = stagingPath(${JSON.stringify(path.join(d, 'x.mp4'))}); fs.writeFileSync(p, 'x'); process.exit(1);`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script]);
  assert.equal(r.status, 1);
  assert.deepEqual(partialFiles(d), []);
});

test(
  'an output that is a link the user made is written through; the link stays',
  {skip: process.platform === 'win32' && 'symlinks need rights on Windows'},
  (t) => {
    const d = tmpDir(t);
    const disk = tmpDir(t);
    const target = path.join(disk, 'film.mp4');
    fs.writeFileSync(target, 'old');
    const link = path.join(d, 'film.mp4');
    fs.symlinkSync(target, link);
    const tmp = stagingPath(link);
    assert.equal(path.dirname(tmp), disk, 'staged next to the real file');
    fs.writeFileSync(tmp, 'new');
    publish(tmp, link);
    assert.ok(fs.lstatSync(link).isSymbolicLink());
    assert.equal(fs.readFileSync(target, 'utf8'), 'new');
  },
);

test('temporary folders are removed when the process exits early', (t) => {
  const d = tmpDir(t);
  const work = path.join(d, 'work');
  const script = `import {ownTemporary} from ${JSON.stringify(path.join(ROOT, 'scripts/lib/output.mjs'))};import fs from 'node:fs';
    fs.mkdirSync(${JSON.stringify(work)}); fs.writeFileSync(${JSON.stringify(path.join(work, 'subtitles.srt'))}, 'x'); ownTemporary(${JSON.stringify(work)}); process.exit(1);`;
  assert.equal(spawnSync(process.execPath, ['--input-type=module', '-e', script]).status, 1);
  assert.equal(fs.existsSync(work), false);
  void ownTemporary;
});
