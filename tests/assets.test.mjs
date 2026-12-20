import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {openCatalog,metadata} from '../scripts/assets/catalog.mjs';
import {createAssetServer} from '../scripts/assets/server.mjs';

const info={title:'Test image',source:'https://example.org/image',creator:'Test creator',licence:'Own work',rights:'Synthetic test',tags:'ancient, market',approved:true};
function fixture(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'docu-kit-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));return root;}
test('metadata requires approved rights and valid source',()=>{
  assert.throws(()=>metadata({...info,approved:false}),/approval/);
  assert.throws(()=>metadata({...info,source:'javascript:alert(1)'}),/HTTP/);
  assert.deepEqual(metadata(info).tags,['ancient','market']);
});
test('reference deduplication and production isolation',t=>{
  const c=openCatalog(fixture(t)), a=c.addReference({title:'Reference',source:info.source});
  assert.equal(a.asset.status,'reference');assert.equal(c.addReference({title:'Again',source:info.source}).duplicate,true);
  assert.throws(()=>c.use(a.asset.id,'starter',path.join(fixture(t),'films')),/Film does not exist/);
});
test('import deduplicates, persists, and attaches with credits',t=>{
  const root=fixture(t), c=openCatalog(path.join(root,'library')), films=path.join(root,'films');
  fs.mkdirSync(path.join(films,'starter','src'),{recursive:true});fs.writeFileSync(path.join(films,'starter','src','index.tsx'),'');
  const bytes=Buffer.from('synthetic image fixture');
  const a=c.addFile(info,'foo.png',bytes);
  assert.equal(a.duplicate,false);
  assert.equal(c.addFile(info,'other.jpg',bytes).duplicate,true);
  assert.throws(()=>c.addFile(info,'bad.html',bytes),/Unsupported/);
  assert.throws(()=>c.addFile(info,'empty.png',Buffer.alloc(0)),/nonempty/);
  assert.throws(()=>c.use(a.asset.id,'../escape',films),/Invalid/);
  const ref=c.addReference(info);assert.throws(()=>c.use(ref.asset.id,'starter',films),/approved/);
  const result=c.use(a.asset.id,'starter',films);c.use(a.asset.id,'starter',films);
  assert.deepEqual(fs.readFileSync(path.join(films,'starter',result.file)),bytes);
  assert.equal(JSON.parse(fs.readFileSync(path.join(films,'starter','media','asset-credits.json'))).length,1);
  assert.deepEqual(openCatalog(path.join(root,'library')).find(a.asset.id).uses,['starter']);
});
test('loopback studio HTTP workflow and origin checks',async t=>{
  const root=fixture(t),films=path.join(root,'films');fs.mkdirSync(path.join(films,'starter','src'),{recursive:true});fs.writeFileSync(path.join(films,'starter','src','index.tsx'),'');
  const app=createAssetServer({library:path.join(root,'library'),filmsRoot:films,port:0});
  const addr=await app.listen();t.after(()=>new Promise(resolve=>app.server.close(resolve)));
  const base='http://127.0.0.1:'+addr.port;
  const page=await fetch(base);assert.equal(page.status,200);assert.match(await page.text(),/Asset Studio/);
  const headers={'Origin':base,'X-Docu-Kit':'1','X-Asset-Metadata':encodeURIComponent(JSON.stringify({...info,filename:'test.png'}))};
  const bad=await fetch(base+'/reference',{method:'POST',headers:{Origin:'https://example.org','X-Docu-Kit':'1'},body:'{}'});assert.equal(bad.status,403);
  const r=await fetch(base+'/import',{method:'POST',headers,body:Buffer.from('fixture')});assert.equal(r.status,201);const {asset}=await r.json();
  const media=await fetch(base+'/media/'+asset.id);assert.equal(await media.text(),'fixture');
  assert.equal((await (await fetch(base+'/assets')).json()).length,1);
  assert.deepEqual(await (await fetch(base+'/films')).json(),['starter']);
  const use=await fetch(base+'/use',{method:'POST',headers:{Origin:base,'X-Docu-Kit':'1'},body:JSON.stringify({id:asset.id,film:'starter'})});assert.equal(use.status,200);
});
