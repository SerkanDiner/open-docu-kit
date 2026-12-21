import React from 'react';
import {useCurrentFrame,AbsoluteFill} from 'remotion';
import * as THREE from 'three';
import {Sky,frameAt,arr,V3,MOON_R,EARTH_D,nrm} from './space';
import {Near,orient} from './craft';
import {useCurrentFrame as ucf} from 'remotion';
import {Launch} from './launch';
import {Cabin,wall} from './cabin';
import {MOCR} from './mocr';
import {Splash} from './sea';

/* Stage 3 review: each scene shows one part of the world, so it can be judged before any shot is animated.
   A space shot: the craft at C (km), a local frame (up from the Moon, fwd along the orbit), the camera and target in metres in that frame. */
type SP={C:V3;fwd:V3;cam:V3;look:V3;fov:number;sun:V3;nose?:V3;side?:V3;burn?:number;earthRot?:number;stars?:number;craft?:boolean;exposure?:number;nsun?:V3};
export const Space:React.FC<SP>=({C,fwd,cam,look,fov,sun,nose=[-1,0,0],side=[0,0,1],burn=0,earthRot=Math.PI,stars=.45,craft=true,exposure=1,nsun})=>{const t=useCurrentFrame()/30;
  const F=frameAt(C,fwd);const cw=F.at(...cam),lw=F.at(...look),sw=arr(F.at(...sun).normalize());
  const ck:V3=[C[0]+cw.x/1000,C[1]+cw.y/1000,C[2]+cw.z/1000],lk:V3=[C[0]+lw.x/1000,C[1]+lw.y/1000,C[2]+lw.z/1000];
  return <AbsoluteFill style={{background:'#000'}}>
    <Sky cam={ck} look={lk} up={arr(F.U)} fov={fov} sun={sw} earthRot={earthRot} stars={stars}/>
    {craft&&<Near C={C} cam={arr(cw)} look={arr(lw)} up={arr(F.U)} fov={fov} sun={nsun?arr(F.at(...nsun).normalize()):sw} q={orient(F.at(...nose),F.at(...side))} burn={burn} t={t} exposure={exposure}/>}
  </AbsoluteFill>};
const ALT=MOON_R+111;
const at=(d:V3):V3=>{const n=nrm(d);return [n[0]*ALT,n[1]*ALT,n[2]*ALT]};

/* the craft lit from the front left, over the sunlit far side */
export const ACsm=()=><Space C={at([0,1,0])} fwd={[0,0,-1]} cam={[9,-.3,34]} look={[1,-6.2,0]} fov={38} sun={[-.7,.45,.55]} nose={[-1,.18,.25]} side={[0,0,1]}/>;
/* the back: engine bell, foil, jets and the dish antenna */
export const ABack=()=><Space C={at([0,1,0])} fwd={[0,0,-1]} cam={[14,3.5,22]} look={[0,-3,0]} fov={40} sun={[.75,.5,.35]} nose={[-.35,.1,-1]} side={[1,0,0]}/>;
/* the engine burning above the craters, low sun behind */
export const ABurn=()=><Space C={at([.3,1,-.2])} fwd={[1,0,0]} cam={[0,-1,34]} look={[4,-6,0]} fov={40} sun={[-.55,.22,-.8]} nose={[-1,0,0]} side={[0,0,1]} burn={1}/>;
/* the far side in darkness, only the distant horizon catching the sun */
export const ALimb=()=><Space C={at([0,1,0])} fwd={[0,0,-1]} cam={[6,-1,30]} look={[1,-6.4,0]} fov={40} sun={[-1,-.14,-.36]} nose={[-1,.25,.1]} side={[0,0,1]} stars={.7}/>;
/* morning on the Moon: long shadows, the camera behind and above the craft */
export const ASunrise=()=><Space C={at([.2,1,.15])} fwd={[0,0,1]} cam={[12,9,-30]} look={[.4,-5,-1.8]} fov={42} sun={[.92,.12,.3]} nose={[-.2,-.1,1]} side={[1,0,0]} stars={0}/>;
/* Earthrise: the camera 111 km up, the Earth just above the horizon, a long lens */
const ER=108.7*Math.PI/180;
export const AEarthrise=()=>{const C=at([0,Math.sin(ER),Math.cos(ER)]);const F=frameAt(C,[0,0,1]);
  /* look straight at the Earth: its direction from the camera, in the local frame */
  const e=new THREE.Vector3(0,0,EARTH_D).sub(new THREE.Vector3(...C)).normalize();const L:V3=[e.dot(F.Rt)*1000,e.dot(F.U)*1000-30,e.dot(F.F)*1000];
  const s=new THREE.Vector3(1,.15,-.2).normalize();const S:V3=[s.dot(F.Rt),s.dot(F.U),s.dot(F.F)];
  return <Space C={C} fwd={[0,0,1]} cam={[0,0,0]} look={L} fov={13} sun={S} craft={false} stars={.3}/>};
