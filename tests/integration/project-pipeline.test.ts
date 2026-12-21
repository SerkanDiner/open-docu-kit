// The project pipeline with real FFmpeg and a stand-in renderer (fixtures/fake-renderer.ts): reuse,
// invalidation, segmented-versus-whole equality, sound timing, damaged cache entries, failures, resume,
// Ctrl+C and a hard kill.
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {describe, onTestFinished, test} from 'vitest';
import {readCheckpoint, runDir} from '../../src/checkpoint/run-state.ts';
import {resolveEngine} from '../../src/config/engine.ts';
import {ToolError} from '../../src/core/errors.ts';
import {joinUnits} from '../../src/ffmpeg/join.ts';
import {probe} from '../../src/ffmpeg/probe.ts';
import {renderProject} from '../../src/pipeline/render-project.ts';
import {ffmpegSkip, makeMedia, ROOT, tmpDir} from '../helpers.ts';
import {fakeDeps, makeProject, options, proresFrames} from './fixtures/fake-renderer.ts';

const md5 = (file: string, stream: 'v' | 'a') => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-map', `0:${stream}`, '-f', stream === 'v' ? 'framemd5' : 'md5', '-'], {encoding: 'utf8'});
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.split('\n').filter((l) => l && !l.startsWith('#'));
};
const editProject = (file: string, f: (p: {scenes: {props: Record<string, unknown>}[]}) => void) => {
  const p = JSON.parse(fs.readFileSync(file, 'utf8'));
  f(p);
  fs.writeFileSync(file, JSON.stringify(p));
};
const frames = (file: string) => Number(probe(file).streams?.find((s) => s.codec_type === 'video')?.nb_frames);

