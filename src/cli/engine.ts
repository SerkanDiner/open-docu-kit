// Setting up the engine for a command: its settings from options, the project's "render" block and the
// environment (config/engine.ts), the FFmpeg and ffprobe overrides (checked, then used for every call), and
// the browser (renderer/browsers.ts).
import fs from 'node:fs';
import path from 'node:path';
import {type EngineOptions, type EngineSettings, OPTION_NAMES, type ProjectRenderConfig, resolveEngine, type Setting} from '../config/engine.ts';
import {ToolError} from '../core/errors.ts';
import {QUICK_MS, runSync} from '../process/run.ts';
import {checkExecutable, setToolPath, type ToolName} from '../process/tools.ts';
import {type BrowserChoice, resolveBrowser} from '../renderer/browsers.ts';

/** The engine options as command-line names without dashes ("render-acceleration"). */
export const ENGINE_VALUES = Object.values(OPTION_NAMES).map((n) => n.slice(2));

/** Reads the engine options from parsed `--name value` options. */
export function engineOptions(values: Map<string, string>): EngineOptions {
  const out: EngineOptions = {};
  for (const [key, flag] of Object.entries(OPTION_NAMES) as [keyof typeof OPTION_NAMES, string][]) {
    const v = values.get(flag.slice(2));
    if (v !== undefined) out[key] = v;
  }
  return out;
}

/**
 * Checks an FFmpeg or ffprobe override and makes every later call use it. Throws a ToolError that names the
 * setting when the file cannot run here or is not that program.
 */
export function applyTool(name: ToolName, setting: Setting<string | null>): string | null {
  if (setting.value === null) return null;
  const check = checkExecutable(setting.value, setting.name);
  if (!check.ok) throw new ToolError(check.problems.join(' '), {hint: `Leave ${setting.name} empty to use the ${name} on your PATH.`});
  setToolPath(name, check.path);
  const r = runSync(name, ['-version'], {timeoutMs: QUICK_MS});
  const first = (r.stdout.split('\n')[0] ?? '').trim();
  if (!r.ok || !first.startsWith(`${name} version`)) {
    setToolPath(name, null);
    throw new ToolError(`${setting.name} ${check.path} is not ${name}: ${r.ok ? `it says "${first.slice(0, 80)}"` : r.problem}.`);
  }
  for (const w of check.warnings) console.warn(`Warning: ${w}`);
  return check.path;
}

/**
 * Applies the FFmpeg and ffprobe settings. When only FFmpeg is overridden and an ffprobe sits next to it,
 * that ffprobe is used too, so the two always come from the same build.
 */
export function applyTools(engine: EngineSettings): void {
  const ff = applyTool('ffmpeg', engine.ffmpeg);
  let probe = engine.ffprobe;
  if (ff && probe.value === null) {
    const sibling = path.join(path.dirname(ff), `ffprobe${path.extname(ff)}`);
    if (fs.existsSync(sibling)) probe = {value: sibling, source: engine.ffmpeg.source, name: `${engine.ffmpeg.name} (its ffprobe)`};
  }
  applyTool('ffprobe', probe);
}

/** Resolves and checks everything a project command needs. Throws a ToolError listing every problem. */
export async function setUpEngine(o: {values: Map<string, string>; project?: ProjectRenderConfig; env: Record<string, string | undefined>}): Promise<{
  engine: EngineSettings;
  browser: BrowserChoice;
}> {
  const engine = resolveEngine({cli: engineOptions(o.values), project: o.project ?? {}, env: o.env});
  if (engine.errors.length) throw new ToolError(engine.errors.join('\n'));
  applyTools(engine);
  const b = engine.browserExecutable;
  const browser = await resolveBrowser(b.value, b.value === null ? 'browser' : b.name, {env: o.env});
  for (const w of browser.warnings) console.warn(`Warning: ${w}`);
  return {engine, browser};
}
