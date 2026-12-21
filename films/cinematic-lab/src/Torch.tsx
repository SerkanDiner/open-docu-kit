// Technology, in the exploded-technical style (skill guide styles/exploded-technical.md): a torch for two D cells,
// cut away so the parts inside show, comes apart along its own axis in order, holds, and goes back together to the
// exact pose it started in. Locked camera, neutral studio light, cut faces in red as technical drawings mark them.
// A simplified torch of the common type, not a model of any one product; the sizes are those of D cells (34.2 ×
// 61.5 mm) and a torch built round them. One scene unit is one metre.
import type React from 'react';
import {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {type CameraMove, EASES, fovFromFocalLength, type Vec3} from '../../../shared/camera/camera.ts';
import {ShotCamera} from '../../../shared/camera/Camera.tsx';
import {rig} from '../../../shared/looks/lighting.ts';
import {Lighting} from '../../../shared/looks/Lighting.tsx';
import {material} from '../../../shared/looks/materials.ts';
import {FinalPass} from '../../../shared/post/FinalPass.tsx';
import {clamp} from '../../../shared/timing.ts';
import {Caption, Fade, Label, Stage, Tag} from './lib.tsx';

// Along the torch's axis (local y, from the tail), in metres.
const CELL = {radius: 0.0171, length: 0.0615, nub: 0.0015};
const WALL = 0.002;
const BODY_R = 0.0205;
const HEAD_R = 0.032;

// The order the parts come off, and how far each moves along the axis when apart. The head comes off first, then the
// tail; they go back in the reverse order.
const PARTS = ['lens', 'head', 'reflector', 'bulb', 'contact', 'cap', 'cell1', 'cell2'] as const;
type Part = (typeof PARTS)[number] | 'barrel';
// Both cells leave the barrel completely, so each part stands alone.
const APART: Record<Part, number> = {lens: 0.17, head: 0.15, reflector: 0.085, bulb: 0.05, contact: 0.025, cap: -0.25, cell1: -0.2, cell2: -0.125, barrel: 0};

const OUT = {start: 12, step: 4, frames: 30};
const BACK = {start: 118, step: 4, frames: 30};
const LABELS = {from: 72, to: 122};

/** How far `part` is from its place at `frame`: 0 assembled, 1 apart. It returns to exactly 0. */
function apartness(part: Part, frame: number): number {
  if (part === 'barrel') return 0;
  const i = PARTS.indexOf(part);
  const ease = EASES['cubic-in-out'];
  const out = ease(clamp((frame - OUT.start - i * OUT.step) / OUT.frames));
  const back = ease(clamp((frame - BACK.start - (PARTS.length - 1 - i) * BACK.step) / BACK.frames));
  return out - back;
}

const KEEP_BACK = {thetaStart: Math.PI / 2, thetaLength: Math.PI}; // the half away from the camera (z < 0)

/** A tube wall between two radii, cut in half, with its two cut faces drawn flat. Profile points are [radius, y]. */
const HalfShell: React.FC<{shell: {outer: Profile; inner: Profile}; body: React.ReactElement; cut: React.ReactElement}> = ({shell, body, cut}) => {
  const {outer, inner} = shell;
  const {surfaces, face} = useMemo(() => {
    const lathe = (profile: [number, number][]) =>
      new THREE.LatheGeometry(
        profile.map(([r, y]) => new THREE.Vector2(r, y)),
        64,
        KEEP_BACK.thetaStart,
        KEEP_BACK.thetaLength,
      );
    // The cut face lies in the plane z = 0: the profile between the two walls, on both sides of the axis.
    const shape = new THREE.Shape([...outer, ...[...inner].reverse()].map(([r, y]) => new THREE.Vector2(r, y)));
    return {surfaces: [lathe(outer), lathe(inner)], face: new THREE.ShapeGeometry(shape)};
  }, [outer, inner]);
  return (
    <group>
      {surfaces.map((g, i) => (
        <mesh key={i} geometry={g} castShadow receiveShadow>
          {body}
        </mesh>
      ))}
      <mesh geometry={face}>{cut}</mesh>
      <mesh geometry={face} scale={[-1, 1, 1]}>
        {cut}
      </mesh>
    </group>
  );
};

// The three cut-away shells, as [radius, y] profiles of their outer and inner walls.
type Profile = [number, number][];
const SHELLS: Record<'cap' | 'barrel' | 'head', {outer: Profile; inner: Profile}> = {
  cap: {
    outer: [
      [0, 0],
      [0.021, 0],
      [0.021, 0.03],
    ],
    inner: [
      [0, 0.003],
      [0.019, 0.003],
      [0.019, 0.03],
    ],
  },
  barrel: {
    outer: [
      [BODY_R, 0.03],
      [BODY_R, 0.15],
    ],
    inner: [
      [BODY_R - WALL, 0.03],
      [BODY_R - WALL, 0.15],
    ],
  },
  head: {
    outer: [
      [BODY_R, 0.15],
      [HEAD_R, 0.19],
      [HEAD_R, 0.2],
    ],
    inner: [
      [BODY_R - WALL, 0.15],
      [HEAD_R - WALL, 0.19],
      [HEAD_R - WALL, 0.2],
    ],
  },
};

/** A compressed coil spring along y, from y0, `length` long. */
function springGeometry(y0: number, length: number, radius: number, turns: number, wire: number): THREE.TubeGeometry {
  class Coil extends THREE.Curve<THREE.Vector3> {
    // biome-ignore lint/complexity/noUselessConstructor: three declares Curve's constructor protected; this makes it public
    constructor() {
      super();
    }
    override getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
      const a = t * turns * Math.PI * 2;
      return target.set(radius * Math.cos(a), y0 + t * length, radius * Math.sin(a));
    }
  }
  return new THREE.TubeGeometry(new Coil(), turns * 24, wire, 8, false);
}

