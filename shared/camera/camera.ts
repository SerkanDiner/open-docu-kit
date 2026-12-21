// Camera poses, moves and lens math for Three.js scenes, as pure functions of the frame number.
// No imports: Node tests this file directly, and films use it through Camera.tsx. The same move and frame always
// give the same pose, whatever frame was drawn before (no damping, no state, no clock).
//
// Conventions (the same as Three.js): right-handed, Y up by default, the camera looks from `position` at `target`.
// Angles in degrees. Field of view is vertical, as in THREE.PerspectiveCamera.fov. Lengths are scene units.

export type Vec3 = readonly [number, number, number];

export type CameraPose = {
  position: Vec3;
  target: Vec3;
  /** Which way is up for the camera. Default [0, 1, 0]. Must not point along the line of sight. */
  up?: Vec3;
  /** Vertical field of view in degrees, 1–170. See fovFromFocalLength for lenses in millimetres. */
  fovDegrees: number;
  /** Turns the camera around its line of sight, like THREE's camera.rotateZ: positive turns the camera anticlockwise
   *  as seen from behind it, so the picture appears turned clockwise. */
  rollDegrees?: number;
  /** Set for an orthographic view (diagrams, isometric dioramas, plans): the picture is this many scene units tall at
   *  any distance, and fovDegrees is not used. Draw it in a canvas with `orthographic` (ShotCamera checks). */
  viewHeight?: number;
};

// ---------------------------------------------------------------------------------------------------- vectors

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec3): Vec3 => scale(a, 1 / length(a));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const radians = (degrees: number): number => (degrees * Math.PI) / 180;
const degrees = (rad: number): number => (rad * 180) / Math.PI;

/** Rotates v around the unit axis by `angle` radians, anticlockwise when the axis points at the viewer (Rodrigues). */
function rotate(v: Vec3, axis: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)));
}

const UP: Vec3 = [0, 1, 0];
const upOf = (pose: CameraPose): Vec3 => pose.up ?? UP;

/** The camera's unit axes: forward (towards the target), right and up (before roll). */
export function cameraAxes(pose: CameraPose): {forward: Vec3; right: Vec3; up: Vec3} {
  const forward = normalize(sub(pose.target, pose.position));
  const right = normalize(cross(forward, upOf(pose)));
  return {forward, right, up: cross(right, forward)};
}

// ---------------------------------------------------------------------------------------------------- easing

