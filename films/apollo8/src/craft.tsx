import React,{useMemo,useLayoutEffect} from 'react';
import {useVideoConfig,random} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {CamK,V3,V,MOON_R} from './space';

/* The Apollo command and service module, in metres, built along +Y: the engine bell points to -Y, the capsule's tip to +Y.
   Sizes follow the real craft: 3.9 m wide, about 11 m long, the capsule a cone of about 32 degrees. */
const lathe=(pts:[number,number][],n=128)=>new THREE.LatheGeometry(pts.map(([r,y])=>new THREE.Vector2(r,y)),n);
const canvas=(w:number,h:number,draw:(x:CanvasRenderingContext2D)=>void,srgb=true)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d')!);
  const t=new THREE.CanvasTexture(c);t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;t.anisotropy=8;t.wrapS=THREE.RepeatWrapping;return t};
const R=(s:string)=>random('csm'+s);

/* service module skin: panels, seams, rivets, two ribbed radiator fields and a few dark hatches */
const smSkin=()=>canvas(2048,1024,x=>{x.fillStyle='#a9adb2';x.fillRect(0,0,2048,1024);
  const cols=24,rows=5;for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){const v=172+Math.floor((R('p'+i+j)-.5)*12);x.fillStyle=`rgb(${v},${v+3},${v+7})`;x.fillRect(i*2048/cols,j*1024/rows,2048/cols,1024/rows)}
  for(const [u0,u1] of [[.06,.2],[.56,.7]]){for(let px=u0*2048;px<u1*2048;px+=9){x.fillStyle='#cfd2d6';x.fillRect(px,150,4,600);x.fillStyle='#a3a7ac';x.fillRect(px+4,150,5,600)}}
  x.fillStyle='#8a8e93';for(let i=0;i<=cols;i++)x.fillRect(i*2048/cols-1,0,2,1024);for(let j=0;j<=rows;j++)x.fillRect(0,j*1024/rows-1,2048,2);
  x.fillStyle='rgba(225,228,232,.55)';for(let i=0;i<=cols;i++)for(let y=6;y<1024;y+=14)x.fillRect(i*2048/cols+4,y,2,2);
  for(let k=0;k<5;k++){const u=R('h'+k)*2048,v=R('v'+k)*900;x.fillStyle='#7b7f84';x.fillRect(u,v,24+R('w'+k)*30,16+R('q'+k)*20)}
  x.fillStyle='#55595e';x.fillRect(0,0,2048,22);x.fillRect(0,1002,2048,22);
  for(let k=0;k<4000;k++){x.fillStyle=`rgba(${R('c'+k)>.5?255:0},${R('c'+k)>.5?255:0},${R('c'+k)>.5?255:0},.05)`;x.fillRect(R('x'+k)*2048,R('y'+k)*1024,2+R('s'+k)*8,1+R('t'+k)*3)}});
/* capsule skin: strips of shiny foil tape and the five windows (hatch, two side, two for docking) */
const WIN:[number,number,number,number,number][]=[[0,.55,70,64,0],[.2,.5,84,84,0],[-.2,.5,84,84,0],[.06,.76,52,70,1],[-.06,.76,52,70,1]];
const cmSkin=(metal=false)=>canvas(2048,1024,x=>{x.fillStyle=metal?'#fff':'#d9dcdf';x.fillRect(0,0,2048,1024);
  if(!metal){for(let i=0;i<72;i++){const v=200+Math.floor((R('s'+i)-.5)*40);x.fillStyle=`rgb(${v},${v+2},${v+5})`;x.fillRect(i*2048/72,0,2048/72,1024);x.fillStyle='rgba(80,84,90,.35)';x.fillRect(i*2048/72,0,2,1024)}
    for(let k=0;k<60;k++){x.fillStyle=`rgba(${R('wc'+k)>.5?255:40},${R('wc'+k)>.5?255:44},${R('wc'+k)>.5?255:50},.08)`;x.fillRect(0,R('wy'+k)*1024,2048,2+R('wh'+k)*10)}
    x.fillStyle='#7d8186';x.fillRect(0,0,2048,26);x.fillStyle='#5b5f63';x.fillRect(0,990,2048,34);}
  for(const [u,v,w,h,tri] of WIN)for(const uu of [u,u+1,u-1]){const cx=uu*2048,cy=(1-v)*1024;
    x.fillStyle=metal?'#000':'#3c4045';x.beginPath();tri?(x.moveTo(cx-w*.62,cy+h*.6),x.lineTo(cx+w*.62,cy+h*.6),x.lineTo(cx+w*.36,cy-h*.6),x.lineTo(cx-w*.36,cy-h*.6)):x.roundRect(cx-w*.62,cy-h*.62,w*1.24,h*1.24,12);x.fill();
    if(!metal){const g=x.createLinearGradient(cx-w/2,cy-h/2,cx+w/2,cy+h/2);g.addColorStop(0,'#1d232a');g.addColorStop(.55,'#07090c');g.addColorStop(1,'#151a20');x.fillStyle=g;}
    x.beginPath();tri?(x.moveTo(cx-w*.5,cy+h*.5),x.lineTo(cx+w*.5,cy+h*.5),x.lineTo(cx+w*.28,cy-h*.5),x.lineTo(cx-w*.28,cy-h*.5)):x.roundRect(cx-w/2,cy-h/2,w,h,9);x.fill()}});
