// How many frames to render at once (Remotion's concurrency: browser tabs), from the CPUs and memory this
// process may really use, including container (cgroup) limits on Linux. Units are rendered one after
// another and FFmpeg runs only after rendering, so this one number is the whole parallelism of a render.
import fs from 'node:fs';
import os from 'node:os';
import {ToolError} from '../core/errors.ts';
import {runSync} from '../process/run.ts';

export type SystemInfo = {
  platform: string;
  /** CPUs this process may use (affinity), before any cgroup quota. */
  cpus: number;
  /** CPUs allowed by a cgroup quota, or null when there is none. */
  cgroupCpus: number | null;
  totalMemory: number;
  /** Memory available for new work, as well as the system can tell. */
  availableMemory: number;
  /** How availableMemory was found, for the report. */
  memorySource: string;
  /** A cgroup memory limit and current use, or null when there is none. */
  cgroupMemoryLimit: number | null;
  cgroupMemoryUsed: number | null;
};

/**
 * Memory a render needs: the Node process with the bundler plus the browser, and each extra tab. These are
 * cautious first estimates for 1920x1080, not yet measured with the project renderer (see "Limitations" in
 * docs/phase-2-implementation-report.md); --memory-budget overrides them.
 */
export const MEMORY_MODEL = {baseBytes: 1.2 * 1024 ** 3, perTabBytes: 0.35 * 1024 ** 3, headroomBytes: 0.75 * 1024 ** 3};

