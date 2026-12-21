// Shared test helpers: temporary folders, synthetic media made by FFmpeg, running the CLI scripts.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** A fresh temporary folder, removed after the test. @param {import('node:test').TestContext} t */
export function tmpDir(t, prefix = 'docu-test-') {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(d, {recursive: true, force: true}));
  return d;
}

/** @param {string} cmd @param {string[]} args */
const works = (cmd, args) => spawnSync(cmd, args, {encoding: 'utf8'}).status === 0;

export const HAS_FFMPEG = works('ffmpeg', ['-version']) && works('ffprobe', ['-version']);
export const HAS_SUBTITLES = HAS_FFMPEG && /\ssubtitles\s/.test(spawnSync('ffmpeg', ['-hide_banner', '-filters'], {encoding: 'utf8'}).stdout ?? '');
/** In CI, missing FFmpeg features fail instead of skipping (set REQUIRE_FFMPEG=1 / REQUIRE_LIBASS=1). */
export const ffmpegSkip = !HAS_FFMPEG && process.env.REQUIRE_FFMPEG !== '1' ? 'FFmpeg/ffprobe not installed' : false;
export const subtitleSkip = !HAS_SUBTITLES && process.env.REQUIRE_LIBASS !== '1' ? 'this FFmpeg has no subtitles filter (libass)' : false;

/**
 * Makes a small media file with FFmpeg's built-in sources.
 * @param {string} file
 * @param {'video' | 'image' | 'tone' | 'silence' | 'video+audio'} kind
 * @param {{seconds?: number, size?: string, fps?: number}} [o]
 */
export function makeMedia(file, kind, {seconds = 2, size = '320x240', fps = 30} = {}) {
  const src = {
    video: ['-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=${fps}`, '-t', String(seconds), '-pix_fmt', 'yuv420p'],
    'video+audio': [
      '-f',
      'lavfi',
      '-i',
      `testsrc2=size=${size}:rate=${fps}`,
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=48000',
      '-t',
      String(seconds),
      '-pix_fmt',
      'yuv420p',
      '-shortest',
    ],
    image: ['-f', 'lavfi', '-i', `testsrc2=size=${size}:rate=1`, '-frames:v', '1'],
    tone: ['-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000', '-t', String(seconds)],
    silence: ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-t', String(seconds)],
  }[kind];
  fs.mkdirSync(path.dirname(file), {recursive: true});
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-nostdin', ...src, file], {encoding: 'utf8'});
  if (r.status !== 0) throw new Error(`could not make ${file}: ${r.stderr}`);
  return file;
}

/**
 * Runs one of the scripts in scripts/ and returns its result.
 * @param {string} script e.g. 'assemble.mjs'
 * @param {string[]} args
 * @param {{env?: NodeJS.ProcessEnv, cwd?: string}} [o]
 */
export function runScript(script, args, {env, cwd} = {}) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', script), ...args], {encoding: 'utf8', cwd: cwd ?? ROOT, env: {...process.env, ...env}});
  return {status: r.status, signal: r.signal, stdout: r.stdout, stderr: r.stderr, output: r.stdout + r.stderr};
}

/** ffprobe facts about a file, for assertions. @param {string} file */
export function probeFile(file) {
  const r = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'stream=codec_type,width,height,avg_frame_rate,duration,nb_frames:format=duration', '-of', 'json', file],
    {encoding: 'utf8'},
  );
  if (r.status !== 0) throw new Error(r.stderr);
  const d = JSON.parse(r.stdout);
  const video = d.streams.find((/** @type {any} */ s) => s.codec_type === 'video');
  const audio = d.streams.find((/** @type {any} */ s) => s.codec_type === 'audio');
  return {video, audio, duration: Number(d.format.duration)};
}

/** @param {string} dir @param {unknown} edit @param {string} [name] */
export function writeEdit(dir, edit, name = 'edit.json') {
  const f = path.join(dir, name);
  fs.writeFileSync(f, JSON.stringify(edit, null, 1));
  return f;
}

/** Files in a folder whose name marks them as our temporary files. @param {string} dir */
export const partialFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.includes('.partial')) : []);