const bandTex=()=>canvas(64,1024,x=>{for(let y=0;y<1024;y+=1){const k=Math.floor(y/38)%2,v=k?84:80,w=y<120?16:0;x.fillStyle=`rgb(${v+w},${v-2+w*.7},${v-4})`;x.fillRect(0,y,64,1)}});

/* one quad of four small steering jets */
const Quad:React.FC<{a:number;y:number;m:THREE.Material;nz:THREE.Material}>=({a,y,m,nz})=>{const r=1.956+.1;
  const jets:[V3,V3][]=[[[0,.5,0],[0,0,0]],[[0,-.5,0],[Math.PI,0,0]],[[.24,0,0],[0,0,-Math.PI/2]],[[-.24,0,0],[0,0,Math.PI/2]]];
  return <group position={[Math.sin(a)*r,y,Math.cos(a)*r]} rotation={[0,a,0]}>
    <mesh material={m}><boxGeometry args={[.36,.82,.2]}/></mesh><mesh material={m} position={[0,0,-.06]}><boxGeometry args={[.5,.95,.08]}/></mesh>
    {jets.map(([p,r],i)=><mesh key={i} position={p} rotation={r} material={nz}><cylinderGeometry args={[.035,.07,.2,16,1,true]}/></mesh>)}</group>};

/* the S-band dish antenna on its arm at the back of the service module (Apollo 8 carried it) */
const Hga:React.FC<{m:THREE.Material;w:THREE.Material}>=({m,w})=>{const dish=useMemo(()=>lathe(Array.from({length:12},(_,i)=>{const r=i/11*.33;return [r,r*r*.7] as [number,number]}),32),[]);
  return <group position={[-1.75*Math.sin(.6),-3.95,-1.75*Math.cos(.6)]} rotation={[0,.6+Math.PI,0]}>
    <mesh material={m} position={[0,-.45,.55]} rotation={[.9,0,0]}><cylinderGeometry args={[.045,.045,1.45,10]}/></mesh>
    <group position={[0,-.95,1.15]} rotation={[-.5,0,0]}>
      <mesh material={m}><boxGeometry args={[.95,.95,.06]}/></mesh>
      {[[-.24,-.24],[.24,-.24],[-.24,.24],[.24,.24]].map(([x,y],i)=><mesh key={i} geometry={dish} material={w} position={[x,y,.05]} rotation={[Math.PI/2,0,0]}/>)}
      <mesh material={m} position={[0,0,.25]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.03,.05,.4,8]}/></mesh></group></group>};

