// Asset continuity: the same registered model (assets.json: amphora, revision 1) in two shots that look nothing
// alike. Found in the ground, weathered, lying on its side under daylight; then conserved, clean, upright in a
// museum stand under studio light. Pose, variant, lens and light change; the object, its size and its silhouette
// do not. The model is made by the kit (src/assets/models.ts) and checked against its pinned SHA-256 on load.
import type React from 'react';
import {AbsoluteFill, Sequence, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {useModel, assetManifest} from '../../../shared/assets/useModel.ts';
import {type CameraMove, fovFromFocalLength} from '../../../shared/camera/camera.ts';
import {ShotCamera} from '../../../shared/camera/Camera.tsx';
import {hexToLinear} from '../../../shared/looks/color.ts';
import {rig} from '../../../shared/looks/lighting.ts';
import {Lighting} from '../../../shared/looks/Lighting.tsx';
import {material} from '../../../shared/looks/materials.ts';
import {FinalPass} from '../../../shared/post/FinalPass.tsx';
import manifestJson from '../assets.json';
import {Caption, Fade, Stage, Tag} from './lib.tsx';

const MANIFEST = assetManifest(manifestJson);
const AMPHORA = {id: 'amphora', revision: 1} as const;
const SOIL = new THREE.Color().setRGB(...hexToLinear('#6b5844'));

/** The variants: weathered clay takes on the soil's colour and loses its sheen; clean clay is the model as made. */
function dress(mesh: THREE.Mesh, m: THREE.MeshStandardMaterial, variant: string | undefined): void {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (variant === 'weathered') {
    m.color.lerp(SOIL, 0.7);
    m.roughness = 0.97;
  }
}

const Amphora: React.FC<{variant: 'clean' | 'weathered'; position: [number, number, number]; rotation: [number, number, number]}> = ({variant, ...pose}) => {
  const object = useModel(MANIFEST, {...AMPHORA, variant}, dress);
  return object ? <primitive object={object} {...pose} /> : null;
};

/** An archaeologist's scale bar, 50 cm in 10 cm blocks, laid beside the find. */
const ScaleBar: React.FC<{position: [number, number, number]; rotationY: number}> = ({position, rotationY}) => (
  <group position={position} rotation={[0, rotationY, 0]}>
    {[0, 1, 2, 3, 4].map((i) => (
      <mesh key={i} position={[i * 0.1 + 0.05, 0.006, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.1, 0.012, 0.025]} />
        <meshStandardMaterial {...material(i % 2 ? 'paper' : 'soil', i % 2 ? {} : {color: '#33302d', roughness: 0.6})} />
      </mesh>
    ))}
  </group>
);

const Excavation: React.FC<{durationFrames: number}> = ({durationFrames}) => {
  const {width, height} = useVideoConfig();
  const move: CameraMove = {
    kind: 'dolly',
    from: {position: [1.25, 1.05, 1.9], target: [0.05, 0.05, 0], fovDegrees: fovFromFocalLength(35, width / height)},
    distance: 0.45,
    toFrame: durationFrames,
    ease: 'cubic-in-out',
  };
  return (
    <AbsoluteFill>
      <Stage background="#6b5844" shadows>
        <ShotCamera move={move} />
        <FinalPass
          grade={{toneMapping: 'neutral', exposure: 0.1, whiteBalance: 6900, contrast: 1.05, saturation: 0.9, vignette: 0.3, grain: 0.014}}
          backdrop={[{at: 0, color: '#6b5844'}]}
        />
        <Lighting rig={rig('daylight', {key: {elevation: 48, azimuth: -35, kelvin: 5000}})} shadowExtent={2.5} />
        {/* The trench floor, and its cut wall behind the find. */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[12, 12]} />
          <meshStandardMaterial {...material('soil')} />
        </mesh>
        <mesh position={[0, 0.35, -0.9]} receiveShadow castShadow>
          <boxGeometry args={[6, 0.7, 0.6]} />
          <meshStandardMaterial {...material('soil', {color: '#4a3d2e'})} />
        </mesh>
        {/* Lying on its side, a third of its body still in the ground. */}
        <Amphora variant="weathered" position={[0.48, 0.045, 0.05]} rotation={[0.08, 0.35, Math.PI / 2 - 0.05]} />
        {[
          [-0.55, 0.3],
          [0.7, -0.4],
          [-0.2, 0.55],
        ].map(([x, z]) => (
          <mesh key={`${x}`} position={[x as number, 0.02, z as number]} scale={[0.06, 0.035, 0.05]} castShadow receiveShadow>
            <dodecahedronGeometry args={[1, 0]} />
            <meshStandardMaterial {...material('river-stone')} flatShading />
          </mesh>
        ))}
        <ScaleBar position={[-0.2, 0, 0.42]} rotationY={0.3} />
      </Stage>
      <Caption text="Found on its side in the trench: a transport amphora" note="Illustrative model of the Dressel 1 type · scale bar 50 cm" from={24} />
      <Tag text="SAME ASSET · amphora r1 · weathered · 35 MM" />
      <Fade durationFrames={durationFrames} />
    </AbsoluteFill>
  );
};

const PLINTH = 0.9; // the plinth's top, metres

const Museum: React.FC<{durationFrames: number}> = ({durationFrames}) => {
  const {width, height} = useVideoConfig();
  const move: CameraMove = {
    kind: 'arc',
    from: {position: [0.8, PLINTH + 0.6, 5.6], target: [0, PLINTH + 0.47, 0], fovDegrees: fovFromFocalLength(85, width / height)},
    degrees: -14,
    toFrame: durationFrames,
    ease: 'cubic-in-out',
  };
  const steel = material('steel', {roughness: 0.4});
  // A tripod stand: a ring around the body and three legs down to the plinth, so the spike toe can stand.
  const ringY = PLINTH + 0.36;
  return (
    <AbsoluteFill>
      <Stage background="#14161a" shadows>
        <ShotCamera move={move} />
        <FinalPass
          grade={{toneMapping: 'neutral', exposure: 0, contrast: 1.08, saturation: 0.95, vignette: 0.35, grain: 0.01}}
          backdrop={[
            {at: 0, color: '#23262c'},
            {at: 1, color: '#0d0e11'},
          ]}
        />
        <Lighting rig={rig('studio', {key: {elevation: 40, azimuth: 35}})} target={[0, PLINTH + 0.4, 0]} shadowExtent={2} />
        <mesh position={[0, PLINTH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.6, PLINTH, 0.6]} />
          <meshStandardMaterial {...material('concrete', {color: '#4b4a46', roughness: 0.8})} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[20, 20]} />
          <meshStandardMaterial {...material('concrete', {color: '#2a2927'})} />
        </mesh>
        <Amphora variant="clean" position={[0, PLINTH + 0.002, 0]} rotation={[0, 0.6, 0]} />
        <mesh position={[0, ringY, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[0.135, 0.006, 8, 48]} />
          <meshStandardMaterial {...steel} />
        </mesh>
        {[0, 1, 2].map((i) => {
          const a = (i / 3) * Math.PI * 2 + 0.3;
          const top = new THREE.Vector3(Math.cos(a) * 0.135, ringY, Math.sin(a) * 0.135);
          const foot = new THREE.Vector3(Math.cos(a) * 0.2, PLINTH, Math.sin(a) * 0.2);
          const mid = top.clone().add(foot).multiplyScalar(0.5);
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(foot).normalize());
          return (
            <mesh key={i} position={mid} quaternion={q} castShadow>
              <cylinderGeometry args={[0.005, 0.005, top.distanceTo(foot), 6]} />
              <meshStandardMaterial {...steel} />
            </mesh>
          );
        })}
      </Stage>
      <Caption text="Conserved, the same amphora stands in its museum case" note="Illustrative model of the Dressel 1 type · about 1 m tall" from={24} />
      <Tag text="SAME ASSET · amphora r1 · clean · 85 MM" />
      <Fade durationFrames={durationFrames} />
    </AbsoluteFill>
  );
};

/** Two shots of 5 s each. */
export const Continuity: React.FC<{shot: number}> = ({shot}) => (
  <AbsoluteFill style={{background: '#000'}}>
    <Sequence name="excavation" durationInFrames={shot}>
      <Excavation durationFrames={shot} />
    </Sequence>
    <Sequence name="museum" from={shot} durationInFrames={shot}>
      <Museum durationFrames={shot} />
    </Sequence>
  </AbsoluteFill>
);
