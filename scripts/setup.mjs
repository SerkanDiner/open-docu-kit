// Runs after npm install: copies the MapLibre worker and fills missing photos with neutral placeholders.
import fs from 'fs';import path from 'path';import {ROOT} from './env.mjs';import {png} from './png.mjs';
const dist=path.join(ROOT,'node_modules/maplibre-gl/dist');
const films=fs.readdirSync(path.join(ROOT,'films'));
for(const f of films){const pub=path.join(ROOT,'films',f,'public');fs.mkdirSync(pub,{recursive:true});
  if(fs.existsSync(dist))for(const n of fs.readdirSync(dist))if(/^maplibre-gl-(worker|shared)\.mjs$/.test(n))fs.copyFileSync(path.join(dist,n),path.join(pub,n));
  const list=path.join(ROOT,'films',f,'photos.json');if(!fs.existsSync(list))continue;const made=[];
  for(const p of JSON.parse(fs.readFileSync(list,'utf8'))){const t=path.join(pub,p.file);if(fs.existsSync(t))continue;fs.writeFileSync(t,png(p.w,p.h,p.kind||'photo'));made.push(p.file)}
  if(made.length){fs.writeFileSync(path.join(pub,'PLACEHOLDERS'),made.join('\n')+'\n');console.log(`[${f}] ${made.length} placeholder pictures written. The real photos are listed in films/${f}/photos.json`)}}
// land10.json is shared: keep one copy in the repository
const big=path.join(ROOT,'films/yusuf/public/land10.json'),dst=path.join(ROOT,'films/apple-50/public/land10.json');if(fs.existsSync(big)&&!fs.existsSync(dst))fs.copyFileSync(big,dst);
