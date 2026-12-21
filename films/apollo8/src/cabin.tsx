import React,{useMemo} from 'react';
import * as THREE from 'three';
import {V3} from './space';
import {Stage,cnv,lathe,rnd} from './kit';
import {Person} from './people';

/* Inside the command module: three men lying back in their couches, the big instrument panel above their faces,
   small windows in the cone-shaped wall. Metres. The crew face along F (forward and up); the wall is a cone around F. */
const F=new THREE.Vector3(0,.62,-.79).normalize(),UP=new THREE.Vector3(0,.79,.62).normalize(),X=new THREE.Vector3(1,0,0);
const O=new THREE.Vector3(0,.23,.43);
export const REC=.66;
const PROF:[number,number][]=[[2.15,-.1],[2.15,.35],[1.55,1.3],[.95,2.2],[.5,2.75],[.5,3.05]];
const rAt=(h:number)=>{for(let i=1;i<PROF.length;i++){const [r0,h0]=PROF[i-1],[r1,h1]=PROF[i];if(h<=h1)return {r:r0+(r1-r0)*(h-h0)/(h1-h0),k:(r1-r0)/(h1-h0)}}return {r:.5,k:0}};
/* a point on the wall: h along the axis, phi round it (0 = above the crew's heads, + to their right) */
export const wall=(h:number,phi:number)=>{const {r,k}=rAt(h);const p=O.clone().add(X.clone().multiplyScalar(r*Math.sin(phi))).add(F.clone().multiplyScalar(h)).add(UP.clone().multiplyScalar(r*Math.cos(phi)));
  const nl=new THREE.Vector3(Math.sin(phi),-k,Math.cos(phi)).normalize();const n=X.clone().multiplyScalar(nl.x).add(F.clone().multiplyScalar(nl.y)).add(UP.clone().multiplyScalar(nl.z)).normalize();return {p,n}};
const BASIS=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,F,UP));

