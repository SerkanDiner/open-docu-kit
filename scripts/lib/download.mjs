// Bounded HTTP: requests with a time limit and limited retries, and downloads streamed to disk.
import fs from 'node:fs';
import {Readable, Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {discard, publish, stagingPath} from './output.mjs';
import {ToolError} from './validation.mjs';

/** @typedef {typeof globalThis.fetch} Fetch */

/**
 * Fetches JSON. Retries only temporary failures (429 and 5xx, network errors), at most `retries` times,
 * waiting for Retry-After when the server sends it (capped at `maxWaitMs`).
 * @param {string} url
 * @param {{fetch?: Fetch, headers?: Record<string, string>, timeoutMs?: number, retries?: number, maxWaitMs?: number,
 *   sleep?: (ms: number) => Promise<void>, describeStatus?: (status: number) => string}} [options]
 * @returns {Promise<any>}
 */
export async function fetchJson(url, options = {}) {
  const {
    fetch: f = globalThis.fetch,
    headers = {},
    timeoutMs = 20000,
    retries = 2,
    maxWaitMs = 60000,
    sleep = defaultSleep,
    describeStatus = () => '',
  } = options;
  for (let attempt = 0; ; attempt++) {
    let r;
    try {
      r = await f(url, {headers, signal: AbortSignal.timeout(timeoutMs)});
    } catch (e) {
      if (attempt < retries) {
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      throw new ToolError(`No answer from ${new URL(url).host}: ${networkMessage(e, timeoutMs)}`);
    }
    if (r.ok) {
      let text;
      try {
        text = await r.text();
      } catch (e) {
        // The body stalled or the connection dropped: as temporary as no answer at all.
        if (attempt < retries) {
          await sleep(1000 * 2 ** attempt);
          continue;
        }
        throw new ToolError(`The answer from ${new URL(url).host} did not arrive: ${networkMessage(e, timeoutMs)}`);
      }
      try {
        return JSON.parse(text);
      } catch {
        throw new ToolError(`${new URL(url).host} sent an answer that is not JSON.`);
      }
    }
    const temporary = r.status === 429 || r.status >= 500;
    if (temporary && attempt < retries) {
      const wait = retryAfterMs(r.headers.get('retry-after')) ?? 1000 * 2 ** attempt;
      if (wait <= maxWaitMs) {
        await r.body?.cancel();
        await sleep(wait);
        continue;
      }
    }
    await r.body?.cancel();
    throw new ToolError(`${new URL(url).host} answered ${r.status}. ${describeStatus(r.status)}`.trim());
  }
}

/**
 * Streams a download into a temporary file and moves it to `dest` only when it is complete and checked.
 * Never holds the whole file in memory. An interrupted, oversized or wrong download leaves no file behind.
 * @param {string} url
 * @param {string} dest
 * @param {{fetch?: Fetch, stallMs?: number, maxBytes?: number, check?: (head: Buffer) => string | null}} [options]
 *   stallMs: give up when no data arrives for that long (a slow but steady download is fine);
 *   check receives the first bytes and returns a problem or null
 * @returns {Promise<{bytes: number}>}
 */
export async function downloadFile(url, dest, options = {}) {
  const {fetch: f = globalThis.fetch, stallMs = 60 * 1000, maxBytes = 2 * 1024 ** 3, check} = options;
  const timeoutMs = stallMs;
  const ctrl = new AbortController();
  const signal = ctrl.signal;
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  const stall = () => {
    clearTimeout(timer);
    timer = setTimeout(() => ctrl.abort(Object.assign(new Error('stalled'), {name: 'TimeoutError'})), stallMs);
  };
  stall();
  const tmp = stagingPath(dest);
  try {
    let r;
    try {
      r = await f(url, {signal});
    } catch (e) {
      throw new ToolError(`Download failed: ${networkMessage(e, timeoutMs)}`);
    }
    if (!r.ok || !r.body) {
      await r.body?.cancel();
      throw new ToolError(`Download failed: the server answered ${r.status}.`);
    }
    const declared = Number(r.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > maxBytes) {
      await r.body.cancel();
      throw new ToolError(`Download refused: ${(declared / 1e6).toFixed(0)} MB is more than the limit of ${(maxBytes / 1e6).toFixed(0)} MB.`);
    }
    let bytes = 0;
    /** @type {Buffer[]} */
    const head = [];
    let headLen = 0;
    const counter = new Transform({
      transform(chunk, _enc, done) {
        stall();
        bytes += chunk.length;
        if (bytes > maxBytes) return done(new ToolError(`Download stopped: more than ${(maxBytes / 1e6).toFixed(0)} MB.`));
        if (headLen < 64) {
          head.push(chunk);
          headLen += chunk.length;
        }
        done(null, chunk);
      },
    });
    try {
      await pipeline(Readable.fromWeb(/** @type {any} */ (r.body), {signal}), counter, fs.createWriteStream(tmp));
    } catch (e) {
      if (e instanceof ToolError) throw e;
      throw new ToolError(`Download interrupted after ${(bytes / 1e6).toFixed(1)} MB: ${networkMessage(e, timeoutMs)}`);
    }
    if (Number.isFinite(declared) && declared > 0 && bytes !== declared) throw new ToolError(`Download incomplete: got ${bytes} of ${declared} bytes.`);
    if (bytes === 0) throw new ToolError('Download failed: the file is empty.');
    const problem = check?.(Buffer.concat(head));
    if (problem) throw new ToolError(`Download refused: ${problem}`);
    publish(tmp, dest);
    return {bytes};
  } finally {
    clearTimeout(timer);
    discard(tmp);
  }
}

/** True for an MP4/MOV file: "ftyp" at byte 4. @param {Buffer} head */
export const looksLikeMp4 = (head) => head.length >= 8 && head.toString('latin1', 4, 8) === 'ftyp';

/** @param {string | null} v @returns {number | null} */
export function retryAfterMs(v) {
  if (!v) return null;
  if (/^\d+$/.test(v.trim())) return Number(v) * 1000;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : Math.max(0, t - Date.now());
}

/** @param {unknown} e @param {number} timeoutMs */
function networkMessage(e, timeoutMs) {
  const err = /** @type {Error & {cause?: any}} */ (e);
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError' || err?.cause?.name === 'TimeoutError')
    return `nothing arrived for ${Math.round(timeoutMs / 1000)} s.`;
  return err?.cause?.code ?? err?.message ?? String(e);
}

/** @param {number} ms */
const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));
