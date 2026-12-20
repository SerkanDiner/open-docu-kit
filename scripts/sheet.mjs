// Contact sheet, to check a film without watching it: node scripts/sheet.mjs video.mp4 [every=2] [columns=5]
import {execFileSync as run} from 'child_process';
const [v,every=2,cols=5]=process.argv.slice(2);if(!v){console.error('Usage: npm run sheet -- video.mp4 [seconds between frames] [columns]');process.exit(1)}
const d=+run('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',v]);const n=Math.max(1,Math.floor(d/every));const out=v.replace(/\.\w+$/,'')+'-sheet.jpg';
run('ffmpeg',['-v','error','-y','-i',v,'-vf',`fps=1/${every},scale=384:-2,tile=${cols}x${Math.ceil(n/cols)}`,'-frames:v','1','-q:v','3',out]);console.log(out,`(${n} frames, one every ${every} s)`);
