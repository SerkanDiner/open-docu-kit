// Joins clips, narration, music, effects and subtitles into the finished film with FFmpeg only.
// node scripts/assemble.mjs films/starter/edit.json          (format: docs/EDIT-FILE.md)
//
// Every field and file is checked before FFmpeg starts. FFmpeg writes to a temporary file next to the
// output; only when ffprobe confirms its streams, size, frame rate and length does it replace the output.
// A failed run leaves an earlier film untouched.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {planAssembly, preflight} from './lib/assembly.mjs';
import {parseArgs, runCli} from './lib/cli.mjs';
import {readEdit} from './lib/edit.mjs';
import {checkVideo, ffmpegCapabilities, probe} from './lib/media.mjs';
import {discard, ownTemporary, publish, release, stagingPath} from './lib/output.mjs';
import {run} from './lib/process.mjs';
import {ToolError} from './lib/validation.mjs';

runCli(async () => {
  const {positional} = parseArgs(process.argv.slice(2));
  const file = positional[0];
  if (!file || positional.length > 1) throw new ToolError('Usage: npm run assemble -- films/NAME/edit.json');

  const {edit, warnings} = readEdit(file);
  const baseDir = path.dirname(path.resolve(file));
  warnings.push(...preflight(edit, baseDir).warnings);
  for (const w of warnings) console.warn('note: ' + w);

  const caps = ffmpegCapabilities();
  if (!caps.encoders.has('libx264'))
    throw new ToolError('This FFmpeg has no libx264 encoder, which assemble needs.', {hint: 'Install a full FFmpeg build; npm run doctor shows how.'});
  if (edit.subtitles && !caps.filters.has('subtitles')) {
    throw new ToolError('This FFmpeg cannot draw subtitles (it was built without libass), but the edit has "subtitles".', {
      hint: 'Install an FFmpeg with libass (macOS: brew install ffmpeg-full), or remove "subtitles" from the edit file. npm run doctor checks this.',
    });
  }

  const out = path.resolve(baseDir, edit.output);
  fs.mkdirSync(path.dirname(out), {recursive: true});
  const staged = stagingPath(out);

  // FFmpeg's filter syntax makes some file names (quotes, commas, colons, brackets) hard to escape reliably,
  // so the subtitles are copied into a private temporary folder under a plain name and FFmpeg runs there.
  /** @type {string | undefined} */
  let work;
  /** @type {string | undefined} */
  let subtitleFile;
  if (edit.subtitles) {
    work = fs.mkdtempSync(path.join(os.tmpdir(), 'docu-assemble-'));
    ownTemporary(work);
    subtitleFile = 'subtitles' + path.extname(edit.subtitles).toLowerCase();
    fs.copyFileSync(path.resolve(baseDir, edit.subtitles), path.join(work, subtitleFile));
  }

  try {
    const plan = planAssembly(edit, baseDir, {subtitleFile, output: staged});
    const r = await run('ffmpeg', plan.args, {inherit: true, cwd: work});
    if (!r.ok) throw new ToolError(`Assembly failed: ${r.problem} The previous ${path.relative(process.cwd(), out)} (if any) was left as it was.`);

    const problems = checkVideo(probe(staged), {
      width: edit.width,
      height: edit.height,
      fps: edit.fps,
      duration: plan.seconds,
      audio: plan.hasAudio,
      tolerance: Math.max(2 / edit.fps, 0.1),
    });
    if (problems.length) throw new ToolError(`FFmpeg finished, but the result is not right: ${problems.join('; ')}. The previous output was left as it was.`);

    publish(staged, out);
    console.log('\n' + path.relative(process.cwd(), out), plan.seconds.toFixed(2) + ' s');
  } finally {
    discard(staged);
    if (work) release(work);
  }
});
