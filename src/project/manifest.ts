// The project file (project.json, schemaVersion 1): checking it and filling in defaults. Pure: no files are
// read here (assets are checked in assets.ts). Every problem is reported at once, with its JSON path.
import {BUILT_IN_OVERLAYS, BUILT_IN_SCENES, isRecord, type Problem, type RenderScope, type SceneType, type Theme} from '../../shared/scenes/contract.ts';
import {ACCELERATION_MODES, type Acceleration, H264_ENCODERS, type H264Encoder, type ProjectRenderConfig} from '../config/engine.ts';
import {ToolError} from '../core/errors.ts';

export const SCHEMA_VERSION = 1;
/** A film longer than this is refused (3 hours at the project's frame rate). */
export const MAX_SECONDS = 3 * 60 * 60;
export const IMAGE_EXT = /\.(png|jpe?g|webp)$/i;
export const AUDIO_EXT = /\.(wav|mp3|m4a|aac|flac|ogg|opus)$/i;
export const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export type SceneTypes = Record<string, SceneType>;

export type ProjectAsset = {path: string; kind: 'image' | 'audio'; placeholder: boolean};
export type ProjectScene = {
  id: string;
  type: string;
  durationFrames: number;
  props: Record<string, unknown>;
  transitionFrames: number;
  renderScope: RenderScope;
  /** The assets its props refer to. */
  assetIds: string[];
};
export type ProjectOverlay = {id: string; type: string; startFrame: number; durationFrames: number; props: Record<string, unknown>};
export type ProjectAudio = {
  id: string;
  assetId: string;
  startFrame: number;
  trimStartFrames: number;
  durationFrames: number | null;
  gain: number;
  fadeInFrames: number;
  fadeOutFrames: number;
};
export type Project = {
  schemaVersion: 1;
  id: string;
  video: {width: number; height: number; fps: number};
  theme: Theme;
  assets: Record<string, ProjectAsset>;
  scenes: ProjectScene[];
  overlays: ProjectOverlay[];
  audio: ProjectAudio[];
  /** Relative to the project folder. */
  output: string;
};

export const DEFAULT_THEME: Theme = {background: '#121212', textColor: '#ffffff', accentColor: '#e0b050', font: 'sans'};

const COLOR = /^#[0-9a-fA-F]{6}$/;

/** Problems collected while reading one project file. */
class Reader {
  problems: Problem[] = [];
  add(path: string, message: string) {
    this.problems.push({path, message});
  }
  object(v: unknown, path: string, allowed: readonly string[], required: readonly string[] = []): Record<string, unknown> | undefined {
    if (!isRecord(v)) {
      this.add(path, 'must be an object');
      return undefined;
    }
    for (const k of Object.keys(v)) if (!allowed.includes(k)) this.add(`${path}.${k}`, `is not a known field (known: ${allowed.join(', ')})`);
    for (const k of required) if (v[k] === undefined) this.add(`${path}.${k}`, 'is required');
    return v;
  }
  int(v: unknown, path: string, min: number, max: number, fallback?: number): number {
    if (v === undefined && fallback !== undefined) return fallback;
    if (typeof v !== 'number' || !Number.isInteger(v)) this.add(path, v === undefined ? 'is required' : `must be a whole number (got ${JSON.stringify(v)})`);
    else if (v < min || v > max) this.add(path, `must be between ${min} and ${max} (got ${v})`);
    else return v;
    return fallback ?? min;
  }
  number(v: unknown, path: string, min: number, max: number, fallback: number): number {
    if (v === undefined) return fallback;
    if (typeof v !== 'number' || !Number.isFinite(v)) this.add(path, 'must be a finite number');
    else if (v < min || v > max) this.add(path, `must be between ${min} and ${max}`);
    else return v;
    return fallback;
  }
  id(v: unknown, path: string, seen: Set<string>): string {
    if (typeof v !== 'string' || !ID.test(v))
      this.add(path, 'must be an id: lowercase letters, digits and dashes, starting with a letter or digit, at most 64');
    else if (seen.has(v)) this.add(path, `"${v}" is used twice`);
    else {
      seen.add(v);
      return v;
    }
    return String(v);
  }
  list(v: unknown, path: string, required: boolean): unknown[] {
    if (v === undefined && !required) return [];
    if (!Array.isArray(v)) this.add(path, required ? 'is required and must be a list' : 'must be a list');
    else return v;
    return [];
  }
}

/** A relative path inside the project, written with forward slashes. Not a URL, not absolute, no "..". */
export function relativePathProblem(p: unknown): string | null {
  if (typeof p !== 'string' || p === '') return 'must be a path relative to the project folder';
  if (/^[a-z][a-z0-9+.-]*:/i.test(p)) return 'must be a local file, not a URL';
  if (p.startsWith('/') || p.startsWith('\\') || /^[A-Za-z]:/.test(p)) return 'must be relative to the project folder, not absolute';
  if (p.includes('\\')) return 'must use forward slashes';
  if (p.split('/').some((s) => s === '..' || s === '.' || s === '')) return 'must not contain "..", "." or empty parts';
  return null;
}

