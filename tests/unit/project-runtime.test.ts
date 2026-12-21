// The stateful parts of the project engine, with synthetic files: locks, the cache store, run checkpoints,
// the resource budget, the join command and asset checks. No renderer or FFmpeg is run here.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {describe, test} from 'vitest';
import {type Expectation, KEY, openCache} from '../../src/cache/store.ts';
import {type Checkpoint, listRuns, newRunId, RUN_ID, readCheckpoint, runDir, saveCheckpoint} from '../../src/checkpoint/run-state.ts';
import {parseBytes} from '../../src/cli/commands/project.ts';
import {projectSettings} from '../../src/config/env.ts';
import {ToolError} from '../../src/core/errors.ts';
import {frameToSample, planJoin} from '../../src/ffmpeg/join.ts';
import {acquireLock, type LockOwner, lockHeld, readOwner, reapStale, see, UNREADABLE_GRACE_MS} from '../../src/files/lock.ts';
import {resolveAssets} from '../../src/project/load.ts';
import {parseProject} from '../../src/project/manifest.ts';
import {decideConcurrency, looksLikeResourceExhaustion, parseCpuMax, parseVmStat, type SystemInfo} from '../../src/resources/budget.ts';
import {treeRss} from '../../src/resources/monitor.ts';
import {ROOT, tmpDir} from '../helpers.ts';

const key = (s: string) => crypto.createHash('sha256').update(s).digest('hex');
const EXPECT: Expectation = {frames: 30, width: 320, height: 180, fps: 30};
const okVerify = () => [];
const owner = (o: Partial<LockOwner>): LockOwner => ({
  pid: process.pid,
  host: os.hostname(),
  token: 't',
  createdAt: new Date().toISOString(),
  purpose: 'test',
  ...o,
});

