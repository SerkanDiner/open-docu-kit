// Nature beat: a fallen leaf drifts down a stream. The camera trucks along the bank at the water's speed, so the leaf
// keeps its place in the frame while the banks slide past: tracking without a moving-target solver, because the
// leaf's path is known.
import type React from 'react';
import {useMemo} from 'react';
import {AbsoluteFill, random, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {type CameraMove, fovFromFocalLength, type Vec3} from '../../../shared/camera/camera.ts';
import {ShotCamera} from '../../../shared/camera/Camera.tsx';
import {rig} from '../../../shared/looks/lighting.ts';
import {Lighting} from '../../../shared/looks/Lighting.tsx';
import {material} from '../../../shared/looks/materials.ts';
import {FinalPass} from '../../../shared/post/FinalPass.tsx';
import {Caption, Fade, Stage, surface, Tag, tint, usePlain} from './lib.tsx';

/** The look of the stream and of the rack-focus shot (shared/looks): soft daylight under leaves, a cool, fresh grade. */
export const STREAM_LOOK = {
  // The plain shot's sun, high and from the upper left.
  rig: rig('daylight', {key: {kelvin: 5600, elevation: 54, azimuth: -37, intensity: 2.4}, sky: {kelvin: 8000, groundColor: '#3d3826', intensity: 1.0}}),
  water: material('water', {color: '#2f4d46', roughness: 0.1}),
  leaf: material('dry-leaf', {color: '#c4672a'}),
  stone: material('river-stone', {color: '#7d776b'}),
  stoneDark: material('river-stone', {color: '#5f5a50'}),
  reed: material('foliage', {color: '#7f8a45'}),
  grade: {toneMapping: 'neutral', exposure: 0.25, whiteBalance: 6500, contrast: 1.06, saturation: 1.04, vignette: 0.3, grain: 0.012},
  backdrop: [
    {at: 0, color: '#a9b98f'},
    {at: 1, color: '#6f7d55'},
  ],
} as const;

export const SPEED = 0.06; // units (metres) per frame, for the water, the leaf and the camera
export const HALF_WIDTH = 2.5; // the stream runs along x, from z = -2.5 to 2.5

/** Bank height across the stream: flat bed under the water, banks rising on both sides. */
export const bank = (x: number, z: number) => {
  const d = Math.abs(z) - HALF_WIDTH;
  return d <= 0 ? -0.3 : Math.min(d, 1.2) * 0.45 + Math.max(0, d - 1.2) * 0.12 + Math.sin(x * 0.9 + z) * 0.04 - 0.05;
};

function terrainGeometry(): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(90, 40, 360, 160);
  g.rotateX(-Math.PI / 2);
  g.translate(30, 0, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, bank(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  // Muddy bed, dark wet edge, then grass in patches of lighter and darker green.
  // Mottled bed (seen through the water), dark wet edge, then grass in patches of lighter and darker green.
  tint(g, ['#3a3324', '#75623e', '#3b3a25', '#56632f', '#7f8c45'], (x, _y, z) => {
    const d = Math.abs(z) - HALF_WIDTH;
    if (d <= 0) return 0.12 + Math.sin(x * 2.1 + z * 1.7) * 0.07 + Math.sin(x * 0.6 - z * 2.9) * 0.06;
    if (d < 0.5) return 0.5 + d * 0.2;
    return 0.75 + Math.sin(x * 1.3 + z * 0.7) * 0.12 + Math.sin(x * 0.37 - z * 1.9) * 0.1 + Math.sin(x * 4.1 + z * 3.3) * 0.04;
  });
  return g;
}

/** A leaf: pointed oval with a slight curl, about 0.4 units long. */
function leafGeometry(): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.2, 0);
  s.bezierCurveTo(-0.12, 0.12, 0.08, 0.13, 0.22, 0);
  s.bezierCurveTo(0.08, -0.13, -0.12, -0.12, -0.2, 0);
  const g = new THREE.ShapeGeometry(s, 16);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getZ(i) ** 2 * 1.6 + p.getX(i) ** 2 * 0.3);
  g.computeVertexNormals();
  return g;
}

/** Stones and reeds along both banks, placed from fixed seeds: the same every frame and every render. */
function bankDetail() {
  const stones = Array.from({length: 70}, (_, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const x = -6 + random(`sx${i}`) * 34;
    const z = side * (HALF_WIDTH + 0.1 + random(`sz${i}`) * 1.1);
    const r = 0.08 + random(`sr${i}`) ** 2 * 0.28;
    return {x, z, r, y: bank(x, z) + r * 0.25, rot: random(`so${i}`) * Math.PI, shade: random(`sc${i}`)};
  });
  const reeds = Array.from({length: 120}, (_, i) => {
    const x = -6 + random(`rx${i}`) * 34;
    const z = -(HALF_WIDTH + 0.5 + random(`rz${i}`) * 2.5); // far bank: near-bank reeds would hide the leaf
    return {x, z, h: 0.5 + random(`rh${i}`) * 0.9, lean: (random(`rl${i}`) - 0.5) * 0.25};
  });
  return {stones, reeds};
}

