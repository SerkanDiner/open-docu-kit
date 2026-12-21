import React from 'react';
import {useCurrentFrame,AbsoluteFill} from 'remotion';
import * as THREE from 'three';
import {Sky,frameAt,arr,V3,V,MOON_R,EARTH_D,nrm} from './space';
import {Near,orient} from './craft';
import {Space} from './assets';
import {Launch} from './launch';
import {Cabin,wall} from './cabin';
import {MOCR} from './mocr';
import {Splash} from './sea';
import {Fox} from './fox';
import {clamp,SERIF,SANS,INK,DIM} from './lib';
import {Head,Vig} from './common';

/* Stage 4: the 18 shots. Each is one component; t is the shot's own clock in seconds. Times follow the storyboard
   (they move to Will's real timing at the voice stage). Space shots: the Moon at the origin (km), the Earth at +Z;
   the lunar orbit is in the y-z plane, angle th from +Z (the Earth side), and the craft always travels toward smaller th. */
const useT=()=>useCurrentFrame()/30;
const ez=(v:number)=>v*v*(3-2*v);
const glide=(t:number,d:number,a=.35)=>{const v=clamp(t/d);return a*v+(1-a)*ez(v)};
const mx=(a:V3,b:V3,u:number):V3=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u];
const lerp=(a:number,b:number,u:number)=>a+(b-a)*u;
const D2R=Math.PI/180, ALT=MOON_R+111, W_ORB=1.63/ALT;          // 111 km up, 1.63 km/s
const EARTH=new THREE.Vector3(0,0,EARTH_D);
const SUNW=new THREE.Vector3(1,.15,-.2).normalize();             // the Sun used for every shot with the Earth in it near the Moon
type Fr=ReturnType<typeof frameAt>;
const loc=(F:Fr,v:THREE.Vector3):V3=>[v.dot(F.Rt),v.dot(F.U),v.dot(F.F)];
const orb=(th:number)=>{const C:V3=[0,ALT*Math.sin(th),ALT*Math.cos(th)];const fwd:V3=[0,-Math.cos(th),Math.sin(th)];return {C,fwd,F:frameAt(C,fwd)}};
const eLoc=(o:{C:V3;F:Fr})=>loc(o.F,EARTH.clone().sub(V(o.C)).normalize());
/* a point a little further along a great circle: from up U0 toward direction D0 by angle a */
const slide=(U0:V3,D0:V3,a:number):V3=>{const U=V(U0).normalize();const D=V(D0);D.sub(U.clone().multiplyScalar(D.dot(U))).normalize();const p=U.multiplyScalar(Math.cos(a)).add(D.multiplyScalar(Math.sin(a))).multiplyScalar(ALT);return [p.x,p.y,p.z]};
/* fade in from black (and out at the end, if fout) */
const Shot:React.FC<{fin?:number;fout?:number;d?:number;children:any}>=({fin=0,fout=0,d=0,children})=>{const t=useT();const o=Math.min(fin?clamp(t/fin):1,fout?clamp((d-t)/fout):1);
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:o}}>{children}</AbsoluteFill></AbsoluteFill>};

/* a space shot in world axes, for the flight between Earth and Moon: cam, look in metres around the craft at C (km) */
const SW:React.FC<{C:V3;cam:V3;look:V3;up:V3;fov:number;sun:V3;nose:V3;side:V3;stars?:number;earthRot?:number;earthGlow?:number;exposure?:number}>=({C,cam,look,up,fov,sun,nose,side,stars=.4,earthRot=Math.PI,earthGlow=0,exposure=1})=>{const t=useT();
  const k=(p:V3):V3=>[C[0]+p[0]/1000,C[1]+p[1]/1000,C[2]+p[2]/1000];const s=nrm(sun);
  return <AbsoluteFill style={{background:'#000'}}>
    <Sky cam={k(cam)} look={k(look)} up={up} fov={fov} sun={s} earthRot={earthRot} earthGlow={earthGlow} stars={stars}/>
    <Near C={C} cam={cam} look={look} up={up} fov={fov} sun={s} q={orient(V(nose),V(side))} t={t} moonLight={0} exposure={exposure}/>
  </AbsoluteFill>};

