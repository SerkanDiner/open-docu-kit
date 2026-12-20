import React,{useMemo,useEffect,useState,useLayoutEffect} from 'react';
import {useCurrentFrame,useVideoConfig,staticFile,delayRender,continueRender,Img,AbsoluteFill} from 'remotion';
import gsap from 'gsap';
import * as THREE from 'three';
import {useThree} from '@react-three/fiber';
import '@fontsource-variable/eb-garamond/index.css';
import '@fontsource-variable/inter/index.css';
import '@fontsource-variable/montserrat/index.css';
import {SUBS} from './subs';
export const SERIF="'EB Garamond Variable',serif", SANS="'Inter Variable',sans-serif";
export const INK='#f4efe4', DIM='rgba(244,239,228,.72)';
export const STRIPES=['#5fb648','#f9b927','#f37c20','#df3a3d','#963d97','#1a9edc'];
const fh=delayRender('fonts');
Promise.all(['500 80px "EB Garamond Variable"','600 80px "EB Garamond Variable"','500 30px "Inter Variable"','800 60px "Montserrat Variable"'].map(f=>document.fonts.load(f,'19İığşü6$'))).then(()=>continueRender(fh));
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
export function Cam({x,y,z,lx=0,ly=0,lz=0,fov=35,roll=0,upz=false,k=1,sh=0}:any){
  const {camera,size}=useThree();
  useLayoutEffect(()=>{const c=camera as THREE.PerspectiveCamera;c.fov=fov;c.near=.02;c.far=400;c.aspect=size.width/size.height;c.position.set(x,y,z);upz?c.up.set(0,0,1):c.up.set(Math.sin(roll),Math.cos(roll),0);c.lookAt(lx,ly,lz);c.zoom=k;c.setViewOffset(size.width,size.height,0,sh,size.width,size.height);c.updateProjectionMatrix();});
  return null;
}
export const clamp=(v:number,a=0,b=1)=>Math.min(b,Math.max(a,v));
export const Rise:React.FC<{p:number;children:any;style?:any}>=({p,children,style})=>
  <div style={style}><div style={{overflow:'hidden',padding:'14px 12px 60px',margin:'-14px -12px -60px'}}><div style={{transform:`translateY(calc(${(1-p)*100}% + ${(1-p)*80}px))`}}>{children}</div></div></div>;
export const Credit:React.FC<{o?:number;children:any}>=({o=1,children})=>
  <div style={{position:'absolute',left:80,top:1220,fontFamily:SANS,fontSize:21,textShadow:'0 1px 8px #000',color:'rgba(244,239,228,.72)',opacity:o}}>{children}</div>;
export const Grain=()=>{const f=useCurrentFrame();return <AbsoluteFill style={{mixBlendMode:'overlay',opacity:.16,backgroundImage:`url(${staticFile('grain.png')})`,backgroundPosition:`${(f*397)%960}px ${(f*211)%540}px`}}><Img src={staticFile('grain.png')} style={{display:'none'}}/></AbsoluteFill>};
/* 5x7 pixel digits shared by both CRT screens, so the 1977→1984 cut matches */
const G:Record<string,string[]>={0:['01110','10001','10011','10101','11001','10001','01110'],1:['00100','01100','00100','00100','00100','00100','01110'],2:['01110','10001','00001','00110','01000','10000','11111'],3:['11111','00010','00100','00010','00001','10001','01110'],4:['00010','00110','01010','10010','11111','00010','00010'],5:['11111','10000','11110','00001','00001','10001','01110'],6:['00110','01000','10000','11110','10001','10001','01110'],7:['11111','00001','00010','00100','01000','01000','01000'],8:['01110','10001','10001','01110','10001','10001','01110'],9:['01110','10001','10001','01111','00001','00010','01100']};
export function drawScreen(c:CanvasRenderingContext2D,W:number,H:number,year:number,t:number,mode:'color'|'bw',on:number){
  c.fillStyle=mode==='bw'?'#e9eef0':'#0a0c10';c.fillRect(0,0,W,H);
  const cols=40,px=W/cols,rows=Math.ceil(H/px);const s=String(year);const ox=(cols-23)/2,oy=Math.round((rows-7)/2);
  if(mode==='color'){for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){const inY=y>=oy-2&&y<oy+9;if(inY)continue;const k=Math.floor(x/4+y*.5+t*5);const v=Math.sin(x*.5+y*.9+t*2.2);if(v>-.2){c.fillStyle=['#dd2244','#ff7711','#eebb22','#22bb33','#2299ee','#9944dd'][((k%6)+6)%6];c.globalAlpha=.55+.45*v;c.fillRect(x*px,y*px,px+.5,px+.5)}}c.globalAlpha=1;}
  [...s].forEach((d,i)=>G[d].forEach((r,y)=>[...r].forEach((b,x)=>{if(b==='1'){c.fillStyle=mode==='bw'?'#14161a':'#fff';c.fillRect((ox+i*6+x)*px,(oy+y)*px,px+.5,px+.5)}})));
  c.fillStyle='rgba(0,0,0,.13)';for(let y=0;y<H;y+=6)c.fillRect(0,y,W,2);
  const g=c.createRadialGradient(W/2,H/2,H*.25,W/2,H/2,W*.68);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.5)');c.fillStyle=g;c.fillRect(0,0,W,H);
  if(on<1){c.fillStyle='#000';const h=H*on/2;c.fillRect(0,0,W,H/2-h);c.fillRect(0,H/2+h,W,H/2-h+1);}
}

/* subtitles: one line, the spoken word in gold, always inside the Shorts safe box */
export const Subs=()=>{const t=useCurrentFrame()/30;const c=SUBS.find(q=>t>=q.a&&t<q.b);if(!c)return null;const u=clamp((t-c.a)/.1);let on=0;c.w.forEach((w,i)=>{if(t>=w.t-.03)on=i});
  return <div style={{position:'absolute',left:60,width:840,top:1046,textAlign:'center',whiteSpace:'nowrap',fontFamily:"'Montserrat Variable',sans-serif",fontWeight:800,fontSize:58,lineHeight:'76px',letterSpacing:'-.01em',transform:`scale(${.94+.06*u})`,opacity:u,WebkitTextStroke:'12px rgba(3,8,14,.92)',paintOrder:'stroke fill',textShadow:'0 4px 18px rgba(0,0,0,.6)'} as any}>{c.w.map((w,i)=><span key={i} style={{color:i===on?'#FFCB5C':'#fff'}}>{w.s}{i<c.w.length-1?' ':''}</span>)}</div>};
