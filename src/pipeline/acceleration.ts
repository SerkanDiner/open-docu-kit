// The rules for GPU and CPU work in a project render, kept pure so they can be tested without hardware.
//
// Rendering (the browser drawing frames) and encoding (the film's one H.264 encode) are chosen separately.
// "auto" tries the GPU first and falls back to the CPU once, saying why; "gpu" requires it and stops with an
// explanation instead of falling back; "cpu" never touches it.
//
// A unit drawn on the GPU and the same unit drawn on the CPU look alike but are not the same pixels, so
// the cache keeps them as two variants of the unit's key, and only a variant the mode accepts is reused.
import {type Acceleration, gpuGlFor, isCpuGl} from '../config/engine.ts';
import type {Gl} from '../config/env.ts';
import {digest} from '../core/hash.ts';

export type RenderAttempt = {gl: Gl; gpu: boolean};

export type RenderStage = {mode: Acceleration; gpuGl: Gl; cpuGl: Gl};

export const renderStage = (mode: Acceleration, settings: {gpuGl: Gl | null; cpuGl: Gl}, platform: NodeJS.Platform = process.platform): RenderStage => ({
  mode,
  gpuGl: gpuGlFor(platform, settings.gpuGl),
  cpuGl: settings.cpuGl,
});

/** The GL back ends to try, in order. */
export function renderAttempts(s: RenderStage): RenderAttempt[] {
  if (s.mode === 'cpu') return [{gl: s.cpuGl, gpu: false}];
  if (s.mode === 'gpu') return [{gl: s.gpuGl, gpu: true}];
  return [
    {gl: s.gpuGl, gpu: true},
    {gl: s.cpuGl, gpu: false},
  ];
}

/** What a probe of a GL back end found (renderer/project.ts probeBackend). */
export type ProbeResult = {gl: Gl; ok: boolean; gpu: boolean; renderer: string | null; problem: string | null};

/** The GL back end a film script (pnpm render) draws with, and what to tell the user about it. */
export type GlChoice = {gl: Gl; gpu: boolean; fallbackGl: Gl | null; note: string};

/**
 * The film scripts' choice, GPU first like the project engine. GL, when set, is used as given (as before), unless it
 * contradicts an acceleration mode set on purpose. Otherwise "auto" uses the GPU back end when a probe shows WebGL on
 * a graphics card, and the CPU back end if not, saying why; "gpu" requires it; "cpu" never probes. In "auto", a
 * render that then fails with a graphics error may be tried once more on `fallbackGl`.
 */
export function chooseGl(
  o: {explicit: Gl | null; mode: Acceleration; modeSet: boolean; stage: RenderStage},
  probe: ProbeResult | null,
): GlChoice | {error: string} {
  if (o.explicit) {
    const gpu = !isCpuGl(o.explicit);
    if (o.modeSet && o.mode !== 'auto' && (o.mode === 'gpu') !== gpu)
      return {
        error: `GL=${o.explicit} draws on the ${gpu ? 'GPU' : 'CPU'}, but the acceleration mode asks for the ${o.mode.toUpperCase()}. Change one of them.`,
      };
    return {gl: o.explicit, gpu, fallbackGl: null, note: `drawing with gl=${o.explicit} (GL)`};
  }
  if (o.mode === 'cpu') return {gl: o.stage.cpuGl, gpu: false, fallbackGl: null, note: `drawing on the CPU (gl=${o.stage.cpuGl})`};
  if (!probe) return {error: 'the GPU back end was not checked'};
  const why = !probe.ok ? `the browser did not start with gl=${probe.gl} (${probe.problem})` : !probe.gpu ? `WebGL is software here (${probe.renderer})` : null;
  if (why === null)
    return {gl: probe.gl, gpu: true, fallbackGl: o.mode === 'auto' ? o.stage.cpuGl : null, note: `drawing on the GPU (gl=${probe.gl}: ${probe.renderer})`};
  if (o.mode === 'gpu') return {error: `The GPU was asked for, but ${why}.`};
  return {gl: o.stage.cpuGl, gpu: false, fallbackGl: null, note: `drawing on the CPU (gl=${o.stage.cpuGl}): ${why}`};
}

/** The cache entry of a unit drawn with `gl`: one variant of the unit's (back-end-free) key. */
export const variantKey = (unitKey: string, gl: string): string => digest({unit: unitKey, gl});

/** Which variants may be reused, best first. "auto" takes either, preferring the GPU's. */
export const reusableGls = (s: RenderStage): Gl[] => renderAttempts(s).map((a) => a.gl);

/** Whether a unit drawn with `gl` may be reused in this mode (an earlier run's unit, for example). */
export function acceptsGl(s: RenderStage, gl: string | undefined): boolean {
  if (!gl) return false;
  if (s.mode === 'auto') return true;
  return s.mode === 'cpu' ? isCpuGl(gl as Gl) : !isCpuGl(gl as Gl);
}

/**
 * True for failures that can come from the graphics stack rather than from the film: the GPU process or
 * the WebGL context lost, the browser or page crashing or going away. A scene's own error (an exception,
 * a missing file) does not match, so it is never retried on the CPU. Checked only for units drawn on the GPU,
 * after cancellation and running out of memory have been ruled out.
 */
export function looksLikeGpuFailure(message: string): boolean {
  return /GPU process|GPU channel|gpu.?crash|CONTEXT_LOST|context (was )?lost|lost context|ANGLE|Metal|Vulkan|\bEGL\b|D3D1[12]|DXGI|Target closed|Page crashed|Session closed|Browser (has )?(closed|disconnected)|Protocol error/i.test(
    message,
  );
}

/** Whether a film encoded with `encoder` matches what is asked now, so it need not be encoded again. */
export function acceptsEncoder(mode: Acceleration, explicit: string | null, encoder: string | undefined): boolean {
  if (!encoder) return false;
  if (explicit) return encoder === explicit;
  if (mode === 'auto') return true;
  return mode === 'cpu' ? encoder === 'libx264' : encoder !== 'libx264';
}
