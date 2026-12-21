// The H.264 encoder of a film's one lossy encode: libx264 on the CPU, or a hardware encoder. A hardware
// encoder is used only after a short test encode with the same options has worked on this computer: being
// listed by `ffmpeg -encoders` only means FFmpeg was built with it, not that the hardware or driver is there.
// Test results are kept for the rest of the process.
import type {Acceleration, H264Encoder} from '../config/engine.ts';
import {ToolError} from '../core/errors.ts';
import {QUICK_MS, type RunSync, runSync, tail} from '../process/run.ts';
import {toolPath} from '../process/tools.ts';

/** Quality as the profile states it for libx264 (preset and CRF); hardware encoders get a matching level. */
export type Quality = {preset: string; crf: number};

/** Where each part of an encoder's arguments goes in the FFmpeg command. */
export type EncoderArgs = {
  /** before the inputs (device setup) */
  before: string[];
  /** a filter for the video stream before the encoder, or null */
  filter: string | null;
  /** after the inputs: codec and rate control */
  codec: string[];
};

/**
 * VideoToolbox's constant quality (-q:v, 1–100) matching libx264's CRF, measured on a noisy 1080p test clip:
 * q 75 gave 40.7 dB PSNR against 41.4 dB for CRF 18 (medium), q 45 gave 36.5 dB against 36.1 dB for CRF 28
 * (veryfast). Linear between and beyond those two points.
 */
export const videotoolboxQuality = (crf: number): number => Math.min(100, Math.max(1, Math.round(75 - (crf - 18) * 3)));

/**
 * The arguments for each encoder. libx264 is unchanged from earlier versions. For the hardware encoders the
 * quality levels follow each one's documentation (constant quality where it has one); only VideoToolbox has
 * been measured (videotoolboxQuality). The test encode uses exactly these arguments.
 */
export function encoderArgs(encoder: H264Encoder, q: Quality): EncoderArgs {
  const crf = String(q.crf);
  switch (encoder) {
    case 'libx264':
      return {before: [], filter: null, codec: ['-c:v', 'libx264', '-preset', q.preset, '-crf', crf, '-pix_fmt', 'yuv420p']};
    case 'h264_videotoolbox':
      // allow_sw 0: fail instead of quietly using Apple's software encoder.
      return {
        before: [],
        filter: null,
        codec: ['-c:v', 'h264_videotoolbox', '-q:v', String(videotoolboxQuality(q.crf)), '-allow_sw', '0', '-pix_fmt', 'yuv420p'],
      };
    case 'h264_nvenc':
      return {
        before: [],
        filter: null,
        codec: ['-c:v', 'h264_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', String(q.crf + 1), '-b:v', '0', '-pix_fmt', 'yuv420p'],
      };
    case 'h264_qsv':
      return {before: [], filter: 'format=nv12', codec: ['-c:v', 'h264_qsv', '-preset', 'medium', '-global_quality', String(q.crf + 2)]};
    case 'h264_amf':
      return {
        before: [],
        filter: null,
        codec: ['-c:v', 'h264_amf', '-quality', 'quality', '-rc', 'cqp', '-qp_i', crf, '-qp_p', String(q.crf + 2), '-pix_fmt', 'yuv420p'],
      };
    case 'h264_vaapi':
      return {before: ['-vaapi_device', '/dev/dri/renderD128'], filter: 'format=nv12,hwupload', codec: ['-c:v', 'h264_vaapi', '-qp', String(q.crf + 2)]};
  }
}

/** The hardware encoders worth trying on a platform, best first. */
export function hardwareCandidates(platform: NodeJS.Platform): H264Encoder[] {
  if (platform === 'darwin') return ['h264_videotoolbox'];
  if (platform === 'win32') return ['h264_nvenc', 'h264_qsv', 'h264_amf'];
  return ['h264_nvenc', 'h264_qsv', 'h264_vaapi', 'h264_amf'];
}

