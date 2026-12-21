// pnpm render FILM still COMP 1.5 4 9        → films/FILM/stills/COMP-1.5.jpg
// pnpm render FILM png   COMP 3              → transparent PNG (titles, timelines)
// pnpm render FILM vid   COMP NAME 0 8 …     → films/FILM/out/NAME.mp4 (seconds from, to)
// pnpm render FILM list                      → the compositions of that film
// Add --strict-assets (or STRICT_ASSETS=1) for a final export: placeholder photos are then refused, and so are
// registered assets (assets.json) that are missing, not the pinned file, or not cleared to use.
// A video piece of a film with assets.json also writes films/FILM/out/ATTRIBUTION.md (never published).
// Frames are drawn on the GPU when WebGL really runs on one, otherwise on the CPU, like pnpm project
// (ODK_ACCELERATION=auto|gpu|cpu; GL in .env picks a back end and is used as given).
// Arguments are checked before the browser starts.
import path from 'node:path';
import {requireOriginals} from '../../assets/photos.ts';
import {attribution, readAssetManifest, requireAssetsReady} from '../../assets/registry.ts';
import {ENV_NAMES, resolveEngine} from '../../config/engine.ts';
import {type Gl, readConfig} from '../../config/env.ts';
import {ROOT, resolveFilm} from '../../config/paths.ts';
import {ToolError} from '../../core/errors.ts';
import {writeFileSafely} from '../../files/output.ts';
import {chooseGl, looksLikeGpuFailure, renderStage} from '../../pipeline/acceleration.ts';
import {probeFilmScriptGl, renderFilm} from '../../renderer/render.ts';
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
  if (req.mode !== 'list' && (flags.has('strict-assets') || config.strictAssets)) {
    requireOriginals(dir);
    await requireAssetsReady(dir);
  }
  // Read before drawing: a broken assets.json stops here, with its problems, instead of in the browser.
  const assets = req.mode === 'list' ? null : readAssetManifest(dir);

  const events = {
    file: (out: string, ms: number) => console.log(path.relative(process.cwd(), out), req.mode === 'vid' ? `${(ms / 1000).toFixed(0)} s` : `${ms} ms`),
    warn: (w: string) => console.warn(`note: ${w}`),
    browserError: (text: string) => console.error(text),
  };
  // Listing compositions draws nothing, so it needs no GPU and no probe.
  const gl = req.mode === 'list' ? (config.render.gl ?? 'swangle') : await chooseFilmScriptGl(config.render);
  const draw = (g: Gl) => renderFilm(dir, req, {...config.render, gl: g}, events);
  let compositions: Awaited<ReturnType<typeof draw>>['compositions'];
  if (typeof gl === 'string') ({compositions} = await draw(gl));
  else {
    console.warn(`note: ${gl.note}`);
    try {
      ({compositions} = await draw(gl.gl));
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (!gl.gpu || !gl.fallbackGl || !looksLikeGpuFailure(message)) throw e;
      console.warn(`note: drawing on the GPU failed (${message.split('\n')[0]}); trying once more on the CPU (gl=${gl.fallbackGl})`);
      ({compositions} = await draw(gl.fallbackGl));
    }
  }
  for (const c of compositions) console.log(c.id, `${c.width}x${c.height}`, `${c.seconds} s`);
  if (req.mode === 'vid' && assets && assets.assets.length > 0) {
    const out = path.join(dir, 'out', 'ATTRIBUTION.md');
    writeFileSafely(out, attribution(assets));
    console.log(path.relative(process.cwd(), out));
  }
}

/** GPU first, as in pnpm project: the acceleration mode from ODK_RENDER_ACCELERATION or ODK_ACCELERATION (default auto). */
async function chooseFilmScriptGl(render: ReturnType<typeof readConfig>['render']) {
  const engine = resolveEngine({env: process.env});
  const modeErrors = engine.errors.filter((e) => e.startsWith(ENV_NAMES.acceleration) || e.startsWith(ENV_NAMES.renderAcceleration));
  if (modeErrors.length) throw new ToolError(modeErrors.join('\n'));
  const stage = renderStage(engine.render.value, {gpuGl: null, cpuGl: 'swangle'});
  const o = {explicit: render.gl, mode: engine.render.value, modeSet: engine.render.source !== 'default', stage};
  const probe = render.gl || o.mode === 'cpu' ? null : await probeFilmScriptGl(render, stage.gpuGl);
  const choice = chooseGl(o, probe);
  if ('error' in choice) throw new ToolError(choice.error, {hint: 'Set ODK_ACCELERATION=cpu to draw on the CPU, or run pnpm run doctor --probe.'});
  return choice;
}
