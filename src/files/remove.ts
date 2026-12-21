// Removing files and folders that may hold read-only files. Cached units are made read-only and hard-linked
// into run folders; Windows refuses to delete a read-only file (EPERM), and POSIX refuses to delete from a
// folder without write permission (EACCES). removePath gives the owner write permission back and tries again.
import fs from 'node:fs';
import path from 'node:path';

const isPermission = (e: unknown): boolean => {
  const code = (e as NodeJS.ErrnoException | null)?.code;
  // Node's recursive rmSync reports a folder it could not empty for lack of permission as ENOTEMPTY.
  return code === 'EPERM' || code === 'EACCES' || code === 'ENOTEMPTY';
};

/** Adds the owner's write permission to `p` and, for a folder, to everything in it. Links are not followed. */
function makeWritable(p: string): void {
  let st: fs.Stats;
  try {
    st = fs.lstatSync(p);
  } catch {
    return; // already gone
  }
  if (st.isSymbolicLink()) return;
  if ((st.mode & 0o200) === 0) fs.chmodSync(p, st.mode | 0o200);
  if (st.isDirectory()) for (const name of fs.readdirSync(p)) makeWritable(path.join(p, name));
}

/** Removes a file or a folder with all it holds; nothing happens if it does not exist. */
export function removePath(p: string): void {
  try {
    fs.rmSync(p, {recursive: true, force: true});
    return;
  } catch (e) {
    if (!isPermission(e)) throw e;
  }
  makeWritable(p);
  fs.rmSync(p, {recursive: true, force: true});
}