describe('locks', () => {
  test('one holder at a time; released by its owner only', async () => {
    const f = path.join(tmpDir(), 'a.lock');
    const a = await acquireLock(f, 'first');
    await assert.rejects(acquireLock(f, 'second', {timeoutMs: 100, pollMs: 20}), (e: unknown) => e instanceof ToolError && /first/.test(e.message));
    a.release();
    const b = await acquireLock(f, 'second', {timeoutMs: 100});
    a.release(); // a stale release must not remove b's lock
    assert.ok(fs.existsSync(f));
    b.release();
    assert.ok(!fs.existsSync(f));
  });

  test('a lock whose process died is taken over', async () => {
    const f = path.join(tmpDir(), 'b.lock');
    fs.writeFileSync(f, JSON.stringify(owner({pid: 999_999, token: 'old'})));
    const l = await acquireLock(f, 'new', {timeoutMs: 500, alive: (pid) => pid !== 999_999});
    assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).purpose, 'new');
    l.release();
  });

  test('a lock from another computer is never taken over', () => {
    assert.match(lockHeld(owner({host: 'elsewhere', pid: 999_999}), () => false) ?? '', /elsewhere/);
    assert.equal(
      lockHeld(owner({pid: 999_999}), () => false),
      null,
    );
    assert.notEqual(
      lockHeld(owner({}), () => true),
      null,
    );
  });

  test('an unreadable lock is waited for while young (being written), taken over when old', async () => {
    const d = tmpDir();
    const young = path.join(d, 'young.lock');
    fs.writeFileSync(young, '');
    await assert.rejects(acquireLock(young, 'x', {timeoutMs: 100, pollMs: 20}), /being created/);
    const old = path.join(d, 'old.lock');
    fs.writeFileSync(old, '{not json');
    const past = new Date(Date.now() - UNREADABLE_GRACE_MS - 1000);
    fs.utimesSync(old, past, past);
    (await acquireLock(old, 'x', {timeoutMs: 500})).release();
  });

  test('reaping never removes a lock that replaced the stale one, even before it is written', () => {
    const d = tmpDir();
    const f = path.join(d, 'x.lock');
    const old = new Date(Date.now() - UNREADABLE_GRACE_MS - 1000);
    // An abandoned lock nobody could read (its writer crashed), seen by a waiting process...
    fs.writeFileSync(f, '');
    fs.utimesSync(f, old, old);
    const staleUnreadable = see(f);
    assert.ok(staleUnreadable);
    // ...is removed by another process, and a third creates a fresh one, not yet written.
    fs.rmSync(f);
    fs.writeFileSync(f, '', {flag: 'wx'});
    reapStale(f, staleUnreadable, () => true);
    assert.ok(fs.existsSync(f), 'the fresh lock stays');
    // A dead owner's lock, replaced the same way by a live process's fresh one.
    fs.writeFileSync(f, JSON.stringify({pid: 999_999, host: os.hostname(), token: 'dead', createdAt: '', purpose: 'x'}));
    const staleDead = see(f);
    assert.ok(staleDead);
    fs.rmSync(f);
    fs.writeFileSync(f, JSON.stringify({pid: process.pid, host: os.hostname(), token: 'fresh', createdAt: '', purpose: 'x'}), {flag: 'wx'});
    reapStale(f, staleDead, () => false);
    assert.equal(readOwner(f)?.token, 'fresh');
    // The stale lock itself is removed, and the reap lock with it.
    fs.rmSync(f);
    fs.writeFileSync(f, '');
    fs.utimesSync(f, old, old);
    reapStale(f, see(f) ?? assert.fail('no lock'), () => true);
    assert.ok(!fs.existsSync(f) && !fs.existsSync(`${f}.reap`));
  });

  test('six processes contend: never two inside at once', async () => {
    const d = tmpDir();
    const f = path.join(d, 'race.lock');
    const log = path.join(d, 'log.txt');
    const lockUrl = pathToFileURL(path.join(ROOT, 'src/files/lock.ts')).href;
    const code = `const {acquireLock} = await import(${JSON.stringify(lockUrl)});
      const fs = await import('node:fs');
      for (let i = 0; i < 5; i++) {
        const l = await acquireLock(${JSON.stringify(f)}, 'race', {timeoutMs: 60000, pollMs: 2});
        fs.appendFileSync(${JSON.stringify(log)}, 'in ' + process.pid + '\\n');
        await new Promise((r) => setTimeout(r, 3));
        fs.appendFileSync(${JSON.stringify(log)}, 'out ' + process.pid + '\\n');
        l.release();
      }`;
    const runs = Array.from(
      {length: 6},
      () =>
        new Promise<number | null>((resolve) => {
          const c = spawn(process.execPath, ['--input-type=module', '-e', code], {stdio: 'inherit'});
          c.on('close', resolve);
        }),
    );
    assert.deepEqual(await Promise.all(runs), [0, 0, 0, 0, 0, 0]);
    const lines = fs.readFileSync(log, 'utf8').trim().split('\n');
    assert.equal(lines.length, 60);
    for (let i = 0; i < lines.length; i += 2) {
      assert.match(lines[i] ?? '', /^in /, `line ${i}`);
      assert.equal(lines[i + 1], (lines[i] ?? '').replace('in', 'out'), `line ${i + 1}: someone entered while another held the lock`);
    }
  });
});

