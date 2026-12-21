// The project file: checking (manifest.ts), compiling to frames (timeline.ts) and canonical hashing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {describe, test} from 'vitest';
import {sceneTypes as demoTypes} from '../../films/declarative-demo/src/scene-types.ts';
import {BUILT_IN_SCENES} from '../../shared/scenes/contract.ts';
import {ToolError} from '../../src/core/errors.ts';
import {canonicalJson, digest} from '../../src/core/hash.ts';
import {parseProject, relativePathProblem, type SceneTypes} from '../../src/project/manifest.ts';
import {compileTimeline} from '../../src/project/timeline.ts';
import {ROOT} from '../helpers.ts';

const DEMO = JSON.parse(fs.readFileSync(path.join(ROOT, 'films/declarative-demo/project.json'), 'utf8'));
const TYPES: SceneTypes = {...BUILT_IN_SCENES, ...demoTypes};

const clone = <T>(v: T): T => structuredClone(v);
/** The problems a project produces, as one string (ToolError message). */
function problems(raw: unknown, types = TYPES): string {
  try {
    const {project} = parseProject(raw, {sceneTypes: types, label: 'p.json'});
    compileTimeline(project, 'p.json');
  } catch (e) {
    assert.ok(e instanceof ToolError, String(e));
    return e.message;
  }
  return '';
}
type RawScene = {id: string; type: string; durationFrames: number; props: Record<string, unknown>};
const minimal = (): {schemaVersion: number; id: string; video: {width: number; height: number; fps: number}; scenes: RawScene[]} => ({
  schemaVersion: 1,
  id: 'tiny',
  video: {width: 320, height: 180, fps: 30},
  scenes: [
    {id: 'a', type: 'title', durationFrames: 30, props: {title: 'A'}},
    {id: 'b', type: 'title', durationFrames: 45, props: {title: 'B'}},
  ],
});

