import React,{useMemo,useEffect,useState,useLayoutEffect} from 'react';
import {useCurrentFrame,useVideoConfig,staticFile,delayRender,continueRender,Img,AbsoluteFill} from 'remotion';
import gsap from 'gsap';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import '@fontsource-variable/eb-garamond/index.css';
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/montserrat/index.css';
import {SUBS,subTop} from './subs';
export const SERIF="'EB Garamond Variable',serif", SANS="'Inter Variable',sans-serif";
export const INK='#f4efe4', DIM='rgba(244,239,228,.72)', GOLD='#FFCB5C';
export const W=1080,H=1920;
const fh=delayRender('fonts');
Promise.all(['500 80px "EB Garamond Variable"','italic 500 80px "EB Garamond Variable"','600 80px "EB Garamond Variable"','500 30px "Inter Variable"','800 60px "Montserrat Variable"'].map(f=>document.fonts.load(f,'19Aaz'))).then(()=>continueRender(fh));
export const fontsReady=()=>Promise.all(['500 80px "EB Garamond Variable"','italic 500 80px "EB Garamond Variable"','500 30px "Inter Variable"'].map(f=>document.fonts.load(f,'19Aaz')));

/* GSAP drives every value; Remotion's frame number is the only clock */
export function useGsap<T extends Record<string,number>>(init:T,build:(tl:gsap.core.Timeline,s:T)=>void):T{
  const f=useCurrentFrame();const {fps}=useVideoConfig();
  const r=useMemo(()=>{const s={...init};const tl=gsap.timeline({paused:true});build(tl,s);tl.progress(1).progress(0);return {s,tl}},[]);
  r.tl.seek(f/fps);return {...r.s};
}
const cache:Record<string,Promise<any>>={};
export function useLoaded<T>(key:string,load:()=>Promise<T>):T|null{
  const [v,setV]=useState<T|null>(null);const [h]=useState(()=>delayRender(key,{timeoutInMilliseconds:110000}));
  useEffect(()=>{(cache[key]??=load()).then((x:T)=>{setV(x);requestAnimationFrame(()=>continueRender(h))})},[]);
  return v;
}
export const tex=(n:string)=>new THREE.TextureLoader().loadAsync(staticFile(n)).then(t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.generateMipmaps=true;return t});

export type CamP={x:number,y:number,z:number,lx?:number,ly?:number,lz?:number,fov?:number};
export function Cam({x,y,z,lx=0,ly=0,lz=0,fov=40}:CamP){
  const {camera,size}=useThree();
  useLayoutEffect(()=>{const c=camera as THREE.PerspectiveCamera;c.fov=fov;c.near=.02;c.far=600;c.aspect=size.width/size.height;c.position.set(x,y,z);c.up.set(0,1,0);c.lookAt(lx,ly,lz);c.zoom=1;c.clearViewOffset();c.updateProjectionMatrix();});
  return null;
}
/* where a point in the 3D scene lands on the 1080x1920 frame, for labels drawn in HTML */
const PC=new THREE.PerspectiveCamera();
export const project=(c:CamP,p:THREE.Vector3|[number,number,number])=>{
  PC.fov=c.fov??40;PC.aspect=W/H;PC.near=.02;PC.far=600;PC.position.set(c.x,c.y,c.z);PC.up.set(0,1,0);PC.lookAt(c.lx??0,c.ly??0,c.lz??0);PC.updateMatrixWorld();PC.updateProjectionMatrix();
  const v=(Array.isArray(p)?new THREE.Vector3(...p):p.clone()).project(PC);return [(v.x+1)/2*W,(1-v.y)/2*H] as [number,number];
};
export const clamp=(v:number,a=0,b=1)=>Math.min(b,Math.max(a,v));
export const Rise:React.FC<{p:number;children:any;style?:any}>=({p,children,style})=>
  <div style={style}><div style={{overflow:'hidden',padding:'14px 12px 60px',margin:'-14px -12px -60px'}}><div style={{transform:`translateY(calc(${(1-p)*100}% + ${(1-p)*80}px))`}}>{children}</div></div></div>;
export const Credit:React.FC<{o?:number;children:any;top?:number}>=({o=1,children,top=1222})=>
  <div style={{position:'absolute',left:80,top,fontFamily:SANS,fontSize:22,textShadow:'0 1px 8px #000',color:'rgba(244,239,228,.72)',opacity:o}}>{children}</div>;
export const Grain=()=>{const f=useCurrentFrame();return <AbsoluteFill style={{mixBlendMode:'overlay',opacity:.14,backgroundImage:`url(${staticFile('grain.png')})`,backgroundPosition:`${(f*397)%960}px ${(f*211)%540}px`}}><Img src={staticFile('grain.png')} style={{display:'none'}}/></AbsoluteFill>};

/* subtitles: one line, the spoken word in gold, inside the Shorts safe box */
export const Subs=()=>{const t=useCurrentFrame()/30;const c=SUBS.find(q=>t>=q.a&&t<q.b);if(!c)return null;const u=clamp((t-c.a)/.1);let on=0;c.w.forEach((w,i)=>{if(t>=w.t-.03)on=i});
  return <div style={{position:'absolute',left:60,width:960,top:subTop(t),textAlign:'center',whiteSpace:'nowrap',fontFamily:"'Montserrat Variable',sans-serif",fontWeight:800,fontSize:62,lineHeight:'80px',letterSpacing:'-.01em',transform:`scale(${.94+.06*u})`,opacity:u,WebkitTextStroke:'12px rgba(3,8,14,.92)',paintOrder:'stroke fill',textShadow:'0 4px 18px rgba(0,0,0,.6)'} as any}>{c.w.map((w,i)=><span key={i} style={{color:i===on?GOLD:'#fff'}}>{w.s}{i<c.w.length-1?' ':''}</span>)}</div>};
