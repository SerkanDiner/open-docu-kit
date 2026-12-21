// Content identity: a canonical JSON form of a value and SHA-256 digests of text and files.
import crypto from 'node:crypto';
import fs from 'node:fs';

/**
 * JSON with object keys sorted, so equal values give equal text whatever order their keys were written in.
 * Array order is kept (it means something: scene order, audio order). A key whose value is undefined is left
 * out (absent), while null is kept, so the two stay different. Non-finite numbers, undefined inside arrays,
 * and anything that is not plain data (dates, maps, class instances, functions) are refused, because they
 * have no single JSON form. -0 is written as 0.
 */
export function canonicalJson(value: unknown): string {
  return write(value, '$');
}

function write(v: unknown, path: string): string {
  if (v === null) return 'null';
  switch (typeof v) {
    case 'string':
      return JSON.stringify(v);
    case 'boolean':
      return v ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(v)) throw new TypeError(`canonicalJson: ${path} is ${v}, which has no JSON form`);
      return JSON.stringify(Object.is(v, -0) ? 0 : v);
    case 'object': {
      if (Array.isArray(v)) {
        return `[${v
          .map((x, i) => {
            if (x === undefined) throw new TypeError(`canonicalJson: ${path}[${i}] is undefined`);
            return write(x, `${path}[${i}]`);
          })
          .join(',')}]`;
      }
      const proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null) throw new TypeError(`canonicalJson: ${path} is not plain data`);
      const o = v as Record<string, unknown>;
      const keys = Object.keys(o)
        .filter((k) => o[k] !== undefined)
        .sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${write(o[k], `${path}.${k}`)}`).join(',')}}`;
    }
    default:
      throw new TypeError(`canonicalJson: ${path} is a ${typeof v}, which has no JSON form`);
  }
}

export const sha256 = (data: string | Uint8Array): string => crypto.createHash('sha256').update(data).digest('hex');

/** The SHA-256 of a value's canonical JSON. */
export const digest = (value: unknown): string => sha256(canonicalJson(value));

/** The SHA-256 and size of a file, read as a stream (a long video is never held in memory). */
export async function sha256File(file: string): Promise<{sha256: string; size: number}> {
  const h = crypto.createHash('sha256');
  let size = 0;
  for await (const chunk of fs.createReadStream(file, {highWaterMark: 1 << 20})) {
    h.update(chunk as Buffer);
    size += (chunk as Buffer).length;
  }
  return {sha256: h.digest('hex'), size};
}