describe('parseProject', () => {
  test('the demo project is valid and fills in defaults', () => {
    const {project, warnings} = parseProject(DEMO, {sceneTypes: TYPES});
    assert.deepEqual(warnings, []);
    assert.equal(project.id, 'declarative-demo');
    assert.equal(project.output, 'out/declarative-demo.mp4');
    assert.deepEqual(
      project.scenes.map((s) => [s.id, s.durationFrames, s.transitionFrames, s.renderScope]),
      [
        ['intro', 120, 0, 'isolated'],
        ['chapter-one', 150, 0, 'isolated'],
        ['numbers', 60, 0, 'isolated'],
        ['outro', 60, 0, 'timeline-dependent'],
      ],
    );
    assert.deepEqual(project.scenes[1]?.assetIds, ['hero']);
    assert.equal(project.audio[0]?.durationFrames, null);
  });

  test('rejects with the JSON path of every problem', () => {
    const raw = clone(minimal()) as Record<string, unknown> & {scenes: Record<string, unknown>[]};
    raw.extra = 1;
    (raw.scenes[0] as {durationFrames: number}).durationFrames = 0;
    (raw.scenes[1] as {props: Record<string, unknown>}).props = {title: 'B', colour: 'red'};
    const m = problems(raw);
    assert.match(m, /p\.json\.extra/);
    assert.match(m, /p\.json\.scenes\[0\]\.durationFrames/);
    assert.match(m, /p\.json\.scenes\[1\]\.props\.colour/);
  });

  const bad: [string, (p: ReturnType<typeof minimal> & Record<string, unknown>) => void, RegExp][] = [
    ['an unknown scene type', (p) => Object.assign(p.scenes[0] as object, {type: 'nope'}), /type.*nope|nope.*type/i],
    ['duplicate scene ids', (p) => Object.assign(p.scenes[1] as object, {id: 'a'}), /\ba\b.*(twice|duplicate|already)/i],
    ['an id with capitals', (p) => Object.assign(p, {id: 'Tiny'}), /p\.json\.id/],
    ['an odd width', (p) => Object.assign(p.video, {width: 321}), /width/],
    ['a frame rate of 0', (p) => Object.assign(p.video, {fps: 0}), /fps/],
    ['fractional frames', (p) => Object.assign(p.scenes[0] as object, {durationFrames: 1.5}), /durationFrames/],
    [
      'a crossfade into the first scene',
      (p) => Object.assign(p.scenes[0] as object, {transition: {type: 'crossfade', frames: 5}}),
      /nothing to cross-fade from/,
    ],
    ['a schema from the future', (p) => Object.assign(p, {schemaVersion: 2}), /schemaVersion: is 2[\s\S]*Update Open Docu Kit/],
    ['a missing schemaVersion', (p) => delete (p as Record<string, unknown>).schemaVersion, /schemaVersion/],
    ['an output outside out/', (p) => Object.assign(p, {output: 'film.mp4'}), /output/],
    ['an output that is not a video', (p) => Object.assign(p, {output: 'out/film.txt'}), /output/],
    ['an image asset outside public/', (p) => Object.assign(p, {assets: {pic: {path: 'media/pic.png', kind: 'image'}}}), /public/],
    ['an asset URL', (p) => Object.assign(p, {assets: {pic: {path: 'https://example.com/a.png', kind: 'image'}}}), /URL/],
    ['an asset path with ..', (p) => Object.assign(p, {assets: {pic: {path: 'public/../../x.png', kind: 'image'}}}), /\.\./],
    ['an unknown asset id in props', (p) => (p.scenes[0] = {id: 'a', type: 'image-caption', durationFrames: 30, props: {assetId: 'ghost'}}), /ghost/],
    [
      'an audio asset used as an image',
      (p) => {
        Object.assign(p, {assets: {snd: {path: 'media/a.wav', kind: 'audio'}}});
        p.scenes[0] = {id: 'a', type: 'image-caption', durationFrames: 30, props: {assetId: 'snd'}};
      },
      /snd/,
    ],
    [
      'a scene longer than 3 hours',
      (p) => Object.assign(p.scenes[0] as object, {durationFrames: 3 * 3600 * 30 + 1}),
      /durationFrames: must be between 1 and 324000/,
    ],
    [
      'a film longer than 3 hours',
      (p) => {
        Object.assign(p.scenes[0] as object, {durationFrames: 200_000});
        Object.assign(p.scenes[1] as object, {durationFrames: 200_000});
      },
      /minutes; the limit is 180/,
    ],
    ['a crossfade as long as the scene before', (p) => Object.assign(p.scenes[1] as object, {transition: {type: 'crossfade', frames: 30}}), /transition/i],
    [
      'an overlay past the end',
      (p) => Object.assign(p, {overlays: [{id: 'o', type: 'text', startFrame: 60, durationFrames: 30, props: {text: 'x'}}]}),
      /overlay|o\b/i,
    ],
    [
      'a sound past the end',
      (p) => Object.assign(p, {assets: {m: {path: 'media/m.wav', kind: 'audio'}}, audio: [{id: 's', assetId: 'm', startFrame: 60, durationFrames: 30}]}),
      /audio|sound/i,
    ],
    [
      'a sound starting at the end',
      (p) => Object.assign(p, {assets: {m: {path: 'media/m.wav', kind: 'audio'}}, audio: [{id: 's', assetId: 'm', startFrame: 75}]}),
      /audio|sound/i,
    ],
    [
      'a scene type named like an object property',
      (p) => Object.assign(p.scenes[0] as object, {type: 'constructor'}),
      /"constructor" is not a known scene type/,
    ],
    [
      'an overlay type named like an object property',
      (p) => Object.assign(p, {overlays: [{id: 'o', type: 'toString', startFrame: 0, durationFrames: 10, props: {}}]}),
      /"toString" is not a known overlay type/,
    ],
    ['an unknown overlay type', (p) => Object.assign(p, {overlays: [{id: 'o', type: 'marquee', startFrame: 0, durationFrames: 10, props: {}}]}), /marquee/],
  ];
  for (const [name, change, expected] of bad) {
    test(`refuses ${name}`, () => {
      const p = clone(minimal()) as ReturnType<typeof minimal> & Record<string, unknown>;
      change(p);
      const m = problems(p);
      assert.notEqual(m, '', 'expected a problem');
      assert.match(m, expected);
    });
  }

  test('warns about an asset that is not used', () => {
    const p = {...minimal(), assets: {spare: {path: 'public/spare.png', kind: 'image'}}};
    assert.match(parseProject(p, {sceneTypes: TYPES}).warnings.join('\n'), /spare/);
  });

  test('a custom scene type is unknown unless the project declares it', () => {
    assert.match(problems(DEMO, BUILT_IN_SCENES), /credits/);
  });

  test('relativePathProblem', () => {
    assert.equal(relativePathProblem('public/a.png'), null);
    for (const p of ['', '/etc/passwd', 'C:/x.png', 'a\\b.png', '../a.png', 'a/./b.png', 'a//b.png', 'file:///a.png', 'http://x/a.png'])
      assert.notEqual(relativePathProblem(p), null, p);
  });
});

