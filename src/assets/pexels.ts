// Pexels search and download (docs/PEXELS.md). The key is only ever sent in the Authorization header.
import fs from 'node:fs';
import path from 'node:path';
import {messageOf, ToolError} from '../core/errors.ts';
import {isPlainObject, parseNumber} from '../core/validation.ts';
import {writeFileSafely} from '../files/output.ts';
import {downloadFile, type Fetch, fetchJson, looksLikeMp4, type Sleep} from './download.ts';

export const USAGE = `Usage:
  pnpm pexels "camel caravan desert"        search; writes pexels-results.html
  pnpm pexels get 9129751 FILM              download that clip to films/FILM/media/ and note the credit
Options for search: --portrait  --photos  --page 2  --avoid films/FILM/media/credits.json`;

export type PexelsRequest =
  {cmd: 'get'; id: string; film: string} | {cmd: 'search'; query: string; photos: boolean; portrait: boolean; page: number; avoid: string | null};

/** A video or photo as Pexels describes it. Every field comes from the network, so none is trusted. */
export type PexelsItem = {
  id?: unknown;
  url?: unknown;
  image?: unknown;
  duration?: unknown;
  photographer?: unknown;
  user?: {name?: unknown};
  src?: {medium?: unknown};
  video_files?: unknown;
};

export type Mp4File = {link: string; width: number; height: number};

export function parsePexelsRequest(positional: string[], flags: Set<string>, values: Map<string, string>): PexelsRequest {
  if (positional[0] === 'get') {
    const [, id, film, extra] = positional;
    if (!id || !film || extra !== undefined) throw new ToolError(USAGE);
    if (!/^\d{1,12}$/.test(id)) throw new ToolError(`The clip number must be digits only, like 9129751; got ${JSON.stringify(id)}.`);
    if (flags.size || values.size) throw new ToolError('get takes no options.');
    return {cmd: 'get', id, film};
  }
  const query = positional.join(' ').trim();
  if (!query) throw new ToolError(`What should I search for?\n${USAGE}`);
  const page = values.has('page') ? parseNumber(values.get('page'), '--page', {integer: true, min: 1, max: 1000}) : 1;
  const avoid = values.get('avoid') ?? null;
  return {cmd: 'search', query, photos: flags.has('photos'), portrait: flags.has('portrait'), page, avoid};
}

export const pexelsStatus = (status: number): string =>
  status === 401 || status === 403
    ? 'Check PEXELS_API_KEY in .env.'
    : status === 404
      ? 'Nothing with that number.'
      : status === 429
        ? 'Hourly limit reached, wait a little.'
        : '';

const isMp4File = (f: unknown): f is Mp4File & {file_type: string} =>
  isPlainObject(f) &&
  f.file_type === 'video/mp4' &&
  typeof f.link === 'string' &&
  /^https:\/\//.test(f.link) &&
  Number.isFinite(f.width) &&
  Number.isFinite(f.height);

/** The MP4 file closest to 1080 pixels on its short side. */
export function bestMp4(video: unknown): Mp4File | null {
  const files: unknown[] = isPlainObject(video) && Array.isArray(video.video_files) ? video.video_files : [];
  const mp4 = files.filter(isMp4File);
  mp4.sort((a, b) => Math.abs(Math.min(a.width, a.height) - 1080) - Math.abs(Math.min(b.width, b.height) - 1080));
  return mp4[0] ?? null;
}

/** Downloads one clip and records its credit. The credit is written only after the clip is complete. */
export async function getClip({
  id,
  mediaDir,
  key,
  fetch: f = globalThis.fetch,
  sleep,
  maxBytes,
}: {
  id: string;
  mediaDir: string;
  key: string;
  fetch?: Fetch;
  sleep?: Sleep;
  maxBytes?: number;
}): Promise<{file: string; width: number; height: number; video: PexelsItem}> {
  const v = await fetchJson(`https://api.pexels.com/videos/videos/${encodeURIComponent(id)}`, {
    fetch: f,
    sleep,
    headers: {Authorization: key},
    describeStatus: pexelsStatus,
  });
  if (!isPlainObject(v) || v.id === undefined) throw new ToolError(`Pexels sent no clip for ${id}.`);
  const video = v as PexelsItem;
  const b = bestMp4(video);
  if (!b) throw new ToolError(`Clip ${id} has no MP4 file to download.`);
  fs.mkdirSync(mediaDir, {recursive: true});
  const file = path.join(mediaDir, `pexels-${Number(video.id)}.mp4`);
  await downloadFile(b.link, file, {fetch: f, maxBytes, check: (head) => (looksLikeMp4(head) ? null : 'it is not an MP4 file.')});
  addCredit(path.join(mediaDir, 'credits.json'), {id: video.id, by: String(video.user?.name ?? ''), url: String(video.url ?? ''), seconds: video.duration});
  return {file, width: b.width, height: b.height, video};
}

