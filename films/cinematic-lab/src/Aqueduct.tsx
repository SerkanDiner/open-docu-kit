// History beat: an arcade carries a water channel across a valley. The camera cranes up from the river to reveal it.
// An illustrative reconstruction of the type, not a model of any one aqueduct: the caption says so.
import type React from 'react';
import {useMemo} from 'react';
import {AbsoluteFill, random, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {type CameraMove, fovFromFocalLength} from '../../../shared/camera/camera.ts';
import {ShotCamera} from '../../../shared/camera/Camera.tsx';
import {rig} from '../../../shared/looks/lighting.ts';
import {Lighting} from '../../../shared/looks/Lighting.tsx';
import {material} from '../../../shared/looks/materials.ts';
import {FinalPass} from '../../../shared/post/FinalPass.tsx';
import {Caption, Fade, Stage, surface, Tag, tint, usePlain} from './lib.tsx';

// The look (shared/looks): a clear afternoon with the sun low and warm, stone and water, a warm, soft grade.
const LOOK = {
  // The plain shot's sun (from the right and in front, 32° up), lower in colour temperature.
  rig: rig('daylight', {key: {kelvin: 4300, elevation: 32, azimuth: 58, intensity: 2.6}}),
  stone: material('limestone'),
  footing: material('limestone', {color: '#bba77d', roughness: 0.95}),
  cornice: material('limestone', {color: '#c2ad84'}),
  channel: material('limestone', {color: '#d4c29b'}),
  water: material('water', {color: '#2c4f52', roughness: 0.12}),
  shrub: material('foliage'),
  shrubLight: material('foliage', {color: '#56602f'}),
  grade: {toneMapping: 'neutral', exposure: 0.2, whiteBalance: 7000, contrast: 1.05, saturation: 0.92, vignette: 0.25, grain: 0.014},
  backdrop: [
    {at: 0, color: '#8fb0cb'},
    {at: 0.55, color: '#c9d3d6'},
    {at: 1, color: '#e8dcc2'},
  ],
} as const;

const DECK = 20; // top of the arcade
const SPAN = 30; // the arcade runs from -SPAN to SPAN across the valley

/** Height of the valley floor across x; the valley's sides meet the deck at ±SPAN and keep rising beyond. */
const ground = (x: number) => (Math.abs(x) <= SPAN ? 1 + 19 * (x / SPAN) ** 2 : DECK + (Math.abs(x) - SPAN) * 0.3);

/** Gentle folds of the ground, fading out at the river so the water's edge stays clean. */
const folds = (x: number, z: number) => (Math.sin(z * 0.07 + x * 0.04) * 0.9 + Math.sin(x * 0.23 - z * 0.15) * 0.35) * Math.min(1, Math.abs(x) / 10);
const groundAt = (x: number, z: number) => ground(x) + folds(x, z);

const HALF = 1.8; // half the width of an arch opening
const SPRING = DECK - 2.2 - HALF; // where the arches spring
const BAYS = Array.from({length: 12}, (_, i) => -27.5 + i * 5);
/** A bay is open where the ground under it is well below the arch; near the rims the wall stays solid. */
const open = (c: number) => SPRING - Math.max(ground(c - HALF), ground(c + HALF)) >= 1.5;

/** The arcade as one wall with arched openings, sunk into the ground so no gap shows where it meets the slope. */
function arcadeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-SPAN, DECK);
  shape.lineTo(SPAN, DECK);
  for (let x = SPAN; x >= -SPAN; x -= 0.5) shape.lineTo(x, ground(x) - 6);
  shape.closePath();
  for (const c of BAYS.filter(open)) {
    const low = Math.min(ground(c - HALF), ground(c + HALF));
    const hole = new THREE.Path();
    hole.moveTo(c - HALF, low - 1);
    hole.lineTo(c + HALF, low - 1);
    hole.lineTo(c + HALF, SPRING);
    hole.absarc(c, SPRING, HALF, 0, Math.PI, false);
    hole.lineTo(c - HALF, low - 1);
    shape.holes.push(hole);
  }
  const g = new THREE.ExtrudeGeometry(shape, {depth: 3, bevelEnabled: false, curveSegments: 20});
  g.translate(0, 0, -1.5);
  return g;
}

function terrainGeometry(): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(240, 200, 240, 100);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    p.setY(i, groundAt(p.getX(i), p.getZ(i)));
  }
  g.computeVertexNormals();
  // Greener and darker by the river, drier and paler up the slopes, in broad patches.
  tint(g, ['#4e5a34', '#7b7f47', '#a69a68'], (x, y, z) => y / 22 + Math.sin(x * 0.11 + z * 0.05) * 0.12 + Math.sin(z * 0.2 - x * 0.07) * 0.08);
  return g;
}

