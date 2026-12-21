// shared/assets/manifest.ts: the rules of assets.json, and resolving an asset by id and revision.
import {expect, test} from 'vitest';
import {type Asset, cleared, parseAssetManifest, pathProblem, resolveAsset} from '../../shared/assets/manifest.ts';

const HASH = 'a'.repeat(64);
const asset = (o: Partial<Asset> = {}) => ({
  id: 'amphora',
  revision: 1,
  kind: 'model',
  file: 'models/amphora-r1.glb',
  sha256: HASH,
  bytes: 1000,
  variants: ['clean', 'weathered'],
  licence: {status: 'own'},
  ...o,
});
const parse = (...assets: unknown[]) => parseAssetManifest({assets});
const ok = (...assets: unknown[]) => {
  const r = parse(...assets);
  if (!r.manifest) throw new Error(r.problems.join('\n'));
  return r.manifest;
};

test('a valid manifest is read as it is; variants default to none', () => {
  const m = ok(asset(), asset({revision: 2, file: 'models/amphora-r2.glb'}), {...asset({id: 'tile', kind: 'texture', file: 'tile.png'}), variants: undefined});
  expect(m.assets.map((a) => `${a.id}@${a.revision}`)).toEqual(['amphora@1', 'amphora@2', 'tile@1']);
  expect(m.assets[2]?.variants).toEqual([]);
});

test('unsafe paths are refused', () => {
  for (const f of ['../x.glb', 'models/../../x.glb', '/abs/x.glb', 'C:/x.glb', 'models\\x.glb', '.hidden/x.glb', 'a//x.glb', './x.glb', 'a/ x.glb', ''])
    expect(pathProblem(f), f).not.toBeNull();
  for (const f of ['x.glb', 'models/amphora r1.glb', 'çanak/çömlek.glb']) expect(pathProblem(f), f).toBeNull();
  expect(parse(asset({file: '../../.env.glb'})).problems[0]).toMatch(/assets\[0\]\.file must not contain empty, "\." or "\.\." parts/);
});

test('every field is checked, with every problem reported at once', () => {
  const r = parse(
    asset({id: 'Amphora'}),
    asset({revision: 0}),
    asset({kind: 'video' as never}),
    asset({file: 'models/amphora.obj'}),
    asset({sha256: 'xyz'}),
    asset({bytes: 0}),
    asset({variants: ['a', 'a']}),
    asset({licence: {status: 'maybe' as never}}),
    asset({licence: {status: 'approved'}}),
    'not an object',
  );
  expect(r.manifest).toBeNull();
  const text = r.problems.join('\n');
  for (const want of [
    /assets\[0\]\.id must be lower-case/,
    /assets\[1\]\.revision must be a whole number from 1/,
    /assets\[2\]\.kind must be one of model, texture/,
    /assets\[3\]\.file must end in \.glb for a model/,
    /assets\[4\]\.sha256 must be 64/,
    /assets\[5\]\.bytes must be the file size/,
    /assets\[6\]\.variants must be a list of different names/,
    /assets\[7\]\.licence must be an object with a status/,
    /assets\[8\]\.licence: an approved licence needs its name and the source/,
    /assets\[9\] must be an object/,
  ])
    expect(text).toMatch(want);
  expect(parseAssetManifest([]).problems).toEqual(['assets.json must be an object with a list "assets"']);
});

test('an id and revision appear once; a file belongs to one revision', () => {
  expect(parse(asset(), asset()).problems).toEqual(['assets[1]: amphora revision 1 is listed twice']);
  expect(parse(asset(), asset({revision: 2})).problems[0]).toMatch(
    /assets\[1\]\.file models\/amphora-r1\.glb is already amphora@1: each revision needs its own file/,
  );
});

test('resolving is exact: id and revision, a variant the asset has, never a refused licence', () => {
  const m = ok(asset(), asset({revision: 3, file: 'models/amphora-r3.glb', variants: []}), asset({id: 'bust', file: 'bust.glb', licence: {status: 'refused'}}));
  expect(resolveAsset(m, {id: 'amphora', revision: 1, variant: 'weathered'}).file).toBe('models/amphora-r1.glb');
  expect(resolveAsset(m, {id: 'amphora', revision: 3}).file).toBe('models/amphora-r3.glb');
  expect(() => resolveAsset(m, {id: 'vase', revision: 1})).toThrow('no asset "vase" in assets.json; it lists amphora, bust');
  expect(() => resolveAsset(m, {id: 'amphora', revision: 2})).toThrow('asset "amphora" has no revision 2; it has 1, 3');
  expect(() => resolveAsset(m, {id: 'amphora', revision: 1, variant: 'gold'})).toThrow('has no variant "gold"; it has clean, weathered');
  expect(() => resolveAsset(m, {id: 'amphora', revision: 3, variant: 'clean'})).toThrow('it has none');
  expect(() => resolveAsset(m, {id: 'bust', revision: 1})).toThrow(/refused/);
});

test('only own and approved licences are cleared for a final export', () => {
  const m = ok(
    asset({licence: {status: 'own'}}),
    asset({id: 'b', file: 'b.glb', licence: {status: 'approved', name: 'CC-BY-4.0', source: 'https://example.org/b', credit: 'B by C'}}),
    asset({id: 'c', file: 'c.glb', licence: {status: 'pending'}}),
  );
  expect(m.assets.map(cleared)).toEqual([true, true, false]);
});