const RENDER_KEYS = ['acceleration', 'renderAcceleration', 'encodeAcceleration', 'encoder', 'browserTimeoutSeconds', 'cpuBudget'] as const;

/**
 * The optional "render" block: how this project prefers to be rendered (acceleration, encoder, browser
 * timeout, CPU budget). Command-line options and nothing else override it. It never names a program to run,
 * and it is not part of any cache key: it changes how the work is done, not what the film shows.
 */
export function parseRenderBlock(v: unknown, where = 'render'): {config: ProjectRenderConfig; problems: Problem[]} {
  const problems: Problem[] = [];
  const config: ProjectRenderConfig = {};
  if (v === undefined) return {config, problems};
  if (!isRecord(v)) return {config, problems: [{path: where, message: 'must be an object'}]};
  for (const k of Object.keys(v))
    if (!(RENDER_KEYS as readonly string[]).includes(k))
      problems.push({
        path: `${where}.${k}`,
        message: /executable|path|ffmpeg|ffprobe|browser$/i.test(k)
          ? 'programs cannot be chosen in a project file; use --browser-executable, --ffmpeg-executable or the environment'
          : `is not known (use ${RENDER_KEYS.join(', ')})`,
      });
  for (const k of ['acceleration', 'renderAcceleration', 'encodeAcceleration'] as const) {
    const x = v[k];
    if (x === undefined) continue;
    if (typeof x === 'string' && (ACCELERATION_MODES as readonly string[]).includes(x)) config[k] = x as Acceleration;
    else problems.push({path: `${where}.${k}`, message: 'must be "auto", "gpu" or "cpu"'});
  }
  if (v.encoder !== undefined) {
    if (typeof v.encoder === 'string' && (H264_ENCODERS as readonly string[]).includes(v.encoder)) config.encoder = v.encoder as H264Encoder;
    else problems.push({path: `${where}.encoder`, message: `must be one of ${H264_ENCODERS.join(', ')}`});
  }
  if (v.browserTimeoutSeconds !== undefined) {
    const n = v.browserTimeoutSeconds;
    if (typeof n === 'number' && Number.isFinite(n) && n >= 5 && n <= 600) config.browserTimeoutSeconds = n;
    else problems.push({path: `${where}.browserTimeoutSeconds`, message: 'must be a number of seconds from 5 to 600'});
  }
  if (v.cpuBudget !== undefined) {
    const n = v.cpuBudget;
    if (typeof n === 'number' && Number.isInteger(n) && n >= 1) config.cpuBudget = n;
    else problems.push({path: `${where}.cpuBudget`, message: 'must be a whole number of CPUs, at least 1'});
  }
  return {config, problems};
}

/**
 * Checks a parsed project file and returns it with defaults filled in. `sceneTypes` are the built-in types
 * plus the project's own (loadSceneTypes in scene-types.ts). Throws a ToolError listing every problem.
 */
