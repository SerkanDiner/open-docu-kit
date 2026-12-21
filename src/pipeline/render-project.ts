// Rendering a project: load and check it, plan its units, take each unit from this run's earlier verified
// work (when resuming), from the cache, or render it, then join the units with the sounds and publish the
// film only after it is verified. Every state change is written to the run's checkpoint first.
import fs from 'node:fs';
import path from 'node:path';
import {type Cache, type Expectation, openCache, type VerifyMedia} from '../cache/store.ts';
import {type Checkpoint, listRuns, newRunId, readCheckpoint, runDir, saveCheckpoint, type UnitState} from '../checkpoint/run-state.ts';
import type {ProjectSettings, RenderSettings} from '../config/env.ts';
import {ROOT} from '../config/paths.ts';
import {messageOf, ToolError} from '../core/errors.ts';
import {digest, sha256File} from '../core/hash.ts';
import {type JoinSound, joinIdentity, joinUnits} from '../ffmpeg/join.ts';
import {acquireLock, type Lock} from '../files/lock.ts';
import {holdInterrupts, ownTemporary, release, writeFileDurably} from '../files/output.ts';
import {codeDigest} from '../project/code.ts';
import {type LoadedProject, loadProject} from '../project/load.ts';
import {explainChange, planRender, type RenderPlan, type RenderUnit} from '../project/plan.ts';
import {outputFor, PROFILES, type Profile} from '../project/profile.ts';
import {openProjectRenderer, publicDirOf, rendererIdentity, type UnitRenderer} from '../renderer/project.ts';
import {type Decision, decideConcurrency, looksLikeResourceExhaustion, readSystemInfo, type SystemInfo} from '../resources/budget.ts';
import {startMonitor} from '../resources/monitor.ts';
import {verifyUnitFile} from './verify.ts';

export type PipelineDeps = {
  openRenderer: (o: {
    loaded: LoadedProject;
    profile: Profile;
    settings: RenderSettings;
    browserError: (t: string) => void;
  }) => Promise<UnitRenderer & {bundleMs?: number}>;
  verify: VerifyMedia;
  join: typeof joinUnits;
  identity: (settings: RenderSettings) => {digest: string; summary: string};
  systemInfo: () => SystemInfo;
};

export const DEFAULT_DEPS: PipelineDeps = {
  openRenderer: ({loaded, profile, settings, browserError}) =>
    openProjectRenderer({
      entry: loaded.entry,
      publicDir: publicDirOf(loaded.dir),
      timeline: loaded.timeline,
      settings,
      unit: {scale: profile.scale, proResProfile: profile.proResProfile, jpegQuality: profile.jpegQuality},
      browserError,
      callerHandlesInterrupt: true,
    }),
  verify: verifyUnitFile,
  join: joinUnits,
  identity: rendererIdentity,
  systemInfo: readSystemInfo,
};

export type Events = {log: (line: string) => void; warn: (line: string) => void};

export type PlanOptions = {
  file: string;
  profile: Profile['name'];
  allowPlaceholders: boolean;
  render: RenderSettings;
  project: ProjectSettings;
  events: Events;
};
export type RenderOptions = PlanOptions & {noCache: boolean; resume: string | null; concurrency: number | null; memoryBudget: number | null};

export type UnitDecision = {unit: RenderUnit; action: 'reuse' | 'render'; source?: 'cache' | 'earlier run'; reason: string};

/**
 * The files that decide how a project's frames look (see project/code.ts): shared/, the project's src/,
 * the dependencies, and the renderer wrapper with its encoding options.
 */
export const codeOf = (loaded: LoadedProject) =>
  codeDigest(
    ROOT,
    [path.join(ROOT, 'shared'), ...loaded.codeDirs],
    [path.join(ROOT, 'package.json'), path.join(ROOT, 'pnpm-lock.yaml'), path.join(ROOT, 'src', 'renderer', 'project.ts')],
  );

const expectationOf = (plan: RenderPlan, u: RenderUnit): Expectation => ({
  frames: u.endFrame - u.startFrame,
  width: plan.width,
  height: plan.height,
  fps: plan.fps,
});
const lastPlanFile = (st: ProjectSettings, plan: RenderPlan) => path.join(st.stateDir, 'projects', plan.projectId, `last-plan-${plan.profile}.json`);

