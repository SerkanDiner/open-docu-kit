import React from 'react';
import {registerRoot,Composition,Sequence,AbsoluteFill,Audio,staticFile,useCurrentFrame} from 'remotion';
import {Badge,Tunnel,MapScene,Garage,Board,AppleII,Mac,Next,IMac,IPod,IPhone,Jobs,Park,Globe} from './scenes';
import {useGsap,Grain,Subs,STRIPES,SERIF,INK,clamp} from './lib';
const F=(t:number)=>Math.round(t*30);
const Iris:React.FC<{children:any}>=({children})=>{const f=useCurrentFrame();const u=clamp(f/16);return <AbsoluteFill style={{clipPath:u<1?`circle(${Math.pow(u,3)*1400}px at 50% 42%)`:undefined}}>{children}</AbsoluteFill>};
/* the timeline: six threads that only ever grow */
const Ruler=()=>{const s=useGsap({o:0,y:1975.2,px:210,end:0,fade:1},(tl,s)=>{const g=(y:number,at:number,d=1.3)=>tl.to(s,{y,duration:d,ease:'power3.inOut'},at);const o=(v:number,at:number)=>tl.to(s,{o:v,duration:.4},at);
   o(1,18.3);tl.to(s,{y:1976.25,duration:1.6,ease:'power3.out'},18.3);o(0,27.7);o(1,36.4);tl.to(s,{y:1976.5,duration:.1},35.7);
   g(1977.29,40.9);g(1984.06,45.7,1.45);o(0,45.4);o(1,48.3);o(0,55);o(1,60.8);g(1985.7,60.9,1.2);o(0,62.4);o(1,65.1);g(1997.1,65,1.4);g(1998.62,69.9);g(2001.81,76,1.2);g(2007.49,82,1.3);o(0,87.1);tl.to(s,{y:2011.76,duration:.2},91);o(1,96.6);g(2018.59,96.6,1.8);g(2026,103.8,2);
   tl.to(s,{px:15.4,end:1,duration:1.7,ease:'power3.inOut'},108.9).to(s,{fade:0,duration:.35,ease:'power2.in'},113.6);});
  const head=470+s.end*410,X=(y:number)=>head+(y-s.y)*s.px,Y=1186,x0=Math.max(0,X(1976));
  return <AbsoluteFill style={{opacity:s.o*s.fade}}>
   {STRIPES.map((c,i)=><div key={c} style={{position:'absolute',left:x0,top:Y+i*4,height:4,width:Math.max(0,head-x0),background:c}}/>)}
   <div style={{position:'absolute',left:head,right:0,top:Y+11,height:2,background:'rgba(244,239,228,.35)',opacity:1-s.end}}/>
   {Array.from({length:53},(_,i)=>1976+i).map(y=>{const x=X(y);if(x<-90||x>1170||(s.end>.5&&y>2026))return null;const near=clamp(1-Math.abs(y-s.y)*1.6);const lab=s.px>120?1:(y===1976||y===2026?1:clamp((s.px-90)/30));return <div key={y} style={{position:'absolute',left:x,top:Y}}><div style={{position:'absolute',left:-1,top:-9,width:2,height:42,background:INK,opacity:(y<=s.y?1:.5)*(1-s.end*.65)}}/><div style={{position:'absolute',top:-48,left:-70,width:140,textAlign:'center',fontFamily:SERIF,fontVariantNumeric:'lining-nums',fontSize:32,color:INK,opacity:(.65+.35*near)*lab*(1-s.end)}}>{y}</div></div>})}
   <div style={{position:'absolute',left:head-11,top:Y+1,width:22,height:22,borderRadius:11,background:INK,boxShadow:'0 0 26px rgba(255,235,200,.9)'}}/>
  </AbsoluteFill>};
const S:[number,number,React.FC<any>,any?][]=[[5.1,3,Badge],[8.1,3.7,Tunnel],[11.7,6.6,MapScene],[29.7,11.4,Board],[41.1,6,AppleII],[47.1,8.4,Mac],[60.6,9.6,Next],[70.2,6,IMac],[76.2,6,IPod],[82.2,6.6,IPhone],[88.8,7.2,Jobs],[96,7.8,Park],[103.8,5.4,Globe],[109.2,4.8,Badge,{end:true}]];
const Film=()=><AbsoluteFill style={{background:'#000'}}>
  {S.map(([t,d,C,p],i)=><Sequence key={i} from={F(t)} durationInFrames={F(d)}><C {...p}/></Sequence>)}
  <Sequence from={F(17.7)} durationInFrames={F(12)}><Iris><Garage/></Iris></Sequence>
  <Ruler/><Grain/><Subs/>
</AbsoluteFill>;
registerRoot(()=><Composition id="film" component={Film} width={1080} height={1920} fps={30} durationInFrames={F(119.1)}/>);
