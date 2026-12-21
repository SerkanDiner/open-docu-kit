// Cross-process locks as files created with O_EXCL ("wx"): only one process can create the file.
// A lock is taken over only when its owner is provably gone: same host and no process with its pid.
// Age alone never counts as proof. A lock from another host (a shared folder) is never taken over.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ToolError} from '../core/errors.ts';

/** How long an unreadable lock file is assumed to be still being written by its creator. */
export const UNREADABLE_GRACE_MS = 10_000;

export type LockOwner = {pid: number; host: string; token: string; createdAt: string; purpose: string};
export type Lock = {file: string; owner: LockOwner; release: () => void};

/** True when a process with this pid exists on this machine (EPERM means it exists but belongs to another user). */
export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export function readOwner(file: string): LockOwner | null {
  try {
    const o = JSON.parse(fs.readFileSync(file, 'utf8')) as LockOwner;
    return typeof o.pid === 'number' && typeof o.token === 'string' ? o : null;
  } catch {
    return null;
  }
}

/** Why a lock file is not stale, or null when its owner is provably gone (or the file is unreadable garbage). */
export function lockHeld(owner: LockOwner | null, alive: (pid: number) => boolean = processAlive): string | null {
  if (!owner) return null;
  if (owner.host !== os.hostname()) return `held by process ${owner.pid} on another computer (${owner.host})`;
  return alive(owner.pid) ? `held by process ${owner.pid} (${owner.purpose}, since ${owner.createdAt})` : null;
}

function tryCreate(file: string, owner: LockOwner): boolean {
  try {
    fs.writeFileSync(file, JSON.stringify(owner), {flag: 'wx'});
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw e;
  }
}

/** A lock file as seen at one moment: its owner (null while unreadable) and which file it was. */
export type Seen = {owner: LockOwner | null; ino: number; mtimeMs: number};

/** The lock file now, or null when there is none. */
export function see(file: string): Seen | null {
  try {
    const st = fs.statSync(file);
    return {owner: readOwner(file), ino: st.ino, mtimeMs: st.mtimeMs};
  } catch {
    return null;
  }
}

/**
 * Removes `file` only if it is still the file that was seen: the same owner token or, for a file that was
 * unreadable, still unreadable with the same inode and change time. A lock that another process has just
 * created (and may not have written yet) is a different file, and stays.
 */
function removeIfSame(file: string, seen: Seen): void {
  const now = see(file);
  if (!now) return;
  const same = seen.owner ? now.owner?.token === seen.owner.token : now.owner === null && now.ino === seen.ino && now.mtimeMs === seen.mtimeMs;
  if (same) fs.rmSync(file, {force: true});
}

/** True when nobody holds the lock seen: its owner is provably gone, or it stayed unreadable past the grace. */
function abandoned(seen: Seen, alive: (pid: number) => boolean): boolean {
  if (seen.owner === null) return Date.now() - seen.mtimeMs >= UNREADABLE_GRACE_MS;
  return lockHeld(seen.owner, alive) === null;
}

/**
 * Removes a stale lock, guarded by a second lock so that two processes cannot both decide the same lock is
 * stale and then remove a fresh one another process has just taken. Exported for tests.
 */
export function reapStale(file: string, stale: Seen, alive: (pid: number) => boolean): void {
  const reaper = `${file}.reap`;
  const me: LockOwner = {
    pid: process.pid,
    host: os.hostname(),
    token: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    purpose: 'removing a stale lock',
  };
  if (!tryCreate(reaper, me)) {
    // Another process is reaping, or crashed while reaping: its reap lock is checked like any lock,
    // including the grace for a file that is still being written.
    const other = see(reaper);
    if (other && abandoned(other, alive)) removeIfSame(reaper, other);
    return;
  }
  try {
    removeIfSame(file, stale);
  } finally {
    const mine = see(reaper);
    if (mine?.owner?.token === me.token) fs.rmSync(reaper, {force: true});
  }
}

/**
 * Takes the lock at `file`, waiting up to `timeoutMs` while another live process holds it. Throws a ToolError
 * naming the holder when the wait ends. The returned release removes the file only if it is still ours.
 */
export async function acquireLock(
  file: string,
  purpose: string,
  {timeoutMs = 0, pollMs = 200, alive = processAlive}: {timeoutMs?: number; pollMs?: number; alive?: (pid: number) => boolean} = {},
): Promise<Lock> {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const owner: LockOwner = {pid: process.pid, host: os.hostname(), token: crypto.randomUUID(), createdAt: new Date().toISOString(), purpose};
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (tryCreate(file, owner)) {
      return {
        file,
        owner,
        release: () => {
          if (readOwner(file)?.token === owner.token) fs.rmSync(file, {force: true});
        },
      };
    }
    const current = see(file);
    if (!current) continue; // released just now: try again
    // An unreadable lock may be one another process has created but not yet written: wait for that.
    const held = current.owner === null ? 'being created by another process' : lockHeld(current.owner, alive);
    if (abandoned(current, alive)) {
      reapStale(file, current, alive);
      continue;
    }
    if (Date.now() >= deadline) throw new ToolError(`${path.basename(file)} is ${held}.`, {hint: `If that process is really gone, delete ${file}.`});
    await new Promise((r) => setTimeout(r, pollMs));
  }
}
