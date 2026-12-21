// A small original music bed (soft chords), so the demo has sound without any account.
// node scripts/demo-music.mjs [FILM]   → films/FILM/media/demo-music.wav (FILM defaults to starter)
// A copy of the starter can make its own: node scripts/demo-music.mjs my-film
import path from 'node:path';
import {ROOT} from './env.mjs';
import {runCli} from './lib/cli.mjs';
import {writeFileSafely} from './lib/output.mjs';
import {managedDir, resolveFilm} from './lib/paths.mjs';

/** The 8-second demo music as a 16-bit mono WAV file. */
function demoMusic() {
  const SR=48000,T=8,N=SR*T,x=new Float32Array(N);const hz=(/** @type {number} */ m)=>440*2**((m-69)/12);
  /** @type {[number, number[]][]} */ const chords=[[0,[38,57,62,65]],[2,[34,53,58,62]],[4,[41,57,60,65]],[6,[36,55,60,64]]];
  chords.forEach(([at,ch])=>ch.forEach((m,v)=>{for(let i=0;i<SR*2.6;i++){const j=i+at*SR;if(j>=N)break;const t=i/SR,e=Math.min(1,t/.35)*Math.min(1,(2.6-t)/.7),f=hz(m);x[j]+=e*.1*(Math.sin(6.2832*f*t)+.35*Math.sin(6.2832*f*2.003*t)+.12*Math.sin(6.2832*f*3.001*t+v))}}));
  [74,77,81,77,74,70,74,77,72,77,81,84,79,76,72,67].forEach((m,k)=>{const at=k*.5;for(let i=0;i<SR*1.4;i++){const j=i+Math.round(at*SR);if(j>=N)break;const t=i/SR;x[j]+=.13*Math.exp(-t*3.6)*Math.min(1,t/.004)*(Math.sin(6.2832*hz(m)*t)+.3*Math.sin(12.566*hz(m)*t))}});
  const b=Buffer.alloc(44+N*2);b.write('RIFF',0);b.writeUInt32LE(36+N*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(SR,24);b.writeUInt32LE(SR*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(N*2,40);
  for(let i=0;i<N;i++)b.writeInt16LE(Math.round(Math.tanh(x[i])*30000),44+i*2);
  return b;
}

runCli(() => {
  const name = process.argv[2] ?? 'starter';
  const media = managedDir(resolveFilm(ROOT, name), 'media');
  const out = path.join(media, 'demo-music.wav');
  writeFileSafely(out, demoMusic());
  console.log(path.relative(process.cwd(), out));
});