const readNumber = (file: string): number | null => {
  try {
    const t = fs.readFileSync(file, 'utf8').trim();
    if (t === 'max') return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
};

/** cgroup v2 CPU quota ("max" or "quota period" in cpu.max) as a number of CPUs. */
export function parseCpuMax(text: string): number | null {
  const [quota, period] = text.trim().split(/\s+/);
  if (!quota || quota === 'max') return null;
  const q = Number(quota);
  const p = Number(period ?? 100000);
  return q > 0 && p > 0 ? q / p : null;
}

/** macOS: free + inactive + speculative + purgeable pages from vm_stat, which the system can hand out at once. */
export function parseVmStat(text: string): number | null {
  const size = Number(/page size of (\d+) bytes/.exec(text)?.[1]);
  if (!size) return null;
  const pages = (name: string) => Number(new RegExp(`Pages ${name}:\\s+(\\d+)`).exec(text)?.[1] ?? 0);
  const n = pages('free') + pages('inactive') + pages('speculative') + pages('purgeable');
  return n > 0 ? n * size : null;
}

export function readSystemInfo(): SystemInfo {
  const platform = process.platform;
  const cpus = os.availableParallelism();
  const totalMemory = os.totalmem();
  let availableMemory = os.freemem();
  let memorySource = 'os.freemem()';
  let cgroupCpus: number | null = null;
  let cgroupMemoryLimit: number | null = null;
  let cgroupMemoryUsed: number | null = null;
  if (platform === 'linux') {
    try {
      cgroupCpus = parseCpuMax(fs.readFileSync('/sys/fs/cgroup/cpu.max', 'utf8'));
    } catch {
      cgroupCpus = null;
    }
    cgroupMemoryLimit = readNumber('/sys/fs/cgroup/memory.max');
    cgroupMemoryUsed = readNumber('/sys/fs/cgroup/memory.current');
    try {
      const m = /MemAvailable:\s+(\d+) kB/.exec(fs.readFileSync('/proc/meminfo', 'utf8'));
      if (m?.[1]) {
        availableMemory = Number(m[1]) * 1024;
        memorySource = '/proc/meminfo MemAvailable';
      }
    } catch {
      // keep os.freemem()
    }
  } else if (platform === 'darwin') {
    const r = runSync('vm_stat', [], {timeoutMs: 10_000});
    const v = r.ok ? parseVmStat(r.stdout) : null;
    if (v) {
      availableMemory = v;
      memorySource = 'vm_stat (free + inactive + speculative + purgeable)';
    }
  }
  return {platform, cpus, cgroupCpus, totalMemory, availableMemory, memorySource, cgroupMemoryLimit, cgroupMemoryUsed};
}

export type Decision = {concurrency: number; reasons: string[]; warnings: string[]; usableCpus: number; memoryBudget: number};

const gb = (n: number) => `${(n / 1024 ** 3).toFixed(1)} GB`;
/** Two decimals, for messages where one decimal would make different amounts look equal. */
const gb2 = (n: number) => `${(n / 1024 ** 3).toFixed(2)} GB`;

/**
 * Concurrency = the smallest of: half the usable CPUs (the browser and the encoder need the rest), what the
 * memory budget allows, and the user's cap. A CPU budget (--cpu-budget) lowers the usable CPUs first. An explicit request above the CPU limit is refused; above the
 * memory estimate it is allowed with a warning (the estimate is approximate). When even one tab does not
 * fit, the render is refused instead of risking the machine.
 */
export function decideConcurrency(
  info: SystemInfo,
  o: {requested?: number | null; memoryBudget?: number | null; cpuBudget?: number | null; model?: typeof MEMORY_MODEL} = {},
): Decision {
  const model = o.model ?? MEMORY_MODEL;
  const reasons: string[] = [];
  const warnings: string[] = [];
  if (o.cpuBudget != null && (!Number.isInteger(o.cpuBudget) || o.cpuBudget < 1)) throw new ToolError('--cpu-budget must be a whole number of at least 1.');
  const machine = Math.max(1, Math.floor(Math.min(info.cpus, info.cgroupCpus ?? Number.POSITIVE_INFINITY)));
  const usableCpus = Math.min(machine, o.cpuBudget ?? machine);
  const cpuSafe = Math.max(1, Math.floor(usableCpus / 2));
  reasons.push(
    `${usableCpus} usable CPU${usableCpus === 1 ? '' : 's'}${info.cgroupCpus !== null ? ` (container quota ${info.cgroupCpus})` : ''}${o.cpuBudget != null && o.cpuBudget < machine ? ` (CPU budget ${o.cpuBudget} of ${machine})` : ''} → at most ${cpuSafe}`,
  );

  let available = info.availableMemory;
  if (info.cgroupMemoryLimit !== null) {
    const room = info.cgroupMemoryLimit - (info.cgroupMemoryUsed ?? 0);
    if (room < available) {
      available = room;
      reasons.push(`container memory limit ${gb(info.cgroupMemoryLimit)}, ${gb(room)} free in it`);
    }
  }
  let budget = available - model.headroomBytes;
  if (o.memoryBudget != null) {
    if (o.memoryBudget > info.totalMemory)
      throw new ToolError(`--memory-budget ${gb(o.memoryBudget)} is more than this computer has (${gb(info.totalMemory)}).`);
    if (o.memoryBudget > available) warnings.push(`--memory-budget ${gb(o.memoryBudget)} is more than is free now (${gb(available)}); the system may swap.`);
    budget = o.memoryBudget;
    reasons.push(`memory budget ${gb(budget)} (--memory-budget)`);
  } else reasons.push(`${gb(available)} memory free (${info.memorySource}), ${gb(model.headroomBytes)} kept for the system`);
  const memSafe = Math.floor((budget - model.baseBytes) / model.perTabBytes) + 1;
  if (memSafe < 1) {
    const hint = 'Close other programs, or set a budget explicitly with --memory-budget 2G if you know there is room.';
    if (o.memoryBudget != null)
      throw new ToolError(`--memory-budget ${gb2(budget)} is below the ${gb2(model.baseBytes)} that a browser with one tab needs.`, {hint});
    const need = model.baseBytes + model.headroomBytes;
    const free = Math.max(0, available);
    throw new ToolError(
      `Not enough memory to render: a browser with one tab needs about ${gb2(model.baseBytes)} and ${gb2(model.headroomBytes)} is kept for the system, ${gb2(need)} in all; ${gb2(free)} is free (${gb2(need - free)} short).`,
      {hint},
    );
  }
  reasons.push(`memory allows ${memSafe} (about ${gb(model.baseBytes)} + ${gb(model.perTabBytes)} per tab)`);

  let concurrency = Math.min(cpuSafe, memSafe);
  if (o.requested != null) {
    if (!Number.isInteger(o.requested) || o.requested < 1) throw new ToolError('--concurrency must be a whole number of at least 1.');
    if (o.requested > usableCpus) throw new ToolError(`--concurrency ${o.requested} is more than the ${usableCpus} CPUs this process may use.`);
    if (o.requested > memSafe)
      warnings.push(`--concurrency ${o.requested} is above the memory estimate (${memSafe}); watch for the system running out of memory.`);
    concurrency = o.requested;
    reasons.push(`--concurrency ${o.requested} requested`);
  }
  return {concurrency, reasons, warnings, usableCpus, memoryBudget: budget};
}

/**
 * True for renderer failures that look like the machine ran out of memory or the browser was killed for it.
 * A plain non-zero exit or SIGKILL alone is not enough evidence: those are not retried.
 */
export function looksLikeResourceExhaustion(message: string): boolean {
  return /out of memory|ENOMEM|Cannot allocate memory|JavaScript heap|Page crashed|Target closed|Aw, Snap|SIGKILL.*memory|memory.*SIGKILL/i.test(message);
}