describe('cache store', () => {
  const setup = (o: {verify?: (f: string, e: Expectation) => string[]; maxBytes?: number; free?: number | null} = {}) => {
    const state = tmpDir();
    const art = path.join(state, 'unit.mov');
    fs.writeFileSync(art, 'frames');
    const cache = openCache(state, {verify: o.verify ?? okVerify, limits: {maxBytes: o.maxBytes ?? 1e9, minFreeBytes: 100}, free: () => o.free ?? 1e12});
    const meta = {sha256: key('frames'), size: 6, expect: EXPECT, unit: {id: 'u', sceneIds: ['u']}, producer: {}};
    return {state, art, cache, meta};
  };

  test('stores a unit read-only and finds it again', async () => {
    const {cache, art, meta} = setup();
    const k = key('a');
    assert.deepEqual(await cache.lookup(k, EXPECT), {status: 'miss', reason: 'not in the cache'});
    assert.deepEqual(await cache.put(k, art, meta), {stored: true});
    const hit = await cache.lookup(k, EXPECT);
    assert.equal(hit.status, 'hit');
    if (hit.status === 'hit') assert.equal(fs.statSync(hit.file).mode & 0o222, 0);
    assert.deepEqual(await cache.put(k, art, meta), {stored: false, reason: 'already cached'});
    assert.equal(cache.status().entries.length, 1);
  });

  test('a changed artifact is rejected, quarantined, and missed with the reason', async () => {
    const {cache, art, meta, state} = setup();
    const k = key('b');
    await cache.put(k, art, meta);
    const file = path.join(cache.entryDir(k), 'artifact.mov');
    fs.chmodSync(file, 0o644);
    fs.writeFileSync(file, 'frameZ');
    const r = await cache.lookup(k, EXPECT);
    assert.equal(r.status, 'miss');
    if (r.status === 'miss') assert.match(r.reason, /quarantined: artifact damaged/);
    assert.ok(!fs.existsSync(cache.entryDir(k)));
    assert.equal(fs.readdirSync(path.join(state, 'cache', 'quarantine')).length, 1);
  });

  test('damaged metadata, a missing file, other expectations or a bad video are misses', async () => {
    const reasons: string[] = [];
    for (const damage of ['metadata', 'missing', 'expect', 'video'] as const) {
      const {cache, art, meta} = setup({verify: damage === 'video' ? () => ['7 frames instead of 30'] : okVerify});
      const k = key(damage);
      await cache.put(k, art, meta);
      if (damage === 'metadata') fs.writeFileSync(path.join(cache.entryDir(k), 'metadata.json'), '{');
      if (damage === 'missing') fs.rmSync(path.join(cache.entryDir(k), 'artifact.mov'));
      const r = await cache.lookup(k, damage === 'expect' ? {...EXPECT, frames: 31} : EXPECT);
      assert.equal(r.status, 'miss', damage);
      if (r.status === 'miss') reasons.push(r.reason);
    }
    assert.match(reasons[0] ?? '', /metadata unreadable/);
    assert.match(reasons[1] ?? '', /artifact missing/);
    assert.match(reasons[2] ?? '', /different frames/);
    assert.match(reasons[3] ?? '', /7 frames instead of 30/);
  });

  test('not stored when over its size limit or when the disk is nearly full', async () => {
    const big = setup({maxBytes: 3});
    assert.match((await big.cache.put(key('c'), big.art, big.meta)).reason ?? '', /exceed its limit/);
    const full = setup({free: 50});
    assert.match((await full.cache.put(key('d'), full.art, full.meta)).reason ?? '', /disk space/);
    assert.equal(big.cache.status().entries.length + full.cache.status().entries.length, 0);
  });

  test('keys that are not SHA-256 hex are refused (no path tricks)', () => {
    const {cache} = setup();
    for (const k of ['../x', `${key('e')}/..`, 'ABC', ''.padEnd(64, 'g')]) assert.throws(() => cache.entryDir(k));
    assert.ok(KEY.test(key('e')));
  });

  test('prune: dry run removes nothing; pinned and locked entries are kept; only cache entries are deleted', async () => {
    const {cache, art, meta, state} = setup();
    const ks = ['p1', 'p2', 'p3', 'p4'].map(key);
    for (const [i, k] of ks.entries()) {
      await cache.put(k, art, meta);
      fs.writeFileSync(path.join(cache.entryDir(k), 'last-used'), new Date(Date.UTC(2026, 0, i + 1)).toISOString());
    }
    const outsider = path.join(cache.root, 'not-a-key');
    fs.mkdirSync(outsider);
    const sibling = path.join(state, 'keep.txt');
    fs.writeFileSync(sibling, 'x');

    const dry = await cache.prune({maxBytes: 0, dryRun: true});
    assert.equal(dry.candidates.length, 4);
    assert.deepEqual(dry.removed, []);
    assert.equal(cache.status().entries.length, 4);

    const held = await acquireLock(path.join(state, 'locks', `${ks[1]}.lock`), 'in use');
    const real = await cache.prune({maxBytes: 0, dryRun: false, pinned: new Set([ks[0] ?? ''])});
    held.release();
    assert.deepEqual(real.skipped, [ks[1]]);
    assert.deepEqual(real.removed.sort(), [ks[2], ks[3]].sort());
    assert.deepEqual(
      cache
        .status()
        .entries.map((e) => e.key)
        .sort(),
      [ks[0], ks[1]].sort(),
    );
    assert.ok(fs.existsSync(outsider) && fs.existsSync(sibling));
  });

  test('prune by age and least recent use', async () => {
    const {cache, art, meta} = setup();
    const [old, recent] = [key('old'), key('recent')];
    await cache.put(old, art, meta);
    await cache.put(recent, art, meta);
    fs.writeFileSync(path.join(cache.entryDir(old), 'last-used'), new Date(Date.now() - 40 * 86400_000).toISOString());
    const r = await cache.prune({olderThanDays: 30, dryRun: false});
    assert.deepEqual(r.removed, [old]);
    const lru = await cache.prune({maxBytes: 1, dryRun: true});
    assert.deepEqual(
      lru.candidates.map((c) => c.key),
      [recent],
    );
  });
});

