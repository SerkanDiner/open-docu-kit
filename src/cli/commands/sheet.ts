// Contact sheet, to check a film without watching it: pnpm sheet video.mp4 [every=2] [columns=5]
// Writes video-sheet.jpg next to the video.
import {ToolError} from '../../core/errors.ts';
import {parseNumber} from '../../core/validation.ts';
import {makeSheet} from '../../ffmpeg/sheet.ts';
import {parseArgs} from '../args.ts';

const USAGE = 'Usage: pnpm sheet video.mp4 [seconds between frames, default 2] [columns, default 5]';

export function main(argv: string[]): void {
  const [video, everyText = '2', colsText = '5', extra] = parseArgs(argv).positional;
  if (!video || extra !== undefined) throw new ToolError(USAGE);
  const every = parseNumber(everyText, 'Seconds between frames', {positive: true, max: 3600});
  const cols = parseNumber(colsText, 'Columns', {integer: true, min: 1, max: 50});
  const {output, frames} = makeSheet(video, every, cols);
  console.log(output, `(${frames} frame${frames === 1 ? '' : 's'}, one every ${every} s)`);
}