/* ===== S1  0.0  "Christmas Day, 1968."  The craft alone over the dark far side; slow push in ===== */
export const S1=()=>{const t=useT();const d=3.2;const u=glide(t,d,.5);const s=Math.min(1,t/1.2);
  return <Shot fin={.35}><Space C={slide([0,-.25,-1],[0,1,0],W_ORB*t)} fwd={[0,1,0]} cam={mx([10,-1.6,56],[7,-1,38],u)} look={[1.5,-3.2,0]} fov={44} sun={[-1,-.02,-.36]} nose={[-1,.25,.1]} side={[0,0,1]} stars={.7} exposure={1.2} nsun={[-.8,.15,.55]}/>
    <AbsoluteFill style={{background:'linear-gradient(180deg,rgba(0,0,0,.5),transparent 28%)'}}/>
    <Head p={clamp((t-.15)/.9)} q={clamp((t-.55)/.9)} title="Christmas Day" date="1968" size={118}/></Shot>};

/* ===== S2  3.2  "Three men are behind the Moon. One engine must bring them home."  Over the shoulders, black windows ===== */
export const S2=()=>{const t=useT();const d=4.8;const u=glide(t,d,.4);
  const C=slide([0,1,0],[0,0,1],0);const F=frameAt(C,[0,0,1]);const a=30*D2R;const l=F.F.clone().multiplyScalar(Math.cos(a)).sub(F.U.clone().multiplyScalar(Math.sin(a)));
  return <Shot><Sky cam={C} look={[C[0]+l.x,C[1]+l.y,C[2]+l.z]} up={arr(F.U)} fov={52} sun={arr(F.at(-.8,-.25,-.5).normalize())} earth={null} stars={.6}/>
    <Cabin cam={mx([1.16,1.62,1.46],[.9,1.56,1.3],u)} look={mx([-.4,1.22,-.2],[-.22,1.2,-.26],u)} fov={52} panel={1+.025*Math.sin(t*9)+.015*Math.sin(t*23)}/><Vig a={.45}/></Shot>};

/* ===== S3  8.0  "Come on, let's open the book."  The fox ===== */
export const S3=()=><Fox d={2.8}/>;

/* ===== S4  10.8  "December 21st. For the first time, a Saturn V rocket lifts off with people on board."
   Two angles: ignition at the base (tt -2.4 to 0.8), then the rocket clearing the tower (tt 8.6 to 12.3) ===== */
export const S4=()=>{const t=useT();
  if(t<3.2){const u=glide(t,3.2,.5);const tt=-2.4+t;const k=clamp((tt+4)/2.5);const sh=k*(.22*Math.sin(t*37)+.14*Math.sin(t*53+1));
    return <Shot><Launch tt={tt} cam={mx([72,3+sh,98],[62,3+sh,85],u)} look={mx([-5,38,0],[-5,36+sh*.5,0],u)} fov={42}/></Shot>}
  const tb=t-3.2;const tt=8.6+tb;const base=13.7+1.5+.8*tt*tt;const sh=.08*Math.sin(t*31);
  return <Launch tt={tt} cam={[62,4+sh,176]} look={[-4,base+40,0]} fov={50}/>};

/* ===== S5  17.7  "Frank Borman, Jim Lovell and Bill Anders are flying to the Moon."  Engine first, the Earth falls away ===== */
export const S5=()=>{const t=useT();const d=4.9;const u=glide(t,d,.5);const dist=24000*Math.pow(52000/24000,u);
  return <Shot><SW C={[0,0,EARTH_D-dist]} cam={mx([6,4,-26],[8,5.5,-42],u)} look={[-3,-2,40]} up={[0,1,0]} fov={45} sun={[.5,.35,-1]} nose={[0,0,1]} side={[0,1,0]} stars={.3}/></Shot>};

/* ===== S6  22.6  "On Christmas Eve, they slip behind it and fire their engine to stay in orbit."
   Side view over the sunlit far side; the craft moves toward its engine, which lights at 2.6 s ===== */
export const S6=()=>{const t=useT();const d=5.6;const u=glide(t,d,.5);const U0:V3=[.3,1,-.2];const F0=frameAt(U0,[1,0,0]);
  return <Shot><Space C={slide(U0,arr(F0.Rt),W_ORB*2.5*t)} fwd={[1,0,0]} cam={mx([-6,-1.2,52],[4,-.8,46],u)} look={mx([3,-7,0],[3.5,-7,0],u)} fov={40} sun={[-.55,.22,-.8]} nose={[-1,0,0]} side={[0,0,1]} burn={clamp((t-2.6)/.5)}/></Shot>};

/* ===== S7  28.2  "Hours later, Bill Anders sees what no one has ever seen: the Earth, rising over the Moon."
   Through the left window; the Earth climbs over the horizon while the camera moves to the glass ===== */
