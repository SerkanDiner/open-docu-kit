// Checking a rendered unit: a ProRes video with exactly the expected frames, size and frame rate, no sound.
import type {Expectation} from '../cache/store.ts';
import {frameCount} from '../ffmpeg/join.ts';
import {checkVideo, type Probe, probe, videoStreams} from '../ffmpeg/probe.ts';

export function verifyUnitFile(file: string, expect: Expectation, p: Probe = probe): string[] {
  let info: ReturnType<Probe>;
  try {
    info = p(file);
  } catch (e) {
    return [`ffprobe cannot read it (${e instanceof Error ? e.message : String(e)})`];
  }
  const problems = checkVideo(info, {
    width: expect.width,
    height: expect.height,
    fps: expect.fps,
    duration: expect.frames / expect.fps,
    audio: false,
    tolerance: 1.5 / expect.fps,
  });
  const codec = videoStreams(info)[0]?.codec_name;
  if (codec !== 'prores') problems.push(`codec is ${codec ?? 'unknown'}, not prores`);
  const n = frameCount(info);
  if (n !== expect.frames) problems.push(`${n ?? 'unknown number of'} frames instead of ${expect.frames}`);
  return problems;
}
