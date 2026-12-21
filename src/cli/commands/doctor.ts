// pnpm run doctor [--strict-assets] [--json] [--probe] [engine options]: checks this computer. Exits with 1 when
// something required is missing; optional things only print a warning. It never downloads anything. Without
// --probe it only reads files and asks programs for their versions; --probe also starts the browser once
// per GL back end and test-encodes one second with each hardware encoder (a few seconds).
import fs from 'node:fs';
import os from 'node:os';
import {openCache} from '../../cache/store.ts';
import {H264_ENCODERS, type H264Encoder, resolveEngine, type Setting} from '../../config/engine.ts';
import {readConfig, renderSettings} from '../../config/env.ts';
import {ROOT} from '../../config/paths.ts';
import {messageOf} from '../../core/errors.ts';
import {type Check, collectChecks, doctorExitCode} from '../../doctor/checks.ts';
import {type EngineFacts, engineChecks, supportFor, type ToolFacts} from '../../doctor/engine.ts';
import {hardwareCandidates, listedEncoders, testEncoder} from '../../ffmpeg/encoders.ts';
import {renderStage} from '../../pipeline/acceleration.ts';
import {QUICK_MS, runSync} from '../../process/run.ts';
import {archFit, checkExecutable, findOnPath, readExecutableHeader, setToolPath, type ToolName} from '../../process/tools.ts';
import {PROFILES} from '../../project/profile.ts';
import {type BrowserChoice, remotionBrowser, resolveBrowser} from '../../renderer/browsers.ts';
import {probeBackend} from '../../renderer/project.ts';
import {parseArgs} from '../args.ts';
import {ENGINE_VALUES, engineOptions} from '../engine.ts';

export const exitWhenDone = true;

const line = (c: Check): void => {
  const tag = c.level === 'note' ? (c.ok ? ' note ' : ' warn ') : c.ok ? '  ok  ' : c.level === 'required' ? ' MISS ' : ' warn ';
  console.log(tag + c.label + (c.level !== 'note' && !c.ok ? `   [needed for: ${c.group}]` : '') + (!c.ok && c.hint ? `\n        ${c.hint}` : ''));
};

/** Describes FFmpeg or ffprobe: the override (checked) or the one on PATH, its version and CPU type. */
function toolFacts(name: ToolName, setting: Setting<string | null>): ToolFacts {
  let file: string | null;
  const problems: string[] = [];
  if (setting.value !== null) {
    const check = checkExecutable(setting.value, setting.name);
    problems.push(...check.problems);
    file = check.path;
    if (check.ok) setToolPath(name, check.path);
  } else file = findOnPath(name, process.env);
  let archs: string[] = [];
  let fit: ToolFacts['fit'] = 'unknown';
  if (file && fs.existsSync(file) && fs.statSync(file).isFile()) {
    const fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(4096);
    const n = fs.readSync(fd, head, 0, head.length, 0);
    fs.closeSync(fd);
    const info = readExecutableHeader(head.subarray(0, n));
    archs = info.archs;
    fit = archFit(info, process.platform, process.arch);
  }
  let version: string | null = null;
  if (!problems.length && file) {
    const r = runSync(name, ['-version'], {timeoutMs: QUICK_MS});
    const first = (r.stdout.split('\n')[0] ?? '').trim();
    if (r.ok && first.startsWith(`${name} version`)) version = first.split(' ').slice(0, 3).join(' ');
    else problems.push(`${setting.value ? setting.name : name} ${file} ${r.ok ? `is not ${name}` : `does not run: ${r.problem}`}.`);
  }
  return {path: file, overridden: setting.value !== null, version, archs, fit, problems};
}