/* the instrument panel: switches, dials, two attitude balls, warning lights, the green computer display */
const panel=(seed:string,w:number,h:number)=>{const R=(s:string)=>rnd(seed+s);const glow:[string,number,number,number,number][]=[];
  const base=cnv(w,h,x=>{x.fillStyle='#303336';x.fillRect(0,0,w,h);x.fillStyle='#24272a';for(let i=0;i<5;i++)x.fillRect(i*w/4-3,0,6,h);x.fillRect(0,h/2-3,w,6);
    const cell=(cx:number,cy:number,cw:number,ch:number,k:string)=>{const t=R(k);x.save();x.translate(cx,cy);
      if(t<.34){const n=Math.floor(3+R(k+'n')*4),m=Math.floor(2+R(k+'m')*3);for(let i=0;i<n;i++)for(let j=0;j<m;j++){const px=(i+.5)*cw/n,py=(j+.5)*ch/m;
          x.fillStyle='#16181a';x.beginPath();x.arc(px,py,9,0,7);x.fill();x.strokeStyle='#c9cbcc';x.lineWidth=5;x.beginPath();x.moveTo(px,py);x.lineTo(px+(R(k+i+j)<.5?-3:3),py-16);x.stroke();
          x.fillStyle='rgba(235,235,230,.75)';x.fillRect(px-14,py+16,28,3);}}
      else if(t<.58){const n=R(k+'g')<.5?2:3;for(let i=0;i<n;i++){const px=(i+.5)*cw/n,py=ch/2,rr=Math.min(cw/n,ch)*.36;
          x.fillStyle='#bfc2c2';x.beginPath();x.arc(px,py,rr+6,0,7);x.fill();x.fillStyle='#0d0e0f';x.beginPath();x.arc(px,py,rr,0,7);x.fill();
          x.strokeStyle='#e8e8e2';x.lineWidth=2;for(let a=0;a<24;a++){const an=-2.4+a/23*4.8;x.beginPath();x.moveTo(px+Math.sin(an)*rr*.82,py-Math.cos(an)*rr*.82);x.lineTo(px+Math.sin(an)*rr*.95,py-Math.cos(an)*rr*.95);x.stroke()}
          const an=-2+R(k+'a'+i)*4;x.strokeStyle='#f2f0e6';x.lineWidth=4;x.beginPath();x.moveTo(px,py);x.lineTo(px+Math.sin(an)*rr*.8,py-Math.cos(an)*rr*.8);x.stroke();glow.push(['g',cx+px,cy+py,rr,0]);}}
      else if(t<.72){const px=cw/2,py=ch/2,rr=Math.min(cw,ch)*.4;const gr=x.createLinearGradient(px,py-rr,px,py+rr);gr.addColorStop(0,'#e9e6dc');gr.addColorStop(.49,'#bdb9ae');gr.addColorStop(.51,'#1b1c1d');gr.addColorStop(1,'#050505');
          x.fillStyle='#9a9d9f';x.beginPath();x.arc(px,py,rr+12,0,7);x.fill();x.fillStyle=gr;x.beginPath();x.arc(px,py,rr,0,7);x.fill();x.strokeStyle='#f6a531';x.lineWidth=4;x.beginPath();x.moveTo(px-rr*.5,py);x.lineTo(px+rr*.5,py);x.moveTo(px,py-rr*.3);x.lineTo(px,py+rr*.3);x.stroke();glow.push(['g',cx+px,cy+py,rr,0])}
      else if(t<.86){const n=4,m=Math.floor(3+R(k+'w')*3);for(let i=0;i<n;i++)for(let j=0;j<m;j++){const px=8+i*(cw-16)/n,py=8+j*(ch-16)/m,qw=(cw-16)/n-8,qh=(ch-16)/m-8;
          x.fillStyle='#4a4232';x.fillRect(px,py,qw,qh);x.fillStyle='rgba(30,26,20,.8)';x.fillRect(px+4,py+qh*.45,qw-8,3);if(R(k+'l'+i+j)<.3)glow.push(['w',cx+px,cy+py,qw,qh])}}
      else{x.fillStyle='#0b0d0c';x.fillRect(cw*.1,ch*.1,cw*.8,ch*.8);const rows=3;for(let j=0;j<rows;j++)glow.push(['d',cx+cw*.15,cy+ch*(.18+j*.25),cw*.7,ch*.16])}
      x.restore()};
    const cols=Math.round(w/230),rows=Math.round(h/230);for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)cell(i*w/cols+10,j*h/rows+10,w/cols-20,h/rows-20,'c'+i+'_'+j);
    for(let k=0;k<120;k++){x.fillStyle='rgba(220,220,215,.5)';x.fillRect(R('lx'+k)*w,R('ly'+k)*h,10+R('lw'+k)*30,3)}});
  const em=cnv(w,h,x=>{x.fillStyle='#000';x.fillRect(0,0,w,h);for(const [t,a,b,c,d] of glow){
      if(t==='g'){const gr=x.createRadialGradient(a,b,0,a,b,c);gr.addColorStop(0,'rgba(255,190,110,.32)');gr.addColorStop(1,'rgba(255,170,90,0)');x.fillStyle=gr;x.beginPath();x.arc(a,b,c,0,7);x.fill()}
      if(t==='w'){x.fillStyle=rnd(seed+a+b)<.6?'#ffb43c':'#ffe9a8';x.fillRect(a,b,c,d)}
      if(t==='d'){x.fillStyle='#3cff7a';const n=5;for(let i=0;i<n;i++){const sx=a+i*c/n,sw=c/n*.7;x.fillRect(sx,b,sw,3);x.fillRect(sx,b+d-3,sw,3);x.fillRect(sx,b+d/2-1,sw,3);if(rnd(seed+'s'+i+b)<.6)x.fillRect(sx,b,3,d);if(rnd(seed+'t'+i+b)<.7)x.fillRect(sx+sw-3,b,3,d)}}}});
  return new THREE.MeshStandardMaterial({map:base,emissiveMap:em,emissive:'#ffffff',emissiveIntensity:1.3,roughness:.55,metalness:.25})};

