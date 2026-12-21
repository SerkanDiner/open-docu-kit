// Writing results safely: write to a unique temporary file next to the destination, check it,
// then move it into place in one step. A failed run never replaces or deletes an earlier good file.
// Two runs writing the same destination at once each use their own temporary file; the last one
// to finish successfully wins.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {childrenRunning} from './process.mjs';

/** Temporary files this process owns and must remove if it stops early. */
const owned = new Set();
let hooked = false;
/** Exit code for the signal that interrupted this process (130 for Ctrl+C), or 0. */
let interruptedWith = 0;
export const interruptedExitCode = () => interruptedWith;

function removeOwned() {
  for (const p of owned) {
    try {
      fs.rmSync(p, {force: true, recursive: true});
    } catch {
      // best effort while exiting
    }
  }
}

function hookExit() {
  if (hooked) return;
  hooked = true;
  process.on('exit', removeOwned);
  let signals = 0;
  for (const [sig, code] of /** @type {const} */ ([
    ['SIGINT', 130],
    ['SIGTERM', 143],
  ])) {
    process.on(sig, () => {
      signals++;
      interruptedWith = code;
      removeOwned();
      // While a child started by process.mjs runs, it receives the signal too and the command fails
      // through its normal error path, which cleans up. Otherwise (or on a second signal) stop now.
      if (childrenRunning() === 0 || signals > 1) process.exit(code);
    });
  }
}

/**
 * A unique temporary path in the destination's folder (same file system, so the final rename is atomic).
 * Keeps the extension, because FFmpeg and Remotion choose the container from it.
 * The file is removed automatically if the process exits before `publish`.
 * @param {string} dest
 * @returns {string}
 */
export function stagingPath(dest) {
  hookExit();
  dest = writeTarget(dest);
  const dir = path.dirname(dest);
  const ext = path.extname(dest);
  const base = path.basename(dest, ext);
  const p = path.join(dir, `.${base}.${process.pid}-${crypto.randomBytes(4).toString('hex')}.partial${ext}`);
  owned.add(p);
  return p;
}

/**
 * Removes `p` (a file or folder) automatically if the process exits or is interrupted before `release(p)`.
 * @param {string} p
 */
export function ownTemporary(p) {
  hookExit();
  owned.add(p);
}

/** Stops tracking `p` and removes it. @param {string} p */
export function release(p) {
  fs.rmSync(p, {force: true, recursive: true});
  owned.delete(p);
}

/**
 * Where to write so that `dest` is updated: if `dest` is a symbolic link the user made, its target,
 * so the link stays a link. Otherwise `dest` itself.
 * @param {string} dest
 */
export function writeTarget(dest) {
  try {
    if (fs.lstatSync(dest).isSymbolicLink()) return path.resolve(path.dirname(dest), fs.readlinkSync(dest));
  } catch {
    // does not exist yet
  }
  return dest;
}

/**
 * Moves a finished temporary file over the destination.
 * @param {string} staged
 * @param {string} dest
 */
export function publish(staged, dest) {
  fs.renameSync(staged, writeTarget(dest));
  owned.delete(staged);
}

/**
 * Removes a temporary file after a failure. The destination is not touched.
 * @param {string} staged
 */
export function discard(staged) {
  fs.rmSync(staged, {force: true});
  owned.delete(staged);
}

/**
 * Writes text or bytes to a file through a temporary file.
 * @param {string} dest
 * @param {string | Uint8Array} data
 */
export function writeFileSafely(dest, data) {
  const tmp = stagingPath(dest);
  try {
    fs.writeFileSync(tmp, data);
    publish(tmp, dest);
  } catch (e) {
    discard(tmp);
    throw e;
  }
}
