import React from 'react';
import {registerRoot,Composition,Sequence,AbsoluteFill} from 'remotion';
import {Grain,Subs} from './lib';
import {ACsm,ABack,ABurn,ALimb,ASunrise,AEarthrise,AEarth,ALaunch,ACabin,AWindow,AMocr,ASea} from './assets';
import {S1,S2,S3,S4,S5,S6,S7,S8,S9,S10,S11,S12,S13,S14,S15,S16,S17,S18} from './shots';
const F=(t:number)=>Math.round(t*30);

/* Stage 4: the shot list [start, length, shot, name]. Will's narration (media/voice.json) fits these times, so they stay */
export const SHOTS:[number,number,React.FC,string][]=[
  [0,3.2,S1,'s01-farside'],[3.2,4.8,S2,'s02-crew'],[8.0,2.8,S3,'s03-fox'],[10.8,6.9,S4,'s04-liftoff'],
  [17.7,4.9,S5,'s05-leaving'],[22.6,5.6,S6,'s06-loi'],[28.2,6.8,S7,'s07-earthrise'],[35.0,3.5,S8,'s08-orbit'],
  [38.5,5.5,S9,'s09-earthset'],[44.0,6.0,S10,'s10-engine'],[50.0,3.6,S11,'s11-houston'],[53.6,5.6,S12,'s12-tei'],
  [59.2,3.1,S13,'s13-voice'],[62.3,3.6,S14,'s14-santa'],[65.9,3.9,S15,'s15-splash'],[69.8,7.6,S16,'s16-earth'],
  [77.4,4.6,S17,'s17-title'],[82.0,6.0,S18,'s18-fox']];
export const LEN=88.0;
const Film=()=><AbsoluteFill style={{background:'#000'}}>
  {SHOTS.map(([t,d,C],i)=><Sequence key={i} from={F(t)} durationInFrames={F(t+d)-F(t)}><C/></Sequence>)}
  <Grain/><Subs/></AbsoluteFill>;
/* the subtitles alone, on a transparent background, laid over the assembled film with FFmpeg */
const SubsOnly=()=><AbsoluteFill><Subs/></AbsoluteFill>;
const One:React.FC<{i:number}>=({i})=>{const [,,C]=SHOTS[i];return <AbsoluteFill style={{background:'#000'}}><C/><Grain/></AbsoluteFill>};

/* Stage 3: the world, one composition per part */
const A:[string,React.FC][]=[['a-csm',ACsm],['a-back',ABack],['a-burn',ABurn],['a-limb',ALimb],['a-sunrise',ASunrise],['a-earthrise',AEarthrise],['a-earth',AEarth],['a-launch',ALaunch],['a-cabin',ACabin],['a-window',AWindow],['a-mocr',AMocr],['a-sea',ASea]];
const W=(C:React.FC)=>()=><AbsoluteFill style={{background:'#000'}}><C/><Grain/></AbsoluteFill>;
registerRoot(()=><>
  <Composition id="film" component={Film} width={1080} height={1920} fps={30} durationInFrames={F(LEN)}/>
  <Composition id="subs" component={SubsOnly} width={1080} height={1920} fps={30} durationInFrames={F(LEN)}/>
  {SHOTS.map(([t,d,,n],i)=><Composition key={n} id={n} component={One} defaultProps={{i}} width={1080} height={1920} fps={30} durationInFrames={F(t+d)-F(t)}/>)}
  {A.map(([id,C])=><Composition key={id} id={id} component={W(C)} width={1080} height={1920} fps={30} durationInFrames={90}/>)}
</>);
