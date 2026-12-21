// shared/looks/color.ts: colour temperature, sRGB transfer, luminance.
import {expect, test} from 'vitest';
import {hexToLinear, kelvinToLinear, linearToHex, linearToSrgb, luminance, srgbToLinear} from '../../shared/looks/color.ts';

test('black-body colours match the published sRGB table (Charity, "What color is a blackbody?", 2° observer)', () => {
  // [kelvin, r, g, b] in display sRGB 0–255, largest channel 255.
  const table: [number, number, number, number][] = [
    [2000, 255, 137, 18],
    [3000, 255, 180, 107],
    [4000, 255, 209, 163],
    [5000, 255, 228, 206],
    [6000, 255, 243, 239],
    [7000, 245, 243, 255],
    [10000, 204, 219, 255],
  ];
  for (const [k, ...want] of table) {
    const got = kelvinToLinear(k).map((c) => Math.round(linearToSrgb(c) * 255));
    for (const [i, w] of want.entries()) expect(Math.abs((got[i] ?? 0) - w), `${k} K channel ${i}: ${got} vs ${want}`).toBeLessThanOrEqual(4);
  }
});

test('warm below 6500 K, cool above, about neutral at 6500 K', () => {
  const [r1, , b1] = kelvinToLinear(3200);
  expect(r1).toBe(1);
  expect(b1).toBeLessThan(0.5);
  const [r2, , b2] = kelvinToLinear(12000);
  expect(b2).toBe(1);
  expect(r2).toBeLessThan(0.8);
  for (const c of kelvinToLinear(6500)) expect(c).toBeGreaterThan(0.93);
  expect(() => kelvinToLinear(1000)).toThrow(/1667 to 25000/);
  expect(() => kelvinToLinear(Number.NaN)).toThrow();
});

test('sRGB transfer: values from the standard, round trips, hex', () => {
  expect(srgbToLinear(0.5)).toBeCloseTo(0.214041, 6);
  expect(linearToSrgb(0.18)).toBeCloseTo(0.461356, 6); // 18 % grey is about 46 % in display sRGB
  for (let i = 0; i <= 255; i++) expect(Math.round(linearToSrgb(srgbToLinear(i / 255)) * 255)).toBe(i);
  expect(linearToHex(hexToLinear('#c8742f'))).toBe('#c8742f');
  expect(luminance([1, 1, 1])).toBeCloseTo(1, 12);
  expect(() => hexToLinear('red')).toThrow(/#rrggbb/);
});