export const S7=()=>{const t=useT();const d=6.8;const u=glide(t,d,.4);
  const th=lerp(110.3,108.4,clamp(t/d))*D2R;const o=orb(th);const e1=orb(108.4*D2R);
  const l1=EARTH.clone().sub(V(e1.C)).normalize().sub(e1.F.U.clone().multiplyScalar(.03));const L=loc(e1.F,l1);const lw=o.F.at(...L);
  const {p,n}=wall(1.0,-1.75);const cam=p.clone().sub(n.clone().multiplyScalar(lerp(.95,.58,u))).add(new THREE.Vector3(0,.04,0));
  return <Shot fin={.3}><Sky cam={o.C} look={[o.C[0]+lw.x,o.C[1]+lw.y,o.C[2]+lw.z]} up={arr(o.F.U)} fov={lerp(23,19,u)} sun={arr(SUNW)} earthRot={Math.PI} stars={.3}/>
    <Cabin cam={arr(cam)} look={arr(p.clone().add(n))} fov={48} crew={false}/></Shot>};

/* ===== S8  35.0  "Now it's Christmas, and time to go home."  Low sun, long shadows, gliding ===== */
export const S8=()=>{const t=useT();const d=3.5;const u=glide(t,d,.5);
  return <Shot><Space C={slide([.2,1,.15],[0,0,1],W_ORB*2*t)} fwd={[0,0,1]} cam={mx([12,9,-30],[9.5,8,-26],u)} look={[.4,-5,-1.8]} fov={42} sun={[.92,.12,.3]} nose={[-.2,-.1,1]} side={[1,0,0]} stars={0}/></Shot>};

/* ===== S9  38.5  "Behind the Moon, out of contact, they must fire the same engine again."  The Earth sets behind the edge ===== */
const SUN9=new THREE.Vector3(1,-.35,-.15).normalize();
export const S9=()=>{const t=useT();const d=5.5;const th=-lerp(109.6,111.0,clamp(t/d))*D2R;const o=orb(th);const o0=orb(-110.3*D2R);
  const E=eLoc(o0);const cam:V3=[1.5,22,40];const look:V3=[cam[0]+E[0]*1000,cam[1]+E[1]*1000-70,cam[2]+E[2]*1000];
  return <Shot><Space C={o.C} fwd={o.fwd} cam={cam} look={look} fov={28} sun={loc(o.F,SUN9)} nose={[0,.1,1]} side={[1,0,0]} stars={.35}/></Shot>};

/* ===== S10  44.0  "Only this engine can take them out of lunar orbit. If it fails, they stay there."  Slow orbit round the nozzle ===== */
export const S10=()=>{const t=useT();const d=6;const u=glide(t,d,.5);const ph=lerp(2.55,3.55,u);const r=lerp(7.6,6.8,u);
  return <Shot><Space C={slide([0,1,0],[0,0,-1],W_ORB*t)} fwd={[0,0,-1]} cam={[r*Math.cos(ph),r*Math.sin(ph)*.7+.6,12]} look={[0,.2,3]} fov={50} sun={[-.55,.3,.78]} nose={[0,0,-1]} side={[0,1,0]} stars={.6}/></Shot>};

/* ===== S11  50.0  "In Houston, Mission Control can only wait."  Dolly along the back rows, the clock at ten past midnight ===== */
export const S11=()=>{const t=useT();const d=3.6;const u=glide(t,d,.5);
  return <Shot><MOCR cam={mx([5.4,5.2,14.6],[2.6,5.0,14.1],u)} look={mx([-.2,1.7,-8],[-1,1.7,-8],u)} fov={50}/><Vig a={.4}/></Shot>};

/* ===== S12  53.6  "Three minutes and twenty-three seconds of fire, that no one on Earth can see."
   Nose first (this burn speeds it up), the crater field below; wide, then closer ===== */
export const S12=()=>{const t=useT();const d=5.6;const u=glide(t,d,.4);const o0=orb(150*D2R);
  return <Shot><Space C={slide(o0.C,o0.fwd,W_ORB*2.5*t)} fwd={o0.fwd} cam={mx([44,4,30],[24,2,17],u)} look={mx([0,-4,-4],[0,-3,-3.5],u)} fov={50} sun={[.45,.3,.4]} nose={[0,0,1]} side={[1,0,0]} burn={clamp((t-.3)/.4)}/></Shot>};

