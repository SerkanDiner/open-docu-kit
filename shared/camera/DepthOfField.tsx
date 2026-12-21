// Optional depth of field for a Three.js scene in a Remotion film. Put <DepthOfField> inside the ThreeCanvas, after
// the camera. Without it, everything is sharp, as before.
//
// It is the final pass (shared/post/FinalPass.tsx) with depth of field only. To grade the picture as well, use
// <FinalPass depthOfField={…} grade={…}> instead: a scene has one final pass.
//
// How a frame is drawn: the scene is rendered into a target with a depth texture. A full-screen pass then blurs each
// pixel by the thin-lens blur disc for its depth (optics.ts), gathering samples on a fixed spiral. Nothing is random
// and nothing depends on an earlier frame, so any frame can be drawn alone. HTML on top of the canvas (captions,
// labels) is never blurred: it is not part of the scene.
import type React from 'react';
import {type DepthOfFieldSettings, FinalPass} from '../post/FinalPass.tsx';

export type DepthOfFieldProps = DepthOfFieldSettings;

export const DepthOfField: React.FC<DepthOfFieldProps> = (props) => <FinalPass depthOfField={props} />;