describe('checkpoints', () => {
  const cp = (runId: string): Checkpoint => ({
    schema: 1,
    runId,
    projectFile: '/p.json',
    projectId: 'p',
    profile: 'final',
    snapshotDigest: 's',
    snapshotParts: {project: 'a'},
    finalKey: 'f',
    createdAt: '',
    updatedAt: '',
    units: [{id: 'u', key: key('u'), startFrame: 0, endFrame: 30, status: 'pending'}],
    assembly: {status: 'pending'},
    finished: false,
  });

  test('written and read back; run ids are checked', () => {
    const state = tmpDir();
    const id = newRunId(new Date(2026, 11, 21, 9, 5, 7));
    assert.match(id, /^20261221-090507-[0-9a-f]{6}$/);
    assert.ok(RUN_ID.test(id));
    assert.throws(() => runDir(state, '../../etc'), /not a run id/);
    const dir = runDir(state, id);
    fs.mkdirSync(dir, {recursive: true});
    saveCheckpoint(dir, cp(id));
    assert.equal(readCheckpoint(dir).units[0]?.status, 'pending');
    assert.deepEqual(
      fs.readdirSync(dir).filter((f) => f !== 'checkpoint.json'),
      [],
      'no temporary files left',
    );
    assert.deepEqual(
      listRuns(state, {projectId: 'p'}).map((r) => r.runId),
      [id],
    );
    assert.deepEqual(listRuns(state, {projectId: 'other'}), []);
  });

  test('a damaged or foreign checkpoint is an error, never half-trusted', () => {
    const state = tmpDir();
    for (const [name, content] of [
      ['20260101-000000-aaaaaa', '{"schema":1,'],
      ['20260101-000000-bbbbbb', JSON.stringify({...cp('x'), schema: 2})],
      ['20260101-000000-cccccc', JSON.stringify({...cp('x'), units: [{id: 'u', key: 'k', status: 'done'}]})],
    ] as const) {
      const dir = runDir(state, name);
      fs.mkdirSync(dir, {recursive: true});
      fs.writeFileSync(path.join(dir, 'checkpoint.json'), content);
      assert.throws(
        () => readCheckpoint(dir),
        (e: unknown) => e instanceof ToolError && /cannot be read|damaged/.test(e.message),
      );
    }
    assert.ok(listRuns(state).every((r) => r.cp === null && r.problem));
  });
});

