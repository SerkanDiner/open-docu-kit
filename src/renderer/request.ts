// Checking `pnpm render` arguments. Everything that does not need the composition is checked before
// the browser starts and the film is bundled; the rest right after the composition is known.
import {checkOutputName} from '../config/paths.ts';
import {ToolError} from '../core/errors.ts';
import {parseNumber} from '../core/validation.ts';

export const MODES = ['still', 'png', 'vid', 'list'];
export const USAGE = `Usage:
  pnpm render FILM list                          the compositions of that film
  pnpm render FILM still COMP 1.5 4 9            JPEG stills at those seconds → films/FILM/stills/COMP-1.5.jpg
  pnpm render FILM png   COMP 3                  transparent PNG stills
  pnpm render FILM vid   COMP NAME FROM TO …     video pieces (seconds) → films/FILM/out/NAME.mp4
Option: --strict-assets  refuse to render while the film still uses placeholder photos (also STRICT_ASSETS=1)`;

export type StillTime = {text: string; seconds: number};
export type Piece = {name: string; from: number; to: number};
export type RenderRequest = {mode: 'list'} | {mode: 'still' | 'png'; id: string; times: StillTime[]} | {mode: 'vid'; id: string; pieces: Piece[]};

export function parseRenderRequest(mode: string | undefined, id: string | undefined, rest: string[]): RenderRequest {
  if (!mode) throw new ToolError(`Say what to draw: still, png, vid or list.\n${USAGE}`);
  if (!MODES.includes(mode)) throw new ToolError(`Unknown mode "${mode}".\n${USAGE}`);
  if (mode === 'list') {
    if (id !== undefined) throw new ToolError(`list takes no more arguments.\n${USAGE}`);
    return {mode: 'list'};
  }
  if (!id || /\s/.test(id)) throw new ToolError(`Name the composition to render (see pnpm render FILM list).\n${USAGE}`);
  if (mode === 'still' || mode === 'png') {
    if (rest.length === 0) throw new ToolError(`Give at least one time in seconds for the ${mode}.\n${USAGE}`);
    const times = rest.map((t) => ({text: t, seconds: parseNumber(t, `Time "${t}"`, {min: 0})}));
    const dup = times.find((t, i) => times.findIndex((u) => u.text === t.text) !== i);
    if (dup) throw new ToolError(`Time ${dup.text} is given twice.`);
    return {mode, id, times};
  }
  if (rest.length === 0 || rest.length % 3 !== 0) {
    throw new ToolError(
      `vid needs pieces of three: NAME FROM TO (got ${rest.length} value${rest.length === 1 ? '' : 's'} after the composition: ${rest.join(' ') || 'none'}).\n${USAGE}`,
    );
  }
  const pieces: Piece[] = [];
  for (let i = 0; i < rest.length; i += 3) {
    const [name = '', a, b] = rest.slice(i, i + 3);
    checkOutputName(name, 'Piece name');
    const from = parseNumber(a, `Start of piece ${name}`, {min: 0});
    const to = parseNumber(b, `End of piece ${name}`, {min: 0});
    if (to <= from) throw new ToolError(`Piece ${name} must end after it starts (from ${from} s to ${to} s).`);
    if (pieces.some((p) => p.name === name)) throw new ToolError(`Piece name ${name} is used twice; each piece needs its own name.`);
    pieces.push({name, from, to});
  }
  return {mode: 'vid', id, pieces};
}

const EPS = 1e-9;

/**
 * The frame a still at `seconds` shows. The exact end of the composition shows its last frame;
 * a later time is refused instead of silently clamped.
 */
export function stillFrame(seconds: number, fps: number, durationInFrames: number): number {
  const end = durationInFrames / fps;
  if (seconds > end + EPS) throw new ToolError(`Time ${seconds} s is after the end of the composition (${end} s).`);
  return Math.min(durationInFrames - 1, Math.round(seconds * fps));
}

/**
 * The inclusive frame range for a piece from `from` to `to` seconds (`to` is exclusive, like a cut point).
 * `to` may be exactly the end of the composition, not later.
 */
export function frameRange(from: number, to: number, fps: number, durationInFrames: number): [number, number] {
  const end = durationInFrames / fps;
  if (to > end + 0.5 / fps) throw new ToolError(`A piece cannot end at ${to} s; the composition is ${end} s long.`);
  const first = Math.round(from * fps);
  const stop = Math.min(durationInFrames, Math.round(to * fps));
  if (stop - first < 1) throw new ToolError(`The piece from ${from} s to ${to} s is shorter than one frame at ${fps} fps.`);
  return [first, stop - 1];
}
