/* every spoken word with its time in the joined voice file, and where each line starts in the film */
const L:[number,number,string][]=[
[0,5.25,'Come .14 on, .28 | let’s .84 go 1.36 back 1.52 | fifty 1.78 years. 2.16 2.8'],
[0,8.35,'Two .14 friends .3 | sell .7 a 1.02 van 1.2 | and 1.5 a 1.86 calculator 1.98 2.8 | to 2.85 start 3.02 a 3.28 company. 3.44 3.95'],
[2.586,12.8,'Los 2.64 Altos, 2.84 California. 3.34 3.9 | An 4.42 ordinary 4.52 street. 4.92 5.5 | A 5.96 family 6.1 garage. 6.38 6.9'],
[7.184,18.3,'April 7.22 first, 7.5 1976. 8.04 8.95 | Steve 9.88 Jobs, 10.1 10.7 | Steve 10.78 Wozniak 11.02 11.75 | and 11.78 Ronald 11.94 Wayne 12.22 12.58 | found 12.6 Apple. 13.04 13.5 | Eleven 14.02 days 14.22 later, 14.54 15.1 | Wayne 15.3 walks 15.48 away. 15.82 16.2'],
[6.17,27.35,'For 6.26 eight 6.5 hundred 6.75 dollars. 7.1 7.85'],
[16.431,30.1,'Their 16.52 first 16.64 computer 16.96 17.3 | is 17.32 a 17.62 bare 17.76 circuit 18.1 board. 18.54 19'],
[2.926,41.6,'A 3.06 year 3.2 later 3.4 | comes 3.74 the 4.18 Apple 4.36 II. 4.6 5.2 | In 5.58 color. 5.74 6.2 | It’s 6.34 a 6.82 hit. 6.92 7.4'],
[31.138,48.3,'January 31.22 1984. 31.56 32.7 | The 33.44 Macintosh 33.58 arrives 34.14 | with 34.56 a 35.16 mouse, 35.28 | and 35.58 windows 36.2 | on 36.6 its 37 screen. 37.12 37.7'],
[7.445,61.0,'He 7.56 builds 7.74 another 8.02 one. 8.28 8.75 | Its 9.16 name? 9.3 9.75 | NeXT. 10.2 10.8'],
[40.829,65.5,'1997. 41.06 41.5 | Apple 41.54 buys 42.72 it, 43.06 | and 43.26 Jobs 43.82 comes 44.12 home. 44.42 44.9'],
[10.762,70.8,'1998. 10.94 12.2 | The 12.54 iMac. 12.66 13.4 | A 13.68 computer 13.8 | you 14.12 can 14.46 see 14.58 through. 14.86 15.4'],
[49.476,76.8,'2001. 49.54 50.2 | The 51.04 iPod. 51.22 52.1 | A 52.3 thousand 52.32 songs 52.7 | in 53.18 your 53.46 pocket. 53.58 54.1'],
[54.23,82.8,'2007. 54.3 55 | The 55.82 iPhone. 55.96 56.6 | One 57.02 year 57.2 later, 57.36 57.9 | the 57.98 App 58.14 Store 58.34 opens. 58.54 59.2'],
[59.376,90.0,'October 59.52 fifth, 59.72 2011. 60.64 61.3 | Steve 61.48 Jobs 62.08 dies. 62.48 63.1 | He 63.5 was 63.58 fifty-six. 63.74 64.7'],
[64.784,96.7,'In 64.86 2018, 65 66 | Apple 66.12 becomes 66.38 the 66.68 first 66.94 | public 67.32 American 67.74 company 68.12 | worth 68.62 one 69.2 trillion 69.5 dollars. 69.85 70.5'],
[15.438,104.4,'Today, 15.56 16.1 | more 16.35 than 16.52 two 16.66 and 16.8 a 16.9 half 17 | billion 17.22 Apple 17.9 devices 18.34 | are 18.72 in 19.08 use. 19.24 19.8'],
[75.337,109.9,'And 75.4 it 75.56 all 75.64 started 75.9 | with 76.32 a 76.64 van, 76.78 | and 77.14 a 77.72 calculator. 77.82 78.5']];
export type Chunk={a:number,b:number,w:{t:number,s:string}[]};
export const SUBS:Chunk[]=L.flatMap(([s,at,tx])=>{const c=tx.split('|').map(q=>{const k=q.trim().split(/\s+/);const w:{t:number,s:string}[]=[];let i=0;while(i+1<k.length){w.push({s:k[i],t:+k[i+1]});i+=2;if(i===k.length-1)break}
  return {w,e:i<k.length?+k[i]:0}});
  return c.map((q,i)=>({a:at+q.w[0].t-s-.04,b:at+(q.e||c[i+1].w[0].t)-s-.04,w:q.w.map(v=>({s:v.s,t:at+v.t-s}))}))});