/** Easing curves by name: progress 0–1 in, eased progress 0–1 out. Choose by cause; "linear" for constant speed. */
export const EASES = {
  linear: (t: number) => t,
  'sine-in-out': (t: number) => (1 - Math.cos(Math.PI * t)) / 2,
  'cubic-in': (t: number) => t ** 3,
  'cubic-out': (t: number) => 1 - (1 - t) ** 3,
  'cubic-in-out': (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
} as const;
export type EaseName = keyof typeof EASES;

// ---------------------------------------------------------------------------------------------------- moves

/** When a move runs, in the shot's own frames: it starts at fromFrame (default 0) and arrives at toFrame, holding before and after. */
type Timing = {fromFrame?: number; toFrame: number; ease?: EaseName};

/**
 * A camera move. Every move starts from a pose and changes one thing, so its meaning is plain:
 * - static: does not move.
 * - pan / tilt: the camera stays where it is and turns (left and up are positive).
 * - dolly: the camera moves towards the target (positive) or away; the target stays.
 * - truck: camera and target move sideways together (right is positive).
 * - pedestal: camera and target move up together (up is positive).
 * - crane: the camera rises (positive) or sinks while still looking at the target.
 * - arc: the camera circles the target around the up axis (anticlockwise seen from above is positive).
 * - zoom: only the field of view changes; the camera does not move (unlike a dolly, perspective stays the same).
 *   Not for an orthographic pose: key a path with another viewHeight instead.
 * - path: the camera passes through key poses at given frames, eased between each pair.
 */
export type CameraMove =
  | {kind: 'static'; pose: CameraPose}
  | ({kind: 'pan' | 'tilt' | 'arc'; from: CameraPose; degrees: number} & Timing)
  | ({kind: 'dolly' | 'truck' | 'pedestal'; from: CameraPose; distance: number} & Timing)
  | ({kind: 'crane'; from: CameraPose; height: number} & Timing)
  | ({kind: 'zoom'; from: CameraPose; toFovDegrees: number} & Timing)
  | {kind: 'path'; keys: readonly {frame: number; pose: CameraPose}[]; ease?: EaseName};

/** 0 before fromFrame, 1 from toFrame on, eased in between. */
function progressOf(m: Timing, frame: number): number {
  const from = m.fromFrame ?? 0;
  const t = Math.min(1, Math.max(0, (frame - from) / (m.toFrame - from)));
  return EASES[m.ease ?? 'sine-in-out'](t);
}

/** The pose of `move` at `frame` (the shot's own frame, as useCurrentFrame() gives it inside a Sequence). */
export function evaluateMove(move: CameraMove, frame: number): CameraPose {
  if (move.kind === 'static') return move.pose;
  if (move.kind === 'path') return evaluatePath(move.keys, move.ease ?? 'sine-in-out', frame);
  const p = progressOf(move, frame);
  const pose = move.from;
  const {forward, right, up} = cameraAxes(pose);
  switch (move.kind) {
    case 'pan': {
      const look = sub(pose.target, pose.position);
      return {...pose, target: add(pose.position, rotate(look, normalize(upOf(pose)), radians(move.degrees * p)))};
    }
    case 'tilt': {
      const look = sub(pose.target, pose.position);
      return {...pose, target: add(pose.position, rotate(look, right, radians(move.degrees * p)))};
    }
    case 'arc': {
      const offset = sub(pose.position, pose.target);
      return {...pose, position: add(pose.target, rotate(offset, normalize(upOf(pose)), radians(move.degrees * p)))};
    }
    case 'dolly':
      return {...pose, position: add(pose.position, scale(forward, move.distance * p))};
    case 'truck': {
      const d = scale(right, move.distance * p);
      return {...pose, position: add(pose.position, d), target: add(pose.target, d)};
    }
    case 'pedestal': {
      const d = scale(up, move.distance * p);
      return {...pose, position: add(pose.position, d), target: add(pose.target, d)};
    }
    case 'crane':
      return {...pose, position: add(pose.position, scale(normalize(upOf(pose)), move.height * p))};
    case 'zoom':
      return {...pose, fovDegrees: lerp(pose.fovDegrees, move.toFovDegrees, p)};
  }
}

function evaluatePath(keys: readonly {frame: number; pose: CameraPose}[], ease: EaseName, frame: number): CameraPose {
  const first = keys[0];
  const last = keys[keys.length - 1];
  if (!first || !last) throw new Error('A camera path needs at least two keys.');
  if (frame <= first.frame) return first.pose;
  if (frame >= last.frame) return last.pose;
  let i = 0;
  while (keys[i + 1] && (keys[i + 1] as {frame: number}).frame <= frame) i++;
  const a = keys[i] as {frame: number; pose: CameraPose};
  const b = keys[i + 1] as {frame: number; pose: CameraPose};
  const t = EASES[ease]((frame - a.frame) / (b.frame - a.frame));
  return {
    position: lerp3(a.pose.position, b.pose.position, t),
    target: lerp3(a.pose.target, b.pose.target, t),
    up: a.pose.up,
    fovDegrees: lerp(a.pose.fovDegrees, b.pose.fovDegrees, t),
    rollDegrees: lerp(a.pose.rollDegrees ?? 0, b.pose.rollDegrees ?? 0, t),
    ...(a.pose.viewHeight !== undefined && b.pose.viewHeight !== undefined ? {viewHeight: lerp(a.pose.viewHeight, b.pose.viewHeight, t)} : {}),
  };
}

// ---------------------------------------------------------------------------------------------------- checks

const finite3 = (v: Vec3): boolean => v.length === 3 && v.every(Number.isFinite);

/** Problems with a pose, in words; empty when it can be used. */
export function checkPose(pose: CameraPose, where = 'pose'): string[] {
  const problems: string[] = [];
  if (!finite3(pose.position)) problems.push(`${where}.position: must be three finite numbers`);
  if (!finite3(pose.target)) problems.push(`${where}.target: must be three finite numbers`);
  if (pose.up !== undefined && (!finite3(pose.up) || length(pose.up) < 1e-9)) problems.push(`${where}.up: must be three finite numbers, not all 0`);
  if (!Number.isFinite(pose.fovDegrees) || pose.fovDegrees < 1 || pose.fovDegrees > 170) problems.push(`${where}.fovDegrees: must be 1–170`);
  if (pose.rollDegrees !== undefined && !Number.isFinite(pose.rollDegrees)) problems.push(`${where}.rollDegrees: must be a finite number`);
  if (pose.viewHeight !== undefined && !(Number.isFinite(pose.viewHeight) && pose.viewHeight > 0))
    problems.push(`${where}.viewHeight: must be a number above 0 (scene units)`);
  if (problems.length > 0) return problems;
  const look = sub(pose.target, pose.position);
  if (length(look) < 1e-6) return [`${where}: position and target are the same point`];
  if (Math.abs(dot(normalize(look), normalize(upOf(pose)))) > 0.9999)
    problems.push(`${where}: the camera looks straight along its up direction; give another "up" (for a view from above, [0, 0, -1])`);
  return problems;
}

const isFrame = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0;

/**
 * Problems with a move, in words; empty when it can be used. Besides the numbers, it checks the poses the move passes
 * through (at its start, its end and 16 frames between), so a tilt over the top or a dolly through the target is caught.
 */
export function checkMove(move: CameraMove): string[] {
  const problems: string[] = [];
  const kinds = ['static', 'pan', 'tilt', 'arc', 'dolly', 'truck', 'pedestal', 'crane', 'zoom', 'path'];
  if (!kinds.includes(move.kind)) return [`kind: must be one of ${kinds.join(', ')}`];
  if (move.kind === 'static') return checkPose(move.pose);
  let from: number;
  let to: number;
  if (move.kind === 'path') {
    if (move.ease !== undefined && !(move.ease in EASES)) problems.push(`ease: must be one of ${Object.keys(EASES).join(', ')}`);
    if (move.keys.length < 2) return [...problems, 'keys: a path needs at least two keys'];
    move.keys.forEach((k, i) => {
      if (!isFrame(k.frame)) problems.push(`keys[${i}].frame: must be a whole number, 0 or more`);
      else if (i > 0 && k.frame <= (move.keys[i - 1] as {frame: number}).frame) problems.push(`keys[${i}].frame: must come after the key before it`);
      problems.push(...checkPose(k.pose, `keys[${i}].pose`));
      if (i > 0 && JSON.stringify(k.pose.up ?? UP) !== JSON.stringify(move.keys[0]?.pose.up ?? UP))
        problems.push(`keys[${i}].pose.up: all keys of a path must have the same up`);
      if (i > 0 && (k.pose.viewHeight === undefined) !== (move.keys[0]?.pose.viewHeight === undefined))
        problems.push(`keys[${i}].pose.viewHeight: a path cannot change between orthographic and perspective`);
    });
    from = (move.keys[0] as {frame: number}).frame;
    to = (move.keys[move.keys.length - 1] as {frame: number}).frame;
  } else {
    from = move.fromFrame ?? 0;
    to = move.toFrame;
    if (!isFrame(from)) problems.push('fromFrame: must be a whole number, 0 or more');
    if (!isFrame(to) || to <= from) problems.push('toFrame: must be a whole number after fromFrame');
    if (move.ease !== undefined && !(move.ease in EASES)) problems.push(`ease: must be one of ${Object.keys(EASES).join(', ')}`);
    problems.push(...checkPose(move.from, 'from'));
    const amount = 'degrees' in move ? move.degrees : 'distance' in move ? move.distance : 'height' in move ? move.height : move.toFovDegrees;
    if (!Number.isFinite(amount)) problems.push(`${move.kind}: its amount must be a finite number`);
    if (move.kind === 'zoom' && (move.toFovDegrees < 1 || move.toFovDegrees > 170)) problems.push('toFovDegrees: must be 1–170');
    if (move.kind === 'zoom' && move.from.viewHeight !== undefined)
      problems.push('zoom: an orthographic pose has no field of view to zoom; use a path with another viewHeight');
    if (move.kind === 'dolly' && problems.length === 0 && move.distance >= length(sub(move.from.target, move.from.position)))
      problems.push('dolly: the camera would reach or pass its target; dolly less or move the target');
  }
  if (problems.length > 0) return problems;
  if (move.kind === 'tilt') {
    // A tilt turns the line of sight in one plane, so the angles it passes through are known exactly; frames alone
    // could step over the moment it points straight up or down.
    const fromUp = degrees(Math.acos(Math.min(1, Math.max(-1, dot(cameraAxes(move.from).forward, normalize(upOf(move.from)))))));
    const limit = degrees(Math.acos(0.9999));
    const reached = [fromUp, fromUp - move.degrees];
    if (Math.min(...reached) < limit || Math.max(...reached) > 180 - limit)
      return ['tilt: the camera would turn to look straight along its up direction (over the top); tilt less, or use a path with another "up"'];
  }
  for (let i = 0; i <= 17; i++) {
    const f = Math.round(from + ((to - from) * i) / 17);
    const found = checkPose(evaluateMove(move, f), `frame ${f}`);
    if (found.length > 0) return found;
  }
  return [];
}

// ---------------------------------------------------------------------------------------------------- lenses

/** A camera sensor in millimetres, landscape (width ≥ height). */
export type Sensor = {width: number; height: number};
/** The 36 × 24 mm "full frame" sensor most focal lengths are quoted for. */
export const FULL_FRAME: Sensor = {width: 36, height: 24};

/**
 * How the frame is cut from the sensor:
 * - "auto" (default): the sensor's long side spans the frame's long side. A 16:9 frame is the full sensor width with
 *   top and bottom cropped; a 9:16 frame is the camera turned on its side.
 * - "width": the sensor width spans the frame width.
 * - "height": the sensor height spans the frame height.
 */
export type SensorFit = 'auto' | 'width' | 'height';

/** The height of the frame on the sensor, in mm. */
function frameHeightMm(aspect: number, sensor: Sensor, fit: SensorFit): number {
  if (fit === 'height') return sensor.height;
  if (fit === 'width') return sensor.width / aspect;
  return aspect >= 1 ? sensor.width / aspect : sensor.width;
}

function checkLens(aspect: number, sensor: Sensor): void {
  if (!(Number.isFinite(aspect) && aspect > 0)) throw new Error(`The aspect ratio must be a positive number, not ${aspect}.`);
  if (!(sensor.width > 0 && sensor.height > 0 && sensor.width >= sensor.height)) throw new Error('A sensor is given in landscape, in mm: width ≥ height > 0.');
}

/**
 * The vertical field of view, in degrees, of a lens of `focalLengthMm` for a frame of width/height `aspect`.
 * Only framing: a focal length does not by itself blur, distort or change perspective (moving the camera does).
 * Example: 50 mm on full frame is about 22.9° for 16:9 and 39.6° for 9:16 (fit "auto").
 */
export function fovFromFocalLength(focalLengthMm: number, aspect: number, opts: {sensor?: Sensor; fit?: SensorFit} = {}): number {
  const sensor = opts.sensor ?? FULL_FRAME;
  checkLens(aspect, sensor);
  if (!(Number.isFinite(focalLengthMm) && focalLengthMm > 0)) throw new Error(`A focal length must be a positive number of mm, not ${focalLengthMm}.`);
  return degrees(2 * Math.atan(frameHeightMm(aspect, sensor, opts.fit ?? 'auto') / (2 * focalLengthMm)));
}

/** The focal length, in mm, that gives a vertical field of view of `fovDegrees`: the inverse of fovFromFocalLength. */
export function focalLengthFromFov(fovDegrees: number, aspect: number, opts: {sensor?: Sensor; fit?: SensorFit} = {}): number {
  const sensor = opts.sensor ?? FULL_FRAME;
  checkLens(aspect, sensor);
  if (!(Number.isFinite(fovDegrees) && fovDegrees > 0 && fovDegrees < 180))
    throw new Error(`A field of view must be between 0 and 180 degrees, not ${fovDegrees}.`);
  return frameHeightMm(aspect, sensor, opts.fit ?? 'auto') / (2 * Math.tan(radians(fovDegrees) / 2));
}

// ---------------------------------------------------------------------------------------------------- projection

/**
 * Where a point of the scene appears in the picture, for labels that follow an object: x and y from 0 to 1 (left to
 * right, top to bottom). `visible` is false when the point is behind the camera or outside the picture.
 */
export function projectToScreen(pose: CameraPose, point: Vec3, aspect: number): {x: number; y: number; visible: boolean} {
  const {forward, right, up} = cameraAxes(pose);
  const roll = radians(pose.rollDegrees ?? 0);
  const r = add(scale(right, Math.cos(roll)), scale(up, Math.sin(roll)));
  const u = sub(scale(up, Math.cos(roll)), scale(right, Math.sin(roll)));
  const d = sub(point, pose.position);
  const depth = dot(d, forward);
  // Half the picture's height at this point's depth: fixed for an orthographic view, growing with depth otherwise.
  const half = pose.viewHeight !== undefined ? pose.viewHeight / 2 : depth * Math.tan(radians(pose.fovDegrees) / 2);
  const nx = dot(d, r) / (half * aspect);
  const ny = dot(d, u) / half;
  const x = (nx + 1) / 2;
  const y = (1 - ny) / 2;
  return {x, y, visible: depth > 0 && x >= 0 && x <= 1 && y >= 0 && y <= 1};
}
