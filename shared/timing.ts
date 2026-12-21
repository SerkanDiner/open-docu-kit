// Small time helpers shared by the films. Pure functions, no imports.

/** Keeps v between a and b (0 and 1 by default). */
export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));

/** Seconds to a whole frame number at the composition's frame rate. */
export const secondsToFrames = (seconds: number, fps: number): number => Math.round(seconds * fps);

/** Progress from 0 to 1 of a step that starts at `start` and lasts `duration` seconds, at time t. */
export const progress = (t: number, start: number, duration: number): number => (duration <= 0 ? (t >= start ? 1 : 0) : clamp((t - start) / duration));
