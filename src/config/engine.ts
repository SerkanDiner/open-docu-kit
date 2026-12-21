// The project engine's choice of hardware and programs. Each setting is taken from the first of: a command-line
// option, the project file's "render" block, an environment variable (or .env), the default. Every value
// remembers where it came from, so doctor and error messages can say which setting to change.
//
// Executables (browser, FFmpeg, ffprobe) cannot be set in a project file: a project shared by someone else
// must not choose which program runs on this computer.
import {parseBytes, parseNumber} from '../core/validation.ts';
import {type Env, GL_VALUES, type Gl} from './env.ts';

export const ACCELERATION_MODES = ['auto', 'gpu', 'cpu'] as const;
export type Acceleration = (typeof ACCELERATION_MODES)[number];

/** H.264 encoders the engine knows how to drive. Whether one works is decided by a test encode (ffmpeg/encoders.ts). */
export const H264_ENCODERS = ['libx264', 'h264_videotoolbox', 'h264_nvenc', 'h264_qsv', 'h264_amf', 'h264_vaapi'] as const;
export type H264Encoder = (typeof H264_ENCODERS)[number];
export const isHardwareEncoder = (e: H264Encoder): boolean => e !== 'libx264';

/** OpenGL back ends that draw in software. The others use the graphics card when Chrome can. */
export const CPU_GLS: readonly Gl[] = ['swangle', 'swiftshader'];
export const isCpuGl = (gl: Gl): boolean => CPU_GLS.includes(gl);

/**
 * The GL back end tried for GPU rendering: ANGLE on macOS (Metal) and Windows (Direct3D), ANGLE on EGL on
 * Linux (Remotion's advice for GPU machines). GL=angle|angle-egl|vulkan|egl replaces it.
 */
export const gpuGlFor = (platform: NodeJS.Platform, override: Gl | null): Gl => override ?? (platform === 'linux' ? 'angle-egl' : 'angle');

export type Source = 'command line' | 'project file' | 'environment' | 'default';
export type Setting<T> = {value: T; source: Source /** how it was given: "--acceleration", "ODK_ACCELERATION", "render.encoder" */; name: string};

/** Engine options as typed on the command line (all text). */
export type EngineOptions = Partial<Record<keyof typeof OPTION_NAMES, string>>;

/** The project file's "render" block (checked by project/manifest.ts). */
export type ProjectRenderConfig = {
  acceleration?: Acceleration;
  renderAcceleration?: Acceleration;
  encodeAcceleration?: Acceleration;
  encoder?: H264Encoder;
  browserTimeoutSeconds?: number;
  cpuBudget?: number;
};

export const OPTION_NAMES = {
  acceleration: '--acceleration',
  renderAcceleration: '--render-acceleration',
  encodeAcceleration: '--encode-acceleration',
  encoder: '--encoder',
  browserExecutable: '--browser-executable',
  ffmpegExecutable: '--ffmpeg-executable',
  ffprobeExecutable: '--ffprobe-executable',
  browserTimeout: '--browser-timeout',
  cpuBudget: '--cpu-budget',
  memoryBudget: '--memory-budget',
  concurrency: '--concurrency',
} as const;

export const ENV_NAMES = {
  acceleration: 'ODK_ACCELERATION',
  renderAcceleration: 'ODK_RENDER_ACCELERATION',
  encodeAcceleration: 'ODK_ENCODE_ACCELERATION',
  encoder: 'ODK_ENCODER',
  browserExecutable: 'ODK_BROWSER_EXECUTABLE',
  ffmpegExecutable: 'ODK_FFMPEG',
  ffprobeExecutable: 'ODK_FFPROBE',
  browserTimeout: 'ODK_BROWSER_TIMEOUT',
  cpuBudget: 'ODK_CPU_BUDGET',
  memoryBudget: 'ODK_MEMORY_BUDGET',
  concurrency: 'CONCURRENCY',
} as const satisfies Record<keyof typeof OPTION_NAMES, string>;

