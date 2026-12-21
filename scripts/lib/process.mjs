// Running other programs (FFmpeg, ffprobe, …) and turning every way they can fail into a clear message.
// These helpers never exit the process; the command-line entry points decide that.
import {spawn, spawnSync} from 'node:child_process';

let active = 0;
/** How many children started with `run` are still running. */
export const childrenRunning = () => active;

/**
 * @typedef {object} RunResult
 * @property {boolean} ok true only for a normal exit with status 0
 * @property {number | null} status
 * @property {NodeJS.Signals | null} signal
 * @property {Error | undefined} error the spawn error, for example ENOENT when the program is missing
 * @property {string} stdout empty when output was not captured
 * @property {string} stderr empty when output was not captured
 * @property {string | null} problem a one-line description of the failure, null on success
 */

/**
 * Describes why a finished child process did not succeed, or returns null when it did.
 * Covers the cases that `if (r.status)` misses: a spawn error, a null status and a signal.
 * @param {string} command
 * @param {{status: number | null, signal?: NodeJS.Signals | null, error?: Error | undefined}} r
 * @returns {string | null}
 */
export function describeFailure(command, r) {
  if (r.error) {
    const code = /** @type {NodeJS.ErrnoException} */ (r.error).code;
    if (code === 'ENOENT') return `${command} was not found. Install it and make sure it is on your PATH (npm run doctor).`;
    return `${command} could not be started: ${r.error.message}`;
  }
  if (r.signal) return `${command} was stopped by signal ${r.signal}.`;
  if (r.status === null || r.status === undefined) return `${command} ended without an exit status.`;
  if (r.status !== 0) return `${command} exited with status ${r.status}.`;
  return null;
}

/**
 * Runs a program and waits for it, capturing its output. For short calls such as ffprobe.
 * @param {string} command
 * @param {string[]} args
 * @param {{cwd?: string, timeoutMs?: number, maxBuffer?: number}} [options]
 * @returns {RunResult}
 */
export function runSync(command, args, options = {}) {
  const r = spawnSync(command, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    timeout: options.timeoutMs,
    maxBuffer: options.maxBuffer ?? 64 * 1024 * 1024,
    windowsHide: true,
  });
  const result = {status: r.status, signal: r.signal, error: r.error};
  const problem = describeFailure(command, result);
  return {...result, ok: problem === null, stdout: r.stdout ?? '', stderr: r.stderr ?? '', problem};
}

/**
 * Runs a program asynchronously. With `inherit`, its output goes straight to the terminal (FFmpeg progress).
 * If this Node process receives SIGINT or SIGTERM while waiting, the child is stopped too.
 * @param {string} command
 * @param {string[]} args
 * @param {{cwd?: string, inherit?: boolean}} [options]
 * @returns {Promise<RunResult>}
 */
export function run(command, args, options = {}) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    /** @type {Error | undefined} */
    let error;
    let settled = false;
    /** @type {NodeJS.Signals | null} */
    let interrupted = null;
    const child = spawn(command, args, {
      cwd: options.cwd,
      stdio: options.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    /** @param {NodeJS.Signals} sig */
    const forward = (sig) => {
      interrupted = sig;
      if (!child.killed) child.kill(sig);
    };
    active++;
    process.on('SIGINT', forward);
    process.on('SIGTERM', forward);
    /** @param {number | null} status @param {NodeJS.Signals | null} signal */
    const finish = (status, signal) => {
      if (settled) return;
      settled = true;
      active--;
      process.off('SIGINT', forward);
      process.off('SIGTERM', forward);
      const result = {status, signal, error};
      // FFmpeg exits with 255 when it is interrupted; say what really happened.
      const problem = interrupted ? `${command} was interrupted (${interrupted}).` : describeFailure(command, result);
      resolve({...result, ok: problem === null, stdout, stderr, problem});
    };
    child.stdout?.setEncoding('utf8').on('data', (d) => (stdout += d));
    child.stderr?.setEncoding('utf8').on('data', (d) => (stderr += d));
    child.on('error', (e) => {
      error = e;
      // 'close' may not follow a spawn error, so settle here as well.
      finish(null, null);
    });
    child.on('close', finish);
  });
}

/**
 * The last lines of a program's error output, for error messages.
 * @param {string} text
 * @param {number} [lines]
 */
export function tail(text, lines = 12) {
  return text.trim().split('\n').slice(-lines).join('\n');
}
