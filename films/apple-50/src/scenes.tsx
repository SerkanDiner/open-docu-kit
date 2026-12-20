import React,{useMemo,useRef,useEffect,useState,useLayoutEffect} from 'react';
import {useCurrentFrame,useVideoConfig,staticFile,AbsoluteFill,delayRender,continueRender,random} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import * as THREE from 'three';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import board from './board.json';
import {useGsap,useLoaded,tex,Cam,clamp,Rise,Credit,SERIF,SANS,INK,DIM,drawScreen} from './lib';
const gl={antialias:true,toneMapping:THREE.NoToneMapping} as any;
const T3:React.FC<{children:any;shadows?:boolean}>=({children,shadows})=>{const {width,height}=useVideoConfig();return <ThreeCanvas width={width} height={height} gl={gl} shadows={shadows} dpr={1}>{children}</ThreeCanvas>};
const Big:React.FC<any>=({children,size=150,style})=><div style={{fontFamily:SERIF,fontWeight:500,fontSize:size,lineHeight:1,letterSpacing:'-.02em',color:INK,...style}}>{children}</div>;
const Sub:React.FC<any>=({children,size=36,style})=><div style={{fontFamily:SANS,fontWeight:450,fontSize:size,lineHeight:1.38,color:DIM,...style}}>{children}</div>;


/* shared portrait text block: name, date, one fact */
const Head:React.FC<any>=({p,q=0,r=0,title,date,fact,size=120,o=1,top=288})=><div style={{position:'absolute',left:80,top,width:808,opacity:o}}>
  <Rise p={p}><Big size={size}>{title}</Big></Rise>{date&&<Rise p={q} style={{marginTop:12}}><Big size={56} style={{fontVariantNumeric:'lining-nums'}}>{date}</Big></Rise>}
  {fact&&<Rise p={r} style={{marginTop:22}}><Sub size={42} style={{color:INK}}>{fact}</Sub></Rise>}</div>;
const FOV=50,E4={duration:1,ease:'power4.out'} as any;