describe('compileTimeline', () => {
  test('the demo is 390 frames of half-open ranges', () => {
    const t = compileTimeline(parseProject(DEMO, {sceneTypes: TYPES}).project);
    assert.equal(t.totalFrames, 390);
    assert.deepEqual(
      t.scenes.map((s) => [s.id, s.startFrame, s.endFrame]),
      [
        ['intro', 0, 120],
        ['chapter-one', 120, 270],
        ['numbers', 270, 330],
        ['outro', 330, 390],
      ],
    );
    assert.deepEqual([t.overlays[0]?.startFrame, t.overlays[0]?.endFrame], [150, 240]);
    assert.deepEqual([t.audio[0]?.startFrame, t.audio[0]?.endFrame], [0, 390]);
    assert.deepEqual(t.images, {hero: 'assets/hero.png'});
  });

  test('a crossfade overlaps the scenes: 120 + 180 with 12 frames is 288', () => {
    const p = {
      ...minimal(),
      scenes: [
        {id: 'a', type: 'title', durationFrames: 120, props: {title: 'A'}},
        {id: 'b', type: 'title', durationFrames: 180, transition: {type: 'crossfade', frames: 12}, props: {title: 'B'}},
      ],
    };
    const t = compileTimeline(parseProject(p, {sceneTypes: TYPES}).project);
    assert.equal(t.totalFrames, 288);
    assert.deepEqual(
      t.scenes.map((s) => [s.startFrame, s.endFrame, s.transitionInFrames]),
      [
        [0, 120, 0],
        [108, 288, 12],
      ],
    );
  });

  test('crossfades in and out of one scene must fit in it', () => {
    const p = {
      ...minimal(),
      scenes: [
        {id: 'a', type: 'title', durationFrames: 60, props: {title: 'A'}},
        {id: 'b', type: 'title', durationFrames: 20, transition: {type: 'crossfade', frames: 12}, props: {title: 'B'}},
        {id: 'c', type: 'title', durationFrames: 60, transition: {type: 'crossfade', frames: 12}, props: {title: 'C'}},
      ],
    };
    assert.match(problems(p), /transition|crossfade/i);
  });

  test('a sound without a length lasts to the end of the film, minus its trim', () => {
    const p = {...minimal(), assets: {m: {path: 'media/m.wav', kind: 'audio'}}, audio: [{id: 's', assetId: 'm', startFrame: 10, trimStartFrames: 5}]};
    const t = compileTimeline(parseProject(p, {sceneTypes: TYPES}).project);
    assert.deepEqual([t.audio[0]?.startFrame, t.audio[0]?.endFrame, t.audio[0]?.trimStartFrames], [10, 75, 5]);
  });
});

describe('canonical hashing', () => {
  test('key order does not matter; values do', () => {
    assert.equal(canonicalJson({b: 1, a: {d: [1, 2], c: 'x'}}), '{"a":{"c":"x","d":[1,2]},"b":1}');
    assert.equal(digest({a: 1, b: 2}), digest({b: 2, a: 1}));
    assert.notEqual(digest({a: [1, 2]}), digest({a: [2, 1]}));
    assert.equal(canonicalJson({a: undefined, b: -0}), '{"b":0}');
  });
  test('refuses what JSON cannot say exactly', () => {
    for (const v of [Number.NaN, Number.POSITIVE_INFINITY, [undefined], new Date(0), new Map()]) assert.throws(() => canonicalJson({v}));
  });
});
