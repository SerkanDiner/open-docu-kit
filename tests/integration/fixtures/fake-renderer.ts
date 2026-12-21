// A stand-in for the Remotion renderer in pipeline tests: it writes real ProRes files with FFmpeg's test
// pattern, whose picture shows the global frame number, so a unit drawn from the wrong frames is caught.
// It proves the pipeline (planning, cache, checkpoint, joining); it says nothing about Remotion itself,
// which the smoke test and docs/phase-2-implementation-report.md cover.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {isCpuGl, resolveEngine} from '../../../src/config/engine.ts';
import {renderSettings} from '../../../src/config/env.ts';
import type {EncoderChoice} from '../../../src/ffmpeg/encoders.ts';
import {DEFAULT_DEPS, type Events, type PipelineDeps, type RenderOptions} from '../../../src/pipeline/render-project.ts';
import {scaledSize} from '../../../src/project/profile.ts';
import type {BrowserChoice} from '../../../src/renderer/browsers.ts';
import {BrowserStartError} from '../../../src/renderer/project.ts';
import {makeMedia} from '../../helpers.ts';

export type FakeOptions = {
  calls: [number, number][];
  /** Throw for the unit starting at this frame. */
  failAt?: number;
  /** Throw "Page crashed!" once for the unit starting at this frame, when rendered with more than one tab. */
  crashOnceAt?: number;
  /** Concurrency of every renderUnit call, in order. */
  concurrency?: number[];
  /** Wait (until cancelled) in the unit starting at this frame, after writing `marker`. */
  hangAt?: number;
  marker?: string;
  /**
   * The simulated graphics card: "works" (default), "software" (WebGL falls back to SwiftShader), "start-fails"
   * (the browser does not start with a GPU back end).
   */
  gpu?: 'works' | 'software' | 'start-fails';
  /** Throw a lost GPU context in the unit starting at this frame, when drawn with a GPU back end. */
  gpuCrashAt?: number;
  /** The GL back end of every browser opened, in order. */
  opened?: string[];
  /** The GL back end of every renderUnit call, in order. */
  drawnWith?: string[];
  /** Simulate a working hardware encoder (h264_videotoolbox); joining with it fails when "fails". */
  hardwareEncoder?: 'none' | 'works' | 'fails';
  /** The encoder of every join, in order. */
  joins?: string[];
};

/** The browser used in pipeline tests: Remotion's own (nothing is started). */
export const REMOTION_BROWSER: BrowserChoice = {source: 'remotion', executable: null, chromeMode: 'headless-shell', version: null, warnings: []};

