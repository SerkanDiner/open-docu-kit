// T04: a failed program never counts as success.
import assert from 'node:assert/strict';
import {test} from 'vitest';
import {describeFailure, run, runSync} from '../../src/process/run.ts';

test('T04 every kind of failure is described; only status 0 is success', () => {
  const enoent = Object.assign(new Error('spawn ffmpeg ENOENT'), {code: 'ENOENT'});
  assert.match(describeFailure('ffmpeg', {status: null, error: enoent}) ?? '', /ffmpeg was not found/);
  assert.match(describeFailure('ffmpeg', {status: null, error: new Error('EACCES')}) ?? '', /could not be started: EACCES/);
  assert.match(describeFailure('ffmpeg', {status: null, signal: 'SIGKILL'}) ?? '', /stopped by signal SIGKILL/);
  assert.match(describeFailure('ffmpeg', {status: null, signal: null}) ?? '', /without an exit status/);
  assert.match(describeFailure('ffmpeg', {status: 1}) ?? '', /exited with status 1/);
  assert.equal(describeFailure('ffmpeg', {status: 0, signal: null}), null);
});

test('T04 a missing program is a failure (sync and async)', async () => {
  const a = runSync('docu-kit-no-such-program', ['-v']);
  assert.equal(a.ok, false);
  assert.match(a.problem ?? '', /was not found/);
  const b = await run('docu-kit-no-such-program', ['-v']);
  assert.equal(b.ok, false);
  assert.match(b.problem ?? '', /was not found/);
});

test('T04 a non-zero status is a failure and output is kept', async () => {
  const r = await run(process.execPath, ['-e', 'console.error("boom"); process.exit(3)']);
  assert.equal(r.ok, false);
  assert.equal(r.status, 3);
  assert.match(r.stderr, /boom/);
  assert.equal(runSync(process.execPath, ['-e', 'process.exit(2)']).ok, false);
});

test.skipIf(Boolean(process.platform === 'win32' && 'POSIX signals'))('T04 a program killed by a signal is a failure', async () => {
  const r = await run(process.execPath, ['-e', 'process.kill(process.pid, "SIGKILL")']);
  assert.equal(r.ok, false);
  assert.equal(r.status, null);
  assert.equal(r.signal, 'SIGKILL');
  assert.match(r.problem ?? '', /signal SIGKILL/);
});

test('success is success', async () => {
  const r = await run(process.execPath, ['-e', 'console.log("fine")']);
  assert.equal(r.ok, true);
  assert.equal(r.stdout.trim(), 'fine');
});

test('a child that outlives its time limit is stopped and reported as such', async () => {
  const t0 = Date.now();
  const r = await run(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], {timeoutMs: 1000});
  assert.equal(r.ok, false);
  assert.equal(r.problem, `${process.execPath} did not finish within 1 s and was stopped.`);
  assert.ok(Date.now() - t0 < 15_000, 'stopped long before it would have ended');
});

test('a quick call over its time limit says so instead of a bare signal', () => {
  const r = runSync(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], {timeoutMs: 500});
  assert.equal(r.ok, false);
  assert.match(r.problem ?? '', /did not finish within 1 s and was stopped/);
});
