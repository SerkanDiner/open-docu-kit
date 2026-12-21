// Nature beat with a focus pull: a locked camera crouched on the bank. The focus starts on the reeds in front of the
// lens, then pulls across the water to a leaf caught against a stone: it moves the viewer's attention without
// moving the camera. One scene unit is one metre, so the blur is that of a real 50 mm lens at f/4.
import type React from 'react';
import {AbsoluteFill, random, useCurrentFrame, useVideoConfig} from 'remotion';
import {type CameraMove, fovFromFocalLength, type Vec3} from '../../../shared/camera/camera.ts';
import {ShotCamera} from '../../../shared/camera/Camera.tsx';
import {DepthOfField} from '../../../shared/camera/DepthOfField.tsx';
import {type FocusPlan, LENSES, type Lens} from '../../../shared/camera/optics.ts';
import {material} from '../../../shared/looks/materials.ts';
import {FinalPass} from '../../../shared/post/FinalPass.tsx';
import {Caption, Fade, Stage, surface, Tag, usePlain} from './lib.tsx';
import {bank, STREAM_LOOK, StreamWorld} from './Stream.tsx';

const LENS: Lens = {...LENSES.standard, fNumber: 4};
const STONE: Vec3 = [4.6, -0.12, -0.35]; // resting on the bed (-0.3), its top 10 cm out of the water
const LEAF: Vec3 = [4.33, 0.03, -0.32]; // held against the stone's upstream side by the current
const REED_BASE: [number, number][] = [
  [3.95, 2.78],
  [3.99, 2.84],
  [3.92, 2.9],
  [4.02, 2.8],
  [3.96, 2.72],
];

/** `sharp`: the same shot without depth of field, for comparison stills and timing. */
export const RackShot: React.FC<{durationFrames: number; sharp?: boolean}> = ({durationFrames, sharp = false}) => {
  const plain = usePlain();
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const move: CameraMove = {
    kind: 'static',
    pose: {position: [4.05, 0.85, 3.65], target: [4.45, 0.02, -0.4], fovDegrees: fovFromFocalLength(LENS.focalLengthMm, width / height)},
  };
  const focus: FocusPlan = {pull: {from: {point: [3.97, 0.62, 2.8]}, to: {point: LEAF}, fromFrame: 48, toFrame: 88}};
  return (
    <AbsoluteFill>
      <Stage background="linear-gradient(#a9b98f, #6f7d55)" shadows>
        <ShotCamera move={move} />
        {plain && !sharp ? <DepthOfField lens={LENS} focus={focus} maxBlur={0.02} /> : null}
        {plain ? null : (
          <FinalPass
            depthOfField={sharp ? undefined : {lens: LENS, focus, maxBlur: 0.02}}
            grade={STREAM_LOOK.grade}
            backdrop={[...STREAM_LOOK.backdrop]}
          />
        )}
        <StreamWorld
          plain={plain}
          leaf={{position: [LEAF[0], LEAF[1] + Math.sin(f * 0.3) * 0.004, LEAF[2]], rotation: [Math.sin(f * 0.17) * 0.04, 1.2 + Math.sin(f * 0.05) * 0.05, 0]}}>
          <mesh position={STONE} scale={[0.22, 0.22, 0.18]} rotation={[0, 0.4, 0]} castShadow receiveShadow>
            <dodecahedronGeometry args={[1, 1]} />
            {surface(plain, {color: '#6d675c', roughness: 0.85, flatShading: true}, {...material('river-stone', {color: '#6d675c'}), flatShading: true})}
          </mesh>
          {REED_BASE.map(([x, z], i) => {
            const h = 0.75 + random(`rack-h${i}`) * 0.35;
            const lean = (random(`rack-l${i}`) - 0.5) * 0.3;
            return (
              <mesh key={`rack-reed${x}`} position={[x, bank(x, z) + h / 2, z]} rotation={[lean * 0.4, 0, lean]} castShadow>
                <cylinderGeometry args={[0.005, 0.014, h, 6]} />
                {surface(plain, {color: '#8a9550', roughness: 0.85}, material('foliage', {color: '#8a9550', roughness: 0.85}))}
              </mesh>
            );
          })}
        </StreamWorld>
      </Stage>
      <Caption text="Leaves caught against stones are broken down by fungi and insect larvae" from={96} />
      <Tag text={`RACK FOCUS · ${LENS.focalLengthMm} MM · f/${LENS.fNumber}`} />
      <Fade durationFrames={durationFrames} />
    </AbsoluteFill>
  );
};
