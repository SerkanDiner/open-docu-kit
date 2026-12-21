// Running other programs (FFmpeg, ffprobe, Python, …) and turning every way they can fail into a clear message.
// These helpers never exit the process; the CLI decides that.
import {spawn, spawnSync} from 'node:child_process';

export type RunResult = {
  /** true only for a normal exit with status 0 */
  ok: boolean;
  status: number | null;
  signal: NodeJS.Signals | null;
  /** the spawn error, for example ENOENT when the program is missing */
  error: Error | undefined;
  /** empty when output was not captured */
  stdout: string;
  /** empty when output was not captured */
  stderr: string;
  /** a one-line description of the failure, null on success */
  problem: string | null;
};

export type RunSync = (command: string, args: string[], options?: RunSyncOptions) => RunResult;
export type RunSyncOptions = {cwd?: string; timeoutMs?: number; maxBuffer?: number};

let active = 0;
/** How many children started with `run` are still running. */
export const childrenRunning = (): number => active;

/**
 * Describes why a finished child process did not succeed, or returns null when it did.
 * Covers the cases that `if (r.status)` misses: a spawn error, a null status and a signal.
 */
export function describeFailure(command: string, r: {status: number | null; signal?: NodeJS.Signals | null; error?: Error | undefined}): string | null {
  if (r.error) {
    const code = (r.error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return `${command} was not found. Install it and make sure it is on your PATH (pnpm run doctor).`;
    return `${command} could not be started: ${r.error.message}`;
  }
  if (r.signal) return `${command} was stopped by signal ${r.signal}.`;
  if (r.status === null || r.status === undefined) return `${command} ended without an exit status.`;
  if (r.status !== 0) return `${command} exited with status ${r.status}.`;
  return null;
}

/** Runs a program and waits for it, capturing its output. For short calls such as ffprobe. */
export const runSync: RunSync = (command, args, options = {}) => {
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
};

/**
 * Runs a program asynchronously. With `inherit`, its output goes straight to the terminal (FFmpeg progress).
 * If this Node process receives SIGINT or SIGTERM while waiting, the child is stopped too.
 */
export function run(command: string, args: string[], options: {cwd?: string; inherit?: boolean} = {}): Promise<RunResult> {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let error: Error | undefined;
    let settled = false;
    let interrupted: NodeJS.Signals | null = null;
    const child = spawn(command, args, {
      cwd: options.cwd,
      stdio: options.inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const forward = (sig: NodeJS.Signals) => {
      interrupted = sig;
      if (!child.killed) child.kill(sig);
    };
    active++;
    process.on('SIGINT', forward);
    process.on('SIGTERM', forward);
    const finish = (status: number | null, signal: NodeJS.Signals | null) => {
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
    child.stdout?.setEncoding('utf8').on('data', (d: string) => {
      stdout += d;
    });
    child.stderr?.setEncoding('utf8').on('data', (d: string) => {
      stderr += d;
    });
    child.on('error', (e) => {
      error = e;
      // 'close' may not follow a spawn error, so settle here as well.
      finish(null, null);
    });
    child.on('close', finish);
  });
}

/** The last lines of a program's error output, for error messages. */
export function tail(text: string, lines = 12): string {
  return text.trim().split('\n').slice(-lines).join('\n');
}
