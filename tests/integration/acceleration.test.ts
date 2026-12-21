// GPU-first rendering and CPU fallback through the real pipeline, with a simulated graphics card and
// encoder (fixtures/fake-renderer.ts) and real FFmpeg: a working GPU, none, one that fails to start or
// crashes mid-film, explicit modes, mixed back ends, the cache after a fallback, encoder fallback,
// resume across modes and awkward paths. Mocks prove the decisions, not any real hardware.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {describe, test} from 'vitest';
import {readCheckpoint, runDir} from '../../src/checkpoint/run-state.ts';
import {resolveEngine} from '../../src/config/engine.ts';
import {ToolError} from '../../src/core/errors.ts';
import {probe} from '../../src/ffmpeg/probe.ts';
import {renderStage} from '../../src/pipeline/acceleration.ts';
import {renderProject} from '../../src/pipeline/render-project.ts';
import {ffmpegSkip, tmpDir} from '../helpers.ts';
import {type FakeOptions, fakeDeps, makeProject, options} from './fixtures/fake-renderer.ts';

const engine = (env: Record<string, string>) => resolveEngine({env});
const AUTO = engine({});
const GPU_GL = renderStage('auto', AUTO).gpuGl;
const CPU_GL = renderStage('auto', AUTO).cpuGl;
const ALL = [
  [0, 20],
  [20, 60],
  [60, 80],
];

/** A project and state folder, and a render with the given engine and simulated hardware. */
function setup(prefix = 'docu-accel-') {
  const dir = tmpDir(prefix);
  const state = tmpDir(prefix);
  const file = makeProject(dir);
  const render = (env: Record<string, string>, f: Omit<FakeOptions, 'calls'> & {calls?: [number, number][]} = {}, extra = {}) => {
    const fake = {calls: [], opened: [], drawnWith: [], joins: [], ...f};
    const o = options(file, state, {engine: engine(env), ...extra});
    return {fake, o, run: () => renderProject(o, fakeDeps(fake))};
  };
  return {dir, state, file, render};
}

const videoFrames = (file: string) => Number(probe(file).streams?.find((s) => s.codec_type === 'video')?.nb_frames);

