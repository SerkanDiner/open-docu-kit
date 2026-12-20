// Optional Tone.js adapter; caller supplies the locally installed Tone namespace.
import {events} from './core.mjs';
export async function playTone(Tone,score){
 await Tone.start();const synths=new Map(),start=Tone.now()+.08;
 for(const e of events(score)){
  if(!synths.has(e.track)){
   const v=e.instrument==='kick'?new Tone.MembraneSynth():e.instrument==='hat'?new Tone.NoiseSynth():new Tone.Synth({oscillator:{type:e.instrument==='pad'?'sine':'triangle'}});
   v.toDestination();synths.set(e.track,v);}
  const s=synths.get(e.track);if(e.instrument==='hat')s.triggerAttackRelease(e.duration,start+e.time,e.velocity);
  else s.triggerAttackRelease(Tone.Frequency(e.instrument==='kick'?36:e.note,'midi').toFrequency(),e.duration,start+e.time,e.velocity);
 }
 const stop=()=>{for(const s of synths.values())s.dispose();};
 const timer=setTimeout(stop,(score.bars*4*60/score.bpm+.3)*1000);
 return ()=>{clearTimeout(timer);stop();};
}
