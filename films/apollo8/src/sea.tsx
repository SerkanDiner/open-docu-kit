import React,{useMemo} from 'react';
import * as THREE from 'three';
import {V3} from './space';
import {Stage,cnv,lathe,rnd,N3,OUT} from './kit';

/* 27 December 1968, the Pacific before first light: the scorched capsule under three orange-and-white parachutes,
   the carrier USS Yorktown far off on the horizon. Metres; the sea is y=0. The dawn is to -Z, a little to the right. */
export const DAWN=new THREE.Vector3(.22,-.1,-1).normalize();
const SKY=`uniform vec3 sun;
vec3 sky(vec3 d){float e=max(d.y,-.02);vec3 hz=normalize(vec3(sun.x,0.,sun.z));float az=max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),hz),0.);
 vec3 zen=vec3(.004,.009,.028),mid=vec3(.015,.035,.09),hor=vec3(.05,.08,.15);
 vec3 c=mix(hor,mid,smoothstep(0.,.2,e));c=mix(c,zen,smoothstep(.15,.85,e));
 c+=vec3(.6,.22,.07)*pow(az,5.)*exp(-e*13.)*1.5+vec3(.22,.1,.1)*pow(az,1.5)*exp(-e*4.)*.6;return c;}`;
const DOMEF=`${N3}${SKY}varying vec3 vd;
void main(){vec3 d=normalize(vd);vec3 c=sky(d);float e=d.y;
 vec3 hz=normalize(vec3(sun.x,0.,sun.z));float az=max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),hz),0.);
 if(e>0.){vec2 q=d.xz/(e+.06)*1.6;float cl=fb4(vec3(q*vec2(.55,1.7),1.3))*.7+fb4(vec3(q*vec2(1.4,4.),4.))*.3;float k=smoothstep(.5,.75,cl)*smoothstep(.0,.03,e)*(1.-smoothstep(.12,.3,e));
   vec3 cc=mix(vec3(.025,.03,.05),vec3(.9,.36,.2)*.9,pow(az,3.)*exp(-e*6.))+vec3(.02,.025,.05);c=mix(c,cc,k*.9);
   vec3 g=floor(d*520.);float s=h3(g);if(s>.9978){float b=(s-.9978)/.0022;c+=vec3(.7,.75,.9)*b*smoothstep(.12,.5,e)*(1.-pow(az,2.)*.7)*.9;}}
 gl_FragColor=vec4(c,1.);${OUT}}`;
const OCEANF=`${N3}${SKY}uniform float t;varying vec3 wp;
/* what the water reflects: darker than the sky itself, warm only in a narrow path toward the dawn */
vec3 ssky(vec3 d){float e=max(d.y,0.);vec3 hz=normalize(vec3(sun.x,0.,sun.z));float az=max(dot(normalize(vec3(d.x,0.,d.z)+1e-5),hz),0.);
 vec3 c=mix(vec3(.026,.042,.085),vec3(.011,.025,.068),smoothstep(0.,.25,e));c=mix(c,vec3(.004,.009,.028),smoothstep(.2,.9,e));
 c+=vec3(.6,.25,.09)*pow(az,24.)*exp(-e*10.)*1.5+vec3(.14,.07,.08)*pow(az,3.)*exp(-e*6.)*.3;return c;}
void main(){vec3 V=normalize(cameraPosition-wp);float dist=length(cameraPosition.xz-wp.xz);vec2 p=wp.xz;vec2 g=vec2(0.);
 vec2 D1=normalize(vec2(.6,1.)),D2=normalize(vec2(-.4,1.)),D3=normalize(vec2(1.,.2)),D4=normalize(vec2(.1,1.));
 g+=D1*.11*cos(dot(D1,p)*.07+t*.85);g+=D2*.09*cos(dot(D2,p)*.11+t*1.05);g+=D3*.06*cos(dot(D3,p)*.19+t*1.4);g+=D4*.05*cos(dot(D4,p)*.31+t*1.8);
 float f=1.-smoothstep(40.,600.,dist);float e=.25;vec3 q=vec3(p*.45,t*.35);float n0=fb4(q);
 g+=vec2(fb4(q+vec3(e*.45,0.,0.))-n0,fb4(q+vec3(0.,e*.45,0.))-n0)/e*.75*f;
 float f2=1.-smoothstep(8.,120.,dist);vec3 q2=vec3(p*1.9,t*.6);float m0=fb4(q2);g+=vec2(fb4(q2+vec3(.2,0.,0.))-m0,fb4(q2+vec3(0.,.2,0.))-m0)/.2*.38*f2;
 vec3 N=normalize(vec3(-g.x,1.,-g.y));vec3 R=reflect(-V,N);R.y=abs(R.y)+.01;
 float fr=min(.02+.98*pow(1.-max(dot(N,V),0.),5.),.6);
 vec3 col=mix(vec3(.002,.007,.014),ssky(R),fr);
 float sp=pow(max(dot(R,normalize(vec3(sun.x,.03,sun.z))),0.),160.);col+=vec3(1.,.55,.3)*sp*.45*fr;
 col=mix(col,sky(normalize(vec3(-V.x,.002,-V.z)))*.8,smoothstep(2000.,12000.,dist)*.8);gl_FragColor=vec4(col,1.);${OUT}}`;