const wallTex=()=>cnv(2048,1024,x=>{x.fillStyle='#8a877c';x.fillRect(0,0,2048,1024);
  for(let i=0;i<40;i++){const u=rnd('wu'+i)*2048,v=rnd('wv'+i)*900,w=80+rnd('ww'+i)*220,h=60+rnd('wh'+i)*160;x.fillStyle=rnd('wc'+i)<.5?'#7c796f':'#96938a';x.fillRect(u,v,w,h);x.strokeStyle='rgba(30,30,28,.5)';x.lineWidth=3;x.strokeRect(u,v,w,h);
    x.fillStyle='#3b3b38';x.fillRect(u+w/2-14,v+h-18,28,7)}
  for(let i=0;i<60;i++){x.fillStyle='rgba(50,48,44,.55)';x.fillRect(rnd('vx'+i)*2048,rnd('vy'+i)*1024,18+rnd('vw'+i)*24,18+rnd('vh'+i)*24)}
  x.fillStyle='rgba(20,20,20,.3)';for(let i=0;i<24;i++)x.fillRect(i*2048/24,0,3,1024)},{rep:[2,1]});

const winShape=(w:number,h:number,tri:boolean,grow=0)=>{const s=new THREE.Shape();const W=w/2+grow,H=h/2+grow,t=tri?.42:1,r=.03+grow*.6;
  if(tri){s.moveTo(-W,-H);s.lineTo(W,-H);s.lineTo(W*t,H);s.lineTo(-W*t,H);s.closePath();return s}
  s.moveTo(-W+r,-H);s.lineTo(W-r,-H);s.quadraticCurveTo(W,-H,W,-H+r);s.lineTo(W,H-r);s.quadraticCurveTo(W,H,W-r,H);s.lineTo(-W+r,H);s.quadraticCurveTo(-W,H,-W,H-r);s.lineTo(-W,-H+r);s.quadraticCurveTo(-W,-H,-W+r,-H);return s};
/* a window: a thick metal frame, and a hole through the picture where space shows (from the layer behind) */
const Win:React.FC<{h:number;phi:number;w:number;hh:number;tri?:boolean;fm:THREE.Material;hole:THREE.Material}>=({h,phi,w,hh,tri=false,fm,hole})=>{
  const {p,n}=wall(h,phi);const q=useMemo(()=>{const nin=n.clone().negate();const W=Math.abs(nin.y)>.9?F:new THREE.Vector3(0,1,0);const up=W.clone().sub(nin.clone().multiplyScalar(W.dot(nin))).normalize();const xx=new THREE.Vector3().crossVectors(up,nin);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx,up,nin))},[]);
  const G=useMemo(()=>{const o=winShape(w,hh,tri,.07);o.holes.push(winShape(w,hh,tri) as any);const fr=new THREE.ExtrudeGeometry(o,{depth:.13,bevelEnabled:true,bevelSize:.012,bevelThickness:.012,bevelSegments:2});
    const tun=new THREE.ExtrudeGeometry(winShape(w,hh,tri,.004),{depth:.16,bevelEnabled:false});return {fr,hole:new THREE.ShapeGeometry(winShape(w,hh,tri))}},[]);
  return <group position={p.toArray()} quaternion={q}><mesh geometry={G.fr} material={fm} position={[0,0,-.03]}/><mesh geometry={G.hole} material={hole} position={[0,0,.045]}/></group>};

const Couch:React.FC<{m:THREE.Material;f:THREE.Material}>=({m,f})=><group>
  <mesh material={m} position={[0,.28,.16]}><boxGeometry args={[.5,.66,.05]}/></mesh>
  <mesh material={m} position={[0,.83,.2]}><boxGeometry args={[.3,.24,.09]}/></mesh>
  <mesh material={m} position={[0,-.02,-.2]}><boxGeometry args={[.52,.07,.48]}/></mesh>
  {[-1,1].map(s=><group key={s}><mesh material={f} position={[s*.28,.3,.2]}><boxGeometry args={[.035,.9,.035]}/></mesh><mesh material={f} position={[s*.3,.08,-.1]}><boxGeometry args={[.07,.05,.45]}/></mesh></group>)}
  <mesh material={f} position={[0,.67,.21]}><boxGeometry args={[.6,.035,.035]}/></mesh></group>;