export function parseProject(
  raw: unknown,
  {sceneTypes = BUILT_IN_SCENES, label = 'project.json'}: {sceneTypes?: SceneTypes; label?: string} = {},
): {
  project: Project;
  warnings: string[];
} {
  const r = new Reader();
  const warnings: string[] = [];
  const top = r.object(
    raw,
    label,
    ['$schema', 'schemaVersion', 'id', 'title', 'video', 'theme', 'assets', 'scenes', 'overlays', 'audio', 'output', 'render'],
    ['schemaVersion', 'id', 'video', 'scenes'],
  );
  if (!top) throw problemsError(label, r.problems);
  if (top.schemaVersion !== SCHEMA_VERSION) {
    const v = top.schemaVersion;
    r.add(
      `${label}.schemaVersion`,
      typeof v === 'number' && Number.isInteger(v) && v > SCHEMA_VERSION
        ? `is ${v}, but this version of Open Docu Kit reads only version ${SCHEMA_VERSION}. Update Open Docu Kit (git pull, pnpm install).`
        : `must be ${SCHEMA_VERSION}`,
    );
    throw problemsError(label, r.problems);
  }
  const id = r.id(top.id, `${label}.id`, new Set());
  if (top.title !== undefined && typeof top.title !== 'string') r.add(`${label}.title`, 'must be text');

  // Video
  const v = r.object(top.video, `${label}.video`, ['width', 'height', 'fps'], ['width', 'height', 'fps']) ?? {};
  const video = {
    width: r.int(v.width, `${label}.video.width`, 16, 7680),
    height: r.int(v.height, `${label}.video.height`, 16, 4320),
    fps: r.int(v.fps, `${label}.video.fps`, 1, 120),
  };
  for (const k of ['width', 'height'] as const) if (video[k] % 2) r.add(`${label}.video.${k}`, 'must be even (H.264 with 4:2:0 colour needs even sizes)');

  // Theme
  const theme: Theme = {...DEFAULT_THEME};
  if (top.theme !== undefined) {
    const t = r.object(top.theme, `${label}.theme`, ['background', 'textColor', 'accentColor', 'font']) ?? {};
    for (const k of ['background', 'textColor', 'accentColor'] as const) {
      if (t[k] === undefined) continue;
      if (typeof t[k] === 'string' && COLOR.test(t[k])) theme[k] = t[k].toLowerCase();
      else r.add(`${label}.theme.${k}`, 'must be a colour like #1a2b3c');
    }
    if (t.font !== undefined) {
      if (t.font === 'sans' || t.font === 'serif') theme.font = t.font;
      else r.add(`${label}.theme.font`, 'must be "sans" or "serif"');
    }
  }

  // Assets
  const assets: Record<string, ProjectAsset> = {};
  if (top.assets !== undefined) {
    const a = r.object(top.assets, `${label}.assets`, Object.keys(isRecord(top.assets) ? top.assets : {})) ?? {};
    for (const [aid, def] of Object.entries(a)) {
      const p = `${label}.assets.${aid}`;
      if (!ID.test(aid)) r.add(p, 'asset ids must be lowercase letters, digits and dashes');
      const d = r.object(def, p, ['path', 'kind', 'placeholder'], ['path', 'kind']);
      if (!d) continue;
      const kind = d.kind === 'image' || d.kind === 'audio' ? d.kind : null;
      if (!kind) r.add(`${p}.kind`, 'must be "image" or "audio"');
      const problem = relativePathProblem(d.path);
      if (problem) r.add(`${p}.path`, problem);
      const path = String(d.path);
      if (!problem && kind === 'image') {
        if (!IMAGE_EXT.test(path)) r.add(`${p}.path`, 'an image must be .png, .jpg, .jpeg or .webp');
        if (!path.startsWith('public/')) r.add(`${p}.path`, "an image must be inside the project's public/ folder, where the renderer can load it");
      }
      if (!problem && kind === 'audio' && !AUDIO_EXT.test(path)) r.add(`${p}.path`, 'a sound must be .wav, .mp3, .m4a, .aac, .flac, .ogg or .opus');
      if (d.placeholder !== undefined && typeof d.placeholder !== 'boolean') r.add(`${p}.placeholder`, 'must be true or false');
      if (kind) assets[aid] = {path, kind, placeholder: d.placeholder === true};
    }
  }
  const used = new Set<string>();
  const claimAsset = (aid: unknown, kind: 'image' | 'audio', path: string) => {
    if (typeof aid !== 'string') return;
    const a = assets[aid];
    if (!a) r.add(path, `refers to the asset "${aid}", which is not in assets`);
    else if (a.kind !== kind)
      r.add(path, `refers to "${aid}", which is ${a.kind === 'image' ? 'an image' : 'a sound'}, not ${kind === 'image' ? 'an image' : 'a sound'}`);
    used.add(aid);
  };

  // Scenes
  const sceneIds = new Set<string>();
  const scenes: ProjectScene[] = [];
  const sceneList = r.list(top.scenes, `${label}.scenes`, true);
  if (Array.isArray(top.scenes) && sceneList.length === 0) r.add(`${label}.scenes`, 'must have at least one scene');
  sceneList.forEach((s, i) => {
    const p = `${label}.scenes[${i}]`;
    const o = r.object(s, p, ['id', 'type', 'durationFrames', 'props', 'transition'], ['id', 'type', 'durationFrames']);
    if (!o) return;
    const sid = r.id(o.id, `${p}.id`, sceneIds);
    const durationFrames = r.int(o.durationFrames, `${p}.durationFrames`, 1, MAX_SECONDS * video.fps);
    let transitionFrames = 0;
    if (o.transition !== undefined) {
      const t = r.object(o.transition, `${p}.transition`, ['type', 'frames'], ['type', 'frames']);
      if (t) {
        if (t.type !== 'crossfade') r.add(`${p}.transition.type`, 'must be "crossfade" (the only transition in version 1)');
        transitionFrames = r.int(t.frames, `${p}.transition.frames`, 1, MAX_SECONDS * video.fps);
        if (i === 0) r.add(`${p}.transition`, 'the first scene has nothing to cross-fade from');
      }
    }
    const spec = typeof o.type === 'string' && Object.hasOwn(sceneTypes, o.type) ? sceneTypes[o.type] : undefined;
    if (!spec) {
      r.add(`${p}.type`, `"${String(o.type)}" is not a known scene type (known: ${Object.keys(sceneTypes).join(', ')})`);
      return;
    }
    const props = spec.parseProps(o.props ?? {}, `${p}.props`, r.problems);
    if (!props) return;
    const refs = spec.assets(props);
    for (const ref of refs) claimAsset(ref.id, ref.kind, `${p}.props`);
    const renderScope: RenderScope = ['isolated', 'timeline-dependent', 'composition'].includes(spec.renderScope) ? spec.renderScope : 'timeline-dependent';
    scenes.push({id: sid, type: String(o.type), durationFrames, props, transitionFrames, renderScope, assetIds: [...new Set(refs.map((x) => x.id))].sort()});
  });

  // Overlays
  const overlayIds = new Set<string>();
  const overlays: ProjectOverlay[] = [];
  r.list(top.overlays, `${label}.overlays`, false).forEach((s, i) => {
    const p = `${label}.overlays[${i}]`;
    const o = r.object(s, p, ['id', 'type', 'startFrame', 'durationFrames', 'props'], ['id', 'type', 'startFrame', 'durationFrames']);
    if (!o) return;
    const oid = r.id(o.id, `${p}.id`, overlayIds);
    const startFrame = r.int(o.startFrame, `${p}.startFrame`, 0, MAX_SECONDS * video.fps);
    const durationFrames = r.int(o.durationFrames, `${p}.durationFrames`, 1, MAX_SECONDS * video.fps);
    const spec = typeof o.type === 'string' && Object.hasOwn(BUILT_IN_OVERLAYS, o.type) ? BUILT_IN_OVERLAYS[o.type] : undefined;
    if (!spec) {
      r.add(`${p}.type`, `"${String(o.type)}" is not a known overlay type (known: ${Object.keys(BUILT_IN_OVERLAYS).join(', ')})`);
      return;
    }
    const props = spec.parseProps(o.props ?? {}, `${p}.props`, r.problems);
    if (props) overlays.push({id: oid, type: String(o.type), startFrame, durationFrames, props});
  });

  // Audio
  const audioIds = new Set<string>();
  const audio: ProjectAudio[] = [];
  r.list(top.audio, `${label}.audio`, false).forEach((s, i) => {
    const p = `${label}.audio[${i}]`;
    const o = r.object(s, p, ['id', 'assetId', 'startFrame', 'trimStartFrames', 'durationFrames', 'gain', 'fadeInFrames', 'fadeOutFrames'], ['id', 'assetId']);
    if (!o) return;
    const max = MAX_SECONDS * video.fps;
    claimAsset(o.assetId, 'audio', `${p}.assetId`);
    audio.push({
      id: r.id(o.id, `${p}.id`, audioIds),
      assetId: String(o.assetId),
      startFrame: r.int(o.startFrame, `${p}.startFrame`, 0, max, 0),
      trimStartFrames: r.int(o.trimStartFrames, `${p}.trimStartFrames`, 0, max, 0),
      durationFrames: o.durationFrames === undefined ? null : r.int(o.durationFrames, `${p}.durationFrames`, 1, max),
      gain: r.number(o.gain, `${p}.gain`, 0, 4, 1),
      fadeInFrames: r.int(o.fadeInFrames, `${p}.fadeInFrames`, 0, max, 0),
      fadeOutFrames: r.int(o.fadeOutFrames, `${p}.fadeOutFrames`, 0, max, 0),
    });
  });

  // Output
  let output = `out/${id}.mp4`;
  if (top.output !== undefined) {
    const problem = relativePathProblem(top.output);
    if (problem) r.add(`${label}.output`, problem);
    else if (!/\.(mp4|mov)$/i.test(String(top.output))) r.add(`${label}.output`, 'must end in .mp4 or .mov');
    else if (!String(top.output).startsWith('out/')) r.add(`${label}.output`, "must be inside the project's out/ folder");
    else output = String(top.output);
  }

  for (const aid of Object.keys(assets)) if (!used.has(aid)) warnings.push(`The asset "${aid}" is not used by any scene or sound.`);
  for (const p of parseRenderBlock(top.render, `${label}.render`).problems) r.add(p.path, p.message);
  if (r.problems.length) throw problemsError(label, r.problems);
  return {project: {schemaVersion: 1, id, video, theme, assets, scenes, overlays, audio, output}, warnings};
}

export function problemsError(label: string, problems: Problem[]): ToolError {
  const lines = problems.map((p) => `  ${p.path}: ${p.message}`);
  return new ToolError(`${label} has ${problems.length === 1 ? 'a problem' : `${problems.length} problems`}:\n${lines.join('\n')}`, {
    hint: 'See docs/project-manifest.md for the format.',
  });
}
