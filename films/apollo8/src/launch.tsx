import React,{useMemo} from 'react';
import * as THREE from 'three';
import {V3} from './space';
import {Stage,cnv,lathe,beam,Boxes,box,rnd,N3,OUT} from './kit';

/* Launch Complex 39A, 21 December 1968, 7:51 a.m.: the Saturn V on its mobile launcher, the red umbilical tower beside it.
   Metres; the pad surface is y=0, the launcher deck is at D. The rocket's own y=0 is the base of the first stage. */
export const D=13.7;
export const SUN=new THREE.Vector3(.9,.17,-.14).normalize();
const BLACK='#141518',WHITE='#ecebe5';

/* paint: canvas y runs top-down, texture v runs bottom-up */
const band=(x:CanvasRenderingContext2D,w:number,h:number,v0:number,v1:number,on:(i:number)=>boolean,n=8)=>{x.fillStyle=BLACK;for(let i=0;i<n;i++)if(on(i))x.fillRect(i*w/n,(1-v1)*h,w/n+1,(v1-v0)*h)};
const skin=(w:number,h:number,rings:number,ribs:[number,number][],paint:(x:CanvasRenderingContext2D)=>void,base=WHITE)=>cnv(w,h,x=>{x.fillStyle=base;x.fillRect(0,0,w,h);
  for(const [v0,v1] of ribs)for(let i=0;i<w;i+=5){x.fillStyle='rgba(0,0,0,.09)';x.fillRect(i,(1-v1)*h,2,(v1-v0)*h)}
  x.fillStyle='rgba(0,0,0,.07)';for(let j=1;j<rings;j++)x.fillRect(0,j*h/rings,w,2);for(let i=0;i<48;i++)x.fillRect(i*w/48,0,1,h);
  paint(x);for(let k=0;k<900;k++){x.fillStyle=`rgba(${rnd('g'+k)>.5?0:255},${rnd('g'+k)>.5?0:255},${rnd('g'+k)>.5?0:255},.025)`;x.fillRect(rnd('x'+k)*w,rnd('y'+k)*h,4+rnd('s'+k)*30,2+rnd('t'+k)*8)}},{wrap:true});
const nozTex=()=>cnv(64,512,x=>{for(let y=0;y<512;y++){const k=Math.floor(y/9)%2,v=k?44:38;x.fillStyle=`rgb(${v},${v-2},${v-4})`;x.fillRect(0,y,64,1)}x.fillStyle='#8d8a84';x.fillRect(0,0,64,70)});

const ANG=[0,1,2,3].map(i=>Math.PI/4+i*Math.PI/2);
const Fin:React.FC<{a:number;m:THREE.Material}>=({a,m})=>{const g=useMemo(()=>{const s=new THREE.Shape();s.moveTo(0,-2.6);s.lineTo(3.0,-2.6);s.lineTo(3.0,.1);s.lineTo(0,4.6);s.closePath();
  const g=new THREE.ExtrudeGeometry(s,{depth:.28,bevelEnabled:false});g.translate(0,0,-.14);return g},[]);
  return <group rotation={[0,-a,0]}><mesh geometry={g} material={m} position={[5.3,0,0]}/></group>};

