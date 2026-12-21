// pnpm project validate|plan|render|runs|cache … : the project engine (docs/render-workflow.md).
import fs from 'node:fs';
import path from 'node:path';
import {openCache} from '../../cache/store.ts';
import {listRuns, RUN_ID} from '../../checkpoint/run-state.ts';
import {readConfig} from '../../config/env.ts';
import {ToolError} from '../../core/errors.ts';
import {parseNumber} from '../../core/validation.ts';
import {lockHeld, readOwner} from '../../files/lock.ts';
import {renderStage} from '../../pipeline/acceleration.ts';
import {DEFAULT_DEPS, decide, type Events, prepare, type RunSummary, renderProject} from '../../pipeline/render-project.ts';
import {readRenderConfig} from '../../project/load.ts';
import {parseArgs} from '../args.ts';
import {ENGINE_VALUES, setUpEngine} from '../engine.ts';

export const exitWhenDone = true;

export const USAGE = `Usage:
  pnpm project validate PROJECT.json
  pnpm project plan     PROJECT.json [--profile final|draft] [--no-cache] [--json] [--acceleration auto|gpu|cpu]
                                     [--browser-executable PATH|system|playwright]
  pnpm project render   PROJECT.json [--profile final|draft] [--no-cache] [--resume RUN-ID|latest]
                                     [--allow-placeholders] [--json]
                                     [--acceleration auto|gpu|cpu] [--render-acceleration M] [--encode-acceleration M]
                                     [--encoder libx264|h264_videotoolbox|h264_nvenc|h264_qsv|h264_amf|h264_vaapi]
                                     [--browser-executable PATH|system|playwright|remotion] [--browser-timeout SECONDS]
                                     [--ffmpeg-executable PATH] [--ffprobe-executable PATH]
                                     [--concurrency N] [--cpu-budget N] [--memory-budget 4G]
  Settings come from these options first, then the project's "render" block, then the environment
  (ODK_ACCELERATION, ODK_ENCODER, ODK_BROWSER_EXECUTABLE, ODK_FFMPEG, …; see docs/render-workflow.md).
  pnpm project runs     PROJECT.json
  pnpm project cache status
  pnpm project cache prune [--dry-run] [--max-gb N] [--older-than-days N]`;

const usage = (problem: string) => new ToolError(`${problem}\n${USAGE}`);
const mb = (n: number) => `${(n / 1024 ** 2).toFixed(0)} MB`;
const sec = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function profileOf(values: Map<string, string>): 'final' | 'draft' {
  const p = values.get('profile') ?? 'final';
  if (p !== 'final' && p !== 'draft') throw usage(`--profile must be final or draft (got "${p}").`);
  return p;
}

const humanEvents: Events = {log: (l) => console.log(l), warn: (l) => console.warn(`Warning: ${l}`)};
/** With --json, stdout holds only the JSON result; progress goes to stderr. */
const jsonEvents: Events = {log: (l) => console.error(l), warn: (l) => console.warn(`Warning: ${l}`)};

function printSummary(s: RunSummary): void {
  console.log(`\n${s.project} (${s.profile}): ${s.totalFrames} frames at ${s.fps} fps, ${s.size}`);
  for (const u of s.units)
    console.log(
      `  ${u.id.padEnd(28)} ${String(u.frames).padStart(5)} frames  ${u.action.padEnd(22)} ${sec(u.ms).padStart(7)}  ${u.action === 'rendered' ? u.reason : ''}`,
    );
  console.log(`Rendered ${s.rendered.units} unit(s), ${s.rendered.frames} frames; reused ${s.reused.units}, ${s.reused.frames} frames.`);
  if (s.concurrency) console.log(`Concurrency ${s.concurrency.concurrency}: ${s.concurrency.reasons.join('; ')}.`);
  const acc = s.acceleration;
  const drawn = Object.entries(acc.render.drawnWith).map(([gl, n]) => `${n} frames with gl=${gl}`);
  console.log(
    `Acceleration: rendering ${acc.render.mode} (${drawn.join(', ') || 'nothing drawn'}); encoding ${acc.encode.mode} → ${acc.encode.encoder ?? 'none'}.`,
  );
  for (const f of acc.fallbacks) console.log(`Fallback: ${f}`);
  for (const r of s.retries) console.log(`Retry: ${r}`);
  for (const c of s.cache) console.log(`Cache: ${c}`);
  const t = s.timings;
  console.log(
    `Time: total ${sec(t.total ?? 0)} (prepare ${sec(t.prepare ?? 0)}, bundle ${sec(t.bundle ?? 0)}, render ${sec(t.render ?? 0)}, cache checks ${sec(t.cacheCheck ?? 0)}, join ${sec(t.join ?? 0)}).`,
  );
  if (s.memory)
    console.log(
      `Peak memory of this process and its children: ${mb(s.memory.peakRss)} (RSS sum of up to ${s.memory.peakProcesses} processes, sampled every ${s.memory.intervalMs} ms; an upper bound).`,
    );
  console.log(`Run ${s.runId} → ${path.relative(process.cwd(), s.output)}`);
}

