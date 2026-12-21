import React, {useMemo} from 'react';
import {AbsoluteFill, random, useCurrentFrame, useVideoConfig} from 'remotion';
import * as THREE from 'three';
import {Cam, INK, Rise, SANS, SERIF, Stage, useGsap} from './lib';

const height = (x: number, z: number) =>
  Math.sin(x * 0.16 + z * 0.09) * 1.1 + Math.sin(x * 0.07 - z * 0.21 + 2) * 0.9 + Math.sin(x * 0.45 + z * 0.3) * 0.12;

const Dunes = ({color}: {color: string}) => {
  const g = useMemo(() => {
    const p = new THREE.PlaneGeometry(140, 140, 240, 240);
    p.rotateX(-Math.PI / 2);
    const a = p.attributes.position;
    for (let i = 0; i < a.count; i++) a.setY(i, height(a.getX(i), a.getZ(i)));
    p.computeVertexNormals();
    return p;
  }, []);
  return <mesh geometry={g}><meshStandardMaterial color={color} roughness={1} /></mesh>;
};

const Stars = () => {
  const g = useMemo(() => {
    const p = new Float32Array(1400 * 3);
    for (let i = 0; i < 1400; i++) {
      const a = random('a' + i) * Math.PI * 2, h = 0.04 + random('h' + i) * 0.96, r = Math.sqrt(1 - h * h);
      p.set([Math.cos(a) * r * 180, h * 180, Math.sin(a) * r * 180], i * 3);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(p, 3));
  }, []);
  return <points geometry={g}><pointsMaterial color="#fff" size={2.2} sizeAttenuation={false} /></points>;
};

/** Sentence 1: "Every film starts with one true sentence." */
export const Night: React.FC = () => {
  const s = useGsap({x: -4, y: 3.6, z: 22, moon: 0, title: 0, sub: 0, black: 1}, (tl, s) => {
    tl.to(s, {black: 0, duration: 0.8}, 0)
      .to(s, {x: 3, y: 2.9, z: 15, duration: 4.3, ease: 'sine.inOut'}, 0)
      .to(s, {moon: 1, duration: 4, ease: 'power2.out'}, 0)
      .to(s, {title: 1, duration: 1.1, ease: 'power3.out'}, 0.7)
      .to(s, {sub: 1, duration: 1, ease: 'power3.out'}, 1.2)
      .to(s, {black: 1, duration: 0.4}, 3.8);
  });
  return (
    <AbsoluteFill>
      <Stage background="linear-gradient(#050a1c,#1a2a50 62%,#4b4a63)">
        <Cam x={s.x} y={s.y} z={s.z} ly={4} />
        <hemisphereLight args={['#6f8fd0', '#1a1420', 0.9]} />
        <directionalLight position={[20, 22, -30]} intensity={2.4} color="#c9d8ff" />
        <Stars />
        <mesh position={[-34, 9 + s.moon * 5, -60]}><circleGeometry args={[3.2, 64]} /><meshBasicMaterial color="#f5efdc" /></mesh>
        <Dunes color="#8b6f58" />
      </Stage>
      <AbsoluteFill style={{alignItems: 'center', paddingTop: 210, color: INK}}>
        <Rise p={s.title}><div style={{fontFamily: SERIF, fontSize: 150, fontWeight: 500, lineHeight: 1.15}}>One true sentence</div></Rise>
        <Rise p={s.sub}><div style={{fontFamily: SANS, fontSize: 36, letterSpacing: 6, opacity: 0.8}}>AND ONE PICTURE THAT PROVES IT</div></Rise>
      </AbsoluteFill>
      <AbsoluteFill style={{background: '#000', opacity: s.black}} />
    </AbsoluteFill>
  );
};

/** Sentence 2: "Then a hundred small decisions build the rest." */
export const Build: React.FC = () => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const s = useGsap({a: -0.7, r: 17, black: 1}, (tl, s) => {
    tl.to(s, {black: 0, duration: 0.4}, 0).to(s, {a: 0.35, r: 13, duration: 4, ease: 'sine.inOut'}, 0).to(s, {black: 1, duration: 0.6}, 3.4);
  });
  return (
    <AbsoluteFill>
      <Stage background="radial-gradient(circle at 50% 40%,#4a2c17,#120a06 75%)">
        <Cam x={Math.sin(s.a) * s.r} y={7} z={Math.cos(s.a) * s.r} ly={1.6} />
        <hemisphereLight args={['#ffd9a0', '#2a1408', 0.9]} />
        <directionalLight position={[8, 14, 6]} intensity={2.6} color="#ffe0b0" />
        {Array.from({length: 100}, (_, i) => {
          const c = i % 10, r = Math.floor(i / 10), start = 0.2 + random('s' + i) * 1.7;
          const k = Math.min(1, Math.max(0, (t - start) / 0.7)), e = 1 - Math.pow(1 - k, 3);
          const h = 0.4 + 3.2 * Math.exp(-((c - 4.5) ** 2 + (r - 4.5) ** 2) / 11) + random('h' + i) * 0.5;
          return <mesh key={i} position={[(c - 4.5) * 1.05, h / 2 + (1 - e) * 7, (r - 4.5) * 1.05]} scale={[1, h, 1]} visible={k > 0}><boxGeometry args={[0.96, 1, 0.96]} /><meshStandardMaterial color={['#d9a35c', '#c58a45', '#e6bd7c'][i % 3]} roughness={0.8} /></mesh>;
        })}
        <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[30, 64]} /><meshStandardMaterial color="#3a2415" roughness={1} /></mesh>
      </Stage>
      <AbsoluteFill style={{background: '#000', opacity: s.black}} />
    </AbsoluteFill>
  );
};
