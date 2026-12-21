// pnpm assemble films/starter/edit.json   (format: docs/EDIT-FILE.md)
import path from 'node:path';
import {ToolError} from '../../core/errors.ts';
import {assemble} from '../../ffmpeg/assemble.ts';
import {parseArgs} from '../args.ts';

export async function main(argv: string[]): Promise<void> {
  const {positional} = parseArgs(argv);
  const file = positional[0];
  if (!file || positional.length > 1) throw new ToolError('Usage: pnpm assemble films/NAME/edit.json');
  const {output, seconds} = await assemble(file, {warn: (w) => console.warn(`note: ${w}`)});
  console.log(`\n${path.relative(process.cwd(), output)}`, `${seconds.toFixed(2)} s`);
}