/* 1 and last — the real badge, found by a moving light */
export const Badge:React.FC<{end?:boolean}>=({end})=>{
  const s=useGsap({z:4.1,x:-3.25,y:-.35,lx:-2.75,l:-4.5,lt:1.1,i:0,t1:0,t2:0,t:0,u:0,so:1,out:1},(tl,s)=>{
    if(end){tl.to(s,{i:1,duration:1.2,ease:'power2.inOut'},.1).to(s,{l:-2.5,lt:.2,duration:3,ease:'power2.out'},.1).to(s,{x:-2.4,z:4.9,duration:4.8,ease:'sine.inOut'},0).to(s,{t:1,...E4},.9).to(s,{u:1,...E4},1.4).to(s,{out:0,duration:.4,ease:'power2.in'},4.4);return}
    tl.to(s,{i:1,duration:.5,ease:'power2.out'},0).to(s,{l:-2.5,lt:.25,duration:2,ease:'power3.out'},0).to(s,{z:4.8,x:-2.35,duration:3.2,ease:'sine.inOut'},0)
     .to(s,{t:1,...E4},.35).to(s,{u:1,...E4},.75).to(s,{out:0,duration:.3,ease:'power2.in'},2.7);});
  const a=useLoaded('badge',()=>tex('badge.jpg'));
  const mat=useMemo(()=>a&&new THREE.ShaderMaterial({uniforms:{m:{value:a},l:{value:new THREE.Vector2()},i:{value:0}},vertexShader:'varying vec2 u;varying vec3 p;void main(){u=uv;p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`uniform sampler2D m;uniform vec2 l;uniform float i;varying vec2 u;varying vec3 p;
   float L(vec2 q){return dot(texture2D(m,q).rgb,vec3(.33));}
   void main(){vec3 c=texture2D(m,u).rgb;vec2 e=vec2(.0011,.0026);vec2 g=vec2(L(u+vec2(e.x,0.))-L(u-vec2(e.x,0.)),L(u+vec2(0.,e.y))-L(u-vec2(0.,e.y)));
   vec2 d=l-p.xy;float r=length(d);float f=1./(1.+pow(r/1.15,4.2));float rake=1.+clamp(dot(g,normalize(d+1e-4))*-3.2,-.55,.9);
   float k=smoothstep(-1.85,-1.2,p.y)*(1.-smoothstep(1.2,1.95,p.y));
   gl_FragColor=vec4(pow(c,vec3(1.12))*f*rake*i*1.28*k,1.);
   #include <colorspace_fragment>
   }`}),[a]);
  if(mat){mat.uniforms.l.value.set(s.l,s.lt);mat.uniforms.i.value=s.i;}
  return <AbsoluteFill style={{background:'#000',opacity:s.out}}>
    <T3><Cam x={s.x} y={-.5} z={s.z} lx={s.lx} ly={-.72} fov={FOV} k={.92} sh={400}/>{mat&&<mesh material={mat}><planeGeometry args={[9.6,4]}/></mesh>}</T3>
    <div style={{position:'absolute',left:80,top:740}}><Rise p={s.t}><Big size={190}>Apple</Big></Rise><Rise p={s.u} style={{marginTop:8}}><Big size={60} style={{fontVariantNumeric:'lining-nums'}}>1976 to 2026</Big></Rise></div>
    <Credit o={end?0:s.u}>Photo: Marcin Wichary, CC BY 2.0</Credit>
  </AbsoluteFill>};

/* 2 — fall back through fifty years */
const numTex=(y:number)=>{const c=document.createElement('canvas');c.width=1024;c.height=440;const x=c.getContext('2d')!;x.font='500 400px "EB Garamond Variable"';x.textAlign='center';x.textBaseline='middle';x.fillStyle='#fff';x.fillText(String(y),512,235);const t=new THREE.CanvasTexture(c);t.anisotropy=4;return t};
export const Stars:React.FC<{o?:number;n?:number}>=({o=1,n=1600})=>{const g=useMemo(()=>{const p=new Float32Array(n*3);for(let i=0;i<n;i++){const a=random('a'+i)*6.283,r=6+random('r'+i)*30;p.set([Math.cos(a)*r*.75,Math.sin(a)*r,-random('z'+i)*330],i*3)}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));return g},[]);
  return <points geometry={g}><pointsMaterial color="#cfd8e6" size={.16} sizeAttenuation transparent opacity={.75*o}/></points>};
export const Tunnel=()=>{
  const GAP=6;
  const s=useGsap({d:0,r:-.14,a:0,pass:0},(tl,s)=>{tl.to(s,{a:1,duration:.3},0).to(s,{d:50,duration:3.15,ease:'sine.inOut'},0).to(s,{r:.1,duration:3.15,ease:'sine.inOut'},0).to(s,{pass:1,duration:.45,ease:'power3.in'},3.2);});
  const ts=useLoaded('nums',async()=>{await document.fonts.load('500 80px "EB Garamond Variable"','0123');return Array.from({length:51},(_,i)=>numTex(2026-i))});
  const cz=10-s.d*GAP-s.pass*10.8;
  return <AbsoluteFill style={{background:'#000'}}><T3><Cam x={Math.sin(s.d*.13)*.5*(1-s.d/50)} y={.35*(1-s.d/50)} z={cz} lx={0} ly={0} lz={cz-12} roll={s.r*(1-s.pass)} fov={FOV} sh={190*(1-s.pass)}/>
    <Stars o={s.a}/>
    {ts&&ts.map((t,i)=>{const z=-i*GAP,dz=cz-z;if(dz<.05||dz>70)return null;const last=i===50;const sx=last?0:(i%2?1:-1)*.95,sy=last?0:[2.5,-2.1,.9,-3.3][i%4];
      const o=last?clamp((62-dz)/30):clamp((46-dz)/30)*clamp(dz/5);
      return <mesh key={i} position={[sx,sy,z]} renderOrder={last?99:60-i}><planeGeometry args={[5.3,2.277]}/><meshBasicMaterial map={t} transparent depthWrite={false} color={last?'#fff6e0':'#9fb0c8'} opacity={o*s.a*(last?1:.85)}/></mesh>})}
  </T3></AbsoluteFill>};

/* 3 — MapLibre: orbit to Los Altos */
const LA:[number,number]=[-122.1141,37.3852];
const D=(n:string)=>staticFile(n);
export const MapScene=()=>{
  const f=useCurrentFrame();const ref=useRef<HTMLDivElement>(null);const mref=useRef<maplibregl.Map|null>(null);
  const [ready,setReady]=useState(false);const [h0]=useState(()=>delayRender('map',{timeoutInMilliseconds:110000}));const [pts,setPts]=useState<Record<string,[number,number]>>({});
  const s=useGsap({lng:-58,lat:24,zoom:2.35,pitch:0,bearing:0,o:0,lab:0,pin:0,t:0,pulse:0},(tl,s)=>{
    tl.to(s,{o:1,duration:.6,ease:'power2.out'},0)
     .to(s,{lng:LA[0]+.02,lat:LA[1]+.05,duration:3,ease:'power3.inOut'},0).to(s,{zoom:9.2,duration:5,ease:'power3.inOut'},.25).to(s,{pitch:50,bearing:-20,duration:3.2,ease:'sine.inOut'},2.5)
     .to(s,{t:1,duration:1,ease:'power4.out'},1.15).to(s,{lab:1,duration:.7},3.6).to(s,{pin:1,duration:.7,ease:'back.out(1.8)'},3.9).to(s,{pulse:1.6,duration:1.6,ease:'none'},4.1);});
  useEffect(()=>{maplibregl.setWorkerUrl(D('maplibre-gl-worker.mjs'));
    const src=(n:string,tol=.3)=>({type:'geojson',data:new URL(D(n),location.href).href,tolerance:tol,maxzoom:11}) as any;
    const m=new maplibregl.Map({container:ref.current!,interactive:false,attributionControl:false,fadeDuration:0,pixelRatio:1,center:[s.lng,s.lat],zoom:s.zoom,canvasContextAttributes:{preserveDrawingBuffer:true,antialias:true} as any,
     style:{version:8,projection:{type:'globe'} as any,sources:{land50:src('land50.json'),land10:src('land10.json',.15),urban:src('urban.json',.2),roads:src('roads.json'),states:src('states.json'),borders:src('borders.json'),lakes:src('lakes.json')},
      layers:[{id:'bg',type:'background',paint:{'background-color':'#0b1c2c'}},
       {id:'l50',type:'fill',source:'land50',maxzoom:5.2,paint:{'fill-color':'#26302f'}},{id:'l50o',type:'line',source:'land50',maxzoom:5.2,paint:{'line-color':'#5f7a80','line-width':.9}},
       {id:'l10',type:'fill',source:'land10',minzoom:5.2,paint:{'fill-color':'#26302f'}},
       {id:'lk',type:'fill',source:'lakes',paint:{'fill-color':'#0b1c2c'}},
       {id:'st',type:'line',source:'states',paint:{'line-color':'#55696c','line-width':.7,'line-opacity':.7}},{id:'bo',type:'line',source:'borders',paint:{'line-color':'#7d9496','line-width':.8,'line-opacity':.6}},
       {id:'ub',type:'fill',source:'urban',paint:{'fill-color':'#f3b65f','fill-opacity':['interpolate',['linear'],['zoom'],1.5,.75,5,.6,9.4,.2]}},
       {id:'ubl',type:'line',source:'urban',minzoom:6,paint:{'line-color':'#ffd590','line-width':1,'line-opacity':.35}},
       {id:'rdg',type:'line',source:'roads',minzoom:5.4,paint:{'line-color':'#ffb454','line-width':['interpolate',['linear'],['zoom'],6,2,9.4,9],'line-blur':6,'line-opacity':.28}},
       {id:'rd',type:'line',source:'roads',minzoom:5.4,paint:{'line-color':'#ffe0a6','line-width':['interpolate',['linear'],['zoom'],6,.6,9.4,2.2],'line-opacity':.85}},
       {id:'l10o',type:'line',source:'land10',minzoom:5.2,paint:{'line-color':'#8fb0b6','line-width':1.3}}] as any,
      sky:{'atmosphere-blend':['interpolate',['linear'],['zoom'],0,.9,4,.7,6,0]} as any}});
    mref.current=m;m.setPadding({top:0,left:0,right:120,bottom:340});(m as any).on('error',(e:any)=>console.log('MAPERR',e.error?.message));
    m.once('load',()=>m.once('idle',()=>{setReady(true);continueRender(h0)}));return()=>m.remove();},[]);
  useLayoutEffect(()=>{const m=mref.current;if(!m||!ready)return;const h=delayRender('mapframe '+f,{timeoutInMilliseconds:110000});let done=false;
    const fin=()=>{if(done)return;done=true;const q=(c:[number,number])=>{const p=m.project(c);return [p.x,p.y] as [number,number]};setPts({la:q(LA),sf:q([-122.4194,37.7749]),sj:q([-121.8863,37.3382])});requestAnimationFrame(()=>continueRender(h))};
    m.jumpTo({center:[s.lng,s.lat],zoom:s.zoom,pitch:s.pitch,bearing:s.bearing});m.once('idle',fin);m.triggerRepaint();},[f,ready]);
  const P=pts.la||[540,960];
  const City=({p,n}:any)=>p?<div style={{position:'absolute',left:p[0],top:p[1],opacity:s.lab}}><div style={{position:'absolute',left:-5,top:-5,width:10,height:10,borderRadius:9,background:INK}}/><div style={{position:'absolute',left:18,top:-20,fontFamily:SANS,fontSize:30,fontWeight:500,color:INK,whiteSpace:'nowrap',textShadow:'0 1px 10px #0b1c2c'}}>{n}</div></div>:null;
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:s.o}}><AbsoluteFill><T3><Cam x={0} y={0} z={20} lz={0} fov={46}/><Stars o={clamp(1-(s.zoom-3)/2)}/></T3></AbsoluteFill>
    <div ref={ref} style={{position:'absolute',inset:0,width:1080,height:1920}}/>
    <AbsoluteFill style={{background:'radial-gradient(ellipse at 50% 50%,transparent 45%,rgba(0,0,0,.72) 100%)'}}/>
    <AbsoluteFill style={{background:'linear-gradient(180deg,rgba(0,0,0,.8),transparent 34%)',opacity:s.t}}/>
    <City p={pts.sf} n="San Francisco"/><City p={pts.sj} n="San Jose"/>
    {[0,.5].map(k=>{const u=clamp(s.pulse-k);return <div key={k} style={{position:'absolute',left:P[0]-110,top:P[1]-110,width:220,height:220,borderRadius:'50%',border:'3px solid #ffd089',transform:`scale(${u})`,opacity:(1-u)*(u>0?1:0)}}/>})}
    <div style={{position:'absolute',left:P[0]-15,top:P[1]-15,width:30,height:30,borderRadius:'50%',background:'#fff3d6',boxShadow:'0 0 50px 14px rgba(255,190,90,.75)',transform:`scale(${s.pin})`}}/>
    <Head p={s.t} q={s.t} title="Los Altos" date="California"/>
  </AbsoluteFill></AbsoluteFill>};


/* 4 — the garage, cut into depth layers, with a door that opens */
const GW=15,GH=10.003;
export const Garage=()=>{
  const s=useGsap({x:.6,y:1.2,z:15.4,lx:-1.2,ly:1.75,yr:-2.6,door:0,t:0,n1:0,n2:0,n3:0,w:0,txt:1,glow:0,m:0,tx:1},(tl,s)=>{
    tl.to(s,{x:-2.5,z:12,lx:-2.35,ly:1.35,duration:9.4,ease:'sine.inOut'},0).to(s,{yr:2.75,duration:1.7,ease:'power4.out'},.3)
     .to(s,{t:1,...E4},.7).to(s,{n1:1,...E4},3.3).to(s,{n2:1,...E4},4.2).to(s,{n3:1,...E4},5.35).to(s,{w:1,duration:.6,ease:'power2.inOut'},8.8)
     .to(s,{txt:0,duration:.35},10.1).to(s,{m:1,duration:.6,ease:'power4.out'},9.75).to(s,{tx:0,duration:.25},11.15).to(s,{door:1.75,duration:1.3,ease:'power2.inOut'},9.5).to(s,{glow:1,duration:1.1},9.7)
     .to(s,{x:-3.65,y:-.5,z:.85,lx:-3.65,ly:-.45,duration:1.85,ease:'power3.in'},10.1);});
  const a=useLoaded('garage',async()=>{const [g,k,d,b]=await Promise.all(['garage.png','sky.jpg','door.jpg','board.jpg'].map(tex));const c=document.createElement('canvas');c.width=512;c.height=256;const x=c.getContext('2d')!;x.fillStyle='#0c0705';x.fillRect(0,0,512,256);const q=x.createRadialGradient(256,150,10,256,150,230);q.addColorStop(0,'#b8763a');q.addColorStop(.35,'#6b3d1d');q.addColorStop(1,'#0c0705');x.fillStyle=q;x.fillRect(0,0,512,256);const w=new THREE.CanvasTexture(c);w.colorSpace=THREE.SRGBColorSpace;return {g,k,d,b,w,y:numTex(1976)}});
  const geo=useMemo(()=>{const g=new THREE.PlaneGeometry(GW,GH,2,90);const p=g.attributes.position;for(let i=0;i<p.count;i++){const v=.5-p.getY(i)/GH;if(v>.64)p.setZ(i,Math.pow((v-.64)/.36,1.15)*3.4)}return g},[]);
  const dr=[((383+995)/2/2684-.5)*GW,(.5-(815+1125)/2/1790)*GH,612/2684*GW,310/1790*GH];
  const gr='#cdbcb2';const dk=clamp(s.door/1.75*.985);if(a)a.d.repeat.set(1,1-dk);
  const N=({p,n,w=0}:any)=><Rise p={p}><div style={{position:'relative',display:'inline-block',opacity:1-.5*w}}><Sub size={42} style={{color:INK}}>{n}</Sub>{w>0&&<div style={{position:'absolute',left:-6,top:28,height:4,width:`calc(${w*100}% + ${w*12}px)`,background:'#f37c20'}}/>}</div></Rise>;
  return <AbsoluteFill style={{background:'#000'}}><T3><Cam x={s.x} y={s.y} z={s.z} lx={s.lx} ly={s.ly} fov={FOV} sh={60*s.txt}/>
   {a&&<><mesh position={[0,6,-16]}><planeGeometry args={[52,30]}/><meshBasicMaterial map={a.k} color="#b4b6bf"/></mesh>
    <mesh position={[dr[0],dr[1],-.35]}><planeGeometry args={[dr[2]*1.5,dr[3]*1.6]}/><meshBasicMaterial map={a.w} color={new THREE.Color(s.glow,s.glow,s.glow)}/></mesh>
    <group position={[dr[0],dr[1]-.1,-.3]} rotation={[-.5,0,0]}><mesh><planeGeometry args={[1.9,1.11]}/><meshBasicMaterial map={a.b} color={new THREE.Color(s.glow*1.05,s.glow*.98,s.glow*.9)}/></mesh></group>
    <mesh position={[dr[0],dr[1]+dr[3]/2-dr[3]*(1-dk)/2,-.03]} scale={[1,Math.max(.001,1-dk),1]}><planeGeometry args={[dr[2],dr[3]]}/><meshBasicMaterial map={a.d} color={gr}/></mesh>
    <mesh geometry={geo}><meshBasicMaterial map={a.g} transparent alphaTest={.25} color={gr}/></mesh></>}
  </T3>
  <AbsoluteFill style={{background:'linear-gradient(180deg,rgba(10,8,12,.9) 12%,rgba(10,8,12,.72) 30%,transparent 42%),linear-gradient(0deg,rgba(10,8,12,.96) 24%,rgba(10,8,12,.6) 42%,transparent 52%)',opacity:s.txt}}/>
  <div style={{position:'absolute',left:80,top:288,opacity:s.tx,textShadow:'0 2px 16px rgba(0,0,0,.75)'}}><Rise p={s.t}><Big size={112} style={{fontVariantNumeric:'lining-nums'}}>April 1, 1976</Big></Rise>
   <div style={{marginTop:10}}><N p={s.n1} n="Steve Jobs"/><N p={s.n2} n="Steve Wozniak"/><N p={s.n3} n="Ronald Wayne" w={s.w}/><Rise p={s.m}><Big size={120} style={{color:'#FFCB5C',fontVariantNumeric:'lining-nums',marginTop:6}}>$800</Big></Rise></div></div>
  <Credit o={s.t*s.txt}>The Jobs family home. Photo: Mathieu Thouvenin, CC BY-SA 2.0</Credit>
  </AbsoluteFill>};

/* 5 — Apple I: the photographed board, its chips raised to real height */
const BW=10,BH=BW/board.aspect;
function pinGeo(){const pos:number[]=[],nor:number[]=[],idx:number[]=[];const add=(x:number,y:number,w:number,d:number,h:number)=>{const g=new THREE.BoxGeometry(w,d,h),p=g.attributes.position,n=g.attributes.normal,b=pos.length/3;for(let i=0;i<p.count;i++){pos.push(x+p.getX(i),y+p.getY(i),h/2+p.getZ(i));nor.push(n.getX(i),n.getY(i),n.getZ(i))}for(let i=0;i<g.index!.count;i++)idx.push(b+g.index!.getX(i))};
  for(const [x0,y0,x1,y1,h] of board.chips as number[][]){if(h>1.3)continue;const w=(x1-x0)*BW,d=(y1-y0)*BH,cx=((x0+x1)/2-.5)*BW,cy=(.5-(y0+y1)/2)*BH,v=d>w,L=v?d:w,n=Math.max(4,Math.round(L/.0646)),H=.135*h*.55;for(let i=0;i<n;i++){const o=(i-(n-1)/2)*.0646*.97;for(const k of [-1,1])v?add(cx+k*(w/2+.012),cy+o,.026,.026,H):add(cx+o,cy+k*(d/2+.012),.026,.026,H)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setIndex(idx);return g}
function boardGeo(){
  const pos:number[]=[],uv:number[]=[],nor:number[]=[],idx:number[]=[];
  const add=(g:THREE.BufferGeometry,cx:number,cy:number,z:number,inset:number,cyl=false)=>{const p=g.attributes.position,n=g.attributes.normal,b=pos.length/3;g.computeBoundingBox();const bb=g.boundingBox!;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);pos.push(cx+x,cy+y,z+p.getZ(i));nor.push(n.getX(i),n.getY(i),n.getZ(i));const top=n.getZ(i)>.5||cyl;const k=1-inset;top?uv.push((cx+x*k)/BW+.5,(cy+y*k)/BH+.5):uv.push((cx+bb.max.x*.72)/BW+.5,(cy+bb.max.y*.1)/BH+.5)}
    const q=g.index!;for(let i=0;i<q.count;i++)idx.push(b+q.getX(i));};
  for(const [x0,y0,x1,y1,h] of board.chips as number[][]){const w=(x1-x0)*BW,d=(y1-y0)*BH,H=.135*h;add(new THREE.BoxGeometry(w,d,H),((x0+x1)/2-.5)*BW,(.5-(y0+y1)/2)*BH,H/2,.05)}
  for(const [x0,y0,x1,y1] of board.caps as number[][]){const w=(x1-x0)*BW,r=(y1-y0)*BH/2;const g=new THREE.CylinderGeometry(r,r,w,40,1);g.rotateZ(Math.PI/2);add(g,((x0+x1)/2-.5)*BW,(.5-(y0+y1)/2)*BH,r*.96,.05,true)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setIndex(idx);return g}
export const Board=()=>{
  const s=useGsap({x:-3.9,y:-2.0,z:1.7,lx:-3.55,ly:.1,lz:0,o:0,lx2:-6,a1:0,a2:0,a3:0,ao:1,t:0,p:0,c:0,out:1},(tl,s)=>{
    tl.to(s,{o:1,duration:.35},0).to(s,{x:-.6,y:-3.4,z:1.35,lx:-.2,ly:-.3,lz:.1,duration:4.6,ease:'sine.inOut'},0).to(s,{x:3.6,y:-2.6,z:1.5,lx:3.1,ly:.9,duration:2.1,ease:'sine.inOut'},4.4)
     .to(s,{x:1.2,y:-13.6,z:16,lx:0,ly:-.2,lz:0,duration:2.2,ease:'power3.inOut'},6.2).to(s,{x:-1.2,duration:3.4,ease:'sine.inOut'},8.1).to(s,{lx2:7,duration:7,ease:'sine.inOut'},0)
     .to(s,{a1:1,duration:.5,ease:'power4.out'},3.1).to(s,{a2:1,duration:.5,ease:'power4.out'},4.0).to(s,{a3:1,duration:.5,ease:'power4.out'},4.97).to(s,{ao:0,duration:.3},6.45)
     .to(s,{t:1,...E4},6.8).to(s,{c:1,...E4},7.7).to(s,{p:1,duration:2.2,ease:'power2.out'},7.8).to(s,{out:0,duration:.35,ease:'power1.in'},11.05);});
  const a=useLoaded('boardtex',()=>tex('board.jpg'));const g=useMemo(boardGeo,[]);const pg=useMemo(pinGeo,[]);
  return <AbsoluteFill style={{background:'#000',opacity:s.out}}><AbsoluteFill style={{opacity:s.o}}><T3 shadows><Cam x={s.x} y={s.y} z={s.z} lx={s.lx} ly={s.ly} lz={s.lz} fov={FOV} upz sh={130} k={1-.1*s.t}/>
    <ambientLight intensity={.95}/><directionalLight position={[-3,7,8]} intensity={2.1} color="#fff0dc" castShadow shadow-mapSize={[1536,1536]} shadow-camera-left={-6} shadow-camera-right={6} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-bias={-.0006}/>
    <pointLight position={[s.lx2,-1.6,1.1]} intensity={3.6} distance={5} color="#ffc27a"/>
    {a&&<><mesh receiveShadow><planeGeometry args={[BW,BH]}/><meshStandardMaterial map={a} roughness={.62} metalness={.05}/></mesh>
     <mesh position={[0,0,-.06]}><boxGeometry args={[BW,BH,.1]}/><meshStandardMaterial color="#0d2a1c" roughness={.8}/></mesh>
     <mesh geometry={pg} castShadow><meshStandardMaterial color="#c9c5ba" roughness={.35} metalness={.35}/></mesh><mesh geometry={g} castShadow receiveShadow><meshStandardMaterial map={a} roughness={.45} metalness={.08}/></mesh></>}
  </T3></AbsoluteFill>
  <AbsoluteFill style={{background:'linear-gradient(0deg,rgba(0,0,0,.96) 34%,rgba(0,0,0,.72) 54%,transparent 72%)',opacity:s.a1*s.ao}}/>
  <div style={{position:'absolute',left:80,top:780,opacity:s.ao}}>{['No screen.','No keyboard.','No case.'].map((t,i)=><Rise key={t} p={[s.a1,s.a2,s.a3][i]}><Big size={116} style={{lineHeight:1.12}}>{t}</Big></Rise>)}</div>
  <Head p={s.t} q={s.c} title="Apple I" size={120} date={<span style={{fontSize:100}}>{'$'+(666.66*s.p).toFixed(2)}</span>}/>
  <Credit o={s.t}>Smithsonian collection. Photo: Blakespot, CC0</Credit></AbsoluteFill>};

/* photographed machines as relief: pixel depth pushes the photo forward */
function relief(img:HTMLImageElement,W:number,H:number,amp:number){const c=document.createElement('canvas');const nx=230,ny=Math.round(230*H/W);c.width=nx+1;c.height=ny+1;const x=c.getContext('2d',{willReadFrequently:true})!;x.drawImage(img,0,0,nx+1,ny+1);const d=x.getImageData(0,0,nx+1,ny+1).data;const g=new THREE.PlaneGeometry(W,H,nx,ny);const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,d[i*4]/255*amp);return g}
const useScreen=(year:number,t:number,mode:'color'|'bw',on:number)=>{const o=useMemo(()=>{const c=document.createElement('canvas');c.width=1200;c.height=850;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return {c,t}},[]);drawScreen(o.c.getContext('2d')!,1200,850,year,t,mode,on);o.t.needsUpdate=true;return o.t};
const tube=(w:number,h:number)=>{const s=new THREE.Shape(),x=w/2,y=h/2,b=.035*w,r=.07*w;s.moveTo(-x+r,-y);s.quadraticCurveTo(0,-y-b,x-r,-y);s.quadraticCurveTo(x,-y,x,-y+r);s.quadraticCurveTo(x+b*.7,0,x,y-r);s.quadraticCurveTo(x,y,x-r,y);s.quadraticCurveTo(0,y+b*.35,-x+r,y);s.quadraticCurveTo(-x,y,-x,y-r);s.quadraticCurveTo(-x-b*.5,0,-x,-y+r);s.quadraticCurveTo(-x,-y,-x+r,-y);const g=new THREE.ShapeGeometry(s,20);const p=g.attributes.position,u=g.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,p.getX(i)/(w*1.04)+.5,p.getY(i)/(h*1.07)+.5);return g};


const Obj:React.FC<any>=({a,c=1})=>a&&<mesh geometry={a.g}><meshBasicMaterial map={a.m} transparent alphaTest={.4} color={new THREE.Color(c,c,c)}/></mesh>;
const useObj=(k:string,m:string,d:string,W:number,H:number,amp:number)=>useLoaded<any>(k,async()=>{const [t,e]=await Promise.all([tex(m),tex(d)]);return {m:t,g:relief(e.image as any,W,H,amp)}});

/* 6 — Apple II */
export const AppleII=()=>{const H=6,W=6*1342/1790,u=H/1790;const f=useCurrentFrame();
  const sc=[(614-671)*u,(895-545)*u,770*u,548*u];
  const s=useGsap({o:0,x:-4.2,y:-1.2,z:16.2,lx:0,ly:.5,on:0,t:0,a:0,b:0,yr:1977,txt:1,k:.82,sh:170},(tl,s)=>{
    tl.to(s,{o:1,duration:.4},0).to(s,{x:3,y:.5,z:15.2,duration:4.1,ease:'sine.inOut'},0).to(s,{on:1,duration:.28,ease:'power3.out'},.5)
     .to(s,{t:1,...E4},.35).to(s,{a:1,...E4},.8).to(s,{b:1,...E4},1.5).to(s,{txt:0,duration:.3},4)
     .to(s,{x:sc[0],y:sc[1],z:4.24,lx:sc[0],ly:sc[1],duration:1.8,ease:'power3.in'},4.2).to(s,{k:1,sh:0,duration:1.7,ease:'power2.in'},4.3).to(s,{yr:1984,duration:1.15,ease:'none'},4.7);});
  const a=useObj('a2','a2.png','a2d.png',W,H,.95);
  const st=useScreen(Math.floor(s.yr+.001),f/30,'color',s.on);const tg=useMemo(()=>tube(sc[2],sc[3]),[]);
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:s.o}}><T3><Cam x={s.x} y={s.y} z={s.z} lx={s.lx} ly={s.ly} fov={FOV} k={s.k} sh={s.sh}/>
   <Obj a={a}/>{a&&<mesh geometry={tg} position={[sc[0],sc[1],.47]}><meshBasicMaterial map={st} transparent opacity={s.on>0?1:0}/></mesh>}</T3></AbsoluteFill>
   <Head p={s.t} q={s.a} o={s.txt} title="Apple II" date="April 1977"/>
   <Credit o={s.b*s.txt}>Photo: Rama and Musée Bolo, CC BY-SA 2.0 FR</Credit></AbsoluteFill>};

/* 7 — Macintosh, pulled straight out of the same pixels */
export const Mac=()=>{const W=7.6,H=W*1438/1554,u=W/1554;const f=useCurrentFrame();
  const sc=[(643-777)*u,(719-445)*u,612*u,448*u];
  const s=useGsap({x:sc[0],y:sc[1],z:4.81,lx:sc[0],ly:sc[1],t:0,a:0,b:0,o:1,k:1,sh:0},(tl,s)=>{
    tl.to(s,{k:.84,sh:170,duration:2,ease:'power4.out'},0).to(s,{x:-3.6,y:.3,z:17.6,lx:.1,ly:.6,duration:2,ease:'power4.out'},0).to(s,{x:3.2,duration:7,ease:'sine.inOut'},1.3)
     .to(s,{t:1,...E4},1.1).to(s,{a:1,...E4},1.6).to(s,{b:1,...E4},4).to(s,{o:0,duration:.5,ease:'power2.inOut'},7.9);});
  const a=useObj('mac','mac.png','macd.png',W,H,1.1);
  const st=useScreen(1984,f/30,'bw',1);const tg=useMemo(()=>tube(sc[2],sc[3]),[]);
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:s.o}}><T3><Cam x={s.x} y={s.y} z={s.z} lx={s.lx} ly={s.ly} fov={FOV} k={s.k} sh={s.sh}/>
   <Obj a={a}/>{a&&<mesh geometry={tg} position={[sc[0],sc[1],.43]}><meshBasicMaterial map={st}/></mesh>}</T3>
   <Head p={s.t} q={s.a} title="Macintosh" date="January 24, 1984"/>
   <Credit o={s.a}>Photo: Sailko, CC BY 3.0</Credit></AbsoluteFill></AbsoluteFill>};

/* 8 — the fall and the return: one black cube */
export const Next=()=>{const W=7,H=7*1548/1541;const lg=[1.21,-2.33];
  const s=useGsap({o:0,x:5.5,y:3,z:18.5,lx:0,ly:.6,c:.0,t:0,a:0,b:0,o1:1,t2:0,a2:0,b2:0},(tl,s)=>{
    tl.to(s,{o:1,duration:.4},0).to(s,{c:.55,duration:1.2,ease:'power2.inOut'},.1).to(s,{x:1,y:1.4,z:16.6,duration:2.2,ease:'sine.inOut'},0)
     .to(s,{t:1,...E4},.25).to(s,{a:1,...E4},.75).to(s,{o1:0,duration:.3},2.35)
     .to(s,{x:lg[0]-.4,y:lg[1]+.2,z:4.6,lx:lg[0],ly:lg[1]-.35,duration:1.5,ease:'power2.inOut'},1.75).to(s,{c:.95,duration:1,ease:'power1.inOut'},2.1)
     .to(s,{x:-3.4,y:1.3,z:16.8,lx:0,ly:.6,duration:1.2,ease:'power3.inOut'},4.15).to(s,{c:1.25,duration:1},4.3).to(s,{x:3.2,duration:4.4,ease:'sine.inOut'},5.1)
     .to(s,{t2:1,...E4},4.85).to(s,{a2:1,...E4},6.5).to(s,{o:0,duration:.3,ease:'power2.in'},9.3);});
  const a=useObj('next','next.png','nextd.png',W,H,1.5);
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:s.o}}><T3><Cam x={s.x} y={s.y} z={s.z} lx={s.lx} ly={s.ly} fov={FOV} k={.86} sh={170}/><Obj a={a} c={s.c}/></T3>
   <Head p={s.t} q={s.a} o={s.o1} title="1985" size={143} date="Steve Jobs starts NeXT"/>
   <Head p={s.t2} q={s.a2} title="1997" size={143} date="Apple buys NeXT"/>
   <Credit o={s.a}>Photo: All About Apple Museum, CC BY-SA 3.0</Credit></AbsoluteFill></AbsoluteFill>};

/* 9 — iMac */
export const IMac=()=>{const W=7,H=7*1438/1554;
  const s=useGsap({o:0,x:-5.5,y:1.6,z:12,ly:.62,g:0,t:0,a:0,b:0,out:1},(tl,s)=>{tl.to(s,{o:1,duration:.15},0).to(s,{z:17,duration:1.3,ease:'power4.out'},0).to(s,{x:3.6,y:.2,duration:6,ease:'sine.inOut'},0).to(s,{g:1,duration:1.2},.1)
    .to(s,{t:1,...E4},.3).to(s,{a:1,...E4},.75).to(s,{b:1,...E4},2.6).to(s,{z:3.2,out:0,duration:.5,ease:'power3.in'},5.5);});
  const a=useObj('imac','imac.png','imacd.png',W,H,1.7);
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:s.o*s.out}}><AbsoluteFill style={{background:'radial-gradient(ellipse 62% 36% at 52% 43%,rgba(0,126,158,.62),rgba(0,60,80,.2) 60%,transparent)',opacity:s.g}}/>
   <T3><Cam x={s.x} y={s.y} z={s.z} lx={0} ly={s.ly} fov={FOV} k={.83} sh={140}/><Obj a={a}/></T3>
   <Head p={s.t} q={s.a} title="iMac" size={143} date="August 1998"/>
   <Credit o={s.a}>Photo: Rama, edited by David Fuchs, CC BY-SA 4.0</Credit></AbsoluteFill></AbsoluteFill>};

/* 10 — iPod, spun upright */
export const IPod=()=>{const W=14,H=W*1850/2596;
  const s=useGsap({o:0,r:.35,z:8,x:-2.5,y:-2,t:0,a:0,b:0,n:0,out:1},(tl,s)=>{tl.to(s,{o:1,duration:.15},0).to(s,{r:-.9,z:22.8,duration:1.9,ease:'power4.out'},0).to(s,{x:2.6,y:-1,duration:6,ease:'sine.inOut'},0).to(s,{r:-1.03,duration:4,ease:'sine.inOut'},1.8)
    .to(s,{t:1,...E4},.4).to(s,{a:1,...E4},.85).to(s,{b:1,duration:.8,ease:'power4.out'},1.9).to(s,{n:1000,duration:1.7,ease:'power2.out'},1.9).to(s,{out:0,duration:.35,ease:'power2.in'},5.65);});
  const a=useObj('ipod','ipod.png','ipodd.png',W,H,1.5);
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:s.o*s.out}}><AbsoluteFill style={{background:'radial-gradient(ellipse 60% 36% at 50% 43%,rgba(196,120,60,.42),transparent)'}}/>
   <T3><Cam x={s.x} y={s.y} z={s.z} lx={.35} ly={.75} fov={FOV} k={.8} sh={130}/><group rotation={[0,0,s.r]}><group position={[.75,-.55,0]}><Obj a={a}/></group></group></T3>
   <Head p={s.t} q={s.a} title="iPod" size={143} date="October 23, 2001"/>
   <Credit o={s.a}>Photo: Blake Patterson, CC BY 2.0</Credit></AbsoluteFill></AbsoluteFill>};

/* 11 and 12 — iPhone, and then only its light */
const PW=6.6,PH=10,LOGO=[.36,.35];
export const IPhone=()=>{const s=useGsap({o:0,x:-.45,y:0,z:8.2,lx:.1,ly:.1,t:0,a:0,b:0,txt:1},(tl,s)=>{tl.to(s,{o:1,duration:.25},0).to(s,{z:10.3,lx:0,ly:0,duration:1.6,ease:'power3.out'},0).to(s,{x:.5,duration:5,ease:'sine.inOut'},0)
    .to(s,{t:1,...E4},.5).to(s,{a:1,...E4},1).to(s,{b:1,...E4},3.3).to(s,{txt:0,duration:.4},5).to(s,{x:LOGO[0],y:LOGO[1],z:3.7,lx:LOGO[0],ly:LOGO[1]-.35,duration:1.75,ease:'power2.inOut'},4.85);});
  const a=useObj('iphone','iphone.jpg','iphoned.png',PW,PH,.8);
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:s.o}}><T3><Cam x={s.x} y={s.y} z={s.z} lx={s.lx} ly={s.ly} fov={FOV} sh={150+90*(1-s.txt)}/><Obj a={a} c={.92}/></T3>
   <AbsoluteFill style={{background:'linear-gradient(0deg,rgba(6,6,9,.97) 36%,rgba(6,6,9,.78) 52%,transparent 66%)',opacity:s.txt}}/><AbsoluteFill style={{background:'linear-gradient(0deg,#000 8%,transparent 30%)'}}/>
   <Head top={790} p={s.t} q={s.a} o={s.txt} title="iPhone" size={140} date="June 29, 2007"/>
   <Credit o={s.a*s.txt}>Photo: Andrew, Flickr, CC BY-SA 2.0</Credit></AbsoluteFill></AbsoluteFill>};
export const Jobs=()=>{const s=useGsap({v:0,c:.92,z:3.7,t:0,a:0,out:1},(tl,s)=>{tl.to(s,{v:1,c:.8,duration:1.6,ease:'power2.inOut'},0).to(s,{z:4.3,duration:7.2,ease:'sine.inOut'},0).to(s,{t:1,duration:1.4,ease:'power3.out'},1.3).to(s,{a:1,duration:1.4,ease:'power3.out'},2.2).to(s,{out:0,duration:.8,ease:'power1.in'},6.35);});
  const a=useObj('iphone','iphone.jpg','iphoned.png',PW,PH,.8);
  return <AbsoluteFill style={{background:'#000',opacity:s.out}}><T3><Cam x={LOGO[0]} y={LOGO[1]} z={s.z} lx={LOGO[0]} ly={LOGO[1]-.35} fov={FOV} sh={240}/><Obj a={a} c={s.c}/></T3>
   <AbsoluteFill style={{background:'radial-gradient(circle at 50% 28.5%,transparent 9%,rgba(0,0,0,.97) 27%)',opacity:s.v}}/>
   <div style={{position:'absolute',left:0,width:960,top:832,textAlign:'center',opacity:s.t}}><Big size={116}>Steve Jobs</Big><div style={{opacity:s.a}}><Big size={62} style={{marginTop:14,fontVariantNumeric:'lining-nums'}}>1955 – 2011</Big></div></div></AbsoluteFill>};

/* 13 — Apple Park */
export const Park=()=>{const W=10*1392/1726,H=10;
  const s=useGsap({o:0,x:-1,y:1.1,z:9.6,ly:.5,t:0,a:0,b:0,n:0,out:1},(tl,s)=>{tl.to(s,{o:1,duration:.9},0).to(s,{x:.75,y:-.35,z:8,ly:-.1,duration:7.8,ease:'sine.inOut'},0).to(s,{t:1,...E4},.6).to(s,{a:1,...E4},1.2).to(s,{n:1,duration:4.2,ease:'power3.inOut'},1.2).to(s,{b:1,...E4},4.2).to(s,{out:0,duration:.4,ease:'power2.in'},7.4);});
  const a=useObj('park','park.jpg','parkd.png',W,H,1.7);
  const n='$'+Math.round(1e12*Math.pow(s.n,6)).toLocaleString('en-US');
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:s.o*s.out}}><T3><Cam x={s.x} y={s.y} z={s.z} lx={s.x*.35} ly={s.ly} fov={FOV} sh={70}/><Obj a={a} c={.95}/></T3>
   <AbsoluteFill style={{background:'linear-gradient(180deg,rgba(14,9,4,.9) 10%,rgba(14,9,4,.7) 28%,transparent 42%),linear-gradient(0deg,rgba(0,0,0,.95) 22%,rgba(0,0,0,.55) 42%,transparent 54%)'}}/>
   <Head p={s.t} q={s.a} title="August 2018" size={112} date={<span style={{fontSize:88,fontVariantNumeric:'lining-nums tabular-nums',letterSpacing:'-.03em',whiteSpace:'nowrap'}}>{n}</span>}/>
   <Credit o={s.a}>Apple Park. Photo: Nils Huenerfuerst, CC0</Credit></AbsoluteFill></AbsoluteFill>};

/* 14 — every light a device */
const COL=['#8fe07a','#ffd257','#ff9d45','#ff6a6c','#c77be0','#55c4ff'].map(c=>new THREE.Color(c));
export const Globe=()=>{
  const s=useGsap({o:0,n:0,r:0,z:7,t:0,a:0,out:1},(tl,s)=>{tl.to(s,{o:1,duration:.2},0).to(s,{z:14,duration:2.2,ease:'power3.out'},0).to(s,{r:1,duration:5.4,ease:'none'},0).to(s,{n:1,duration:2.9,ease:'power2.inOut'},.2).to(s,{t:1,...E4},.5).to(s,{a:1,...E4},1.3).to(s,{z:17,out:0,duration:.6,ease:'power2.in'},4.8);});
  const g=useLoaded<any>('dots',async()=>{const j=await (await fetch(staticFile('land50.json'))).json();const c=document.createElement('canvas');c.width=1440;c.height=720;const x=c.getContext('2d',{willReadFrequently:true})!;x.fillStyle='#fff';
    for(const f of j.features){const ps=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;for(const p of ps){x.beginPath();for(const r of p){r.forEach((q:number[],i:number)=>i?x.lineTo((q[0]+180)*4,(90-q[1])*4):x.moveTo((q[0]+180)*4,(90-q[1])*4));x.closePath()}x.fill('evenodd')}}
    const d=x.getImageData(0,0,1440,720).data;const pos:number[]=[],col:number[]=[],ord:number[]=[];const N=42000;
    for(let i=0;i<N;i++){const y=1-2*(i+.5)/N,la=Math.asin(y),lo=(i*2.399963)%(2*Math.PI)-Math.PI;const px=Math.floor((lo/Math.PI+1)*720)%1440,py=Math.min(719,Math.floor((.5-la/Math.PI)*720));if(d[(py*1440+px)*4+3]<128||la<-1.08)continue;const R=3.1;pos.push(R*Math.cos(la)*Math.sin(lo),R*y,R*Math.cos(la)*Math.cos(lo));const k=COL[Math.floor(random('c'+i)*6)];col.push(k.r,k.g,k.b);ord.push(random('o'+i))}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('col',new THREE.Float32BufferAttribute(col,3));g.setAttribute('ord',new THREE.Float32BufferAttribute(ord,1));return g});
  const m=useMemo(()=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{n:{value:0}},vertexShader:'attribute vec3 col;attribute float ord;uniform float n;varying vec3 c;varying float o;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vec3 N=normalize(normalMatrix*normalize(position));float f=smoothstep(-.05,.45,N.z);float a=smoothstep(ord,ord+.06,n*1.06);float fl=1.+1.6*a*(1.-smoothstep(ord+.06,ord+.2,n*1.06));c=mix(vec3(.16,.2,.25),col*(.8+.35*fl),a);o=f*(.55+.45*a);gl_PointSize=(62.+34.*a*fl)/-p.z;gl_Position=projectionMatrix*p;}',
    fragmentShader:'varying vec3 c;varying float o;void main(){float d=length(gl_PointCoord-.5);float a=1.-smoothstep(.32,.5,d);gl_FragColor=vec4(c,a*o);}'}),[]);m.uniforms.n.value=s.n;
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:s.o*s.out}}><T3><Cam x={0} y={1} z={s.z} lx={0} ly={.4} fov={FOV} k={.82} sh={115}/><Stars o={.6}/><mesh><sphereGeometry args={[3.04,64,48]}/><meshBasicMaterial color="#05080d"/></mesh>
   <group rotation={[.28,1.9-s.r*1.5,0]}>{g&&<points geometry={g} material={m}/>}</group></T3>
   <Head p={s.t} q={s.a} title={<span style={{fontVariantNumeric:'lining-nums tabular-nums'}}>{(2.5*s.n).toFixed(1)} billion</span>} size={128} date="Apple devices in use, 2026"/></AbsoluteFill></AbsoluteFill>};
