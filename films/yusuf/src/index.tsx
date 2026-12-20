import React from 'react';
import {registerRoot,Composition,Sequence,AbsoluteFill,useCurrentFrame,Img,staticFile} from 'remotion';
import {Dungeon,Years,Egypt,Ears,Palace,Fourteen,Door,Stores,Story,storyPos,Title} from './scenes';
import {DreamTitle,WellDive,Shadows,Dunes,WellBottom,WellFall,Dream,MapKenan,MapRoute,Bucket,Silver,Obelisk,Doors,Cloth,PrisonDoor} from './p12';
import {TwoDreams,Drought,MapTen,Curtain,Sacks,Lamps,CupScene,Waiting,Rain} from './p4';
import {Gate,Bowl,Reveal,Sword,MapHome,Sight,Gather,DreamTrue,Finale} from './p5';
import * as N from './p6';
import * as M from './p7';
import {clamp} from './lib';
const F=(t:number)=>Math.round(t*30);
type Part={S:[number,number,React.FC<any>][],d:number,pos:(t:number)=>number,o:(t:number)=>number};
const ez=(x:number)=>{const c=clamp(x);return c*c*(3-2*c)};
const P:Record<string,Part>={
 p1:{d:72,S:[[0,2.3,N.DreamNight],[2.2,2.15,WellDive],[4.3,2.15,Shadows],[6.4,2.15,N.PalaceTitle],[8.5,3.6,Dunes],[12,4.45,WellBottom],[16.4,4.4,N.Brothers],[20.75,4.3,N.Footprints],[25,4.4,N.Askers],[29.35,5.85,N.Book],[35.2,8.95,Dream],[44.1,6.85,N.TentTalk],[50.9,5.65,N.Scale],[56.5,2.35,N.Plot],[58.8,2.55,WellFall],[61.3,4.35,N.Shirt],[68.4,3.6,N.NotEnd]],pos:t=>t<44?.05*clamp((t-12)/32):t<58.5?.05+.7*(t-44)/14.5:.75+.25*ez((t-58.5)/2.4),o:t=>clamp((t-12.4)/.6)},
 p2:{d:60,S:[[0,6.3,M.Caravan],[6.3,3.45,Bucket],[9.7,3.0,M.PullUp],[12.7,3.55,Silver],[16.2,4.1,MapRoute],[20.2,3.95,M.Villa],[24.1,4.45,M.Sandals],[28.5,5.15,Obelisk],[33.6,3.25,M.NightTrial],[36.8,7.2,Doors],[44,4.95,Cloth],[48.9,6.05,M.Choice],[54.9,5.1,PrisonDoor]],pos:t=>t<4?1:t<7?1+ez((t-4)/3)*.0+.9*ez((t-4)/4.5):t<8.5?1+.9*ez((t-4)/4.5):t<16?1.9+.1*ez((t-8.5)/2):t<54?2+.75*(t-16)/38:2.75+.25*ez((t-54)/3),o:t=>clamp((t-3.4)/.6)*clamp((59.3-t)/.8)},
 film:{d:64,S:[[0,5.8,Dungeon],[6.9,3.45,TwoDreams],[15.2,4.1,M.Freed],[19.2,4.6,Years],[23.8,4.2,Egypt],[27.9,4.1,M.CowsDream],[31.9,6,Ears],[37.9,3.7,Palace],[43.2,5,Fourteen],[50,2.05,M.Summon],[55.5,4.2,Door],[59.7,4.3,Stores]],pos:storyPos,o:t=>clamp((t-3.9)/.6)*(t>=43&&t<48.3?0:1)*clamp((63.4-t)/.6)},
 p4:{d:56,S:[[0,6.4,Drought],[6.3,3.55,MapTen],[9.75,5.65,Curtain],[15.3,8,Sacks],[23.2,6.8,M.Promise_],[29.95,5.8,Lamps],[35.65,3.95,CupScene],[39.55,2.7,M.ReturnLess],[42.2,3.4,Waiting],[49.5,6.5,Rain]],pos:t=>t<3.6?4:t<8?4+ez((t-3.6)/4.4):t<54?5+.72*(t-8)/46:5.72,o:t=>clamp((t-3.5)/.6)*clamp((55.8-t)/.7)},
 p5:{d:69,S:[[0,6.5,Gate],[6.45,2.9,M.Plead],[9.3,4.9,Bowl],[14.15,6.15,Reveal],[20.25,6.1,Sword],[26.3,3.45,MapHome],[29.7,3.5,Sight],[33.2,1.85,M.Family],[35,4.55,Gather],[43.85,5.05,DreamTrue],[48.85,11.15,Finale],[60,9,M.Outro]],pos:t=>t<33?5.72+.1*(t/33):t<38?5.82+.18*ez((t-33)/5):6,o:t=>clamp((t-3.6)/.6)*clamp((59.6-t)/.8)}};
const Gr=()=>{const f=useCurrentFrame();return <AbsoluteFill style={{mixBlendMode:'overlay',opacity:.1,backgroundImage:`url(${staticFile('grain.png')})`,backgroundPosition:`${(f*397)%960}px ${(f*211)%540}px`}}><Img src={staticFile('grain.png')} style={{display:'none'}}/></AbsoluteFill>};
const Film:React.FC<{k:string}>=({k})=>{const t=useCurrentFrame()/30,p=P[k];return <AbsoluteFill style={{background:'#000'}}>{p.S.map(([a,d,C],i)=><Sequence key={i} from={F(a)} durationInFrames={F(d)}><C/></Sequence>)}<Story t={t} o={p.o(t)} pos={p.pos}/><Gr/></AbsoluteFill>};
const TL:React.FC<{k:string}>=({k})=><Story t={useCurrentFrame()/30} pos={P[k].pos}/>;
/* title cards for stock shots: frame = animation time */
const Card:React.FC<{n:string}>=({n})=>{const t=useCurrentFrame()/30;return n==='saray'?<Title t={t} text="BİR SARAY" y={430} size={190}/>:<Title t={t} text="KERVAN" sub="Mısır'a Uzanan Yol" y={350} size={200}/>};
registerRoot(()=><>{Object.keys(P).map(k=><React.Fragment key={k}><Composition id={k} component={Film} defaultProps={{k}} width={1920} height={1080} fps={30} durationInFrames={F(P[k].d)}/><Composition id={'tl-'+k} component={TL} defaultProps={{k}} width={1920} height={1080} fps={30} durationInFrames={F(P[k].d)}/></React.Fragment>)}{['saray','kervan'].map(n=><Composition key={n} id={'c-'+n} component={Card} defaultProps={{n}} width={1920} height={1080} fps={30} durationInFrames={90}/>)}</>);
