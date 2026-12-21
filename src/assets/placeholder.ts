// Neutral placeholder pictures, written by setup where a film's real photo is missing.
import zlib from 'node:zlib';

export type PhotoKind = 'photo' | 'cutout' | 'depth';

const T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc = (b: Uint8Array): number => {
  let c = 0xffffffff;
  for (const x of b) c = (T[(c ^ x) & 255] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (k: string, d: Buffer): Buffer => {
  const o = Buffer.alloc(12 + d.length);
  o.writeUInt32BE(d.length, 0);
  o.write(k, 4, 'latin1');
  d.copy(o, 8);
  o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length);
  return o;
};
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/**
 * The header and uncompressed pixel rows of a placeholder. Identical on every machine, unlike the
 * compressed file, whose bytes may depend on the zlib version.
 * kind: photo = soft gradient with a frame, cutout = same with transparent edges, depth = flat mid grey
 */
export function placeholderPixels(w: number, h: number, kind: string): {header: Buffer; raw: Buffer} {
  const s = Math.max(1, Math.ceil(Math.max(w, h) / 480));
  const W = Math.round(w / s);
  const H = Math.round(h / s);
  const a = kind === 'cutout';
  const n = a ? 4 : 3;
  const raw = Buffer.alloc(H * (1 + W * n));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * (1 + W * n) + 1 + x * n;
      const u = x / W;
      const v = y / H;
      const e = Math.min(u, 1 - u, v, 1 - v);
      let c = kind === 'depth' ? [128, 128, 128] : [150 - 70 * v, 122 - 56 * v, 98 - 40 * v];
      if (kind !== 'depth' && e > 0.03 && e < 0.036) c = [225, 205, 160];
      raw[i] = c[0] ?? 0;
      raw[i + 1] = c[1] ?? 0;
      raw[i + 2] = c[2] ?? 0;
      if (a) raw[i + 3] = e > 0.02 ? 255 : 0;
    }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(W, 0);
  header.writeUInt32BE(H, 4);
  header[8] = 8;
  header[9] = a ? 6 : 2;
  return {header, raw};
}

/** A placeholder PNG file. */
export const png = (w: number, h: number, kind: string): Buffer => {
  const {header, raw} = placeholderPixels(w, h, kind);
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};

/**
 * True when `file` holds exactly the placeholder setup would write for this size and kind.
 * Compares decoded pixels, so a placeholder made with another zlib version is still recognised.
 */
export function isPlaceholder(file: Buffer, w: number, h: number, kind: string): boolean {
  if (file.length < 33 || !file.subarray(0, 8).equals(SIGNATURE)) return false;
  const want = placeholderPixels(w, h, kind);
  const idat: Buffer[] = [];
  let header: Buffer | null = null;
  for (let p = 8; p + 12 <= file.length; ) {
    const len = file.readUInt32BE(p);
    const type = file.toString('latin1', p + 4, p + 8);
    if (p + 12 + len > file.length) return false;
    const data = file.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') header = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (!header?.equals(want.header)) return false;
  try {
    return zlib.inflateSync(Buffer.concat(idat)).equals(want.raw);
  } catch {
    return false;
  }
}
