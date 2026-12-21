// Cinematic lab: a test film for the shared camera (shared/camera), not a showcase. Three beats from three of the
// kit's documentary domains, each with the camera grammar that serves it: locked for a technical explanation, a crane
// reveal for a historical place, a tracking truck for a natural process, then a focus pull (shared/camera/DepthOfField).
// The composition "rack-sharp" is the focus-pull beat without depth of field, for comparison stills and timing.
import type React from 'react';
import {AbsoluteFill, Composition, registerRoot, Sequence} from 'remotion';
import {AqueductShot} from './Aqueduct.tsx';
import {GearsShot} from './Gears.tsx';
import {RackShot} from './Rack.tsx';
import {StreamShot} from './Stream.tsx';

const FPS = 30;
const SHOT = 150; // 5 s each

const SHOTS: [string, React.FC<{durationFrames: number}>][] = [
  ['gears', GearsShot],
  ['aqueduct', AqueductShot],
  ['stream', StreamShot],
  ['rack', RackShot],
];

const RackSharp: React.FC = () => <RackShot durationFrames={SHOT} sharp />;

const Film: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    {SHOTS.map(([name, Shot], i) => (
      <Sequence key={name} name={name} from={i * SHOT} durationInFrames={SHOT}>
        <Shot durationFrames={SHOT} />
      </Sequence>
    ))}
  </AbsoluteFill>
);

registerRoot(() => (
  <>
    <Composition id="film" component={Film} width={1920} height={1080} fps={FPS} durationInFrames={SHOT * SHOTS.length} />
    <Composition id="rack-sharp" component={RackSharp} width={1920} height={1080} fps={FPS} durationInFrames={SHOT} />
  </>
));
