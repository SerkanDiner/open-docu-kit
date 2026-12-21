// src/assets/registry.ts, glb.ts and models.ts: assets.json on disk, made models, final-export checks, attribution.
import fs from 'node:fs';
import path from 'node:path';
import {expect, test} from 'vitest';
import {readGlb, writeGlb} from '../../src/assets/glb.ts';
import {amphora} from '../../src/assets/models.ts';
import {assetStates, attribution, finalExportProblems, generateAssets, readAssetManifest, requireAssetsReady} from '../../src/assets/registry.ts';
import {sha256} from '../../src/core/hash.ts';
import {tmpDir} from '../helpers.ts';

/** The amphora's bytes, pinned: the generator must make exactly these on every machine. */
const AMPHORA = {sha256: '44f06ae0b58cd923992399fb0dc0ca9c30321153df5e8ae2a314e2ca9847e2ec', bytes: 197684};

function film(assets: unknown[]): string {
  const dir = tmpDir('docu-assets-');
  fs.mkdirSync(path.join(dir, 'public'));
  fs.writeFileSync(path.join(dir, 'assets.json'), JSON.stringify({assets}));
  return dir;
}
const amphoraEntry = (o: Record<string, unknown> = {}) => ({
  id: 'amphora',
  revision: 1,
  kind: 'model',
  file: 'models/amphora-r1.glb',
  ...AMPHORA,
  variants: ['clean', 'weathered'],
  licence: {status: 'own', author: 'open-docu-kit'},
  generator: 'amphora',
  ...o,
});

test('the amphora is the same bytes every time, and a valid glTF 2.0 binary', () => {
  const a = amphora();
  expect({sha256: sha256(a), bytes: a.length}).toEqual(AMPHORA);
  expect(amphora().equals(a)).toBe(true);
  const {json, binLength} = readGlb(a);
  expect((json.asset as {version: string}).version).toBe('2.0');
  expect((json.meshes as {name: string}[]).map((m) => m.name)).toEqual(['body', 'handle-right', 'handle-left']);
  expect(binLength).toBe((json.buffers as {byteLength: number}[])[0]?.byteLength);
  // It stands on its toe, 1 m tall (a little more at the rim's top), no wider than 0.31 m.
  const pos = (json.accessors as {min?: number[]; max?: number[]}[])[0];
  expect(pos?.min?.[1]).toBeCloseTo(-0.0015, 3);
  expect(pos?.max?.[1]).toBeGreaterThan(0.96);
  expect(pos?.max?.[1]).toBeLessThan(0.98);
  expect((pos?.max?.[0] ?? 0) * 2).toBeLessThan(0.31);
});

test('the writer refuses broken meshes; the reader refuses what is not a glb', () => {
  const m = {name: 'm', color: [0.5, 0.5, 0.5] as [number, number, number], roughness: 0.5, metalness: 0 as const};
  const tri = {name: 't', positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), normals: new Float32Array(9), material: m};
  expect(() => writeGlb([], 'x')).toThrow(/at least one part/);
  expect(() => writeGlb([{...tri, indices: new Uint16Array([0, 1, 3])}], 'x')).toThrow(/index 3 is past the last vertex/);
  expect(() => writeGlb([{...tri, indices: new Uint16Array([0, 1])}], 'x')).toThrow(/threes/);
  expect(() => writeGlb([{...tri, positions: new Float32Array([0, 0, Number.NaN, 1, 0, 0, 0, 1, 0]), indices: new Uint16Array([0, 1, 2])}], 'x')).toThrow(
    /finite/,
  );
  expect(() => readGlb(Buffer.from('not a model at all'))).toThrow(/not a \.glb/);
  const ok = writeGlb([{...tri, indices: new Uint16Array([0, 1, 2])}], 'x');
  expect(() => readGlb(Buffer.concat([ok, Buffer.alloc(4)]))).toThrow(/different length/);
});

test('a film without assets.json has no registered assets; a broken one is refused with every problem', () => {
  const none = tmpDir('docu-assets-');
  expect(readAssetManifest(none)).toEqual({assets: []});
  const bad = film([amphoraEntry({id: 'Bad'}), amphoraEntry({file: '../escape.glb'})]);
  expect(() => readAssetManifest(bad)).toThrow(/assets\[0\]\.id[\s\S]*assets\[1\]\.file/);
  fs.writeFileSync(path.join(bad, 'assets.json'), '{not json');
  expect(() => readAssetManifest(bad)).toThrow(/is not valid JSON/);
  expect(() => readAssetManifest(film([amphoraEntry({generator: 'teapot'})]))).toThrow(/generator "teapot", which the kit does not have \(it has amphora\)/);
});

