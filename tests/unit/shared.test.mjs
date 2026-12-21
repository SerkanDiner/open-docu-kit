// T14 (loading) and T15 (deterministic seeking) for the shared TypeScript helpers.
// Node runs the .ts files directly (type stripping, Node 22.18+).
import assert from 'node:assert/strict';
import test from 'node:test';
import {gsap} from 'gsap';
import {createLoadCache, loadFonts, once, reason} from '../../shared/loading.ts';
import {seekable} from '../../shared/timeline.ts';
import {clamp, progress, secondsToFrames} from '../../shared/timing.ts';

test('timing helpers', () => {
  assert.equal(clamp(2), 1);
  assert.equal(clamp(-1), 0);
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(secondsToFrames(8.2, 30), 246);
  assert.equal(secondsToFrames(4.2, 30), 126);
  assert.equal(progress(1, 0.5, 1), 0.5);
  assert.equal(progress(0, 1, 0), 0);
  assert.equal(progress(1, 1, 0), 1);
});

const KEYS = ['x', 'y', 'z', 'moon', 'title', 'sub', 'black'];
/** Only the animated values (GSAP also keeps a `_gsap` link on the object, as it always did). @param {Record<string, number>} v */
const pick = (v) => Object.fromEntries(KEYS.map((k) => [k, v[k]]));

/** The starter's first scene timeline (films/starter/src/scenes.tsx, Night). */
const night = () =>
  seekable({x: -4, y: 3.6, z: 22, moon: 0, title: 0, sub: 0, black: 1}, (tl, s) => {
    tl.to(s, {black: 0, duration: 0.8}, 0)
      .to(s, {x: 3, y: 2.9, z: 15, duration: 4.3, ease: 'sine.inOut'}, 0)
      .to(s, {moon: 1, duration: 4, ease: 'power2.out'}, 0)
      .to(s, {title: 1, duration: 1.1, ease: 'power3.out'}, 0.7)
      .to(s, {sub: 1, duration: 1, ease: 'power3.out'}, 1.2)
      .to(s, {black: 1, duration: 0.4}, 3.8);
  });

test('T15 the same frame gives the same values, in any order', () => {
  const times = Array.from({length: 127}, (_, f) => f / 30);
  const inOrder = night();
  const expected = times.map((t) => pick(inOrder.at(t)));
  const shuffled = night();
  const order = [...times.keys()].sort((a, b) => ((a * 7919) % 127) - ((b * 7919) % 127));
  for (const i of order) assert.deepEqual(pick(shuffled.at(times[i])), expected[i], `frame ${i}`);
  // Seeking backwards and repeating a frame changes nothing.
  assert.deepEqual(pick(inOrder.at(2)), expected[60]);
  assert.deepEqual(pick(inOrder.at(0)), expected[0]);
  assert.deepEqual(pick(inOrder.at(0)), {x: -4, y: 3.6, z: 22, moon: 0, title: 0, sub: 0, black: 1});
  assert.equal(expected[126].black, 1);
});

test('T15 the returned values are copies; the init object is never changed', () => {
  const init = {a: 0};
  const s = seekable(init, (tl, v) => void tl.to(v, {a: 1, duration: 1, ease: 'none'}, 0));
  const v = s.at(0.5);
  v.a = 99;
  assert.equal(s.at(0.5).a, 0.5);
  assert.deepEqual(init, {a: 0});
});

test('T15 disposing releases the timeline from GSAP (no growth per mounted scene)', () => {
  const count = () => gsap.globalTimeline.getChildren(false, false, true).length;
  const before = count();
  const list = Array.from({length: 20}, () => night());
  assert.equal(count(), before + 20, 'paused timelines stay attached until disposed');
  list.forEach((s) => s.dispose());
  assert.equal(count(), before);
});

test('T14 a failed load is not cached; the next request tries again', async () => {
  const cache = createLoadCache();
  let calls = 0;
  const load = async () => {
    calls++;
    if (calls === 1) throw new Error('404 badge.jpg');
    return 'texture';
  };
  await assert.rejects(cache.get('badge', load), /404 badge\.jpg/);
  assert.equal(cache.has('badge'), false);
  assert.equal(await cache.get('badge', load), 'texture');
  assert.equal(await cache.get('badge', load), 'texture');
  assert.equal(calls, 2, 'a successful load is shared');
});

test('T14 a load that throws synchronously becomes a rejection, not a crash', async () => {
  const cache = createLoadCache();
  await assert.rejects(
    cache.get('x', () => {
      throw new Error('sync');
    }),
    /sync/,
  );
});

test('T14 settlement happens once; reasons are readable', () => {
  let n = 0;
  const f = once(() => n++);
  f();
  f();
  assert.equal(n, 1);
  assert.equal(reason(new Error('boom')), 'boom');
  assert.equal(reason({type: 'error'}), 'error event');
  assert.equal(reason('x'), 'x');
});

test('T14 fonts: a refused load gives a message naming the fonts', async () => {
  await loadFonts({load: async () => []}, ['500 80px "EB Garamond Variable"'], 'Aa');
  await assert.rejects(
    loadFonts({load: async () => Promise.reject(new SyntaxError('bad font spec'))}, ['nonsense'], 'Aa'),
    /Fonts could not be loaded \(nonsense\): bad font spec/,
  );
});
