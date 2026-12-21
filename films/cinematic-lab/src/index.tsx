// Cinematic lab: a test film for the shared camera (shared/camera), not a showcase. Three beats from three of the
// kit's documentary domains, each with the camera grammar that serves it: locked for a technical explanation, a crane
// reveal for a historical place, a tracking truck for a natural process, then a focus pull (shared/camera/DepthOfField).
// Each beat is lit, surfaced and graded with shared/looks and the final pass (shared/post). The composition
// "film-plain" is the same film drawn as it was before looks, for before/after stills; "rack-sharp" is the
// focus-pull beat without depth of field, for comparison stills and timing. "continuity" shows one registered
// model (assets.json) in two different shots (slice 12). "styles" holds proof scenes for three style guides of the
// cinematic skill (slice 13): an exploded technical cutaway, a scientific cutaway to scale and an isometric diorama with
// an orthographic camera; docs/styles.md says which guides are shown where.
import type React from 'react';
import {AbsoluteFill, Composition, registerRoot, Sequence} from 'remotion';
import {AqueductShot} from './Aqueduct.tsx';
import {Continuity} from './Continuity.tsx';
import {EarthShot} from './Earth.tsx';
import {GearsShot} from './Gears.tsx';
import {PlainLook} from './lib.tsx';
import {RackShot} from './Rack.tsx';
import {StreamShot} from './Stream.tsx';
import {TorchShot} from './Torch.tsx';
import {ValleyShot} from './Valley.tsx';

const FPS = 30;
const SHOT = 150; // 5 s each

const SHOTS: [string, React.FC<{durationFrames: number}>][] = [
  ['gears', GearsShot],
  ['aqueduct', AqueductShot],
  ['stream', StreamShot],
  ['rack', RackShot],
];

const RackSharp: React.FC = () => <RackShot durationFrames={SHOT} sharp />;

const Film: React.FC<{plain?: boolean}> = ({plain = false}) => (
  <PlainLook.Provider value={plain}>
    <AbsoluteFill style={{background: '#000'}}>
      {SHOTS.map(([name, Shot], i) => (
        <Sequence key={name} name={name} from={i * SHOT} durationInFrames={SHOT}>
          <Shot durationFrames={SHOT} />
        </Sequence>
      ))}
    </AbsoluteFill>
  </PlainLook.Provider>
);
const FilmPlain: React.FC = () => <Film plain />;
const ContinuityFilm: React.FC = () => <Continuity shot={SHOT} />;

const STYLE_SHOT = 180; // 6 s: these shots carry labels to read
const STYLE_SHOTS: [string, React.FC<{durationFrames: number}>][] = [
  ['torch', TorchShot],
  ['earth', EarthShot],
  ['valley', ValleyShot],
];
const Styles: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    {STYLE_SHOTS.map(([name, Shot], i) => (
      <Sequence key={name} name={name} from={i * STYLE_SHOT} durationInFrames={STYLE_SHOT}>
        <Shot durationFrames={STYLE_SHOT} />
      </Sequence>
    ))}
  </AbsoluteFill>
);

registerRoot(() => (
  <>
    <Composition id="film" component={Film} width={1920} height={1080} fps={FPS} durationInFrames={SHOT * SHOTS.length} />
    <Composition id="film-plain" component={FilmPlain} width={1920} height={1080} fps={FPS} durationInFrames={SHOT * SHOTS.length} />
    <Composition id="continuity" component={ContinuityFilm} width={1920} height={1080} fps={FPS} durationInFrames={SHOT * 2} />
    <Composition id="styles" component={Styles} width={1920} height={1080} fps={FPS} durationInFrames={STYLE_SHOT * STYLE_SHOTS.length} />
    <Composition id="rack-sharp" component={RackSharp} width={1920} height={1080} fps={FPS} durationInFrames={SHOT} />
  </>
));
