// A stand-in for the Remotion renderer in pipeline tests: it writes real ProRes files with FFmpeg's test
// pattern, whose picture shows the global frame number, so a unit drawn from the wrong frames is caught.
// It proves the pipeline (planning, cache, checkpoint, joining); it says nothing about Remotion itself,
// which the smoke test and docs/phase-2-implementation-report.md cover.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {renderSettings} from '../../../src/config/env.ts';
import {DEFAULT_DEPS, type Events, type PipelineDeps, type RenderOptions} from '../../../src/pipeline/render-project.ts';
import {scaledSize} from '../../../src/project/profile.ts';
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
};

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
    openRenderer: async ({loaded, profile}) => {
      const t = loaded.timeline;
      const size = scaledSize(t.width, t.height, profile);
      if (!size) throw new Error('odd size');
      const ctl = new AbortController();
      return {
        bundleMs: 0,
        async renderUnit(u) {
          f.calls.push([u.startFrame, u.endFrame]);
          f.concurrency?.push(u.concurrency);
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
    project: {stateDir, cacheMaxBytes: 10 * 1024 ** 3, errors: []},
    events,
    noCache: false,
    resume: null,
    concurrency: null,
    memoryBudget: null,
    log,
    ...o,
  };
}
