// Remotion for project films: one bundle and one browser per run, reused for every unit; each unit is a
// frame range of the whole compiled composition, written as ProRes (every frame coded on its own).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import type {CompiledTimeline} from '../../shared/scenes/contract.ts';
import type {RenderSettings} from '../config/env.ts';
import {ToolError} from '../core/errors.ts';
import {digest} from '../core/hash.ts';

export type UnitSettings = {scale: number; proResProfile: 'proxy' | 'standard' | 'hq'; jpegQuality: number; concurrency: number};

/** What the pipeline needs from a renderer. Tests use a double that writes FFmpeg test patterns instead. */
export type UnitRenderer = {
  /** Renders frames [startFrame, endFrame) to `output` (a .mov file). Rejects with the reason on failure. */
  renderUnit(u: {startFrame: number; endFrame: number; output: string; concurrency: number}, onProgress?: (framesDone: number) => void): Promise<void>;
  /** Stops a running renderUnit (it then rejects). */
  cancel(): void;
  close(): Promise<void>;
};

/** How long the browser may take to start, to load the root component, and to close. */
export const BROWSER_LIMITS = {startMs: 60_000, loadMs: 60_000, closeMs: 15_000};

/** Rejects with a ToolError when `p` has not settled within `ms`. The timer never keeps the process alive. */
async function within<T>(p: Promise<T>, ms: number, what: string, hint: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ToolError(`${what} took longer than ${Math.round(ms / 1000)} s.`, {hint})), ms);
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
 * What identifies the renderer that draws the frames, for cache keys: Remotion's version (which also pins
 * its browser build), the browser executable when CHROME_PATH is set (path, size and date), the GL backend,
 * and the platform. A different machine or setting gives different keys: no promise of reuse across them.
 */
export function rendererIdentity(settings: RenderSettings): {digest: string; summary: string} {
  const remotion = packageVersion('@remotion/renderer');
  let browser = `remotion-default-${remotion}`;
  if (settings.chromePath) {
    const st = fs.existsSync(settings.chromePath) ? fs.statSync(settings.chromePath) : null;
    browser = `${settings.chromePath}:${st?.size ?? 0}:${st?.mtimeMs ?? 0}`;
  }
  const id = {
    remotion,
    bundler: packageVersion('@remotion/bundler'),
    react: packageVersion('react'),
    browser,
    gl: settings.gl,
    platform: process.platform,
    arch: process.arch,
  };
  return {
    digest: digest(id),
    summary: `Remotion ${remotion}, ${settings.chromePath ? 'CHROME_PATH browser' : 'its own browser'}, gl=${settings.gl}, ${process.platform}-${process.arch}`,
  };
}

/**
 * Bundles the project film, opens one browser and checks that the composition matches the compiled
 * timeline. The returned renderer must be closed (in a finally block), or the browser keeps running.
 */
export async function openProjectRenderer(opts: {
  entry: string;
  publicDir: string;
  timeline: CompiledTimeline;
  settings: RenderSettings;
  unit: Omit<UnitSettings, 'concurrency'>;
  browserError: (text: string) => void;
  /**
   * True when the caller handles Ctrl+C itself (files/output.ts holdInterrupts): Remotion's own SIGINT
   * listener, which kills the browser and exits at once, is removed so the caller can cancel, record and
   * clean up first. Remotion's exit listener stays, so the browser is still killed whenever the process ends.
   */
  callerHandlesInterrupt?: boolean;
}): Promise<UnitRenderer & {bundleMs: number}> {
  const {bundle} = await import('@remotion/bundler');
  const {ensureBrowser, openBrowser, selectComposition, renderMedia, makeCancelSignal} = await import('@remotion/renderer');
  const browserExecutable = opts.settings.chromePath ?? null;
  if (!browserExecutable) await ensureBrowser();
  const t0 = Date.now();
  const serveUrl = await bundle({entryPoint: opts.entry, publicDir: opts.publicDir});
  const bundleMs = Date.now() - t0;
  const chromiumOptions = {gl: opts.settings.gl};
  const before = new Set(process.listeners('SIGINT'));
  // A browser that never starts is stopped by Remotion's exit handler when this process ends.
  const browser = await within(
    openBrowser('chrome', {browserExecutable, chromiumOptions, logLevel: 'error'}),
    BROWSER_LIMITS.startMs,
    'Starting the browser',
    'Run: pnpm run doctor. Another browser can be named with CHROME_PATH.',
  );
  if (opts.callerHandlesInterrupt) for (const l of process.listeners('SIGINT')) if (!before.has(l)) process.removeListener('SIGINT', l);
  const inputProps = {timeline: opts.timeline};
  const onBrowserLog = (l: {text: string}) => {
    if (/Uncaught|Error|WebGLProgram/.test(l.text)) opts.browserError(l.text.slice(0, 600));
  };
  let current: {cancel: () => void} | null = null;
  // A browser that does not close in time is left to Remotion's exit handler, which kills it when this
  // process ends; the caller is not kept waiting.
  const closeBrowser = () =>
    within(browser.close({silent: true}), BROWSER_LIMITS.closeMs, 'Closing the browser', 'It is stopped when this command ends.').catch((e: unknown) =>
      opts.browserError(e instanceof Error ? e.message : String(e)),
    );
  try {
    const composition = await selectComposition({
      serveUrl,
      id: 'project',
      inputProps,
      puppeteerInstance: browser,
      browserExecutable,
      chromiumOptions,
      logLevel: 'error',
      onBrowserLog,
      // Loading the bundle and its root component (Remotion's own limit, reported as a timeout).
      timeoutInMilliseconds: BROWSER_LIMITS.loadMs,
    });
    const t = opts.timeline;
    if (composition.durationInFrames !== t.totalFrames || composition.fps !== t.fps || composition.width !== t.width || composition.height !== t.height)
      throw new ToolError(
        `The project composition is ${composition.width}x${composition.height}, ${composition.fps} fps, ${composition.durationInFrames} frames, but the compiled timeline is ${t.width}x${t.height}, ${t.fps} fps, ${t.totalFrames} frames. Does src/index.tsx call registerRoot(projectRoot(...))?`,
      );
    return {
      bundleMs,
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

/** The project's public folder, which Remotion serves to the film (images must be inside it). */
export const publicDirOf = (projectDir: string): string => path.join(projectDir, 'public');
