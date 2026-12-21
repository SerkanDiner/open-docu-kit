// A GSAP timeline that is only ever moved by seeking. Remotion's frame number is the only clock, so every
// frame can be drawn alone, in any order, and always looks the same.
import {gsap} from 'gsap';

export type Values = Record<string, number>;
export type Build<T extends Values> = (tl: gsap.core.Timeline, s: T) => void;

export interface Seekable<T extends Values> {
  /** The values at `seconds`. Returns a fresh copy each time. */
  at(seconds: number): T;
  /** Detaches the timeline from GSAP's global timeline, so it can be garbage collected. */
  dispose(): void;
}

/**
 * Builds a paused timeline that animates a private copy of `init`.
 * `progress(1).progress(0)` records every tween's start values once, so seeking backwards works.
 */
export function seekable<T extends Values>(init: T, build: Build<T>): Seekable<T> {
  const s = {...init};
  const tl = gsap.timeline({paused: true});
  build(tl, s);
  tl.progress(1).progress(0);
  return {
    at(seconds) {
      tl.seek(seconds);
      return {...s};
    },
    dispose() {
      tl.kill();
    },
  };
}
