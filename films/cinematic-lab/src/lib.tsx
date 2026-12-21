// Small pieces shared by the lab's shots: the 3D stage, fonts, captions and labels that follow a point of the scene.
import '@fontsource-variable/eb-garamond/index.css';
import '@fontsource-variable/inter/index.css';
import type {ThreeElements} from '@react-three/fiber';
import {ThreeCanvas} from '@remotion/three';
import type React from 'react';
import {createContext, useContext} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {type CameraMove, evaluateMove, projectToScreen, type Vec3} from '../../../shared/camera/camera.ts';
import {waitForFonts} from '../../../shared/remotion.ts';
import {clamp} from '../../../shared/timing.ts';

/**
 * Whether the shots are drawn plain, as before looks existed (the "film-plain" composition), or with their lighting
 * rig, materials and grade (shared/looks). Read it outside the ThreeCanvas: React context does not cross into it.
 */
export const PlainLook = createContext(false);
export const usePlain = () => useContext(PlainLook);

/** A surface: the plain shot's material as it was, or the look's (shared/looks/materials.ts) with any extra settings. */
export function surface(plain: boolean, before: ThreeElements['meshStandardMaterial'], after: ThreeElements['meshStandardMaterial']): React.ReactElement {
  return plain ? <meshStandardMaterial {...before} /> : <meshStandardMaterial {...after} />;
}

export const SERIF = "'EB Garamond Variable',serif";
export const SANS = "'Inter Variable',sans-serif";

waitForFonts(['500 80px "EB Garamond Variable"', '500 30px "Inter Variable"'], 'Aa19İığş');

/** The 3D canvas of a shot. `orthographic` makes its camera orthographic, for poses with a viewHeight (shared/camera). */
export const Stage: React.FC<{children: React.ReactNode; background: string; shadows?: boolean; orthographic?: boolean}> = ({
  children,
  background,
  shadows = false,
  orthographic = false,
}) => {
  const {width, height} = useVideoConfig();
  return (
    <AbsoluteFill style={{background}}>
      <ThreeCanvas width={width} height={height} flat shadows={shadows} orthographic={orthographic} gl={{antialias: true}}>
        {children}
      </ThreeCanvas>
    </AbsoluteFill>
  );
};

/**
 * Colours a ground mesh by position (vertex colours, for a material with vertexColors), so slopes, patches and wet
 * edges read as surface instead of one flat colour. `pick` returns a blend between the given colours, 0 to 1.
 */
export function tint(g: THREE.BufferGeometry, colors: readonly string[], pick: (x: number, y: number, z: number) => number): void {
  const palette = colors.map((c) => new THREE.Color(c));
  const p = g.attributes.position as THREE.BufferAttribute;
  const out = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, pick(p.getX(i), p.getY(i), p.getZ(i)))) * (palette.length - 1);
    const k = Math.min(palette.length - 2, Math.floor(t));
    c.lerpColors(palette[k] as THREE.Color, palette[k + 1] as THREE.Color, t - k);
    out.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
}

/** Fades the shot in from black and out to black over `frames` at each end. */
export const Fade: React.FC<{durationFrames: number; frames?: number}> = ({durationFrames, frames = 10}) => {
  const f = useCurrentFrame();
  const o = Math.max(clamp(1 - f / frames), clamp((f - (durationFrames - frames)) / frames));
  return <AbsoluteFill style={{background: '#000', opacity: o}} />;
};

/** Text colours: light ink for dark pictures (the default), dark ink for light ones. */
type Ink = 'light' | 'dark';
const INK: Record<Ink, {color: string; shadow: string}> = {
  light: {color: '#f6f1e6', shadow: '0 2px 14px rgba(0,0,0,0.55)'},
  dark: {color: '#1d2126', shadow: '0 1px 12px rgba(255,255,255,0.6)'},
};

/** The sentence the shot illustrates, and an optional line under it (sources, reconstruction notes). */
export const Caption: React.FC<{text: string; note?: string; from?: number; ink?: Ink}> = ({text, note, from = 12, ink = 'light'}) => {
  const f = useCurrentFrame();
  const a = clamp((f - from) / 18);
  return (
    <AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 70}}>
      <div style={{opacity: a, transform: `translateY(${(1 - a) * 16}px)`, textAlign: 'center', color: INK[ink].color, textShadow: INK[ink].shadow}}>
        <div style={{fontFamily: SERIF, fontSize: 58, fontWeight: 500}}>{text}</div>
        {note ? <div style={{fontFamily: SANS, fontSize: 24, letterSpacing: 1, opacity: 0.8, marginTop: 10}}>{note}</div> : null}
      </div>
    </AbsoluteFill>
  );
};

/** The camera grammar of the shot, in a corner: this is a test film, so the reviewer sees what each shot is testing. */
export const Tag: React.FC<{text: string; ink?: Ink}> = ({text, ink = 'light'}) => (
  <div style={{position: 'absolute', top: 48, right: 56, fontFamily: SANS, fontSize: 22, letterSpacing: 3, color: INK[ink].color, opacity: 0.75}}>{text}</div>
);

/**
 * A label pinned to a point of the scene. Its place comes from the same camera move as the picture (projectToScreen),
 * so it stays on its object while the camera moves. It is hidden when the point leaves the picture. It fades in from
 * frame `from` and, when `to` is given, out before frame `to`.
 */
export const Label: React.FC<{
  move: CameraMove;
  at: Vec3;
  children: React.ReactNode;
  from?: number;
  to?: number;
  /** Where the box sits: above the point (default), or out to its left or right, for callouts around a diagram. */
  side?: 'up' | 'left' | 'right';
  /** The leader line's length in pixels. */
  reach?: number;
}> = ({move, at, children, from = 20, to, side = 'up', reach = 28}) => {
  const f = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const s = projectToScreen(evaluateMove(move, f), at, width / height);
  if (!s.visible) return null;
  const a = clamp((f - from) / 15) * (to === undefined ? 1 : clamp((to - f) / 15));
  const box = (
    <div
      style={{
        fontFamily: SANS,
        fontSize: 30,
        fontWeight: 500,
        color: '#f6f1e6',
        padding: '8px 16px',
        background: 'rgba(14,16,20,0.72)',
        borderRadius: 4,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </div>
  );
  if (side === 'up')
    return (
      <div style={{position: 'absolute', left: s.x * width, top: s.y * height, transform: 'translate(-50%, -100%)', opacity: a}}>
        {box}
        <div style={{width: 2, height: reach, background: '#f6f1e6', margin: '0 auto', opacity: 0.8}} />
      </div>
    );
  const leader = <div style={{width: reach, height: 2, background: '#f6f1e6', opacity: 0.8}} />;
  return (
    <div
      style={{
        position: 'absolute',
        left: s.x * width,
        top: s.y * height,
        transform: side === 'left' ? 'translate(-100%, -50%)' : 'translate(0, -50%)',
        display: 'flex',
        alignItems: 'center',
        opacity: a,
      }}
    >
      {side === 'left' ? (
        <>
          {box}
          {leader}
        </>
      ) : (
        <>
          {leader}
          {box}
        </>
      )}
    </div>
  );
};