/* the engine plume: almost clear in vacuum, a pale blue-white glow that opens wide */
const FV='varying vec3 vp;varying vec3 wn;varying vec3 wp;void main(){vp=position;wn=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const FF=`uniform float k;uniform float L;uniform float t;varying vec3 vp;varying vec3 wn;varying vec3 wp;
float hh(float x){return fract(sin(x*91.7)*43758.5);}
void main(){float s=clamp(.5-vp.y/L,0.,1.);vec3 V=normalize(cameraPosition-wp);float f=abs(dot(normalize(wn),V));
 float fl=.85+.15*sin(t*53.+vp.y*3.)*sin(t*31.-vp.y*1.7);
 float a=k*pow(f,1.6)*pow(1.-s,2.2)*fl;vec3 c=mix(vec3(.85,.92,1.),vec3(.35,.55,1.),s);gl_FragColor=vec4(c*a,a);}`;
export const Flame:React.FC<{k:number;t:number}>=({k,t})=>{
  const mk=(L:number)=>new THREE.ShaderMaterial({uniforms:{k:{value:0},L:{value:L},t:{value:0}},vertexShader:FV,fragmentShader:FF,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
  const [a,b]=useMemo(()=>[mk(26),mk(9)],[]);
  if(k<=0)return null;a.uniforms.k.value=k*.22;b.uniforms.k.value=k*.55;a.uniforms.t.value=t;b.uniforms.t.value=t+1;
  return <group position={[0,-6.95,0]}>
    <mesh material={a} position={[0,-13,0]}><cylinderGeometry args={[1.2,9,26,48,24,true]}/></mesh>
    <mesh material={b} position={[0,-4.5,0]}><cylinderGeometry args={[1.1,2.6,9,48,12,true]}/></mesh>
    <mesh position={[0,.05,0]} rotation={[Math.PI/2,0,0]}><circleGeometry args={[1.2,48]}/><meshBasicMaterial side={THREE.DoubleSide} color="#dfeaff" transparent opacity={.6*k} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false}/></mesh>
    <pointLight position={[0,-1.5,0]} color="#b9cdff" intensity={260*k} distance={40} decay={2}/></group>};

export const CSM:React.FC<{burn?:number;t?:number}>=({burn=0,t=0})=>{
  const M=useMemo(()=>{
    const sm=new THREE.MeshStandardMaterial({map:smSkin(),metalness:.78,roughness:.42,side:THREE.DoubleSide});
    const cm=new THREE.MeshStandardMaterial({map:cmSkin(),metalnessMap:cmSkin(true),metalness:1,roughness:.2});
    const dark=new THREE.MeshStandardMaterial({color:'#4f5357',metalness:.7,roughness:.5});
    const box=new THREE.MeshStandardMaterial({color:'#c3c5c7',metalness:.55,roughness:.45});
    const nz=new THREE.MeshStandardMaterial({color:'#3a3836',metalness:.6,roughness:.55,side:THREE.DoubleSide});
    const bell=new THREE.MeshStandardMaterial({map:bandTex(),metalness:.72,roughness:.48,side:THREE.DoubleSide});
    const foil=new THREE.MeshStandardMaterial({color:'#cfc8b6',metalness:.92,roughness:.3,flatShading:true,side:THREE.DoubleSide});
    const white=new THREE.MeshStandardMaterial({color:'#b9b9b4',metalness:.15,roughness:.7,side:THREE.DoubleSide});
    const shield=new THREE.MeshStandardMaterial({color:'#6b5a46',metalness:.2,roughness:.8});
    return {sm,cm,dark,box,nz,bell,foil,white,shield}},[]);
  const G=useMemo(()=>{
    const smG=lathe([[1.956,-3.9],[1.956,0]],128);
    const cmG=lathe([[1.94,.32],[1.98,.42],[1.93,.55],[1.6,1.08],[1.2,1.73],[.8,2.38],[.47,2.92],[.42,3.0]],128);
    const shG=lathe([[0,.18],[1.2,.22],[1.85,.3],[1.94,.34]],64);
    const fairG=lathe([[1.956,0],[1.97,.06],[1.97,.22],[1.94,.3]],128);
    const tunG=lathe([[.42,3.0],[.4,3.25],[.43,3.28],[.43,3.36],[.3,3.4],[0,3.42]],48);
    const bellG=lathe([[.5,-4.12],[.44,-4.28],[.47,-4.45],[.6,-4.85],[.78,-5.35],[.95,-5.9],[1.1,-6.45],[1.25,-6.95]],96);
    /* the crinkled foil over the back: each point of the cone moved a little, the same amount wherever it is shared */
    const fg=lathe([[1.956,-3.9],[1.86,-3.93],[1.72,-3.97],[1.55,-4.0],[1.36,-4.04],[1.16,-4.07],[.95,-4.1],[.75,-4.12],[.55,-4.14]],90);const pa=fg.attributes.position as THREE.BufferAttribute;
    const key=(x:number,y:number,z:number)=>`${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;const off:Record<string,number>={};
    for(let i=0;i<pa.count;i++){const x=pa.getX(i),y=pa.getY(i),z=pa.getZ(i),k=key(x,y,z);off[k]??=(random('fo'+k)-.5)*.07;const r=Math.hypot(x,z),s=r>1.9?0:1;const o2=(random('fq'+k)-.5)*.12*s;pa.setXYZ(i,x*(1+off[k]*.5*s)+z*o2,y+off[k]*s*1.4,z*(1+off[k]*.5*s)-x*o2)}
    fg.computeVertexNormals();
    return {smG,cmG,shG,fairG,tunG,bellG,fg}},[]);
  return <group>
    <mesh geometry={G.smG} material={M.sm}/>
    <mesh geometry={G.fairG} material={M.dark}/>
    <mesh geometry={G.shG} material={M.shield}/>
    <mesh geometry={G.cmG} material={M.cm}/>
    <mesh geometry={G.tunG} material={M.dark}/>
    <mesh geometry={G.fg} material={M.foil}/>
    <mesh geometry={G.bellG} material={M.bell}/>
    <mesh position={[0,-4.1,0]} material={M.dark}><cylinderGeometry args={[.55,.62,.12,48]}/></mesh>
    {[0,1,2,3].map(i=><Quad key={i} a={i*Math.PI/2+.1265} y={-.85} m={M.box} nz={M.nz}/>)}
    <Hga m={M.dark} w={M.white}/>
    {/* two thin VHF antennas on the sides */}
    {[1,-1].map(s=><mesh key={s} material={M.white} position={[s*2.02,-1.9,0]} rotation={[0,0,s*.05]}><boxGeometry args={[.03,1.1,.32]}/></mesh>)}
    <Flame k={burn} t={t}/>
  </group>};

