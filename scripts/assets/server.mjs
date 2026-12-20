import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {openCatalog,MAX_BYTES} from './catalog.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const html=fs.readFileSync(new URL('./index.html',import.meta.url));
export function createAssetServer({library=path.join(root,'asset-library'),filmsRoot=path.join(root,'films'),port=4178}={}) {
  const catalog=openCatalog(library);
  const server=http.createServer(async(req,res)=>{
    const host=req.headers.host;
    if(host!== '127.0.0.1:'+server.address().port){res.writeHead(403);return res.end('Local host required');}
    const origin='http://'+host;
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-store');
    const json=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
    async function body(max) {
      const chunks=[];let total=0;
      for await(const chunk of req){total+=chunk.length;if(total>max)throw Error('File or request too large.');chunks.push(chunk);}
      return Buffer.concat(chunks);
    }
    try{
      const url=new URL(req.url,origin);
      if(req.method==='GET'&&url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self'; media-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"});return res.end(html);}
      if(req.method==='GET'&&url.pathname==='/assets')return json(catalog.read());
      if(req.method==='GET'&&url.pathname==='/films')return json(fs.existsSync(filmsRoot)?fs.readdirSync(filmsRoot).filter(n=>fs.existsSync(path.join(filmsRoot,n,'src','index.tsx'))):[]);
      if(req.method==='GET'&&url.pathname.startsWith('/media/')){
        const a=catalog.find(url.pathname.slice(7));
        if(!a?.stored)return json({error:'Not found'},404);
        const file=path.join(catalog.media,a.stored);
        const preview=/^(image|video|audio)\//.test(a.mime);
        res.writeHead(200,{'Content-Type':preview?a.mime:'application/octet-stream','Content-Length':fs.statSync(file).size,...(!preview?{'Content-Disposition':'attachment'}:{})});
        return fs.createReadStream(file).pipe(res);
      }
      if(req.method!=='POST')return json({error:'Not found'},404);
      if(req.headers.origin!==origin||req.headers['x-docu-kit']!=='1')return json({error:'Open the local studio in your browser.'},403);
      if(url.pathname==='/import'){
        const input=JSON.parse(decodeURIComponent(req.headers['x-asset-metadata']||''));
        return json(catalog.addFile(input,input.filename,await body(MAX_BYTES)),201);
      }
      const input=JSON.parse((await body(32*1024)).toString());
      if(url.pathname==='/reference')return json(catalog.addReference(input),201);
      if(url.pathname==='/use')return json(catalog.use(input.id,input.film,filmsRoot));
      return json({error:'Not found'},404);
    }catch(e){if(!res.headersSent)json({error:e.message},400);else res.end();}
  });
  return {server,catalog,listen:()=>new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve(server.address()));})};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.ASSET_PORT||4178);
  const app=createAssetServer({port});
  app.listen().then(a=>console.log('Asset Studio: http://127.0.0.1:'+a.port+' (Ctrl+C to stop)')).catch(e=>{console.error(e.message);process.exitCode=1;});
}