/** Encoder names in `ffmpeg -encoders` output. */
export function listedEncoders(runner: RunSync = runSync): Set<string> {
  const r = runner('ffmpeg', ['-hide_banner', '-encoders'], {timeoutMs: QUICK_MS});
  if (!r.ok) return new Set();
  return new Set(
    r.stdout
      .split('\n')
      .map((l) => /^\s*V\S*\s+(\S+)/.exec(l)?.[1])
      .filter((n): n is string => Boolean(n)),
  );
}

export type EncoderTest = {encoder: H264Encoder; ok: boolean; problem: string | null; ms: number};

/** The arguments of the test encode: one second of a 640x360 test pattern, encoded and thrown away. */
export function testEncodeArgs(encoder: H264Encoder, q: Quality): string[] {
  const a = encoderArgs(encoder, q);
  return [
    '-v',
    'error',
    '-nostdin',
    ...a.before,
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=640x360:rate=30',
    '-frames:v',
    '30',
    ...(a.filter ? ['-vf', a.filter] : []),
    ...a.codec,
    '-f',
    'null',
    '-',
  ];
}

const tested = new Map<string, EncoderTest>();

/** Forgets earlier test encodes (tests, or after FFmpeg was replaced). */
export const forgetEncoderTests = (): void => tested.clear();

/** Encodes one second with `encoder` and reports whether that worked. Each encoder is tested once per FFmpeg and process. */
export function testEncoder(encoder: H264Encoder, q: Quality, runner: RunSync = runSync): EncoderTest {
  const id = `${toolPath('ffmpeg')}|${encoder}|${q.crf}`;
  const known = tested.get(id);
  if (known) return known;
  const t0 = Date.now();
  const r = runner('ffmpeg', testEncodeArgs(encoder, q), {timeoutMs: QUICK_MS});
  const last = tail(r.stderr, 3).replace(/\s+/g, ' ').trim();
  const result: EncoderTest = {encoder, ok: r.ok, problem: r.ok ? null : `${r.problem}${last ? ` ${last}` : ''}`, ms: Date.now() - t0};
  tested.set(id, result);
  return result;
}

export type EncoderChoice = {encoder: H264Encoder; reason: string; tests: EncoderTest[]};

/**
 * Picks the encoder for a film. An encoder named explicitly is required: if it does not work here, this
 * throws. "gpu" requires a working hardware encoder and throws otherwise; "auto" prefers one and uses
 * libx264 when none works, saying why; "cpu" uses libx264 without testing anything.
 */
export function chooseEncoder(o: {
  mode: Acceleration;
  explicit: H264Encoder | null;
  /** names the setting in messages, e.g. "--acceleration gpu" */
  asked: string;
  quality: Quality;
  platform?: NodeJS.Platform;
  runner?: RunSync;
}): EncoderChoice {
  const runner = o.runner ?? runSync;
  const platform = o.platform ?? process.platform;
  if (o.explicit === 'libx264' || (!o.explicit && o.mode === 'cpu')) return {encoder: 'libx264', reason: `CPU encoding (${o.asked})`, tests: []};
  const listed = listedEncoders(runner);
  const candidates = o.explicit ? [o.explicit] : hardwareCandidates(platform);
  const tests: EncoderTest[] = [];
  for (const c of candidates) {
    if (!listed.has(c)) {
      tests.push({encoder: c, ok: false, problem: 'not in this FFmpeg build', ms: 0});
      continue;
    }
    const t = testEncoder(c, o.quality, runner);
    tests.push(t);
    if (t.ok) return {encoder: c, reason: `hardware encoder ${c} passed a test encode`, tests};
  }
  const why = tests.map((t) => `${t.encoder}: ${t.problem}`).join('; ') || `no hardware encoder is known for ${platform}`;
  if (o.explicit || o.mode === 'gpu')
    throw new ToolError(`${o.asked} needs a hardware H.264 encoder, but none works here (${why}).`, {
      hint: 'Use --acceleration auto (falls back to the CPU) or cpu, or install an FFmpeg build and driver with hardware encoding. Run: pnpm run doctor --probe',
    });
  return {encoder: 'libx264', reason: `no hardware encoder works here, so the CPU encodes (${why})`, tests};
}