/* light that comes off the Moon and the sun, as a small HDR panorama for the metal to reflect */
const makeEnv=(C:V3,sun:V3)=>{const w=256,h=128,d=new Uint16Array(w*h*4),hf=THREE.DataUtils.toHalfFloat;const c=V(C),S=V(sun).normalize();
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const ph=((i+.5)/w-.5)*2*Math.PI,th=((j+.5)/h-.5)*Math.PI;const dir=new THREE.Vector3(Math.cos(th)*Math.cos(ph),Math.sin(th),Math.cos(th)*Math.sin(ph));
    let r=0,g=0,b=0;const B=c.dot(dir),Cq=c.lengthSq()-MOON_R*MOON_R,D=B*B-Cq;
    if(D>0&&-B-Math.sqrt(D)>0){const hit=c.clone().add(dir.clone().multiplyScalar(-B-Math.sqrt(D))).normalize();const l=Math.max(0,hit.dot(S));r=.3*l;g=.29*l;b=.28*l}
    const sd=dir.dot(S);if(sd>.9994){r+=40;g+=38;b+=34}else if(sd>.99){const q=(sd-.99)/.0094;r+=q*q*1.2;g+=q*q*1.1;b+=q*q}
    d.set([hf(r),hf(g),hf(b),hf(1)],(j*w+i)*4)}
  const t=new THREE.DataTexture(d,w,h,THREE.RGBAFormat,THREE.HalfFloatType);t.mapping=THREE.EquirectangularReflectionMapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearFilter;t.needsUpdate=true;return t};
const Env:React.FC<{C:V3;sun:V3}>=({C,sun})=>{const {scene}=useThree();const t=useMemo(()=>makeEnv(C,sun),[]);useLayoutEffect(()=>{scene.environment=t;scene.environmentIntensity=1},[t]);return null};

/* the near layer: the craft at the origin, the camera at cam (metres); C is where the craft is (km), for the reflected light */
export const Near:React.FC<{C:V3;cam:V3;look:V3;up:V3;fov:number;sun:V3;q:THREE.Quaternion;burn?:number;t?:number;moonLight?:number;exposure?:number}>=({C,cam,look,up,fov,sun,q,burn=0,t=0,moonLight=1,exposure=1})=>{
  const {width,height}=useVideoConfig();const down=V(C).normalize().negate();
  return <ThreeCanvas width={width} height={height} gl={{antialias:true,alpha:true,toneMapping:THREE.ACESFilmicToneMapping,toneMappingExposure:exposure} as any} dpr={1} style={{position:'absolute',left:0,top:0}}>
    <CamK p={cam} l={look} up={up} fov={fov} near={.05} far={2000}/>
    <Env C={C} sun={sun}/>
    <ambientLight intensity={.03}/>
    <directionalLight position={V(sun).multiplyScalar(100).toArray() as any} intensity={3.2} color="#fff6ea"/>
    <directionalLight position={down.clone().multiplyScalar(100).toArray() as any} intensity={.35*moonLight} color="#c9c4bd"/>
    <group quaternion={q}><CSM burn={burn} t={t}/></group>
  </ThreeCanvas>};
/* turn the craft so its tip points along nose and its hatch side (+Z) toward side */
export const orient=(nose:THREE.Vector3,side:THREE.Vector3)=>{const Y=nose.clone().normalize();const Z=side.clone().sub(Y.clone().multiplyScalar(side.dot(Y))).normalize();const X=new THREE.Vector3().crossVectors(Y,Z);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X,Y,Z))};
