// Lens optics for the shared camera: how much a point at some distance is out of focus, the depth of field, where
// the focus is at a frame, and lenses named by use. Pure functions of their arguments, like camera.ts.
//
// The model is the thin lens. It gives the size of the blur disc for a point at distance d when the lens is focused
// at s: b = f² / (N (s − f)) · |d − s| / d, with f the focal length and N the f-number. It is the model depth-of-field
// tables use. It does not model a real lens's aberrations, bokeh shape, focus breathing or vignetting.
import {type CameraPose, cameraAxes, EASES, type EaseName, fovFromFocalLength, type Vec3} from './camera.ts';

/** A lens: focal length and aperture. The f-number only sets the depth of field here; exposure is not simulated. */
export type Lens = {focalLengthMm: number; fNumber: number};

/** The circle of confusion usually taken as acceptably sharp on a full-frame sensor (36 × 24 mm), in mm. */
export const FULL_FRAME_COC_MM = 0.03;

const finite = (n: number) => typeof n === 'number' && Number.isFinite(n);

/** Problems with a lens, empty when it is usable. */
export function checkLens(lens: Lens): string[] {
  const out: string[] = [];
  if (!finite(lens.focalLengthMm) || lens.focalLengthMm <= 0) out.push(`focal length must be a positive number of mm (got ${lens.focalLengthMm})`);
  if (!finite(lens.fNumber) || lens.fNumber < 0.7 || lens.fNumber > 128) out.push(`f-number must be from 0.7 to 128 (got ${lens.fNumber})`);
  return out;
}

function assertLens(lens: Lens) {
  const problems = checkLens(lens);
  if (problems.length > 0) throw new Error(problems.join('; '));
}

/**
 * The diameter of the blur disc on the sensor, in mm, for a point `distanceM` metres from the lens when it is
 * focused at `focusM` metres. 0 at the focus distance; it grows towards a limit for distant points and without limit
 * for points close to the lens.
 */
export function blurDiameterMm(lens: Lens, focusM: number, distanceM: number): number {
  assertLens(lens);
  const f = lens.focalLengthMm / 1000;
  if (!finite(focusM) || focusM <= f) throw new Error(`focus distance must be beyond the focal length (${f} m; got ${focusM} m)`);
  if (!finite(distanceM) || distanceM <= 0) throw new Error(`distance must be a positive number of metres (got ${distanceM})`);
  return ((f * f) / (lens.fNumber * (focusM - f))) * (Math.abs(distanceM - focusM) / distanceM) * 1000;
}

/**
 * The near and far limits of acceptable sharpness, in metres, and the hyperfocal distance: focused there, everything
 * from half of it to infinity is acceptably sharp. `far` is Infinity from the hyperfocal distance on.
 */
export function depthOfField(lens: Lens, focusM: number, cocMm = FULL_FRAME_COC_MM): {near: number; far: number; hyperfocal: number} {
  assertLens(lens);
  const f = lens.focalLengthMm / 1000;
  const c = cocMm / 1000;
  if (!finite(c) || c <= 0) throw new Error(`circle of confusion must be a positive number of mm (got ${cocMm})`);
  if (!finite(focusM) || focusM <= f) throw new Error(`focus distance must be beyond the focal length (${f} m; got ${focusM} m)`);
  const hyperfocal = (f * f) / (lens.fNumber * c) + f;
  const near = (focusM * (hyperfocal - f)) / (hyperfocal + focusM - 2 * f);
  const far = focusM >= hyperfocal ? Number.POSITIVE_INFINITY : (focusM * (hyperfocal - f)) / (hyperfocal - focusM);
  return {near, far, hyperfocal};
}

/**
 * The height of the frame on the sensor, in mm, for a lens of this focal length showing this vertical field of view:
 * the sensor area the picture uses. The blur is measured against it.
 */
export const frameHeightOnSensorMm = (focalLengthMm: number, fovDegrees: number) => 2 * focalLengthMm * Math.tan((fovDegrees * Math.PI) / 360);

// ——— Focus ———

/** What the lens is focused on: a distance in scene units, or a point of the scene. */
export type FocusTarget = {distance: number} | {point: Vec3};

