// This process's own child processes, and stopping one with everything it started. Used to clean up a
// browser that never finished starting: Remotion starts it in its own process group and, when it does not
// answer in time, gives up without stopping it.
import {spawnSync} from 'node:child_process';
import {type RunSync, runSync} from './run.ts';

export type Child = {pid: number; command: string};

/**
 * Children of `parent`, bounded to 5 s: from ps on POSIX, from PowerShell's Get-CimInstance on Windows (built
 * into every supported Windows; not yet run on a real Windows machine). An empty list if neither answers.
 */
export function childProcesses(parent = process.pid, runner: RunSync = runSync, platform: NodeJS.Platform = process.platform): Child[] {
  const r =
    platform === 'win32'
      ? runner(
          'powershell',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            `Get-CimInstance Win32_Process -Filter 'ParentProcessId=${parent}' | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.ExecutablePath)" }`,
          ],
          {timeoutMs: 5000},
        )
      : runner('ps', ['-A', '-o', 'pid=,ppid=,args='], {timeoutMs: 5000});
  if (!r.ok) return [];
  const out: Child[] = [];
  for (const line of r.stdout.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(line);
    if (m && Number(m[2]) === parent) out.push({pid: Number(m[1]), command: m[3] ?? ''});
  }
  return out;
}

/**
 * Stops a process and the processes it started, at once (SIGKILL). On POSIX the whole process group is
 * killed when the process leads one (Remotion starts browsers that way), else the process itself; on
 * Windows taskkill /T stops the tree. A process that is already gone is ignored.
 */
export function killTree(pid: number, platform: NodeJS.Platform = process.platform): void {
  if (platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], {windowsHide: true, timeout: 10_000});
    return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // already gone
    }
  }
}

/**
 * Runs `start`; if it fails, kills every new child whose command looks like a browser (those started
 * during `start`, which may still be running). Returns what `start` returns.
 */
export async function cleanUpChildrenOnFailure<T>(start: () => Promise<T>, looksLikeBrowser: (command: string) => boolean): Promise<T> {
  const before = new Set(childProcesses().map((c) => c.pid));
  try {
    return await start();
  } catch (e) {
    for (const c of childProcesses()) if (!before.has(c.pid) && looksLikeBrowser(c.command)) killTree(c.pid);
    throw e;
  }
}