/* a parachute: a dome cut from a sphere, gores bulging between the seams, orange and white panels with dark gaps between the rings */
const GORES=28;
const canopyTex=()=>cnv(2048,512,x=>{for(let i=0;i<GORES;i++){x.fillStyle=i%2?'#ece4d4':'#dd4f1c';x.fillRect(i*2048/GORES,0,2048/GORES+1,512)}
  x.fillStyle='rgba(20,14,10,.55)';for(let j=1;j<9;j++)x.fillRect(0,j*512/9.5,2048,3+(j>5?2:0));for(let i=0;i<GORES;i++)x.fillRect(i*2048/GORES-1,0,2,512);
  x.fillStyle='#0d0a08';x.fillRect(0,0,2048,10)},{wrap:true});
const canopyGeo=()=>{const R=9.3,T=1.32;const g=new THREE.SphereGeometry(R,112,24,0,Math.PI*2,.06,T-.06);const P=g.attributes.position as THREE.BufferAttribute;
  for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i);const ph=Math.atan2(z,x);const b=1+.035*Math.abs(Math.sin(ph*GORES/2))*Math.min(1,(R-y)/2);P.setXYZ(i,x*b,y,z*b)}
  g.translate(0,-R*Math.cos(T),0);g.computeVertexNormals();return g};
const scorch=()=>cnv(1024,512,x=>{x.fillStyle='#4b3c30';x.fillRect(0,0,1024,512);for(let i=0;i<260;i++){const u=rnd('su'+i)*1024,w=2+rnd('sw'+i)*14;const c=rnd('sc'+i);
    x.fillStyle=c<.4?'rgba(25,18,14,.5)':c<.75?'rgba(120,92,64,.35)':'rgba(150,150,146,.35)';x.fillRect(u,rnd('sv'+i)*120,w,200+rnd('sl'+i)*300)}
  for(const u of [.0,.2,-.2,.5])for(const uu of [u,u+1]){x.fillStyle='#0b0b0c';x.fillRect(uu*1024-26,200,52,46)}},{wrap:true});

/* the cluster hangs from one point above the capsule; each canopy leans out from it */
export const CM_POS=new THREE.Vector3(0,22,0);
const TILT=new THREE.Euler(.32,0,-.18);
const Chutes:React.FC<{t:number}>=({t})=>{
  const M=useMemo(()=>{const map=canopyTex();return {c:new THREE.MeshStandardMaterial({map,side:THREE.DoubleSide,roughness:.85,emissive:'#ffffff',emissiveMap:map,emissiveIntensity:.05}),
    line:new THREE.LineBasicMaterial({color:'#b8b2a6',transparent:true,opacity:.75})}},[]);const geo=useMemo(canopyGeo,[]);
  const S=useMemo(()=>{const top=new THREE.Vector3(0,3.45,0).applyEuler(TILT).add(CM_POS);const P0=top.clone().add(new THREE.Vector3(0,4.5,0));
    const ch=[0,1,2].map(i=>{const a=i*2.094+.5;const dir=new THREE.Vector3(Math.sin(.44)*Math.cos(a),Math.cos(.44),Math.sin(.44)*Math.sin(a)).normalize();
      const sk=P0.clone().add(dir.clone().multiplyScalar(25));const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir);return {sk,q,dir,a}});
    const pts:number[]=[];for(const k of [0,1,2])pts.push(...top.toArray(),...P0.toArray());
    for(const c of ch)for(let i=0;i<GORES;i+=2){const ph=i/GORES*Math.PI*2;const rim=new THREE.Vector3(Math.cos(ph)*9.05,0,Math.sin(ph)*9.05).applyQuaternion(c.q).add(c.sk);pts.push(...P0.toArray(),...rim.toArray())}
    const lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));return {ch,lg}},[]);
  return <group>{S.ch.map((c,i)=><mesh key={i} geometry={geo} material={M.c} position={c.sk.toArray()} quaternion={c.q}/>)}
    <lineSegments geometry={S.lg} material={M.line}/></group>};

