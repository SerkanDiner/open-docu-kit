// Settings from the environment and .env, read in one place. Variables already set in the environment win over .env.
// Other modules receive these values as arguments; only this module and the CLI read process.env.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from './paths.ts';

/** OpenGL back ends that Remotion 4 accepts for `GL`. */
export const GL_VALUES = ['swangle', 'angle', 'egl', 'swiftshader', 'vulkan', 'angle-egl'] as const;
export type Gl = (typeof GL_VALUES)[number];

export type Env = Record<string, string | undefined>;

/** `gl`: the GL back end GL asks for, or null when GL is not set (pnpm render then tries the GPU first). */
export type RenderSettings = {chromePath: string | undefined; gl: Gl | null; concurrency: number | null; errors: string[]};

/** Everything the commands take from the environment. */
export type Config = {
  render: RenderSettings;
  /** STRICT_ASSETS=1: placeholder photos are refused, as with --strict-assets. */
  strictAssets: boolean;
  /** The Pexels key. Never printed. */
  pexelsKey: string | undefined;
  project: ProjectSettings;
};

/** Settings of the project render engine (pnpm project). */
export type ProjectSettings = {
  /** Where the cache, run states and plans are kept. ODK_STATE_DIR, default .open-docu-kit in the repository. */
  stateDir: string;
  /** Largest size of the render cache in bytes. ODK_CACHE_MAX_GB, default 10. */
  cacheMaxBytes: number;
  errors: string[];
};

export function projectSettings(env: Env, root: string): ProjectSettings {
  const errors: string[] = [];
  let cacheMaxBytes = 10 * 1024 ** 3;
  if (env.ODK_CACHE_MAX_GB !== undefined && env.ODK_CACHE_MAX_GB !== '') {
    const n = Number(env.ODK_CACHE_MAX_GB);
    if (!Number.isFinite(n) || n < 0.1 || n > 10000)
      errors.push(`ODK_CACHE_MAX_GB must be a number of gigabytes between 0.1 and 10000 (got "${env.ODK_CACHE_MAX_GB}").`);
    else cacheMaxBytes = Math.round(n * 1024 ** 3);
  }
  const stateDir = env.ODK_STATE_DIR ? path.resolve(env.ODK_STATE_DIR) : path.join(root, '.open-docu-kit');
  return {stateDir, cacheMaxBytes, errors};
}

/** Parses .env text: `NAME=value` lines, `#` comments, optional matching quotes around the value. */
export function parseDotEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    const [, name = '', raw = ''] = m;
    const q = raw.match(/^(['"])(.*)\1$/);
    out[name] = q ? (q[2] ?? '') : raw.replace(/\s+#.*$/, '');
  }
  return out;
}

/** Copies values from a .env file into `env` where `env` has no value yet. Empty values are skipped. */
export function loadDotEnv(file: string, env: Env): void {
  if (!fs.existsSync(file)) return;
  for (const [k, v] of Object.entries(parseDotEnv(fs.readFileSync(file, 'utf8')))) if (v && !env[k]) env[k] = v;
}

const isGl = (v: string): v is Gl => (GL_VALUES as readonly string[]).includes(v);

/** Checks the render settings. Never includes PEXELS_API_KEY or any other secret in messages. */
export function renderSettings(env: Env): RenderSettings {
  const errors: string[] = [];
  const chromePath = env.CHROME_PATH || undefined;
  if (chromePath && !fs.existsSync(chromePath))
    errors.push(`CHROME_PATH points to ${chromePath}, which does not exist. Fix it or leave it empty to let Remotion download a browser.`);
  let gl: Gl | null = null;
  if (env.GL) {
    if (isGl(env.GL)) gl = env.GL;
    else errors.push(`GL=${env.GL} is not known. Use one of: ${GL_VALUES.join(', ')}.`);
  }
  let concurrency: number | null = null;
  if (env.CONCURRENCY) {
    const n = Number(env.CONCURRENCY);
    if (!/^\d+$/.test(env.CONCURRENCY.trim()) || !Number.isInteger(n) || n < 1)
      errors.push(`CONCURRENCY=${env.CONCURRENCY} must be a whole number of 1 or more.`);
    else concurrency = n;
  }
  return {chromePath, gl, concurrency, errors};
}

/** Reads every setting the commands use. */
export function readConfig(env: Env, root = ROOT): Config {
  return {
    render: renderSettings(env),
    strictAssets: env.STRICT_ASSETS === '1',
    pexelsKey: env.PEXELS_API_KEY || undefined,
    project: projectSettings(env, root),
  };
}
