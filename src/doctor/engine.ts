// The render engine's part of doctor: which platform this is and how well it is supported, which settings
// are in force and where they came from, which FFmpeg, ffprobe, encoders and browser would be used, and
// (with --probe) whether GPU rendering and hardware encoding really work here. Built from facts the CLI
// gathers, so it can be tested without hardware.
import {type EngineSettings, type H264Encoder, isHardwareEncoder} from '../config/engine.ts';
import type {Check, Level} from './checks.ts';

export type Support = 'verified' | 'expected' | 'experimental' | 'unsupported';

export type PlatformSupport = {platform: string; status: Support; note: string};

/**
 * What has really been run on each platform (docs/platform-support.md). "verified": real renders were run and
 * checked there; "expected": the same software is published for it and nothing specific is known against
 * it, but no render has been run; "experimental": it may work, with known gaps; "unsupported": Remotion
 * publishes no browser for it.
 */
export const PLATFORM_SUPPORT: Record<string, Omit<PlatformSupport, 'platform'>> = {
  'darwin-arm64': {
    status: 'verified',
    note: 'Real renders checked on Apple M1 (macOS 26): CPU and GPU rendering (ANGLE on Metal), libx264 and VideoToolbox encoding.',
  },
  'darwin-x64': {status: 'expected', note: 'Remotion publishes its browser for Intel Macs; no render has been run on one.'},
  'linux-x64': {status: 'expected', note: 'CI runs the tests and a real CPU render on Ubuntu; GPU rendering and hardware encoding are untested.'},
  'linux-arm64': {status: 'expected', note: 'Remotion publishes its browser for Linux on Arm; no render has been run on one.'},
  'win32-x64': {status: 'experimental', note: 'CI runs the tests on Windows; no real render has been checked there.'},
  'win32-arm64': {status: 'experimental', note: 'Remotion’s Windows browser is x64 only and runs under emulation; untested.'},
};

export function supportFor(platform: string, arch: string): PlatformSupport {
  const id = `${platform}-${arch}`;
  return {platform: id, ...(PLATFORM_SUPPORT[id] ?? {status: 'unsupported', note: 'Remotion publishes no browser for this platform.'})};
}

export type ToolFacts = {
  /** the file that runs, or null when it was not found */
  path: string | null;
  overridden: boolean;
  version: string | null;
  archs: string[];
  fit: 'native' | 'emulated' | 'incompatible' | 'unknown';
  problems: string[];
};

export type EncoderFacts = {
  listed: H264Encoder[];
  candidates: H264Encoder[];
  tests: {encoder: H264Encoder; ok: boolean; problem: string | null; ms: number}[] | null;
};

export type BrowserFacts = {
  source: string;
  executable: string | null;
  chromeMode: string;
  version: string | null;
  problems: string[];
  warnings: string[];
};

export type ProbeFacts = {gl: string; ok: boolean; gpu: boolean; renderer: string | null; ms: number; problem: string | null};

export type EngineFacts = {
  support: PlatformSupport;
  os: string;
  cpus: number;
  totalMemory: number;
  freeMemory: number;
  settings: EngineSettings;
  ffmpeg: ToolFacts;
  ffprobe: ToolFacts;
  encoders: EncoderFacts;
  browser: BrowserFacts;
  /** null without --probe */
  probes: ProbeFacts[] | null;
  cache: {dir: string; entries: number; bytes: number; freeBytes: number | null} | null;
  /** the GL back ends rendering would use */
  gls: {gpu: string; cpu: string};
};

const gb = (n: number) => `${(n / 1024 ** 3).toFixed(1)} GB`;
const from = (s: {source: string; name: string}) => (s.source === 'default' ? 'default' : `${s.name}, ${s.source}`);

