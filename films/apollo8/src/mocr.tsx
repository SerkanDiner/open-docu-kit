import React,{useMemo} from 'react';
import {staticFile} from 'remotion';
import * as THREE from 'three';
import {V3} from './space';
import {Stage,cnv,rnd} from './kit';
import {useLoaded} from './lib';
import {Person,Chair} from './people';

/* Mission Control, Houston, just after midnight on 25 December 1968: four tiers of grey-green consoles facing a wall of
   big projected screens, a clock above them, men in white shirts sitting still. Metres; the screens are at z=-12. */
export const ROWS=[{z:-5.2,f:0,x0:-6,n:10},{z:-1,f:.45,x0:-7.2,n:12},{z:3.2,f:.9,x0:-7.2,n:12},{z:7.4,f:1.35,x0:-4.8,n:8}];
const UW=1.2,WALL=-12,TOP=7.4;
const GRN='#57ff9e';

/* small green screens: lines of figures (never readable), a plot, a few boxes */
const crt=(k:number)=>cnv(256,200,x=>{x.fillStyle='#04120c';x.fillRect(0,0,256,200);x.fillStyle=GRN;
  if(k%3===0){for(let j=0;j<14;j++){let px=12;while(px<240){const w=6+rnd('cw'+k+j+px)*26;if(rnd('cs'+k+j+px)<.8)x.fillRect(px,10+j*13,w,5);px+=w+6}}}
  else if(k%3===1){x.strokeStyle=GRN;x.lineWidth=2;x.strokeRect(14,14,228,172);x.beginPath();for(let i=0;i<=120;i++){const px=14+i*1.9,py=150-Math.pow(i/120,1.6)*110-Math.sin(i*.3+k)*6;i?x.lineTo(px,py):x.moveTo(px,py)}x.stroke();
    for(let j=0;j<5;j++)x.fillRect(20,20+j*12,30+rnd('cp'+k+j)*40,5)}
  else{for(let j=0;j<6;j++)for(let i=0;i<3;i++){x.strokeStyle=GRN;x.lineWidth=2;x.strokeRect(14+i*80,14+j*30,70,22);if(rnd('cb'+k+i+j)<.5)x.fillRect(20+i*80,22+j*30,40,6)}}
  const g=x.createRadialGradient(128,100,40,128,100,160);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.6)');x.fillStyle=g;x.fillRect(0,0,256,200)},{wrap:false});
const faceTex=()=>{const lit:[number,number,string][]=[];const base=cnv(1024,256,x=>{x.fillStyle='#7d8478';x.fillRect(0,0,1024,256);x.fillStyle='rgba(0,0,0,.18)';for(let i=0;i<8;i++)x.fillRect(i*128,0,3,256);
  for(let i=0;i<60;i++){const px=10+(i%20)*50,py=30+Math.floor(i/20)*70;const c=['#d8d2c0','#c43a2a','#e8b33a','#3b8f4e','#ededea'][Math.floor(rnd('fb'+i)*5)];x.fillStyle='#2b2d2a';x.fillRect(px-2,py-2,34,26);x.fillStyle=c;x.fillRect(px,py,30,22);if(rnd('fl'+i)<.35)lit.push([px,py,c])}});
  const em=cnv(1024,256,x=>{x.fillStyle='#000';x.fillRect(0,0,1024,256);for(const [a,b,c] of lit){x.fillStyle=c;x.fillRect(a,b,30,22)}});return {base,em}};

/* the big screens: a world map with the ground track, the Moon with the orbit, the path between Earth and Moon, two status boards */
const bigScreen=(kind:number,land:any)=>cnv(1024,512,x=>{x.fillStyle='#0b2a22';x.fillRect(0,0,1024,512);x.strokeStyle='rgba(150,255,200,.16)';x.lineWidth=1.5;
  for(let i=0;i<=12;i++){x.beginPath();x.moveTo(i*1024/12,0);x.lineTo(i*1024/12,512);x.stroke()}for(let j=0;j<=6;j++){x.beginPath();x.moveTo(0,j*512/6);x.lineTo(1024,j*512/6);x.stroke()}
  x.strokeStyle='rgba(170,255,210,.75)';x.fillStyle='rgba(120,230,180,.12)';x.lineWidth=2.2;
  if(kind===0&&land){for(const f of land.features){const ps=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;for(const p of ps){x.beginPath();for(const r of p)r.forEach((q:number[],i:number)=>i?x.lineTo((q[0]+180)/360*1024,(90-q[1])/180*512):x.moveTo((q[0]+180)/360*1024,(90-q[1])/180*512));x.fill();x.stroke()}}
    x.strokeStyle='rgba(255,236,160,.9)';x.setLineDash([10,8]);x.lineWidth=3;x.beginPath();for(let i=0;i<=200;i++){const px=i/200*1024,py=256-Math.sin(i/200*Math.PI*2+.7)*150;i?x.lineTo(px,py):x.moveTo(px,py)}x.stroke();x.setLineDash([])}
  if(kind===1){x.beginPath();x.arc(512,256,120,0,7);x.fill();x.stroke();x.strokeStyle='rgba(255,236,160,.9)';x.lineWidth=3;x.beginPath();x.ellipse(512,256,190,160,.2,0,7);x.stroke();
    x.fillStyle='rgba(255,236,160,1)';x.beginPath();x.arc(512+190*Math.cos(2.4),256+160*Math.sin(2.4),8,0,7);x.fill()}
  if(kind===2){x.beginPath();x.arc(170,256,60,0,7);x.fill();x.stroke();x.beginPath();x.arc(880,256,22,0,7);x.fill();x.stroke();x.strokeStyle='rgba(255,236,160,.9)';x.lineWidth=3;
    x.beginPath();x.moveTo(230,240);x.bezierCurveTo(500,60,800,120,900,230);x.bezierCurveTo(930,300,820,330,780,300);x.bezierCurveTo(700,380,420,420,240,290);x.stroke()}
  if(kind===3){x.fillStyle='rgba(170,255,210,.7)';for(let j=0;j<16;j++){let px=40;while(px<980){const w=20+rnd('sb'+j+px)*90;if(rnd('sc'+j+px)<.75)x.fillRect(px,30+j*29,w,9);px+=w+24}}}
  const g=x.createRadialGradient(512,256,100,512,256,620);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.55)');x.fillStyle=g;x.fillRect(0,0,1024,512)},{wrap:false});
const clockTex=(h:number,m:number)=>cnv(512,512,x=>{x.fillStyle='#2a2825';x.beginPath();x.arc(256,256,256,0,7);x.fill();x.fillStyle='#e9e4d6';x.beginPath();x.arc(256,256,232,0,7);x.fill();
  x.fillStyle='#1b1a18';for(let i=0;i<60;i++){const a=i/60*Math.PI*2;x.save();x.translate(256,256);x.rotate(a);x.fillRect(-(i%5?2:5),-222,i%5?4:10,i%5?16:34);x.restore()}
  const hand=(a:number,l:number,w:number)=>{x.save();x.translate(256,256);x.rotate(a);x.fillRect(-w/2,-l,w,l+24);x.restore()};hand((h%12+m/60)/12*Math.PI*2,130,16);hand(m/60*Math.PI*2,196,10);
  x.beginPath();x.arc(256,256,14,0,7);x.fill()},{wrap:false});
const wood=()=>cnv(512,512,x=>{x.fillStyle='#3a3026';x.fillRect(0,0,512,512);for(let i=0;i<16;i++){x.fillStyle=`rgba(${rnd('wd'+i)>.5?60:20},${rnd('wd'+i)>.5?45:14},20,.35)`;x.fillRect(i*32,0,30,512);x.fillStyle='rgba(0,0,0,.4)';x.fillRect(i*32+30,0,2,512)}},{rep:[8,1]});
const ceil=()=>cnv(512,512,x=>{x.fillStyle='#2e2d2a';x.fillRect(0,0,512,512);x.fillStyle='rgba(0,0,0,.35)';for(let i=0;i<8;i++){x.fillRect(i*64,0,2,512);x.fillRect(0,i*64,512,2)}},{rep:[7,7]});

const Console:React.FC<{M:any;k:number}>=({M,k})=><group>
  <mesh material={M.body} position={[0,.36,-.42]}><boxGeometry args={[UW-.02,.72,.84]}/></mesh>
  <mesh material={M.top} position={[0,.735,-.4]}><boxGeometry args={[UW,.03,.92]}/></mesh>
  <group position={[0,1.06,-.62]} rotation={[-.2,0,0]}><mesh material={M.body}><boxGeometry args={[UW-.02,.62,.46]}/></mesh>
    {[-.27,.27].map((x,i)=><mesh key={i} material={M.crt[(k+i)%M.crt.length]} position={[x,.06,.232]}><planeGeometry args={[.36,.28]}/></mesh>)}
    <mesh material={M.face} position={[0,-.24,.232]}><planeGeometry args={[1.1,.1]}/></mesh></group>
  <mesh material={M.face} position={[0,.77,-.68]} rotation={[-1.2,0,0]}><planeGeometry args={[1.1,.2]}/></mesh>
  {rnd('cup'+k)<.4&&<mesh material={M.cup} position={[(rnd('cx'+k)-.5)*.8,.79,-.15]}><cylinderGeometry args={[.04,.035,.1,12]}/></mesh>}
  {rnd('bk'+k)<.5&&<mesh material={M.book} position={[(rnd('bx'+k)-.5)*.7,.76,-.25]} rotation={[0,rnd('br'+k)-.5,0]}><boxGeometry args={[.24,.03,.3]}/></mesh>}
  {rnd('ph'+k)<.3&&<mesh material={M.phone} position={[.45,.79,-.5]}><boxGeometry args={[.16,.08,.2]}/></mesh>}
</group>;

const HAIR=['#1e1712','#3a2a1c','#5b4430','#8a7454','#2a2420','#8f8d88','#241c16'],SKIN=['#b08470','#c49a82','#a37a64','#b98f78','#9d7560'];
export const MOCR:React.FC<{cam:V3;look:V3;fov:number;time?:[number,number]}>=({cam,look,fov,time=[0,10]})=>{
  const land=useLoaded<any>('land50',async()=>(await fetch(staticFile('land50.json'))).json());
  const M=useMemo(()=>{const f=faceTex();const e=(t:THREE.Texture,i=1)=>new THREE.MeshStandardMaterial({color:'#000',emissive:'#fff',emissiveMap:t,emissiveIntensity:i,roughness:.3,metalness:0});
    return {body:new THREE.MeshStandardMaterial({color:'#7b8276',roughness:.6,metalness:.15}),top:new THREE.MeshStandardMaterial({color:'#3d403b',roughness:.5}),
      face:new THREE.MeshStandardMaterial({map:f.base,emissiveMap:f.em,emissive:'#fff',emissiveIntensity:.9,roughness:.5}),crt:[0,1,2,3,4,5].map(i=>e(crt(i),1.1)),
      cup:new THREE.MeshStandardMaterial({color:'#e9e4da',roughness:.4}),book:new THREE.MeshStandardMaterial({color:'#2c3b5a',roughness:.8}),phone:new THREE.MeshStandardMaterial({color:'#121212',roughness:.35}),
      wood:new THREE.MeshStandardMaterial({map:wood(),roughness:.8}),carpet:new THREE.MeshStandardMaterial({color:'#3b362e',roughness:1}),ceil:new THREE.MeshStandardMaterial({map:ceil(),roughness:1}),
      lamp:new THREE.MeshStandardMaterial({color:'#000',emissive:'#ffe1b0',emissiveIntensity:.55}),clock:e(clockTex(...time),.95),e}},[]);
  const screens=useMemo(()=>land?[0,1,2,3].map(k=>M.e(bigScreen(k,land),1.05)):null,[land]);
  const people=useMemo(()=>{const P:{p:V3;i:number}[]=[];ROWS.forEach((r,ri)=>{for(let u=0;u<r.n;u++)if(rnd('seat'+ri+'_'+u)<.5)P.push({p:[r.x0+(u+.5)*UW+(rnd('dx'+ri+u)-.5)*.15,r.f+.5,r.z+.6],i:ri*20+u})});return P},[]);
  return <Stage cam={cam} look={look} fov={fov} far={80} exposure={1.05}>
    <fogExp2 attach="fog" args={['#2d2820',.03]}/>
    <ambientLight intensity={.05}/>
    <hemisphereLight args={['#ffe3c0','#2a2620',.35]}/>
    {ROWS.map((r,i)=>[-6,0,6].map(x=><pointLight key={i+'_'+x} position={[x,TOP-.6,r.z+1.6]} color="#ffd9a6" intensity={11} distance={0} decay={2}/>))}
    <pointLight position={[0,3.6,WALL+2.2]} color="#8fe0c0" intensity={7} distance={0} decay={2}/>
    {/* room */}
    <mesh material={M.carpet} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[30,30]}/></mesh>
    {ROWS.slice(1).map((r,i)=><mesh key={i} material={M.carpet} position={[0,r.f/2,r.z+1.1]}><boxGeometry args={[28,r.f,4.2]}/></mesh>)}
    <mesh material={M.wood} position={[0,TOP/2,WALL]}><planeGeometry args={[28,TOP]}/></mesh>
    {[-1,1].map(s=><mesh key={s} material={M.wood} position={[s*14,TOP/2,1]} rotation={[0,-s*Math.PI/2,0]}><planeGeometry args={[26,TOP]}/></mesh>)}
    <mesh material={M.ceil} position={[0,TOP,1]} rotation={[Math.PI/2,0,0]}><planeGeometry args={[28,26]}/></mesh>
    {[-8,-3,2,7,11].map(z=>[-9,-3,3,9].map(x=><mesh key={z+'_'+x} material={M.lamp} position={[x,TOP-.01,z]} rotation={[Math.PI/2,0,0]}><planeGeometry args={[1.4,.6]}/></mesh>))}
    {/* the screens and the clock */}
    {screens&&<>{[[0,3.7,7.4,3.7,0],[-6.6,3.6,4.6,3.1,1],[6.6,3.6,4.6,3.1,2],[-11.3,3.8,2.6,2.4,3],[11.3,3.8,2.6,2.4,3]].map(([x,y,w,h,k],i)=>
      <group key={i}><mesh material={M.top} position={[x,y,WALL+.02]}><planeGeometry args={[w+.3,h+.3]}/></mesh><mesh material={screens[k]} position={[x,y,WALL+.04]}><planeGeometry args={[w,h]}/></mesh></group>)}</>}
    <mesh material={M.clock} position={[0,6.45,WALL+.05]}><circleGeometry args={[.5,48]}/></mesh>
    {/* the consoles, rows behind rows, and the men at them */}
    {ROWS.map((r,ri)=>Array.from({length:r.n},(_,u)=><group key={ri+'_'+u} position={[r.x0+(u+.5)*UW,r.f,r.z]}><Console M={M} k={ri*20+u}/></group>))}
    {people.map(({p,i})=><group key={i} position={p}><group position={[0,-.02,.05]}><Chair/></group>
      <Person shirt={rnd('sh'+i)<.85?'#e6e3da':'#c9d3de'} pants="#2c2c30" hair={HAIR[Math.floor(rnd('hc'+i)*HAIR.length)]} skin={SKIN[Math.floor(rnd('sk'+i)*SKIN.length)]}
        recline={-.06-rnd('lean'+i)*.12} arms={rnd('ar'+i)<.7?'desk':'lap'} turn={(rnd('tn'+i)-.5)*.5} tilt={(rnd('tl'+i)-.3)*.25} headset={rnd('hs'+i)<.7} bald={rnd('bd'+i)<.15?1:0}/></group>)}
  </Stage>};
