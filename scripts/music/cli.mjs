import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {preset,validateScore,renderWav,renderMidi} from './core.mjs';
const [command,first,second,third]=process.argv.slice(2);
try{
 if(command==='preset'){if(!first)throw Error('Usage: music preset SCORE.json');fs.mkdirSync(path.dirname(first),{recursive:true});fs.writeFileSync(first,JSON.stringify(preset(),null,2)+'\n');console.log(first);}
 else if(command==='render'){if(!first||!second)throw Error('Usage: music render SCORE.json OUTPUT_DIR');const s=validateScore(JSON.parse(fs.readFileSync(first)));fs.mkdirSync(second,{recursive:true});fs.writeFileSync(path.join(second,'score.wav'),renderWav(s,44100));fs.writeFileSync(path.join(second,'score.mid'),renderMidi(s));console.log('WAV and MIDI in '+second);}
 else if(command==='soundfont'){if(!first||!second||!third)throw Error('Usage: music soundfont SCORE.mid SOUNDFONT.sf2 OUTPUT.wav');for(const p of [first,second])if(!fs.existsSync(p))throw Error('Missing '+p);fs.mkdirSync(path.dirname(third),{recursive:true});const r=spawnSync(process.env.FLUIDSYNTH||'fluidsynth',['-ni','-F',path.resolve(third),'-r','44100',path.resolve(second),path.resolve(first)],{stdio:'inherit'});if(r.error||r.status!==0)throw Error('FluidSynth failed or is not installed. Install it and use a licensed SoundFont.');}
 else throw Error('Commands: preset, render, soundfont');
}catch(e){console.error(e.message);process.exitCode=1;}
