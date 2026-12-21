// Remotion for project films: one bundle per run and one browser per GL back end, reused for every unit;
// each unit is a frame range of the whole compiled composition, written as ProRes (every frame coded on its
// own). The browser reports which WebGL renderer it got, so GPU rendering is known to really be on the GPU.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {HeadlessBrowser} from '@remotion/renderer';
import type {CompiledTimeline} from '../../shared/scenes/contract.ts';
import type {Gl} from '../config/env.ts';
import {messageOf, ToolError} from '../core/errors.ts';
import {digest} from '../core/hash.ts';
import {cleanUpChildrenOnFailure} from '../process/children.ts';
import type {BrowserChoice} from './browsers.ts';

export type UnitSettings = {scale: number; proResProfile: 'proxy' | 'standard' | 'hq'; jpegQuality: number; concurrency: number};

/** What drew the frames: the GL back end, and whether WebGL in that browser runs on the graphics card. */
export type RenderBackend = {gl: Gl; gpu: boolean /** WebGL's renderer string, e.g. "ANGLE (Apple, ANGLE Metal Renderer: Apple M1…)" */; renderer: string};

/** What the pipeline needs from a renderer. Tests use a double that writes FFmpeg test patterns instead. */
export type UnitRenderer = {
  backend: RenderBackend;
  /** Renders frames [startFrame, endFrame) to `output` (a .mov file). Rejects with the reason on failure. */
  renderUnit(u: {startFrame: number; endFrame: number; output: string; concurrency: number}, onProgress?: (framesDone: number) => void): Promise<void>;
  /** Stops a running renderUnit (it then rejects). */
  cancel(): void;
  close(): Promise<void>;
};

/**
 * The browser did not start, or did not load the film in time. Unlike an error in a scene, this can depend
 * on the GL back end, so the pipeline may try again without the GPU.
 */
export class BrowserStartError extends ToolError {}

/** How long closing the browser may take; one that does not close is killed when the process ends. */
export const BROWSER_CLOSE_MS = 15_000;

/** Rejects with `make()` when `p` has not settled within `ms`. The timer never keeps the process alive. */
async function within<T>(p: Promise<T>, ms: number, make: () => Error): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(make()), ms);
    timer.unref();
  });
  try {
    return await Promise.race([p, late]);
  } finally {
    clearTimeout(timer);
  }
}

const packageVersion = (name: string): string => {
  try {
    const file = fileURLToPath(import.meta.resolve(`${name}/package.json`));
    return (JSON.parse(fs.readFileSync(file, 'utf8')) as {version: string}).version;
  } catch {
    return 'not installed';
  }
};

/**
 * What identifies the renderer that draws the frames, for cache keys: Remotion's version (which pins its own
 * browser build), the browser when another one is used (its version and mode; its path only when the
 * version cannot be read), and the operating system, whose fonts and text drawing differ. The GL back end is
 * not part of it: units drawn with the GPU and with the CPU are stored as variants of one key
 * (pipeline/acceleration.ts). The CPU architecture and the machine are not part of it either.
 */
export function rendererIdentity(browser: BrowserChoice): {digest: string; summary: string} {
  const remotion = packageVersion('@remotion/renderer');
  let id = `remotion-default-${remotion}`;
  if (browser.executable) {
    const st = fs.existsSync(browser.executable) ? fs.statSync(browser.executable) : null;
    id = `${browser.chromeMode}:${browser.version ?? `${browser.executable}:${st?.size ?? 0}:${st?.mtimeMs ?? 0}`}`;
  }
  return {
    digest: digest({remotion, bundler: packageVersion('@remotion/bundler'), react: packageVersion('react'), browser: id, platform: process.platform}),
    summary: `Remotion ${remotion}, ${browser.executable ? (browser.version ?? browser.executable) : 'its own browser'}, ${process.platform}`,
  };
}

const bundles = new Map<string, Promise<{serveUrl: string; bundleMs: number}>>();

/** Bundles the film once per process (a fallback to the CPU reopens only the browser). */
export function bundleProject(entry: string, publicDir: string): Promise<{serveUrl: string; bundleMs: number}> {
  const id = `${entry}\0${publicDir}`;
  let b = bundles.get(id);
  if (!b) {
    b = (async () => {
      const {bundle} = await import('@remotion/bundler');
      const t0 = Date.now();
      const serveUrl = await bundle({entryPoint: entry, publicDir});
      return {serveUrl, bundleMs: Date.now() - t0};
    })();
    bundles.set(id, b);
    b.catch(() => bundles.delete(id));
  }
  return b;
}