export const SaturnV:React.FC<{arms?:number}>=()=>{
  const M=useMemo(()=>{const S=(map:THREE.Texture,r=.5)=>new THREE.MeshStandardMaterial({map,roughness:r,metalness:0});
    return {
      sic:S(skin(1024,2048,20,[[0,.1],[.55,.66],[.93,1]],x=>{band(x,1024,2048,0,.33,i=>i%2===0);band(x,1024,2048,.55,.66,i=>i%2===1);band(x,1024,2048,.93,1,i=>i%2===0)})),
      sii:S(skin(1024,2048,14,[[0,.2],[.94,1]],()=>{})),
      cone:S(skin(1024,512,3,[[0,1]],()=>{})),
      sivb:S(skin(1024,1024,6,[[0,.12],[.9,1]],x=>band(x,1024,1024,0,.12,i=>i%2===0,4))),
      iu:S(skin(1024,128,1,[],x=>{x.fillStyle='rgba(0,0,0,.25)';for(let i=0;i<16;i++)x.fillRect(i*64+20,30,24,60)},'#d8d8d2')),
      sla:S(skin(1024,512,4,[],()=>{},'#dcdcd6'),.45),
      sm:new THREE.MeshStandardMaterial({color:'#bfc1c4',metalness:.6,roughness:.4}),
      white:S(skin(512,512,4,[],()=>{})),
      black:new THREE.MeshStandardMaterial({color:BLACK,roughness:.6}),
      fin:new THREE.MeshStandardMaterial({color:WHITE,roughness:.55}),
      noz:new THREE.MeshStandardMaterial({map:nozTex(),metalness:.5,roughness:.55,side:THREE.DoubleSide}),
      red:new THREE.MeshStandardMaterial({color:'#a8361c',roughness:.6}),
    }},[]);
  const G=useMemo(()=>({
    sic:lathe([[5.05,0],[5.05,36]],96),sii:lathe([[5.05,36],[5.05,61]],96),cone:lathe([[5.05,61],[3.3,66.5]],96),sivb:lathe([[3.3,66.5],[3.3,80]],96),
    iu:lathe([[3.3,80],[3.3,81]],96),sla:lathe([[3.3,81],[1.96,89.5]],96),sm:lathe([[1.96,89.5],[1.96,93.4]],64),
    bpc:lathe([[1.98,93.4],[1.6,94.2],[1.0,95.4],[.55,96.5],[.45,96.8]],64),motor:lathe([[.4,100.6],[.33,101.2],[.33,105.2],[.2,106.3],[.05,106.9],[0,107]],32),
    bell:lathe([[.55,0],[.5,-.4],[.62,-.9],[.9,-1.6],[1.2,-2.5],[1.45,-3.4],[1.65,-4.4],[1.85,-5.6]],48),
    fair:lathe([[1.45,8.5],[1.55,5],[1.85,1],[2.05,-2.6]],48),
    les:(()=>{const ms:THREE.Matrix4[]=[];const L=[[1,1],[1,-1],[-1,1],[-1,-1]];for(const [a,b] of L){ms.push(beam([a*.9,96.4,b*.9],[a*.33,100.8,b*.33],.09))}
      for(const y of [97.6,99,100.2]){const r=.9-(y-96.4)/4.4*.57;for(let f=0;f<4;f++){const [a0,b0]=L[[0,1,3,2][f]],[a1,b1]=L[[0,1,3,2][(f+1)%4]];ms.push(beam([a0*r,y,b0*r],[a1*r,y,b1*r],.06))}}return ms})(),
  }),[]);
  return <group>
    <mesh geometry={G.sic} material={M.sic}/><mesh geometry={G.sii} material={M.sii}/><mesh geometry={G.cone} material={M.cone}/>
    <mesh geometry={G.sivb} material={M.sivb}/><mesh geometry={G.iu} material={M.iu}/><mesh geometry={G.sla} material={M.sla}/>
    <mesh geometry={G.sm} material={M.sm}/><mesh geometry={G.bpc} material={M.white}/><mesh geometry={G.motor} material={M.white}/>
    <mesh position={[0,100.7,0]} material={M.black}><cylinderGeometry args={[.42,.42,.5,24]}/></mesh>
    <Boxes ms={G.les} m={M.red}/>
    <mesh position={[0,0,0]} rotation={[Math.PI/2,0,0]} material={M.black}><circleGeometry args={[5.05,64]}/></mesh>
    {/* two small rocket pods on the third stage */}
    {[0,Math.PI].map(a=><group key={a} rotation={[0,a,0]}><mesh position={[0,68.4,3.55]} material={M.white}><boxGeometry args={[1.1,2.6,1.0]}/></mesh><mesh position={[0,67.3,3.55]} material={M.black}><boxGeometry args={[1.12,.5,1.02]}/></mesh></group>)}
    {/* five F-1 engines: one in the middle, four in fairings with fins */}
    <mesh geometry={G.bell} material={M.noz}/>
    {ANG.map(a=><group key={a}><group position={[Math.cos(a)*3.6,0,Math.sin(a)*3.6]}><mesh geometry={G.bell} material={M.noz}/><mesh geometry={G.fair} material={M.fin}/></group><Fin a={a} m={M.fin}/></group>)}
  </group>};

