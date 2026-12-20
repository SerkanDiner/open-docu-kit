import {spawnSync} from 'node:child_process';import fs from 'node:fs';import path from 'node:path';
const [cmd,...args]=process.argv.slice(2);
const status=(bin,argv)=>{const r=spawnSync(bin,argv,{encoding:'utf8',timeout:10000,windowsHide:true});return !r.error&&r.status===0?'available':'not found / not responding'};
function run(bin,argv){const r=spawnSync(bin,argv,{stdio:'inherit',windowsHide:true});if(r.error||r.status!==0)throw Error(bin+' failed or is not installed. '+(r.error?.message||''));}
try{
 if(cmd==='doctor'){for(const [n,bin,flags] of [['FFmpeg',process.env.FFMPEG||'ffmpeg',['-version']],['Blender',process.env.BLENDER||'blender',['--version']],['FluidSynth',process.env.FLUIDSYNTH||'fluidsynth',['--version']],['MLT',process.env.MELT||'melt',['-version']],['CLI-Hub','cli-hub',['--help']],['Whisper.cpp',process.env.WHISPER||'whisper-cli',['--help']]])console.log(n.padEnd(15),status(bin,flags));}
 else if(cmd==='hub'){if(!['list','search','info'].includes(args[0]))throw Error('Use hub list, hub search QUERY, or hub info NAME. Install third-party tools yourself after reviewing them.');run('cli-hub',args);}
 else if(cmd==='whisper'){const [model,input,out]=args;if(!model||!input||!out||!fs.existsSync(model)||!fs.existsSync(input))throw Error('Usage: tools whisper MODEL.bin INPUT.wav OUTPUT_PREFIX');fs.mkdirSync(path.dirname(out),{recursive:true});run(process.env.WHISPER||'whisper-cli',['-m',path.resolve(model),'-f',path.resolve(input),'-osrt','-of',path.resolve(out)]);}
 else throw Error('Commands: doctor, hub list/search/info, whisper MODEL INPUT OUTPUT_PREFIX');
}catch(e){console.error(e.message);process.exitCode=1;}
