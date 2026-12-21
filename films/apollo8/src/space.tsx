import React,{useMemo,useLayoutEffect} from 'react';
import {useVideoConfig,staticFile,random} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {useLoaded} from './lib';
import {Stars,NOISE} from './common';

/* Units here are kilometres, with the Moon's centre at the origin. The near side faces +Z, where the Earth is.
   The spacecraft is drawn in its own layer in metres (craft.tsx) with the same camera direction, so both stay sharp. */
export type V3=[number,number,number];
export const MOON_R=1737.4, EARTH_R=6371, EARTH_D=384400;
export const V=(a:V3)=>new THREE.Vector3(...a);
export const nrm=(a:V3):V3=>{const v=V(a).normalize();return [v.x,v.y,v.z]};

/* a camera with its own near and far planes (the shared Cam in lib.tsx is fixed at 0.02–600) */
export const CamK:React.FC<{p:V3;l:V3;up?:V3;fov:number;near:number;far:number}>=({p,l,up=[0,1,0],fov,near,far})=>{
  const {camera,size}=useThree();
  useLayoutEffect(()=>{const c=camera as THREE.PerspectiveCamera;c.fov=fov;c.near=near;c.far=far;c.aspect=size.width/size.height;c.position.set(...p);c.up.set(...up);c.lookAt(...l);c.zoom=1;c.clearViewOffset();c.updateProjectionMatrix();c.updateMatrixWorld();});
  return null};

/* ---------- the Moon: a height and brightness map made once from about 11,000 craters ---------- */
const MW=4096,MH=2048,KM=2*Math.PI*MOON_R/MW;
const ss=(a:number,b:number,x:number)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const useMoonMap=()=>useLoaded<THREE.DataTexture>('moonmap',async()=>{
  const h=new Float32Array(MW*MH),a=new Float32Array(MW*MH),mare=new Float32Array(MW*MH);
  const cosL=new Float32Array(MH);for(let y=0;y<MH;y++)cosL[y]=Math.cos((.5-(y+.5)/MH)*Math.PI);
  /* runs over the pixels near a point on the sphere and calls f(i, distance in km, bearing) */
  const near=(lat0:number,lon0:number,ext:number,f:(i:number,d:number,b:number)=>void)=>{
    const cy=(.5-lat0/Math.PI)*MH,cx=lon0/(2*Math.PI)*MW,ry=Math.ceil(ext/KM)+1,rx=Math.min(MW/2,Math.ceil(ext/(KM*Math.max(Math.cos(lat0),.03)))+1);
    for(let y=Math.max(0,Math.floor(cy-ry));y<Math.min(MH,Math.ceil(cy+ry));y++){const lat=(.5-(y+.5)/MH)*Math.PI,dy=(lat-lat0)*MOON_R,cl=cosL[y];
      for(let xx=Math.floor(cx-rx);xx<Math.ceil(cx+rx);xx++){const dx=((xx+.5)/MW*2*Math.PI-lon0)*MOON_R*cl;const d=Math.hypot(dx,dy);if(d>ext)continue;
        f(y*MW+((xx%MW)+MW)%MW,d,Math.atan2(dy,dx))}}};
  /* the dark lava plains, all on the near side */
  const MARIA:[number,number,number][]=[[28,-17,420],[17,-5,300],[8,22,330],[-10,-25,380],[-15,-40,260],[33,15,210],[-21,56,190],[15,58,220],[-5,-7,180],[44,-38,240],[24,30,170],[-38,-12,130]];
  MARIA.forEach(([la,lo,r],k)=>{for(let j=0;j<6;j++){const la2=la*Math.PI/180+(random('ml'+k+j)-.5)*r/MOON_R*.9,lo2=lo*Math.PI/180+(random('mo'+k+j)-.5)*r/MOON_R*1.1,r2=r*(.45+.5*random('mr'+k+j));
    near(la2,(lo2+2*Math.PI)%(2*Math.PI),r2*1.4,(i,d)=>{mare[i]=Math.max(mare[i],1-ss(r2*.75,r2*1.4,d))})}});
  const crater=(lat0:number,lon0:number,r:number,fresh:number)=>{
    const depth=Math.min(r*.36,2.6+(r-10)*.03,6),rim=depth*(r<14?.24:.15),complex=r>14,peak=r>14&&r<110;
    near(lat0,lon0,r*(fresh?6:2.6),(i,dk,b)=>{const d=dk/r;
      if(d<2.6){let p:number;
        if(d<1)p=complex?-depth*(1-ss(.5,1,d))+(peak?depth*.42*Math.exp(-((d/.13)**2)):0)+depth*.06*Math.sin(d*28)*ss(.55,.95,d):-depth*(1-d*d);
        else p=rim*.55*Math.pow(d,-3)*(1-ss(1.7,2.6,d));
        p+=rim*Math.exp(-(((d-1)/.13)**2));
        const w=d<1?.88*(1-ss(.85,1.05,d)):0;h[i]=h[i]*(1-w)+p*(1-mare[i]*.6);
        if(fresh)a[i]+=fresh*.11*Math.exp(-((d/1.25)**4));}
      if(fresh&&d>1){const n=7+Math.floor(random('rn'+lat0)*7);a[i]+=fresh*.05*Math.pow(Math.max(0,Math.cos(n*b+lat0*40)),10)*Math.pow(d,-1.3)*(1-ss(3,6,d))}});};
  const pl=(rmin:number,rmax:number,u:number)=>rmin*Math.pow(1-u*(1-(rmin/rmax)**2),-.5);
  const many=(n:number,rmin:number,rmax:number,seed:string,fresh=0)=>{const L:[number,number,number][]=[];
    for(let k=0;k<n;k++)L.push([Math.asin(2*random(seed+'a'+k)-1),random(seed+'b'+k)*2*Math.PI,pl(rmin,rmax,random(seed+'r'+k))]);
    L.sort((p,q)=>q[2]-p[2]).forEach(([la,lo,r],k)=>crater(la,lo,r,fresh&&random(seed+'f'+k)<fresh?1:0))};
  many(9,150,320,'B');many(150,30,150,'L',.05);many(1700,10,30,'M',.02);
  const data=new Uint16Array(MW*MH*2),hf=THREE.DataUtils.toHalfFloat;
  for(let i=0;i<MW*MH;i++){const al=.21-.12*mare[i]+a[i];data[2*i]=hf(h[i]*(1-.55*mare[i]));data[2*i+1]=hf(Math.min(.6,al))}
  const t=new THREE.DataTexture(data,MW,MH,THREE.RGFormat,THREE.HalfFloatType);t.wrapS=THREE.RepeatWrapping;t.wrapT=THREE.ClampToEdgeWrapping;
  t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t});