const PROJECT_NAMES: Partial<Record<keyof typeof OPTION_NAMES, keyof ProjectRenderConfig>> = {
  acceleration: 'acceleration',
  renderAcceleration: 'renderAcceleration',
  encodeAcceleration: 'encodeAcceleration',
  encoder: 'encoder',
  browserTimeout: 'browserTimeoutSeconds',
  cpuBudget: 'cpuBudget',
};

/** How long the browser may take to start and to load the film, by default. */
export const DEFAULT_BROWSER_TIMEOUT_S = 60;

export type EngineSettings = {
  render: Setting<Acceleration>;
  encode: Setting<Acceleration>;
  /** An encoder asked for by name (it is then required); null lets the engine choose. */
  encoder: Setting<H264Encoder | null>;
  /** The GL back end for GPU rendering when GL names one; null: the platform's (gpuGlFor). */
  gpuGl: Gl | null;
  /** The GL back end for CPU rendering: swangle, or GL=swiftshader. */
  cpuGl: Gl;
  /** A path, or "remotion", "system" or "playwright" (renderer/browsers.ts); null is Remotion's own browser. */
  browserExecutable: Setting<string | null>;
  ffmpeg: Setting<string | null>;
  ffprobe: Setting<string | null>;
  browserTimeoutMs: Setting<number>;
  /** At most this many CPUs are used; null: all usable ones. */
  cpuBudget: Setting<number | null>;
  memoryBudget: Setting<number | null>;
  concurrency: Setting<number | null>;
  errors: string[];
};

type Raw = {text: string; source: Source; name: string};

/** The first value given for `key`: command line, then project file, then environment (empty counts as unset). */
function first(key: keyof typeof OPTION_NAMES, cli: EngineOptions, project: ProjectRenderConfig, env: Env, envFallback?: string): Raw | null {
  const c = cli[key];
  if (c !== undefined && c !== '') return {text: c, source: 'command line', name: OPTION_NAMES[key]};
  const pk = PROJECT_NAMES[key];
  const p = pk ? project[pk] : undefined;
  if (p !== undefined) return {text: String(p), source: 'project file', name: `render.${pk}`};
  const e = env[ENV_NAMES[key]];
  if (e) return {text: e, source: 'environment', name: ENV_NAMES[key]};
  if (envFallback && env[envFallback]) return {text: env[envFallback] ?? '', source: 'environment', name: envFallback};
  return null;
}

