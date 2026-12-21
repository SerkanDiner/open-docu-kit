// A film's models and textures (films/NAME/assets.json, rules in shared/assets/manifest.ts) checked on disk:
// present, the bytes the manifest pins, and cleared for a final export. Files the kit makes itself (a manifest
// entry with "generator") are written by pnpm run setup. Nothing is ever downloaded here.
import fs from 'node:fs';
import path from 'node:path';
import {type Asset, type AssetManifest, cleared, parseAssetManifest} from '../../shared/assets/manifest.ts';
import {isInside} from '../config/paths.ts';
import {messageOf, ToolError} from '../core/errors.ts';
import {sha256, sha256File} from '../core/hash.ts';
import {writeFileSafely} from '../files/output.ts';
import {MODEL_GENERATORS} from './models.ts';

export type AssetState =
  | {asset: Asset; state: 'ok'}
  | {asset: Asset; state: 'missing'}
  | {asset: Asset; state: 'unsafe'; why: string}
  | {asset: Asset; state: 'changed'; sha256: string; bytes: number};

/** Reads and checks films/NAME/assets.json. A film without one uses no registered assets. */
export function readAssetManifest(filmDir: string): AssetManifest {
  const f = path.join(filmDir, 'assets.json');
  if (!fs.existsSync(f)) return {assets: []};
  let json: unknown;
  try {
    json = JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    throw new ToolError(`${f} is not valid JSON: ${messageOf(e)}`);
  }
  const r = parseAssetManifest(json);
  if (!r.manifest) throw new ToolError(`${f} has problems:\n  ${r.problems.join('\n  ')}`);
  for (const a of r.manifest.assets)
    if (a.generator !== undefined && !(a.generator in MODEL_GENERATORS))
      throw new ToolError(
        `${f}: ${a.id} revision ${a.revision} names the generator "${a.generator}", which the kit does not have (it has ${Object.keys(MODEL_GENERATORS).join(', ')})`,
      );
  return r.manifest;
}

const fileOf = (filmDir: string, a: Asset) => path.join(filmDir, 'public', ...a.file.split('/'));

/** Every asset's file, hashed and compared with the manifest. */
export async function assetStates(filmDir: string, manifest: AssetManifest = readAssetManifest(filmDir)): Promise<AssetState[]> {
  const pub = path.join(filmDir, 'public');
  const out: AssetState[] = [];
  for (const asset of manifest.assets) {
    const f = fileOf(filmDir, asset);
    // The manifest's rules already refuse "..", but the folders on the way may be links; the real file must be
    // inside public/ too, or a link could make the kit read or hash a file anywhere on the disk.
    if (!isInside(pub, f)) {
      out.push({asset, state: 'unsafe', why: 'outside the film’s public folder'});
      continue;
    }
    if (!fs.existsSync(f)) {
      out.push({asset, state: 'missing'});
      continue;
    }
    if (!isInside(fs.realpathSync(pub), fs.realpathSync(f))) {
      out.push({asset, state: 'unsafe', why: 'a link that leads outside the film’s public folder'});
      continue;
    }
    const got = await sha256File(f);
    out.push(got.sha256 === asset.sha256 && got.size === asset.bytes ? {asset, state: 'ok'} : {asset, state: 'changed', ...got, bytes: got.size});
  }
  return out;
}

/**
 * Writes the files the kit makes itself that are missing. A made file must have the bytes the manifest pins: if the
 * generator changed, that is a new revision, not a silent change to every shot that used the old one.
 */
export function generateAssets(filmDir: string, manifest: AssetManifest = readAssetManifest(filmDir)): {created: string[]; problems: string[]} {
  const created: string[] = [];
  const problems: string[] = [];
  for (const a of manifest.assets) {
    if (a.generator === undefined) continue;
    const f = fileOf(filmDir, a);
    if (!isInside(path.join(filmDir, 'public'), f) || fs.existsSync(f)) continue;
    const make = MODEL_GENERATORS[a.generator];
    if (!make) continue; // refused by readAssetManifest
    const bytes = make();
    const sum = sha256(bytes);
    if (sum !== a.sha256 || bytes.length !== a.bytes) {
      problems.push(
        `${a.id} revision ${a.revision}: the generator "${a.generator}" now makes ${bytes.length} bytes with SHA-256 ${sum}, not the ${a.bytes} bytes the manifest pins; add a new revision for the new model instead of changing this one`,
      );
      continue;
    }
    fs.mkdirSync(path.dirname(f), {recursive: true});
    writeFileSafely(f, bytes);
    created.push(a.file);
  }
  return {created, problems};
}

/** What keeps a film's registered assets from a final export, one line each; empty when nothing does. */
export function finalExportProblems(states: AssetState[]): string[] {
  const out: string[] = [];
  for (const s of states) {
    const name = `${s.asset.id} revision ${s.asset.revision} (${s.asset.file})`;
    if (s.state === 'missing') out.push(`${name} is missing${s.asset.generator ? '; pnpm run setup makes it' : ''}`);
    else if (s.state === 'unsafe') out.push(`${name} is ${s.why}`);
    else if (s.state === 'changed')
      out.push(`${name} is not the file the manifest pins (SHA-256 ${s.sha256.slice(0, 12)}…, ${s.bytes} bytes); give a changed model a new revision`);
    if (!cleared(s.asset)) out.push(`${name}: its licence is ${s.asset.licence.status}, not cleared (own or approved)`);
  }
  return out;
}

/** Throws when a film's registered assets are not ready for a final export (--strict-assets). Never downloads. */
export async function requireAssetsReady(filmDir: string): Promise<void> {
  const manifest = readAssetManifest(filmDir);
  if (manifest.assets.length === 0) return;
  const problems = finalExportProblems(await assetStates(filmDir, manifest));
  if (problems.length > 0) {
    const name = path.basename(filmDir);
    throw new ToolError(`films/${name} is not ready for a final export; its assets have problems:\n  ${problems.join('\n  ')}`, {
      hint: `Fix films/${name}/assets.json or the files in films/${name}/public/, or render without --strict-assets for a preview.`,
    });
  }
}

/** The credits for a film's registered assets, as Markdown, for the film's export. Never published by the kit. */
export function attribution(manifest: AssetManifest): string {
  const lines = ['# Asset attribution', '', 'Every model and texture registered in assets.json, by id and revision.', ''];
  for (const a of [...manifest.assets].sort((x, y) => x.id.localeCompare(y.id) || x.revision - y.revision)) {
    const l = a.licence;
    const who = l.status === 'own' ? (l.author ?? 'made for this film') : [l.credit ?? l.author, l.name].filter(Boolean).join(' · ');
    lines.push(
      `- **${a.id}** r${a.revision} (${a.kind}, \`${a.file}\`): ${who || 'no credit recorded'}${l.source ? ` · ${l.source}` : ''} · licence ${l.status}`,
    );
  }
  return `${lines.join('\n')}\n`;
}
