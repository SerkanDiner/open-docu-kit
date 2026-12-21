// Puts a camera pose or move (camera.ts) on the scene's camera. Use it inside a ThreeCanvas, in place of setting the
// camera by hand. The pose comes from Remotion's frame only, so any frame can be drawn alone and in any order.
import {useThree} from '@react-three/fiber';
import {useLayoutEffect} from 'react';
import {useCurrentFrame} from 'remotion';
import type * as THREE from 'three';
import {type CameraMove, type CameraPose, checkMove, evaluateMove} from './camera.ts';

/** Sets a perspective camera to `pose` for a picture of width/height `aspect`. */
export function applyPose(camera: THREE.PerspectiveCamera, pose: CameraPose, aspect: number, near: number, far: number): void {
  camera.fov = pose.fovDegrees;
  camera.aspect = aspect;
  camera.near = near;
  camera.far = far;
  camera.up.set(...(pose.up ?? ([0, 1, 0] as const)));
  camera.position.set(...pose.position);
  camera.lookAt(...pose.target);
  if (pose.rollDegrees) camera.rotateZ((pose.rollDegrees * Math.PI) / 180);
  camera.updateProjectionMatrix();
}

/**
 * The camera of a shot, following `move` by the shot's own frame (inside a Sequence, frame 0 is the shot's start).
 * A move that cannot work (a tilt over the top, a dolly through its target, a bad number) stops the render with the
 * reason, rather than drawing a wrong picture.
 */
export function ShotCamera({move, near = 0.05, far = 1000}: {move: CameraMove; near?: number; far?: number}): null {
  const frame = useCurrentFrame();
  const {camera, size} = useThree();
  const problems = checkMove(move);
  const pose = problems.length === 0 ? evaluateMove(move, frame) : null;
  useLayoutEffect(() => {
    if (pose) applyPose(camera as THREE.PerspectiveCamera, pose, size.width / size.height, near, far);
  });
  if (problems.length > 0) throw new Error(`Camera move "${move.kind}": ${problems.join('; ')}`);
  return null;
}
