// React hooks that tie the shared helpers to Remotion's clock and its delayRender mechanism.
import {useEffect, useRef, useState} from 'react';
import {cancelRender, continueRender, delayRender, useCurrentFrame, useVideoConfig} from 'remotion';
import {createLoadCache, loadFonts, once, reason} from './loading.ts';
import {type Build, type Seekable, seekable, type Values} from './timeline.ts';

/**
 * GSAP describes the movement, Remotion's frame number is the only clock.
 * The timeline is built once per mounted scene (later changes to `init` or `build` are ignored, as before)
 * and released when the scene unmounts.
 */
export function useGsap<T extends Values>(init: T, build: Build<T>): T {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const ref = useRef<Seekable<T> | null>(null);
  if (!ref.current) ref.current = seekable(init, build);
  // biome-ignore lint/correctness/useExhaustiveDependencies: built once per mount on purpose (see above)
  useEffect(() => {
    if (!ref.current) ref.current = seekable(init, build);
    return () => {
      ref.current?.dispose();
      ref.current = null;
    };
    // Built once per mount on purpose; see above.
  }, []);
  return ref.current.at(f / fps);
}

const cache = createLoadCache();

/**
 * Loads something once per key (textures, data) and holds the frame until it is there.
 * A failed load stops the render with a message that names the key, instead of waiting for the timeout,
 * and is not cached. If the scene unmounts first, the frame is released.
 */
export function useLoaded<T>(key: string, load: () => Promise<T>, timeoutInMilliseconds = 110000): T | null {
  const [v, setV] = useState<T | null>(null);
  const [h] = useState(() => delayRender(key, {timeoutInMilliseconds}));
  // biome-ignore lint/correctness/useExhaustiveDependencies: one load per mount; the handle and key belong to that mount
  useEffect(() => {
    let live = true;
    const release = once(() => continueRender(h));
    cache.get(key, load).then(
      (x) => {
        if (!live) return;
        setV(x);
        requestAnimationFrame(release);
      },
      (e: unknown) => {
        if (live) cancelRender(new Error(`Could not load "${key}": ${reason(e)}`));
      },
    );
    return () => {
      live = false;
      release();
    };
    // One load per mount and key, as before.
  }, []);
  return v;
}

/** Holds the first frame until the fonts are ready, so no frame is drawn with a fallback font. */
export function waitForFonts(specs: string[], sample: string): void {
  const h = delayRender('fonts');
  loadFonts(document.fonts, specs, sample).then(
    () => continueRender(h),
    (e: unknown) => cancelRender(e instanceof Error ? e : new Error(reason(e))),
  );
}
