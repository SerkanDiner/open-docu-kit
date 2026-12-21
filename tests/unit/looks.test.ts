// shared/looks: lighting rigs, materials and the grade's parameters.
import {expect, test} from 'vitest';
import {hexToLinear, kelvinToLinear, luminance} from '../../shared/looks/color.ts';
import {checkBackdrop, checkGrade, grade, NO_GRADE, whiteBalanceGains} from '../../shared/looks/grade.ts';
import {checkRig, lightDirection, RIGS, type RigName, rig} from '../../shared/looks/lighting.ts';
import {checkMaterial, MATERIALS, material} from '../../shared/looks/materials.ts';

test('every rig is valid, and the rigs differ where their situations do', () => {
  for (const name of Object.keys(RIGS) as RigName[]) expect(checkRig(rig(name)), name).toEqual([]);
  const ratio = (n: RigName) => (RIGS[n].key?.intensity ?? 0) / (RIGS[n].sky?.intensity ?? 1);
  // Overcast: the sky outshines the sun; a clear day: the reverse.
  expect(ratio('overcast')).toBeLessThan(1);
  expect(ratio('daylight')).toBeGreaterThan(2);
  // Interior lamps are warm, a night key is cool, the scientific key is close to neutral.
  expect(RIGS.interior.key.kelvin).toBeLessThan(3500);
  expect(RIGS.night.key.kelvin).toBeGreaterThan(7000);
  expect(Math.abs(RIGS.scientific.key.kelvin - 6500)).toBeLessThanOrEqual(500);
  // Night is the dimmest.
  for (const n of Object.keys(RIGS) as RigName[]) if (n !== 'night') expect(RIGS[n].key?.intensity ?? 0).toBeGreaterThan(RIGS.night.key.intensity);
});

test('overrides change one value; null removes a light; wrong values are refused', () => {
  const low = rig('daylight', {key: {elevation: 12, kelvin: 3800}});
  expect(low.key?.elevation).toBe(12);
  expect(low.key?.intensity).toBe(RIGS.daylight.key.intensity);
  expect(rig('daylight', {key: null}).key).toBeNull();
  expect(() => rig('daylight', {key: {kelvin: 900}})).toThrow(/key.kelvin must be from 1667/);
  expect(() => rig('daylight', {fill: {intensity: 1}})).toThrow(/does not have/);
  expect(() => rig('daylight', {sky: null})).toThrow(/sky environment needs the sky light/);
  expect(() => rig('daylight', {sky: {groundColor: 'brown'}})).toThrow(/#rrggbb/);
});

test('light directions: elevation 90 is straight up; azimuth 0 faces +z, 90 faces +x', () => {
  const near = (a: number[], b: number[]) => {
    for (const [i, v] of a.entries()) expect(v).toBeCloseTo(b[i] ?? Number.NaN, 12);
  };
  near(lightDirection(90, 0), [0, 1, 0]);
  near(lightDirection(0, 0), [0, 0, 1]);
  near(lightDirection(0, 90), [1, 0, 0]);
  near(lightDirection(30, 0), [0, 0.5, Math.sqrt(3) / 2]);
});

test('materials: metals reflect brightly and are fully metal; other surfaces stay within real albedos', () => {
  for (const [name, m] of Object.entries(MATERIALS)) expect(checkMaterial(m), name).toEqual([]);
  // The conversion to hex keeps the tabulated reflectance of brass within rounding.
  const brass = hexToLinear(MATERIALS.brass.color);
  for (const [i, c] of [0.91, 0.778, 0.423].entries()) expect(Math.abs((brass[i] ?? 0) - c)).toBeLessThan(0.005);
  expect(material('oak', {roughness: 0.5}).roughness).toBe(0.5);
  expect(checkMaterial({color: '#808080', roughness: 0.5, metalness: 0.5})[0]).toMatch(/in between describes no real surface/);
  expect(checkMaterial({color: '#202020', roughness: 0.5, metalness: 1})[0]).toMatch(/a metal reflects at least/);
  expect(checkMaterial({color: '#ffffff', roughness: 0.5, metalness: 0})[0]).toMatch(/fresh snow/);
  expect(checkMaterial({color: '#000000', roughness: 0.5, metalness: 0})[0]).toMatch(/charcoal/);
  expect(() => material('oak', {metalness: 1})).toThrow(/a metal reflects/);
});

test('grade: defaults change nothing; ranges are enforced; white balance keeps grey grey', () => {
  expect(grade()).toEqual(NO_GRADE);
  expect(checkGrade(NO_GRADE)).toEqual([]);
  expect(() => grade({exposure: 9})).toThrow(/exposure must be from -5 to 5/);
  expect(() => grade({grain: 0.5})).toThrow(/grain/);
  expect(() => grade({toneMapping: 'filmic' as never})).toThrow(/toneMapping/);

  for (const c of whiteBalanceGains(6500)) expect(c).toBeCloseTo(1, 12);
  // Balanced for 3200 K: the warm light of 3200 K becomes neutral, and a grey keeps its luminance.
  const gains = whiteBalanceGains(3200);
  const lamp = kelvinToLinear(3200).map((c, i) => c * (gains[i] ?? 0));
  const white = kelvinToLinear(6500);
  for (let i = 0; i < 3; i++) expect((lamp[i] ?? 0) / (lamp[1] ?? 1)).toBeCloseTo((white[i] ?? 0) / (white[1] ?? 1), 10);
  expect(luminance(gains)).toBeCloseTo(1, 12);
  expect(gains[2]).toBeGreaterThan(gains[0]); // balanced for warm light, the picture turns cooler
});

test('backdrop: 1 to 4 colours, top to bottom, written #rrggbb', () => {
  expect(checkBackdrop([{at: 0, color: '#8fb0cb'}])).toEqual([]);
  expect(checkBackdrop([])).toEqual(['a backdrop has 1 to 4 colours (got 0)']);
  expect(checkBackdrop(Array.from({length: 5}, (_, i) => ({at: i / 4, color: '#000000'})))[0]).toMatch(/1 to 4/);
  expect(
    checkBackdrop([
      {at: 0.6, color: '#000000'},
      {at: 0.2, color: '#ffffff'},
    ]),
  ).toEqual(['backdrop stops must go from top (0) to bottom (1)']);
  expect(checkBackdrop([{at: 1.5, color: 'sky'}])).toEqual(['backdrop stop 1 must be at 0 to 1 (got 1.5)', 'a colour must be written #rrggbb (got "sky")']);
});