/** A D cell standing on its negative end at y0, its positive terminal up. */
const Cell: React.FC<{y0: number}> = ({y0}) => (
  <group position={[0, y0, 0]}>
    <mesh position={[0, CELL.length / 2, 0]} castShadow receiveShadow>
      <cylinderGeometry args={[CELL.radius, CELL.radius, CELL.length, 48]} />
      <meshStandardMaterial {...material('machine-paint')} />
    </mesh>
    {/* The bare metal ends, and the positive terminal's nub. */}
    {[0.0006, CELL.length - 0.0006].map((y) => (
      <mesh key={y} position={[0, y, 0]}>
        <cylinderGeometry args={[CELL.radius * 0.92, CELL.radius * 0.92, 0.0014, 48]} />
        <meshStandardMaterial {...material('steel')} />
      </mesh>
    ))}
    <mesh position={[0, CELL.length + CELL.nub / 2, 0]} castShadow>
      <cylinderGeometry args={[0.0045, 0.0045, CELL.nub, 24]} />
      <meshStandardMaterial {...material('steel')} />
    </mesh>
  </group>
);

// The parabolic reflector: r² = 4f(y − vertex). The bulb's filament sits at its focus, so the light leaves as a beam.
const FOCUS_Y = 0.165;
const FOCAL = 0.00668;
const reflectorProfile = (): THREE.Vector2[] => {
  const vertex = FOCUS_Y - FOCAL;
  return Array.from({length: 24}, (_, i) => {
    const r = 0.006 + (0.03 - 0.006) * (i / 23);
    return new THREE.Vector2(r, vertex + (r * r) / (4 * FOCAL));
  });
};

