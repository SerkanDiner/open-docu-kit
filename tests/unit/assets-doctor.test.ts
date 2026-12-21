// T11 (doctor), T12 (setup and placeholders) and settings.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {test} from 'vitest';
import {photoStates, readPhotoList, reconcilePlaceholders, requireOriginals} from '../../src/assets/photos.ts';
import {isPlaceholder, png} from '../../src/assets/placeholder.ts';
import {parseDotEnv, renderSettings} from '../../src/config/env.ts';
import {collectChecks, doctorExitCode} from '../../src/doctor/checks.ts';
import type {RunSync} from '../../src/process/run.ts';
import {ROOT, tmpDir} from '../helpers.ts';

function film(photos: unknown) {
  const root = tmpDir();
  const dir = path.join(root, 'films', 'f');
  fs.mkdirSync(path.join(dir, 'src'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'src', 'index.tsx'), '');
  fs.writeFileSync(path.join(dir, 'photos.json'), JSON.stringify(photos));
  return {root, dir, pub: path.join(dir, 'public')};
}
const PHOTOS = [
  {file: 'a.jpg', w: 1200, h: 800, kind: 'photo'},
  {file: 'b.png', w: 640, h: 480, kind: 'cutout'},
  {file: 'bd.png', w: 640, h: 480, kind: 'depth'},
];

test('T12 setup twice is idempotent; PLACEHOLDERS lists what is there', () => {
  const {dir, pub} = film(PHOTOS);
  const first = reconcilePlaceholders(dir);
  assert.deepEqual(first.created, ['a.jpg', 'b.png', 'bd.png']);
  assert.equal(fs.readFileSync(path.join(pub, 'PLACEHOLDERS'), 'utf8'), 'a.jpg\nb.png\nbd.png\n');
  const before = fs.readFileSync(path.join(pub, 'a.jpg'));
  const second = reconcilePlaceholders(dir);
  assert.deepEqual(second.created, []);
  assert.deepEqual(second.placeholders, ['a.jpg', 'b.png', 'bd.png']);
  assert.ok(fs.readFileSync(path.join(pub, 'a.jpg')).equals(before));
});

test('T12 a real photo is never overwritten and leaves the placeholder list', () => {
  const {dir, pub} = film(PHOTOS);
  fs.mkdirSync(pub, {recursive: true});
  fs.writeFileSync(path.join(pub, 'a.jpg'), 'real photo bytes');
  reconcilePlaceholders(dir);
  assert.equal(fs.readFileSync(path.join(pub, 'a.jpg'), 'utf8'), 'real photo bytes');
  assert.equal(fs.readFileSync(path.join(pub, 'PLACEHOLDERS'), 'utf8'), 'b.png\nbd.png\n');
  // The user later installs the other originals: the marker file goes away.
  fs.writeFileSync(path.join(pub, 'b.png'), 'real');
  fs.writeFileSync(path.join(pub, 'bd.png'), 'real');
  const r = reconcilePlaceholders(dir);
  assert.deepEqual(r.placeholders, []);
  assert.equal(fs.existsSync(path.join(pub, 'PLACEHOLDERS')), false);
});

test('T12 a deleted placeholder is written again; a stale marker list is corrected', () => {
  const {dir, pub} = film(PHOTOS);
  reconcilePlaceholders(dir);
  fs.rmSync(path.join(pub, 'b.png'));
  fs.writeFileSync(path.join(pub, 'PLACEHOLDERS'), 'a.jpg\nold-name.jpg\n');
  const r = reconcilePlaceholders(dir);
  assert.deepEqual(r.created, ['b.png']);
  assert.equal(fs.readFileSync(path.join(pub, 'PLACEHOLDERS'), 'utf8'), 'a.jpg\nb.png\nbd.png\n');
});

test.skipIf(process.platform === 'win32')(
  'T12 a link to a photo on a disk that is not mounted is not replaced by a placeholder (symlinks need rights on Windows)',
  () => {
    const {dir, pub} = film(PHOTOS);
    fs.mkdirSync(pub, {recursive: true});
    fs.symlinkSync('/Volumes/not-mounted/a.jpg', path.join(pub, 'a.jpg'));
    const r = reconcilePlaceholders(dir);
    assert.deepEqual(r.created, ['b.png', 'bd.png']);
    assert.ok(fs.lstatSync(path.join(pub, 'a.jpg')).isSymbolicLink());
    assert.equal(photoStates(dir)[0]?.state, 'missing');
  },
);

test('placeholders are recognised by their pixels, also if recompressed', () => {
  const p = png(1200, 800, 'photo');
  assert.ok(isPlaceholder(p, 1200, 800, 'photo'));
  assert.ok(!isPlaceholder(p, 1200, 800, 'depth'));
  assert.ok(!isPlaceholder(p, 1300, 800, 'photo'));
  assert.ok(!isPlaceholder(Buffer.from('not a png'), 1200, 800, 'photo'));
  assert.ok(!isPlaceholder(p.subarray(0, 40), 1200, 800, 'photo'));
});