/** Shrubs scattered on the slopes from fixed seeds: they show the ground's surface and give the arcade a scale. */
function shrubs() {
  const out: {x: number; y: number; z: number; r: number; dark: boolean}[] = [];
  for (let i = 0; out.length < 260 && i < 2000; i++) {
    const x = (random(`bx${i}`) - 0.5) * 90;
    const z = -45 + random(`bz${i}`) * 72;
    if (Math.abs(x) < 6 || Math.abs(z) < 3) continue; // not in the river, not inside the arcade
    const r = 0.35 + random(`br${i}`) * 0.7;
    out.push({x, z, r, y: groundAt(x, z) + r * 0.35, dark: random(`bc${i}`) > 0.5});
  }
  return out;
}

export const AqueductShot: React.FC<{durationFrames: number}> = ({durationFrames}) => {
  const plain = usePlain();
  const {width, height} = useVideoConfig();
  const arcade = useMemo(arcadeGeometry, []);
  const terrain = useMemo(terrainGeometry, []);
  const bushes = useMemo(shrubs, []);
  // From the river bank, looking up at the arches; rising until the channel on top and the valley beyond are seen.
  const move: CameraMove = {
    kind: 'crane',
    from: {position: [10, 4.6, 27], target: [0, 13, 0], fovDegrees: fovFromFocalLength(24, width / height)},
    height: 22,
    fromFrame: 18,
    toFrame: 128,
    ease: 'cubic-in-out',
  };
  return (
    <AbsoluteFill>
      <Stage background="linear-gradient(#8fb0cb, #c9d3d6 55%, #e8dcc2)" shadows>
        <ShotCamera move={move} />
        {plain ? null : <FinalPass grade={LOOK.grade} backdrop={[...LOOK.backdrop]} />}
        <fog attach="fog" args={['#ddd8c6', 70, 240]} />
        {plain ? (
          <>
            <hemisphereLight args={['#c4d6e6', '#6a5a3a', 0.85]} />
            {/* A low afternoon sun from the right and in front: it lights the slope under the piers, and their
                shadows fall across the ground behind them. */}
            <directionalLight
              position={[40, 30, 25]}
              intensity={2.6}
              color="#ffdcae"
              castShadow
              shadow-mapSize={[4096, 4096]}
              shadow-bias={-0.0006}
              shadow-normalBias={0.08}
              shadow-camera-left={-55}
              shadow-camera-right={55}
              shadow-camera-top={45}
              shadow-camera-bottom={-45}
              shadow-camera-far={160}
            />
          </>
        ) : (
          <Lighting rig={LOOK.rig} shadowExtent={55} shadowMapSize={4096} />
        )}
        <mesh geometry={terrain} receiveShadow>
          <meshStandardMaterial vertexColors roughness={1} />
        </mesh>
        <mesh position={[0, 1.35, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[9.5, 200]} />
          {surface(plain, {color: '#5b7f86', roughness: 0.25}, LOOK.water)}
        </mesh>
        <mesh geometry={arcade} castShadow receiveShadow>
          {surface(plain, {color: '#cdb990', roughness: 0.9}, LOOK.stone)}
        </mesh>
        {/* Footings: each pier stands on a wider block bedded into the slope. */}
        {BAYS.slice(0, -1)
          .map((c) => c + 2.5)
          .filter((x) => open(x - 2.5) || open(x + 2.5))
          .map((x) => (
            // Bedded below the lowest ground under it, so the slope's folds never show a gap beneath it.
            <mesh key={`footing${x}`} position={[x, Math.min(groundAt(x - 1.1, 1.9), groundAt(x + 1.1, 1.9), groundAt(x - 1.1, -1.9), groundAt(x + 1.1, -1.9)) - 0.6, 0]} castShadow receiveShadow>
              <boxGeometry args={[2.2, 2.4, 3.8]} />
              {surface(plain, {color: '#bba77d', roughness: 0.95}, LOOK.footing)}
            </mesh>
          ))}
        {bushes.map((b, i) => (
          <mesh key={`shrub${i}`} position={[b.x, b.y, b.z]} scale={[b.r, b.r * 0.75, b.r]} castShadow receiveShadow>
            <icosahedronGeometry args={[1, 0]} />
            {surface(plain, {color: b.dark ? '#3f4a26' : '#56602f', roughness: 1, flatShading: true}, {...(b.dark ? LOOK.shrub : LOOK.shrubLight), flatShading: true})}
          </mesh>
        ))}
        {/* The covered channel on top, over a projecting cornice. */}
        <mesh position={[0, DECK + 0.15, 0]} castShadow receiveShadow>
          <boxGeometry args={[2 * SPAN + 4, 0.3, 3.8]} />
          {surface(plain, {color: '#c2ad84', roughness: 0.9}, LOOK.cornice)}
        </mesh>
        <mesh position={[0, DECK + 1.1, 0]} castShadow receiveShadow>
          <boxGeometry args={[2 * SPAN + 4, 1.6, 2.6]} />
          {surface(plain, {color: '#d4c29b', roughness: 0.9}, LOOK.channel)}
        </mesh>
      </Stage>
      <Caption text="Arcades carried the water channel across the valley" note="Illustrative reconstruction of the type · not a specific aqueduct" from={30} />
      <Tag text="CRANE UP · 24 MM" />
      <Fade durationFrames={durationFrames} />
    </AbsoluteFill>
  );
};
