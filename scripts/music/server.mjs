import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const dir=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(dir,'../..');
const port=Number(process.env.MUSIC_PORT||4179);
const routes={'/':['index.html','text/html; charset=utf-8'],'/core.mjs':['core.mjs','text/javascript'],'/tone-preview.mjs':['tone-preview.mjs','text/javascript']};
const server=http.createServer((req,res)=>{
 if(req.headers.host!=='127.0.0.1:'+port||req.method!=='GET'){res.writeHead(403);return res.end();}
 const url=new URL(req.url,'http://127.0.0.1:'+port);
 const item=routes[url.pathname];if(!item&&url.pathname!=='/tone.js'){res.writeHead(404);return res.end();}
 const file=item?path.join(dir,item[0]):path.join(root,'node_modules','tone','build','Tone.js');
 if(!fs.existsSync(file)){res.writeHead(404);return res.end('Optional Tone.js build not installed');}
 res.writeHead(200,{'Content-Type':item?item[1]:'text/javascript','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
});server.listen(port,'127.0.0.1',()=>console.log('Music Studio: http://127.0.0.1:'+port));
