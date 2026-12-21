// Technology beat: a 12-tooth gear drives a 24-tooth gear. The camera is locked so the labels can be read.
// The teeth are a simplified straight-sided profile, not involute: the shot explains the ratio, not tooth design.
import type React from 'react';
import {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import type {CameraMove} from '../../../shared/camera/camera.ts';
import {fovFromFocalLength} from '../../../shared/camera/camera.ts';
import {ShotCamera} from '../../../shared/camera/Camera.tsx';
import {Caption, Fade, Label, Stage, Tag} from './lib.tsx';

const MODULE = 0.25; // tooth size: pitch radius = module × teeth / 2
const DRIVER = {teeth: 12, x: -2.25};
const DRIVEN = {teeth: 24, x: 2.25}; // centre distance 4.5 = (12 + 24) × 0.25 / 2

/** A spur gear outline with `teeth` teeth, a tooth centred on angle 0, and a bore. */
function gearGeometry(teeth: number): THREE.ExtrudeGeometry {
  const pitch = (MODULE * teeth) / 2;
  const tip = pitch + MODULE;
  const root = pitch - 1.25 * MODULE;
  const step = (Math.PI * 2) / teeth;
  const shape = new THREE.Shape();
  const at = (r: number, a: number) => [Math.cos(a) * r, Math.sin(a) * r] as const;
  for (let i = 0; i < teeth; i++) {
    const c = i * step;
    const points = [at(root, c - 0.5 * step), at(root, c - 0.27 * step), at(tip, c - 0.13 * step), at(tip, c + 0.13 * step), at(root, c + 0.27 * step)];
    for (const [k, [x, y]] of points.entries()) {
      if (i === 0 && k === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
  }
  shape.closePath();
  const bore = new THREE.Path();
  bore.absarc(0, 0, 0.32, 0, Math.PI * 2, true);
  shape.holes.push(bore);
  // Lightening holes in the big gear: real gears of this size have them, and they make the turning visible.
  if (teeth >= 24)
    for (let i = 0; i < 4; i++) {
      const h = new THREE.Path();
      const [x, y] = at(root * 0.55, (i * Math.PI) / 2 + Math.PI / 4);
      h.absarc(x, y, root * 0.2, 0, Math.PI * 2, true);
      shape.holes.push(h);
    }
  const g = new THREE.ExtrudeGeometry(shape, {depth: 0.5, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2, curveSegments: 24});
  g.translate(0, 0, -0.25);
  return g;
}

const Gear: React.FC<{teeth: number; x: number; angle: number; color: string}> = ({teeth, x, angle, color}) => {
  const g = useMemo(() => gearGeometry(teeth), [teeth]);
  return (
    <group position={[x, 0, 0]}>
      <mesh geometry={g} rotation={[0, 0, angle]} castShadow receiveShadow>
        <meshStandardMaterial color={color} metalness={0.35} roughness={0.42} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.35]} castShadow>
        <cylinderGeometry args={[0.3, 0.3, 1.6, 32]} />
        <meshStandardMaterial color="#5d636b" metalness={0.4} roughness={0.35} />
      </mesh>
    </group>
  );
};

export const GearsShot: React.FC<{durationFrames: number}> = ({durationFrames}) => {
  const f = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  // One turn of the driver every 4 s; the driven gear turns the other way at half the speed. Its half-tooth offset
  // puts a gap, not a tooth, where the driver's tooth enters.
  const a = ((f / fps) * Math.PI * 2) / 4;
  // Far enough back for both gears, their labels above and the caption below; the target sits low so the gears
  // stand in the upper part of the frame.
  const move: CameraMove = {kind: 'static', pose: {position: [3.8, 4.2, 26.5], target: [0.6, -1.0, 0], fovDegrees: fovFromFocalLength(50, width / height)}};
  return (
    <AbsoluteFill>
      <Stage background="#15181c" shadows>
        <ShotCamera move={move} />
        <hemisphereLight args={['#dfe6ee', '#2a2622', 0.9]} />
        <directionalLight
          position={[-6, 9, 10]}
          intensity={2.2}
          color="#fff4e6"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
          shadow-camera-left={-9}
          shadow-camera-right={9}
          shadow-camera-top={9}
          shadow-camera-bottom={-9}
        />
        <directionalLight position={[8, 4, -6]} intensity={1.1} color="#bcd0ff" />
        <Gear teeth={DRIVER.teeth} x={DRIVER.x} angle={a} color="#c8742f" />
        <Gear teeth={DRIVEN.teeth} x={DRIVEN.x} angle={-a / 2 + Math.PI / DRIVEN.teeth} color="#9aa3ab" />
        {/* The housing wall the shafts come out of, wider than the frame so it reads as a wall, not a board. */}
        <mesh position={[0.6, -1, -1.2]} receiveShadow>
          <boxGeometry args={[40, 26, 0.3]} />
          <meshStandardMaterial color="#30353b" roughness={0.85} />
        </mesh>
      </Stage>
      <Label move={move} at={[DRIVER.x, 2.0, 0.3]}>
        Driver · 12 teeth
      </Label>
      <Label move={move} at={[DRIVEN.x + 2.1, 2.5, 0.3]} from={30}>
        Driven · 24 teeth
      </Label>
      <Caption text="Twice the teeth: half the speed, twice the turning force" note="Ideal gears, friction ignored · simplified tooth shape" from={40} />
      <Tag text="LOCKED CAMERA · 50 MM" />
      <Fade durationFrames={durationFrames} />
    </AbsoluteFill>
  );
};
