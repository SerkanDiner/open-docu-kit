// node scripts/demo-music.mjs [FILM]   → films/FILM/media/demo-music.wav (FILM defaults to starter)
// A copy of the starter can make its own: node scripts/demo-music.mjs my-film
import path from 'node:path';
import {demoMusic} from '../../assets/demo-music.ts';
import {managedDir, ROOT, resolveFilm} from '../../config/paths.ts';
import {ToolError} from '../../core/errors.ts';
import {writeFileSafely} from '../../files/output.ts';
import {parseArgs} from '../args.ts';

export function main(argv: string[]): void {
  const {positional} = parseArgs(argv);
  if (positional.length > 1) throw new ToolError('Usage: node scripts/demo-music.mjs [FILM]');
  const media = managedDir(resolveFilm(ROOT, positional[0] ?? 'starter'), 'media');
  const out = path.join(media, 'demo-music.wav');
  writeFileSafely(out, demoMusic());
  console.log(path.relative(process.cwd(), out));
}
