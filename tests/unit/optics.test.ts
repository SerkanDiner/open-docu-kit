// shared/camera/optics.ts: thin-lens blur, depth of field, focus plans and named lenses.
import {describe, expect, test} from 'vitest';
import {type CameraPose, cameraAxes, fovFromFocalLength} from '../../shared/camera/camera.ts';
import {
  blurDiameterMm,
  checkLens,
  depthOfField,
  distanceAlongView,
  focusDistanceAt,
  focusDistanceForPose,
  frameHeightOnSensorMm,
  LENSES,
  lensFov,
} from '../../shared/camera/optics.ts';

const fifty = {focalLengthMm: 50, fNumber: 8};

describe('depth of field', () => {
  test('the hyperfocal distance of a 50 mm lens at f/8 on full frame is the published 10.4 m', () => {
    // Tables use f² / (N c) with c = 0.03 mm: 10.4 m. The exact thin-lens form adds the focal length (5 cm).
    expect(Math.abs(depthOfField(fifty, 3).hyperfocal - 10.4)).toBeLessThan(0.1);
  });

  test('the limits are where the blur disc equals the circle of confusion', () => {
    for (const [lens, focus] of [
      [fifty, 3],
      [{focalLengthMm: 85, fNumber: 1.8}, 1.5],
      [{focalLengthMm: 24, fNumber: 11}, 1],
      [{focalLengthMm: 135, fNumber: 4}, 20],
    ] as const) {
      const {near, far} = depthOfField(lens, focus);
      expect(blurDiameterMm(lens, focus, near)).toBeCloseTo(0.03, 9);
      expect(blurDiameterMm(lens, focus, far)).toBeCloseTo(0.03, 9);
      expect(near).toBeLessThan(focus);
      expect(far).toBeGreaterThan(focus);
    }
  });

  test('focused at the hyperfocal distance, everything from half of it to infinity is sharp', () => {
    const {hyperfocal} = depthOfField(fifty, 3);
    const at = depthOfField(fifty, hyperfocal);
    expect(at.far).toBe(Number.POSITIVE_INFINITY);
    expect(at.near).toBeCloseTo(hyperfocal / 2, 1);
  });

  test('blur: none at the focus distance; more with a longer lens or a wider aperture; a limit at infinity', () => {
    expect(blurDiameterMm(fifty, 3, 3)).toBe(0);
    const at10 = blurDiameterMm(fifty, 3, 10);
    expect(blurDiameterMm({focalLengthMm: 50, fNumber: 2}, 3, 10)).toBeCloseTo(at10 * 4, 12);
    expect(blurDiameterMm({focalLengthMm: 100, fNumber: 8}, 3, 10)).toBeGreaterThan(at10 * 4);
    const limit = ((0.05 * 0.05) / (8 * (3 - 0.05))) * 1000;
    expect(blurDiameterMm(fifty, 3, 1e9)).toBeCloseTo(limit, 9);
    expect(blurDiameterMm(fifty, 3, 1e9)).toBeLessThan(limit);
  });

  test('impossible lenses and distances are refused with the reason', () => {
    expect(checkLens({focalLengthMm: 0, fNumber: 4})).toEqual([expect.stringMatching(/focal length/)]);
    expect(checkLens({focalLengthMm: 50, fNumber: Number.NaN})).toEqual([expect.stringMatching(/f-number/)]);
    expect(checkLens({focalLengthMm: 50, fNumber: 0.5})).toEqual([expect.stringMatching(/f-number/)]);
    expect(() => blurDiameterMm(fifty, 0.04, 2)).toThrow(/beyond the focal length/);
    expect(() => blurDiameterMm(fifty, 3, 0)).toThrow(/positive/);
    expect(() => depthOfField(fifty, 3, 0)).toThrow(/circle of confusion/);
  });

  test('the frame height on the sensor: 24 mm for a full-frame 3:2 picture, 20.25 mm for 16:9 cut from it', () => {
    expect(frameHeightOnSensorMm(50, fovFromFocalLength(50, 3 / 2))).toBeCloseTo(24, 9);
    expect(frameHeightOnSensorMm(50, fovFromFocalLength(50, 16 / 9))).toBeCloseTo(20.25, 9);
  });
});

describe('focus', () => {
  const pose: CameraPose = {position: [0, 1, 10], target: [0, 1, 0], fovDegrees: 30};
  const {forward} = cameraAxes(pose);

  test('distance to a point is measured along the line of sight (a flat plane of focus)', () => {
    expect(distanceAlongView(pose.position, forward, [0, 1, 4])).toBeCloseTo(6, 12);
    expect(distanceAlongView(pose.position, forward, [3, -2, 4])).toBeCloseTo(6, 12);
    expect(focusDistanceForPose({point: [5, 1, 0]}, 0, pose)).toBeCloseTo(10, 12);
    expect(focusDistanceForPose({distance: 2.5}, 99, pose)).toBe(2.5);
  });

  test('a pull holds before and after, and moves evenly in dioptres between', () => {
    const plan = {pull: {from: {distance: 1}, to: {point: [0, 1, 6] as [number, number, number]}, fromFrame: 10, toFrame: 40, ease: 'linear' as const}};
    expect(focusDistanceForPose(plan, 0, pose)).toBe(1);
    expect(focusDistanceForPose(plan, 10, pose)).toBe(1);
    expect(focusDistanceForPose(plan, 40, pose)).toBeCloseTo(4, 12);
    expect(focusDistanceForPose(plan, 90, pose)).toBeCloseTo(4, 12);
    // Halfway in dioptres: 1/1 and 1/4 average to 0.625, so 1.6 units, not the 2.5 of a straight average.
    expect(focusDistanceForPose(plan, 25, pose)).toBeCloseTo(1.6, 12);
  });

  test('the same frame gives the same focus in any order', () => {
    const plan = {pull: {from: {distance: 0.8}, to: {distance: 6}, toFrame: 60}};
    const frames = Array.from({length: 61}, (_, i) => i);
    const once = frames.map((f) => focusDistanceForPose(plan, f, pose));
    const shuffled = [...frames].sort((a, b) => ((a * 37) % 61) - ((b * 37) % 61));
    for (const f of shuffled) expect(focusDistanceForPose(plan, f, pose)).toBe(once[f]);
  });

  test('a focus point behind the camera, a backwards pull and an unknown ease are refused', () => {
    expect(() => focusDistanceForPose({point: [0, 1, 12]}, 0, pose)).toThrow(/not in front of the camera/);
    expect(() => focusDistanceForPose({distance: -1}, 0, pose)).toThrow(/positive/);
    expect(() => focusDistanceForPose({pull: {from: {distance: 1}, to: {distance: 2}, fromFrame: 30, toFrame: 30}}, 0, pose)).toThrow(/after fromFrame/);
    expect(() => focusDistanceAt({pull: {from: {distance: 1}, to: {distance: 2}, toFrame: 9, ease: 'bounce' as never}}, 0, pose.position, forward)).toThrow(
      /unknown ease/,
    );
  });
});

test('named lenses are valid and give the field of view of their focal length', () => {
  for (const [name, lens] of Object.entries(LENSES)) {
    expect(checkLens(lens), name).toEqual([]);
    expect(lensFov(name as keyof typeof LENSES, 16 / 9)).toBe(fovFromFocalLength(lens.focalLengthMm, 16 / 9));
  }
  expect(lensFov({focalLengthMm: 35, fNumber: 2}, 9 / 16)).toBe(fovFromFocalLength(35, 9 / 16));
});