/** Resolves every engine setting. Problems are collected in `errors`, never thrown, so doctor can list them all. */
export function resolveEngine(layers: {cli?: EngineOptions; project?: ProjectRenderConfig; env: Env}): EngineSettings {
  const cli = layers.cli ?? {};
  const project = layers.project ?? {};
  const env = layers.env;
  const errors: string[] = [];
  const fallback = <T>(value: T): Setting<T> => ({value, source: 'default', name: 'default'});

  const mode = (stage: 'renderAcceleration' | 'encodeAcceleration'): Setting<Acceleration> => {
    // A stage's own option wins over the general one at the same level; a higher level wins over both.
    const chain: (Raw | null)[] = [];
    const levels: [EngineOptions, ProjectRenderConfig, Env][] = [
      [cli, {}, {}],
      [{}, project, {}],
      [{}, {}, env],
    ];
    for (const [c, p, e] of levels) chain.push(first(stage, c, p, e), first('acceleration', c, p, e));
    const raw = chain.find((r) => r !== null) ?? null;
    if (!raw) return fallback<Acceleration>('auto');
    if (!(ACCELERATION_MODES as readonly string[]).includes(raw.text)) {
      errors.push(`${raw.name} must be auto, gpu or cpu (got "${raw.text}").`);
      return fallback<Acceleration>('auto');
    }
    return {value: raw.text as Acceleration, source: raw.source, name: raw.name};
  };
  const render = mode('renderAcceleration');
  let encode = mode('encodeAcceleration');

  let encoder: Setting<H264Encoder | null> = fallback(null);
  const enc = first('encoder', cli, project, env);
  if (enc && enc.text !== 'auto') {
    if (!(H264_ENCODERS as readonly string[]).includes(enc.text))
      errors.push(`${enc.name} must be auto or one of ${H264_ENCODERS.join(', ')} (got "${enc.text}").`);
    else {
      const name = enc.text as H264Encoder;
      encoder = {value: name, source: enc.source, name: enc.name};
      const wants: Acceleration = isHardwareEncoder(name) ? 'gpu' : 'cpu';
      if (encode.source !== 'default' && encode.value !== 'auto' && encode.value !== wants)
        errors.push(
          `${enc.name} ${name} ${wants === 'gpu' ? 'is a hardware encoder' : 'encodes on the CPU'}, but ${encode.name} ${encode.value} asks for the ${encode.value.toUpperCase()}. Change one of them.`,
        );
      else encode = {value: wants, source: enc.source, name: enc.name};
    }
  }

  let gpuGl: Gl | null = null;
  let cpuGl: Gl = 'swangle';
  const glText = env.GL;
  if (glText && (GL_VALUES as readonly string[]).includes(glText)) {
    if (isCpuGl(glText as Gl)) cpuGl = glText as Gl;
    else gpuGl = glText as Gl;
  }

  const text = (key: 'browserExecutable' | 'ffmpegExecutable' | 'ffprobeExecutable', legacy?: string): Setting<string | null> => {
    const r = first(key, cli, {}, env, legacy);
    return r ? {value: r.text, source: r.source, name: r.name} : fallback(null);
  };
  const number = (key: 'browserTimeout' | 'cpuBudget' | 'concurrency', rules: {min: number; max?: number; integer?: boolean}): Setting<number | null> => {
    const r = first(key, cli, project, env);
    if (!r) return fallback(null);
    try {
      return {value: parseNumber(r.text, r.name, rules), source: r.source, name: r.name};
    } catch (e) {
      errors.push((e as Error).message);
      return fallback(null);
    }
  };
  const timeout = number('browserTimeout', {min: 5, max: 600});
  const memRaw = first('memoryBudget', cli, project, env);
  let memoryBudget: Setting<number | null> = fallback(null);
  if (memRaw)
    try {
      memoryBudget = {value: parseBytes(memRaw.text, memRaw.name), source: memRaw.source, name: memRaw.name};
    } catch (e) {
      errors.push((e as Error).message);
    }

  return {
    render,
    encode,
    encoder,
    gpuGl,
    cpuGl,
    // CHROME_PATH, the older name, still works when ODK_BROWSER_EXECUTABLE is not set.
    browserExecutable: text('browserExecutable', 'CHROME_PATH'),
    ffmpeg: text('ffmpegExecutable'),
    ffprobe: text('ffprobeExecutable'),
    browserTimeoutMs:
      timeout.value === null ? fallback(DEFAULT_BROWSER_TIMEOUT_S * 1000) : {value: timeout.value * 1000, source: timeout.source, name: timeout.name},
    cpuBudget: number('cpuBudget', {min: 1, integer: true}),
    memoryBudget,
    concurrency: number('concurrency', {min: 1, integer: true}),
    // Both stages read --acceleration: a bad value is reported once.
    errors: [...new Set(errors)],
  };
}

/** One line per setting that was not left at its default, for logs: "render gpu (--acceleration)". */
export function describeEngine(s: EngineSettings): string[] {
  const out: string[] = [];
  const add = (label: string, v: Setting<unknown>, shown = String(v.value)) => {
    if (v.source !== 'default') out.push(`${label} ${shown} (${v.name})`);
  };
  add('render acceleration', s.render);
  add('encode acceleration', s.encode);
  add('encoder', s.encoder);
  add('browser', s.browserExecutable);
  add('ffmpeg', s.ffmpeg);
  add('ffprobe', s.ffprobe);
  add('browser timeout', s.browserTimeoutMs, `${s.browserTimeoutMs.value / 1000} s`);
  add('CPU budget', s.cpuBudget);
  add('memory budget', s.memoryBudget, s.memoryBudget.value === null ? '' : `${(s.memoryBudget.value / 1024 ** 3).toFixed(2)} GB`);
  add('concurrency', s.concurrency);
  return out;
}
