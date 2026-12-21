// The code fingerprint: every file that can change how a scene looks. Coarse on purpose: any change to
// shared/, the project's own src/, package.json or the lockfile counts as a change to every scene. That
// re-renders more than strictly needed after a code change, but never reuses a picture drawn by old code.
import fs from 'node:fs';
import path from 'node:path';
import {digest, sha256} from '../core/hash.ts';

const SKIP = new Set(['node_modules', '.DS_Store', '.git']);

function filesUnder(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, {recursive: true, encoding: 'utf8'})
    .filter((rel) => !rel.split(path.sep).some((part) => SKIP.has(part)))
    .map((rel) => path.join(dir, rel))
    .filter((f) => fs.statSync(f).isFile())
    .sort();
}

/** SHA-256 over the relative path and bytes of every file in `dirs` and `files`, in a fixed order. */
export function codeDigest(root: string, dirs: string[], files: string[]): {digest: string; files: number} {
  const all = [...dirs.flatMap(filesUnder), ...files.filter((f) => fs.existsSync(f))];
  const entries = all.map((f) => [path.relative(root, f).split(path.sep).join('/'), sha256(fs.readFileSync(f))]);
  return {digest: digest(entries), files: entries.length};
}