const MV='varying vec3 op;varying vec3 wp;void main(){op=position;vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const MF=`uniform sampler2D hm;uniform vec3 sun;uniform vec3 earth;uniform float ex;uniform float sunI;uniform float es;
varying vec3 op;varying vec3 wp;
${NOISE}
const float PI=3.14159265,R=${MOON_R.toFixed(1)},KM=${KM.toFixed(5)};
vec2 uvOf(vec3 p){return vec2(atan(p.x,p.z)/(2.*PI),.5-asin(clamp(p.y,-1.,1.))/PI);}
float Hl(vec2 uv,float l){return textureLod(hm,uv,l).r;}
float det(vec3 p){return fbm(p*900.)*.35+fbm(p*3800.+5.)*.06;}
vec3 h3(vec3 c){return fract(sin(vec3(dot(c,vec3(127.1,311.7,74.7)),dot(c,vec3(269.5,183.3,246.1)),dot(c,vec3(113.5,271.9,124.6))))*43758.5453);}
/* slope of small bowl craters at one scale: x is the point in cell units */
vec3 bowls(vec3 x,float dens){vec3 i=floor(x),g=vec3(0.);
 for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){vec3 cc=i+vec3(a,b,c);vec3 r3=h3(cc);if(r3.z>dens)continue;
  vec3 ctr=cc+.15+.7*r3;float r=.18+.32*fract(r3.x*7.13+r3.y*3.1);vec3 q=x-ctr;float L=length(q);float d=L/r;if(d>2.2||L<1e-5)continue;
  float D=.32*r,A=.07*r;float fp=d<1.?2.*D*d/r:-3.*A*.6*pow(d,-4.)/r;fp+=A*exp(-((d-1.)/.14)*((d-1.)/.14))*(-2.*(d-1.)/.0196)/r;g+=fp*q/L;}
 return g;}