function readLastPlan(st: ProjectSettings, plan: RenderPlan): RenderPlan | null {
  try {
    return JSON.parse(fs.readFileSync(lastPlanFile(st, plan), 'utf8')) as RenderPlan;
  } catch {
    return null;
  }
}

/** Loads, checks and plans a project. Nothing is rendered or written. */
export async function prepare(o: PlanOptions, deps: PipelineDeps) {
  const t0 = Date.now();
  if (o.render.errors.length) throw new ToolError(o.render.errors.join('\n'));
  if (o.project.errors.length) throw new ToolError(o.project.errors.join('\n'));
  const loaded = await loadProject(o.file);
  const profile = {...PROFILES[o.profile], allowPlaceholders: o.allowPlaceholders || PROFILES[o.profile].allowPlaceholders};
  const placeholders = Object.values(loaded.assets).filter((a) => a.placeholder);
  if (placeholders.length && !profile.allowPlaceholders)
    throw new ToolError(`The final render refuses placeholder assets: ${placeholders.map((a) => a.id).join(', ')}.`, {
      hint: 'Replace them with the real files, render with --profile draft, or pass --allow-placeholders on purpose.',
    });
  if (placeholders.length) o.events.warn(`Placeholder assets in use: ${placeholders.map((a) => a.id).join(', ')}.`);
  for (const w of loaded.warnings) o.events.warn(w);
  const code = codeOf(loaded);
  const renderer = deps.identity(o.render);
  const assetHashes = Object.fromEntries(Object.values(loaded.assets).map((a) => [a.id, a.sha256]));
  let plan: RenderPlan;
  try {
    plan = planRender({project: loaded.project, timeline: loaded.timeline, assetHashes, codeDigest: code.digest, rendererDigest: renderer.digest, profile});
  } catch (e) {
    if (e instanceof RangeError) throw new ToolError(`${e.message}. Use --profile final, or choose a size that halves to even numbers.`);
    throw e;
  }
  const snapshotParts = {
    project: digest(loaded.project),
    assets: digest(assetHashes),
    code: code.digest,
    renderer: renderer.digest,
    profile: digest(profile),
  };
  return {loaded, profile, plan, snapshotParts, renderer, code, ms: Date.now() - t0};
}

/** Whether each unit could be reused now and why, without changing anything (pnpm project plan). */
export async function decide(
  prep: Awaited<ReturnType<typeof prepare>>,
  o: {project: ProjectSettings; noCache: boolean},
  deps: PipelineDeps,
): Promise<UnitDecision[]> {
  const previous = readLastPlan(o.project, prep.plan);
  const cache = o.noCache
    ? null
    : openCache(o.project.stateDir, {verify: deps.verify, limits: {maxBytes: o.project.cacheMaxBytes, minFreeBytes: 2 * 1024 ** 3}});
  const out: UnitDecision[] = [];
  for (const unit of prep.plan.units) {
    if (!cache) {
      out.push({unit, action: 'render', reason: 'cache not used (--no-cache)'});
      continue;
    }
    const dir = cache.entryDir(unit.key);
    if (fs.existsSync(path.join(dir, 'metadata.json'))) out.push({unit, action: 'reuse', source: 'cache', reason: 'in the cache (checked again before use)'});
    else out.push({unit, action: 'render', reason: explainChange(unit, previous)});
  }
  return out;
}

export type RunSummary = {
  runId: string;
  project: string;
  profile: string;
  output: string;
  totalFrames: number;
  fps: number;
  size: string;
  units: {id: string; frames: number; action: string; reason: string; ms: number}[];
  rendered: {units: number; frames: number};
  reused: {units: number; frames: number};
  /** How many frames were rendered at once and why; null when nothing was rendered. */
  concurrency: Decision | null;
  retries: string[];
  /** "unchanged" when the published film already matched and was kept. */
  film: 'joined' | 'unchanged';
  timings: Record<string, number>;
  memory: {peakRss: number; peakProcesses: number; samples: number; intervalMs: number} | null;
  renderer: string;
  cache: string[];
};

