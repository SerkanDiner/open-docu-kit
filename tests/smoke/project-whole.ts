// Real Remotion: are the units of a project render the same frames as the whole composition rendered at
// once? Run by the smoke test after `pnpm project render PROJECT --profile P` has filled the cache:
//   node tests/smoke/project-whole.ts PROJECT.json final|draft
// Renders [0, total) in one piece with the same settings and compares it with the cached units joined in plan
// order, drawn with the same GL back end as the units (ODK_ACCELERATION and GL choose it, as for the render).
// Frame count, size and rate must match exactly, and so must each unit's place and length; pixels must
// agree within the tolerance measured for repeated real renders (src/ffmpeg/compare.ts): two whole renders of
// the same film are not bit-for-bit equal either. Prints one JSON line; exit 1 when they differ.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {openCache} from '../../src/cache/store.ts';
import {resolveEngine} from '../../src/config/engine.ts';
import {readConfig} from '../../src/config/env.ts';
import {compareVideos, RENDER_TOLERANCE} from '../../src/ffmpeg/compare.ts';
import {renderStage, reusableGls, variantKey} from '../../src/pipeline/acceleration.ts';
import {DEFAULT_DEPS, prepare} from '../../src/pipeline/render-project.ts';
import {resolveBrowser} from '../../src/renderer/browsers.ts';

const [file = '', profileName = 'draft'] = process.argv.slice(2);
if (profileName !== 'final' && profileName !== 'draft') throw new Error('profile must be final or draft');
const cfg = readConfig(process.env);
const events = {log: () => undefined, warn: (l: string) => console.error(`warning: ${l}`)};
const engine = resolveEngine({env: process.env});
const browser = await resolveBrowser(engine.browserExecutable.value, engine.browserExecutable.name, {env: process.env});
const stage = renderStage(engine.render.value, engine);
const prep = await prepare(
  {file, profile: profileName, allowPlaceholders: true, render: cfg.render, engine, browser, project: cfg.project, events},
  DEFAULT_DEPS,
);
const {plan} = prep;
const cache = openCache(cfg.project.stateDir, {verify: DEFAULT_DEPS.verify});
const problems: string[] = [];
// Scene boundaries: the units must tile [0, total) in order, and each cached file must hold exactly its frames
// (the cache lookup checks the frame count, size and rate of every entry with ffprobe).
let next = 0;
const units: string[] = [];
const gls = new Set<string>();
for (const u of plan.units) {
  if (u.startFrame !== next) problems.push(`unit ${u.id} starts at ${u.startFrame}, not ${next}`);
  next = u.endFrame;
  let found: string | null = null;
  for (const gl of reusableGls(stage)) {
    const hit = await cache.lookup(variantKey(u.key, gl), {frames: u.endFrame - u.startFrame, width: plan.width, height: plan.height, fps: plan.fps});
    if (hit.status === 'hit') {
      found = hit.file;
      gls.add(gl);
      break;
    }
  }
  if (!found) throw new Error(`unit ${u.id} is not in the cache; render the project first`);
  units.push(found);
}
// Units drawn partly on the GPU and partly on the CPU cannot be compared with one whole render.
if (gls.size !== 1) throw new Error(`the cached units were drawn with ${[...gls].join(' and ')}; render with one back end first`);
const gl = [...gls][0] as (typeof stage)['cpuGl'];
if (next !== plan.totalFrames) problems.push(`the units end at frame ${next}, not ${plan.totalFrames}`);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docu-whole-'));
try {
  const whole = path.join(dir, 'whole.mov');
  const renderer = await DEFAULT_DEPS.openRenderer({
    loaded: prep.loaded,
    profile: prep.profile,
    gl,
    browser,
    timeoutMs: engine.browserTimeoutMs.value,
    browserError: events.warn,
  });
  const t0 = Date.now();
  try {
    await renderer.renderUnit({startFrame: 0, endFrame: plan.totalFrames, output: whole, concurrency: engine.concurrency.value ?? 2});
  } finally {
    await renderer.close();
  }
  const wholeRenderMs = Date.now() - t0;
  const c = compareVideos({file: whole}, {files: units});
  problems.push(...c.problems);
  if (c.framesA !== plan.totalFrames) problems.push(`the whole render has ${c.framesA} frames, not ${plan.totalFrames}`);
  // Which unit each failing frame belongs to, so a wrong boundary or a wrong scene is named.
  const unitOf = (f: number) => plan.units.find((u) => f >= u.startFrame && f < u.endFrame)?.id ?? '?';
  const result = {
    ok: problems.length === 0,
    frames: c.framesA,
    unitsFrames: c.framesB,
    expected: plan.totalFrames,
    tolerance: RENDER_TOLERANCE,
    differing: c.differing.length,
    failing: c.failing
      .slice(0, 5)
      .map((d) => ({frame: d.frame, unit: unitOf(d.frame), psnr: Number(d.psnr.toFixed(2)), maxDiff: Number(d.maxDiff.toFixed(4))})),
    lowestPsnr: c.differing.length ? Number(Math.min(...c.differing.map((d) => d.psnr)).toFixed(2)) : null,
    largestDiff: c.differing.length ? Number(Math.max(...c.differing.map((d) => d.maxDiff)).toFixed(4)) : 0,
    problems,
    gl,
    gpu: renderer.backend.gpu,
    wholeRenderMs,
  };
  console.log(JSON.stringify(result));
  process.exitCode = result.ok ? 0 : 1;
} finally {
  fs.rmSync(dir, {recursive: true, force: true});
}
