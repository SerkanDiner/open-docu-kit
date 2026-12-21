// The local render cache: finished, verified units by content key.
//
//   <state>/cache/v1/<key>/artifact.mov    the unit (read-only, never changed after publication)
//   <state>/cache/v1/<key>/metadata.json   what it is and how it was checked
//   <state>/cache/v1/<key>/last-used       touched on every reuse (for pruning)
//   <state>/cache/quarantine/              damaged entries moved aside
//   <state>/locks/<key>.lock               held while an entry is written, checked or removed
//
// An entry is built in <state>/tmp and renamed into place in one step, so a reader sees a complete entry
// or none. Before reuse, the key, metadata, SHA-256 and the video's frames, size and rate are checked;
// anything wrong is a cache miss with the reason, and the entry is quarantined.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {messageOf} from '../core/errors.ts';
import {sha256File} from '../core/hash.ts';
import {acquireLock} from '../files/lock.ts';

export const STORE_VERSION = 'v1';
export const KEY = /^[0-9a-f]{64}$/;

export type Expectation = {frames: number; width: number; height: number; fps: number};
/** Checks a video against an expectation; returns problems (empty when right). */
export type VerifyMedia = (file: string, expect: Expectation) => string[];

export type EntryMeta = {
  schema: 1;
  key: string;
  sha256: string;
  size: number;
  expect: Expectation;
  unit: {id: string; sceneIds: string[]};
  producer: Record<string, string | number>;
  createdAt: string;
};

export type Lookup = {status: 'hit'; file: string; meta: EntryMeta} | {status: 'miss'; reason: string};
export type Limits = {maxBytes: number; minFreeBytes: number};

export const DEFAULT_LIMITS: Limits = {maxBytes: 10 * 1024 ** 3, minFreeBytes: 2 * 1024 ** 3};

