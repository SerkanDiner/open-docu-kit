// Loading textures, data and fonts once per key, without React or Remotion, so it can be tested.

/**
 * A cache of loads by key. Components that ask for the same key share one load. A failed load is
 * removed, so the next request tries again instead of getting the same failure forever.
 * Loaded values (for example textures used by several scenes) are shared and never disposed here.
 */
export function createLoadCache() {
  const entries = new Map<string, Promise<unknown>>();
  return {
    get<T>(key: string, load: () => Promise<T>): Promise<T> {
      let p = entries.get(key) as Promise<T> | undefined;
      if (!p) {
        p = Promise.resolve().then(load);
        entries.set(key, p);
        p.catch(() => {
          if (entries.get(key) === p) entries.delete(key);
        });
      }
      return p;
    },
    has: (key: string) => entries.has(key),
  };
}

/** Wraps fn so that only the first call runs. */
export function once(fn: () => void): () => void {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    fn();
  };
}

/** A readable reason from anything thrown. */
export function reason(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (typeof e === 'object' && e !== null && 'type' in e) return `${String((e as {type: unknown}).type)} event`; // e.g. an image error event
  return String(e);
}

/** Loads fonts with document.fonts.load. Rejects with a clear message if the browser refuses. */
export async function loadFonts(fonts: {load(font: string, text?: string): Promise<unknown>}, specs: string[], sample: string): Promise<void> {
  try {
    await Promise.all(specs.map((f) => fonts.load(f, sample)));
  } catch (e) {
    throw new Error(`Fonts could not be loaded (${specs.join(', ')}): ${reason(e)}`);
  }
}
