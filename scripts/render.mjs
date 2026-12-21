// node scripts/render.mjs FILM still COMP 1.5 4 9        → films/FILM/stills/COMP-1.5.jpg
// node scripts/render.mjs FILM png   COMP 3              → transparent PNG (titles, timelines)
// node scripts/render.mjs FILM vid   COMP NAME 0 8 …     → films/FILM/out/NAME.mp4 (seconds from, to)
// node scripts/render.mjs FILM list                      → the compositions of that film
// Add --strict-assets (or STRICT_ASSETS=1) for a final export: placeholder photos are then refused.
//
// Arguments are checked before the browser starts. Each file is rendered to a temporary name and
// replaces the old one only when it is complete, so a failed render never destroys a good file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ROOT, renderSettings} from './env.mjs';
import {requireOriginals} from './lib/assets.mjs';
import {parseArgs, runCli} from './lib/cli.mjs';
import {checkVideo, probe} from './lib/media.mjs';
import {discard, publish, stagingPath} from './lib/output.mjs';
import {managedDir, resolveFilm} from './lib/paths.mjs';
import {runSync} from './lib/process.mjs';
import {frameRange, parseRenderRequest, stillFrame, USAGE} from './lib/render-args.mjs';
import {ToolError} from './lib/validation.mjs';

runCli(async () => {
  const {positional, flags} = parseArgs(process.argv.slice(2), {flags: ['strict-assets']});
  const [name, mode, id, ...rest] = positional;
  if (!name) throw new ToolError(USAGE);
  const dir = resolveFilm(ROOT, name);
  const req = parseRenderRequest(mode, id, rest);
  const settings = renderSettings();
  if (settings.errors.length) throw new ToolError(settings.errors.join('\n'), {hint: 'Check .env (see .env.example) or run npm run doctor.'});
  if (req.mode !== 'list' && (flags.has('strict-assets') || process.env.STRICT_ASSETS === '1')) requireOriginals(dir);

  // Heavy imports only after the arguments are known to be good.
  const {bundle} = await import('@remotion/bundler');
  const {getCompositions, selectComposition, renderStill, renderMedia, ensureBrowser} = await import('@remotion/renderer');
  const browserExecutable = settings.chromePath;
  if (!browserExecutable) await ensureBrowser();
  const serveUrl = await bundle({entryPoint: path.join(dir, 'src/index.tsx'), publicDir: path.join(dir, 'public')});
  /** @type {any} */
  const gl = settings.gl;
  const o = {
    serveUrl,
    browserExecutable,
    chromiumOptions: {gl},
    timeoutInMilliseconds: 180000,
    logLevel: /** @type {const} */ ('error'),
    onBrowserLog: (/** @type {{text: string}} */ l) => {
      if (/MAPERR|WebGLProgram|Uncaught/.test(l.text)) console.error(l.text.slice(0, 600));
    },
  };

  if (req.mode === 'list') {
    for (const c of await getCompositions(serveUrl, o)) console.log(c.id, c.width + 'x' + c.height, c.durationInFrames / c.fps + ' s');
    return;
  }

  const composition = await selectComposition({...o, id: req.id});
  const {fps, durationInFrames} = composition;

  if (req.mode === 'still' || req.mode === 'png') {
    const frames = req.times.map((t) => stillFrame(t.seconds, fps, durationInFrames));
    const d = managedDir(dir, 'stills');
    const png = req.mode === 'png';
    for (const [i, t] of req.times.entries()) {
      const k = Date.now();
      const out = path.join(d, `${req.id}-${t.text}.${png ? 'png' : 'jpg'}`);
      const tmp = stagingPath(out);
      try {
        await renderStill({...o, composition, frame: frames[i], output: tmp, imageFormat: png ? 'png' : 'jpeg', ...(png ? {} : {jpegQuality: 88})});
        if (!fs.existsSync(tmp) || fs.statSync(tmp).size === 0) throw new ToolError(`The still at ${t.text} s came out empty.`);
        publish(tmp, out);
      } finally {
        discard(tmp);
      }
      console.log(path.relative(process.cwd(), out), Date.now() - k + ' ms');
    }
    return;
  }

  if (req.mode !== 'vid') throw new Error(`unhandled mode ${req.mode}`);
  const ranges = req.pieces.map((p) => frameRange(p.from, p.to, fps, durationInFrames));
  const d = managedDir(dir, 'out');
  const concurrency = settings.concurrency ?? Math.max(1, os.cpus().length >> 1);
  const canProbe = runSync('ffprobe', ['-version']).ok;
  if (!canProbe) console.warn('note: ffprobe not found, so finished pieces are only checked for size.');
  for (const [i, p] of req.pieces.entries()) {
    const k = Date.now();
    const out = path.join(d, p.name + '.mp4');
    const tmp = stagingPath(out);
    const [first, last] = ranges[i];
    try {
      await renderMedia({
        ...o,
        composition,
        codec: 'h264',
        crf: 20,
        x264Preset: 'medium',
        imageFormat: 'jpeg',
        jpegQuality: 94,
        muted: true,
        concurrency,
        frameRange: [first, last],
        outputLocation: tmp,
      });
      if (!fs.existsSync(tmp) || fs.statSync(tmp).size === 0) throw new ToolError(`Piece ${p.name} came out empty.`);
      if (canProbe) {
        const frames = last - first + 1;
        const problems = checkVideo(probe(tmp), {
          width: composition.width,
          height: composition.height,
          fps,
          duration: frames / fps,
          audio: false,
          tolerance: 1.5 / fps,
        });
        if (problems.length) throw new ToolError(`Piece ${p.name} is not right: ${problems.join('; ')}. The previous file was left as it was.`);
      }
      publish(tmp, out);
    } finally {
      discard(tmp);
    }
    console.log(path.relative(process.cwd(), out), ((Date.now() - k) / 1000).toFixed(0) + ' s');
  }
}).then(() => process.exit());
