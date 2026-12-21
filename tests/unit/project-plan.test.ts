// The render planner (plan.ts): which frames are rendered together, and which changes make a unit's cache
// key change. The rule tested throughout: anything that can change a unit's pixels changes its key; changes
// that cannot (another scene, the sounds) leave it alone.
import assert from 'node:assert/strict';
import {describe, test} from 'vitest';
import {sceneTypes as demoTypes} from '../../films/declarative-demo/src/scene-types.ts';
import {BUILT_IN_SCENES} from '../../shared/scenes/contract.ts';
import {parseProject} from '../../src/project/manifest.ts';
import {explainChange, planRender, type RenderPlan} from '../../src/project/plan.ts';
import {outputFor, PROFILES, scaledSize} from '../../src/project/profile.ts';
import {compileTimeline} from '../../src/project/timeline.ts';

const TYPES = {...BUILT_IN_SCENES, ...demoTypes};
type Raw = {
  schemaVersion: 1;
  id: string;
  video: {width: number; height: number; fps: number};
  theme?: Record<string, string>;
  assets: Record<string, {path: string; kind: string}>;
  scenes: Record<string, unknown>[];
  overlays: Record<string, unknown>[];
  audio: Record<string, unknown>[];
};
const base = (): Raw => ({
  schemaVersion: 1,
  id: 'plan-test',
  video: {width: 1920, height: 1080, fps: 30},
  assets: {hero: {path: 'public/hero.png', kind: 'image'}, other: {path: 'public/other.png', kind: 'image'}, music: {path: 'media/m.wav', kind: 'audio'}},
  scenes: [
    {id: 'intro', type: 'title', durationFrames: 120, props: {title: 'T'}},
    {id: 'pic', type: 'image-caption', durationFrames: 150, props: {assetId: 'hero', caption: 'c'}},
    {id: 'pic2', type: 'image-caption', durationFrames: 60, props: {assetId: 'other'}},
    {id: 'num', type: 'stat', durationFrames: 60, props: {value: 3, label: 'l'}},
    {id: 'end', type: 'credits', durationFrames: 60, props: {title: 'E'}},
  ],
  overlays: [],
  audio: [{id: 'bed', assetId: 'music', startFrame: 0}],
});
const HASHES = {hero: 'h1', other: 'o1', music: 'm1'};

function plan(raw: Raw, o: {hashes?: Record<string, string>; code?: string; renderer?: string; profile?: 'final' | 'draft'} = {}): RenderPlan {
  const {project} = parseProject(raw, {sceneTypes: TYPES});
  return planRender({
    project,
    timeline: compileTimeline(project),
    assetHashes: o.hashes ?? HASHES,
    codeDigest: o.code ?? 'code1',
    rendererDigest: o.renderer ?? 'r1',
    profile: PROFILES[o.profile ?? 'final'],
  });
}
const keys = (p: RenderPlan) => Object.fromEntries(p.units.map((u) => [u.id, u.key]));
/** Units of `b` that `a` has no copy of (by key): the ones a render of `b` after `a` must draw. */
const changed = (a: RenderPlan, b: RenderPlan): string[] => b.units.filter((u) => !a.units.some((x) => x.key === u.key)).map((u) => u.id);
const edit = (f: (r: Raw) => void): Raw => {
  const r = base();
  f(r);
  return r;
};
const ALL = ['intro', 'pic', 'pic2', 'num', 'end'];

describe('grouping', () => {
  test('isolated scenes are units of their own', () => {
    const p = plan(base());
    assert.deepEqual(
      p.units.map((u) => [u.id, u.startFrame, u.endFrame, u.grouping]),
      [
        ['intro', 0, 120, null],
        ['pic', 120, 270, null],
        ['pic2', 270, 330, null],
        ['num', 330, 390, null],
        ['end', 390, 450, null],
      ],
    );
  });
  test('a crossfade joins the two scenes', () => {
    const p = plan(edit((r) => Object.assign(r.scenes[2] as object, {transition: {type: 'crossfade', frames: 10}})));
    assert.deepEqual(
      p.units.map((u) => u.id),
      ['intro', 'pic+pic2', 'num', 'end'],
    );
    assert.match(p.units[1]?.grouping ?? '', /crossfade/);
    assert.deepEqual([p.units[1]?.startFrame, p.units[1]?.endFrame], [120, 320]);
  });
  test('an overlay joins every scene it covers', () => {
    const p = plan(edit((r) => r.overlays.push({id: 'o', type: 'text', startFrame: 100, durationFrames: 200, props: {text: 'x'}})));
    assert.deepEqual(
      p.units.map((u) => u.id),
      ['intro+pic+pic2', 'num', 'end'],
    );
    assert.match(p.units[0]?.grouping ?? '', /overlay "o"/);
  });
  test('units cover every frame once, in order', () => {
    for (const raw of [base(), edit((r) => r.overlays.push({id: 'o', type: 'text', startFrame: 0, durationFrames: 450, props: {text: 'x'}}))]) {
      const p = plan(raw);
      let at = 0;
      for (const u of p.units) {
        assert.equal(u.startFrame, at);
        at = u.endFrame;
      }
      assert.equal(at, p.totalFrames);
    }
  });
});

