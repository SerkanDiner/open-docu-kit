// Measuring a render while it runs: the peak memory of this process and everything it started (browser,
// encoder), sampled with `ps`. Limits, stated in every report: resident memory (RSS) counts pages shared
// between processes once per process, so the sum is an upper bound; a peak shorter than the sampling
// interval can be missed; Windows is not supported (null).
import {spawn} from 'node:child_process';

export type TreeSample = {rss: number; processes: number};

/** Sums RSS (bytes) of `root` and all its descendants from `ps -A -o pid=,ppid=,rss=` output (rss in KB). */
export function treeRss(psOutput: string, root: number): TreeSample {
  const kids = new Map<number, number[]>();
  const rss = new Map<number, number>();
  for (const line of psOutput.split('\n')) {
    const [pid, ppid, kb] = line.trim().split(/\s+/).map(Number);
    if (!pid || ppid === undefined || kb === undefined || Number.isNaN(kb)) continue;
    rss.set(pid, kb * 1024);
    kids.set(ppid, [...(kids.get(ppid) ?? []), pid]);
  }
  let total = 0;
  let processes = 0;
  const stack = [root];
  const seen = new Set<number>();
  while (stack.length) {
    const p = stack.pop() as number;
    if (seen.has(p)) continue;
    seen.add(p);
    if (rss.has(p)) {
      total += rss.get(p) ?? 0;
      processes++;
    }
    stack.push(...(kids.get(p) ?? []));
  }
  return {rss: total, processes};
}

function samplePs(): Promise<string | null> {
  return new Promise((resolve) => {
    let out = '';
    const c = spawn('ps', ['-A', '-o', 'pid=,ppid=,rss='], {stdio: ['ignore', 'pipe', 'ignore']});
    c.stdout.setEncoding('utf8').on('data', (d: string) => {
      out += d;
    });
    // A sample that takes longer than this is dropped rather than left running.
    const limit = setTimeout(() => c.kill('SIGKILL'), 5000);
    c.on('error', () => resolve(null));
    c.on('close', (code) => {
      clearTimeout(limit);
      resolve(code === 0 ? out : null);
    });
  });
}

/** Samples the process tree every `intervalMs` until stopped. Returns the peak, or null where `ps` is missing. */
export function startMonitor(intervalMs = 500): {stop: () => Promise<{peakRss: number; peakProcesses: number; samples: number; intervalMs: number} | null>} {
  if (process.platform === 'win32') return {stop: async () => null};
  let peakRss = 0;
  let peakProcesses = 0;
  let samples = 0;
  let failed = false;
  let busy: Promise<void> = Promise.resolve();
  const tick = () => {
    busy = samplePs().then((out) => {
      if (out === null) {
        failed = true;
        return;
      }
      const s = treeRss(out, process.pid);
      samples++;
      if (s.rss > peakRss) peakRss = s.rss;
      if (s.processes > peakProcesses) peakProcesses = s.processes;
    });
  };
  tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref();
  return {
    async stop() {
      clearInterval(timer);
      await busy;
      return failed && samples === 0 ? null : {peakRss, peakProcesses, samples, intervalMs};
    },
  };
}
