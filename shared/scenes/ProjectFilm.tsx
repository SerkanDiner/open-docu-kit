// The composition that draws a compiled project timeline. Node compiles and checks the project file and
// passes the result as the composition's props; this file never reads the project file itself.
import '@fontsource-variable/eb-garamond/index.css';
import '@fontsource-variable/inter/index.css';
import type React from 'react';
import {AbsoluteFill, Composition, Sequence, useCurrentFrame} from 'remotion';
import {waitForFonts} from '../remotion.ts';
import {clamp} from '../timing.ts';
import {ImageCaption, type SceneComponent, Stat, TextOverlay, Title} from './components.tsx';
import type {CompiledScene, CompiledTimeline, ProjectProps} from './contract.ts';

/** Scene components by type name. A project adds its own with projectRoot({type: Component}). */
export type SceneComponents = Record<string, SceneComponent<never>>;

const BUILT_IN: SceneComponents = {title: Title, 'image-caption': ImageCaption, stat: Stat};
const OVERLAYS: SceneComponents = {text: TextOverlay};

/** Fades a scene in over its transition frames (a crossfade over the scene below it). */
const FadeIn: React.FC<{frames: number; children: React.ReactNode}> = ({frames, children}) => {
  const f = useCurrentFrame();
  return <AbsoluteFill style={{opacity: frames > 0 ? clamp((f + 1) / (frames + 1)) : 1}}>{children}</AbsoluteFill>;
};

function sceneElement(
  components: SceneComponents,
  s: CompiledScene | (CompiledTimeline['overlays'][number] & {transitionInFrames?: number}),
  timeline: CompiledTimeline,
) {
  const C = components[s.type] as SceneComponent<Record<string, unknown>> | undefined;
  if (!C) throw new Error(`No component is registered for the type "${s.type}" (scene or overlay "${s.id}").`);
  return <C props={s.props} theme={timeline.theme} durationFrames={s.endFrame - s.startFrame} startFrame={s.startFrame} timeline={timeline} />;
}

export function makeProjectFilm(custom: SceneComponents = {}): React.FC<ProjectProps> {
  const scenes = {...BUILT_IN, ...custom};
  return ({timeline}) => {
    if (timeline?.schemaVersion !== 1)
      throw new Error('The project composition needs a compiled timeline (schemaVersion 1). Render it with: pnpm project render');
    return (
      <AbsoluteFill style={{background: timeline.theme.background}}>
        {timeline.scenes.map((s) => (
          <Sequence key={s.id} from={s.startFrame} durationInFrames={s.endFrame - s.startFrame} name={s.id}>
            <FadeIn frames={s.transitionInFrames}>{sceneElement(scenes, s, timeline)}</FadeIn>
          </Sequence>
        ))}
        {timeline.overlays.map((o) => (
          <Sequence key={o.id} from={o.startFrame} durationInFrames={o.endFrame - o.startFrame} name={o.id}>
            {sceneElement(OVERLAYS, o, timeline)}
          </Sequence>
        ))}
      </AbsoluteFill>
    );
  };
}

/** Shown when the composition is opened without a compiled project (pnpm render FILM list, Remotion Studio). */
export const PLACEHOLDER_TIMELINE: CompiledTimeline = {
  schemaVersion: 1,
  id: 'placeholder',
  width: 1920,
  height: 1080,
  fps: 30,
  totalFrames: 90,
  theme: {background: '#121212', textColor: '#ffffff', accentColor: '#e0b050', font: 'sans'},
  scenes: [
    {
      id: 'hint',
      type: 'title',
      props: {title: 'Project film', subtitle: 'Render it with: pnpm project render <project.json>'},
      startFrame: 0,
      endFrame: 90,
      transitionInFrames: 0,
      renderScope: 'isolated',
    },
  ],
  overlays: [],
  audio: [],
  images: {},
};

/**
 * The root component with the composition "project", for registerRoot() in a project's entry file. Its
 * size, frame rate and length come from the compiled timeline it is given, so the timeline is computed in
 * one place only (Node).
 */
export function projectRoot(custom: SceneComponents = {}): React.FC {
  waitForFonts(['600 80px "Inter Variable"', '500 40px "EB Garamond Variable"'], 'Aa19İığş');
  const ProjectFilm = makeProjectFilm(custom);
  return () => (
    <Composition
      id="project"
      component={ProjectFilm}
      defaultProps={{timeline: PLACEHOLDER_TIMELINE}}
      calculateMetadata={({props}: {props: ProjectProps}) => ({
        durationInFrames: props.timeline.totalFrames,
        fps: props.timeline.fps,
        width: props.timeline.width,
        height: props.timeline.height,
      })}
    />
  );
}