describe.skipIf(ffmpegSkip)('GPU-first rendering', () => {
  test('auto with a working GPU draws everything on it, without fallback', async () => {
    const {render} = setup();
    const r = render({}, {gpu: 'works', hardwareEncoder: 'works'});
    const s = await r.run();
    assert.deepEqual(r.fake.opened, [GPU_GL]);
    assert.deepEqual(r.fake.calls, ALL);
    assert.deepEqual(s.acceleration.render.drawnWith, {[GPU_GL]: 80});
    assert.equal(s.acceleration.render.renderer, 'ANGLE (Test GPU)');
    assert.deepEqual(s.acceleration.fallbacks, []);
    assert.deepEqual(
      readCheckpoint(runDir(r.o.project.stateDir, s.runId))?.units.map((u) => u.gl),
      [GPU_GL, GPU_GL, GPU_GL],
    );
  });

  test('auto without a GPU (software WebGL) falls back to the CPU and says why', async () => {
    const {render} = setup();
    const r = render({}, {gpu: 'software'});
    const s = await r.run();
    assert.deepEqual(r.fake.opened, [GPU_GL, CPU_GL]);
    assert.deepEqual(r.fake.drawnWith, [CPU_GL, CPU_GL, CPU_GL], 'nothing is drawn by a software "GPU" back end');
    assert.deepEqual(s.acceleration.render.drawnWith, {[CPU_GL]: 80});
    assert.match(s.acceleration.fallbacks.join('\n'), /No GPU for the browser here \(WebGL reports "ANGLE \(Google, Vulkan 1\.3\.0 \(SwiftShader/);
    assert.ok(
      r.o.log.some((l) => /No GPU for the browser here/.test(l)),
      'the fallback is logged as it happens',
    );
  });

  test('auto with a browser that does not start on the GPU falls back to the CPU', async () => {
    const {render} = setup();
    const r = render({}, {gpu: 'start-fails'});
    const s = await r.run();
    assert.deepEqual(r.fake.opened, [GPU_GL, CPU_GL]);
    assert.match(
      s.acceleration.fallbacks.join(),
      new RegExp(`GPU rendering \\(gl=${GPU_GL}\\) did not start, so the CPU draws instead \\(gl=${CPU_GL}\\): Starting the browser`),
    );
  });

  test('gpu mode never falls back: no GPU, no start, or a crash is an error with a hint', async () => {
    for (const gpu of ['software', 'start-fails'] as const) {
      const {render} = setup();
      const r = render({ODK_ACCELERATION: 'gpu', ODK_ENCODE_ACCELERATION: 'cpu'}, {gpu});
      await assert.rejects(r.run(), (e: unknown) => {
        assert.ok(e instanceof ToolError);
        assert.match(
          e.message,
          gpu === 'software' ? /ODK_ACCELERATION gpu: the browser has no GPU here/ : /ODK_ACCELERATION gpu: GPU rendering is not available/,
        );
        assert.match(e.hint ?? '', /--acceleration auto/);
        return true;
      });
      assert.deepEqual(r.fake.opened, [GPU_GL], 'no CPU browser is started');
      assert.deepEqual(r.fake.calls, []);
    }
    const {render} = setup();
    const r = render({ODK_RENDER_ACCELERATION: 'gpu'}, {gpu: 'works', gpuCrashAt: 20});
    await assert.rejects(r.run(), /b\+c: GPU rendering failed \(ODK_RENDER_ACCELERATION gpu does not fall back to the CPU\): .*CONTEXT_LOST_WEBGL/);
    assert.deepEqual(r.fake.opened, [GPU_GL]);
  });

  test('cpu mode never starts a GPU back end', async () => {
    const {render} = setup();
    const r = render({ODK_ACCELERATION: 'cpu'}, {gpu: 'works'});
    const s = await r.run();
    assert.deepEqual(r.fake.opened, [CPU_GL]);
    assert.deepEqual(s.acceleration.render.drawnWith, {[CPU_GL]: 80});
  });

  test('a GPU crash mid-film keeps the finished units and draws the rest on the CPU (mixed back ends)', async () => {
    const {render} = setup();
    const r = render({}, {gpu: 'works', gpuCrashAt: 20, hardwareEncoder: 'works'});
    const s = await r.run();
    assert.deepEqual(r.fake.opened, [GPU_GL, CPU_GL]);
    assert.deepEqual(r.fake.calls, [[0, 20], [20, 60], [20, 60], [60, 80]], 'unit a is not drawn again'); // biome-ignore format: pairs
    assert.deepEqual(r.fake.drawnWith, [GPU_GL, GPU_GL, CPU_GL, CPU_GL]);
    assert.deepEqual(s.acceleration.render.drawnWith, {[GPU_GL]: 20, [CPU_GL]: 60});
    assert.match(
      s.acceleration.fallbacks.join(),
      /b\+c: GPU rendering failed \(.*CONTEXT_LOST_WEBGL.*\), so this and the remaining units are drawn on the CPU/,
    );
    assert.equal(videoFrames(s.output), 80, 'the film of mixed back ends is whole');
    assert.equal(s.acceleration.fallbacks.length, 1, 'the GPU is given up once per run');
  });

  test('a scene error is not taken for a GPU failure: no fallback, no retry', async () => {
    const {render} = setup();
    const r = render({}, {gpu: 'works', failAt: 20});
    await assert.rejects(r.run(), /b\+c \(frames 20–59\) failed to render: simulated renderer failure/);
    assert.deepEqual(r.fake.opened, [GPU_GL]);
    assert.deepEqual(r.fake.calls, [[0, 20], [20, 60]]); // biome-ignore format: pairs
  });

  test('the cache keeps GPU and CPU drawings apart and reuses what each mode accepts', async () => {
    const {render} = setup();
    // 1. No GPU: the CPU draws, and its units are cached.
    await render({}, {gpu: 'software'}).run();
    // 2. auto, now with a GPU: the CPU's drawings are accepted, nothing is rendered or started.
    const again = render({}, {gpu: 'works'});
    const s2 = await again.run();
    assert.deepEqual([again.fake.calls, again.fake.opened], [[], []]);
    assert.deepEqual(s2.reused, {units: 3, frames: 80});
    assert.deepEqual(s2.acceleration.render.drawnWith, {[CPU_GL]: 80});
    assert.equal(s2.film, 'unchanged');
    // 3. gpu mode does not accept them: it draws on the GPU, and the film made of other drawings is joined again.
    const gpu = render({ODK_RENDER_ACCELERATION: 'gpu'}, {gpu: 'works'});
    const s3 = await gpu.run();
    assert.deepEqual(gpu.fake.calls, ALL);
    assert.deepEqual(s3.acceleration.render.drawnWith, {[GPU_GL]: 80});
    assert.equal(s3.film, 'joined');
    // 4. auto prefers the GPU's drawings now; cpu mode still has its own.
    const s4 = await render({}, {gpu: 'software'}).run();
    assert.deepEqual(s4.acceleration.render.drawnWith, {[GPU_GL]: 80});
    const cpu = render({ODK_ACCELERATION: 'cpu'});
    const s5 = await cpu.run();
    assert.deepEqual([cpu.fake.calls, s5.acceleration.render.drawnWith], [[], {[CPU_GL]: 80}]);
  });

  test('resume in another mode draws again only the units that mode does not accept', async () => {
    const {render, state} = setup();
    const first = render({}, {gpu: 'works', failAt: 60});
    let runId = '';
    await assert.rejects(first.run(), (e: unknown) => {
      runId = /--resume (\S+)/.exec((e as ToolError).hint ?? '')?.[1] ?? '';
      return true;
    });
    assert.ok(runId);
    const cpu = render({ODK_ACCELERATION: 'cpu'}, {}, {noCache: true, resume: runId});
    const s = await cpu.run();
    assert.equal(s.runId, runId);
    assert.deepEqual(cpu.fake.calls, ALL, 'the GPU drawings of the failed run are not taken by cpu mode');
    assert.ok(
      cpu.o.log.some((l) =>
        new RegExp(`a: the earlier run's copy is not usable \\(it was drawn with gl=${GPU_GL}, which ODK_ACCELERATION cpu does not accept\\)`).test(l),
      ),
    );
    // In auto, GPU and CPU drawings of an earlier run are both fine.
    const second = render({}, {gpu: 'works', failAt: 60});
    await assert.rejects(second.run());
    const latest = render({}, {gpu: 'software'}, {noCache: true, resume: 'latest'});
    const s2 = await latest.run();
    assert.deepEqual(latest.fake.calls, [[60, 80]]);
    assert.deepEqual(s2.acceleration.render.drawnWith, {[GPU_GL]: 60, [CPU_GL]: 20});
    assert.ok(fs.existsSync(path.join(state, 'runs')));
  });
});

describe.skipIf(ffmpegSkip)('hardware encoding', () => {
  test('auto encodes with a working hardware encoder; an unchanged film is not encoded again', async () => {
    const {render} = setup();
    const r = render({ODK_RENDER_ACCELERATION: 'cpu'}, {hardwareEncoder: 'works'});
    const s = await r.run();
    assert.deepEqual(r.fake.joins, ['h264_videotoolbox']);
    assert.equal(s.acceleration.encode.encoder, 'h264_videotoolbox');
    const warm = render({ODK_RENDER_ACCELERATION: 'cpu'}, {hardwareEncoder: 'works'});
    const s2 = await warm.run();
    assert.deepEqual([warm.fake.joins, s2.film, s2.acceleration.encode.encoder], [[], 'unchanged', 'h264_videotoolbox']);
    // CPU encoding was asked for: the hardware-encoded film is not what was asked, so it is joined again.
    const cpu = render({ODK_ACCELERATION: 'cpu'}, {hardwareEncoder: 'works'});
    const s3 = await cpu.run();
    assert.deepEqual([cpu.fake.joins, s3.film], [['libx264'], 'joined']);
  });

  test('auto without a hardware encoder uses libx264 and records why', async () => {
    const {render} = setup();
    const r = render({ODK_RENDER_ACCELERATION: 'cpu'}, {hardwareEncoder: 'none'});
    const s = await r.run();
    assert.deepEqual(r.fake.joins, ['libx264']);
    assert.match(s.acceleration.fallbacks.join(), /Encoding on the CPU: no hardware encoder works here/);
    assert.ok(r.o.log.some((l) => /Encoder h264_videotoolbox not used: simulated: no hardware/.test(l)));
  });

  test('a hardware encoder failing on the film: auto encodes again on the CPU once; a named encoder fails', async () => {
    const {render} = setup();
    const r = render({ODK_RENDER_ACCELERATION: 'cpu'}, {hardwareEncoder: 'fails'});
    const s = await r.run();
    assert.deepEqual(r.fake.joins, ['h264_videotoolbox', 'libx264']);
    assert.equal(s.acceleration.encode.encoder, 'libx264');
    assert.match(s.acceleration.fallbacks.join(), /Encoding with h264_videotoolbox failed, so the film is encoded again on the CPU/);
    assert.equal(videoFrames(s.output), 80);
    const named = setup().render({ODK_RENDER_ACCELERATION: 'cpu', ODK_ENCODER: 'h264_videotoolbox'}, {hardwareEncoder: 'fails'});
    await assert.rejects(named.run(), /the hardware encoder failed on the film/);
    assert.deepEqual(named.fake.joins, ['h264_videotoolbox']);
  });

  test('a required hardware encoder that is missing stops the run before anything is rendered', async () => {
    const {render} = setup();
    const r = render({ODK_RENDER_ACCELERATION: 'cpu', ODK_ENCODE_ACCELERATION: 'gpu'}, {hardwareEncoder: 'none'});
    await assert.rejects(r.run(), /ODK_ENCODE_ACCELERATION gpu needs a hardware H\.264 encoder/);
    assert.deepEqual([r.fake.calls, r.fake.opened, r.fake.joins], [[], [], []]);
  });
});

describe.skipIf(ffmpegSkip)('paths', () => {
  test('a project and state folder with spaces and non-ASCII letters render and are reused', async () => {
    const {render, dir} = setup('docu proje ğüşİ 目录 ');
    const r = render({}, {gpu: 'software', hardwareEncoder: 'fails'});
    const s = await r.run();
    assert.equal(s.output, path.join(dir, 'out', 'pipeline-test.mp4'));
    assert.equal(videoFrames(s.output), 80);
    const again = render({}, {gpu: 'works'});
    const s2 = await again.run();
    assert.deepEqual([again.fake.calls, s2.film], [[], 'unchanged']);
  });
});
