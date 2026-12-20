import path from 'node:path';import fs from 'node:fs';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const [example='engine',mode='preview',dest=path.join(root,'production-out','engine')]=process.argv.slice(2);
try{
 if(example!=='engine'||!['model','preview','full'].includes(mode))throw Error('Usage: blender engine [model|preview|full] [output-directory]');
 const target=path.resolve(dest);fs.mkdirSync(target,{recursive:true});
 const r=spawnSync(process.env.BLENDER||'blender',['-b','--factory-startup','--python-exit-code','1','--python',path.join(root,'examples','engineering','engine.py'),'--','--out',target,'--mode',mode],{stdio:'inherit'});
 if(r.error||r.status!==0||!fs.existsSync(path.join(target,'Engine_Four_Stroke.blend')))throw Error('Blender failed or is not installed; set BLENDER to its executable.');
}catch(e){console.error(e.message);process.exitCode=1;}
