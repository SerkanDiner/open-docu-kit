// Render planning: which frames are rendered together (render units) and what identifies each unit's
// pixels (its cache key). Pure: the asset hashes, code and renderer fingerprints come in as arguments.
//
// Every unit is rendered from the whole compiled composition with Remotion's frame range, so each frame
// is drawn with its true global frame number; splitting never changes what a frame shows. The question a
// unit answers is only what its frames depend on, so that a cached copy is reused only when nothing it
// depends on has changed. An unnecessary re-render is acceptable; a wrong reuse is not.
import type {CompiledTimeline} from '../../shared/scenes/contract.ts';
import {digest} from '../core/hash.ts';
import type {Project} from './manifest.ts';
import {type Profile, pieceSettings, scaledSize} from './profile.ts';

export const PLANNER_VERSION = 1;
export const CACHE_SCHEMA = 1;

export type PlanInputs = {
  project: Project;
  timeline: CompiledTimeline;
  /** SHA-256 of each asset's bytes. */
  assetHashes: Record<string, string>;
  /** Digest of the code that draws scenes (shared/, the project's src/, the dependency lockfile). */
  codeDigest: string;
  /** Digest of the renderer and browser that draw the frames. */
  rendererDigest: string;
  profile: Profile;
};

/** The named parts of a unit's cache key, so a change can be explained ("props changed"). */
export type KeyParts = {content: string; assets: string; theme: string; timeline: string; code: string; renderer: string; settings: string};

export type RenderUnit = {
  id: string;
  sceneIds: string[];
  /** [startFrame, endFrame) on the compiled timeline. */
  startFrame: number;
  endFrame: number;
  /** Why these scenes are rendered together, or null for a single scene. */
  grouping: string | null;
  key: string;
  parts: KeyParts;
};

export type RenderPlan = {
  plannerVersion: number;
  cacheSchema: number;
  projectId: string;
  profile: Profile['name'];
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  units: RenderUnit[];
  /** Identifies the whole input of this plan (project, assets, code, renderer, profile): used to resume. */
  snapshotDigest: string;
  /** Identifies the finished film: the units in order, the sounds and the final encoding. */
  finalKey: string;
};

/** Groups scene indexes that must share a unit: crossfades join neighbours; an overlay joins every scene it covers. */
export function groupScenes(timeline: CompiledTimeline): {groups: number[][]; reasons: Map<number, string>} {
  const n = timeline.scenes.length;
  const parent = Array.from({length: n}, (_, i) => i);
  const find = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] ?? r;
    return r;
  };
  const reasons = new Map<number, string>();
  const join = (a: number, b: number, why: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
    for (const i of [a, b]) if (!reasons.has(i)) reasons.set(i, why);
  };
  const whole = timeline.scenes.find((s) => s.renderScope === 'composition');
  if (whole) {
    for (let i = 1; i < n; i++) join(0, i, `scene "${whole.id}" cannot be rendered in pieces, so the whole film is one unit`);
    return {groups: [Array.from({length: n}, (_, i) => i)], reasons};
  }
  timeline.scenes.forEach((s, i) => {
    if (i > 0 && s.transitionInFrames > 0) join(i - 1, i, `crossfade into "${s.id}"`);
  });
  for (const o of timeline.overlays) {
    const covered = timeline.scenes.flatMap((s, i) => (s.startFrame < o.endFrame && o.startFrame < s.endFrame ? [i] : []));
    for (const i of covered.slice(1)) join(covered[0] ?? i, i, `overlay "${o.id}" spans these scenes`);
  }
  const byRoot = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    byRoot.set(r, [...(byRoot.get(r) ?? []), i]);
  }
  return {groups: [...byRoot.values()].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0)), reasons};
}

