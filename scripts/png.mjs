// Neutral placeholder pictures, written by setup.mjs where a film's real photo is missing.
import zlib from 'node:zlib';

const T = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
/** @param {Uint8Array} b */
const crc = (b) => {
  let c = 0xffffffff;
  for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
/** @param {string} k @param {Buffer} d */
const chunk = (k, d) => {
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
 * @param {number} w @param {number} h @param {string} kind
 * @returns {{header: Buffer, raw: Buffer}}
 */
export function placeholderPixels(w, h, kind) {
  const s = Math.max(1, Math.ceil(Math.max(w, h) / 480)), W = Math.round(w / s), H = Math.round(h / s), a = kind === 'cutout', n = a ? 4 : 3;
  const raw = Buffer.alloc(H * (1 + W * n));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * (1 + W * n) + 1 + x * n, u = x / W, v = y / H, e = Math.min(u, 1 - u, v, 1 - v);
      let c = kind === 'depth' ? [128, 128, 128] : [150 - 70 * v, 122 - 56 * v, 98 - 40 * v];
      if (kind !== 'depth' && e > 0.03 && e < 0.036) c = [225, 205, 160];
      raw[i] = c[0];
      raw[i + 1] = c[1];
      raw[i + 2] = c[2];
      if (a) raw[i + 3] = e > 0.02 ? 255 : 0;
    }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(W, 0);
  header.writeUInt32BE(H, 4);
  header[8] = 8;
  header[9] = a ? 6 : 2;
  return {header, raw};
}

/** A placeholder PNG file. @param {number} w @param {number} h @param {string} kind */
export const png = (w, h, kind) => {
  const {header, raw} = placeholderPixels(w, h, kind);
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};

/**
 * True when `file` holds exactly the placeholder setup.mjs would write for this size and kind.
 * Compares decoded pixels, so a placeholder made with another zlib version is still recognised.
 * @param {Buffer} file
 * @param {number} w @param {number} h @param {string} kind
 */
export function isPlaceholder(file, w, h, kind) {
  if (file.length < 33 || !file.subarray(0, 8).equals(SIGNATURE)) return false;
  const want = placeholderPixels(w, h, kind);
  /** @type {Buffer[]} */
  const idat = [];
  let header = null;
  for (let p = 8; p + 12 <= file.length; ) {
    const len = file.readUInt32BE(p), type = file.toString('latin1', p + 4, p + 8);
    if (p + 12 + len > file.length) return false;
    const data = file.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') header = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (!header || !header.equals(want.header)) return false;
  try {
    return zlib.inflateSync(Buffer.concat(idat)).equals(want.raw);
  } catch {
    return false;
  }
}
