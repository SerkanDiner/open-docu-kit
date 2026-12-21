// Renders only the subtitles, on a transparent background, so they can be laid over the assembled film
// without drawing any 3D shot again.   node films/apollo8/subs-render.mjs  ->  films/apollo8/out/subs.mov (ProRes 4444 with alpha)
import {bundle} from '@remotion/bundler';import {selectComposition,renderMedia,ensureBrowser} from '@remotion/renderer';
import path from 'path';import {fileURLToPath} from 'url';
const dir=path.dirname(fileURLToPath(import.meta.url));
const browserExecutable=process.env.CHROME_PATH||undefined;if(!browserExecutable)await ensureBrowser();
const serveUrl=await bundle({entryPoint:path.join(dir,'src/index.tsx'),publicDir:path.join(dir,'public')});
const o={serveUrl,browserExecutable,chromiumOptions:{gl:'swangle'},timeoutInMilliseconds:180000,logLevel:'error'};
const composition=await selectComposition({...o,id:'subs'});const k=Date.now();
await renderMedia({...o,composition,codec:'prores',proResProfile:'4444',imageFormat:'png',pixelFormat:'yuva444p10le',muted:true,concurrency:10,outputLocation:path.join(dir,'out/subs.mov')});
console.log('out/subs.mov',Math.round((Date.now()-k)/1000),'s');process.exit(0);