/* the launch umbilical tower: a red steel lattice 116 m tall on the launcher deck, a crane on top, nine arms (retract=1: swung back) */
const TX=-18;
export const Tower:React.FC<{retract?:number}>=({retract=1})=>{
  const m=useMemo(()=>new THREE.MeshStandardMaterial({color:'#b03a1d',roughness:.62,metalness:.1}),[]);
  const md=useMemo(()=>new THREE.MeshStandardMaterial({color:'#7d2a17',roughness:.7}),[]);
  const fl=useMemo(()=>new THREE.MeshStandardMaterial({color:'#3c3a38',roughness:.9}),[]);
  const L=useMemo(()=>{const ms:THREE.Matrix4[]=[],fs:THREE.Matrix4[]=[];const hw=5.6,top=D+116;const C:[number,number][]=[[-hw,-hw],[hw,-hw],[hw,hw],[-hw,hw]];
    for(const [a,b] of C)ms.push(beam([TX+a,D,b],[TX+a,top,b],.8));
    for(const [a,b] of [[-2.2,-2.2],[2.2,-2.2],[2.2,2.2],[-2.2,2.2]])ms.push(beam([TX+a,D,b],[TX+a,top-5,b],.45));
    let k=0;for(let y=D;y<top-1;y+=5.8,k++){const y2=Math.min(top,y+5.8);
      for(let f=0;f<4;f++){const [a0,b0]=C[f],[a1,b1]=C[(f+1)%4];ms.push(beam([TX+a0,y2,b0],[TX+a1,y2,b1],.42));
        ms.push((k+f)%2?beam([TX+a0,y,b0],[TX+a1,y2,b1],.3):beam([TX+a1,y,b1],[TX+a0,y2,b0],.3))}
      if(k%3===0)fs.push(box([TX,y2-.1,0],[hw*2-.9,.18,hw*2-.9]))}
    ms.push(box([TX+4,top+2.4,0],[27,1.7,1.5]));ms.push(box([TX-1,top+1.1,0],[5,3.2,4.6]));ms.push(beam([TX,top,0],[TX+15,top+2.4,0],.35));ms.push(beam([TX,top,0],[TX-7,top+2.4,0],.35));
    return {ms,fs}},[]);
  /* the arms reach from the tower face to the rocket; swung back they lie against the face */
  const arms=useMemo(()=>{const out:THREE.Matrix4[]=[];const ys=[21,35,48,58,64,72,81.5,91,95.5],rr=[5.05,5.05,5.05,5.05,4.6,3.3,3.3,1.96,1.6];
    ys.forEach((y,i)=>{const len=-TX-5.6-rr[i]-.7;const a=-Math.PI/2*retract*(i===8?.95:1);const hinge=new THREE.Vector3(TX+5.6,D+1.5+y,-4.4);
      const mid=hinge.clone().add(new THREE.Vector3(Math.cos(a)*len/2,0,-Math.sin(a)*len/2));out.push(new THREE.Matrix4().compose(mid,new THREE.Quaternion().setFromEuler(new THREE.Euler(0,a,0)),new THREE.Vector3(len,2.4,2.2)))});return out},[retract]);
  return <group><Boxes ms={L.ms} m={m}/><Boxes ms={L.fs} m={fl}/><Boxes ms={arms} m={md}/></group>};

/* the mobile launcher (a steel box 49 x 41 x 7.6 m on six legs, with a hole for the flame) and the pad around it */
const conc=()=>cnv(512,512,x=>{x.fillStyle='#a9a69d';x.fillRect(0,0,512,512);for(let k=0;k<5000;k++){const v=rnd('c'+k)>.5?255:0;x.fillStyle=`rgba(${v},${v},${v},.04)`;x.fillRect(rnd('cx'+k)*512,rnd('cy'+k)*512,2+rnd('cs'+k)*10,2+rnd('ct'+k)*10)}
  x.fillStyle='rgba(60,58,52,.25)';for(let i=0;i<=4;i++){x.fillRect(i*128,0,2,512);x.fillRect(0,i*128,512,2)}},{rep:[10,10]});
const scrub=()=>cnv(512,512,x=>{x.fillStyle='#6c7350';x.fillRect(0,0,512,512);for(let k=0;k<12000;k++){const g=rnd('s'+k);x.fillStyle=g<.4?'rgba(62,78,44,.18)':g<.7?'rgba(128,122,88,.12)':'rgba(38,46,30,.15)';x.fillRect(rnd('sx'+k)*512,rnd('sy'+k)*512,1+rnd('ss'+k)*4,1+rnd('st'+k)*3)}},{rep:[300,300]});
const mlTex=()=>cnv(1024,256,x=>{x.fillStyle='#8e9091';x.fillRect(0,0,1024,256);x.fillStyle='rgba(0,0,0,.12)';for(let i=0;i<32;i++)x.fillRect(i*32,0,2,256);for(let j=0;j<4;j++)x.fillRect(0,j*64,1024,2);
  x.fillStyle='rgba(20,22,24,.55)';for(let k=0;k<14;k++)x.fillRect(rnd('d'+k)*1000,90+rnd('e'+k)*120,10+rnd('f'+k)*20,16+rnd('g'+k)*30)},{rep:[1,1]});
