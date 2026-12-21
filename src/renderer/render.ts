// Remotion integration: bundling a film, the browser, compositions, stills and video pieces.
// Remotion is imported only here, and only after the request has been checked.
//
// Each file is rendered to a temporary name and replaces the old one only when it is complete, so a failed
// render never destroys a good file.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {Gl, RenderSettings} from '../config/env.ts';
import {managedDir} from '../config/paths.ts';
import {ToolError} from '../core/errors.ts';
import {checkVideo, probe} from '../ffmpeg/probe.ts';
import {discard, publish, stagingPath} from '../files/output.ts';
import {QUICK_MS, runSync} from '../process/run.ts';
import {probeBackend} from './project.ts';
import {frameRange, type RenderRequest, stillFrame} from './request.ts';

export type CompositionInfo = {id: string; width: number; height: number; seconds: number};

export type RenderEvents = {
  /** a finished file, with how long it took */
  file: (output: string, ms: number) => void;
  /** a note that does not stop the render */
  warn: (message: string) => void;
  /** an error the film printed in the browser (map, WebGL or uncaught errors) */
  browserError: (text: string) => void;
};

/** Video settings of every piece. Not changed for speed: the quality of the films depends on them. */
export const PIECE_ENCODING = {codec: 'h264', crf: 20, x264Preset: 'medium', imageFormat: 'jpeg', jpegQuality: 94} as const;

/** The number of browser tabs rendering at once: CONCURRENCY, or half the CPU cores. */
export const defaultConcurrency = (settings: RenderSettings, cpus = os.cpus().length): number => settings.concurrency ?? Math.max(1, cpus >> 1);

/**
 * Checks whether the browser pnpm render uses (CHROME_PATH, or Remotion's own) gets WebGL on a graphics card with
 * this GL back end. Downloads Remotion's browser first if it is missing, as a render would.
 */
export async function probeFilmScriptGl(settings: RenderSettings, gl: Gl, timeoutMs = 60_000) {
  const {ensureBrowser} = await import('@remotion/renderer');
  if (!settings.chromePath) await ensureBrowser();
  const browser = {
    source: settings.chromePath ? ('path' as const) : ('remotion' as const),
    executable: settings.chromePath ?? null,
    chromeMode: 'headless-shell' as const,
    version: null,
    warnings: [],
  };
  return probeBackend({browser, gl, timeoutMs});
}

/** Bundles the film and opens what the request needs. Returns the compositions for `list`, otherwise the files written. */
export async function renderFilm(
  filmDir: string,
  req: RenderRequest,
  settings: RenderSettings & {gl: Gl},
  events: RenderEvents,
): Promise<{compositions: CompositionInfo[]; files: string[]}> {
  const {bundle} = await import('@remotion/bundler');
  const {getCompositions, selectComposition, renderStill, renderMedia, ensureBrowser} = await import('@remotion/renderer');
  const browserExecutable = settings.chromePath ?? null;
  if (!browserExecutable) await ensureBrowser();
  const serveUrl = await bundle({entryPoint: path.join(filmDir, 'src/index.tsx'), publicDir: path.join(filmDir, 'public')});
  const o = {
    serveUrl,
    browserExecutable,
    chromiumOptions: {gl: settings.gl},
    timeoutInMilliseconds: 180000,
    logLevel: 'error' as const,
    onBrowserLog: (l: {text: string}) => {
      if (/MAPERR|WebGLProgram|Uncaught/.test(l.text)) events.browserError(l.text.slice(0, 600));
    },
  };

  if (req.mode === 'list') {
    const compositions = (await getCompositions(serveUrl, o)).map((c) => ({id: c.id, width: c.width, height: c.height, seconds: c.durationInFrames / c.fps}));
    return {compositions, files: []};
  }

  const composition = await selectComposition({...o, id: req.id});
  const {fps, durationInFrames} = composition;
  const files: string[] = [];

  if (req.mode === 'still' || req.mode === 'png') {
    const frames = req.times.map((t) => stillFrame(t.seconds, fps, durationInFrames));
    const d = managedDir(filmDir, 'stills');
    const png = req.mode === 'png';
    for (const [i, t] of req.times.entries()) {
      const k = Date.now();
      const out = path.join(d, `${req.id}-${t.text}.${png ? 'png' : 'jpg'}`);
      const tmp = stagingPath(out);
      try {
        await renderStill({...o, composition, frame: frames[i] ?? 0, output: tmp, imageFormat: png ? 'png' : 'jpeg', ...(png ? {} : {jpegQuality: 88})});
        if (!fs.existsSync(tmp) || fs.statSync(tmp).size === 0) throw new ToolError(`The still at ${t.text} s came out empty.`);
        publish(tmp, out);
      } finally {
        discard(tmp);
      }
      files.push(out);
      events.file(out, Date.now() - k);
    }
    return {compositions: [], files};
  }

  if (req.mode !== 'vid') throw new Error(`unhandled mode ${req.mode}`);
  const ranges = req.pieces.map((p) => frameRange(p.from, p.to, fps, durationInFrames));
  const d = managedDir(filmDir, 'out');
  const concurrency = defaultConcurrency(settings);
  const canProbe = runSync('ffprobe', ['-version'], {timeoutMs: QUICK_MS}).ok;
  if (!canProbe) events.warn('ffprobe not found, so finished pieces are only checked for size.');
  for (const [i, p] of req.pieces.entries()) {
    const k = Date.now();
    const out = path.join(d, `${p.name}.mp4`);
    const tmp = stagingPath(out);
    const [first, last] = ranges[i] ?? [0, 0];
    try {
      await renderMedia({
        ...o,
        composition,
        ...PIECE_ENCODING,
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
    files.push(out);
    events.file(out, Date.now() - k);
  }
  return {compositions: [], files};
}