test('strict asset mode refuses placeholders and missing photos, accepts originals', () => {
  const {dir, pub} = film(PHOTOS);
  reconcilePlaceholders(dir);
  assert.throws(() => requireOriginals(dir), /not ready for a final export[\s\S]*a\.jpg \(placeholder\)/);
  for (const p of PHOTOS) fs.writeFileSync(path.join(pub, p.file), 'real');
  requireOriginals(dir);
  fs.rmSync(path.join(pub, 'a.jpg'));
  assert.throws(() => requireOriginals(dir), /a\.jpg \(missing\)/);
});

test('bad photo lists are refused clearly', () => {
  assert.throws(() => readPhotoList(film({}).dir), /must contain a list/);
  assert.throws(() => readPhotoList(film([{file: '../x.jpg', w: 10, h: 10}]).dir), /must be a plain name/);
  assert.throws(() => readPhotoList(film([{file: 'x.jpg', w: 0, h: 10}]).dir), /\.w must be at least 1/);
  assert.throws(() => readPhotoList(film([{file: 'x.jpg', w: 10, h: 10, kind: 'video'}]).dir), /kind must be one of/);
  assert.throws(
    () =>
      readPhotoList(
        film([
          {file: 'x.jpg', w: 10, h: 10},
          {file: 'x.jpg', w: 10, h: 10},
        ]).dir,
      ),
    /listed twice/,
  );
});