/* ===== S13  59.2  "Then, a voice from behind the Moon:"  The camera waits at the edge; the Earth comes up, the craft rises into view ===== */
export const S13=()=>{const t=useT();const d=3.1;const u=glide(t,d,.45);const th=lerp(110.7,109.0,clamp(t/d))*D2R;const o=orb(th);const E=eLoc(orb(109.8*D2R));
  const cam:V3=[4,lerp(47,35,u),-80];const look:V3=[cam[0]+E[0]*1000,cam[1]+E[1]*1000,cam[2]+E[2]*1000];
  return <Shot><Space C={o.C} fwd={o.fwd} cam={cam} look={look} fov={20} sun={loc(o.F,SUNW)} nose={[0,.12,1]} side={[1,0,0]} stars={.3}/></Shot>};

/* ===== S14  62.3  "Please be informed, there is a Santa Claus."  Heading home toward a small bright Earth; the quote on top ===== */
const Quote:React.FC<{o:number}>=({o})=><div style={{position:'absolute',left:70,width:940,top:330,textAlign:'center',opacity:o,transform:`translateY(${(1-o)*22}px)`,textShadow:'0 2px 26px rgba(0,0,0,.85)'}}>
  <div style={{fontFamily:SERIF,fontStyle:'italic',fontWeight:500,fontSize:86,lineHeight:1.1,color:INK}}>“Please be informed,<br/>there is a Santa&nbsp;Claus.”</div>
  <div style={{fontFamily:SANS,fontWeight:500,fontSize:34,color:DIM,marginTop:30,letterSpacing:'.02em'}}>Jim Lovell · 25 December 1968</div></div>;
export const S14=()=>{const t=useT();const d=3.6;const u=glide(t,d,.5);const cam=mx([3,10,-92],[3,9,-74],u);
  return <Shot><SW C={[0,2000,25000]} cam={cam} look={[cam[0],cam[1]+46.8,cam[2]+1000]} up={[0,1,0]} fov={34} sun={[1,.2,-.25]} nose={[0,0,1]} side={[0,1,0]} earthGlow={.6} stars={.35}/>
    <Quote o={ez(clamp((t-.15)/.7))}/></Shot>};

/* ===== S15  65.9  "Two days later, they splash down in the Pacific."  Under the chutes before dawn, low over the water ===== */
export const S15=()=>{const t=useT();const d=3.9;const u=glide(t,d,.5);
  return <Shot fin={.2}><Splash t={t+3} cam={mx([0,2.2,64],[0,2.6,58],u)} look={mx([0,27,0],[0,21,0],u)} fov={55} drop={lerp(-10,8,t/d)}/></Shot>};

/* ===== S16  69.8  "Bill Anders said later: they went to explore the Moon, and what they really discovered was the Earth."
   A long pull back from the craft until the Earth is alone over the Moon's edge ===== */
export const S16=()=>{const t=useT();const d=7.6;const v=ez(clamp(t/d));const th=(101-W_ORB/D2R*t)*D2R;const o=orb(th);const E=eLoc(orb(101*D2R));
  const r=45*Math.pow(44,v);const cam:V3=[-E[0]*r-.04*r,-E[1]*r+.09*r,-E[2]*r];const look:V3=[cam[0]+E[0]*1000,cam[1]+E[1]*1000+35,cam[2]+E[2]*1000];
  return <Shot><Space C={o.C} fwd={o.fwd} cam={cam} look={look} fov={26} sun={loc(o.F,SUNW)} nose={[1,.05,0]} side={[0,1,0]} stars={.4}/></Shot>};

/* ===== S17  77.4  music only: "Apollo 8 · 21–27 December 1968" over a wide Earthrise ===== */
export const S17=()=>{const t=useT();const th=(108.4-.05*t)*D2R;const o=orb(th);const o0=orb(108.4*D2R);const E=eLoc(o0);
  const look:V3=[E[0]*1000+t*.4,E[1]*1000+55,E[2]*1000];
  return <Shot fin={.6}><Space C={o.C} fwd={o.fwd} cam={[0,0,0]} look={look} fov={16} sun={loc(o.F,SUNW)} craft={false} stars={.3}/>
    <AbsoluteFill style={{background:'linear-gradient(180deg,rgba(0,0,0,.45),transparent 30%)'}}/>
    <Head p={clamp((t-.5)/1)} q={clamp((t-1)/1)} title="Apollo 8" date="21–27 December 1968" size={124}/></Shot>};

/* ===== S18  82.0  "Tomorrow, another book. See you in the treehouse."  The fox, Like and Subscribe ===== */
export const S18=()=><Fox end d={6}/>;