export async function main(argv: string[]): Promise<void> {
  const [sub, ...rest] = argv[0] === '--' ? argv.slice(1) : argv;
  const cfg = readConfig(process.env);
  const st = cfg.project;

  if (sub === 'cache') {
    const a = parseArgs(rest, {flags: ['dry-run'], values: ['max-gb', 'older-than-days']});
    const [what, ...extra] = a.positional;
    if (extra.length) throw usage(`Unexpected: ${extra.join(' ')}`);
    if (st.errors.length) throw new ToolError(st.errors.join('\n'));
    const cache = openCache(st.stateDir, {verify: DEFAULT_DEPS.verify, limits: {maxBytes: st.cacheMaxBytes, minFreeBytes: 2 * 1024 ** 3}});
    if (what === 'status') {
      const s = cache.status();
      console.log(`Cache: ${cache.root}`);
      console.log(`${s.entries.length} entries, ${mb(s.bytes)} of ${mb(s.limits.maxBytes)}; ${s.quarantined} quarantined (${mb(s.quarantineBytes)}).`);
      return;
    }
    if (what === 'prune') {
      const maxGb = a.values.get('max-gb');
      const days = a.values.get('older-than-days');
      // Entries used by a render that is running now are kept.
      const pinned = new Set<string>();
      for (const r of listRuns(st.stateDir))
        if (r.cp && lockHeld(readOwner(path.join(r.dir, 'lock'))) !== null) for (const k of r.cp.cacheKeys ?? []) pinned.add(k);
      const res = await cache.prune({
        dryRun: a.flags.has('dry-run'),
        pinned,
        ...(maxGb ? {maxBytes: parseNumber(maxGb, '--max-gb', {min: 0}) * 1024 ** 3} : {}),
        ...(days ? {olderThanDays: parseNumber(days, '--older-than-days', {min: 0})} : {}),
      });
      for (const c of res.candidates)
        console.log(
          `${a.flags.has('dry-run') ? 'would remove' : 'remove'} ${c.key.slice(0, 16)}…  ${mb(c.bytes)}  last used ${new Date(c.lastUsed).toISOString()}`,
        );
      if (a.flags.has('dry-run'))
        console.log(
          `${res.candidates.length} entries (${mb(res.candidates.reduce((n, c) => n + c.bytes, 0))}) would be removed; ${mb(res.quarantineBytes)} of quarantined entries too.`,
        );
      else console.log(`Removed ${res.removed.length} entries${res.skipped.length ? `; ${res.skipped.length} in use, kept` : ''}. Quarantine emptied.`);
      return;
    }
    throw usage('pnpm project cache needs status or prune.');
  }

  const a = parseArgs(rest, {
    flags: ['no-cache', 'json', 'allow-placeholders'],
    values: ['profile', 'resume', ...ENGINE_VALUES],
  });
  const [file, ...extra] = a.positional;
  if (!sub || !['validate', 'plan', 'render', 'runs'].includes(sub)) throw usage(sub ? `Unknown subcommand "${sub}".` : 'What should be done?');
  if (!file) throw usage('Which project file?');
  if (extra.length) throw usage(`Unexpected: ${extra.join(' ')}`);
  const allowed: Record<string, string[]> = {
    validate: [],
    plan: ['profile', 'no-cache', 'json', 'allow-placeholders', 'acceleration', 'render-acceleration', 'browser-executable'],
    render: ['profile', 'no-cache', 'json', 'allow-placeholders', 'resume', ...ENGINE_VALUES],
    runs: [],
  };
  for (const name of [...a.flags, ...a.values.keys()]) if (!allowed[sub]?.includes(name)) throw usage(`--${name} does not apply to ${sub}.`);
  const profile = profileOf(a.values);
  const events = a.flags.has('json') ? jsonEvents : humanEvents;
  const {engine, browser} = await setUpEngine({
    values: a.values,
    project: sub === 'validate' || sub === 'runs' ? {} : readRenderConfig(file),
    env: process.env,
  });
  const base = {file, profile, allowPlaceholders: a.flags.has('allow-placeholders'), render: cfg.render, engine, browser, project: st, events};

  if (sub === 'validate') {
    const p = await prepare({...base, allowPlaceholders: true}, DEFAULT_DEPS);
    const t = p.loaded.timeline;
    console.log(
      `${p.loaded.label} is valid: ${t.scenes.length} scenes, ${t.overlays.length} overlays, ${t.audio.length} sounds, ${t.totalFrames} frames (${(t.totalFrames / t.fps).toFixed(2)} s at ${t.fps} fps), ${t.width}x${t.height}.`,
    );
    for (const s of t.scenes) console.log(`  ${s.id.padEnd(24)} ${s.type.padEnd(16)} [${s.startFrame}, ${s.endFrame})  ${s.renderScope}`);
    return;
  }
  if (sub === 'plan') {
    const p = await prepare(base, DEFAULT_DEPS);
    const d = await decide(p, {project: st, noCache: a.flags.has('no-cache'), stage: renderStage(engine.render.value, engine)}, DEFAULT_DEPS);
    if (a.flags.has('json')) {
      console.log(JSON.stringify({plan: p.plan, decisions: d.map((x) => ({unit: x.unit.id, action: x.action, reason: x.reason}))}, null, 2));
      return;
    }
    console.log(
      `${p.loaded.label} (${p.plan.profile}): ${p.plan.totalFrames} frames, ${p.plan.width}x${p.plan.height} at ${p.plan.fps} fps, ${p.plan.units.length} units`,
    );
    for (const x of d) {
      const u = x.unit;
      console.log(
        `  ${u.id.padEnd(28)} [${u.startFrame}, ${u.endFrame})  ${x.action === 'reuse' ? 'reuse ' : 'render'}  ${x.reason}${u.grouping ? `  (grouped: ${u.grouping})` : ''}`,
      );
    }
    const toRender = d.filter((x) => x.action === 'render').reduce((n, x) => n + x.unit.endFrame - x.unit.startFrame, 0);
    console.log(`${toRender} of ${p.plan.totalFrames} frames to render. Nothing was rendered or changed.`);
    return;
  }
  if (sub === 'runs') {
    const p = await prepare({...base, allowPlaceholders: true}, DEFAULT_DEPS);
    const runs = listRuns(st.stateDir, {projectId: p.plan.projectId});
    if (!runs.length) console.log('No runs yet.');
    for (const r of runs) {
      if (!r.cp) {
        console.log(`${r.runId}  unreadable: ${r.problem}`);
        continue;
      }
      const done = r.cp.units.filter((u) => u.status === 'complete').length;
      const state = r.cp.finished ? 'finished' : lockHeld(readOwner(path.join(r.dir, 'lock'))) ? 'running now' : 'stopped';
      console.log(
        `${r.runId}  ${r.cp.profile.padEnd(5)}  ${state.padEnd(11)}  ${done}/${r.cp.units.length} units  ${r.cp.snapshotDigest === p.plan.snapshotDigest ? 'same inputs' : 'inputs changed since'}`,
      );
    }
    return;
  }
  const resume = a.values.get('resume') ?? null;
  if (resume !== null && resume !== 'latest' && !RUN_ID.test(resume))
    throw usage(`--resume needs a run id (like 20261221-140501-a1b2c3) or "latest" (got "${resume}").`);
  const summary = await renderProject({...base, noCache: a.flags.has('no-cache'), resume});
  if (a.flags.has('json')) console.log(JSON.stringify(summary, null, 2));
  else printSummary(summary);
  if (!fs.existsSync(summary.output)) throw new Error('the output vanished after publishing');
}
