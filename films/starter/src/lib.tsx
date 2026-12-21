import React,{useLayoutEffect} from 'react';
import {useVideoConfig,AbsoluteFill} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {useGsap,waitForFonts} from '../../../shared/remotion.ts';
import {clamp} from '../../../shared/timing.ts';
import '@fontsource-variable/eb-garamond/index.css';
import '@fontsource-variable/inter/index.css';

export const SERIF = "'EB Garamond Variable',serif";
export const SANS = "'Inter Variable',sans-serif";
export const INK = '#f4efe4';

// Wait for the fonts, otherwise the first frames are drawn with a fallback font.
waitForFonts(['500 80px "EB Garamond Variable"', '500 30px "Inter Variable"'], 'Aa19İığş');

export {clamp};

/** GSAP describes the movement, Remotion's frame number is the only clock.
 *  Every frame can therefore be drawn alone, in any order, and looks the same each time.
 *  See shared/remotion.ts. */
export {useGsap};

export function Cam({x, y, z, lx = 0, ly = 0, lz = 0, fov = 35}: {x: number; y: number; z: number; lx?: number; ly?: number; lz?: number; fov?: number}) {
  const {camera, size} = useThree();
  useLayoutEffect(() => {
    const c = camera as THREE.PerspectiveCamera;
    c.fov = fov; c.near = 0.05; c.far = 500; c.aspect = size.width / size.height;
    c.position.set(x, y, z); c.lookAt(lx, ly, lz); c.updateProjectionMatrix();
  });
  return null;
}

export const Stage: React.FC<{children: React.ReactNode; background?: string}> = ({children, background = '#05070d'}) => {
  const {width, height} = useVideoConfig();
  return <AbsoluteFill style={{background}}><ThreeCanvas width={width} height={height} flat gl={{antialias: true}}>{children}</ThreeCanvas></AbsoluteFill>;
};

/** A line of text that slides up out of nothing. p goes from 0 to 1. */
export const Rise: React.FC<{p: number; children: React.ReactNode; style?: React.CSSProperties}> = ({p, children, style}) => (
  <div style={{overflow: 'hidden', padding: '0 20px 24px', ...style}}><div style={{transform: `translateY(${(1 - p) * 115}%)`}}>{children}</div></div>
);
