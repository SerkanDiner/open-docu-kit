// The repository root, settings from .env, and film lookup.
// Variables already set in the environment win over .env.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveFilm} from './lib/paths.mjs';
import {ToolError} from './lib/validation.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** OpenGL back ends that Remotion 4 accepts for `GL`. */
export const GL_VALUES = ['swangle', 'angle', 'egl', 'swiftshader', 'vulkan', 'angle-egl'];

/**
 * Parses .env text: `NAME=value` lines, `#` comments, optional matching quotes around the value.
 * @param {string} text
 * @returns {Record<string, string>}
 */
export function parseDotEnv(text) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2];
    const q = v.match(/^(['"])(.*)\1$/);
    if (q) v = q[2];
    else v = v.replace(/\s+#.*$/, '');
    out[m[1]] = v;
  }
  return out;
}

/**
 * Copies values from a .env file into `env` where `env` has no value yet. Empty values are skipped.
 * @param {string} file
 * @param {NodeJS.ProcessEnv} env
 */
export function loadDotEnv(file, env) {
  if (!fs.existsSync(file)) return;
  for (const [k, v] of Object.entries(parseDotEnv(fs.readFileSync(file, 'utf8')))) if (v && !env[k]) env[k] = v;
}

loadDotEnv(path.join(ROOT, '.env'), process.env);

/**
 * Checks the render settings. Never includes PEXELS_API_KEY or any other secret in messages.
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {{chromePath: string | undefined, gl: string, concurrency: number | null, errors: string[]}}
 */
export function renderSettings(env = process.env) {
  const errors = [];
  const chromePath = env.CHROME_PATH || undefined;
  if (chromePath && !fs.existsSync(chromePath))
    errors.push(`CHROME_PATH points to ${chromePath}, which does not exist. Fix it or leave it empty to let Remotion download a browser.`);
  const gl = env.GL || 'swangle';
  if (!GL_VALUES.includes(gl)) errors.push(`GL=${gl} is not known. Use one of: ${GL_VALUES.join(', ')}.`);
  let concurrency = null;
  if (env.CONCURRENCY) {
    const n = Number(env.CONCURRENCY);
    if (!/^\d+$/.test(env.CONCURRENCY.trim()) || !Number.isInteger(n) || n < 1)
      errors.push(`CONCURRENCY=${env.CONCURRENCY} must be a whole number of 1 or more.`);
    else concurrency = n;
  }
  return {chromePath, gl, concurrency, errors};
}

/**
 * The folder of a film. Kept for older scripts: prints the error and exits when the film is unknown.
 * New code should use resolveFilm from lib/paths.mjs, which throws instead.
 * @param {string | undefined} n
 * @returns {string}
 */
export const film = (n) => {
  try {
    return resolveFilm(ROOT, n);
  } catch (e) {
    if (!(e instanceof ToolError)) throw e;
    console.error(e.message);
    process.exit(1);
  }
};
