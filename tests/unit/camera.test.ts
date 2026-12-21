// The shared camera (shared/camera/camera.ts): lens math, moves, their checks, and the projection used for labels.
// Three.js itself is the reference for the conventions: the same pose must give the same picture.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {test} from 'vitest';
import {
  type CameraMove,
  type CameraPose,
  cameraAxes,
  checkMove,
  checkPose,
  evaluateMove,
  focalLengthFromFov,
  fovFromFocalLength,
  projectToScreen,
  type Vec3,
} from '../../shared/camera/camera.ts';

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b} (±${eps})`);
const near3 = (a: Vec3, b: Vec3, eps = 1e-9) => {
  for (const [i, v] of a.entries()) near(v, b[i] as number, eps);
};
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Looking down -z from 10 units away, as a default Three.js camera does. */
const FRONT: CameraPose = {position: [0, 0, 10], target: [0, 0, 0], fovDegrees: 40};

test('lens: focal length to field of view, both fits, both orientations, and back', () => {
  // Published angles of view of a 50 mm lens on full frame: 39.6° across the 36 mm side, 27.0° across the 24 mm side.
  const across36 = 39.5978;
  const across24 = 26.9915;
  // 16:9 uses the full 36 mm width, so its height sees the horizontal angle narrowed by the aspect ratio.
  const tall16x9 = (2 * Math.atan(Math.tan((across36 * Math.PI) / 360) * (9 / 16)) * 180) / Math.PI;
  near(fovFromFocalLength(50, 16 / 9), tall16x9, 1e-4); // 36 mm wide, 20.25 mm high
  near(fovFromFocalLength(50, 9 / 16), across36, 1e-4); // camera on its side: 36 mm high
  near(fovFromFocalLength(50, 16 / 9, {fit: 'height'}), across24, 1e-4); // 24 mm high
  near(fovFromFocalLength(50, 16 / 9, {fit: 'width'}), fovFromFocalLength(50, 16 / 9), 1e-12); // auto = width for landscape
  near(fovFromFocalLength(50, 1, {sensor: {width: 24, height: 24}}), across24, 1e-4);
  assert.ok(fovFromFocalLength(24, 16 / 9) > fovFromFocalLength(85, 16 / 9), 'a shorter lens sees more');
  for (const aspect of [16 / 9, 9 / 16, 1, 2.39])
    for (const fit of ['auto', 'width', 'height'] as const)
      for (const mm of [14, 24, 35, 50, 85, 200]) near(focalLengthFromFov(fovFromFocalLength(mm, aspect, {fit}), aspect, {fit}), mm, 1e-9);
  assert.throws(() => fovFromFocalLength(0, 16 / 9), /focal length/);
  assert.throws(() => fovFromFocalLength(Number.NaN, 16 / 9), /focal length/);
  assert.throws(() => fovFromFocalLength(50, 0), /aspect/);
  assert.throws(() => fovFromFocalLength(50, 16 / 9, {sensor: {width: 24, height: 36}}), /landscape/);
  assert.throws(() => focalLengthFromFov(180, 16 / 9), /field of view/);
});

test('every move starts at its pose, holds before and after, and arrives where its name says', () => {
  const t = {fromFrame: 10, toFrame: 40, ease: 'linear'} as const;
  const cases: [CameraMove, (end: CameraPose) => void][] = [
    [{kind: 'pan', from: FRONT, degrees: 90, ...t}, (e) => near3(e.target, [-10, 0, 10])], // turns left
    [{kind: 'tilt', from: FRONT, degrees: 30, ...t}, (e) => near(cameraAxes(e).forward[1], 0.5)], // looks up
    [{kind: 'arc', from: FRONT, degrees: 90, ...t}, (e) => near3(e.position, [10, 0, 0])], // anticlockwise from above
    [{kind: 'dolly', from: FRONT, distance: 4, ...t}, (e) => near3(e.position, [0, 0, 6])],
    [{kind: 'dolly', from: FRONT, distance: -5, ...t}, (e) => near3(e.position, [0, 0, 15])],
    [
      {kind: 'truck', from: FRONT, distance: 3, ...t},
      (e) => {
        near3(e.position, [3, 0, 10]);
        near3(e.target, [3, 0, 0]);
      },
    ],
    [
      {kind: 'pedestal', from: FRONT, distance: 2, ...t},
      (e) => {
        near3(e.position, [0, 2, 10]);
        near3(e.target, [0, 2, 0]);
      },
    ],
    [
      {kind: 'crane', from: FRONT, height: 6, ...t},
      (e) => {
        near3(e.position, [0, 6, 10]);
        near3(e.target, [0, 0, 0]);
      },
    ],
    [{kind: 'zoom', from: FRONT, toFovDegrees: 20, ...t}, (e) => near(e.fovDegrees, 20)],
  ];
  for (const [move, arrives] of cases) {
    assert.deepEqual(checkMove(move), [], move.kind);
    assert.deepEqual(evaluateMove(move, 0), FRONT, `${move.kind} holds before it starts`);
    assert.deepEqual(evaluateMove(move, 10), FRONT, `${move.kind} starts at its pose`);
    arrives(evaluateMove(move, 40));
    assert.deepEqual(evaluateMove(move, 99), evaluateMove(move, 40), `${move.kind} holds after it arrives`);
  }
  // A pan and an arc keep their distances: the camera turns or circles, it does not drift.
  near(dist(evaluateMove(cases[0]?.[0] as CameraMove, 25).target, FRONT.position), 10);
  near(dist(evaluateMove(cases[2]?.[0] as CameraMove, 25).position, FRONT.target), 10);
  // A dolly moves the camera and keeps the lens; a zoom keeps the camera and changes the lens.
  assert.equal(evaluateMove(cases[3]?.[0] as CameraMove, 25).fovDegrees, 40);
  assert.deepEqual(evaluateMove(cases[8]?.[0] as CameraMove, 25).position, FRONT.position);
});

test('easing changes the speed, never the start or the end', () => {
  const linear = {kind: 'truck', from: FRONT, distance: 10, toFrame: 100, ease: 'linear'} as const;
  near(evaluateMove(linear, 50).position[0], 5);
  near(evaluateMove({...linear, ease: 'sine-in-out'}, 50).position[0], 5);
  assert.ok(evaluateMove({...linear, ease: 'cubic-out'}, 25).position[0] > 2.5, 'cubic-out starts fast');
  assert.ok(evaluateMove({...linear, ease: 'cubic-in'}, 25).position[0] < 2.5, 'cubic-in starts slow');
  for (const ease of ['linear', 'sine-in-out', 'cubic-in', 'cubic-out', 'cubic-in-out'] as const) {
    near(evaluateMove({...linear, ease}, 0).position[0], 0);
    near(evaluateMove({...linear, ease}, 100).position[0], 10);
  }
  // The default ease is sine-in-out: a move from rest to rest.
  near(evaluateMove({kind: 'truck', from: FRONT, distance: 10, toFrame: 100}, 25).position[0], 10 * (1 - Math.cos(Math.PI / 4)) * 0.5);
});

test('a path passes through its keys and holds at both ends', () => {
  const a: CameraPose = {position: [0, 2, 10], target: [0, 0, 0], fovDegrees: 30};
  const b: CameraPose = {position: [10, 2, 0], target: [1, 0, 0], fovDegrees: 50, rollDegrees: 10};
  const c: CameraPose = {position: [10, 8, -10], target: [1, 1, 0], fovDegrees: 50};
  const path: CameraMove = {
    kind: 'path',
    ease: 'linear',
    keys: [
      {frame: 20, pose: a},
      {frame: 60, pose: b},
      {frame: 100, pose: c},
    ],
  };
  assert.deepEqual(checkMove(path), []);
  assert.deepEqual(evaluateMove(path, 0), a);
  near3(evaluateMove(path, 60).position, b.position);
  near(evaluateMove(path, 60).rollDegrees ?? 0, 10);
  near3(evaluateMove(path, 40).position, [5, 2, 5]);
  near(evaluateMove(path, 40).fovDegrees, 40);
  near3(evaluateMove(path, 80).position, [10, 5, -5]);
  assert.deepEqual(evaluateMove(path, 130), c);
});

test('the same frame gives the same pose, in any order (deterministic seeking)', () => {
  const moves: CameraMove[] = [
    {kind: 'arc', from: FRONT, degrees: 120, fromFrame: 5, toFrame: 95},
    {kind: 'crane', from: {...FRONT, target: [0, 1, 0]}, height: 9, toFrame: 80, ease: 'cubic-in-out'},
    {
      kind: 'path',
      keys: [
        {frame: 0, pose: FRONT},
        {frame: 50, pose: {position: [4, 3, 4], target: [0, 1, 0], fovDegrees: 25}},
        {frame: 100, pose: {position: [-6, 1, 2], target: [0, 0, 0], fovDegrees: 35}},
      ],
    },
  ];
  for (const move of moves) {
    const frames = Array.from({length: 120}, (_, f) => f);
    const inOrder = frames.map((f) => evaluateMove(move, f));
    const shuffled = [...frames].sort((x, y) => ((x * 7919) % 120) - ((y * 7919) % 120));
    for (const f of shuffled) assert.deepEqual(evaluateMove(move, f), inOrder[f], `${move.kind} frame ${f}`);
    for (const f of [...frames].reverse()) assert.deepEqual(evaluateMove(move, f), inOrder[f]);
  }
});

test('moves that cannot work are refused, with the reason', () => {
  const t = {toFrame: 30};
  const has = (move: CameraMove, text: RegExp) =>
    assert.ok(
      checkMove(move).some((p) => text.test(p)),
      `${JSON.stringify(checkMove(move))} lacks ${text}`,
    );
  has({kind: 'tilt', from: FRONT, degrees: 95, ...t}, /straight along its up/); // over the top, caught on the way
  has({kind: 'tilt', from: FRONT, degrees: 90, ...t}, /straight along its up/);
  has({kind: 'dolly', from: FRONT, distance: 10, ...t}, /reach or pass its target/);
  has({kind: 'crane', from: {...FRONT, position: [0, 0, 1e-9]}, height: 1, ...t}, /same point/);
  has({kind: 'zoom', from: FRONT, toFovDegrees: 179, ...t}, /toFovDegrees/);
  has({kind: 'pan', from: {...FRONT, fovDegrees: 0}, degrees: 10, ...t}, /fovDegrees/);
  has({kind: 'pan', from: {...FRONT, position: [0, Number.NaN, 10]}, degrees: 10, ...t}, /position/);
  has({kind: 'pan', from: FRONT, degrees: Number.POSITIVE_INFINITY, ...t}, /finite/);
  has({kind: 'pan', from: FRONT, degrees: 10, fromFrame: 30, toFrame: 30}, /toFrame/);
  has({kind: 'pan', from: FRONT, degrees: 10, toFrame: 2.5}, /toFrame/);
  has({kind: 'pan', from: FRONT, degrees: 10, toFrame: 30, ease: 'bounce' as never}, /ease/);
  has({kind: 'pan', from: {...FRONT, up: [0, 0, 0]}, degrees: 10, ...t}, /up/);
  has({kind: 'nope'} as never, /kind/);
  has({kind: 'path', keys: [{frame: 0, pose: FRONT}]}, /at least two/);
  has(
    {
      kind: 'path',
      keys: [
        {frame: 10, pose: FRONT},
        {frame: 10, pose: FRONT},
      ],
    },
    /after the key before/,
  );
  has(
    {
      kind: 'path',
      keys: [
        {frame: 0, pose: FRONT},
        {frame: 9, pose: {...FRONT, up: [1, 0, 0]}},
      ],
    },
    /same up/,
  );
  // A view straight down works with another up, as the message says.
  const topDown: CameraPose = {position: [0, 20, 0], target: [0, 0, 0], fovDegrees: 40};
  assert.match(checkPose(topDown).join(), /\[0, 0, -1\]/);
  assert.deepEqual(checkPose({...topDown, up: [0, 0, -1]}), []);
});

/** The same pose on a real Three.js camera, as Camera.tsx's applyPose sets it. */
function threeCamera(pose: CameraPose, aspect: number): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(pose.fovDegrees, aspect, 0.05, 1000);
  c.up.set(...(pose.up ?? ([0, 1, 0] as const)));
  c.position.set(...pose.position);
  c.lookAt(...pose.target);
  if (pose.rollDegrees) c.rotateZ((pose.rollDegrees * Math.PI) / 180);
  c.updateProjectionMatrix();
  c.updateMatrixWorld(true);
  return c;
}

test('projection for labels matches Three.js, with roll, in 16:9 and 9:16', () => {
  const poses: CameraPose[] = [
    FRONT,
    {position: [3, 2.5, 11], target: [0, 0, 0], fovDegrees: 22.9},
    {position: [6, 3.5, 16], target: [0, 12, 0], fovDegrees: 60, rollDegrees: 20},
    {position: [0, 20, 0], target: [0, 0, 0], up: [0, 0, -1], fovDegrees: 35, rollDegrees: -35},
  ];
  const points: Vec3[] = [
    [0, 0, 0],
    [1, 1, 1],
    [-2, 0.5, 3],
    [0.3, -1.2, -0.8],
  ];
  for (const aspect of [16 / 9, 9 / 16])
    for (const pose of poses) {
      const cam = threeCamera(pose, aspect);
      for (const p of points) {
        const v = new THREE.Vector3(...p).project(cam);
        const s = projectToScreen(pose, p, aspect);
        near(s.x, (v.x + 1) / 2, 1e-9);
        near(s.y, (1 - v.y) / 2, 1e-9);
      }
    }
  // The target is in the middle; a point behind the camera is not visible.
  const mid = projectToScreen(FRONT, [0, 0, 0], 16 / 9);
  near(mid.x, 0.5);
  near(mid.y, 0.5);
  assert.equal(projectToScreen(FRONT, [0, 0, 20], 16 / 9).visible, false);
  assert.equal(projectToScreen(FRONT, [50, 0, 0], 16 / 9).visible, false);
});

test('orthographic poses: projection matches Three.js, size does not shrink with distance, moves and checks', () => {
  // An isometric view (35.26° down, 45° round) and a roll, as Three.js's OrthographicCamera draws them.
  const iso: CameraPose = {position: [10, 8.165, 10], target: [0, 0, 0], fovDegrees: 30, viewHeight: 6};
  const rolled: CameraPose = {position: [0, 20, 0.001], target: [0, 0, 0], fovDegrees: 30, viewHeight: 4, rollDegrees: 25};
  for (const aspect of [16 / 9, 9 / 16])
    for (const pose of [iso, rolled]) {
      const half = (pose.viewHeight as number) / 2;
      const cam = new THREE.OrthographicCamera(-half * aspect, half * aspect, half, -half, 0.05, 1000);
      cam.position.set(...pose.position);
      cam.lookAt(...pose.target);
      if (pose.rollDegrees) cam.rotateZ((pose.rollDegrees * Math.PI) / 180);
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld(true);
      for (const p of [
        [0, 0, 0],
        [1, 1, 1],
        [-2, 0.5, 1.5],
        [0.3, -1.2, -0.8],
      ] as Vec3[]) {
        const v = new THREE.Vector3(...p).project(cam);
        const s = projectToScreen(pose, p, aspect);
        near(s.x, (v.x + 1) / 2, 1e-9);
        near(s.y, (1 - v.y) / 2, 1e-9);
      }
    }
  // Unlike a perspective view, a point further along the line of sight stays where it was in the picture.
  const flat: CameraPose = {...FRONT, viewHeight: 10};
  near(projectToScreen(flat, [2, 1, 0], 1).x, projectToScreen(flat, [2, 1, -30], 1).x);
  near(projectToScreen(flat, [0, 5, 0], 1).y, 0); // half the view height up is the top edge
  assert.notEqual(projectToScreen(FRONT, [2, 1, 0], 1).x, projectToScreen(FRONT, [2, 1, -30], 1).x);

  // Moves keep the view height; a path eases it between keys and refuses to mix the two kinds of view.
  near(evaluateMove({kind: 'arc', from: iso, degrees: 30, toFrame: 30}, 30).viewHeight as number, 6);
  const keys = [
    {frame: 0, pose: iso},
    {frame: 10, pose: {...iso, viewHeight: 3}},
  ];
  near(evaluateMove({kind: 'path', keys, ease: 'linear'}, 5).viewHeight as number, 4.5);
  assert.equal(
    evaluateMove(
      {
        kind: 'path',
        keys: [
          {frame: 0, pose: FRONT},
          {frame: 9, pose: FRONT},
        ],
      },
      4,
    ).viewHeight,
    undefined,
  );
  assert.match(
    checkMove({kind: 'path', keys: [keys[0] as {frame: number; pose: CameraPose}, {frame: 10, pose: FRONT}]}).join(),
    /orthographic and perspective/,
  );
  assert.match(checkMove({kind: 'zoom', from: iso, toFovDegrees: 20, toFrame: 10}).join(), /no field of view/);
  for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) assert.match(checkPose({...iso, viewHeight: bad}).join(), /viewHeight/);
  assert.deepEqual(checkPose(iso), []);
});