/** Writes frames [start, end) of the test pattern as ProRes 422 HQ. Rejects if aborted or FFmpeg fails. */
export function proresFrames(o: {start: number; end: number; width: number; height: number; fps: number; output: string; signal?: AbortSignal}): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = [
      '-v', 'error', '-y', '-nostdin',
      '-f', 'lavfi', '-i', `testsrc2=size=${o.width}x${o.height}:rate=${o.fps}`,
      '-vf', `trim=start_frame=${o.start}:end_frame=${o.end},setpts=PTS-STARTPTS`,
      '-frames:v', String(o.end - o.start),
      '-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le', '-an', '-f', 'mov', o.output,
    ]; // biome-ignore format: one FFmpeg option per pair
    const c = spawn('ffmpeg', args, {stdio: ['ignore', 'ignore', 'pipe'], signal: o.signal});
    let err = '';
    c.stderr.setEncoding('utf8').on('data', (d: string) => {
      err += d;
    });
    c.on('error', reject);
    c.on('close', (code, sig) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code ?? sig}: ${err.slice(-300)}`))));
  });
}

export function fakeDeps(f: FakeOptions): PipelineDeps {
  return {
    ...DEFAULT_DEPS,
    identity: () => ({digest: 'fake-renderer-1', summary: 'test pattern (FFmpeg testsrc2)'}),
    systemInfo: () => ({
      platform: 'test',
      cpus: 4,
      cgroupCpus: null,
      totalMemory: 16 * 1024 ** 3,
      availableMemory: 8 * 1024 ** 3,
      memorySource: 'test',
      cgroupMemoryLimit: null,
      cgroupMemoryUsed: null,
    }),
    chooseEncoder: (o): EncoderChoice => {
      const hw = f.hardwareEncoder ?? 'none';
      if (o.explicit === 'libx264' || (!o.explicit && o.mode === 'cpu')) return {encoder: 'libx264', reason: 'CPU encoding', tests: []};
      if (hw !== 'none')
        return {encoder: 'h264_videotoolbox', reason: 'simulated hardware encoder', tests: [{encoder: 'h264_videotoolbox', ok: true, problem: null, ms: 1}]};
      const tests = [{encoder: 'h264_videotoolbox' as const, ok: false, problem: 'simulated: no hardware', ms: 1}];
      if (o.explicit || o.mode === 'gpu') throw new Error(`${o.asked} needs a hardware H.264 encoder, but none works here`);
      return {encoder: 'libx264', reason: 'no hardware encoder works here', tests};
    },
    join: async (o) => {
      f.joins?.push(o.encoder ?? 'libx264');
      if (o.encoder === 'h264_videotoolbox' && f.hardwareEncoder === 'fails') throw new Error('simulated: the hardware encoder failed on the film');
      // The simulated hardware encode is a real libx264 encode: what is tested is the choice, not the encoder.
      return DEFAULT_DEPS.join({...o, encoder: 'libx264'});
    },
    openRenderer: async ({loaded, profile, gl}) => {
      const t = loaded.timeline;
      const size = scaledSize(t.width, t.height, profile);
      if (!size) throw new Error('odd size');
      f.opened?.push(gl);
      const gpuGl = !isCpuGl(gl);
      if (gpuGl && f.gpu === 'start-fails') throw new BrowserStartError(`Starting the browser (gl=${gl}) took longer than 60 s.`);
      const software = !gpuGl || f.gpu === 'software';
      const ctl = new AbortController();
      return {
        bundleMs: 0,
        backend: {gl, gpu: !software, renderer: software ? 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))' : 'ANGLE (Test GPU)'},
        async renderUnit(u) {
          f.calls.push([u.startFrame, u.endFrame]);
          f.concurrency?.push(u.concurrency);
          f.drawnWith?.push(gl);
          if (f.gpuCrashAt === u.startFrame && !software) throw new Error('Error: WebGL: CONTEXT_LOST_WEBGL: the GPU process crashed');
          if (f.failAt === u.startFrame) throw new Error('simulated renderer failure');
          if (f.crashOnceAt === u.startFrame && u.concurrency > 1) {
            f.crashOnceAt = undefined;
            throw new Error('Error: Page crashed!');
          }
          if (f.hangAt === u.startFrame) {
            fs.writeFileSync(u.output, 'half a unit');
            if (f.marker) fs.writeFileSync(f.marker, String(process.pid));
            // Like a real render, the wait keeps the process alive (a browser connection would).
            const alive = setInterval(() => undefined, 1000);
            await new Promise((_, reject) =>
              ctl.signal.addEventListener(
                'abort',
                () => {
                  clearInterval(alive);
                  reject(new Error('cancelled'));
                },
                {once: true},
              ),
            );
          }
          await proresFrames({start: u.startFrame, end: u.endFrame, ...size, fps: t.fps, output: u.output, signal: ctl.signal});
        },
        cancel: () => ctl.abort(),
        close: async () => undefined,
      };
    },
  };
}

/** A small project: 4 scenes, 80 frames at 320x180, an overlay joining two scenes, a picture and a tone. */
export function makeProject(dir: string): string {
  makeMedia(path.join(dir, 'public', 'pic.png'), 'image', {size: '320x180'});
  makeMedia(path.join(dir, 'media', 'tone.wav'), 'tone', {seconds: 4});
  const project = {
    schemaVersion: 1,
    id: 'pipeline-test',
    video: {width: 320, height: 180, fps: 30},
    assets: {pic: {path: 'public/pic.png', kind: 'image'}, tone: {path: 'media/tone.wav', kind: 'audio'}},
    scenes: [
      {id: 'a', type: 'title', durationFrames: 20, props: {title: 'A'}},
      {id: 'b', type: 'image-caption', durationFrames: 25, props: {assetId: 'pic'}},
      {id: 'c', type: 'stat', durationFrames: 15, props: {value: 3, label: 'c'}},
      {id: 'd', type: 'title', durationFrames: 20, props: {title: 'D'}},
    ],
    overlays: [{id: 'o', type: 'text', startFrame: 30, durationFrames: 20, props: {text: 'over b and c'}}],
    audio: [{id: 'bed', assetId: 'tone', startFrame: 10, fadeOutFrames: 10}],
  };
  const file = path.join(dir, 'project.json');
  fs.writeFileSync(file, `${JSON.stringify(project, null, 2)}\n`);
  return file;
}

export function options(file: string, stateDir: string, o: Partial<RenderOptions> = {}): RenderOptions & {log: string[]} {
  const log: string[] = [];
  const events: Events = {log: (l) => log.push(l), warn: (l) => log.push(`warning: ${l}`)};
  return {
    file,
    profile: 'final',
    allowPlaceholders: false,
    render: renderSettings({}),
    // CPU rendering and encoding unless a test asks otherwise, as before acceleration existed.
    engine: resolveEngine({env: {ODK_ACCELERATION: 'cpu'}}),
    browser: REMOTION_BROWSER,
    project: {stateDir, cacheMaxBytes: 10 * 1024 ** 3, errors: []},
    events,
    noCache: false,
    resume: null,
    log,
    ...o,
  };
}
