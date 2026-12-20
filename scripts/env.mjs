import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
export const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const f=path.join(ROOT,'.env');
if(fs.existsSync(f))for(const l of fs.readFileSync(f,'utf8').split('\n')){const m=l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);if(m&&m[2]&&!process.env[m[1]])process.env[m[1]]=m[2]}
export const film=n=>{const d=path.join(ROOT,'films',n||'');if(!n||!fs.existsSync(path.join(d,'src/index.tsx'))){console.error('Unknown film "'+(n||'')+'". Choose one of: '+fs.readdirSync(path.join(ROOT,'films')).join(', '));process.exit(1)}return d};