/** Renders a project. Returns a summary; throws a ToolError (the run state says where it stopped). */
export async function renderProject(o: RenderOptions, deps: PipelineDeps = DEFAULT_DEPS): Promise<RunSummary> {
  const started = Date.now();
  const prep = await prepare(o, deps);
  // One render of a project and profile at a time: they share the output file and its record.
  const lockFile = path.join(o.project.stateDir, 'projects', prep.plan.projectId, `render-${prep.plan.profile}.lock`);
  fs.mkdirSync(path.dirname(lockFile), {recursive: true});
  const projectLock = await acquireLock(lockFile, `rendering ${prep.plan.projectId} (${prep.plan.profile})`, {timeoutMs: 2000});
  const monitor = startMonitor();
  try {
    return await renderPrepared(o, deps, prep, started, monitor);
  } finally {
    await monitor.stop();
    projectLock.release();
  }
}

/**
 * Throws when an asset or the scene code changed after it was hashed: what is rendered or joined then
 * would not match the keys it is stored under. Nothing is recorded as finished after this error.
 */
async function checkInputsUnchanged(prep: Prepared, stage: string): Promise<void> {
  const changed: string[] = [];
  for (const a of Object.values(prep.loaded.assets)) {
    const now = fs.existsSync(a.file) ? (await sha256File(a.file)).sha256 : 'missing';
    if (now !== a.sha256) changed.push(a.rel);
  }
  if (codeOf(prep.loaded).digest !== prep.code.digest) changed.push('scene code (shared/, src/, package.json or pnpm-lock.yaml)');
  if (changed.length)
    throw new ToolError(`${changed.join(', ')} changed during the render (${stage}), so the result would not match what was planned.`, {
      hint: 'Render again; units that did not change are reused from the cache.',
    });
}

type Prepared = Awaited<ReturnType<typeof prepare>>;

