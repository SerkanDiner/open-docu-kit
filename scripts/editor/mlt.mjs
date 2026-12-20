// Convert the basic edit.json clip list to an MLT timeline. Final mix stays with assemble.mjs.
import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export function toMlt(edit,base){
 const {width=1920,height=1080,fps=30,clips}=edit;
 if(![width,height,fps].every(Number.isInteger)||width<2||height<2||fps<1||!Array.isArray(clips)||!clips.length)throw Error('Invalid timeline dimensions or empty clips.');
 const entries=[],producers=[];let end=0;
 for(const [i,c] of clips.entries()){
  if(typeof c.file!=='string'||!Number.isFinite(c.seconds)||c.seconds<=0||!Number.isFinite(c.from??0)||(c.from??0)<0)throw Error('Invalid clip '+i);
  const file=path.resolve(base,c.file);if(!fs.existsSync(file)||!fs.statSync(file).isFile())throw Error('Missing clip '+file);
  const start=Math.round((c.from||0)*fps),length=Math.max(1,Math.round(c.seconds*fps)),out=start+length-1;end+=length;
  const still=/\.(jpe?g|png|webp)$/i.test(file);
  producers.push('<producer id="p'+i+'" in="0" out="'+out+'"><property name="resource">'+esc(file)+'</property><property name="mlt_service">'+(still?'qimage':'avformat')+'</property><property name="length">'+(out+1)+'</property><property name="eof">pause</property><property name="set.test_audio">1</property></producer>');
  entries.push('<entry producer="p'+i+'" in="'+start+'" out="'+out+'"/>');
 }
 const gcd=(a,b)=>b?gcd(b,a%b):a,g=gcd(width,height);
 return '<?xml version="1.0" encoding="utf-8"?>\n<mlt LC_NUMERIC="C" producer="timeline"><profile description="Open Docu Kit" width="'+width+'" height="'+height+'" frame_rate_num="'+fps+'" frame_rate_den="1" progressive="1" sample_aspect_num="1" sample_aspect_den="1" display_aspect_num="'+width/g+'" display_aspect_den="'+height/g+'" colorspace="709"/>\n'+producers.join('\n')+'\n<playlist id="timeline" in="0" out="'+(end-1)+'">'+entries.join('\n')+'</playlist></mlt>\n';
}
function main(){const [cmd,src,out]=process.argv.slice(2);if(!src||!out)throw Error('Usage: editor export EDIT.json PROJECT.mlt | editor render PROJECT.mlt OUTPUT.mp4');
 if(cmd==='export'){const edit=JSON.parse(fs.readFileSync(src));fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,toMlt(edit,path.dirname(path.resolve(src))));if(edit.voice||edit.music||edit.effects||edit.subtitles||edit.clips.some(c=>c.fadeIn||c.fadeOut))console.warn('Basic visual cut exported; audio, effects, fades and subtitles remain in edit.json. Use assemble for the finished mix.');console.log(out);}
 else if(cmd==='render'){if(!fs.existsSync(src))throw Error('Missing MLT project');fs.mkdirSync(path.dirname(out),{recursive:true});const r=spawnSync(process.env.MELT||'melt',[path.resolve(src),'-consumer','avformat:'+path.resolve(out),'vcodec=libx264','acodec=aac','real_time=-1','terminate_on_pause=1','-silent'],{stdio:'inherit'});if(r.error||r.status!==0||!fs.existsSync(out))throw Error('MLT render failed; install melt with FFmpeg consumer.');}
 else throw Error('Unknown editor command.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{main();}catch(e){console.error(e.message);process.exitCode=1;}}
