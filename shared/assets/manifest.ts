// A film's asset manifest (films/NAME/assets.json): the models and textures a film uses, each named by id and
// revision, with the file, its SHA-256, and its licence. A scene asks for an asset by id and revision, never by
// file name, so a new version of a model is a new revision and an old shot keeps the version it was made with.
//
// Pure and free of React, Remotion and three.js: Node checks the files (src/assets/registry.ts) and the film bundle
// resolves and loads them (shared/assets/useModel.ts), from the same rules.

export const ASSET_KINDS = ['model', 'texture'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

/**
 * own: made for this film or by the kit; approved: a licence that allows this use, recorded; pending: not cleared
 * yet (previews only); refused: must not be used.
 */
export const LICENCE_STATUSES = ['own', 'approved', 'pending', 'refused'] as const;
export type LicenceStatus = (typeof LICENCE_STATUSES)[number];

export type Licence = {
  status: LicenceStatus;
  /** The licence's name or SPDX id, e.g. "CC-BY-4.0". Required when approved. */
  name?: string;
  author?: string;
  /** Where the asset came from (a page, not a download link). Required when approved. */
  source?: string;
  /** The credit line, as the licence asks for it. */
  credit?: string;
};

export type Asset = {
  id: string;
  revision: number;
  kind: AssetKind;
  /** Path under films/NAME/public, with forward slashes. */
  file: string;
  sha256: string;
  bytes: number;
  /** Names of the variants a scene may ask for (materials, poses); none means only the asset as it is. */
  variants: string[];
  licence: Licence;
  /** How the file is made when the kit makes it (pnpm run setup), instead of being supplied. */
  generator?: string;
};

export type AssetManifest = {assets: Asset[]};

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const EXTENSIONS: Record<AssetKind, string[]> = {model: ['.glb'], texture: ['.png', '.jpg', '.jpeg', '.webp']};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const show = (v: unknown) => (typeof v === 'string' ? JSON.stringify(v) : v === undefined ? 'nothing' : (JSON.stringify(v) ?? String(v)));

/** Why a relative file path is unsafe, or null. Only plain names separated by "/", inside the folder. */
export function pathProblem(file: unknown): string | null {
  if (typeof file !== 'string' || file.length === 0) return 'is empty';
  if (file.length > 240) return 'is longer than 240 characters';
  if (file.startsWith('/') || /^[a-zA-Z]:/.test(file)) return 'must be relative to the film’s public folder';
  if (file.includes('\\')) return 'must use / between folders';
  for (const part of file.split('/')) {
    if (part === '' || part === '.' || part === '..') return 'must not contain empty, "." or ".." parts';
    if (part.startsWith('.')) return 'must not contain names that start with a dot';
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are exactly what this refuses
    if (/[\u0000-\u001f<>:"|?*]/.test(part)) return 'contains a character that is not allowed in file names';
    if (part !== part.trim()) return 'must not have names that start or end with a space';
  }
  return null;
}

/** Checks a parsed assets.json. Returns the manifest, or every problem found. */
export function parseAssetManifest(json: unknown): {manifest: AssetManifest; problems: []} | {manifest: null; problems: string[]} {
  const problems: string[] = [];
  if (!isObject(json) || !Array.isArray(json.assets)) return {manifest: null, problems: ['assets.json must be an object with a list "assets"']};
  const seen = new Set<string>();
  const files = new Map<string, string>();
  const assets: Asset[] = [];
  json.assets.forEach((a: unknown, i: number) => {
    const at = `assets[${i}]`;
    if (!isObject(a)) {
      problems.push(`${at} must be an object`);
      return;
    }
    const bad = (field: string, why: string) => problems.push(`${at}.${field} ${why} (got ${show(a[field])})`);
    if (typeof a.id !== 'string' || !ID.test(a.id)) bad('id', 'must be lower-case letters, digits and "-", at most 64');
    if (!Number.isInteger(a.revision) || (a.revision as number) < 1) bad('revision', 'must be a whole number from 1');
    if (!ASSET_KINDS.includes(a.kind as AssetKind)) bad('kind', `must be one of ${ASSET_KINDS.join(', ')}`);
    const fp = pathProblem(a.file);
    if (fp) bad('file', fp);
    else if (ASSET_KINDS.includes(a.kind as AssetKind) && !EXTENSIONS[a.kind as AssetKind].some((e) => String(a.file).toLowerCase().endsWith(e)))
      bad('file', `must end in ${EXTENSIONS[a.kind as AssetKind].join(' or ')} for a ${a.kind}`);
    if (typeof a.sha256 !== 'string' || !SHA256.test(a.sha256)) bad('sha256', 'must be 64 lower-case hex digits');
    if (!Number.isInteger(a.bytes) || (a.bytes as number) < 1) bad('bytes', 'must be the file size in bytes');
    const variants = a.variants ?? [];
    if (!Array.isArray(variants) || variants.some((v) => typeof v !== 'string' || !ID.test(v)) || new Set(variants).size !== variants.length)
      bad('variants', 'must be a list of different names (lower-case letters, digits and "-")');
    if (a.generator !== undefined && (typeof a.generator !== 'string' || !ID.test(a.generator))) bad('generator', 'must be a generator name');
    const l = a.licence;
    if (!isObject(l) || !LICENCE_STATUSES.includes(l.status as LicenceStatus)) {
      bad('licence', `must be an object with a status: ${LICENCE_STATUSES.join(', ')}`);
    } else {
      for (const k of ['name', 'author', 'source', 'credit'] as const)
        if (l[k] !== undefined && (typeof l[k] !== 'string' || (l[k] as string).trim() === '')) problems.push(`${at}.licence.${k} must be text`);
      if (l.status === 'approved' && (typeof l.name !== 'string' || typeof l.source !== 'string'))
        problems.push(`${at}.licence: an approved licence needs its name and the source it came from`);
    }
    const key = `${a.id}@${a.revision}`;
    if (seen.has(key)) problems.push(`${at}: ${a.id} revision ${a.revision} is listed twice`);
    seen.add(key);
    const other = files.get(String(a.file));
    if (typeof a.file === 'string' && other !== undefined && other !== key)
      problems.push(`${at}.file ${a.file} is already ${other}: each revision needs its own file, or an old shot would change`);
    if (typeof a.file === 'string') files.set(a.file, key);
    assets.push({
      id: String(a.id),
      revision: Number(a.revision),
      kind: a.kind as AssetKind,
      file: String(a.file),
      sha256: String(a.sha256),
      bytes: Number(a.bytes),
      variants: Array.isArray(variants) ? variants.map(String) : [],
      licence: (isObject(l) ? l : {status: 'refused'}) as Licence,
      ...(typeof a.generator === 'string' ? {generator: a.generator} : {}),
    });
  });
  if (problems.length > 0) return {manifest: null, problems};
  return {manifest: {assets}, problems: []};
}

export type AssetRef = {id: string; revision: number; variant?: string};

/**
 * The asset a scene asks for: exactly that id and revision, never "the latest". Throws with what is there when it is
 * not, or when the variant is not one the asset has.
 */
export function resolveAsset(manifest: AssetManifest, ref: AssetRef): Asset {
  const same = manifest.assets.filter((a) => a.id === ref.id);
  if (same.length === 0) {
    const ids = [...new Set(manifest.assets.map((a) => a.id))].sort();
    throw new Error(`no asset "${ref.id}" in assets.json${ids.length ? `; it lists ${ids.join(', ')}` : '; it lists none'}`);
  }
  const asset = same.find((a) => a.revision === ref.revision);
  if (!asset) {
    throw new Error(
      `asset "${ref.id}" has no revision ${ref.revision}; it has ${same
        .map((a) => a.revision)
        .sort((x, y) => x - y)
        .join(', ')}`,
    );
  }
  if (ref.variant !== undefined && !asset.variants.includes(ref.variant)) {
    throw new Error(
      `asset "${ref.id}" revision ${ref.revision} has no variant "${ref.variant}"; ${asset.variants.length ? `it has ${asset.variants.join(', ')}` : 'it has none'}`,
    );
  }
  if (asset.licence.status === 'refused') throw new Error(`asset "${ref.id}" revision ${ref.revision} is marked refused in assets.json and must not be used`);
  return asset;
}

/** Whether an asset may go into a final export: its licence is cleared. */
export const cleared = (a: Asset) => a.licence.status === 'own' || a.licence.status === 'approved';