describe('invalidation', () => {
  test('the same input gives the same keys', () => {
    assert.deepEqual(keys(plan(base())), keys(plan(base())));
    assert.equal(plan(base()).snapshotDigest, plan(base()).snapshotDigest);
  });

  const cases: [string, () => RenderPlan, string[]][] = [
    ['props of one scene', () => plan(edit((r) => Object.assign(r.scenes[3] as object, {props: {value: 4, label: 'l'}}))), ['num', 'end']],
    ['the type of one scene', () => plan(edit((r) => Object.assign(r.scenes[0] as object, {type: 'stat', props: {value: 1, label: 'x'}}))), ['intro', 'end']],
    // "end" sees the whole film (timeline-dependent), so any asset of the film is in its key.
    ['the bytes of an asset', () => plan(base(), {hashes: {...HASHES, hero: 'h2'}}), ['pic', 'end']],
    ['the bytes of a sound', () => plan(base(), {hashes: {...HASHES, music: 'm2'}}), ['end']],
    ['the theme', () => plan(edit((r) => (r.theme = {background: '#000000'}))), ALL],
    ['the scene code or lockfile', () => plan(base(), {code: 'code2'}), ALL],
    ['the renderer or browser', () => plan(base(), {renderer: 'r2'}), ALL],
    ['the profile', () => plan(base(), {profile: 'draft'}), ALL],
    ['the frame rate', () => plan(edit((r) => (r.video.fps = 25))), ALL],
    ['the size', () => plan(edit((r) => (r.video.width = 1280))), ALL],
    ['the length of one scene', () => plan(edit((r) => Object.assign(r.scenes[1] as object, {durationFrames: 151}))), ['pic', 'end']],
    [
      'the order of two isolated scenes',
      () =>
        plan(
          edit((r) => {
            const [a, b] = [r.scenes[1], r.scenes[2]];
            r.scenes[1] = b as Record<string, unknown>;
            r.scenes[2] = a as Record<string, unknown>;
          }),
        ),
      ['end'],
    ],
    ['a crossfade added', () => plan(edit((r) => Object.assign(r.scenes[2] as object, {transition: {type: 'crossfade', frames: 10}}))), ['pic+pic2', 'end']],
    [
      'an overlay added over one scene',
      () => plan(edit((r) => r.overlays.push({id: 'o', type: 'text', startFrame: 130, durationFrames: 20, props: {text: 'x'}}))),
      ['pic', 'end'],
    ],
    ['the volume of the music', () => plan(edit((r) => Object.assign(r.audio[0] as object, {gain: 0.5}))), ['end']],
  ];
  for (const [what, make, expected] of cases) {
    test(`changing ${what} re-renders ${expected.length ? expected.join(', ') : 'nothing'}`, () => {
      const before = plan(base());
      const after = make();
      assert.deepEqual(changed(before, after).sort(), [...expected].sort());
      // Anything that changes the input of the run changes its snapshot, so a resume is refused.
      assert.notEqual(after.snapshotDigest, before.snapshotDigest);
    });
  }

  test('the sounds change the final film, and no isolated unit', () => {
    const before = plan(base());
    const after = plan(edit((r) => Object.assign(r.audio[0] as object, {gain: 0.5})));
    const isolated = (p: RenderPlan) => p.units.filter((u) => u.id !== 'end').map((u) => u.key);
    assert.deepEqual(isolated(before), isolated(after));
    assert.notEqual(before.finalKey, after.finalKey);
  });

  test('a scene that must see the whole film makes one unit', () => {
    const p = plan(base());
    const {project} = parseProject(base(), {sceneTypes: TYPES});
    const t = compileTimeline(project);
    const whole = {...t, scenes: t.scenes.map((s, i) => (i === 2 ? {...s, renderScope: 'composition' as const} : s))};
    const one = planRender({project, timeline: whole, assetHashes: HASHES, codeDigest: 'c', rendererDigest: 'r', profile: PROFILES.final});
    assert.equal(one.units.length, 1);
    assert.deepEqual([one.units[0]?.startFrame, one.units[0]?.endFrame], [0, p.totalFrames]);
  });

  test('a missing asset hash is an error, not a silent key', () => {
    assert.throws(() => plan(base(), {hashes: {music: 'm1', other: 'o1'}}), /hero/);
  });
});

describe('explanations', () => {
  test('say which part changed', () => {
    const before = plan(base());
    const after = plan(base(), {hashes: {...HASHES, hero: 'h2'}});
    const u = after.units.find((x) => x.id === 'pic');
    assert.ok(u);
    assert.equal(explainChange(u, before), 'an asset it uses changed');
    assert.equal(explainChange(u, null), 'not rendered before');
    const regrouped = plan(edit((r) => Object.assign(r.scenes[2] as object, {transition: {type: 'crossfade', frames: 10}})));
    const g = regrouped.units.find((x) => x.id === 'pic+pic2');
    assert.ok(g);
    assert.match(explainChange(g, before), /regrouped/);
  });
});

describe('profiles', () => {
  test('draft is half size with its own file name; odd results are refused', () => {
    assert.deepEqual(scaledSize(1920, 1080, PROFILES.draft), {width: 960, height: 540});
    assert.equal(scaledSize(1000, 1002, PROFILES.draft), null);
    assert.equal(outputFor('out/film.mp4', PROFILES.draft), 'out/film.draft.mp4');
    assert.equal(outputFor('out/film.mp4', PROFILES.final), 'out/film.mp4');
    assert.throws(
      () =>
        plan(
          edit((r) => (r.video = {width: 1000, height: 1002, fps: 30})),
          {profile: 'draft'},
        ),
      RangeError,
    );
  });
  test('draft and final never share a key, a snapshot or a film', () => {
    const f = plan(base());
    const d = plan(base(), {profile: 'draft'});
    for (const u of d.units) assert.ok(!f.units.some((x) => x.key === u.key));
    assert.notEqual(f.finalKey, d.finalKey);
    assert.deepEqual([d.width, d.height], [960, 540]);
  });
});
