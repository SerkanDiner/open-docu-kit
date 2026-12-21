// pnpm render FILM still COMP 1.5 4 9        → films/FILM/stills/COMP-1.5.jpg
// pnpm render FILM png   COMP 3              → transparent PNG (titles, timelines)
// pnpm render FILM vid   COMP NAME 0 8 …     → films/FILM/out/NAME.mp4 (seconds from, to)
// pnpm render FILM list                      → the compositions of that film
// Add --strict-assets (or STRICT_ASSETS=1) for a final export: placeholder photos are then refused.
// Arguments are checked before the browser starts.
import path from 'node:path';
import {requireOriginals} from '../../assets/photos.ts';
import {readConfig} from '../../config/env.ts';
import {ROOT, resolveFilm} from '../../config/paths.ts';
import {ToolError} from '../../core/errors.ts';
import {renderFilm} from '../../renderer/render.ts';
import {parseRenderRequest, USAGE} from '../../renderer/request.ts';
import {parseArgs} from '../args.ts';

/** Remotion keeps timers and sockets open after rendering. */
export const exitWhenDone = true;

export async function main(argv: string[]): Promise<void> {
  const {positional, flags} = parseArgs(argv, {flags: ['strict-assets']});
  const [name, mode, id, ...rest] = positional;
  if (!name) throw new ToolError(USAGE);
  const dir = resolveFilm(ROOT, name);
  const req = parseRenderRequest(mode, id, rest);
  const config = readConfig(process.env);
  if (config.render.errors.length) throw new ToolError(config.render.errors.join('\n'), {hint: 'Check .env (see .env.example) or run pnpm run doctor.'});
  if (req.mode !== 'list' && (flags.has('strict-assets') || config.strictAssets)) requireOriginals(dir);

  const {compositions} = await renderFilm(dir, req, config.render, {
    file: (out, ms) => console.log(path.relative(process.cwd(), out), req.mode === 'vid' ? `${(ms / 1000).toFixed(0)} s` : `${ms} ms`),
    warn: (w) => console.warn(`note: ${w}`),
    browserError: (text) => console.error(text),
  });
  for (const c of compositions) console.log(c.id, `${c.width}x${c.height}`, `${c.seconds} s`);
}