export function planRender(inp: PlanInputs): RenderPlan {
  const {timeline: t, project, profile} = inp;
  const size = scaledSize(t.width, t.height, profile);
  if (!size) throw new RangeError(`The ${profile.name} profile would make ${t.width}x${t.height} an odd size`);
  const {groups, reasons} = groupScenes(t);
  const settings = digest({
    cacheSchema: CACHE_SCHEMA,
    plannerVersion: PLANNER_VERSION,
    video: {width: t.width, height: t.height, fps: t.fps},
    piece: pieceSettings(profile),
  });
  const theme = digest(t.theme);
  // A scene that sees the whole film receives the whole compiled timeline, sounds and image paths included
  // (it could show a credit for the music or another scene's picture), so all of it is in its key.
  const wholeTimeline = digest(t);
  const sceneAssets = new Map(project.scenes.map((s) => [s.id, s.assetIds]));

  const units: RenderUnit[] = groups.map((g) => {
    const scenes = g.map((i) => t.scenes[i]).filter((s) => s !== undefined);
    const first = scenes[0];
    const last = scenes.at(-1);
    if (!first || !last) throw new Error('empty unit');
    const startFrame = first.startFrame;
    const endFrame = last.endFrame;
    const overlays = t.overlays.filter((o) => o.startFrame < endFrame && startFrame < o.endFrame);
    const content = digest({
      frames: endFrame - startFrame,
      scenes: scenes.map((s, k) => ({
        type: s.type,
        props: s.props,
        offset: s.startFrame - startFrame,
        frames: s.endFrame - s.startFrame,
        // The first scene of a unit starts with a hard cut (a crossfade would have joined it to the previous unit).
        transitionInFrames: k === 0 ? 0 : s.transitionInFrames,
        renderScope: s.renderScope,
      })),
      overlays: overlays.map((o) => ({type: o.type, props: o.props, offset: o.startFrame - startFrame, frames: o.endFrame - o.startFrame})),
    });
    const ids = [...new Set(scenes.flatMap((s) => sceneAssets.get(s.id) ?? []))].sort();
    const missing = ids.filter((id) => inp.assetHashes[id] === undefined);
    if (missing.length) throw new Error(`no hash for assets ${missing.join(', ')}`);
    const assets = digest(Object.fromEntries(ids.map((id) => [id, inp.assetHashes[id]])));
    // A scene that may look at its place in the film is tied to the whole timeline and its own position.
    const dependent = scenes.some((s) => s.renderScope !== 'isolated');
    const timelinePart = dependent ? digest({timeline: wholeTimeline, allAssets: inp.assetHashes, startFrame}) : digest(null);
    const parts: KeyParts = {content, assets, theme, timeline: timelinePart, code: inp.codeDigest, renderer: inp.rendererDigest, settings};
    const grouping = scenes.length > 1 ? (reasons.get(g[0] ?? 0) ?? reasons.get(g[1] ?? 0) ?? 'grouped') : null;
    return {id: scenes.map((s) => s.id).join('+'), sceneIds: scenes.map((s) => s.id), startFrame, endFrame, grouping, key: digest(parts), parts};
  });

  const audioAssets = Object.fromEntries(t.audio.map((a) => [a.assetId, inp.assetHashes[a.assetId] ?? null]));
  const finalKey = digest({
    units: units.map((u) => u.key),
    audio: t.audio,
    audioAssets,
    fps: t.fps,
    totalFrames: t.totalFrames,
    encode: {preset: profile.x264Preset, crf: profile.crf},
  });
  const snapshotDigest = digest({
    plannerVersion: PLANNER_VERSION,
    project,
    assetHashes: inp.assetHashes,
    code: inp.codeDigest,
    renderer: inp.rendererDigest,
    profile,
  });
  return {
    plannerVersion: PLANNER_VERSION,
    cacheSchema: CACHE_SCHEMA,
    projectId: project.id,
    profile: profile.name,
    ...size,
    fps: t.fps,
    totalFrames: t.totalFrames,
    units,
    snapshotDigest,
    finalKey,
  };
}

const PART_NAMES: Record<keyof KeyParts, string> = {
  content: 'scene content changed (props, type, length or overlays)',
  assets: 'an asset it uses changed',
  theme: 'theme changed',
  timeline: 'its place in the timeline changed (it depends on the whole film)',
  code: 'scene code or dependencies changed',
  renderer: 'renderer or browser changed',
  settings: 'video or profile settings changed',
};

/**
 * Why a unit needs rendering, compared with the same scenes in an earlier plan: "scene content changed",
 * "an asset it uses changed", or "not rendered before".
 */
export function explainChange(unit: RenderUnit, previous: RenderPlan | null): string {
  const before = previous?.units.find((u) => u.id === unit.id) ?? previous?.units.find((u) => u.sceneIds.some((s) => unit.sceneIds.includes(s)));
  if (!before) return 'not rendered before';
  if (before.id !== unit.id) return `scenes regrouped (was ${before.id})`;
  const changed = (Object.keys(PART_NAMES) as (keyof KeyParts)[]).filter((k) => before.parts[k] !== unit.parts[k]).map((k) => PART_NAMES[k]);
  return changed.length ? changed.join('; ') : 'unchanged since the last plan, but no verified copy is available';
}