const Capsule:React.FC<{t:number}>=({t})=>{const on=(t%1.2)<.12?1:0;const M=useMemo(()=>({flare:cnv(128,128,x=>{const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.15,'rgba(220,235,255,.8)');g.addColorStop(1,'rgba(160,190,255,0)');x.fillStyle=g;x.fillRect(0,0,128,128)},{wrap:false}),s:new THREE.MeshStandardMaterial({map:scorch(),roughness:.7,metalness:.12}),h:new THREE.MeshStandardMaterial({color:'#231a14',roughness:.9}),
    d:new THREE.MeshStandardMaterial({color:'#2e2a26',roughness:.7,metalness:.3})}),[]);
  const G=useMemo(()=>({cm:lathe([[1.94,.32],[1.98,.42],[1.93,.55],[1.6,1.08],[1.2,1.73],[.8,2.38],[.5,2.85],[.5,3.1]],96),sh:lathe([[0,.15],[1.2,.2],[1.85,.29],[1.95,.33]],64),top:lathe([[.5,3.1],[.42,3.3],[.2,3.4],[0,3.42]],32)}),[]);
  return <group position={CM_POS.toArray()} rotation={TILT}><mesh geometry={G.cm} material={M.s}/><mesh geometry={G.sh} material={M.h}/><mesh geometry={G.top} material={M.d}/>
    <sprite position={[.36,2.98,.2]} scale={[.9,.9,1]}><spriteMaterial map={M.flare} color="#ffffff" transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} opacity={on}/></sprite></group>};

/* USS Yorktown, an Essex-class carrier, 270 m long, as a dark shape with a few lights */
const Carrier:React.FC<{p:V3;ry:number}>=({p,ry})=>{const m=useMemo(()=>new THREE.MeshStandardMaterial({color:'#0b0d12',roughness:.9}),[]);
  const L=useMemo(()=>{const pts=[[-120,14,0,'#fff3d6'],[110,14,0,'#fff3d6'],[25,40,14,'#ff3a2a'],[30,28,15,'#fff3d6'],[22,24,15,'#fff3d6'],[-60,9,15,'#ffd9a0'],[60,9,15,'#ffd9a0'],[0,9,15,'#ffd9a0'],[-125,13,-8,'#36ff6a']];
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pts.flatMap(q=>q.slice(0,3) as number[]),3));g.setAttribute('color',new THREE.Float32BufferAttribute(pts.flatMap(q=>new THREE.Color(q[3] as string).toArray()),3));return g},[]);
  return <group position={p} rotation={[0,ry,0]}>
    <mesh material={m} position={[0,4.5,0]}><boxGeometry args={[250,9,28]}/></mesh><mesh material={m} position={[132,6,0]} rotation={[0,0,.5]}><boxGeometry args={[22,8,20]}/></mesh>
    <mesh material={m} position={[0,11.5,-2]}><boxGeometry args={[262,1.4,34]}/></mesh><mesh material={m} position={[-10,11.5,-20]} rotation={[0,.15,0]}><boxGeometry args={[90,1.2,14]}/></mesh>
    <mesh material={m} position={[25,20,15]}><boxGeometry args={[30,16,8]}/></mesh><mesh material={m} position={[26,33,15]}><boxGeometry args={[2,14,2]}/></mesh><mesh material={m} position={[26,36,15]}><boxGeometry args={[10,1,1]}/></mesh>
    <points geometry={L}><pointsMaterial vertexColors size={3} sizeAttenuation={false} toneMapped={false}/></points></group>};

export const Splash:React.FC<{t:number;cam:V3;look:V3;fov:number;drop?:number}>=({t,cam,look,fov,drop=0})=>{
  const M=useMemo(()=>({dome:new THREE.ShaderMaterial({uniforms:{sun:{value:DAWN}},vertexShader:'varying vec3 vd;void main(){vd=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:DOMEF,side:THREE.BackSide,depthWrite:false}),
    sea:new THREE.ShaderMaterial({uniforms:{sun:{value:DAWN},t:{value:0}},vertexShader:'varying vec3 wp;void main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',fragmentShader:OCEANF})}),[]);
  M.sea.uniforms.t.value=t;
  return <Stage cam={cam} look={look} fov={fov} far={20000} exposure={1.6}>
    <mesh material={M.dome} scale={15000} renderOrder={-10}><sphereGeometry args={[1,48,24]}/></mesh>
    <mesh material={M.sea} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[30000,30000]}/></mesh>
    <hemisphereLight args={['#4a6290','#0a1422',1.5]}/>
    <directionalLight position={DAWN.clone().setY(.12).multiplyScalar(500).toArray() as any} intensity={.5} color="#ff9a6a"/>
    <directionalLight position={[-30,10,80]} intensity={1.1} color="#9db2dc"/>
    <group position={[0,-drop,0]} rotation={[.025*Math.sin(t*.9),0,.03*Math.sin(t*.7+1)]}><Chutes t={t}/><Capsule t={t}/></group>
    <Carrier p={[650,0,-3600]} ry={.22}/>
  </Stage>};