/** Adds a credit unless one with the same id is there. Writes through a temporary file. */
export function addCredit(file: string, credit: {id: unknown; by: string; url: string; seconds: unknown}): void {
  let list: unknown = [];
  if (fs.existsSync(file)) {
    try {
      list = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {
      throw new ToolError(
        `${file} is not valid JSON, so the credit could not be added: ${messageOf(e)}. The clip was downloaded; fix the file and note the credit by hand.`,
      );
    }
    if (!Array.isArray(list)) throw new ToolError(`${file} must contain a list.`);
  }
  const credits = list as unknown[];
  if (!credits.some((x) => isPlainObject(x) && x.id === credit.id)) credits.push(credit);
  writeFileSafely(file, JSON.stringify(credits, null, 1));
}

const ENTITIES: Record<string, string> = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
const esc = (s: unknown): string => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c] ?? c);

/** The search results page. */
export function resultsPage(query: string, items: PexelsItem[], photos: boolean): string {
  const card = (v: PexelsItem) => {
    if (photos) return `<a href="${esc(v.url)}"><img src="${esc(v.src?.medium ?? '')}"></a>`;
    const b = bestMp4(v);
    return b
      ? `<video src="${esc(b.link)}" poster="${esc(v.image ?? '')}" muted loop preload="none" onmouseenter="this.play()" onmouseleave="this.pause()"></video>`
      : `<img src="${esc(v.image ?? '')}">`;
  };
  return `<!doctype html><meta charset="utf-8"><title>${esc(query)}</title><style>body{background:#111;color:#eee;font:14px system-ui;margin:16px;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}video,img{width:100%;aspect-ratio:16/9;object-fit:cover;background:#222}a{color:#f6c86a}</style>${items
    .map(
      (v) =>
        `<div>${card(v)}<br><b>${esc(v.id)}</b> ${photos ? '' : `${esc(v.duration)} s, `}<a href="${esc(v.url)}">${esc(photos ? v.photographer : v.user?.name)}</a></div>`,
    )
    .join('')}`;
}

/** Searches Pexels. */
export async function search({
  query,
  photos,
  portrait,
  page,
  used,
  key,
  fetch: f,
  sleep,
}: {
  query: string;
  photos: boolean;
  portrait: boolean;
  page: number;
  used: Set<unknown>;
  key: string;
  fetch?: Fetch;
  sleep?: Sleep;
}): Promise<PexelsItem[]> {
  const url = `https://api.pexels.com/${photos ? 'v1' : 'videos'}/search?query=${encodeURIComponent(query)}&orientation=${portrait ? 'portrait' : 'landscape'}&per_page=30&page=${page}`;
  const d = await fetchJson(url, {fetch: f, sleep, headers: {Authorization: key}, describeStatus: pexelsStatus});
  const list = isPlainObject(d) ? (photos ? d.photos : d.videos) : undefined;
  if (!Array.isArray(list)) throw new ToolError('Pexels sent an answer without results.');
  return list.filter((v: unknown): v is PexelsItem => isPlainObject(v) && !used.has(v.id));
}

/** The ids in a credits.json given with --avoid. */
export function avoidIds(file: string | null): Set<unknown> {
  if (!file) return new Set();
  if (!fs.existsSync(file)) throw new ToolError(`--avoid: ${file} does not exist.`);
  try {
    const list: unknown = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(list)) throw new Error('not a list');
    return new Set(list.map((x: unknown) => (isPlainObject(x) ? x.id : undefined)));
  } catch (e) {
    throw new ToolError(`--avoid: ${file} is not a credits list: ${messageOf(e)}`);
  }
}
