// Joins clips, narration, music, effects and subtitles into the finished film with FFmpeg only.
// node scripts/assemble.mjs films/starter/edit.json          (format: docs/EDIT-FILE.md)
import fs from 'fs';import path from 'path';import {spawnSync} from 'child_process';
const file=process.argv[2];if(!file){console.error('Usage: npm run assemble -- films/NAME/edit.json');process.exit(1)}
const E=JSON.parse(fs.readFileSync(file,'utf8')),D=path.dirname(file),P=f=>path.resolve(D,f);const {width:W=1920,height:H=1080,fps=30}=E;
const miss=[...E.clips.map(c=>c.file),...[E.voice,E.music].filter(Boolean).map(x=>x.file),...(E.effects||[]).map(x=>x.file)].filter(f=>!fs.existsSync(P(f)));if(miss.length){console.error('Missing files:\n  '+[...new Set(miss)].join('\n  '));process.exit(1)}
const A=[],F=[];let n=0;const T=E.clips.reduce((s,c)=>s+c.seconds,0);const inp=(f,pre=[])=>{A.push(...pre,'-i',P(f));return n++};
E.clips.forEach((c,i)=>{const img=/\.(jpe?g|png|webp)$/i.test(c.file),k=img?inp(c.file,['-loop','1','-framerate',String(fps),'-t',String(c.seconds)]):inp(c.file,c.from?['-ss',String(c.from)]:[]);const fr=Math.round(c.seconds*fps);
  F.push(`[${k}:v]fps=${fps},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=2,trim=end_frame=${fr},setpts=PTS-STARTPTS${c.fadeIn?`,fade=in:st=0:d=${c.fadeIn}`:''}${c.fadeOut?`,fade=out:st=${(c.seconds-c.fadeOut).toFixed(3)}:d=${c.fadeOut}`:''}[v${i}]`)});
F.push(E.clips.map((_,i)=>`[v${i}]`).join('')+`concat=n=${E.clips.length}:v=1:a=0[vc]`);let v='[vc]';
if(E.subtitles){const s=P(E.subtitles).replace(/\\/g,'/').replace(/:/g,'\\:').replace(/'/g,"\\'");F.push(`${v}subtitles='${s}':force_style='FontName=Inter,FontSize=${W>H?15:11},PrimaryColour=&H00FFFFFF,BackColour=&H99000000,BorderStyle=4,Outline=0,Shadow=0,MarginV=${W>H?34:70}'[vs]`);v='[vs]'}
const af='aresample=48000,aformat=channel_layouts=stereo',mix=[];
if(E.voice){const k=inp(E.voice.file);F.push(`[${k}:a]${af},adelay=${Math.round((E.voice.at||0)*1000)}:all=1,volume=${E.voice.volume??1},apad,atrim=0:${T},asplit=2[vo][key]`);mix.push('[vo]')}
if(E.music){const k=inp(E.music.file,E.music.from?['-ss',String(E.music.from)]:[]);F.push(`[${k}:a]${af},volume=${E.music.volume??.6},apad,atrim=0:${T},afade=in:d=0.8,afade=out:st=${Math.max(0,T-1.5)}:d=1.5[mu]`);if(E.voice)F.push('[mu][key]sidechaincompress=threshold=0.02:ratio=9:attack=60:release=700[md]');mix.push(E.voice?'[md]':'[mu]')}else if(E.voice)F.push('[key]anullsink');
(E.effects||[]).forEach((x,i)=>{const k=inp(x.file);F.push(`[${k}:a]${af},volume=${x.volume??.5},adelay=${Math.round(x.at*1000)}:all=1,apad,atrim=0:${T}[fx${i}]`);mix.push(`[fx${i}]`)});
if(mix.length)F.push(mix.join('')+`amix=inputs=${mix.length}:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[ao]`);
const out=P(E.output||'out/film.mp4');fs.mkdirSync(path.dirname(out),{recursive:true});
const r=spawnSync('ffmpeg',['-v','error','-stats','-y',...A,'-filter_complex',F.join(';'),'-map',v,...(mix.length?['-map','[ao]','-c:a','aac','-b:a','256k']:[]),'-t',String(T),'-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',out],{stdio:'inherit'});
if(r.status){console.error('FFmpeg stopped with an error.');process.exit(1)}console.log('\n'+path.relative(process.cwd(),out),T.toFixed(2)+' s');