void main(){vec3 p=normalize(op);vec3 S=normalize(sun),Vv=normalize(cameraPosition-wp);
 vec2 uv=uvOf(p);vec2 u2=vec2(fract(uv.x+.5)-.5,uv.y);vec2 dx=dFdx(uv),dy=dFdy(uv),dx2=dFdx(u2),dy2=dFdy(u2);if(abs(dx2.x)<abs(dx.x))dx.x=dx2.x;if(abs(dy2.x)<abs(dy.x))dy.x=dy2.x;
 vec2 sz=vec2(${MW}.,${MH}.);float fp=max(length(dx*sz),length(dy*sz));float lod=max(0.,log2(fp));float st=max(1.,fp);
 float cl=max(cos(asin(clamp(p.y,-1.,1.))),.03);
 vec2 eu=vec2(st/sz.x,0.),ev=vec2(0.,st/sz.y);
 vec4 c0=textureGrad(hm,uv,dx,dy);
 float gx=(Hl(uv+eu,lod)-Hl(uv-eu,lod))/(2.*st*KM*cl),gy=-(Hl(uv+ev,lod)-Hl(uv-ev,lod))/(2.*st*KM);
 vec3 E=normalize(vec3(p.z,0.,-p.x)),Nn=cross(p,E);
 float e=.0004;float d0=det(p);float fade=1.-smoothstep(.6,3.,lod);
 gx+=(det(normalize(p+E*e))-d0)/(e*R)*fade;gy+=(det(normalize(p+Nn*e))-d0)/(e*R)*fade;
 vec3 bw=bowls(p*170.+3.,.38)*(1.-smoothstep(2.,3.5,lod))+bowls(p*420.,.4)*(1.-smoothstep(1.,2.5,lod))+bowls(p*1600.+9.,.6)*(1.-smoothstep(-.5,.8,lod));gx+=dot(bw,E)*.8;gy+=dot(bw,Nn)*.8;
 vec3 N=normalize(p-ex*(gx*E+gy*Nn));
 float mu0=max(dot(N,S),0.),mu=max(dot(N,Vv),0.);
 float se=dot(p,S),sh=1.;
 if(se>-.03&&se<.5){vec3 sd=normalize(S-p*se);float lodS=max(lod,1.5);float h0=Hl(uv,lodS)+.08,ta=se/sqrt(max(1.-se*se,1e-4));
  for(int i=1;i<=18;i++){float t=1.2*pow(float(i),1.75);vec3 q=normalize(p*R+sd*t);float hq=Hl(uvOf(q),max(lodS,log2(t/KM*.4)));float ray=h0+t*ta*1.-t*t/(2.*R);
   sh=min(sh,clamp((ray-hq)/(.6+t*.08)+.5,0.,1.));}}
 sh*=smoothstep(-.03,.02,se);
 float shade=mix(mu0,2.*mu0/(mu0+mu+.001),.45)*sh;
 float al=c0.g*(.92+.16*fbm(p*260.+2.));
 vec3 col=vec3(1.,.975,.95)*al*(sunI*shade+es*max(dot(p,normalize(earth)),0.)*.004);
 gl_FragColor=vec4(pow(col,vec3(1./2.2)),1.);}`;
export const Moon:React.FC<{sun:V3;ex?:number;sunI?:number;es?:number}>=({sun,ex=1.6,sunI=.95,es=1})=>{const hm=useMoonMap();
  const m=useMemo(()=>new THREE.ShaderMaterial({uniforms:{hm:{value:null},sun:{value:new THREE.Vector3()},earth:{value:new THREE.Vector3(0,0,1)},ex:{value:1},sunI:{value:1},es:{value:1}},vertexShader:MV,fragmentShader:MF}),[]);
  const g=useMemo(()=>new THREE.SphereGeometry(MOON_R,768,384),[]);
  if(!hm)return null;m.uniforms.hm.value=hm;m.uniforms.sun.value.set(...sun);m.uniforms.ex.value=ex;m.uniforms.sunI.value=sunI;m.uniforms.es.value=es;
  return <mesh geometry={g} material={m}/>};

/* ---------- the Earth: land from Natural Earth (land50.json, public domain), clouds and air in the shader (as in the Tombaugh film) ---------- */
const useEarthTex=()=>useLoaded<THREE.Texture>('earthtex',async()=>{const j=await (await fetch(staticFile('land50.json'))).json();const W=2048,H=1024;
  const land=document.createElement('canvas');land.width=W;land.height=H;const l=land.getContext('2d')!;l.fillStyle='#fff';
  for(const f of j.features){const ps=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;for(const p of ps){l.beginPath();for(const r of p){r.forEach((q:number[],i:number)=>i?l.lineTo((q[0]+180)/360*W,(90-q[1])/180*H):l.moveTo((q[0]+180)/360*W,(90-q[1])/180*H));l.closePath()}l.fill('evenodd')}}
  l.globalCompositeOperation='source-in';const g=l.createLinearGradient(0,0,0,H);
  [[0,'#f1f4f6'],[.1,'#e4eaee'],[.15,'#5d6650'],[.22,'#3f5230'],[.3,'#5e6a3c'],[.35,'#b39868'],[.4,'#c4a473'],[.45,'#466a2c'],[.53,'#2f5222'],[.6,'#8a7a4a'],[.66,'#b39a68'],[.72,'#5c6a3c'],[.84,'#6b705a'],[.88,'#e8eef2'],[1,'#f4f7f9']].forEach(([o,c])=>g.addColorStop(o as number,c as string));
  l.fillStyle=g;l.fillRect(0,0,W,H);l.globalCompositeOperation='source-atop';
  for(let i=0;i<2600;i++){const x=random('ex'+i)*W,y=random('ey'+i)*H,r=6+random('er'+i)*40,k=random('ek'+i);const gr=l.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,k>.5?'rgba(40,52,24,.35)':'rgba(190,160,110,.3)');gr.addColorStop(1,'rgba(0,0,0,0)');l.fillStyle=gr;l.fillRect(x-r,y-r,r*2,r*2)}
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d')!;const sea=x.createLinearGradient(0,0,0,H);sea.addColorStop(0,'#0e2b4c');sea.addColorStop(.5,'#0a3260');sea.addColorStop(1,'#0e2b4c');x.fillStyle=sea;x.fillRect(0,0,W,H);
  x.filter='blur(6px)';x.globalAlpha=.55;x.drawImage(land,0,0);x.globalAlpha=1;x.filter='none';x.drawImage(land,0,0);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.NoColorSpace;t.anisotropy=8;return t});
const EV='varying vec3 op;varying vec3 wn;varying vec3 wp;varying vec2 vu;void main(){vu=uv;op=position;wn=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const EF=`uniform sampler2D map;uniform vec3 sun;uniform float t;uniform float glow;varying vec3 op;varying vec3 wn;varying vec3 wp;varying vec2 vu;
${NOISE}
void main(){vec3 p=normalize(op);vec3 N=normalize(wn),S=normalize(sun),V=normalize(cameraPosition-wp);
 vec3 base=texture2D(map,vu).rgb;float land=smoothstep(-.02,.08,base.r-base.b+.04);
 float n=fbm(p*5.+vec3(t*.015,0.,0.)),n2=fbm(p*14.+3.),n3=fbm(p*40.+7.);
 float cl=smoothstep(.5,.8,n*.72+n2*.38+n3*.12)*.95;cl=max(cl,smoothstep(.6,.9,abs(p.y))*.5*smoothstep(.45,.7,n2));
 float d=dot(N,S),li=max(d,0.);vec3 H=normalize(S+V);float nh=max(dot(N,H),0.);
 vec3 col=base*(li*1.2+.008)+(1.-land)*(vec3(1.,.93,.8)*pow(nh,90.)*1.4+vec3(.5,.6,.7)*pow(nh,10.)*.1)*(1.-cl)*li;
 col=mix(col,vec3(.97,.98,1.)*(li*1.15+.01),cl);
 float f=1.-max(dot(N,V),0.);col=mix(col,vec3(.32,.58,1.)*(li*1.1+.03),pow(f,2.2)*.7*smoothstep(-.25,.3,d));
 col+=vec3(1.,.5,.2)*pow(1.-abs(d),14.)*.12*smoothstep(-.15,.1,d);
 col+=vec3(1.,.72,.42)*glow*(.25+.75*li)*.25;
 gl_FragColor=vec4(col,1.);}`;
const PV='varying vec3 op;varying vec3 wn;varying vec3 wp;void main(){op=position;wn=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const AF=`uniform vec3 sun;uniform float glow;varying vec3 op;varying vec3 wn;varying vec3 wp;void main(){vec3 V=normalize(cameraPosition-wp);vec3 N=normalize(wn);float f=1.-abs(dot(N,V));vec3 S=normalize(sun);
 float lit=smoothstep(-.35,.3,dot(N,S));float a=(pow(f,3.)*.35+pow(f,10.)*1.3)*lit;gl_FragColor=vec4(vec3(.36,.62,1.)*a+vec3(1.,.7,.4)*glow*pow(f,2.)*.6,1.);}`;
export const Earth:React.FC<{p:V3;sun:V3;rot?:number;tilt?:number;t?:number;glow?:number;r?:number}>=({p,sun,rot=0,tilt=.41,t=0,glow=0,r=EARTH_R})=>{const tx=useEarthTex();
  const m=useMemo(()=>new THREE.ShaderMaterial({uniforms:{map:{value:null},sun:{value:new THREE.Vector3()},t:{value:0},glow:{value:0}},vertexShader:EV,fragmentShader:EF}),[]);
  const a=useMemo(()=>new THREE.ShaderMaterial({uniforms:{sun:{value:new THREE.Vector3()},glow:{value:0}},vertexShader:PV,fragmentShader:AF,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.BackSide}),[]);
  if(!tx)return null;m.uniforms.map.value=tx;m.uniforms.t.value=t;m.uniforms.sun.value.set(...sun);m.uniforms.glow.value=glow;a.uniforms.sun.value.set(...sun);a.uniforms.glow.value=glow;
  return <group position={p}><mesh material={m} rotation={[tilt,rot,0]}><sphereGeometry args={[r,192,128]}/></mesh><mesh material={a}><sphereGeometry args={[r*1.035,128,96]}/></mesh></group>};

/* ---------- the far layer: Moon, Earth and stars, seen from cam (km) ---------- */
export type SkyP={cam:V3;look:V3;up:V3;fov:number;sun:V3;earth?:V3|null;earthRot?:number;earthGlow?:number;stars?:number;moon?:boolean;ex?:number;sunI?:number};
export const Sky:React.FC<SkyP>=({cam,look,up,fov,sun,earth=[0,0,EARTH_D],earthRot=0,earthGlow=0,stars=.5,moon=true,ex,sunI})=>{const {width,height}=useVideoConfig();
  const far=Math.max(1e6,earth?V(earth).distanceTo(V(cam))*1.5:0);
  return <ThreeCanvas width={width} height={height} gl={{antialias:true,toneMapping:THREE.NoToneMapping} as any} dpr={1} style={{position:'absolute',left:0,top:0}}>
    <CamK p={cam} l={look} up={up} fov={fov} near={2} far={far}/>
    {stars>0&&<group position={cam} scale={3000}><Stars o={stars} n={2600} size={2.2}/></group>}
    {moon&&<Moon sun={sun} ex={ex} sunI={sunI}/>}
    {earth&&<Earth p={earth} sun={sun} rot={earthRot} glow={earthGlow}/>}
  </ThreeCanvas>};

/* a frame on the Moon: up is away from the centre, fwd is the direction of travel */
export const frameAt=(up:V3,fwd:V3)=>{const U=V(up).normalize();const F=V(fwd);F.sub(U.clone().multiplyScalar(F.dot(U))).normalize();const Rt=new THREE.Vector3().crossVectors(F,U);
  return {U,F,Rt,at:(x:number,y:number,z:number)=>Rt.clone().multiplyScalar(x).add(U.clone().multiplyScalar(y)).add(F.clone().multiplyScalar(z))}};
export const arr=(v:THREE.Vector3):V3=>[v.x,v.y,v.z];
