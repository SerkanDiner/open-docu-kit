import React from 'react';
import {useVideoConfig,random} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import * as THREE from 'three';
import {CamK,V3} from './space';

/* small shared tools for the ground scenes (launch, cabin, Mission Control, sea) */
export const rnd=(s:string)=>random('a8'+s);
export const lathe=(pts:[number,number][],n=64)=>new THREE.LatheGeometry(pts.map(([r,y])=>new THREE.Vector2(r,y)),n);
export const cnv=(w:number,h:number,draw:(x:CanvasRenderingContext2D)=>void,o:{srgb?:boolean;rep?:[number,number];wrap?:boolean}={})=>{
  const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d')!);const t=new THREE.CanvasTexture(c);
  t.colorSpace=o.srgb===false?THREE.NoColorSpace:THREE.SRGBColorSpace;t.anisotropy=8;
  if(o.wrap!==false){t.wrapS=t.wrapT=THREE.RepeatWrapping}if(o.rep)t.repeat.set(...o.rep);return t};
/* a box placed from one point to another, for beams, braces and rails */
export const beam=(a:V3,b:V3,w:number,d=w)=>{const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b);const L=A.distanceTo(B);
  const m=new THREE.Matrix4();const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),B.clone().sub(A).normalize());
  m.compose(A.clone().add(B).multiplyScalar(.5),q,new THREE.Vector3(w,L,d));return m};
/* many unit boxes drawn at once from a list of matrices */
export const Boxes:React.FC<{ms:THREE.Matrix4[];m:THREE.Material}>=({ms,m})=>{const g=React.useMemo(()=>new THREE.BoxGeometry(1,1,1),[]);
  const ref=React.useRef<THREE.InstancedMesh>(null);
  React.useLayoutEffect(()=>{const im=ref.current!;ms.forEach((x,i)=>im.setMatrixAt(i,x));im.instanceMatrix.needsUpdate=true;im.computeBoundingSphere()},[ms]);
  return <instancedMesh ref={ref} args={[g,m,ms.length]} frustumCulled={false}/>};
export const box=(p:V3,s:V3,ry=0)=>new THREE.Matrix4().compose(new THREE.Vector3(...p),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry,0)),new THREE.Vector3(...s));

/* one 3D layer, ACES film look, its own camera */
export const Stage:React.FC<{cam:V3;look:V3;fov:number;up?:V3;near?:number;far?:number;exposure?:number;alpha?:boolean;shadows?:boolean;children:any}>=({cam,look,fov,up=[0,1,0],near=.05,far=5000,exposure=1,alpha=false,shadows=false,children})=>{
  const {width,height}=useVideoConfig();
  return <ThreeCanvas width={width} height={height} shadows={shadows} gl={{antialias:true,alpha,toneMapping:THREE.ACESFilmicToneMapping,toneMappingExposure:exposure} as any} dpr={1} style={{position:'absolute',left:0,top:0}}>
    <CamK p={cam} l={look} up={up} fov={fov} near={near} far={far}/>{children}</ThreeCanvas>};

/* value noise for shaders that run through three's tone mapping */
export const N3=`float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb4(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn3(p);p=p*2.07+vec3(1.7,9.2,3.1);a*=.5;}return s;}`;
export const OUT='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
