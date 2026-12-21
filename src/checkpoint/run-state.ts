// The state of one render run, so an interrupted run can continue. Kept apart from the cache: a run can
// resume without the cache (--no-cache), and a new run can use the cache without any old run.
//
//   <state>/runs/<run-id>/checkpoint.json   this file, rewritten durably after every change
//   <state>/runs/<run-id>/lock              held by the process running it
//   <state>/runs/<run-id>/units/<unit>.mov  verified units of this run
//
// "complete" means a verified file with its digest recorded, never just "the renderer said it finished".
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {messageOf, ToolError} from '../core/errors.ts';
import {writeFileDurably} from '../files/output.ts';

export const CHECKPOINT_SCHEMA = 1;
export type UnitStatus = 'pending' | 'running' | 'complete' | 'failed' | 'cancelled';

export type UnitState = {
  id: string;
  key: string;
  startFrame: number;
  endFrame: number;
  status: UnitStatus;
  /** File name inside the run's units/ folder, when complete. */
  artifact?: string;
  sha256?: string;
  size?: number;
  source?: 'rendered' | 'cache' | 'earlier run';
  /** The GL back end that drew it (pipeline/acceleration.ts), when complete. */
  gl?: string;
  renderMs?: number;
  error?: string;
};

export type Checkpoint = {
  schema: typeof CHECKPOINT_SCHEMA;
  runId: string;
  projectFile: string;
  projectId: string;
  profile: string;
  snapshotDigest: string;
  /** The parts of the snapshot, to say what changed when a resume is refused. */
  snapshotParts: Record<string, string>;
  finalKey: string;
  /** Every cache entry this run may use (each unit's variants), kept by cache prune while it runs. */
  cacheKeys?: string[];
  createdAt: string;
  updatedAt: string;
  units: UnitState[];
  assembly: {status: 'pending' | 'running' | 'complete' | 'failed'; output?: string; sha256?: string; error?: string};
  finished: boolean;
};

export const RUN_ID = /^\d{8}-\d{6}-[0-9a-f]{6}$/;

export function newRunId(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  return `${stamp}-${crypto.randomBytes(3).toString('hex')}`;
}

export const runsDir = (stateDir: string) => path.join(stateDir, 'runs');
export const runDir = (stateDir: string, runId: string) => {
  if (!RUN_ID.test(runId))
    throw new ToolError(`"${runId}" is not a run id (like 20261221-140501-a1b2c3).`, {hint: 'List runs with: pnpm project runs PROJECT.json'});
  return path.join(runsDir(stateDir), runId);
};

export function saveCheckpoint(dir: string, cp: Checkpoint): void {
  cp.updatedAt = new Date().toISOString();
  writeFileDurably(path.join(dir, 'checkpoint.json'), `${JSON.stringify(cp, null, 2)}\n`);
}

const STATUSES: UnitStatus[] = ['pending', 'running', 'complete', 'failed', 'cancelled'];

/** Reads and checks a checkpoint. A damaged one is an error that says so; it is never half-trusted. */
export function readCheckpoint(dir: string): Checkpoint {
  const file = path.join(dir, 'checkpoint.json');
  let cp: Checkpoint;
  try {
    cp = JSON.parse(fs.readFileSync(file, 'utf8')) as Checkpoint;
  } catch (e) {
    throw new ToolError(`The run state ${file} cannot be read (${messageOf(e)}).`, {
      hint: 'Start a new run without --resume; verified units in the cache are still reused.',
    });
  }
  const bad =
    cp.schema !== CHECKPOINT_SCHEMA
      ? `schema ${String(cp.schema)}`
      : !Array.isArray(cp.units) || cp.units.some((u) => typeof u?.id !== 'string' || typeof u.key !== 'string' || !STATUSES.includes(u.status))
        ? 'unit list'
        : typeof cp.snapshotDigest !== 'string' || typeof cp.runId !== 'string'
          ? 'run identity'
          : null;
  if (bad)
    throw new ToolError(`The run state ${file} is damaged or from another version (${bad}).`, {
      hint: 'Start a new run without --resume; verified units in the cache are still reused.',
    });
  return cp;
}

/** Runs of a project and profile, newest first. Unreadable runs are listed with their problem. */
export function listRuns(
  stateDir: string,
  filter: {projectId?: string; profile?: string} = {},
): {runId: string; dir: string; cp: Checkpoint | null; problem?: string}[] {
  const root = runsDir(stateDir);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter((n) => RUN_ID.test(n))
    .sort()
    .reverse()
    .map((runId) => {
      const dir = path.join(root, runId);
      try {
        return {runId, dir, cp: readCheckpoint(dir)};
      } catch (e) {
        return {runId, dir, cp: null, problem: messageOf(e)};
      }
    })
    .filter((r) => !r.cp || ((!filter.projectId || r.cp.projectId === filter.projectId) && (!filter.profile || r.cp.profile === filter.profile)));
}
