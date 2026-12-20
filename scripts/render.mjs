// node scripts/render.mjs FILM still COMP 1.5 4 9        → films/FILM/stills/COMP-1.5.jpg
// node scripts/render.mjs FILM png   COMP 3              → transparent PNG (titles, timelines)
// node scripts/render.mjs FILM vid   COMP NAME 0 8 …     → films/FILM/out/NAME.mp4 (seconds from, to)
// node scripts/render.mjs FILM list                      → the compositions of that film
import {bundle} from '@remotion/bundler';import {getCompositions,selectComposition,renderStill,renderMedia,ensureBrowser} from '@remotion/renderer';
import fs from 'fs';import os from 'os';import path from 'path';import {film} from './env.mjs';
const [name,mode,id,...A]=process.argv.slice(2);const dir=film(name);if(!mode){console.error('Say what to draw: still, png, vid or list. See the top of scripts/render.mjs');process.exit(1)}
const browserExecutable=process.env.CHROME_PATH||undefined;if(!browserExecutable)await ensureBrowser();
const serveUrl=await bundle({entryPoint:path.join(dir,'src/index.tsx'),publicDir:path.join(dir,'public')});
const o={serveUrl,browserExecutable,chromiumOptions:{gl:process.env.GL||'swangle'},timeoutInMilliseconds:180000,logLevel:'error',onBrowserLog:l=>{if(/MAPERR|WebGLProgram|Uncaught/.test(l.text))console.error(l.text.slice(0,600))}};
if(mode==='list'){for(const c of await getCompositions(serveUrl,o))console.log(c.id,c.width+'x'+c.height,(c.durationInFrames/c.fps)+' s');process.exit(0)}
const composition=await selectComposition({...o,id});const fps=composition.fps;const mk=d=>{fs.mkdirSync(path.join(dir,d),{recursive:true});return path.join(dir,d)};
if(mode==='still'||mode==='png'){const d=mk('stills');for(const t of A){const k=Date.now(),p=mode==='png',out=path.join(d,`${id}-${t}.${p?'png':'jpg'}`);await renderStill({...o,composition,frame:Math.min(composition.durationInFrames-1,Math.round(+t*fps)),output:out,imageFormat:p?'png':'jpeg',...(p?{}:{jpegQuality:88})});console.log(path.relative(process.cwd(),out),Date.now()-k+' ms')}}
else if(mode==='vid'){const d=mk('out');for(let i=0;i+2<A.length+0;i+=3){const [n,x,y]=A.slice(i,i+3),k=Date.now(),tmp=path.join(d,`_${n}.mp4`);await renderMedia({...o,composition,codec:'h264',crf:20,x264Preset:'medium',imageFormat:'jpeg',jpegQuality:94,muted:true,concurrency:+process.env.CONCURRENCY||Math.max(1,os.cpus().length>>1),frameRange:[Math.round(x*fps),Math.min(composition.durationInFrames,Math.round(y*fps))-1],outputLocation:tmp});fs.renameSync(tmp,path.join(d,n+'.mp4'));console.log(`films/${name}/out/${n}.mp4`,((Date.now()-k)/1000).toFixed(0)+' s')}}
else{console.error('Unknown mode '+mode);process.exit(1)}
process.exit(0);
