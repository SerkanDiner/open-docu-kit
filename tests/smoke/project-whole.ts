// Real Remotion: are the units of a project render the same frames as the whole composition rendered at
// once? Run by the smoke test after `pnpm project render PROJECT --profile P` has filled the cache:
//   node tests/smoke/project-whole.ts PROJECT.json final|draft
// Renders [0, total) in one piece with the same settings and compares it with the cached units joined in plan
// order. Frame count, size and rate must match exactly, and so must each unit's place and length; pixels must
// agree within the tolerance measured for repeated real renders (src/ffmpeg/compare.ts): two whole renders of
// the same film are not bit-for-bit equal either. Prints one JSON line; exit 1 when they differ.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {openCache} from '../../src/cache/store.ts';
import {readConfig} from '../../src/config/env.ts';
import {compareVideos, RENDER_TOLERANCE} from '../../src/ffmpeg/compare.ts';
import {DEFAULT_DEPS, prepare} from '../../src/pipeline/render-project.ts';

const [file = '', profileName = 'draft'] = process.argv.slice(2);
if (profileName !== 'final' && profileName !== 'draft') throw new Error('profile must be final or draft');
const cfg = readConfig(process.env);
const events = {log: () => undefined, warn: (l: string) => console.error(`warning: ${l}`)};
const prep = await prepare({file, profile: profileName, allowPlaceholders: true, render: cfg.render, project: cfg.project, events}, DEFAULT_DEPS);
const {plan} = prep;
const cache = openCache(cfg.project.stateDir, {verify: DEFAULT_DEPS.verify});
const problems: string[] = [];
// Scene boundaries: the units must tile [0, total) in order, and each cached file must hold exactly its frames
// (the cache lookup checks the frame count, size and rate of every entry with ffprobe).
let next = 0;
const units: string[] = [];
for (const u of plan.units) {
  if (u.startFrame !== next) problems.push(`unit ${u.id} starts at ${u.startFrame}, not ${next}`);
  next = u.endFrame;
  const hit = await cache.lookup(u.key, {frames: u.endFrame - u.startFrame, width: plan.width, height: plan.height, fps: plan.fps});
  if (hit.status !== 'hit') throw new Error(`unit ${u.id} is not in the cache (${hit.reason}); render the project first`);
  units.push(hit.file);
}
if (next !== plan.totalFrames) problems.push(`the units end at frame ${next}, not ${plan.totalFrames}`);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docu-whole-'));
try {
  const whole = path.join(dir, 'whole.mov');
  const renderer = await DEFAULT_DEPS.openRenderer({loaded: prep.loaded, profile: prep.profile, settings: cfg.render, browserError: events.warn});
  const t0 = Date.now();
  try {
    await renderer.renderUnit({startFrame: 0, endFrame: plan.totalFrames, output: whole, concurrency: cfg.render.concurrency ?? 2});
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
    wholeRenderMs,
  };
  console.log(JSON.stringify(result));
  process.exitCode = result.ok ? 0 : 1;
} finally {
  fs.rmSync(dir, {recursive: true, force: true});
}
