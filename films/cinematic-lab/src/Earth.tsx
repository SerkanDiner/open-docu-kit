// Science, in the scientific style (skill guide styles/scientific.md): the Earth with a quarter cut away from pole to
// pole, its layers drawn to scale, under neutral light. The camera arcs slowly so the cut reads as depth. One scene
// unit is 1,000 km. Layer radii are those of the Preliminary Reference Earth Model (Dziewonski and Anderson, 1981),
// rounded: inner core 1,221 km, core–mantle boundary 3,480 km, the 660 km discontinuity at 5,711 km, mean radius
// 6,371 km. The crust (5–70 km) is drawn 35 km thick, a continental average. Colours are conventional, not seen.
import type React from 'react';
import {useMemo} from 'react';
import {AbsoluteFill, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {type CameraMove, fovFromFocalLength, type Vec3} from '../../../shared/camera/camera.ts';
import {ShotCamera} from '../../../shared/camera/Camera.tsx';
import {rig} from '../../../shared/looks/lighting.ts';
import {Lighting} from '../../../shared/looks/Lighting.tsx';
import {FinalPass} from '../../../shared/post/FinalPass.tsx';
import {Caption, Fade, Label, Stage, Tag} from './lib.tsx';

const RADIUS = 6.371;
/** From the centre out: outer radius (1,000 km) and fill colour of each layer. */
const LAYERS = [
  {name: 'inner core', outer: 1.221, color: '#f1d27e'},
  {name: 'outer core', outer: 3.48, color: '#e08a3c'},
  {name: 'lower mantle', outer: 5.711, color: '#b5532f'},
  {name: 'upper mantle', outer: 6.336, color: '#8e3a28'},
  {name: 'crust', outer: RADIUS, color: '#5b4636'},
] as const;

// The wedge cut away runs from WEDGE to WEDGE + 90° around the polar (y) axis, centred on the camera's side.
const WEDGE = Math.PI / 4 + 0.35;
/** The unit direction, in the equatorial plane, of the half-plane at longitude angle `phi` (Three's sphere convention). */
const across = (phi: number): Vec3 => [-Math.cos(phi), 0, Math.sin(phi)];

/** A point on the cut face at `phi`, `r` from the centre and `elevation` degrees above the equator. */
function onFace(phi: number, r: number, elevation: number): Vec3 {
  const e = (elevation * Math.PI) / 180;
  const d = across(phi);
  return [d[0] * r * Math.cos(e), r * Math.sin(e), d[2] * r * Math.cos(e)];
}

/** Half an annulus in the half-plane at `phi`, from pole to pole: one layer as the cut shows it. */
function faceGeometry(inner: number, outer: number, phi: number): THREE.BufferGeometry {
  // RingGeometry lies in the xy plane; its right half (x ≥ 0) spans pole to pole. Turning it about y by π + phi puts
  // +x along across(phi).
  const g = new THREE.RingGeometry(inner, outer, 128, 1, -Math.PI / 2, Math.PI);
  g.rotateY(Math.PI + phi);
  return g;
}

const Earth: React.FC = () => {
  const {surface, faces} = useMemo(() => {
    const surface = new THREE.SphereGeometry(RADIUS, 128, 64, WEDGE + Math.PI / 2, (3 * Math.PI) / 2);
    const faces = LAYERS.flatMap((layer, i) => {
      const inner = i === 0 ? 0 : LAYERS[i - 1]?.outer ?? 0;
      return [WEDGE, WEDGE + Math.PI / 2].map((phi) => ({key: `${layer.name}-${phi}`, color: layer.color, geometry: faceGeometry(inner, layer.outer, phi)}));
    });
    return {surface, faces};
  }, []);
  return (
    <group>
      <mesh geometry={surface}>
        <meshStandardMaterial color="#47657c" roughness={0.85} metalness={0} />
      </mesh>
      {faces.map((f) => (
        <mesh key={f.key} geometry={f.geometry}>
          <meshStandardMaterial color={f.color} roughness={0.9} metalness={0} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
};

export const EarthShot: React.FC<{durationFrames: number}> = ({durationFrames}) => {
  const {width, height} = useVideoConfig();
  // Looking into the cut from 25° above the equator, at the middle of the wedge, 50 units out.
  const mid = WEDGE + Math.PI / 4;
  const d = across(mid);
  const dist = 50;
  const e = (25 * Math.PI) / 180;
  const move: CameraMove = {
    kind: 'arc',
    from: {
      position: [d[0] * dist * Math.cos(e), dist * Math.sin(e), d[2] * dist * Math.cos(e)],
      target: [0, -0.9, 0],
      fovDegrees: fovFromFocalLength(50, width / height),
    },
    degrees: -16,
    toFrame: durationFrames,
    ease: 'sine-in-out',
  };
  const right = WEDGE + Math.PI / 2; // the cut face on the right of the picture
  const left = WEDGE;
  return (
    <AbsoluteFill>
      <Stage background="#1b2027">
        <ShotCamera move={move} near={1} far={200} />
        <FinalPass
          grade={{toneMapping: 'neutral', exposure: 0, contrast: 1.02, saturation: 1, vignette: 0.2, grain: 0.008}}
          backdrop={[
            {at: 0, color: '#252b33'},
            {at: 1, color: '#14181d'},
          ]}
        />
        <Lighting rig={rig('scientific')} shadowExtent={8} />
        <Earth />
      </Stage>
      {/* Callouts out to the sides of the sphere, so no box covers another or the layer it names. */}
      <Label move={move} at={onFace(left, 0.3, 0)} side="left" reach={360} from={24}>
        Inner core, solid · 1,220 km radius
      </Label>
      <Label move={move} at={onFace(right, 2.5, -45)} side="right" reach={300} from={36}>
        Outer core, liquid · 2,890 km down
      </Label>
      <Label move={move} at={onFace(left, 4.7, -10)} side="left" reach={200} from={48}>
        Mantle · solid rock that creeps
      </Label>
      <Label move={move} at={onFace(right, RADIUS, 20)} side="right" reach={80} from={60}>
        Crust · 5–70 km, a line at this scale
      </Label>
      <Caption text="Inside the Earth, drawn to scale" note="Layer depths from the Preliminary Reference Earth Model · colours are conventional" from={20} />
      <Tag text="SCIENTIFIC · CUTAWAY TO SCALE · 50 MM ARC" />
      <Fade durationFrames={durationFrames} />
    </AbsoluteFill>
  );
};
