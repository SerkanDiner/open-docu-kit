import zlib from 'zlib';
const T=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc=b=>{let c=0xffffffff;for(const x of b)c=T[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0};
const chunk=(k,d)=>{const o=Buffer.alloc(12+d.length);o.writeUInt32BE(d.length,0);o.write(k,4,'latin1');d.copy(o,8);o.writeUInt32BE(crc(o.subarray(4,8+d.length)),8+d.length);return o};
/* kind: photo = soft gradient with a frame, cutout = same with transparent edges, depth = flat mid grey */
export const png=(w,h,kind)=>{const s=Math.max(1,Math.ceil(Math.max(w,h)/480)),W=Math.round(w/s),H=Math.round(h/s),a=kind==='cutout',n=a?4:3;const raw=Buffer.alloc(H*(1+W*n));
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*(1+W*n)+1+x*n,u=x/W,v=y/H,e=Math.min(u,1-u,v,1-v);let c=kind==='depth'?[128,128,128]:[150-70*v,122-56*v,98-40*v];if(kind!=='depth'&&e>.03&&e<.036)c=[225,205,160];raw[i]=c[0];raw[i+1]=c[1];raw[i+2]=c[2];if(a)raw[i+3]=e>.02?255:0}
  const hd=Buffer.alloc(13);hd.writeUInt32BE(W,0);hd.writeUInt32BE(H,4);hd[8]=8;hd[9]=a?6:2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hd),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])};