const dirSize = (dir: string): number =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, {withFileTypes: true})
        .reduce((n, e) => n + (e.isDirectory() ? dirSize(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0)
    : 0;

/** Free bytes on the file system that holds `dir`, or null when it cannot be read. */
export function freeBytes(dir: string): number | null {
  try {
    const s = fs.statfsSync(dir);
    return Number(s.bavail) * Number(s.bsize);
  } catch {
    return null;
  }
}

export function openCache(
  stateDir: string,
  {verify, limits = DEFAULT_LIMITS, free = freeBytes}: {verify: VerifyMedia; limits?: Limits; free?: (dir: string) => number | null},
) {
  const root = path.join(stateDir, 'cache', STORE_VERSION);
  const quarantineDir = path.join(stateDir, 'cache', 'quarantine');
  const tmpDir = path.join(stateDir, 'tmp');
  const lockFile = (key: string) => path.join(stateDir, 'locks', `${key}.lock`);
  const entryDir = (key: string) => {
    if (!KEY.test(key)) throw new Error(`not a cache key: ${key}`);
    return path.join(root, key);
  };

  function quarantine(key: string, why: string): void {
    const dir = entryDir(key);
    if (!fs.existsSync(dir)) return;
    const to = path.join(quarantineDir, `${key}-${Date.now()}-${process.pid}`);
    try {
      fs.mkdirSync(quarantineDir, {recursive: true});
      fs.renameSync(dir, to);
      fs.writeFileSync(path.join(to, 'reason.txt'), `${why}\n`);
    } catch {
      // The quarantine folder can vanish under a concurrent prune: the damaged entry must go either way.
      fs.rmSync(fs.existsSync(dir) ? dir : to, {recursive: true, force: true});
    }
  }

  /** Checks an entry without the lock. Returns the problem, or null when it is good. */
  async function check(key: string, expect: Expectation): Promise<{problem: string | null; meta?: EntryMeta; file: string}> {
    const dir = entryDir(key);
    const file = path.join(dir, 'artifact.mov');
    let meta: EntryMeta;
    try {
      meta = JSON.parse(fs.readFileSync(path.join(dir, 'metadata.json'), 'utf8')) as EntryMeta;
    } catch (e) {
      return {problem: `metadata unreadable (${messageOf(e)})`, file};
    }
    if (meta.schema !== 1 || meta.key !== key) return {problem: 'metadata does not belong to this key', file};
    if (JSON.stringify(meta.expect) !== JSON.stringify(expect)) return {problem: 'stored for different frames, size or rate', file};
    if (!fs.existsSync(file)) return {problem: 'artifact missing', file};
    const {sha256, size} = await sha256File(file);
    if (size !== meta.size || sha256 !== meta.sha256)
      return {problem: `artifact damaged (checksum ${sha256.slice(0, 12)} ≠ ${meta.sha256.slice(0, 12)})`, file};
    const problems = verify(file, expect);
    if (problems.length) return {problem: `artifact is not right: ${problems.join('; ')}`, file};
    return {problem: null, meta, file};
  }

  return {
    root,
    entryDir,

    /** A verified entry for `key`, or a miss with the reason. A damaged entry is quarantined. */
    async lookup(key: string, expect: Expectation): Promise<Lookup> {
      if (!fs.existsSync(entryDir(key))) return {status: 'miss', reason: 'not in the cache'};
      const lock = await acquireLock(lockFile(key), 'checking a cache entry', {timeoutMs: 120_000});
      try {
        if (!fs.existsSync(entryDir(key))) return {status: 'miss', reason: 'not in the cache'};
        const c = await check(key, expect);
        if (c.problem || !c.meta) {
          quarantine(key, c.problem ?? 'unknown');
          return {status: 'miss', reason: `cache entry rejected and quarantined: ${c.problem}`};
        }
        fs.writeFileSync(path.join(entryDir(key), 'last-used'), new Date().toISOString());
        return {status: 'hit', file: c.file, meta: c.meta};
      } finally {
        lock.release();
      }
    },

    /**
     * Stores a verified unit (hard-linked when possible, so it takes no extra space while the run's copy
     * exists). Returns why it was not stored when the cache budget or free disk space does not allow it.
     */
    async put(key: string, artifact: string, meta: Omit<EntryMeta, 'schema' | 'key' | 'createdAt'>): Promise<{stored: boolean; reason?: string}> {
      const dest = entryDir(key);
      if (fs.existsSync(dest)) return {stored: false, reason: 'already cached'};
      const used = dirSize(root);
      if (used + meta.size > limits.maxBytes)
        return {
          stored: false,
          reason: `the cache would exceed its limit (${(used / 1024 ** 3).toFixed(1)} of ${(limits.maxBytes / 1024 ** 3).toFixed(1)} GB used); run: pnpm project cache prune`,
        };
      fs.mkdirSync(root, {recursive: true});
      const f = free(root);
      if (f !== null && f - meta.size < limits.minFreeBytes)
        return {stored: false, reason: `less than ${(limits.minFreeBytes / 1024 ** 3).toFixed(1)} GB of disk space would be left`};
      const lock = await acquireLock(lockFile(key), 'writing a cache entry', {timeoutMs: 120_000});
      const staging = path.join(tmpDir, `entry-${key}-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
      try {
        if (fs.existsSync(dest)) return {stored: false, reason: 'already cached'};
        fs.mkdirSync(staging, {recursive: true});
        const target = path.join(staging, 'artifact.mov');
        try {
          fs.linkSync(artifact, target);
        } catch {
          fs.copyFileSync(artifact, target);
        }
        fs.chmodSync(target, 0o444);
        const full: EntryMeta = {schema: 1, key, createdAt: new Date().toISOString(), ...meta};
        fs.writeFileSync(path.join(staging, 'metadata.json'), `${JSON.stringify(full, null, 2)}\n`);
        fs.writeFileSync(path.join(staging, 'last-used'), full.createdAt);
        fs.renameSync(staging, dest);
        return {stored: true};
      } catch (e) {
        return {stored: false, reason: `could not write the cache entry: ${messageOf(e)}`};
      } finally {
        fs.rmSync(staging, {recursive: true, force: true});
        lock.release();
      }
    },

    /** Entries, bytes and quarantined entries. */
    status() {
      const keys = fs.existsSync(root) ? fs.readdirSync(root).filter((k) => KEY.test(k)) : [];
      const entries = keys.map((key) => {
        const dir = path.join(root, key);
        let lastUsed = 0;
        try {
          lastUsed = Date.parse(fs.readFileSync(path.join(dir, 'last-used'), 'utf8')) || fs.statSync(dir).mtimeMs;
        } catch {
          lastUsed = fs.statSync(dir).mtimeMs;
        }
        return {key, bytes: dirSize(dir), lastUsed};
      });
      const quarantined = fs.existsSync(quarantineDir) ? fs.readdirSync(quarantineDir).length : 0;
      return {root, entries, bytes: entries.reduce((n, e) => n + e.bytes, 0), quarantined, quarantineBytes: dirSize(quarantineDir), limits};
    },

    /**
     * Chooses entries to remove: older than `olderThanDays`, then least recently used until the cache fits
     * in `maxBytes`. Pinned keys (in use by a running render) and entries locked by another process are kept.
     * With dryRun nothing is removed. Only folders named by a cache key inside the cache are ever deleted,
     * plus the quarantine folder.
     */
    async prune({
      maxBytes = limits.maxBytes,
      olderThanDays,
      dryRun,
      pinned = new Set<string>(),
    }: {
      maxBytes?: number;
      olderThanDays?: number;
      dryRun: boolean;
      pinned?: Set<string>;
    }) {
      const st = this.status();
      const sorted = [...st.entries].sort((a, b) => a.lastUsed - b.lastUsed);
      const chosen: typeof sorted = [];
      let remaining = st.bytes;
      const cutoff = olderThanDays === undefined ? null : Date.now() - olderThanDays * 86400_000;
      for (const e of sorted) {
        if (pinned.has(e.key)) continue;
        const old = cutoff !== null && e.lastUsed < cutoff;
        if (old || remaining > maxBytes) {
          chosen.push(e);
          remaining -= e.bytes;
        }
      }
      const removed: string[] = [];
      const skipped: string[] = [];
      if (!dryRun) {
        for (const e of chosen) {
          let lock: Awaited<ReturnType<typeof acquireLock>>;
          try {
            lock = await acquireLock(lockFile(e.key), 'pruning the cache', {timeoutMs: 0});
          } catch {
            skipped.push(e.key);
            continue;
          }
          try {
            fs.rmSync(entryDir(e.key), {recursive: true, force: true});
            removed.push(e.key);
          } finally {
            lock.release();
          }
        }
        if (fs.existsSync(quarantineDir)) fs.rmSync(quarantineDir, {recursive: true, force: true});
      }
      return {candidates: chosen, removed, skipped, bytesBefore: st.bytes, quarantineBytes: st.quarantineBytes};
    },
  };
}

export type Cache = ReturnType<typeof openCache>;
