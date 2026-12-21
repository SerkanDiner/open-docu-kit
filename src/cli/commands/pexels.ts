// pnpm pexels "camel caravan desert"          → writes pexels-results.html, open it in a browser
// pnpm pexels get 9129751 yusuf                → downloads that clip to films/yusuf/media/ and notes the credit
// Options: --portrait  --photos  --page 2  --avoid films/yusuf/media/credits.json
import path from 'node:path';
import {avoidIds, getClip, parsePexelsRequest, resultsPage, search} from '../../assets/pexels.ts';
import {readConfig} from '../../config/env.ts';
import {managedDir, ROOT, resolveFilm} from '../../config/paths.ts';
import {ToolError} from '../../core/errors.ts';
import {writeFileSafely} from '../../files/output.ts';
import {parseArgs} from '../args.ts';

export async function main(argv: string[]): Promise<void> {
  const {positional, flags, values} = parseArgs(argv, {flags: ['portrait', 'photos'], values: ['page', 'avoid']});
  const req = parsePexelsRequest(positional, flags, values);
  // Check everything local before the key is needed or a request is made.
  const mediaDir = req.cmd === 'get' ? managedDir(resolveFilm(ROOT, req.film), 'media') : null;
  const used = req.cmd === 'search' ? avoidIds(req.avoid) : new Set();
  const key = readConfig(process.env).pexelsKey;
  if (!key)
    throw new ToolError(
      'Put PEXELS_API_KEY in .env first. The key is free: https://www.pexels.com/api/\nNo key? docs/PEXELS.md explains how to do the same by hand in the browser.',
    );

  if (req.cmd === 'get' && mediaDir) {
    const {file, width, height, video} = await getClip({id: req.id, mediaDir, key});
    console.log(`${path.relative(process.cwd(), file)}  ${width}x${height}  ${video.duration} s  by ${video.user?.name ?? 'unknown'}`);
    return;
  }
  if (req.cmd !== 'search') return;
  const list = await search({...req, used, key});
  writeFileSafely(path.join(ROOT, 'pexels-results.html'), resultsPage(req.query, list, req.photos));
  console.log(
    `${list.length} results for "${req.query}" → pexels-results.html\nHover to play. Look for modern clothes, cars, drones and logos before you pick one.\nDownload: pnpm pexels get ID FILM`,
  );
}