/* the whole Earth from 150,000 km on the way out */
export const AEarth=()=>{const C:V3=[0,0,EARTH_D-150000];const F=frameAt([0,1,0],[0,0,1]);
  return <AbsoluteFill style={{background:'#000'}}><Sky cam={C} look={[0,0,EARTH_D]} up={[0,1,0]} fov={30} sun={nrm([-.35,.25,-1])} moon={false} stars={.35}/></AbsoluteFill>};

/* batch 2: the ground */
export const ALaunch=()=>{const tt=3+ucf()/30;return <AbsoluteFill style={{background:'#000'}}><Launch tt={tt} cam={[62,4,176]} look={[-4,60,0]} fov={50}/></AbsoluteFill>};

/* over the shoulder of the man in the middle couch; through the windows, black sky over the Moon's edge */
export const ACabin=()=>{const C=at([0,1,0]);const F=frameAt(C,[0,0,1]);const d=30*Math.PI/180;const l=F.F.clone().multiplyScalar(Math.cos(d)).sub(F.U.clone().multiplyScalar(Math.sin(d)));
  return <AbsoluteFill style={{background:'#000'}}><Sky cam={C} look={[C[0]+l.x,C[1]+l.y,C[2]+l.z]} up={arr(F.U)} fov={52} sun={arr(F.at(.5,.35,.6).normalize())} earth={null} stars={.6}/>
    <Cabin cam={[1.12,1.6,1.42]} look={[-.38,1.22,-.2]} fov={52}/></AbsoluteFill>};
/* Earthrise through the left window */
export const AWindow=()=>{const {p,n}=wall(1.0,-1.75);const cam=p.clone().sub(n.clone().multiplyScalar(.75)).add(new THREE.Vector3(0,.04,0));
  const C=at([0,Math.sin(ER),Math.cos(ER)]);const F=frameAt(C,[0,0,1]);const e=new THREE.Vector3(0,0,EARTH_D).sub(new THREE.Vector3(...C)).normalize();
  const l=e.clone().sub(F.U.clone().multiplyScalar(.035));const s=new THREE.Vector3(1,.15,-.2).normalize();
  return <AbsoluteFill style={{background:'#000'}}><Sky cam={C} look={[C[0]+l.x,C[1]+l.y,C[2]+l.z]} up={arr(F.U)} fov={22} sun={arr(s)} stars={.3}/>
    <Cabin cam={arr(cam)} look={arr(p.clone().add(n))} fov={48} crew={false}/></AbsoluteFill>};

/* Mission Control, ten past midnight on Christmas Day */
export const AMocr=()=><AbsoluteFill style={{background:'#000'}}><MOCR cam={[3.6,5.3,14.5]} look={[-.6,1.7,-8]} fov={50}/></AbsoluteFill>;

/* splashdown in the Pacific before dawn */
export const ASea=()=><AbsoluteFill style={{background:'#000'}}><Splash t={ucf()/30} cam={[0,2.5,62]} look={[0,24,0]} fov={55}/></AbsoluteFill>;