export type CabinP={cam:V3;look:V3;fov:number;up?:V3;panel?:number;exposure?:number;crew?:boolean};
export const Cabin:React.FC<CabinP>=({cam,look,fov,up=[0,1,0],panel=1,exposure=1,crew=true})=>{
  const M=useMemo(()=>({wall:new THREE.MeshStandardMaterial({map:wallTex(),roughness:.9,side:THREE.BackSide}),
    fr:new THREE.MeshStandardMaterial({color:'#4a4846',metalness:.35,roughness:.45}),
    hole:new THREE.MeshBasicMaterial({color:0,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.ZeroFactor,blendDst:THREE.ZeroFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.ZeroFactor}),
    couch:new THREE.MeshStandardMaterial({color:'#7d7766',roughness:.95}),cf:new THREE.MeshStandardMaterial({color:'#9b9c9e',metalness:.7,roughness:.35}),
    p1:panel1(),p2:panel2(),p3:panel3()}),[]);
  const shell=useMemo(()=>lathe(PROF,96),[]);
  /* the panel hangs above the crew's faces, facing them */
  const MP=O.clone().add(F.clone().multiplyScalar(1.12)).add(UP.clone().multiplyScalar(.74));const toEye=new THREE.Vector3(0,1.08,.56).sub(MP).normalize();
  const pq=new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(),toEye.clone().negate(),new THREE.Vector3(0,1,0)));
  return <Stage cam={cam} look={look} fov={fov} up={up} near={.02} far={50} alpha exposure={exposure}>
    <ambientLight intensity={.08} color="#ffd9b0"/>
    {[-.6,0,.6].map(x=><pointLight key={x} position={[x,1.28,.16]} color="#ffae5e" intensity={.45*panel} distance={0} decay={2}/>)}
    <pointLight position={[0,1.7,.9]} color="#ffcf9a" intensity={.12} distance={0} decay={2}/>
    <pointLight position={wall(1.0,-1.75).p.clone().add(new THREE.Vector3(.25,.05,0)).toArray() as any} color="#b9c6e6" intensity={.06} distance={0} decay={2}/>
    <group position={O.toArray()} quaternion={BASIS}>
      <mesh geometry={shell} material={M.wall}/>
      <mesh material={M.wall} rotation={[Math.PI/2,0,0]} position={[0,-.1,0]}><circleGeometry args={[2.15,48]}/></mesh>
    </group>
    <group position={MP.toArray()} quaternion={pq}>
      <mesh material={M.p1}><planeGeometry args={[1.05,.78]}/></mesh>
      <group position={[-.52,0,0]} rotation={[0,.55,0]}><mesh material={M.p2} position={[-.38,0,0]}><planeGeometry args={[.76,.72]}/></mesh></group>
      <group position={[.52,0,0]} rotation={[0,-.55,0]}><mesh material={M.p3} position={[.38,0,0]}><planeGeometry args={[.76,.72]}/></mesh></group>
      <mesh material={M.fr} position={[0,-.42,.03]}><boxGeometry args={[2.4,.06,.08]}/></mesh>
    </group>
    <Win h={1.78} phi={.62} w={.3} hh={.36} tri fm={M.fr} hole={M.hole}/><Win h={1.78} phi={-.62} w={.3} hh={.36} tri fm={M.fr} hole={M.hole}/>
    <Win h={2.15} phi={0} w={.24} hh={.24} fm={M.fr} hole={M.hole}/>
    <Win h={1.0} phi={1.75} w={.32} hh={.32} fm={M.fr} hole={M.hole}/><Win h={1.0} phi={-1.75} w={.32} hh={.32} fm={M.fr} hole={M.hole}/>
    {crew&&[-.68,0,.68].map((x,i)=><group key={x} position={[x,.45,.15]}>
      <group rotation={[REC,0,0]}><Couch m={M.couch} f={M.cf}/></group>
      <Person shirt="#d9d8d2" pants="#d9d8d2" skin={['#a7806b','#b48b74','#9e7a66'][i]} recline={REC} arms='rest' cap short={false} turn={[.12,-.05,-.15][i]} tilt={-.18}/></group>)}
  </Stage>};
const panel1=()=>panel('p1',1400,1040),panel2=()=>panel('p2',1020,960),panel3=()=>panel('p3',1020,960);