describe('resource budget', () => {
  const info = (o: Partial<SystemInfo> = {}): SystemInfo => ({
    platform: 'linux',
    cpus: 8,
    cgroupCpus: null,
    totalMemory: 16 * 1024 ** 3,
    availableMemory: 8 * 1024 ** 3,
    memorySource: 'test',
    cgroupMemoryLimit: null,
    cgroupMemoryUsed: null,
    ...o,
  });

  test('half the CPUs, limited by memory', () => {
    assert.equal(decideConcurrency(info()).concurrency, 4);
    assert.equal(decideConcurrency(info({availableMemory: 2.5 * 1024 ** 3})).concurrency, 2);
    assert.equal(decideConcurrency(info({cpus: 1})).concurrency, 1);
  });

  test('container limits count', () => {
    assert.equal(decideConcurrency(info({cgroupCpus: 2})).concurrency, 1);
    const d = decideConcurrency(info({cgroupMemoryLimit: 3 * 1024 ** 3, cgroupMemoryUsed: 0.5 * 1024 ** 3}));
    assert.equal(d.concurrency, 2);
    assert.match(d.reasons.join(' '), /container memory limit/);
  });

  test('refuses when even one tab does not fit, and impossible requests', () => {
    assert.throws(() => decideConcurrency(info({availableMemory: 1024 ** 3})), /Not enough memory/);
    // Amounts close together stay distinguishable (1.93 against 1.95 GB once showed as "1.9 GB" twice).
    assert.throws(
      () => decideConcurrency(info({availableMemory: 1.93 * 1024 ** 3})),
      /needs about 1\.20 GB and 0\.75 GB is kept for the system, 1\.95 GB in all; 1\.93 GB is free \(0\.02 GB short\)/,
    );
    assert.throws(() => decideConcurrency(info(), {memoryBudget: 1024 ** 3}), /--memory-budget 1\.00 GB is below the 1\.20 GB/);
    assert.throws(() => decideConcurrency(info(), {requested: 9}), /more than the 8 CPUs/);
    assert.throws(() => decideConcurrency(info(), {requested: 0}), /at least 1/);
    assert.throws(() => decideConcurrency(info(), {memoryBudget: 32 * 1024 ** 3}), /more than this computer has/);
  });

  test('an explicit request above the memory estimate is allowed with a warning', () => {
    const d = decideConcurrency(info({availableMemory: 2.5 * 1024 ** 3}), {requested: 6});
    assert.equal(d.concurrency, 6);
    assert.match(d.warnings.join(' '), /above the memory estimate/);
  });

  test('parsers', () => {
    assert.equal(parseCpuMax('max 100000'), null);
    assert.equal(parseCpuMax('150000 100000'), 1.5);
    const vm =
      'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:  100.\nPages active: 5.\nPages inactive:  200.\nPages speculative: 10.\nPages purgeable: 4.\n';
    assert.equal(parseVmStat(vm), 314 * 16384);
    assert.equal(parseVmStat('nonsense'), null);
  });

  test('only clear signs of running out of memory are retried', () => {
    assert.ok(looksLikeResourceExhaustion('Error: Page crashed!'));
    assert.ok(looksLikeResourceExhaustion('Protocol error: Target closed'));
    assert.ok(!looksLikeResourceExhaustion('TypeError: x is undefined'));
    assert.ok(!looksLikeResourceExhaustion('process exited with signal SIGKILL'));
  });

  test('process tree memory', () => {
    const ps = ' 10 1 1000\n 11 10 2000\n 12 11 500\n 13 1 9999\n 14 12 1\n';
    assert.deepEqual(treeRss(ps, 10), {rss: 3501 * 1024, processes: 4});
    assert.deepEqual(treeRss(ps, 42), {rss: 0, processes: 0});
  });
});

describe('joining', () => {
  test('sounds are placed by sample at 48 kHz, so they line up with frames exactly', () => {
    assert.equal(frameToSample(30, 30), 48000);
    assert.equal(frameToSample(1, 25), 1920);
    // 29.97 fps: 1001 frames are 1001 × 1001 × 1.6 = 1603201.6 samples, rounded to the nearest.
    assert.equal(frameToSample(1001, 30000 / 1001), 1603202);
    const j = planJoin({
      units: ["/tmp/a b/it's.mov", '/tmp/b.mov'],
      listFile: '/tmp/list.txt',
      fps: 30,
      totalFrames: 90,
      sounds: [
        {file: '/m.wav', startFrame: 15, endFrame: 75, trimStartFrames: 3, gain: 0.5, fadeInFrames: 0, fadeOutFrames: 15},
        {file: '/n.wav', startFrame: 0, endFrame: 90, trimStartFrames: 0, gain: 1, fadeInFrames: 30, fadeOutFrames: 0},
      ],
      preset: 'medium',
      crf: 18,
      output: '/out.mp4',
    });
    assert.equal(j.listText, "file '/tmp/a b/it'\\''s.mov'\nfile '/tmp/b.mov'\n");
    const f = j.filter.join(';');
    assert.match(f, /atrim=start_sample=4800:end_sample=100800/);
    assert.match(f, /adelay=delays=24000S:all=1/);
    assert.match(f, /afade=t=out:start_sample=72000:nb_samples=24000/);
    assert.match(f, /atrim=end_sample=144000/);
    assert.match(f, /amix=inputs=2:normalize=0/);
    assert.ok(j.args.includes('-frames:v') && j.args[j.args.indexOf('-frames:v') + 1] === '90');
    assert.ok(!f.includes('loudnorm'));
  });
});

