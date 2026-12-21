// The built-in scene and overlay components. Each draws from its local frame, its props and the theme only,
// which is what lets the engine render and cache it on its own (renderScope 'isolated' in contract.ts).
import type React from 'react';
import {AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {clamp} from '../timing.ts';
import type {CompiledTimeline, ImageCaptionProps, StatProps, TextOverlayProps, Theme, TitleProps} from './contract.ts';

/** What every scene component receives. `startFrame` and `timeline` are for timeline-dependent scenes only. */
export type SceneArgs<P> = {props: P; theme: Theme; durationFrames: number; startFrame: number; timeline: CompiledTimeline};
export type SceneComponent<P> = React.FC<SceneArgs<P>>;

export const FONTS = {sans: "'Inter Variable',sans-serif", serif: "'EB Garamond Variable',serif"} as const;

/** 0 → 1 over `frames`, starting at `from`, eased. */
const rise = (f: number, from: number, frames: number) => {
  const t = clamp((f - from) / frames);
  return 1 - (1 - t) ** 3;
};

export const Title: SceneComponent<TitleProps> = ({props, theme, durationFrames}) => {
  const f = useCurrentFrame();
  const a = rise(f, 0, 24);
  const out = clamp((durationFrames - f) / 12);
  return (
    <AbsoluteFill style={{background: theme.background, color: theme.textColor, fontFamily: FONTS[theme.font], justifyContent: 'center', alignItems: 'center'}}>
      <div style={{opacity: a * out, transform: `translateY(${(1 - a) * 40}px)`, textAlign: 'center', padding: '0 8%'}}>
        <div style={{fontSize: 120, fontWeight: 600, letterSpacing: -2, lineHeight: 1.05}}>{props.title}</div>
        <div style={{height: 6, width: 160 * a, background: theme.accentColor, margin: '36px auto'}} />
        {props.subtitle ? <div style={{fontSize: 44, opacity: rise(f, 10, 24) * 0.85}}>{props.subtitle}</div> : null}
      </div>
    </AbsoluteFill>
  );
};

export const ImageCaption: SceneComponent<ImageCaptionProps> = ({props, theme, durationFrames, timeline}) => {
  const f = useCurrentFrame();
  const src = timeline.images[props.assetId];
  if (src === undefined) throw new Error(`image-caption: the image "${props.assetId}" is not in the compiled timeline`);
  const scale = interpolate(f, [0, Math.max(1, durationFrames - 1)], [1, props.zoom], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const c = rise(f, 8, 20);
  return (
    <AbsoluteFill style={{background: theme.background}}>
      <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: props.fit, transform: `scale(${scale})`}} />
      {props.caption ? (
        <div
          style={{
            position: 'absolute',
            left: '6%',
            bottom: '9%',
            maxWidth: '70%',
            padding: '18px 28px',
            background: 'rgba(0,0,0,0.55)',
            borderLeft: `6px solid ${theme.accentColor}`,
            color: theme.textColor,
            fontFamily: FONTS[theme.font],
            fontSize: 48,
            opacity: c,
            transform: `translateX(${(1 - c) * -30}px)`,
          }}
        >
          {props.caption}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const Stat: SceneComponent<StatProps> = ({props, theme, durationFrames}) => {
  const f = useCurrentFrame();
  const t = rise(f, 0, Math.max(1, Math.round(durationFrames * 0.6)));
  const shown = (props.value * t).toFixed(props.decimals);
  return (
    <AbsoluteFill style={{background: theme.background, color: theme.textColor, fontFamily: FONTS[theme.font], justifyContent: 'center', alignItems: 'center'}}>
      <div style={{fontSize: 220, fontWeight: 700, color: theme.accentColor, fontVariantNumeric: 'tabular-nums'}}>
        {props.prefix ?? ''}
        {shown}
        {props.suffix ?? ''}
      </div>
      <div style={{fontSize: 52, marginTop: 12, opacity: rise(f, 12, 20)}}>{props.label}</div>
    </AbsoluteFill>
  );
};

export const TextOverlay: SceneComponent<TextOverlayProps> = ({props, theme, durationFrames}) => {
  const f = useCurrentFrame();
  const o = rise(f, 0, 10) * clamp((durationFrames - f) / 10);
  return (
    <AbsoluteFill style={{justifyContent: props.position === 'top' ? 'flex-start' : 'flex-end', alignItems: 'center', padding: '5% 0'}}>
      <div style={{opacity: o, padding: '12px 26px', background: 'rgba(0,0,0,0.6)', color: theme.textColor, fontFamily: FONTS[theme.font], fontSize: 38}}>
        {props.text}
      </div>
    </AbsoluteFill>
  );
};