test('setup makes a missing generated model with the pinned bytes, once; a changed generator is a new revision', async () => {
  const dir = film([amphoraEntry()]);
  expect((await assetStates(dir)).map((s) => s.state)).toEqual(['missing']);
  expect(generateAssets(dir)).toEqual({created: ['models/amphora-r1.glb'], problems: []});
  expect(generateAssets(dir)).toEqual({created: [], problems: []});
  expect((await assetStates(dir)).map((s) => s.state)).toEqual(['ok']);

  const changed = film([amphoraEntry({sha256: 'b'.repeat(64)})]);
  const r = generateAssets(changed);
  expect(r.created).toEqual([]);
  expect(r.problems[0]).toMatch(/now makes 197684 bytes with SHA-256 44f06ae0.*add a new revision/);
  expect(fs.existsSync(path.join(changed, 'public/models/amphora-r1.glb'))).toBe(false);
});

test('a file that is not the pinned one, or a link out of public/, is caught', async () => {
  const dir = film([amphoraEntry(), amphoraEntry({id: 'link', file: 'link.glb', generator: undefined})]);
  generateAssets(dir);
  const f = path.join(dir, 'public/models/amphora-r1.glb');
  fs.appendFileSync(f, Buffer.from([0]));
  const outside = path.join(tmpDir('docu-outside-'), 'secret.glb');
  fs.writeFileSync(outside, 'x');
  fs.symlinkSync(outside, path.join(dir, 'public/link.glb'));
  const states = await assetStates(dir);
  expect(states.map((s) => s.state)).toEqual(['changed', 'unsafe']);
  const problems = finalExportProblems(states);
  expect(problems[0]).toMatch(/amphora revision 1 \(models\/amphora-r1\.glb\) is not the file the manifest pins .*197685 bytes/);
  expect(problems[1]).toMatch(/link revision 1 \(link\.glb\) is a link that leads outside the film’s public folder/);
});

test('a final export needs every file present, pinned and cleared; a preview does not check', async () => {
  const dir = film([
    amphoraEntry(),
    amphoraEntry({id: 'kiln', file: 'kiln.glb', generator: undefined, licence: {status: 'pending'}}),
    amphoraEntry({
      id: 'tile',
      kind: 'texture',
      file: 'tile.png',
      generator: undefined,
      licence: {status: 'approved', name: 'CC-BY-4.0', source: 'https://example.org/tile', credit: 'Tile by A. Potter'},
    }),
  ]);
  await expect(requireAssetsReady(dir)).rejects.toThrow(/not ready for a final export/);
  const problems = finalExportProblems(await assetStates(dir));
  expect(problems).toEqual([
    'amphora revision 1 (models/amphora-r1.glb) is missing; pnpm run setup makes it',
    'kiln revision 1 (kiln.glb) is missing',
    'kiln revision 1 (kiln.glb): its licence is pending, not cleared (own or approved)',
    'tile revision 1 (tile.png) is missing',
  ]);
  const ready = film([amphoraEntry()]);
  generateAssets(ready);
  await expect(requireAssetsReady(ready)).resolves.toBeUndefined();
  await expect(requireAssetsReady(tmpDir('docu-assets-'))).resolves.toBeUndefined();
});

test('attribution lists every registered asset with its credit and licence', () => {
  const dir = film([
    amphoraEntry(),
    amphoraEntry({
      id: 'tile',
      kind: 'texture',
      file: 'tile.png',
      generator: undefined,
      licence: {status: 'approved', name: 'CC-BY-4.0', source: 'https://example.org/tile', credit: 'Tile by A. Potter'},
    }),
  ]);
  expect(attribution(readAssetManifest(dir))).toBe(
    [
      '# Asset attribution',
      '',
      'Every model and texture registered in assets.json, by id and revision.',
      '',
      '- **amphora** r1 (model, `models/amphora-r1.glb`): open-docu-kit · licence own',
      '- **tile** r1 (texture, `tile.png`): Tile by A. Potter · CC-BY-4.0 · https://example.org/tile · licence approved',
      '',
    ].join('\n'),
  );
});