export const Pad:React.FC=()=>{const M=useMemo(()=>({ml:new THREE.MeshStandardMaterial({map:mlTex(),roughness:.75}),c:new THREE.MeshStandardMaterial({map:conc(),roughness:.9}),
    g:new THREE.MeshStandardMaterial({map:scrub(),roughness:1}),dark:new THREE.MeshStandardMaterial({color:'#1b1a18',roughness:1}),hold:new THREE.MeshStandardMaterial({color:'#3d3f41',roughness:.6,metalness:.3})}),[]);
  const y=D-3.8;
  return <group>
    <mesh rotation={[-Math.PI/2,0,0]} material={M.g}><planeGeometry args={[9000,9000]}/></mesh>
    <mesh rotation={[-Math.PI/2,0,0]} position={[0,.02,0]} material={M.c}><circleGeometry args={[175,72]}/></mesh>
    <mesh position={[0,.06,0]} material={M.dark}><boxGeometry args={[150,.08,17]}/></mesh>
    <mesh position={[0,y,13.75]} material={M.ml}><boxGeometry args={[49,7.6,13.5]}/></mesh><mesh position={[0,y,-13.75]} material={M.ml}><boxGeometry args={[49,7.6,13.5]}/></mesh>
    <mesh position={[-15.75,y,0]} material={M.ml}><boxGeometry args={[17.5,7.6,14]}/></mesh><mesh position={[15.75,y,0]} material={M.ml}><boxGeometry args={[17.5,7.6,14]}/></mesh>
    {[[-20,-16],[0,-16],[20,-16],[-20,16],[0,16],[20,16]].map(([px,pz],i)=><mesh key={i} position={[px,(D-7.6)/2,pz]} material={M.ml}><boxGeometry args={[4.5,D-7.6,4.5]}/></mesh>)}
    {ANG.map(a=><mesh key={a} position={[Math.cos(a)*6.2,D+1,Math.sin(a)*6.2]} rotation={[0,-a,0]} material={M.hold}><boxGeometry args={[3.2,2,2.4]}/></mesh>)}
  </group>};

/* the sky: pale morning blue, the low sun to the east */
const SKF=`uniform vec3 sun;varying vec3 vd;void main(){vec3 d=normalize(vd);float e=d.y;vec3 zen=vec3(.13,.29,.6),hor=vec3(.6,.7,.8);
 vec3 c=mix(hor,zen,pow(clamp(e,0.,1.),.5));float s=max(dot(d,sun),0.);c+=vec3(1.,.7,.42)*(pow(s,5.)*.45+pow(s,60.)*.9)*(1.-clamp(e*1.4,0.,.6));
 c+=vec3(1.,.95,.85)*smoothstep(.99955,.9998,s)*30.;if(e<0.)c=mix(hor*.92,vec3(.4,.41,.38),clamp(-e*10.,0.,1.));gl_FragColor=vec4(c,1.);${OUT}}`;
