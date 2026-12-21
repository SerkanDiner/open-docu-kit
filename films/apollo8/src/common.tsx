import React,{useMemo} from 'react';
import {useVideoConfig,random,AbsoluteFill} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import * as THREE from 'three';
import {Rise,SERIF,SANS,INK,DIM} from './lib';

const gl={antialias:true,toneMapping:THREE.NoToneMapping} as any;
export const T3:React.FC<{children:any;shadows?:boolean}>=({children,shadows})=>{const {width,height}=useVideoConfig();return <ThreeCanvas width={width} height={height} gl={gl} shadows={shadows} dpr={1}>{children}</ThreeCanvas>};
export const Big:React.FC<any>=({children,size=150,style})=><div style={{fontFamily:SERIF,fontWeight:500,fontSize:size,lineHeight:1,letterSpacing:'-.02em',color:INK,fontVariantNumeric:'lining-nums',...style}}>{children}</div>;
export const Sub:React.FC<any>=({children,size=36,style})=><div style={{fontFamily:SANS,fontWeight:450,fontSize:size,lineHeight:1.38,color:DIM,...style}}>{children}</div>;
export const E4={duration:1,ease:'power4.out'} as any;

/* title block, top left: a title, a date, one fact */
export const Head:React.FC<any>=({p,q=0,r=0,title,date,fact,size=120,o=1,top=270})=><div style={{position:'absolute',left:80,top,width:880,opacity:o,textShadow:'0 2px 24px rgba(0,0,0,.65)'}}>
  <Rise p={p}><Big size={size}>{title}</Big></Rise>{date&&<Rise p={q} style={{marginTop:12}}><Big size={56}>{date}</Big></Rise>}
  {fact&&<Rise p={r} style={{marginTop:22}}><Sub size={40} style={{color:INK}}>{fact}</Sub></Rise>}</div>;

/* a short label with a thin line to the thing it names */
export const Tag:React.FC<{at:[number,number];to:[number,number];text:any;o:number;size?:number;align?:'left'|'right';gold?:boolean}>=({at,to,text,o,size=40,align='left',gold})=>{
  const dx=at[0]-to[0],dy=at[1]-to[1],len=Math.hypot(dx,dy),ang=Math.atan2(dy,dx);
  return <><div style={{position:'absolute',left:to[0],top:to[1]-1.5,width:len*Math.min(1,o*1.6),height:3,background:gold?'#FFCB5C':INK,transformOrigin:'0 50%',transform:`rotate(${ang}rad)`,opacity:o>0?1:0,boxShadow:'0 0 10px rgba(0,0,0,.6)'}}/>
   <div style={{position:'absolute',left:to[0]-9,top:to[1]-9,width:18,height:18,borderRadius:9,border:`3px solid ${gold?'#FFCB5C':INK}`,opacity:o,transform:`scale(${.5+.5*o})`}}/>
   <div style={{position:'absolute',left:align==='left'?at[0]+14:undefined,right:align==='right'?1080-at[0]+14:undefined,top:at[1]-size*.68,whiteSpace:'nowrap',fontFamily:SANS,fontWeight:600,fontSize:size,color:gold?'#FFCB5C':INK,opacity:o,textShadow:'0 2px 14px rgba(0,0,0,.95)'}}>{text}</div></>};

/* stars on a big sphere around the camera, so every camera angle has a sky */
export const Stars:React.FC<{o?:number;n?:number;r?:number;size?:number;seed?:string}>=({o=1,n=2200,r=260,size=2.4,seed='st'})=>{
  const g=useMemo(()=>{const p=new Float32Array(n*3),c=new Float32Array(n*3);for(let i=0;i<n;i++){const u=random(seed+'u'+i)*2-1,a=random(seed+'a'+i)*6.283,s=Math.sqrt(1-u*u);p.set([Math.cos(a)*s*r,u*r,Math.sin(a)*s*r],i*3);const b=.25+.75*Math.pow(random(seed+'b'+i),3),w=random(seed+'w'+i);c.set([b*(.85+.15*w),b*.92,b*(1.05-.15*w)],i*3)}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('color',new THREE.BufferAttribute(c,3));return g},[]);
  return <points geometry={g} renderOrder={-1}><pointsMaterial vertexColors size={size} sizeAttenuation={false} transparent opacity={o} depthWrite={false}/></points>};

export const Fade:React.FC<{o:number;c?:string}>=({o,c='#000'})=><AbsoluteFill style={{background:c,opacity:1-o}}/>;
export const Vig:React.FC<{a?:number}>=({a=.6})=><AbsoluteFill style={{background:`radial-gradient(ellipse at 50% 45%,transparent 45%,rgba(0,0,0,${a}) 100%)`}}/>;

export const NOISE=`float hh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hh(i),hh(i+vec3(1,0,0)),f.x),mix(hh(i+vec3(0,1,0)),hh(i+vec3(1,1,0)),f.x),f.y),mix(mix(hh(i+vec3(0,0,1)),hh(i+vec3(1,0,1)),f.x),mix(hh(i+vec3(0,1,1)),hh(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}`;