/**
 * The stream, its banks and the light, without a camera: shared by the tracking shot and the rack-focus shot (Rack.tsx).
 * One scene unit is one metre.
 */
export const StreamWorld: React.FC<{leaf: {position: Vec3; rotation: Vec3}; plain: boolean; children?: React.ReactNode}> = ({leaf, plain, children}) => {
  const f = useCurrentFrame();
  const terrain = useMemo(terrainGeometry, []);
  const leafShape = useMemo(leafGeometry, []);
  const {stones, reeds} = useMemo(bankDetail, []);
  return (
    <>
      {plain ? (
        <>
          <hemisphereLight args={['#e5ecd8', '#3d3826', 0.9]} />
          <directionalLight
            position={[-6, 14, 8]}
            intensity={2.4}
            color="#fff0d2"
            castShadow
            shadow-mapSize={[4096, 4096]}
            shadow-bias={-0.0004}
            shadow-normalBias={0.02}
            shadow-camera-left={-22}
            shadow-camera-right={22}
            shadow-camera-top={22}
            shadow-camera-bottom={-22}
            shadow-camera-far={60}
          />
        </>
      ) : (
        <Lighting rig={STREAM_LOOK.rig} shadowExtent={22} shadowMapSize={4096} />
      )}
      <mesh geometry={terrain} receiveShadow>
        <meshStandardMaterial vertexColors roughness={1} />
      </mesh>
      <mesh position={[30, 0, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[90, 2 * HALF_WIDTH + 0.6]} />
        {surface(plain, {color: '#3c5a52', roughness: 0.18, transparent: true, opacity: 0.72}, {...STREAM_LOOK.water, transparent: true, opacity: 0.72})}
      </mesh>
      {/* Specks of foam drift with the water, so the flow can be seen. */}
      {Array.from({length: 60}, (_, i) => {
        const x = ((random(`fx${i}`) * 40 + SPEED * f) % 40) - 6;
        const z = (random(`fz${i}`) - 0.5) * 2 * (HALF_WIDTH - 0.3);
        return (
          <mesh key={`foam${i}`} position={[x, 0.005, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.025 + random(`fr${i}`) * 0.03, 8]} />
            <meshBasicMaterial color="#dfe7e2" transparent opacity={0.7} />
          </mesh>
        );
      })}
      <mesh geometry={leafShape} position={leaf.position} rotation={leaf.rotation} castShadow>
        {surface(plain, {color: '#c4672a', roughness: 0.6, side: THREE.DoubleSide}, {...STREAM_LOOK.leaf, side: THREE.DoubleSide})}
      </mesh>
      {stones.map((s, i) => (
        <mesh key={`stone${i}`} position={[s.x, s.y, s.z]} rotation={[s.rot, s.rot * 2, 0]} scale={[s.r * 1.3, s.r * 0.7, s.r]} castShadow receiveShadow>
          <dodecahedronGeometry args={[1, 1]} />
          {surface(
            plain,
            {color: s.shade > 0.5 ? '#7d776b' : '#5f5a50', roughness: 0.9, flatShading: true},
            {...(s.shade > 0.5 ? STREAM_LOOK.stone : STREAM_LOOK.stoneDark), flatShading: true},
          )}
        </mesh>
      ))}
      {reeds.map((r, i) => (
        <mesh key={`reed${i}`} position={[r.x, bank(r.x, r.z) + r.h / 2, r.z]} rotation={[0, 0, r.lean]} castShadow>
          <cylinderGeometry args={[0.006, 0.018, r.h, 5]} />
          {surface(plain, {color: '#7f8a45', roughness: 0.9}, STREAM_LOOK.reed)}
        </mesh>
      ))}
      {children}
    </>
  );
};

export const StreamShot: React.FC<{durationFrames: number}> = ({durationFrames}) => {
  const plain = usePlain();
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  // The leaf sits left of centre, with room ahead of it in the direction it travels.
  const move: CameraMove = {
    kind: 'truck',
    // On the near bank, looking down onto the water and across to the far bank: the water fills the lower part
    // of the frame, the far bank (stones, reeds) the upper third, and both slide past as the camera tracks.
    from: {position: [0.55, 2.2, 7.6], target: [0.55, -0.1, -1], fovDegrees: fovFromFocalLength(85, width / height)},
    distance: SPEED * durationFrames,
    toFrame: durationFrames,
    ease: 'linear',
  };
  return (
    <AbsoluteFill>
      <Stage background="linear-gradient(#a9b98f, #6f7d55)" shadows>
        <ShotCamera move={move} />
        {plain ? null : <FinalPass grade={STREAM_LOOK.grade} backdrop={[...STREAM_LOOK.backdrop]} />}
        <StreamWorld
          plain={plain}
          leaf={{position: [SPEED * f, 0.02 + Math.sin(f * 0.21) * 0.008, 0], rotation: [Math.sin(f * 0.13) * 0.05, 0.4 + f * 0.003, 0]}}
        />
      </Stage>
      <Caption text="Fallen leaves drift downstream and feed the insects living in the stream" from={30} />
      <Tag text="TRACKING · TRUCK · 85 MM" />
      <Fade durationFrames={durationFrames} />
    </AbsoluteFill>
  );
};
