// Loading a project from disk: the JSON file, the project's own scene types, the assets (checked to be real
// local files inside the project and hashed by content), and the compiled timeline.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {BUILT_IN_SCENES, type SceneType} from '../../shared/scenes/contract.ts';
import type {ProjectRenderConfig} from '../config/engine.ts';
import {isInside} from '../config/paths.ts';
import {messageOf, ToolError} from '../core/errors.ts';
import {sha256File} from '../core/hash.ts';
import {type Project, parseProject, parseRenderBlock, type SceneTypes} from './manifest.ts';
import {compileTimeline} from './timeline.ts';

/** Where a project keeps its own scene types for Node (the React components are registered in src/index.tsx). */
export const SCENE_TYPES_FILE = 'src/scene-types.ts';
/** The film entry of a project with its own scene types; without one the shared entry is used. */
export const PROJECT_ENTRY = 'src/index.tsx';

export type ResolvedAsset = {id: string; kind: 'image' | 'audio'; file: string; rel: string; sha256: string; size: number; placeholder: boolean};

export type LoadedProject = {
  file: string;
  dir: string;
  label: string;
  project: Project;
  timeline: ReturnType<typeof compileTimeline>;
  assets: Record<string, ResolvedAsset>;
  /** The film entry Remotion bundles. */
  entry: string;
  /** Files whose contents decide how scenes look, besides shared/: the project's own src/ folder. */
  codeDirs: string[];
  warnings: string[];
};

function isSpec(v: unknown): v is SceneType {
  const s = v as SceneType | null;
  return typeof s === 'object' && s !== null && typeof s.parseProps === 'function' && typeof s.assets === 'function';
}

/**
 * The project's own scene types from src/scene-types.ts (export const sceneTypes = {...}), added to the
 * built-in ones. This file is trusted project code, like a film's TSX; the project JSON cannot choose it.
 */
export async function loadSceneTypes(dir: string): Promise<SceneTypes> {
  const file = path.join(dir, SCENE_TYPES_FILE);
  if (!fs.existsSync(file)) return BUILT_IN_SCENES;
  let mod: {sceneTypes?: unknown};
  try {
    mod = await import(pathToFileURL(file).href);
  } catch (e) {
    throw new ToolError(`${path.relative(process.cwd(), file)} could not be loaded: ${messageOf(e)}`);
  }
  const custom = mod.sceneTypes;
  if (typeof custom !== 'object' || custom === null)
    throw new ToolError(`${SCENE_TYPES_FILE} must export const sceneTypes = {type: defineSceneType({parseProps, assets, renderScope})}.`);
  const out: SceneTypes = {...BUILT_IN_SCENES};
  for (const [name, spec] of Object.entries(custom)) {
    if (!isSpec(spec))
      throw new ToolError(
        `${SCENE_TYPES_FILE}: sceneTypes.${name} needs parseProps and assets functions (use defineSceneType from shared/scenes/contract.ts).`,
      );
    if (name in BUILT_IN_SCENES) throw new ToolError(`${SCENE_TYPES_FILE}: "${name}" is a built-in scene type; choose another name.`);
    out[name] = spec;
  }
  return out;
}

/**
 * Checks each asset: a regular file inside the project folder (also after following symbolic links), and
 * hashes its bytes. A renamed or edited file is recognised by content, not by name or date.
 */
export async function resolveAssets(dir: string, project: Project, label: string): Promise<Record<string, ResolvedAsset>> {
  const problems: string[] = [];
  const out: Record<string, ResolvedAsset> = {};
  const realDir = fs.realpathSync(dir);
  for (const [id, a] of Object.entries(project.assets)) {
    const file = path.join(dir, ...a.path.split('/'));
    if (!fs.existsSync(file)) {
      problems.push(`  assets.${id}: ${a.path} does not exist`);
      continue;
    }
    const real = fs.realpathSync(file);
    if (!isInside(realDir, real)) {
      problems.push(`  assets.${id}: ${a.path} leads outside the project folder (symbolic link)`);
      continue;
    }
    if (a.kind === 'image' && !isInside(path.join(realDir, 'public'), real)) {
      problems.push(`  assets.${id}: ${a.path} leads outside public/ (symbolic link)`);
      continue;
    }
    if (!fs.statSync(real).isFile()) {
      problems.push(`  assets.${id}: ${a.path} is not a file`);
      continue;
    }
    out[id] = {id, kind: a.kind, file: real, rel: a.path, placeholder: a.placeholder, ...(await sha256File(real))};
    if (out[id].size === 0) problems.push(`  assets.${id}: ${a.path} is empty`);
  }
  if (problems.length)
    throw new ToolError(`${label}: ${problems.length === 1 ? 'an asset is' : 'assets are'} missing or unusable:\n${problems.join('\n')}`, {
      hint: "Paths are relative to the project folder. The demo project's music is made with: node scripts/demo-music.mjs declarative-demo",
    });
  return out;
}

/** Reads, checks and compiles a project file. Nothing is rendered. */
export async function loadProject(file: string): Promise<LoadedProject> {
  const abs = path.resolve(file);
  const rel = path.relative(process.cwd(), abs);
  const label = rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel : abs;
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) throw new ToolError(`${label} does not exist.`);
  if (!abs.endsWith('.json')) throw new ToolError(`${label} is not a .json project file.`);
  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch (e) {
    throw new ToolError(`${label} is not valid JSON: ${messageOf(e)}`);
  }
  const dir = path.dirname(abs);
  const sceneTypes = await loadSceneTypes(dir);
  const {project, warnings} = parseProject(raw, {sceneTypes, label});
  const timeline = compileTimeline(project, label);
  const assets = await resolveAssets(dir, project, label);
  const own = path.join(dir, PROJECT_ENTRY);
  const hasOwn = fs.existsSync(own);
  const custom = Object.keys(sceneTypes).filter((t) => !(t in BUILT_IN_SCENES));
  if (custom.length && !hasOwn)
    throw new ToolError(`${label}: ${SCENE_TYPES_FILE} declares ${custom.join(', ')}, but there is no ${PROJECT_ENTRY} to draw them.`, {
      hint: `Create ${PROJECT_ENTRY} with registerRoot(projectRoot({${custom[0]}: YourComponent})), as in films/declarative-demo.`,
    });
  return {
    file: abs,
    dir,
    label,
    project,
    timeline,
    assets,
    entry: hasOwn ? own : path.resolve(import.meta.dirname, '../../shared/scenes/entry.tsx'),
    codeDirs: fs.existsSync(path.join(dir, 'src')) ? [path.join(dir, 'src')] : [],
    warnings,
  };
}

/**
 * Only the project file's "render" block, read before the project is loaded so the engine settings can be
 * resolved first. A file that cannot be read gives {}: loading it properly reports the problem.
 */
export function readRenderConfig(file: string): ProjectRenderConfig {
  try {
    const raw = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8')) as {render?: unknown};
    const {config, problems} = parseRenderBlock(raw.render, `${path.basename(file)}.render`);
    if (problems.length) throw new ToolError(`${file}: ${problems.map((p) => `${p.path} ${p.message}`).join('; ')}`);
    return config;
  } catch (e) {
    if (e instanceof ToolError) throw e;
    return {};
  }
}
