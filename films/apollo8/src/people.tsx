import React,{useMemo} from 'react';
import * as THREE from 'three';
import {beam} from './kit';

/* People seen from behind or in shadow (never likenesses): a seated body from simple solids.
   The hips are at the origin, the person faces -Z. recline tips the body back (radians). */
let K:any=null;
const kit=()=>{if(K)return K;
  const L=(p:[number,number][],n=24)=>new THREE.LatheGeometry(p.map(([r,y])=>new THREE.Vector2(r,y)),n);
  const torso=L([[.16,0],[.17,.08],[.18,.2],[.2,.34],[.212,.44],[.2,.515],[.15,.56],[.08,.583],[.001,.59]]);torso.scale(1,1,.62);
  const arm=new THREE.CylinderGeometry(.052,.046,.3,12);arm.translate(0,-.15,0);
  const sleeve=new THREE.CylinderGeometry(.062,.058,.17,12);sleeve.translate(0,-.06,0);
  const fore=new THREE.CylinderGeometry(.043,.035,.27,12);fore.translate(0,-.135,0);
  const hand=new THREE.SphereGeometry(.045,10,8);hand.scale(.8,1.25,.5);hand.translate(0,-.3,0);
  const thigh=new THREE.CylinderGeometry(.078,.062,.44,12);thigh.translate(0,-.22,0);
  const shin=new THREE.CylinderGeometry(.056,.045,.44,12);shin.translate(0,-.22,0);
  const neck=new THREE.CylinderGeometry(.048,.055,.13,12);
  const head=new THREE.SphereGeometry(.1,24,18);head.scale(.9,1.1,1.02);
  const hair=new THREE.SphereGeometry(.104,24,14,0,Math.PI*2,0,Math.PI*.6);hair.scale(.93,1.12,1.06);
  const cap=new THREE.SphereGeometry(.112,24,14,0,Math.PI*2,0,Math.PI*.64);cap.scale(.95,1.1,1.07);
  const stripe=new THREE.TorusGeometry(.117,.02,8,32,Math.PI);stripe.rotateY(Math.PI/2);stripe.scale(1.7,1,1);
  const band=new THREE.TorusGeometry(.112,.007,6,32,Math.PI);
  const cup=new THREE.CylinderGeometry(.042,.042,.04,16);cup.rotateZ(Math.PI/2);
  const ear=new THREE.SphereGeometry(.024,8,6);ear.scale(.5,1,.8);
  const collar=new THREE.TorusGeometry(.065,.018,6,18);collar.rotateX(Math.PI/2);
  return K={torso,arm,sleeve,fore,hand,thigh,shin,neck,head,hair,cap,stripe,band,cup,ear,collar}};
const mat=(c:string,r=.8)=>new THREE.MeshStandardMaterial({color:c,roughness:r});

export type PersonP={shirt:string;pants?:string;hair?:string;skin?:string;recline?:number;arms?:'desk'|'rest'|'lap'|'up';turn?:number;tilt?:number;short?:boolean;headset?:boolean;cap?:boolean;bald?:number};
export const Person:React.FC<PersonP>=({shirt,pants='#25272b',hair='#2b2119',skin='#b08470',recline=0,arms='desk',turn=0,tilt=0,short=true,headset=false,cap=false,bald=0})=>{
  const g=kit();const M=useMemo(()=>({s:mat(shirt,.85),p:mat(pants,.9),h:mat(hair,.95),k:mat(skin,.7),cap:mat('#4a3426',.8),wh:mat('#e2e0da',.7),blk:mat('#151515',.5)}),[shirt,pants,hair,skin]);
  /* arm angles: [upper arm forward, forearm bend, spread] */
  const A={desk:[.5-recline,1.05,.1],rest:[.15-recline*.4,.85,.22],lap:[.25-recline,.9,.12],up:[1.4-recline,.5,.05]}[arms];
  return <group>
    {[-1,1].map(s=><group key={s} position={[s*.1,0,0]} rotation={[Math.PI/2-.08,0,s*.06]}><mesh geometry={g.thigh} material={M.p}/>
      <group position={[0,-.44,0]} rotation={[-Math.PI/2+.15,0,0]}><mesh geometry={g.shin} material={M.p}/></group></group>)}
    <group rotation={[recline,0,0]}>
      <mesh geometry={g.torso} material={M.s}/>
      {[-1,1].map(s=><group key={s} position={[s*.2,.5,0]} rotation={[A[0],0,s*A[2]]}>
        {short?<><mesh geometry={g.sleeve} material={M.s}/><mesh geometry={g.arm} material={M.k}/></>:<mesh geometry={g.arm} material={M.s}/>}
        <group position={[0,-.3,0]} rotation={[A[1],0,-s*A[2]*.5]}><mesh geometry={g.fore} material={short?M.k:M.s}/><mesh geometry={g.hand} material={M.k}/></group></group>)}
      <mesh geometry={g.collar} material={M.s} position={[0,.58,0]}/>
      <mesh geometry={g.neck} material={M.k} position={[0,.63,0]}/>
      <group position={[0,.76,.0]} rotation={[tilt,turn,0]}>
        <mesh geometry={g.head} material={M.k}/>
        {[-1,1].map(s=><mesh key={s} geometry={g.ear} material={M.k} position={[s*.088,-.005,.005]}/>)}
        {cap?<><mesh geometry={g.cap} material={M.cap} rotation={[.32,0,0]} position={[0,-.008,.006]}/><mesh geometry={g.stripe} material={M.wh} position={[0,-.004,.004]}/>
            {[-1,1].map(s=><mesh key={s} geometry={g.cup} material={M.blk} position={[s*.1,-.025,.008]}/>)}</>
          :<mesh geometry={g.hair} material={M.h} rotation={[.42+bald*.25,0,0]} position={[0,.004+bald*.01,.012]}/>}
        {headset&&<><mesh geometry={g.band} material={M.blk} position={[0,.0,.01]}/>{[1].map(s=><mesh key={s} geometry={g.cup} material={M.blk} position={[s*.1,-.02,.01]} scale={[1,.9,.9]}/>)}
          <Mic/></>}
      </group>
    </group></group>};
const Mic=()=>{const m=useMemo(()=>[beam([.1,-.04,.0],[.06,-.1,-.1],.008)],[]);const mt=useMemo(()=>mat('#151515',.5),[]);
  return <mesh material={mt} matrixAutoUpdate={false} matrix={m[0]}><boxGeometry args={[1,1,1]}/></mesh>};

/* an office chair of the time: dark seat and back on a post */
export const Chair:React.FC<{c?:string}>=({c='#2c2a28'})=>{const m=useMemo(()=>mat(c,.7),[c]);const mt=useMemo(()=>new THREE.MeshStandardMaterial({color:'#2f3133',metalness:.5,roughness:.5}),[]);
  return <group><mesh material={m} position={[0,-.04,-.04]}><boxGeometry args={[.46,.08,.44]}/></mesh><mesh material={m} position={[0,.34,.2]} rotation={[-.12,0,0]}><boxGeometry args={[.44,.42,.06]}/></mesh>
    <mesh material={mt} position={[0,.1,.19]}><boxGeometry args={[.05,.32,.03]}/></mesh><mesh material={mt} position={[0,-.27,0]}><cylinderGeometry args={[.03,.03,.46,8]}/></mesh>
    {[0,1,2,3,4].map(i=><mesh key={i} material={mt} position={[Math.sin(i*1.2566)*.2,-.48,Math.cos(i*1.2566)*.2]} rotation={[0,i*1.2566,0]}><boxGeometry args={[.04,.03,.4]}/></mesh>)}</group>};