test('the showcase photo lists are valid and git-ignored (third-party photos must not be committed)', () => {
  for (const f of ['apple-50', 'yusuf']) {
    const dir = path.join(ROOT, 'films', f);
    const listed = readPhotoList(dir)
      .map((p) => p.file)
      .sort();
    const ignored = fs
      .readFileSync(path.join(dir, 'public', '.gitignore'), 'utf8')
      .split('\n')
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => l.replace(/^\//, ''))
      .sort();
    assert.deepEqual(ignored, [...listed, 'PLACEHOLDERS'].sort(), `films/${f}/public/.gitignore must list exactly the photos in photos.json`);
    assert.equal(photoStates(dir).length, listed.length);
  }
});

/** A fake process runner: command → {ok, stdout}. */
const fakeRunner =
  (table: Record<string, string | false>): RunSync =>
  (cmd, args) => {
    const key = [cmd, ...args].join(' ');
    const hit = Object.entries(table).find(([k]) => key.startsWith(k));
    const out = hit ? hit[1] : false;
    return out === false
      ? {
          ok: false,
          status: null,
          signal: null,
          error: Object.assign(new Error('ENOENT'), {code: 'ENOENT'}),
          stdout: '',
          stderr: '',
          problem: `${cmd} was not found.`,
        }
      : {ok: true, status: 0, signal: null, error: undefined, stdout: out, stderr: '', problem: null};
  };
const FILTERS =
  ' ... scale V->V x\n ... crop V->V x\n ... tpad V->V x\n ... trim V->V x\n ... fade V->V x\n ... concat N->N x\n ... amix N->A x\n ... loudnorm A->A x\n ... sidechaincompress AA->A x\n ... adelay A->A x\n ... apad A->A x\n ... atrim A->A x\n ... afade A->A x\n';
const goodTools = {
  'ffmpeg -version': 'ffmpeg version 6.1 Copyright',
  'ffprobe -version': 'ffprobe version 6.1',
  'ffmpeg -hide_banner -encoders': ' V....D libx264 H.264\n A....D aac AAC\n',
  'ffmpeg -hide_banner -filters': `${FILTERS} ... subtitles V->V x\n`,
  'python3 --version': 'Python 3.12.1',
};
function doctorRoot() {
  const root = tmpDir();
  for (const p of ['remotion', '@remotion/renderer', '@remotion/bundler']) {
    fs.mkdirSync(path.join(root, 'node_modules', p), {recursive: true});
    fs.writeFileSync(path.join(root, 'node_modules', p, 'package.json'), '{}');
  }
  return root;
}
const base = {nodeVersion: '24.0.0', totalMem: 16e9, cpus: 8, env: {}, settings: renderSettings};

test('T11 doctor: all required parts present → exit 0, optional ones only warn', () => {
  const checks = collectChecks({...base, root: doctorRoot(), runner: fakeRunner(goodTools)});
  assert.equal(doctorExitCode(checks), 0);
  const optional = checks.filter((c) => c.level === 'optional' && !c.ok).map((c) => c.label);
  assert.deepEqual(optional, ['Kokoro voice model in tools/', 'PEXELS_API_KEY in .env']);
});

test('T11 doctor: a required tool missing → exit 1 with a remedy', () => {
  const root = doctorRoot();
  for (const missing of ['ffmpeg -version', 'ffprobe -version']) {
    const checks = collectChecks({...base, root, runner: fakeRunner({...goodTools, [missing]: false})});
    assert.equal(doctorExitCode(checks), 1, missing);
    assert.ok(checks.some((c) => !c.ok && c.level === 'required' && /brew install ffmpeg/.test(c.hint ?? '')));
  }
  const noLibass = collectChecks({...base, root, runner: fakeRunner({...goodTools, 'ffmpeg -hide_banner -filters': FILTERS})});
  assert.equal(doctorExitCode(noLibass), 1);
  assert.ok(noLibass.some((c) => !c.ok && /libass/.test(c.label)));
  assert.equal(doctorExitCode(collectChecks({...base, nodeVersion: '18.19.0', root, runner: fakeRunner(goodTools)})), 1);
  // Supported: Node.js 24 and 26. Node 22 is no longer supported, even though it can run the files.
  assert.equal(doctorExitCode(collectChecks({...base, nodeVersion: '22.21.1', root, runner: fakeRunner(goodTools)})), 1);
  assert.equal(doctorExitCode(collectChecks({...base, nodeVersion: '23.6.0', root, runner: fakeRunner(goodTools)})), 1);
  assert.equal(doctorExitCode(collectChecks({...base, nodeVersion: '26.0.0', root, runner: fakeRunner(goodTools)})), 0);
  // A later untested release runs, with a note that it is not tested.
  const later = collectChecks({...base, nodeVersion: '27.1.0', root, runner: fakeRunner(goodTools)});
  assert.equal(doctorExitCode(later), 0);
  assert.ok(later.some((c) => c.level === 'note' && /27\.1\.0 is not a tested release/.test(c.label)));
  assert.ok(!collectChecks({...base, root, runner: fakeRunner(goodTools)}).some((c) => /not a tested release/.test(c.label)));
  assert.equal(doctorExitCode(collectChecks({...base, root: tmpDir(), runner: fakeRunner(goodTools)})), 1, 'packages missing');
  assert.equal(doctorExitCode(collectChecks({...base, env: {GL: 'opengl'}, root, runner: fakeRunner(goodTools)})), 1, 'bad GL');
});

test('T11 doctor: optional things missing never fail', () => {
  const checks = collectChecks({
    ...base,
    totalMem: 4e9,
    root: doctorRoot(),
    runner: fakeRunner({...goodTools, 'python3 --version': false, 'python --version': false}),
  });
  assert.equal(doctorExitCode(checks), 0);
  assert.ok(checks.some((c) => c.level === 'optional' && !c.ok && /4 GB memory/.test(c.label)));
  assert.ok(checks.some((c) => c.level === 'optional' && !c.ok && /Python/.test(c.label)));
});

test('T11 doctor: placeholders are notes, or failures with --strict-assets', () => {
  const root = doctorRoot();
  const dir = path.join(root, 'films', 'f');
  fs.mkdirSync(path.join(dir, 'src'), {recursive: true});
  fs.writeFileSync(path.join(dir, 'src', 'index.tsx'), '');
  fs.writeFileSync(path.join(dir, 'photos.json'), JSON.stringify(PHOTOS));
  reconcilePlaceholders(dir);
  assert.equal(doctorExitCode(collectChecks({...base, root, runner: fakeRunner(goodTools)})), 0);
  assert.equal(doctorExitCode(collectChecks({...base, root, runner: fakeRunner(goodTools), strictAssets: true})), 1);
});

test('.env parsing keeps the environment first and tolerates quotes and comments', () => {
  assert.deepEqual(parseDotEnv('# c\nPEXELS_API_KEY=abc\nGL="angle"\nCONCURRENCY=2  # two\nEMPTY=\nexport X1=y\nbad line\n'), {
    PEXELS_API_KEY: 'abc',
    GL: 'angle',
    CONCURRENCY: '2',
    EMPTY: '',
    X1: 'y',
  });
  assert.deepEqual(renderSettings({}).errors, []);
  assert.equal(renderSettings({}).gl, null); // not set: pnpm render tries the GPU first
  assert.equal(renderSettings({GL: 'angle'}).gl, 'angle');
  assert.equal(renderSettings({CONCURRENCY: '3'}).concurrency, 3);
  assert.match(renderSettings({CONCURRENCY: '1.5'}).errors[0] ?? '', /whole number/);
  assert.match(renderSettings({CONCURRENCY: '0'}).errors[0] ?? '', /whole number/);
  assert.match(renderSettings({GL: 'opengl'}).errors[0] ?? '', /GL=opengl is not known/);
  assert.match(renderSettings({CHROME_PATH: '/no/such/chrome'}).errors[0] ?? '', /does not exist/);
  assert.ok(!JSON.stringify(renderSettings({PEXELS_API_KEY: 'secret-key', GL: 'x'})).includes('secret-key'));
});
