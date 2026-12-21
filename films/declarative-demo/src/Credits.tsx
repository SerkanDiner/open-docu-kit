// A custom scene: the title over a bar that shows how far through the whole film we are.
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {FONTS, type SceneComponent} from '../../../shared/scenes/components.tsx';
import type {CreditsProps} from './scene-types.ts';

export const Credits: SceneComponent<CreditsProps> = ({props, theme, startFrame, timeline}) => {
  const f = useCurrentFrame();
  const done = (startFrame + f + 1) / timeline.totalFrames;
  return (
    <AbsoluteFill style={{background: theme.background, color: theme.textColor, fontFamily: FONTS[theme.font], justifyContent: 'center', alignItems: 'center'}}>
      <div style={{fontSize: 110, fontWeight: 600}}>{props.title}</div>
      <div style={{position: 'absolute', left: '10%', right: '10%', bottom: '12%', height: 8, background: 'rgba(255,255,255,0.15)'}}>
        <div style={{width: `${done * 100}%`, height: '100%', background: theme.accentColor}} />
      </div>
    </AbsoluteFill>
  );
};
