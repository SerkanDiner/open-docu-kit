// A small original music bed (soft chords), so the demo has sound without any account.

/** The 8-second demo music as a 16-bit mono WAV file. The same bytes on every machine. */
// biome-ignore format: a compact score; one line per voice reads better than an expanded formatting
export function demoMusic(): Buffer {
  const SR=48000,T=8,N=SR*T,x=new Float32Array(N);const hz=(m:number)=>440*2**((m-69)/12);
  const chords:[number,number[]][]=[[0,[38,57,62,65]],[2,[34,53,58,62]],[4,[41,57,60,65]],[6,[36,55,60,64]]];
  chords.forEach(([at,ch])=>{ch.forEach((m,v)=>{for(let i=0;i<SR*2.6;i++){const j=i+at*SR;if(j>=N)break;const t=i/SR,e=Math.min(1,t/.35)*Math.min(1,(2.6-t)/.7),f=hz(m);x[j]=(x[j]??0)+e*.1*(Math.sin(6.2832*f*t)+.35*Math.sin(6.2832*f*2.003*t)+.12*Math.sin(6.2832*f*3.001*t+v))}})});
  [74,77,81,77,74,70,74,77,72,77,81,84,79,76,72,67].forEach((m,k)=>{const at=k*.5;for(let i=0;i<SR*1.4;i++){const j=i+Math.round(at*SR);if(j>=N)break;const t=i/SR;x[j]=(x[j]??0)+.13*Math.exp(-t*3.6)*Math.min(1,t/.004)*(Math.sin(6.2832*hz(m)*t)+.3*Math.sin(12.566*hz(m)*t))}});
  const b=Buffer.alloc(44+N*2);b.write('RIFF',0);b.writeUInt32LE(36+N*2,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(SR,24);b.writeUInt32LE(SR*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(N*2,40);
  for(let i=0;i<N;i++)b.writeInt16LE(Math.round(Math.tanh(x[i]??0)*30000),44+i*2);
  return b;
}
