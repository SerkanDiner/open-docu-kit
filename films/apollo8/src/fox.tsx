import React from 'react';
import {useCurrentFrame,staticFile,random,AbsoluteFill,Img} from 'remotion';
import {useGsap,clamp,Rise,SANS,INK} from './lib';
import {Big,Sub,E4} from './common';

/* ---------- 2 and 17  the fox in his treehouse (the channel's own pictures, moved gently) ---------- */
const Motes:React.FC<{t:number;n?:number;c?:string}>=({t,n=34,c='255,214,150'})=><>{Array.from({length:n},(_,i)=>{const x=random('mx'+i)*1080+Math.sin(t*.6+i)*18,y=1920-((t*(14+random('ms'+i)*26)+random('my'+i)*1920)%1920),r=2+random('mr'+i)*4.5;
  return <div key={i} style={{position:'absolute',left:x,top:y,width:r*2,height:r*2,borderRadius:'50%',background:`rgba(${c},${.25+.4*random('mo'+i)})`,filter:'blur(1.2px)',boxShadow:`0 0 8px rgba(${c},.5)`}}/>})}</>;
const Btn:React.FC<any>=({k,c,a,b,icon,icon2,w})=>{const on=c>.5;const z=k*(1-.10*Math.sin(clamp(c*2-.5)*Math.PI));return <div style={{width:w,height:112,borderRadius:56,background:on?'linear-gradient(180deg,#F6E7C1,#E2B24E)':'rgba(18,14,10,.78)',border:`3px solid ${on?'#F6E7C1':'rgba(246,231,193,.8)'}`,color:on?'#2a1606':'#F6E7C1',fontFamily:SANS,fontWeight:650,fontSize:42,display:'flex',alignItems:'center',justifyContent:'center',gap:20,transform:`scale(${z})`,boxShadow:on?'0 0 60px rgba(255,200,100,.55)':'0 10px 40px rgba(0,0,0,.5)'}}><svg width={50} height={50} viewBox="0 0 24 24" fill={on?'currentColor':'none'} stroke="currentColor" strokeWidth={1.7} strokeLinejoin="round" strokeLinecap="round">{on&&icon2?icon2:icon}</svg>{on?b:a}</div>};
export const Fox:React.FC<{end?:boolean;d?:number}>=({end,d=end?5.4:2.1})=>{const t=useCurrentFrame()/30;
  const s=useGsap({o:0,k:1,fl:0,h:0,a:0,b:0,ca:0,cb:0,c:0,out:1},(tl,s)=>{tl.to(s,{o:1,duration:.3},0).to(s,{k:end?1.06:1.075,duration:end?d-.4:d,ease:'sine.inOut'},0);
    if(!end)tl.to(s,{fl:1,duration:.6,ease:'power2.in'},d-.65);
    else tl.to(s,{h:1,...E4},.35).to(s,{a:1,duration:.6,ease:'back.out(1.8)'},1.25).to(s,{b:1,duration:.6,ease:'back.out(1.8)'},1.5).to(s,{ca:1,duration:.4},2.5).to(s,{cb:1,duration:.4},3.2).to(s,{out:0,duration:.6},d-1.05);});
  const lamp=end?[1010,880]:[95,735],fl=.16+.04*Math.sin(t*13)+.03*Math.sin(t*7.3+1);
  return <AbsoluteFill style={{background:'#000'}}><AbsoluteFill style={{opacity:s.o*s.out}}>
    <AbsoluteFill style={{transform:`scale(${s.k})`,transformOrigin:'50% 38%'}}><Img src={staticFile(end?'fox-sunrise.jpg':'fox-night.jpg')} style={{width:1080,height:1920,objectFit:'cover'}}/></AbsoluteFill>
    <AbsoluteFill style={{background:`radial-gradient(circle at ${lamp[0]}px ${lamp[1]}px,rgba(255,200,120,${fl}),transparent 34%)`,mixBlendMode:'screen'}}/>
    <Motes t={t}/>
    {!end&&<AbsoluteFill style={{background:`radial-gradient(circle at 540px 1235px,rgba(255,236,180,${s.fl}) ${s.fl*70}%,rgba(255,190,90,${s.fl*.9}) ${s.fl*110}%,transparent ${20+s.fl*150}%)`}}/>}
    {end&&<><AbsoluteFill style={{background:'linear-gradient(180deg,rgba(10,6,4,.78),rgba(10,6,4,.35) 16%,transparent 26%)',opacity:s.h}}/>
      <div style={{position:'absolute',left:0,width:1080,top:96,textAlign:'center',textShadow:'0 2px 20px rgba(0,0,0,.8)'}}><Rise p={s.h}><Big size={92}>The Curious Fox</Big></Rise><Rise p={s.h} style={{marginTop:6}}><Sub size={36} style={{color:INK}}>A new true story every day</Sub></Rise></div>
      <div style={{position:'absolute',left:0,right:0,top:1190,display:'flex',justifyContent:'center',gap:36}}>
        <Btn w={330} k={s.a} c={s.ca} a="Like" b="Liked" icon={<path d="M7 10.5v9.5H3.6v-9.5zM7 10.5l4.2-7.3c1.5 0 2.5 1.1 2.3 2.6l-.5 3.7h5.4c1.3 0 2.2 1.2 1.9 2.4l-1.5 6.2c-.2 1-1.1 1.9-2.2 1.9H7"/>}/>
        <Btn w={450} k={s.b} c={s.cb} a="Subscribe" b="Subscribed" icon={<path d="M12 5v14M5 12h14"/>} icon2={<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" strokeWidth={2.6}/>}/></div></>}
  </AbsoluteFill></AbsoluteFill>};

