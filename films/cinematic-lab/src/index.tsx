// Cinematic lab: a test film for the shared camera (shared/camera), not a showcase. Three beats from three of the
// kit's documentary domains, each with the camera grammar that serves it: locked for a technical explanation, a crane
// reveal for a historical place, a tracking truck for a natural process.
import type React from 'react';
import {AbsoluteFill, Composition, registerRoot, Sequence} from 'remotion';
import {AqueductShot} from './Aqueduct.tsx';
import {GearsShot} from './Gears.tsx';
import {StreamShot} from './Stream.tsx';

const FPS = 30;
const SHOT = 150; // 5 s each

const SHOTS: [string, React.FC<{durationFrames: number}>][] = [
  ['gears', GearsShot],
  ['aqueduct', AqueductShot],
  ['stream', StreamShot],
];

const Film: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    {SHOTS.map(([name, Shot], i) => (
      <Sequence key={name} name={name} from={i * SHOT} durationInFrames={SHOT}>
        <Shot durationFrames={SHOT} />
      </Sequence>
    ))}
  </AbsoluteFill>
);

registerRoot(() => <Composition id="film" component={Film} width={1920} height={1080} fps={FPS} durationInFrames={SHOT * SHOTS.length} />);