describe('assets', () => {
  const project = (assets: Record<string, {path: string; kind: string}>) =>
    parseProject({
      schemaVersion: 1,
      id: 'a',
      video: {width: 320, height: 180, fps: 30},
      assets,
      scenes: [{id: 's', type: 'title', durationFrames: 30, props: {title: 't'}}],
    }).project;

  // Creating symbolic links needs extra rights on Windows.
  test.skipIf(process.platform === 'win32')('missing, empty, folder and escaping assets are all reported at once', async () => {
    const d = tmpDir();
    const outside = tmpDir();
    fs.mkdirSync(path.join(d, 'public'), {recursive: true});
    fs.writeFileSync(path.join(outside, 'secret.png'), 'x');
    fs.symlinkSync(path.join(outside, 'secret.png'), path.join(d, 'public', 'link.png'));
    fs.writeFileSync(path.join(d, 'public', 'empty.png'), '');
    fs.mkdirSync(path.join(d, 'public', 'dir.png'));
    fs.mkdirSync(path.join(d, 'media'));
    fs.writeFileSync(path.join(d, 'media', 'in-media.png'), 'x');
    fs.symlinkSync(path.join(d, 'media', 'in-media.png'), path.join(d, 'public', 'sneaky.png'));
    const p = project({
      gone: {path: 'public/gone.png', kind: 'image'},
      link: {path: 'public/link.png', kind: 'image'},
      empty: {path: 'public/empty.png', kind: 'image'},
      dir: {path: 'public/dir.png', kind: 'image'},
      sneaky: {path: 'public/sneaky.png', kind: 'image'},
    });
    await assert.rejects(resolveAssets(d, p, 'p.json'), (e: unknown) => {
      assert.ok(e instanceof ToolError);
      assert.match(e.message, /gone: public\/gone\.png does not exist/);
      assert.match(e.message, /link: .*outside the project folder/);
      assert.match(e.message, /empty: .*is empty/);
      assert.match(e.message, /dir: .*not a file/);
      assert.match(e.message, /sneaky: .*outside public/);
      return true;
    });
  });

  test('assets are identified by their bytes', async () => {
    const d = tmpDir();
    fs.mkdirSync(path.join(d, 'public'));
    fs.writeFileSync(path.join(d, 'public', 'a.png'), 'pixels');
    const r = await resolveAssets(d, project({a: {path: 'public/a.png', kind: 'image'}}), 'p.json');
    assert.equal(r.a?.sha256, key('pixels'));
    assert.equal(r.a?.size, 6);
  });
});

describe('settings', () => {
  test('state folder and cache size from the environment', () => {
    assert.equal(projectSettings({}, '/repo').stateDir, path.join('/repo', '.open-docu-kit'));
    assert.equal(projectSettings({ODK_STATE_DIR: '/x/state'}, '/repo').stateDir, path.resolve('/x/state'));
    assert.equal(projectSettings({ODK_CACHE_MAX_GB: '2'}, '/repo').cacheMaxBytes, 2 * 1024 ** 3);
    assert.match(projectSettings({ODK_CACHE_MAX_GB: 'lots'}, '/repo').errors.join(), /ODK_CACHE_MAX_GB/);
  });
  test('sizes', () => {
    assert.equal(parseBytes('4G', 'x'), 4 * 1024 ** 3);
    assert.equal(parseBytes('512M', 'x'), 512 * 1024 ** 2);
    assert.equal(parseBytes('1000', 'x'), 1000);
    for (const bad of ['', 'G', '-1G', '4T', '0']) assert.throws(() => parseBytes(bad, 'x'), bad);
  });
});
