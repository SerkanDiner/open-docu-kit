/* Timings measured from the recorded narration (voice "Will", vidIQ, 21 Dec 2026): media/voice.wav, placed by place.py.
   Each line has its start and end in film seconds and the spoken phrases inside it (the stretches between pauses).
   When a line's phrases (split at , . : ! ?) match the measured ones in number, each phrase's words are spread over its own stretch;
   otherwise the words are spread over the whole line by their length, with a pause after commas and full stops.
   Lines with more pauses than punctuation have their neighbouring pauses joined so each phrase keeps its own stretch.
   The builder is the one used by the earlier Curious Fox Shorts. */
/* where the subtitles sit: higher in S16 (69.8-77.4 s) so they do not cover the small Earth */
export const subTop=(t:number)=>t>=69.8&&t<77.4?700:1046;
export type Chunk={a:number,b:number,line:number,w:{s:string,t:number}[]};
type Row=[number,number,string,[number,number][]];
const ROWS:Row[]=[
  // line 0 has no subtitle: the title "Christmas Day 1968" is on screen
  [3.3,7.94,"Three men are behind the Moon. One engine must bring them home.",[[3.3,5.3],[5.65,7.94]]],
  [8.25,9.89,"Come on, let's open the book.",[[8.25,8.73],[8.96,9.89]]],
  [11.0,17.31,"December 21st. For the first time, a Saturn\u00a0V rocket lifts off with people on board.",[[11.0,12.3],[12.7,13.81],[13.97,17.31]]],
  [17.9,22.24,"Frank Borman, Jim Lovell and Bill Anders are flying to the Moon.",[[17.9,18.83],[19.02,22.24]]],
  [22.8,27.23,"On Christmas Eve, they slip behind it and fire their engine to stay in orbit.",[[22.8,23.86],[24.04,27.23]]],
  [28.2,34.98,"Hours later, Bill Anders sees what no one has ever seen: the Earth, rising over the Moon.",[[28.2,29.11],[29.36,32.28],[32.53,33.26],[33.51,34.98]]],
  [35.3,37.91,"Now it's Christmas, and time to go home.",[[35.3,36.49],[36.69,37.91]]],
  [38.8,43.78,"Behind the Moon, out of contact, they must fire the same engine again.",[[38.8,39.75],[40.1,41.08],[41.43,43.78]]],
  [44.2,49.52,"Only this engine can take them out of lunar orbit. If it fails, they stay there.",[[44.2,47.1],[47.5,48.37],[48.72,49.52]]],
  [50.2,53.38,"In Houston, Mission Control can only wait.",[[50.2,51.05],[51.35,53.38]]],
  [53.8,58.95,"Three minutes and twenty-three seconds of fire, that no one on Earth can see.",[[53.8,56.59],[56.99,58.95]]],
  [59.65,62.02,"Then, a voice from behind the Moon:",[[59.65,60.1],[60.5,62.02]]],
  // line 13 has no subtitle: Lovell's words are on screen as the quote
  [66.1,69.03,"Two days later, they splash down in the Pacific.",[[66.1,67.05],[67.27,69.03]]],
  [70.1,76.34,"Bill Anders said later: they went to explore the Moon, and what they really discovered was the Earth.",[[70.1,71.52],[71.92,73.47],[73.87,76.34]]],
  [82.5,85.48,"Tomorrow, another book. See you in the treehouse.",[[82.5,83.04],[83.28,83.98],[84.38,85.48]]],
];
export const LINES=ROWS.map(([start,end,text,segs])=>({start,end,text,segs}));
const weight=(w:string)=>w.length+1+(/[.!?]$/.test(w)?5:/[,:]$/.test(w)?3:0);
const spread=(ws:string[],a:number,b:number)=>{const W=ws.reduce((s,w)=>s+w.length+1,0);let acc=0;
  return ws.map(w=>{const t=a+(b-a)*acc/W;acc+=w.length+1;return [w,+t.toFixed(3)] as [string,number]})};
const byWeight=(ws:string[],start:number,end:number)=>{const W=ws.reduce((a,w)=>a+weight(w),0)-(weight(ws[ws.length-1])-ws[ws.length-1].length-1);
  let acc=0;return ws.map(w=>{const t=start+(end-start)*acc/W;acc+=weight(w);return [w,+t.toFixed(3)] as [string,number]})};
const phrases=(ws:string[])=>{const out:string[][]=[];let cur:string[]=[];ws.forEach((w,i)=>{cur.push(w);if(/[,.:!?]$/.test(w)||i===ws.length-1){out.push(cur);cur=[]}});return out};
const RAW:[number,[string,number][]][]=LINES.map(({start,end,text,segs})=>{const ws=text.split(' '),ph=phrases(ws);
  return [end+.35,ph.length===segs.length?ph.flatMap((p,i)=>spread(p,segs[i][0],segs[i][1])):byWeight(ws,start,end)]});
export const SUBS:Chunk[]=(()=>{const out:Chunk[]=[];RAW.forEach(([end,w],line)=>{const brk=(s:string)=>/[,.:!]$/.test(s);let cur:[string,number][]=[];
  const push=()=>{if(cur.length){out.push({line,w:cur.map(([s,t])=>({s,t})),a:cur[0][1]-.05,b:0});cur=[]}};
  w.forEach((x,i)=>{cur.push(x);if(cur.length===3||brk(x[0])&&cur.length>=1&&i<w.length-1&&(cur.length>1||x[0].length>5))push()});push();
  for(let i=0;i<out.length;i++)if(out[i].line===line)out[i].b=i+1<out.length&&out[i+1].line===line?out[i+1].a:end});
  for(let i=0;i+1<out.length;i++)out[i].b=Math.min(out[i].b,out[i+1].a);return out})();
