// The contract between a project file, the Node tooling and the film code in the browser.
// Pure TypeScript with no React and no Node imports: Node uses it to check a project before anything
// renders, and the browser uses its types for the compiled timeline it receives.

/** A problem found in a project file, with the JSON path it belongs to (`scenes[1].props.title`). */
export type Problem = {path: string; message: string};

/**
 * What a scene's pixels may depend on, which decides how it can be rendered and cached:
 * - `isolated`: only its own props, duration, assets, the theme and its local frame. It can be rendered and
 *   cached on its own, wherever it sits in the timeline.
 * - `timeline-dependent`: also its position in the whole timeline (global frame, total length, other scenes).
 *   It is still rendered as its own piece, but its cache key covers the whole timeline.
 * - `composition`: cannot be rendered in pieces at all (for example, state that builds up from frame 0).
 *   The whole film is then rendered as one piece.
 * Anything not declared is treated as `timeline-dependent`.
 */
export type RenderScope = 'isolated' | 'timeline-dependent' | 'composition';

export type AssetKind = 'image' | 'audio';
export type AssetRef = {id: string; kind: AssetKind};

/** How Node checks and describes one scene type. The React component is registered separately, in the browser. */
export type SceneTypeSpec<P = unknown> = {
  /** Checks `input` and returns the props with defaults filled in, or undefined after adding problems. */
  parseProps: (input: unknown, path: string, problems: Problem[]) => P | undefined;
  /** The assets the props refer to. */
  assets: (props: P) => AssetRef[];
  renderScope: RenderScope;
};

/** A scene type with its props type erased, as the engine stores it. Make one with defineSceneType. */
export type SceneType = {
  parseProps: (input: unknown, path: string, problems: Problem[]) => Record<string, unknown> | undefined;
  assets: (props: Record<string, unknown>) => AssetRef[];
  renderScope: RenderScope;
};

/**
 * Turns a typed scene type into the form the engine stores. Safe because the engine only passes `assets` the
 * props that this type's own parseProps returned.
 */
export function defineSceneType<P extends object>(spec: SceneTypeSpec<P>): SceneType {
  return {
    renderScope: spec.renderScope,
    parseProps: (input, path, problems) => spec.parseProps(input, path, problems) as Record<string, unknown> | undefined,
    assets: (props) => spec.assets(props as unknown as P),
  };
}

// ---- The compiled timeline: what the browser receives. Frames are integers; ranges are [start, end). ----

export type Theme = {background: string; textColor: string; accentColor: string; font: 'sans' | 'serif'};

export type CompiledScene = {
  id: string;
  type: string;
  props: Record<string, unknown>;
  startFrame: number;
  endFrame: number;
  /** Frames at its start that overlap the previous scene (a crossfade), 0 for a hard cut. */
  transitionInFrames: number;
  renderScope: RenderScope;
};

export type CompiledOverlay = {id: string; type: string; props: Record<string, unknown>; startFrame: number; endFrame: number};

export type CompiledAudioCue = {
  id: string;
  assetId: string;
  startFrame: number;
  endFrame: number;
  /** Frames skipped at the start of the source. */
  trimStartFrames: number;
  gain: number;
  fadeInFrames: number;
  fadeOutFrames: number;
};

export type CompiledTimeline = {
  schemaVersion: 1;
  id: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  theme: Theme;
  scenes: CompiledScene[];
  overlays: CompiledOverlay[];
  audio: CompiledAudioCue[];
  /** Images the browser loads, by asset id: their path inside the project's public/ folder. */
  images: Record<string, string>;
};

/** The props the project composition receives from Node. */
export type ProjectProps = {timeline: CompiledTimeline};

// ---- Small checkers for props, shared by the built-in and custom scene types. ----

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Checks that `input` is an object with only the allowed keys. Returns it, or undefined after adding a problem. */
export function objectWith(input: unknown, path: string, problems: Problem[], allowed: readonly string[]): Record<string, unknown> | undefined {
  if (!isRecord(input)) {
    problems.push({path, message: 'must be an object'});
    return undefined;
  }
  for (const k of Object.keys(input)) {
    if (!allowed.includes(k)) problems.push({path: `${path}.${k}`, message: `is not a known field (known: ${allowed.join(', ') || 'none'})`});
  }
  return input;
}

export function text(o: Record<string, unknown>, key: string, path: string, problems: Problem[], {max = 300, required = true} = {}): string | undefined {
  const v = o[key];
  if (v === undefined && !required) return undefined;
  if (typeof v !== 'string' || v.trim() === '')
    problems.push({path: `${path}.${key}`, message: required ? 'is required and must be non-empty text' : 'must be non-empty text'});
  else if (v.length > max) problems.push({path: `${path}.${key}`, message: `is longer than ${max} characters`});
  else return v;
  return undefined;
}