async function renderPrepared(
  o: RenderOptions,
  deps: PipelineDeps,
  prep: Prepared,
  started: number,
  monitor: ReturnType<typeof startMonitor>,
): Promise<RunSummary> {
  const {loaded, plan, profile} = prep;
  const st = o.project;
  // CPUs and memory are checked when something has to be rendered: reusing units needs no browser.
  let decision: Decision | null = null;
  let concurrency = 1;
  const decideNow = () => {
    decision = decideConcurrency(deps.systemInfo(), {requested: o.concurrency ?? o.render.concurrency, memoryBudget: o.memoryBudget});
    for (const w of decision.warnings) o.events.warn(w);
    concurrency = decision.concurrency;
  };

  const cache: Cache | null = o.noCache
    ? null
    : openCache(st.stateDir, {verify: deps.verify, limits: {maxBytes: st.cacheMaxBytes, minFreeBytes: 2 * 1024 ** 3}});
  const previous = readLastPlan(st, plan);

  // The run: a new one, or an earlier one of the same inputs.
  let cp: Checkpoint;
  let dir: string;
  let runLock: Lock;
  if (o.resume) {
    const candidates = listRuns(st.stateDir, {projectId: plan.projectId, profile: plan.profile}).filter((r) => r.cp && !r.cp.finished);
    const pick = o.resume === 'latest' ? candidates[0] : {runId: o.resume, dir: runDir(st.stateDir, o.resume)};
    if (!pick || !fs.existsSync(pick.dir))
      throw new ToolError(o.resume === 'latest' ? 'There is no unfinished run of this project and profile to resume.' : `There is no run ${o.resume}.`, {
        hint: 'List runs with: pnpm project runs PROJECT.json',
      });
    dir = pick.dir;
    runLock = await acquireLock(path.join(dir, 'lock'), `rendering ${plan.projectId}`);
    cp = readCheckpoint(dir);
    if (cp.projectId !== plan.projectId || cp.profile !== plan.profile) {
      runLock.release();
      throw new ToolError(`Run ${cp.runId} is for ${cp.projectId} (${cp.profile}), not ${plan.projectId} (${plan.profile}).`);
    }
    if (cp.finished) {
      runLock.release();
      throw new ToolError(`Run ${cp.runId} has already finished.`);
    }
    if (cp.snapshotDigest !== plan.snapshotDigest) {
      const changed = Object.entries(prep.snapshotParts)
        .filter(([k, v]) => cp.snapshotParts[k] !== v)
        .map(([k]) => k);
      runLock.release();
      throw new ToolError(`Run ${cp.runId} cannot be resumed: its inputs have changed since (${changed.join(', ') || 'plan'}).`, {
        hint: 'Render again without --resume: units that did not change are still reused from the cache.',
      });
    }
    o.events.log(`Resuming run ${cp.runId}.`);
  } else {
    const runId = newRunId();
    dir = runDir(st.stateDir, runId);
    fs.mkdirSync(path.join(dir, 'units'), {recursive: true});
    runLock = await acquireLock(path.join(dir, 'lock'), `rendering ${plan.projectId}`);
    const now = new Date().toISOString();
    cp = {
      schema: 1,
      runId,
      projectFile: loaded.file,
      projectId: plan.projectId,
      profile: plan.profile,
      snapshotDigest: plan.snapshotDigest,
      snapshotParts: prep.snapshotParts,
      finalKey: plan.finalKey,
      createdAt: now,
      updatedAt: now,
      units: plan.units.map((u) => ({id: u.id, key: u.key, startFrame: u.startFrame, endFrame: u.endFrame, status: 'pending'})),
      assembly: {status: 'pending'},
      finished: false,
    };
  }
  const unitsDir = path.join(dir, 'units');
  fs.mkdirSync(unitsDir, {recursive: true});
  // Leftovers of an interrupted render of this run.
  for (const f of fs.readdirSync(unitsDir)) if (f.startsWith('.') && f.includes('.partial')) fs.rmSync(path.join(unitsDir, f), {force: true});
  const save = () => saveCheckpoint(dir, cp);
  save();

  let interrupted: string | null = null;
  let renderer: (UnitRenderer & {bundleMs?: number}) | null = null;
  const letGo = holdInterrupts((sig) => {
    interrupted = sig;
    renderer?.cancel();
  });
  const unitReport: RunSummary['units'] = [];
  const retries: string[] = [];
  const cacheNotes: string[] = [];
  const timings: Record<string, number> = {prepare: prep.ms, bundle: 0, render: 0, cacheCheck: 0, join: 0};
  const stopIfInterrupted = () => {
    if (interrupted)
      throw new ToolError(`Interrupted (${interrupted}). Continue with: pnpm project render ${loaded.label} --profile ${plan.profile} --resume ${cp.runId}`);
  };

  try {
    for (const [i, unit] of plan.units.entries()) {
      stopIfInterrupted();
      const state = cp.units[i] as UnitState;
      if (state.key !== unit.key) throw new Error(`run state and plan disagree about unit ${unit.id}`);
      const expect = expectationOf(plan, unit);
      const name = `${String(i).padStart(3, '0')}-${unit.id}.mov`;
      const target = path.join(unitsDir, name);
      const frames = unit.endFrame - unit.startFrame;
      const t0 = Date.now();

      // 1. Verified work of this run (when resuming).
      if (state.status === 'complete' && state.artifact) {
        const file = path.join(unitsDir, state.artifact);
        const problem = !fs.existsSync(file)
          ? 'file missing'
          : await sha256File(file).then((h) => (h.sha256 !== state.sha256 ? 'checksum differs' : (deps.verify(file, expect)[0] ?? null)));
        if (!problem) {
          state.source = 'earlier run';
          unitReport.push({id: unit.id, frames, action: 'reused (earlier run)', reason: 'verified again', ms: Date.now() - t0});
          continue;
        }
        o.events.warn(`${unit.id}: the earlier run's copy is not usable (${problem}); it is rendered again.`);
      }
      if (state.status !== 'pending') {
        Object.assign(state, {status: 'pending', error: undefined, artifact: undefined, sha256: undefined, size: undefined});
        save();
      }

      // 2. The cache.
      let reason = cache ? '' : 'cache not used (--no-cache)';
      if (cache) {
        const c0 = Date.now();
        const hit = await cache.lookup(unit.key, expect);
        timings.cacheCheck = (timings.cacheCheck ?? 0) + (Date.now() - c0);
        if (hit.status === 'hit') {
          fs.rmSync(target, {force: true});
          try {
            fs.linkSync(hit.file, target);
          } catch {
            fs.copyFileSync(hit.file, target);
          }
          Object.assign(state, {status: 'complete', artifact: name, sha256: hit.meta.sha256, size: hit.meta.size, source: 'cache'});
          save();
          unitReport.push({id: unit.id, frames, action: 'reused (cache)', reason: 'verified cache entry', ms: Date.now() - t0});
          o.events.log(`${unit.id}: reused from the cache`);
          continue;
        }
        reason = hit.reason === 'not in the cache' ? explainChange(unit, previous) : hit.reason;
      }

      // 3. Render.
      if (!renderer) {
        if (!decision) decideNow();
        const b0 = Date.now();
        renderer = await deps.openRenderer({loaded, profile, settings: o.render, browserError: (t) => o.events.warn(`Browser: ${t}`)});
        timings.bundle = renderer.bundleMs ?? Date.now() - b0;
        // The bundle holds its own copy of the code and public/ from now on: check it is what was hashed.
        await checkInputsUnchanged(prep, 'before the first unit');
      }
      stopIfInterrupted();
      o.events.log(`${unit.id}: rendering ${frames} frames (${reason})`);
      state.status = 'running';
      save();
      const partial = path.join(unitsDir, `.${name}.partial.mov`);
      ownTemporary(partial);
      const r0 = Date.now();
      try {
        let attempt = 0;
        for (;;) {
          try {
            await renderer.renderUnit({startFrame: unit.startFrame, endFrame: unit.endFrame, output: partial, concurrency});
            break;
          } catch (e) {
            if (interrupted) throw e;
            const msg = messageOf(e);
            if (attempt === 0 && concurrency > 1 && looksLikeResourceExhaustion(msg)) {
              const lower = Math.max(1, Math.floor(concurrency / 2));
              retries.push(
                `${unit.id}: "${msg.slice(0, 120)}" looked like running out of memory; retried once with concurrency ${lower} instead of ${concurrency}`,
              );
              o.events.warn(retries.at(-1) ?? '');
              concurrency = lower;
              attempt++;
              continue;
            }
            throw e;
          }
        }
        const problems = deps.verify(partial, expect);
        if (problems.length) throw new ToolError(`${unit.id}: the rendered unit is not right: ${problems.join('; ')}`);
        const h = await sha256File(partial);
        fs.renameSync(partial, target);
        release(partial);
        Object.assign(state, {status: 'complete', artifact: name, sha256: h.sha256, size: h.size, source: 'rendered', renderMs: Date.now() - r0});
        save();
        timings.render = (timings.render ?? 0) + (Date.now() - r0);
        unitReport.push({id: unit.id, frames, action: 'rendered', reason, ms: Date.now() - t0});
        if (cache) {
          const put = await cache.put(unit.key, target, {
            sha256: h.sha256,
            size: h.size,
            expect,
            unit: {id: unit.id, sceneIds: unit.sceneIds},
            producer: {planner: plan.plannerVersion, cacheSchema: plan.cacheSchema, renderer: prep.renderer.summary, profile: plan.profile},
          });
          if (!put.stored && put.reason !== 'already cached') cacheNotes.push(`${unit.id} not cached: ${put.reason}`);
        }
      } catch (e) {
        release(partial);
        Object.assign(state, {status: interrupted ? 'cancelled' : 'failed', error: messageOf(e).slice(0, 2000)});
        save();
        stopIfInterrupted();
        if (e instanceof ToolError) throw e;
        throw new ToolError(`${unit.id} (frames ${unit.startFrame}–${unit.endFrame - 1}) failed to render: ${messageOf(e)}`, {
          hint: `Continue later with: pnpm project render ${loaded.label} --profile ${plan.profile} --resume ${cp.runId}`,
        });
      }
    }
    if (renderer) {
      await renderer.close();
      renderer = null;
    }
    stopIfInterrupted();

    // Join and publish.
    const output = path.join(loaded.dir, ...outputFor(loaded.project.output, profile).split('/'));
    cp.assembly = {status: 'running'};
    save();
    const sounds: JoinSound[] = loaded.timeline.audio.map((a) => {
      const asset = loaded.assets[a.assetId];
      if (!asset) throw new Error(`no asset ${a.assetId}`);
      return {
        file: asset.file,
        startFrame: a.startFrame,
        endFrame: a.endFrame,
        trimStartFrames: a.trimStartFrames,
        gain: a.gain,
        fadeInFrames: a.fadeInFrames,
        fadeOutFrames: a.fadeOutFrames,
      };
    });
    // The film from an earlier run is kept when it was made from exactly these units, sounds and settings
    // (finalKey) and is still byte for byte the file that was verified and published then.
    const filmRecord = path.join(st.stateDir, 'projects', plan.projectId, `last-film-${plan.profile}.json`);
    const filmKey = digest({finalKey: plan.finalKey, join: joinIdentity()});
    let filmUnchanged = false;
    if (!o.noCache && fs.existsSync(output)) {
      try {
        const r = JSON.parse(fs.readFileSync(filmRecord, 'utf8')) as {finalKey?: string; output?: string; sha256?: string};
        filmUnchanged = r.finalKey === filmKey && r.output === output && r.sha256 === (await sha256File(output)).sha256;
      } catch {
        filmUnchanged = false; // no usable record: join again
      }
    }
    let filmSha = '';
    if (filmUnchanged) o.events.log(`${path.relative(process.cwd(), output)} is already this film; it was not joined again.`);
    else
      try {
        const j = await deps.join({
          units: cp.units.map((u) => path.join(unitsDir, u.artifact ?? '')),
          workDir: dir,
          fps: plan.fps,
          totalFrames: plan.totalFrames,
          width: plan.width,
          height: plan.height,
          sounds,
          preset: profile.x264Preset,
          crf: profile.crf,
          output,
        });
        timings.join = j.ms;
        filmSha = j.sha256;
        // The sounds were read by the join: they must still be the ones in the plan.
        await checkInputsUnchanged(prep, 'while joining');
      } catch (e) {
        cp.assembly = {status: 'failed', error: messageOf(e).slice(0, 2000)};
        save();
        stopIfInterrupted();
        throw e;
      }
    // The checksum of the film this run verified (another process may write the same path later).
    cp.assembly = {status: 'complete', output, sha256: filmSha || (await sha256File(output)).sha256};
    cp.finished = true;
    save();
    fs.mkdirSync(path.dirname(lastPlanFile(st, plan)), {recursive: true});
    writeFileDurably(lastPlanFile(st, plan), `${JSON.stringify(plan, null, 2)}\n`);
    writeFileDurably(filmRecord, `${JSON.stringify({finalKey: filmKey, output, sha256: cp.assembly.sha256}, null, 2)}\n`);
    // The units are in the cache (or not wanted): the run keeps only its record.
    fs.rmSync(unitsDir, {recursive: true, force: true});
    timings.total = Date.now() - started;
    const sum = (k: 'rendered' | 'reused') => {
      const list = unitReport.filter((u) => (k === 'rendered' ? u.action === 'rendered' : u.action !== 'rendered'));
      return {units: list.length, frames: list.reduce((n, u) => n + u.frames, 0)};
    };
    const summary: RunSummary = {
      runId: cp.runId,
      project: loaded.label,
      profile: plan.profile,
      output,
      totalFrames: plan.totalFrames,
      fps: plan.fps,
      size: `${plan.width}x${plan.height}`,
      units: unitReport,
      rendered: sum('rendered'),
      reused: sum('reused'),
      concurrency: decision ? {...(decision as Decision), concurrency} : null,
      retries,
      timings,
      film: filmUnchanged ? 'unchanged' : 'joined',
      memory: await monitor.stop(),
      renderer: prep.renderer.summary,
      cache: cacheNotes,
    };
    writeFileDurably(path.join(dir, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
    return summary;
  } finally {
    letGo();
    if (renderer) await renderer.close().catch(() => undefined);
    await monitor.stop();
    runLock.release();
  }
}
