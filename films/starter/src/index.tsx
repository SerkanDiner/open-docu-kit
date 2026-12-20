import React from 'react';
import {AbsoluteFill, Composition, registerRoot, Sequence} from 'remotion';
import {Build, Night} from './scenes';

const FPS = 30;
const frames = (seconds: number) => Math.round(seconds * FPS);

// The shot list: [start, length, scene]. One sentence = one scene.
const SHOTS: [number, number, React.FC][] = [
  [0, 4.2, Night],
  [4.2, 4, Build],
];

const Film: React.FC = () => (
  <AbsoluteFill style={{background: '#000'}}>
    {SHOTS.map(([at, length, Scene], i) => (
      <Sequence key={i} from={frames(at)} durationInFrames={frames(length)}><Scene /></Sequence>
    ))}
  </AbsoluteFill>
);

registerRoot(() => <Composition id="film" component={Film} width={1920} height={1080} fps={FPS} durationInFrames={frames(8.2)} />);