/** The engine facts as doctor lines. Only things that stop rendering are required; the rest are notes. */
export function engineChecks(f: EngineFacts): Check[] {
  const checks: Check[] = [];
  const add = (level: Level, ok: boolean, label: string, hint?: string) => checks.push({level, group: 'project render', ok, label, hint});
  const s = f.settings;
  add('note', f.support.status !== 'unsupported', `Platform ${f.support.platform}: ${f.support.status}. ${f.support.note}`);
  add('note', true, `${f.os}; ${f.cpus} CPUs; ${gb(f.totalMemory)} memory, ${gb(f.freeMemory)} free`);
  for (const e of s.errors) add('required', false, e, 'Fix the setting named; doctor lists where each one came from.');
  add('note', true, `Rendering: ${s.render.value} (${from(s.render)}); GPU back end gl=${f.gls.gpu}, CPU back end gl=${f.gls.cpu}`);
  add('note', true, `Encoding: ${s.encoder.value ?? s.encode.value} (${from(s.encoder.value ? s.encoder : s.encode)})`);
  add(
    'note',
    true,
    `Browser timeout ${s.browserTimeoutMs.value / 1000} s (${from(s.browserTimeoutMs)}); CPU budget ${s.cpuBudget.value ?? 'all'}; memory budget ${s.memoryBudget.value === null ? 'automatic' : gb(s.memoryBudget.value)}; concurrency ${s.concurrency.value ?? 'automatic'}`,
  );
  for (const [name, t] of [
    ['FFmpeg', f.ffmpeg],
    ['ffprobe', f.ffprobe],
  ] as const) {
    if (t.problems.length) add('required', false, `${name}: ${t.problems.join(' ')}`);
    else
      add(
        'note',
        true,
        `${name}${t.overridden ? ' (override)' : ''}: ${t.path ?? 'not found'}${t.version ? `, ${t.version}` : ''}${t.archs.length ? ` [${t.archs.join(', ')}${t.fit === 'emulated' ? ', emulated' : ''}]` : ''}`,
      );
  }
  const hw = f.encoders.candidates.map((c) => {
    const test = f.encoders.tests?.find((x) => x.encoder === c);
    const listed = f.encoders.listed.includes(c);
    return `${c}: ${!listed ? 'not in this FFmpeg' : test ? (test.ok ? `works (test encode ${test.ms} ms)` : `fails (${test.problem})`) : 'in this FFmpeg, not tested (doctor --probe)'}`;
  });
  add('note', true, `Hardware encoders for this platform: ${hw.join('; ') || 'none known'}`);
  const wantsHw = s.encode.value === 'gpu' || (s.encoder.value !== null && isHardwareEncoder(s.encoder.value));
  if (wantsHw && f.encoders.tests) {
    const works = f.encoders.tests.some((t) => t.ok && (s.encoder.value === null || t.encoder === s.encoder.value));
    add(
      'required',
      works,
      `Hardware encoding asked for (${from(s.encoder.value ? s.encoder : s.encode)})`,
      'No hardware encoder passed its test encode here; use auto or cpu.',
    );
  }
  const b = f.browser;
  if (b.problems.length) add('required', false, `Browser: ${b.problems.join(' ')}`, 'Leave the browser setting empty to use Remotion’s own browser.');
  else
    add(
      'note',
      true,
      `Browser: ${b.source === 'remotion' ? 'Remotion’s own' : b.source}${b.executable ? ` ${b.executable}` : ''}${b.version ? ` (${b.version})` : b.source === 'remotion' ? ' (downloaded on first render)' : ''}, mode ${b.chromeMode}`,
    );
  for (const w of b.warnings) add('note', false, w);
  if (f.probes)
    for (const p of f.probes)
      add('note', p.ok, p.ok ? `gl=${p.gl}: ${p.gpu ? 'GPU' : 'CPU'} — ${p.renderer} (${p.ms} ms)` : `gl=${p.gl}: the browser did not start (${p.problem})`);
  if (f.probes && s.render.value === 'gpu') {
    const gpu = f.probes.find((p) => p.gl === f.gls.gpu);
    add('required', Boolean(gpu?.ok && gpu.gpu), `GPU rendering asked for (${from(s.render)})`, 'The browser gets no GPU here; use auto or cpu.');
  }
  if (!f.probes) add('note', true, 'Run doctor --probe to start the browser and test the encoders (a few seconds).');
  if (f.cache)
    add(
      'note',
      true,
      `Cache ${f.cache.dir}: ${f.cache.entries} entries, ${gb(f.cache.bytes)}${f.cache.freeBytes === null ? '' : `; ${gb(f.cache.freeBytes)} free on its disk`}`,
    );
  return checks;
}
