// Deterministic score format, synth and Standard MIDI File export (MIT).
const midiFreq=n=>440*2**((n-69)/12);
const instruments=['kick','hat','bass','pluck','pad'];
export const preset=()=>({title:'Cinematic pulse',bpm:92,bars:4,tracks:[
 {name:'Kick',instrument:'kick',note:36,velocity:.72,steps:[1,0,0,0,1,0,0,0,1,0,0,0,1,0,0,0]},
 {name:'Hi-hat',instrument:'hat',note:42,velocity:.35,steps:[0,0,1,0,0,0,1,0,0,0,1,0,0,0,1,0]},
 {name:'Bass',instrument:'bass',note:45,velocity:.65,steps:[1,0,0,1,0,0,0,0,1,0,0,1,0,0,0,0]},
 {name:'Pluck',instrument:'pluck',note:69,velocity:.55,steps:[0,0,0,0,1,0,1,0,0,0,0,0,1,0,0,1]},
 {name:'Pad',instrument:'pad',note:57,velocity:.45,steps:[1,0,0,0,0,0,0,0,1,0,0,0,0,0,0,0]}
]});
export function validateScore(s){
 if(!s||!Number.isFinite(s.bpm)||s.bpm<40||s.bpm>220||!Number.isInteger(s.bars)||s.bars<1||s.bars>64||!Array.isArray(s.tracks)||s.tracks.length<1||s.tracks.length>12)throw Error('Score: BPM 40–220, bars 1–64, one to twelve tracks.');
 for(const t of s.tracks)if(!instruments.includes(t.instrument)||!Number.isInteger(t.note)||t.note<0||t.note>127||!Number.isFinite(t.velocity)||t.velocity<0||t.velocity>1||!Array.isArray(t.steps)||t.steps.length!==16||t.steps.some(v=>v!==0&&v!==1))throw Error('Track: instrument, MIDI note 0–127, velocity 0–1 and 16 binary steps required.');
 return s;
}
export function events(s){validateScore(s);const step=60/s.bpm/4,out=[];
 for(let b=0;b<s.bars;b++)for(let i=0;i<s.tracks.length;i++){const t=s.tracks[i];for(let k=0;k<16;k++)if(t.steps[k])out.push({...t,track:i,tick:(b*16+k)*120,time:(b*16+k)*step,duration:Math.min(t.instrument==='pad'?step*6:t.instrument==='kick'||t.instrument==='hat'?step*.8:step*1.6,(s.bars*16-b*16-k)*step)});}
 return out.sort((a,b)=>a.time-b.time);
}
export function renderWav(s,rate=22050){
 validateScore(s);if(![22050,44100,48000].includes(rate))throw Error('Unsupported sample rate.');
 const duration=s.bars*4*60/s.bpm,n=Math.ceil(duration*rate),a=new Float32Array(n);let seed=1337;
 const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296*2-1};
 for(const e of events(s)){const start=Math.round(e.time*rate),len=Math.min(n-start,Math.ceil(e.duration*rate)),f=midiFreq(e.note);
  for(let j=0;j<len;j++){const t=j/rate,rel=(len-j)/rate;let env=Math.min(t/.008,1)*Math.min(rel/.035,1),v=0;
   switch(e.instrument){case 'kick':v=Math.sin(2*Math.PI*(42*t+3*(1-Math.exp(-t*24))))*Math.exp(-t*14);break;
    case 'hat':v=noise()*Math.exp(-t*48);break;
    case 'bass':v=(Math.sin(2*Math.PI*f*t)+.12*Math.sin(4*Math.PI*f*t))*Math.exp(-t*5);break;
    case 'pluck':v=(Math.sin(2*Math.PI*f*t)+.25*Math.sin(4*Math.PI*f*t))*Math.exp(-t*10);break;
    case 'pad':v=(Math.sin(2*Math.PI*f*t)+.4*Math.sin(2*Math.PI*f*1.5*t))*.6;env*=Math.min(t/.12,1);break;}
   a[start+j]+=v*env*e.velocity*.4;
  }
 }
 let peak=0;for(const v of a)peak=Math.max(peak,Math.abs(v));const scale=peak>.9?.9/peak:1;
 const buf=new Uint8Array(44+n*2),d=new DataView(buf.buffer),str=(p,s)=>{for(let i=0;i<s.length;i++)buf[p+i]=s.charCodeAt(i)};
 str(0,'RIFF');d.setUint32(4,36+n*2,true);str(8,'WAVE');str(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,rate,true);d.setUint32(28,rate*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);str(36,'data');d.setUint32(40,n*2,true);
 for(let i=0;i<n;i++)d.setInt16(44+i*2,Math.round(a[i]*scale*32767),true);return buf;
}
function vlq(n){const a=[n&127];while((n>>=7)>0)a.unshift((n&127)|128);return a;}
export function renderMidi(s){
 validateScore(s);const tempo=Math.round(60000000/s.bpm),ev=[{tick:0,order:0,bytes:[255,81,3,(tempo>>16)&255,(tempo>>8)&255,tempo&255]}];
 const channels=s.tracks.map((t,i)=>['kick','hat'].includes(t.instrument)?9:i>=9?i+1:i);
 s.tracks.forEach((t,i)=>{if(channels[i]!==9)ev.push({tick:0,order:0,bytes:[192|channels[i],{bass:33,pluck:24,pad:89}[t.instrument]??0]});});
 for(const e of events(s)){const ch=channels[e.track],note=e.instrument==='kick'?36:e.instrument==='hat'?42:e.note,vel=Math.round(e.velocity*127);if(!vel)continue;ev.push({tick:e.tick,order:2,bytes:[144|ch,note,vel]},{tick:Math.min(s.bars*1920,e.tick+Math.max(1,Math.round(e.duration*s.bpm/60*480))),order:1,bytes:[128|ch,note,0]});}
 ev.sort((a,b)=>a.tick-b.tick||a.order-b.order);let last=0,track=[];for(const e of ev){track.push(...vlq(e.tick-last),...e.bytes);last=e.tick;}track.push(...vlq(s.bars*1920-last),255,47,0);
 const result=new Uint8Array(22+track.length),d=new DataView(result.buffer);result.set([77,84,104,100],0);d.setUint32(4,6);d.setUint16(8,0);d.setUint16(10,1);d.setUint16(12,480);result.set([77,84,114,107],14);d.setUint32(18,track.length);result.set(track,22);return result;
}