const Torch: React.FC<{frame: number}> = ({frame}) => {
  const at = (part: Part): [number, number, number] => [0, APART[part] * apartness(part, frame), 0];
  const body = <meshStandardMaterial {...material('machine-paint', {color: '#2c3e50'})} side={THREE.DoubleSide} />;
  const cut = <meshStandardMaterial {...material('painted-metal', {color: '#b03a2e', roughness: 0.6})} side={THREE.DoubleSide} />;
  const spring = useMemo(() => springGeometry(0.003, 0.019, 0.012, 6, 0.0011), []);
  const reflector = useMemo(() => new THREE.LatheGeometry(reflectorProfile(), 64), []);
  return (
    // The torch is modelled along y and laid on its side: local y becomes world x.
    <group rotation={[0, 0, -Math.PI / 2]}>
      <group position={at('cap')}>
        <HalfShell shell={SHELLS.cap} body={body} cut={cut} />
        <mesh geometry={spring} castShadow>
          <meshStandardMaterial {...material('steel')} />
        </mesh>
      </group>
      <HalfShell shell={SHELLS.barrel} body={body} cut={cut} />
      <group position={at('cell1')}>
        <Cell y0={0.022} />
      </group>
      <group position={at('cell2')}>
        <Cell y0={0.022 + CELL.length + CELL.nub} />
      </group>
      <mesh position={[0, 0.1495 + APART.contact * apartness('contact', frame), 0]} castShadow>
        <cylinderGeometry args={[0.018, 0.018, 0.003, 48]} />
        <meshStandardMaterial {...material('painted-metal', {color: '#2b2b2b'})} />
      </mesh>
      <group position={at('bulb')}>
        <mesh position={[0, 0.156, 0]} castShadow>
          <cylinderGeometry args={[0.0035, 0.0035, 0.01, 24]} />
          <meshStandardMaterial {...material('brass')} />
        </mesh>
        <mesh position={[0, FOCUS_Y, 0]}>
          <sphereGeometry args={[0.005, 32, 16]} />
          <meshStandardMaterial color="#fff3d6" roughness={0.08} transparent opacity={0.6} depthWrite={false} />
        </mesh>
      </group>
      <mesh geometry={reflector} position={at('reflector')} castShadow>
        <meshStandardMaterial {...material('aluminium', {roughness: 0.12})} side={THREE.DoubleSide} />
      </mesh>
      <group position={at('head')}>
        <HalfShell shell={SHELLS.head} body={body} cut={cut} />
      </group>
      <mesh position={[0, 0.194 + APART.lens * apartness('lens', frame), 0]}>
        <cylinderGeometry args={[HEAD_R - WALL, HEAD_R - WALL, 0.002, 64]} />
        <meshStandardMaterial color="#dfe8ee" roughness={0.05} transparent opacity={0.25} depthWrite={false} />
      </mesh>
    </group>
  );
};

export const TorchShot: React.FC<{durationFrames: number}> = ({durationFrames}) => {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const target: Vec3 = [0.058, 0, 0];
  const move: CameraMove = {kind: 'static', pose: {position: [0.26, 0.42, 1.3], target, fovDegrees: fovFromFocalLength(60, width / height)}};
  // Label points, in world coordinates (x along the torch), at the parts' places when apart.
  const label = (x: number, y: number): Vec3 => [x, y, 0];
  return (
    <AbsoluteFill>
      <Stage background="#cfcbc2" shadows>
        <ShotCamera move={move} near={0.01} far={50} />
        <FinalPass
          grade={{toneMapping: 'neutral', exposure: 0, contrast: 1.03, saturation: 1, vignette: 0.15, grain: 0.006}}
          backdrop={[
            {at: 0, color: '#d8d4cb'},
            {at: 1, color: '#bdb8ae'},
          ]}
        />
        <Lighting rig={rig('studio', {key: {elevation: 55, azimuth: -25}})} target={target} shadowExtent={0.6} />
        <Torch frame={frame} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.06, 0]} receiveShadow>
          <planeGeometry args={[20, 20]} />
          <meshStandardMaterial {...material('paper', {color: '#cbc6bc'})} />
        </mesh>
      </Stage>
      <Label move={move} at={label(-0.235, 0.03)} reach={110} from={LABELS.from} to={LABELS.to}>
        Spring holds the cells together
      </Label>
      <Label move={move} at={label(-0.07, 0.024)} from={LABELS.from + 6} to={LABELS.to}>
        Two 1.5 V cells in series: 3 V
      </Label>
      <Label move={move} at={label(0.27, 0.036)} from={LABELS.from + 12} to={LABELS.to}>
        Bulb at the reflector's focus
      </Label>
      <Caption text="A torch, taken apart along its axis" note="Simplified, not a specific model · cutaway, cut faces in red" from={20} ink="dark" />
      <Tag text="EXPLODED-TECHNICAL · CUTAWAY · 60 MM LOCKED" ink="dark" />
      <Fade durationFrames={durationFrames} />
    </AbsoluteFill>
  );
};