/** Whether a child process is the browser being started (for cleanup after a failed start). */
const browserCommand = (b: BrowserChoice) => (command: string) => (b.executable !== null && command === b.executable) || /chrom|headless/i.test(command);

/** True when a WebGL renderer string names a software rasterizer rather than a graphics card. */
export const isSoftwareRenderer = (renderer: string): boolean => /SwiftShader|llvmpipe|softpipe|Software|Basic Render Driver|no WebGL/i.test(renderer);

/** Asks a page in the open browser which WebGL renderer it gets (about 0.2 s; no extra browser). */
async function webglRenderer(browser: HeadlessBrowser): Promise<string> {
  const page = await browser.newPage({context: () => null, logLevel: 'error', indent: false, pageIndex: 0, onBrowserLog: null, onLog: () => undefined});
  try {
    return await page.evaluate(() => {
      const c = document.createElement('canvas');
      const g = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
      if (!g) return 'no WebGL';
      const d = g.getExtension('WEBGL_debug_renderer_info');
      return String(d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER));
    });
  } finally {
    await page.close().catch(() => undefined);
  }
}

/**
 * Opens one browser with the given GL back end, reports which WebGL renderer it got, and checks that the
 * composition matches the compiled timeline. The returned renderer must be closed (in a finally block), or
 * the browser keeps running. Starting and loading are bounded by `timeoutMs`; failing either throws a
 * BrowserStartError.
 */
export async function openProjectRenderer(opts: {
  serveUrl: string;
  timeline: CompiledTimeline;
  gl: Gl;
  browser: BrowserChoice;
  timeoutMs: number;
  unit: Omit<UnitSettings, 'concurrency'>;
  browserError: (text: string) => void;
  /**
   * True when the caller handles Ctrl+C itself (files/output.ts holdInterrupts): Remotion's own SIGINT
   * listener, which kills the browser and exits at once, is removed so the caller can cancel, record and
   * clean up first. Remotion's exit listener stays, so the browser is still killed whenever the process ends.
   */
  callerHandlesInterrupt?: boolean;
}): Promise<UnitRenderer> {
  const {ensureBrowser, openBrowser, selectComposition, renderMedia, makeCancelSignal} = await import('@remotion/renderer');
  const browserExecutable = opts.browser.executable;
  const chromeMode = opts.browser.chromeMode;
  if (!browserExecutable) await ensureBrowser({chromeMode});
  const serveUrl = opts.serveUrl;
  const chromiumOptions = {gl: opts.gl};
  const seconds = Math.round(opts.timeoutMs / 1000);
  const startHint = 'Run: pnpm run doctor --probe. Try --acceleration cpu, a longer --browser-timeout, or another --browser-executable.';
  const before = new Set(process.listeners('SIGINT'));
  // A browser that does not start in time is killed here: Remotion gives up on it without stopping it.
  const browser = await cleanUpChildrenOnFailure(
    () =>
      within(
        openBrowser('chrome', {browserExecutable, chromiumOptions, chromeMode, logLevel: 'error'}),
        opts.timeoutMs,
        () => new BrowserStartError(`Starting the browser (gl=${opts.gl}) took longer than ${seconds} s.`, {hint: startHint}),
      ),
    browserCommand(opts.browser),
  ).catch((e: unknown) => {
    throw e instanceof BrowserStartError ? e : new BrowserStartError(`The browser (gl=${opts.gl}) did not start: ${messageOf(e)}`, {hint: startHint});
  });
  if (opts.callerHandlesInterrupt) for (const l of process.listeners('SIGINT')) if (!before.has(l)) process.removeListener('SIGINT', l);
  const inputProps = {timeline: opts.timeline};
  const onBrowserLog = (l: {text: string}) => {
    if (/Uncaught|Error|WebGLProgram/.test(l.text)) opts.browserError(l.text.slice(0, 600));
  };
  let current: {cancel: () => void} | null = null;
  // A browser that does not close in time is left to Remotion's exit handler, which kills it when this
  // process ends; the caller is not kept waiting.
  const closeBrowser = () =>
    within(
      browser.close({silent: true}),
      Math.min(BROWSER_CLOSE_MS, opts.timeoutMs),
      () => new ToolError(`Closing the browser took too long; it is stopped when this command ends.`),
    ).catch((e: unknown) => opts.browserError(messageOf(e)));
  try {
    const renderer = await within(
      webglRenderer(browser),
      opts.timeoutMs,
      () => new BrowserStartError(`The browser (gl=${opts.gl}) did not answer within ${seconds} s.`, {hint: startHint}),
    );
    const backend: RenderBackend = {gl: opts.gl, gpu: !isSoftwareRenderer(renderer), renderer};
    const composition = await selectComposition({
      serveUrl,
      id: 'project',
      inputProps,
      puppeteerInstance: browser,
      browserExecutable,
      chromiumOptions,
      chromeMode,
      logLevel: 'error',
      onBrowserLog,
      // Loading the bundle and its root component (Remotion's own limit, reported as a timeout).
      timeoutInMilliseconds: opts.timeoutMs,
    }).catch((e: unknown) => {
      const m = messageOf(e);
      // A film that never finishes loading may be a browser or GPU problem; anything else is the film's.
      if (/timeout|timed out|delayRender/i.test(m))
        throw new BrowserStartError(`Loading the film (gl=${opts.gl}) did not finish within ${seconds} s: ${m}`, {hint: startHint});
      throw e;
    });
    const t = opts.timeline;
    if (composition.durationInFrames !== t.totalFrames || composition.fps !== t.fps || composition.width !== t.width || composition.height !== t.height)
      throw new ToolError(
        `The project composition is ${composition.width}x${composition.height}, ${composition.fps} fps, ${composition.durationInFrames} frames, but the compiled timeline is ${t.width}x${t.height}, ${t.fps} fps, ${t.totalFrames} frames. Does src/index.tsx call registerRoot(projectRoot(...))?`,
      );
    return {
      backend,
      async renderUnit(u, onProgress) {
        if (!(u.startFrame >= 0 && u.endFrame <= t.totalFrames && u.endFrame > u.startFrame))
          throw new RangeError(`bad unit range [${u.startFrame}, ${u.endFrame})`);
        const c = makeCancelSignal();
        current = c;
        try {
          await renderMedia({
            serveUrl,
            composition,
            inputProps,
            puppeteerInstance: browser,
            browserExecutable,
            chromiumOptions,
            chromeMode,
            codec: 'prores',
            proResProfile: opts.unit.proResProfile,
            imageFormat: 'jpeg',
            jpegQuality: opts.unit.jpegQuality,
            scale: opts.unit.scale,
            muted: true,
            concurrency: u.concurrency,
            // Remotion's frame range is inclusive; the timeline's ranges are [start, end).
            frameRange: [u.startFrame, u.endFrame - 1],
            outputLocation: u.output,
            overwrite: true,
            cancelSignal: c.cancelSignal,
            timeoutInMilliseconds: 180000,
            logLevel: 'error',
            onBrowserLog,
            onProgress: onProgress ? (p) => onProgress(p.renderedFrames) : undefined,
          });
        } finally {
          current = null;
        }
      },
      cancel() {
        current?.cancel();
      },
      async close() {
        await closeBrowser();
      },
    };
  } catch (e) {
    await closeBrowser().catch(() => undefined);
    throw e;
  }
}