describe.skipIf(ffmpegSkip)('project pipeline', () => {
  test('cold, unchanged, one scene edited, an asset changed, draft', async () => {
    const dir = tmpDir();
    const state = tmpDir();
    const file = makeProject(dir);
    const calls: [number, number][] = [];
    const run = (o = {}) => renderProject(options(file, state, o), fakeDeps({calls}));

    const cold = await run();
    assert.deepEqual(calls, [
      [0, 20],
      [20, 60],
      [60, 80],
    ]);
    assert.deepEqual(cold.rendered, {units: 3, frames: 80});
    assert.equal(cold.units[1]?.id, 'b+c');
    const out = path.join(dir, 'out', 'pipeline-test.mp4');
    assert.equal(cold.output, out);
    assert.equal(frames(out), 80);
    const info = probe(out);
    assert.ok(info.streams?.some((s) => s.codec_type === 'audio'));
    assert.ok(!fs.existsSync(path.join(runDir(state, cold.runId), 'units')), 'the run keeps no unit copies after success');
    const first = md5(out, 'v');

    calls.length = 0;
    // Too little memory to start a browser does not matter when every unit is reused.
    const base = fakeDeps({calls});
    const lowMemory = {...base, systemInfo: () => ({...base.systemInfo(), availableMemory: 0.5 * 1024 ** 3})};
    const warm = await renderProject(options(file, state), lowMemory);
    assert.deepEqual(calls, [], 'an unchanged project renders nothing');
    assert.deepEqual(warm.reused, {units: 3, frames: 80});
    assert.equal(warm.concurrency, null);
    assert.equal(warm.film, 'unchanged', 'the same film is not joined again');
    fs.appendFileSync(out, 'x');
    assert.equal((await run()).film, 'joined', 'a film changed on disk is joined again');
    assert.deepEqual(calls, []);
    assert.deepEqual(md5(out, 'v'), first);

    editProject(file, (p) => (p.scenes[3] = {...p.scenes[3], props: {title: 'D2'}} as never));
    calls.length = 0;
    const edited = await run();
    assert.deepEqual(calls, [[60, 80]]);
    assert.match(edited.units[2]?.reason ?? '', /scene content changed/);
    assert.equal(edited.film, 'joined');

    spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:size=320x180', '-frames:v', '1', path.join(dir, 'public', 'pic.png')]);
    calls.length = 0;
    const asset = await run();
    assert.deepEqual(calls, [[20, 60]]);
    assert.match(asset.units[1]?.reason ?? '', /an asset it uses changed/);

    const finalBytes = fs.readFileSync(out);
    calls.length = 0;
    const draft = await run({profile: 'draft'});
    assert.equal(calls.length, 3, 'draft never reuses final units');
    assert.equal(draft.output, path.join(dir, 'out', 'pipeline-test.draft.mp4'));
    assert.equal(draft.size, '160x90');
    assert.deepEqual(fs.readFileSync(out), finalBytes, 'the final film is untouched by a draft');
    calls.length = 0;
    await run();
    assert.deepEqual(calls, [], 'final units are still cached after a draft');
  });

  test('a segmented render equals the whole composition rendered at once', async () => {
    const dir = tmpDir();
    const file = makeProject(dir);
    const seg = await renderProject(options(file, tmpDir(), {noCache: true}), fakeDeps({calls: []}));
    const work = tmpDir();
    const whole = path.join(work, 'whole.mov');
    await proresFrames({start: 0, end: 80, width: 320, height: 180, fps: 30, output: whole});
    const ref = path.join(work, 'ref.mp4');
    await joinUnits({
      units: [whole],
      workDir: work,
      fps: 30,
      totalFrames: 80,
      width: 320,
      height: 180,
      sounds: [{file: path.join(dir, 'media', 'tone.wav'), startFrame: 10, endFrame: 80, trimStartFrames: 0, gain: 1, fadeInFrames: 0, fadeOutFrames: 10}],
      preset: 'medium',
      crf: 18,
      output: ref,
    });
    assert.deepEqual(md5(seg.output, 'v'), md5(ref, 'v'), 'decoded video frames are identical');
    assert.deepEqual(md5(seg.output, 'a'), md5(ref, 'a'), 'decoded sound is identical');
  });

  test('the sound starts on its frame', async () => {
    const dir = tmpDir();
    const s = await renderProject(options(makeProject(dir), tmpDir(), {noCache: true}), fakeDeps({calls: []}));
    const r = spawnSync('ffmpeg', ['-v', 'info', '-nostats', '-i', s.output, '-map', '0:a', '-af', 'silencedetect=n=-60dB:d=0.05', '-f', 'null', '-'], {
      encoding: 'utf8',
    });
    const end = Number(/silence_end: ([\d.]+)/.exec(r.stderr)?.[1]);
    // Frame 10 at 30 fps is 0.3333 s; allow a few samples of AAC decoder rounding.
    assert.ok(Math.abs(end - 10 / 30) < 0.003, `sound starts at ${end}s`);
  });

  test('a damaged cache entry is not used: it is quarantined and the unit is rendered again', async () => {
    const dir = tmpDir();
    const state = tmpDir();
    const file = makeProject(dir);
    await renderProject(options(file, state), fakeDeps({calls: []}));
    const root = path.join(state, 'cache', 'v1');
    const victim = fs.readdirSync(root).sort()[0] ?? '';
    const art = path.join(root, victim, 'artifact.mov');
    fs.chmodSync(art, 0o644);
    fs.appendFileSync(art, 'x');
    const calls: [number, number][] = [];
    const o = options(file, state);
    const s = await renderProject(o, fakeDeps({calls}));
    assert.equal(calls.length, 1);
    assert.match(s.units.find((u) => u.action === 'rendered')?.reason ?? '', /quarantined: artifact damaged/);
    assert.equal(fs.readdirSync(path.join(state, 'cache', 'quarantine')).length, 1);
    assert.equal(frames(s.output), 80);
  });

  test('a failed unit leaves the old film alone; resume renders only what is missing', async () => {
    const dir = tmpDir();
    const state = tmpDir();
    const file = makeProject(dir);
    const out = path.join(dir, 'out', 'pipeline-test.mp4');
    fs.mkdirSync(path.dirname(out));
    fs.writeFileSync(out, 'the previous film');
    let runId = '';
    await assert.rejects(renderProject(options(file, state, {noCache: true}), fakeDeps({calls: [], failAt: 20})), (e: unknown) => {
      assert.ok(e instanceof ToolError);
      assert.match(e.message, /b\+c \(frames 20–59\) failed to render: simulated renderer failure/);
      runId = /--resume (\S+)/.exec(e.hint ?? '')?.[1] ?? '';
      return true;
    });
    assert.equal(fs.readFileSync(out, 'utf8'), 'the previous film');
    const cp = readCheckpoint(runDir(state, runId));
    assert.deepEqual(
      cp.units.map((u) => u.status),
      ['complete', 'failed', 'pending'],
    );
    assert.ok(!fs.readdirSync(path.join(runDir(state, runId), 'units')).some((f) => f.includes('partial')));

    const calls: [number, number][] = [];
    const s = await renderProject(options(file, state, {noCache: true, resume: runId}), fakeDeps({calls}));
    assert.deepEqual(calls, [
      [20, 60],
      [60, 80],
    ]);
    assert.equal(s.runId, runId);
    assert.equal(s.units[0]?.action, 'reused (earlier run)');
    assert.equal(frames(out), 80);
    await assert.rejects(renderProject(options(file, state, {resume: runId}), fakeDeps({calls})), /already finished/);
  });

  test('resume renders again a finished unit whose file is gone', async () => {
    const dir = tmpDir();
    const state = tmpDir();
    const file = makeProject(dir);
    await assert.rejects(renderProject(options(file, state, {noCache: true}), fakeDeps({calls: [], failAt: 60})));
    const [runId = ''] = fs.readdirSync(path.join(state, 'runs'));
    const units = path.join(runDir(state, runId), 'units');
    fs.rmSync(path.join(units, fs.readdirSync(units).find((f) => f.includes('-a.mov')) ?? 'missing'));
    const calls: [number, number][] = [];
    const o = options(file, state, {noCache: true, resume: runId});
    const s = await renderProject(o, fakeDeps({calls}));
    assert.deepEqual(calls, [
      [0, 20],
      [60, 80],
    ]);
    assert.match(o.log.join('\n'), /a: the earlier run's copy is not usable \(file missing\)/);
    assert.equal(frames(s.output), 80);
  });

  test('a failed join keeps the old film; resume joins again without rendering', async () => {
    const dir = tmpDir();
    const state = tmpDir();
    const file = makeProject(dir);
    const out = path.join(dir, 'out', 'pipeline-test.mp4');
    fs.mkdirSync(path.dirname(out));
    fs.writeFileSync(out, 'the previous film');
    const failing = {
      ...fakeDeps({calls: []}),
      join: async () => {
        throw new ToolError('Joining the film failed: ffmpeg exited with status 1');
      },
    };
    await assert.rejects(renderProject(options(file, state), failing), /Joining the film failed/);
    assert.equal(fs.readFileSync(out, 'utf8'), 'the previous film');
    const [runId = ''] = fs.readdirSync(path.join(state, 'runs'));
    const cp = readCheckpoint(runDir(state, runId));
    assert.equal(cp.assembly.status, 'failed');
    assert.equal(cp.finished, false);
    const calls: [number, number][] = [];
    const s = await renderProject(options(file, state, {resume: runId}), fakeDeps({calls}));
    assert.deepEqual(calls, []);
    assert.equal(frames(s.output), 80);
  });

  test('a crash that looks like running out of memory is retried once, with half the tabs', async () => {
    const dir = tmpDir();
    const calls: [number, number][] = [];
    const concurrency: number[] = [];
    const s = await renderProject(
      options(makeProject(dir), tmpDir(), {noCache: true, engine: resolveEngine({env: {ODK_ACCELERATION: 'cpu', CONCURRENCY: '4'}})}),
      fakeDeps({calls, concurrency, crashOnceAt: 20}),
    );
    assert.deepEqual(concurrency, [4, 4, 2, 2]);
    assert.equal(s.retries.length, 1);
    assert.match(s.retries[0] ?? '', /Page crashed.*concurrency 2 instead of 4/);
    await assert.rejects(
      renderProject(
        options(makeProject(tmpDir()), tmpDir(), {noCache: true, engine: resolveEngine({env: {ODK_ACCELERATION: 'cpu', CONCURRENCY: '4'}})}),
        fakeDeps({calls: [], failAt: 20}),
      ),
      /simulated renderer failure/,
    );
  });

  test('an asset edited during the render stops it before anything wrong is stored or published', async () => {
    const dir = tmpDir();
    const state = tmpDir();
    const file = makeProject(dir);
    const base = fakeDeps({calls: []});
    // The picture changes after it was hashed and before the renderer bundles public/.
    const picture = {
      ...base,
      openRenderer: async (x: Parameters<typeof base.openRenderer>[0]) => {
        spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=blue:size=320x180', '-frames:v', '1', path.join(dir, 'public', 'pic.png')]);
        return base.openRenderer(x);
      },
    };
    await assert.rejects(renderProject(options(file, state), picture), /public\/pic\.png changed during the render \(before the first unit\)/);
    assert.ok(!fs.existsSync(path.join(state, 'cache', 'v1')) || fs.readdirSync(path.join(state, 'cache', 'v1')).length === 0, 'nothing cached');
    assert.ok(!fs.existsSync(path.join(dir, 'out', 'pipeline-test.mp4')), 'nothing published');

    // The music changes while the film is joined: the run is not recorded as finished, and nothing claims the film.
    const music = {
      ...base,
      join: async (o: Parameters<typeof base.join>[0]) => {
        const r = await base.join(o);
        makeMedia(path.join(dir, 'media', 'tone.wav'), 'silence', {seconds: 4});
        return r;
      },
    };
    await assert.rejects(renderProject(options(file, state), music), /media\/tone\.wav changed during the render \(while joining\)/);
    const runs = fs.readdirSync(path.join(state, 'runs')).sort();
    assert.equal(readCheckpoint(runDir(state, runs.at(-1) ?? '')).finished, false);
    assert.ok(!fs.existsSync(path.join(state, 'projects', 'pipeline-test', 'last-film-final.json')));
  });

  test('two renders of one project and profile cannot run at once', async () => {
    const dir = tmpDir();
    const state = tmpDir();
    const file = makeProject(dir);
    const marker = path.join(dir, 'hanging');
    const {child, done} = runChild([file, state, '--hang-at', '0', '--marker', marker]);
    await waitFor(marker);
    await assert.rejects(renderProject(options(file, state), fakeDeps({calls: []})), /rendering pipeline-test \(final\)/);
    // Another profile may run meanwhile.
    const draft = await renderProject(options(file, state, {profile: 'draft'}), fakeDeps({calls: []}));
    assert.equal(draft.rendered.units, 3);
    child.kill('SIGINT');
    assert.equal((await done).code, 130);
  });

  test('resume is refused when the inputs changed, and says which', async () => {
    const dir = tmpDir();
    const state = tmpDir();
    const file = makeProject(dir);
    await assert.rejects(renderProject(options(file, state), fakeDeps({calls: [], failAt: 60})));
    editProject(file, (p) => (p.scenes[0] = {...p.scenes[0], props: {title: 'changed'}} as never));
    await assert.rejects(renderProject(options(file, state, {resume: 'latest'}), fakeDeps({calls: []})), /inputs have changed since \(project\)/);
    await assert.rejects(renderProject(options(file, tmpDir(), {resume: 'latest'}), fakeDeps({calls: []})), /no unfinished run/);
  });

  const runChild = (args: string[]) => {
    const child = spawn(process.execPath, [path.join(ROOT, 'tests/integration/fixtures/run-project.ts'), ...args], {stdio: ['ignore', 'pipe', 'pipe']});
    // A failed assertion must not leave a waiting render behind.
    onTestFinished(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    });
    let out = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => {
      out += d;
    });
    child.stderr.setEncoding('utf8').on('data', (d: string) => {
      out += d;
    });
    const done = new Promise<{code: number | null; signal: NodeJS.Signals | null; out: string}>((resolve) =>
      child.on('close', (code, signal) => resolve({code, signal, out})),
    );
    return {child, done};
  };
  const waitFor = async (file: string) => {
    for (let i = 0; i < 600 && !fs.existsSync(file); i++) await new Promise((r) => setTimeout(r, 50));
    assert.ok(fs.existsSync(file), `${file} never appeared`);
  };

  test('Ctrl+C cancels the unit, records it, cleans up and exits 130; the run resumes', async () => {
    const dir = tmpDir();
    const state = tmpDir();
    const file = makeProject(dir);
    const marker = path.join(dir, 'hanging');
    const {child, done} = runChild([file, state, '--hang-at', '20', '--marker', marker]);
    await waitFor(marker);
    child.kill('SIGINT');
    const r = await done;
    assert.equal(r.code, 130, r.out);
    assert.match(r.out, /Interrupted \(SIGINT\)[\s\S]*--resume \S+/);
    const runId = /--resume (\S+)/.exec(r.out)?.[1] ?? '';
    const cp = readCheckpoint(runDir(state, runId));
    assert.deepEqual(
      cp.units.map((u) => u.status),
      ['complete', 'cancelled', 'pending'],
    );
    assert.deepEqual(
      fs.readdirSync(path.join(runDir(state, runId), 'units')).filter((f) => f.startsWith('.')),
      [],
      'no partial unit left',
    );
    assert.ok(!fs.existsSync(path.join(runDir(state, runId), 'lock')), 'the run lock is released');

    const again = runChild([file, state, '--resume', runId]);
    const r2 = await again.done;
    assert.equal(r2.code, 0, r2.out);
    assert.deepEqual(JSON.parse(r2.out).rendered, {units: 2, frames: 60});
  });

  test('after a hard kill, the stale lock and partial unit are cleaned and the run resumes', async () => {
    const dir = tmpDir();
    const state = tmpDir();
    const file = makeProject(dir);
    const marker = path.join(dir, 'hanging');
    const {child, done} = runChild([file, state, '--hang-at', '60', '--marker', marker]);
    await waitFor(marker);
    child.kill('SIGKILL');
    const r = await done;
    assert.equal(r.signal, 'SIGKILL', JSON.stringify(r));
    const runs = fs.readdirSync(path.join(state, 'runs'));
    assert.equal(runs.length, 1);
    const runId = runs[0] ?? '';
    const rd = runDir(state, runId);
    assert.ok(fs.existsSync(path.join(rd, 'lock')), 'the dead process left its lock');
    assert.equal(readCheckpoint(rd).units[2]?.status, 'running');

    const again = runChild([file, state, '--resume', runId]);
    const r2 = await again.done;
    assert.equal(r2.code, 0, r2.out);
    const res = JSON.parse(r2.out);
    assert.deepEqual(res.rendered, {units: 1, frames: 20});
    assert.deepEqual(res.reused, {units: 2, frames: 60});
    assert.equal(frames(res.output), 80);
  });
});
