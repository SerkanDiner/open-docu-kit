// Writing results safely: write to a unique temporary file next to the destination, check it,
// then move it into place in one step. A failed run never replaces or deletes an earlier good file.
// Two runs writing the same destination at once each use their own temporary file; the last one
// to finish successfully wins.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {childrenRunning} from '../process/run.ts';

/** Temporary files and folders this process owns and must remove if it stops early. */
const owned = new Set<string>();
let hooked = false;
/** Exit code for the signal that interrupted this process (130 for Ctrl+C), or 0. */
let interruptedWith = 0;
export const interruptedExitCode = (): number => interruptedWith;

function removeOwned(): void {
  for (const p of owned) {
    try {
      fs.rmSync(p, {force: true, recursive: true});
    } catch {
      // best effort while exiting
    }
  }
}

type Holder = (signal: 'SIGINT' | 'SIGTERM') => void;
const holders = new Set<Holder>();

/**
 * While held, the first Ctrl+C or SIGTERM calls `onSignal` instead of ending the process, so long work can
 * be cancelled cleanly. A second signal still ends the process at once. Returns the function that lets go.
 */
export function holdInterrupts(onSignal: Holder): () => void {
  hookExit();
  holders.add(onSignal);
  return () => holders.delete(onSignal);
}

function hookExit(): void {
  if (hooked) return;
  hooked = true;
  process.on('exit', removeOwned);
  let signals = 0;
  for (const [sig, code] of [
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ] as const) {
    process.on(sig, () => {
      signals++;
      interruptedWith = code;
      removeOwned();
      // While a child started by process/run.ts runs, it receives the signal too and the command fails
      // through its normal error path, which cleans up. A holder (a project render) is told instead, so it
      // can cancel its work and record where it stopped. Otherwise (or on a second signal) stop now.
      for (const h of holders) h(sig);
      if ((childrenRunning() === 0 && holders.size === 0) || signals > 1) process.exit(code);
    });
  }
}

/**
 * Where to write so that `dest` is updated: if `dest` is a symbolic link the user made, its target,
 * so the link stays a link. Otherwise `dest` itself.
 */
export function writeTarget(dest: string): string {
  try {
    if (fs.lstatSync(dest).isSymbolicLink()) return path.resolve(path.dirname(dest), fs.readlinkSync(dest));
  } catch {
    // does not exist yet
  }
  return dest;
}

/**
 * A unique temporary path in the destination's folder (same file system, so the final rename is atomic).
 * Keeps the extension, because FFmpeg and Remotion choose the container from it.
 * The file is removed automatically if the process exits before `publish`.
 */
export function stagingPath(dest: string): string {
  hookExit();
  const target = writeTarget(dest);
  const dir = path.dirname(target);
  const ext = path.extname(target);
  const base = path.basename(target, ext);
  const p = path.join(dir, `.${base}.${process.pid}-${crypto.randomBytes(4).toString('hex')}.partial${ext}`);
  owned.add(p);
  return p;
}

/** Removes `p` (a file or folder) automatically if the process exits or is interrupted before `release(p)`. */
export function ownTemporary(p: string): void {
  hookExit();
  owned.add(p);
}

/** Stops tracking `p` and removes it. */
export function release(p: string): void {
  fs.rmSync(p, {force: true, recursive: true});
  owned.delete(p);
}

/** Moves a finished temporary file over the destination. */
export function publish(staged: string, dest: string): void {
  fs.renameSync(staged, writeTarget(dest));
  owned.delete(staged);
}

/** Removes a temporary file after a failure. The destination is not touched. */
export function discard(staged: string): void {
  fs.rmSync(staged, {force: true});
  owned.delete(staged);
}

/** Writes text or bytes to a file through a temporary file. */
export function writeFileSafely(dest: string, data: string | Uint8Array): void {
  const tmp = stagingPath(dest);
  try {
    fs.writeFileSync(tmp, data);
    publish(tmp, dest);
  } catch (e) {
    discard(tmp);
    throw e;
  }
}

/**
 * Writes a small file so that after a crash or power loss it holds either the old or the new content in
 * full: written to a temporary file, flushed to disk, renamed over the destination, and the folder flushed
 * (where the system allows it).
 */
export function writeFileDurably(dest: string, data: string): void {
  const tmp = stagingPath(dest);
  try {
    const fd = fs.openSync(tmp, 'w');
    try {
      fs.writeFileSync(fd, data);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    publish(tmp, dest);
    try {
      const dir = fs.openSync(path.dirname(dest), 'r');
      try {
        fs.fsyncSync(dir);
      } finally {
        fs.closeSync(dir);
      }
    } catch {
      // Some systems cannot flush a folder; the rename itself is still atomic.
    }
  } catch (e) {
    discard(tmp);
    throw e;
  }
}