async function engineFacts(values: Map<string, string>, probe: boolean): Promise<EngineFacts> {
  const settings = resolveEngine({cli: engineOptions(values), env: process.env});
  const ffmpeg = toolFacts('ffmpeg', settings.ffmpeg);
  const ffprobe = toolFacts('ffprobe', settings.ffprobe);
  const listed = ffmpeg.problems.length ? new Set<string>() : listedEncoders();
  const candidates = hardwareCandidates(process.platform);
  const quality = {preset: PROFILES.final.x264Preset, crf: PROFILES.final.crf};
  const tests = probe && !ffmpeg.problems.length ? candidates.filter((c) => listed.has(c)).map((c) => testEncoder(c, quality)) : null;
  let choice: BrowserChoice | null = null;
  const browser: EngineFacts['browser'] = {source: 'remotion', executable: null, chromeMode: 'headless-shell', version: null, problems: [], warnings: []};
  try {
    const b = settings.browserExecutable;
    choice = await resolveBrowser(b.value, b.value === null ? 'browser' : b.name, {env: process.env});
    Object.assign(browser, {...choice, executable: choice.executable ?? remotionBrowser()?.executable ?? null});
  } catch (e) {
    browser.problems.push(messageOf(e));
  }
  const stage = renderStage(settings.render.value, settings);
  const probes =
    probe && choice
      ? [
          await probeBackend({browser: choice, gl: stage.gpuGl, timeoutMs: settings.browserTimeoutMs.value}),
          await probeBackend({browser: choice, gl: stage.cpuGl, timeoutMs: settings.browserTimeoutMs.value}),
        ]
      : null;
  let cache: EngineFacts['cache'] = null;
  const st = readConfig(process.env).project;
  try {
    const status = openCache(st.stateDir, {verify: () => []}).status();
    const free = fs.existsSync(st.stateDir) ? fs.statfsSync(st.stateDir) : null;
    cache = {dir: st.stateDir, entries: status.entries.length, bytes: status.bytes, freeBytes: free ? free.bavail * free.bsize : null};
  } catch {
    cache = null;
  }
  return {
    support: supportFor(process.platform, process.arch),
    os: `${os.type()} ${os.release()} (${process.platform}-${process.arch}), Node.js ${process.versions.node}`,
    cpus: os.availableParallelism(),
    totalMemory: os.totalmem(),
    freeMemory: os.freemem(),
    settings,
    ffmpeg,
    ffprobe,
    encoders: {listed: H264_ENCODERS.filter((e): e is H264Encoder => listed.has(e)), candidates, tests},
    browser,
    probes,
    cache,
    gls: {gpu: stage.gpuGl, cpu: stage.cpuGl},
  };
}

export async function main(argv: string[]): Promise<void> {
  const {flags, values} = parseArgs(argv, {flags: ['strict-assets', 'json', 'probe'], values: ENGINE_VALUES});
  const checks = collectChecks({
    root: ROOT,
    env: process.env,
    nodeVersion: process.versions.node,
    totalMem: os.totalmem(),
    cpus: os.cpus().length,
    strictAssets: flags.has('strict-assets') || readConfig(process.env).strictAssets,
    settings: renderSettings,
  });
  const facts = await engineFacts(values, flags.has('probe'));
  const engine = engineChecks(facts);
  const code = doctorExitCode([...checks, ...engine]);
  if (flags.has('json')) {
    // Settings, paths and versions only: no environment values besides the engine's own settings.
    console.log(JSON.stringify({ok: code === 0, exitCode: code, checks: [...checks, ...engine], engine: facts}, null, 2));
    if (code) process.exitCode = 1;
    return;
  }
  console.log('Needed');
  checks.filter((c) => c.level === 'required').forEach(line);
  console.log('Optional');
  checks.filter((c) => c.level === 'optional').forEach(line);
  const notes = checks.filter((c) => c.level === 'note');
  if (notes.length) {
    console.log('Notes');
    notes.forEach(line);
  }
  console.log('Render engine (pnpm project render)');
  engine.forEach(line);
  console.log(code ? '\nSomething needed is missing (see MISS above).' : '\nAll needed parts are there.');
  if (code) process.exitCode = 1;
}