/**
 * Focus for a shot: one target, or a pull from one target to another between two frames. Like camera moves, a pull
 * holds before `fromFrame` and after `toFrame`. For a subject that moves, pass its point at the current frame.
 */
export type FocusPlan = FocusTarget | {pull: {from: FocusTarget; to: FocusTarget; fromFrame?: number; toFrame: number; ease?: EaseName}};

/**
 * The distance from the camera to the plane of a point, in scene units: measured along the line of sight, as the
 * lens focuses (a flat plane of focus), not straight to the point.
 */
export function distanceAlongView(position: Vec3, forward: Vec3, point: Vec3): number {
  return (point[0] - position[0]) * forward[0] + (point[1] - position[1]) * forward[1] + (point[2] - position[2]) * forward[2];
}

function targetDistance(target: FocusTarget, position: Vec3, forward: Vec3): number {
  const d = 'distance' in target ? target.distance : distanceAlongView(position, forward, target.point);
  if (!finite(d) || d <= 0) {
    throw new Error(
      'point' in target
        ? `the focus point is not in front of the camera (${d.toFixed(3)} units along the view)`
        : `focus distance must be a positive number (got ${d})`,
    );
  }
  return d;
}

/**
 * The focus distance, in scene units, at a frame, for a camera at `position` looking along `forward` (a unit vector).
 * A pull is eased in dioptres (1 / distance), as a focus ring turns: the blur then changes evenly instead of jumping
 * at the near end.
 */
export function focusDistanceAt(plan: FocusPlan, frame: number, position: Vec3, forward: Vec3): number {
  if (!('pull' in plan)) return targetDistance(plan, position, forward);
  const {from, to, fromFrame = 0, toFrame, ease = 'sine-in-out'} = plan.pull;
  if (!finite(fromFrame) || !finite(toFrame) || toFrame <= fromFrame)
    throw new Error(`a focus pull needs toFrame after fromFrame (got ${fromFrame} to ${toFrame})`);
  if (!(ease in EASES)) throw new Error(`unknown ease "${ease}"; use one of ${Object.keys(EASES).join(', ')}`);
  const a = targetDistance(from, position, forward);
  const b = targetDistance(to, position, forward);
  const t = EASES[ease](Math.min(1, Math.max(0, (frame - fromFrame) / (toFrame - fromFrame))));
  return 1 / (1 / a + (1 / b - 1 / a) * t);
}

/** The same for a pose: its position and line of sight. */
export const focusDistanceForPose = (plan: FocusPlan, frame: number, pose: CameraPose) => focusDistanceAt(plan, frame, pose.position, cameraAxes(pose).forward);

// ——— Lenses named by use ———

/**
 * Starting points named by what the shot is for, on a full-frame sensor. Override any value (`{...LENSES.detail,
 * fNumber: 2.8}`). The apertures are chosen for clear evidence: labels and diagrams should be read in sharp focus,
 * so only `detail` separates its subject from the background.
 */
export const LENSES = {
  /** A place and its surroundings; deep focus. */
  'wide-context': {focalLengthMm: 24, fNumber: 8},
  /** The everyday documentary view, close to how a person sees a scene. */
  'documentary-normal': {focalLengthMm: 35, fNumber: 5.6},
  /** People and objects at a natural perspective; labels stay sharp across a table-sized subject. */
  standard: {focalLengthMm: 50, fNumber: 5.6},
  /** A detail, set apart from its background. */
  detail: {focalLengthMm: 85, fNumber: 4},
  /** Distant subjects, compressed depth: the rows of an arcade, a herd, a skyline. */
  telephoto: {focalLengthMm: 135, fNumber: 5.6},
} as const satisfies Record<string, Lens>;

export type LensName = keyof typeof LENSES;

/** The vertical field of view of a named or given lens for a frame of this aspect ratio, as camera.ts computes it. */
export const lensFov = (lens: LensName | Lens, aspect: number) => fovFromFocalLength((typeof lens === 'string' ? LENSES[lens] : lens).focalLengthMm, aspect);