/**
 * Starts the browser with one GL back end, asks which WebGL renderer it gets and closes it again, all within
 * `timeoutMs` (doctor --probe). Never throws: a failure is reported in `problem`.
 */
export async function probeBackend(o: {browser: BrowserChoice; gl: Gl; timeoutMs: number}): Promise<{
  gl: Gl;
  ok: boolean;
  gpu: boolean;
  renderer: string | null;
  ms: number;
  problem: string | null;
}> {
  const t0 = Date.now();
  const {openBrowser} = await import('@remotion/renderer');
  let browser: HeadlessBrowser | null = null;
  try {
    browser = await cleanUpChildrenOnFailure(
      () =>
        within(
          openBrowser('chrome', {browserExecutable: o.browser.executable, chromiumOptions: {gl: o.gl}, chromeMode: o.browser.chromeMode, logLevel: 'error'}),
          o.timeoutMs,
          () => new Error(`did not start within ${Math.round(o.timeoutMs / 1000)} s`),
        ),
      browserCommand(o.browser),
    );
    const open = browser;
    const renderer = await within(webglRenderer(open), o.timeoutMs, () => new Error('did not answer'));
    return {gl: o.gl, ok: true, gpu: !isSoftwareRenderer(renderer), renderer, ms: Date.now() - t0, problem: null};
  } catch (e) {
    return {gl: o.gl, ok: false, gpu: false, renderer: null, ms: Date.now() - t0, problem: messageOf(e).slice(0, 300)};
  } finally {
    const b = browser;
    if (b) await within(b.close({silent: true}), BROWSER_CLOSE_MS, () => new Error('close')).catch(() => undefined);
  }
}

/** The project's public folder, which Remotion serves to the film (images must be inside it). */
export const publicDirOf = (projectDir: string): string => path.join(projectDir, 'public');