export function num(
  o: Record<string, unknown>,
  key: string,
  path: string,
  problems: Problem[],
  rules: {min: number; max: number; integer?: boolean; fallback?: number},
): number | undefined {
  const v = o[key];
  if (v === undefined && rules.fallback !== undefined) return rules.fallback;
  if (typeof v !== 'number' || !Number.isFinite(v))
    problems.push({path: `${path}.${key}`, message: v === undefined ? 'is required' : 'must be a finite number'});
  else if (rules.integer && !Number.isInteger(v)) problems.push({path: `${path}.${key}`, message: 'must be a whole number'});
  else if (v < rules.min || v > rules.max) problems.push({path: `${path}.${key}`, message: `must be between ${rules.min} and ${rules.max}`});
  else return v;
  return undefined;
}

export function oneOf<T extends string>(o: Record<string, unknown>, key: string, path: string, problems: Problem[], values: readonly T[], fallback: T): T {
  const v = o[key];
  if (v === undefined) return fallback;
  if (typeof v === 'string' && (values as readonly string[]).includes(v)) return v as T;
  problems.push({path: `${path}.${key}`, message: `must be one of: ${values.join(', ')}`});
  return fallback;
}

// ---- Built-in scene and overlay types. Their components are in shared/scenes/components.tsx. ----

export type TitleProps = {title: string; subtitle?: string};
export type ImageCaptionProps = {assetId: string; caption?: string; fit: 'cover' | 'contain'; zoom: number};
export type StatProps = {value: number; label: string; prefix?: string; suffix?: string; decimals: number};
export type TextOverlayProps = {text: string; position: 'top' | 'bottom'};

const title: SceneTypeSpec<TitleProps> = {
  renderScope: 'isolated',
  assets: () => [],
  parseProps(input, path, problems) {
    const o = objectWith(input, path, problems, ['title', 'subtitle']);
    if (!o) return undefined;
    const n = problems.length;
    const t = text(o, 'title', path, problems, {max: 200});
    const subtitle = text(o, 'subtitle', path, problems, {required: false});
    if (problems.length > n || t === undefined) return undefined;
    return subtitle === undefined ? {title: t} : {title: t, subtitle};
  },
};

const imageCaption: SceneTypeSpec<ImageCaptionProps> = {
  renderScope: 'isolated',
  assets: (p) => [{id: p.assetId, kind: 'image'}],
  parseProps(input, path, problems) {
    const o = objectWith(input, path, problems, ['assetId', 'caption', 'fit', 'zoom']);
    if (!o) return undefined;
    const n = problems.length;
    const assetId = text(o, 'assetId', path, problems, {max: 64});
    const caption = text(o, 'caption', path, problems, {required: false});
    const fit = oneOf(o, 'fit', path, problems, ['cover', 'contain'] as const, 'cover');
    const zoom = num(o, 'zoom', path, problems, {min: 1, max: 1.5, fallback: 1.08});
    if (problems.length > n || assetId === undefined || zoom === undefined) return undefined;
    return caption === undefined ? {assetId, fit, zoom} : {assetId, caption, fit, zoom};
  },
};

const stat: SceneTypeSpec<StatProps> = {
  renderScope: 'isolated',
  assets: () => [],
  parseProps(input, path, problems) {
    const o = objectWith(input, path, problems, ['value', 'label', 'prefix', 'suffix', 'decimals']);
    if (!o) return undefined;
    const n = problems.length;
    const value = num(o, 'value', path, problems, {min: -1e12, max: 1e12});
    const label = text(o, 'label', path, problems, {max: 120});
    const prefix = text(o, 'prefix', path, problems, {required: false, max: 8});
    const suffix = text(o, 'suffix', path, problems, {required: false, max: 8});
    const decimals = num(o, 'decimals', path, problems, {min: 0, max: 4, integer: true, fallback: 0});
    if (problems.length > n || value === undefined || label === undefined || decimals === undefined) return undefined;
    return {value, label, decimals, ...(prefix === undefined ? {} : {prefix}), ...(suffix === undefined ? {} : {suffix})};
  },
};

/** The scene types every project can use. A project adds its own in src/scene-types.ts (see docs/project-manifest.md). */
export const BUILT_IN_SCENES: Record<string, SceneType> = {
  title: defineSceneType(title),
  'image-caption': defineSceneType(imageCaption),
  stat: defineSceneType(stat),
};

const textOverlay: SceneTypeSpec<TextOverlayProps> = {
  renderScope: 'isolated',
  assets: () => [],
  parseProps(input, path, problems) {
    const o = objectWith(input, path, problems, ['text', 'position']);
    if (!o) return undefined;
    const n = problems.length;
    const t = text(o, 'text', path, problems, {max: 160});
    const position = oneOf(o, 'position', path, problems, ['top', 'bottom'] as const, 'bottom');
    if (problems.length > n || t === undefined) return undefined;
    return {text: t, position};
  },
};

export const BUILT_IN_OVERLAYS: Record<string, SceneType> = {text: defineSceneType(textOverlay)};
