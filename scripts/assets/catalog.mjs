import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomUUID} from 'node:crypto';

export const MAX_BYTES = 100 * 1024 * 1024;
const TYPES = {
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.gif':'image/gif',
  '.mp4':'video/mp4','.webm':'video/webm','.mov':'video/quicktime',
  '.wav':'audio/wav','.mp3':'audio/mpeg','.ogg':'audio/ogg','.flac':'audio/flac',
  '.glb':'model/gltf-binary','.obj':'application/octet-stream','.blend':'application/octet-stream',
  '.hdr':'application/octet-stream','.exr':'application/octet-stream'
};
const clean = (v, max=500) => typeof v === 'string' ? v.trim().slice(0,max) : '';
function sourceUrl(value) {
  const u = new URL(value);
  if (!['http:','https:'].includes(u.protocol) || u.username || u.password) throw Error('Use a public HTTP(S) source URL.');
  return u.href;
}
export function metadata(input, reference=false) {
  const title=clean(input.title), source=sourceUrl(input.source), creator=clean(input.creator),
    licence=clean(input.licence), rights=clean(input.rights,2000), tags=clean(input.tags,1000).split(',').map(t=>t.trim()).filter(Boolean);
  if (!title) throw Error('A title is required.');
  if (!reference && (!creator || !licence || !rights || input.approved !== true)) throw Error('Creator, licence, rights evidence and approval are required for imports.');
  return {title,source,creator,licence,rights,tags,status:reference?'reference':'approved'};
}
export function openCatalog(root) {
  const db=path.join(root,'catalog.json'), media=path.join(root,'media');
  fs.mkdirSync(media,{recursive:true});
  const read=()=>fs.existsSync(db)?JSON.parse(fs.readFileSync(db,'utf8')):[];
  const write=items=>{const tmp=path.join(root,'.catalog-'+randomUUID()+'.tmp');fs.writeFileSync(tmp,JSON.stringify(items,null,2)+'\n');fs.renameSync(tmp,db);};
  function addReference(input) {
    const m=metadata(input,true), items=read();
    const existing=items.find(x=>x.status==='reference'&&x.source===m.source);
    if(existing)return {asset:existing,duplicate:true};
    const asset={id:randomUUID(),...m,createdAt:new Date().toISOString(),uses:[]};
    write([...items,asset]);return {asset,duplicate:false};
  }
  function addFile(input, filename, bytes) {
    const m=metadata(input);
    if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>MAX_BYTES)throw Error('Choose a nonempty file up to 100 MB.');
    const ext=path.extname(filename||'').toLowerCase(), mime=TYPES[ext];
    if(!mime)throw Error('Unsupported file extension.');
    const hash=createHash('sha256').update(bytes).digest('hex'), items=read();
    const existing=items.find(x=>x.sha256===hash);
    if(existing)return {asset:existing,duplicate:true};
    const stored=hash+ext;
    fs.writeFileSync(path.join(media,stored),bytes);
    const asset={id:randomUUID(),...m,filename:path.basename(filename),stored,mime,size:bytes.length,sha256:hash,createdAt:new Date().toISOString(),uses:[]};
    write([...items,asset]);return {asset,duplicate:false};
  }
  const find=id=>read().find(x=>x.id===id);
  function use(id,film,filmsRoot) {
    if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(film))throw Error('Invalid film folder.');
    const target=path.join(filmsRoot,film);
    if(!fs.existsSync(path.join(target,'src','index.tsx')))throw Error('Film does not exist. Copy films/starter first.');
    const items=read(), asset=items.find(x=>x.id===id);
    if(!asset||asset.status!=='approved'||!asset.stored)throw Error('Only approved media can be attached.');
    const dir=path.join(target,'media');fs.mkdirSync(dir,{recursive:true});
    const filename='asset-'+asset.stored, dest=path.join(dir,filename);
    if(!fs.existsSync(dest))fs.copyFileSync(path.join(media,asset.stored),dest);
    const creditsFile=path.join(dir,'asset-credits.json');
    const credits=fs.existsSync(creditsFile)?JSON.parse(fs.readFileSync(creditsFile,'utf8')):[];
    if(!credits.some(x=>x.id===id))fs.writeFileSync(creditsFile,JSON.stringify([...credits,{id,filename,title:asset.title,source:asset.source,creator:asset.creator,licence:asset.licence,rights:asset.rights}],null,2)+'\n');
    if(!asset.uses.includes(film)){asset.uses.push(film);write(items);}
    return {file:'media/'+filename,asset};
  }
  return {read,find,addFile,addReference,use,media};
}