export const MorningSky:React.FC=()=>{const m=useMemo(()=>new THREE.ShaderMaterial({uniforms:{sun:{value:SUN}},vertexShader:'varying vec3 vd;void main(){vd=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:SKF,side:THREE.BackSide,depthWrite:false,fog:false}),[]);
  return <mesh material={m} renderOrder={-10} scale={4000}><sphereGeometry args={[1,48,24]}/></mesh>};

/* five engine flames, merging into one column of fire */
const PV='varying vec3 vp;varying vec3 wn;varying vec3 wp;void main(){vp=position;wn=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}';
const PF=`uniform float k,L,t,sd;varying vec3 vp;varying vec3 wn;varying vec3 wp;${N3}
void main(){float s=clamp(.5-vp.y/L,0.,1.);vec3 V=normalize(cameraPosition-wp);float f=abs(dot(normalize(wn),V));
 float nz=fb4(vec3(vp.x*.3+sd,vp.y*.16+t*7.,vp.z*.3));float a=clamp(k*pow(f,1.6)*smoothstep(0.,.12,s)*(1.-smoothstep(.55,1.,s))*(.5+.9*nz),0.,1.);
 vec3 c=mix(vec3(1.,.9,.7),vec3(1.,.45,.1),smoothstep(.05,.75,s+(nz-.5)*.5))*4.;gl_FragColor=vec4(c,1.);${OUT}gl_FragColor.a=a;}`;
const plumeMat=(L:number,sd:number)=>new THREE.ShaderMaterial({uniforms:{k:{value:1},L:{value:L},t:{value:0},sd:{value:sd}},vertexShader:PV,fragmentShader:PF,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide});
const glowTex=()=>cnv(256,256,x=>{const g=x.createRadialGradient(128,128,0,128,128,128);g.addColorStop(0,'rgba(255,240,210,1)');g.addColorStop(.25,'rgba(255,170,80,.6)');g.addColorStop(1,'rgba(255,110,30,0)');x.fillStyle=g;x.fillRect(0,0,256,256)},{wrap:false});
export const Fire:React.FC<{k:number;t:number;L:number}>=({k,t,L})=>{
  const ms=useMemo(()=>[0,1,2,3,4,5].map(i=>plumeMat(1,i*3.1)),[]);const gt=useMemo(glowTex,[]);
  if(k<=0)return null;const P:[number,number,number,number][]=[[0,0,1.85,3.4],...ANG.map(a=>[Math.cos(a)*3.6,Math.sin(a)*3.6,1.85,3.4] as [number,number,number,number])];
  ms.forEach((m,i)=>{m.uniforms.k.value=k*(i===5?.55:.9);m.uniforms.t.value=t;m.uniforms.L.value=i===5?L*1.15:L});
  return <group renderOrder={6}>
    {P.map(([x,z,r0,r1],i)=><mesh key={i} material={ms[i]} position={[x,-5.6-L/2,z]} renderOrder={6}><cylinderGeometry args={[r0,r1,L,32,12,true]}/></mesh>)}
    <mesh material={ms[5]} position={[0,-5.6-L*1.15/2,0]} renderOrder={6}><cylinderGeometry args={[5.6,8.5,L*1.15,40,12,true]}/></mesh>
    <sprite position={[0,-5.6-L*.55,0]} scale={[46,46,1]} renderOrder={7}><spriteMaterial map={gt} blending={THREE.AdditiveBlending} depthWrite={false} transparent opacity={.85*k}/></sprite>
    <pointLight position={[0,-7,0]} color="#ff8f45" intensity={5200*k} distance={0} decay={2}/></group>};

/* steam and smoke: soft lit puffs, drawn back to front */
const SV='attribute vec3 ic;attribute vec4 ip;varying vec2 vu;varying float vs,vh,va,vz;varying vec3 vc;void main(){vu=position.xy;vs=ip.y;vh=ip.z;va=ip.w;vz=ip.x;vc=ic;vec4 mv=viewMatrix*vec4(ic,1.);mv.xy+=position.xy*ip.x;gl_Position=projectionMatrix*mv;}';
const SF=`uniform vec3 sun;uniform float fire,t;varying vec2 vu;varying float vs,vh,va,vz;varying vec3 vc;${N3}
void main(){float r2=dot(vu,vu);if(r2>1.)discard;float z=sqrt(1.-r2);
 vec3 R=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),U=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),B=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
 vec3 wp=vc+(R*vu.x+U*vu.y+B*z)*vz;vec3 q=wp*.085+vs*7.31+vec3(0.,-t*.25,0.);float d=smoothstep(.22,.78,fb4(q)*.6+fb4(q*2.7+2.)*.4);
 float dn=(1.-sqrt(r2))*1.7-(1.-d)*.95;float a=smoothstep(0.,.3,dn)*va;
 float wy=vc.y+(R.y*vu.x+U.y*vu.y)*vz;a*=smoothstep(-.5,3.5,wy);if(a<.004)discard;
 float e=.6;vec3 gq=vec3(fb4(q*2.+vec3(e,0.,0.))-fb4(q*2.-vec3(e,0.,0.)),fb4(q*2.+vec3(0.,e,0.))-fb4(q*2.-vec3(0.,e,0.)),fb4(q*2.+vec3(0.,0.,e))-fb4(q*2.-vec3(0.,0.,e)));
 vec3 n=normalize(normalize(R*vu.x+U*vu.y+B*z)*.6-gq*5.);
 float dif=clamp(dot(n,sun)*.75+.25,0.,1.);float occ=mix(.5,1.,smoothstep(0.,55.,wy))*mix(.7,1.08,d)*mix(.75,1.,z);
 vec3 col=(mix(vec3(.2,.25,.36),vec3(1.,.9,.77)*2.4,dif*dif)+vec3(.4,.5,.7)*.45*clamp(n.y*.5+.5,0.,1.))*occ;
 col+=vec3(1.,.42,.12)*2.6*fire*vh*clamp(.6-n.y*.7,0.,1.2);
 gl_FragColor=vec4(col,1.);${OUT}gl_FragColor=vec4(gl_FragColor.rgb*a,a);}`;
type Puff={p:V3;s:number;sd:number;heat:number;a:number};
export const puffs=(tt:number,base:number):Puff[]=>{const P:Puff[]=[];const g=Math.min(1,Math.max(0,tt+1.5)/8);
  for(let i=0;i<440;i++){const r=(k:string)=>rnd('pf'+k+i);
    if(r('k')<.88){const side=r('s')<.5?-1:1;const u=r('u');const dist=(30+u*180)*(.4+.6*g);
      P.push({p:[side*dist,4+Math.sin(u*3.1)*40*g+r('y')*18*g+dist*.05,(r('z')-.5)*(18+dist*.6)],s:(8+u*16+r('w')*8)*(.55+.45*g),sd:r('d')*10,heat:Math.max(0,1-dist/38)*(.5+.5*r('h')),a:.95});}
    else{const a=r('a')*6.283,rad=8+r('r')*16,sz=4+r('w')*6;P.push({p:[Math.cos(a)*rad,D+sz*.7+r('y')*Math.max(3,(base-D)*.3),Math.sin(a)*rad],s:sz,sd:r('d')*10,heat:.95-.5*r('h'),a:.6});}}
  return P};
export const Steam:React.FC<{tt:number;cam:V3;fire:number;base:number}>=({tt,cam,fire,base})=>{
  const {g,m}=useMemo(()=>{const pl=new THREE.PlaneGeometry(2,2);const g=new THREE.InstancedBufferGeometry();g.index=pl.index;g.setAttribute('position',pl.attributes.position);
    g.setAttribute('ic',new THREE.InstancedBufferAttribute(new Float32Array(1500),3));g.setAttribute('ip',new THREE.InstancedBufferAttribute(new Float32Array(2000),4));
    const m=new THREE.ShaderMaterial({uniforms:{sun:{value:SUN},fire:{value:1},t:{value:0}},vertexShader:SV,fragmentShader:SF,transparent:true,depthWrite:false,premultipliedAlpha:true});return {g,m}},[]);
  const C=new THREE.Vector3(...cam);const P=puffs(tt,base).map(q=>({q,d:C.distanceToSquared(new THREE.Vector3(...q.p))})).sort((a,b)=>b.d-a.d).map(o=>o.q);
  const ic=g.getAttribute('ic') as THREE.InstancedBufferAttribute,ip=g.getAttribute('ip') as THREE.InstancedBufferAttribute;
  P.forEach((q,i)=>{ic.setXYZ(i,...q.p);ip.setXYZW(i,q.s,q.sd,q.heat,q.a)});ic.needsUpdate=ip.needsUpdate=true;g.instanceCount=P.length;m.uniforms.fire.value=fire;m.uniforms.t.value=tt;
  return <mesh geometry={g} material={m} frustumCulled={false} renderOrder={5}/>};

/* the whole pad at time tt (seconds after the rocket is let go; negative = before) */
export const Launch:React.FC<{tt:number;cam:V3;look:V3;fov:number;fire?:number}>=({tt,cam,look,fov,fire})=>{
  const h=tt>0?.8*tt*tt:0;const base=D+1.5+h;const k=fire??Math.min(1,Math.max(0,(tt+4)/2.5));
  return <Stage cam={cam} look={look} fov={fov} far={9000} exposure={.95}>
    <fog attach="fog" args={['#c3cfd8',300,5200]}/>
    <MorningSky/>
    <hemisphereLight args={['#9dbbe0','#6a604c',2.1]}/>
    <directionalLight position={SUN.clone().multiplyScalar(500).toArray() as any} intensity={3.3} color="#ffdcb4"/>
    <Pad/><Tower retract={tt>-1?1:0}/>
    <group position={[0,base,0]}><SaturnV/><Fire k={k} t={tt} L={Math.max(9,h+10)}/></group>
    {k>0&&<Steam tt={tt} cam={cam} fire={k} base={base}/>}
  </Stage>};
