// The FFmpeg plan and the checks before FFmpeg starts (no FFmpeg needed: probing is faked).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {decodeText, fmt, planAssembly, preflight, subtitleProblem} from '../../scripts/lib/assembly.mjs';
import {readEdit, validateEdit} from '../../scripts/lib/edit.mjs';
import {ToolError} from '../../scripts/lib/validation.mjs';
import {ROOT, tmpDir} from '../helpers.mjs';

test('the starter plan builds the same filter graph as before (no subtitles part)', () => {
  const {edit} = readEdit(path.join(ROOT, 'films/starter/edit.json'));
  const plan = planAssembly({...edit, subtitles: null}, '/x');
  // Copied from the filter the original assemble.mjs (82c9c22) produced for this edit.
  assert.deepEqual(plan.filter, [
    '[0:v]fps=30,scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=2,trim=end_frame=240,setpts=PTS-STARTPTS[v0]',
    '[v0]concat=n=1:v=1:a=0[vc]',
    '[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.8,apad,atrim=0:8,afade=in:d=0.8,afade=out:st=6.5:d=1.5[mu]',
    '[mu]amix=inputs=1:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[ao]',
  ]);
  assert.equal(plan.seconds, 8);
  assert.equal(plan.totalFrames, 240);
  assert.ok(plan.hasAudio);
  const i = plan.args.indexOf('-t');
  assert.equal(plan.args[i + 1], '8');
});

test('subtitles are read from a plain staged name, never from a path inside the filter text', () => {
  const {edit} = validateEdit({clips: [{file: "my clip's [1], take:2.mp4", seconds: 2}], subtitles: "voice, final [v2]: 'ok'.srt"});
  const plan = planAssembly(edit, '/films/a b', {subtitleFile: 'subtitles.srt'});
  const graph = plan.filter.join(';');
  assert.match(graph, /\[vc\]subtitles=subtitles\.srt:force_style='FontName=Inter,FontSize=15,/);
  assert.ok(!graph.includes('voice, final'));
  // Input files are separate arguments (no shell), so their names need no escaping at all.
  assert.ok(plan.args.includes(path.resolve('/films/a b', "my clip's [1], take:2.mp4")));
  assert.throws(() => planAssembly(edit, '/x', {subtitleFile: "bad'name.srt"}), /plain subtitleFile/);
});

test('vertical films use the vertical subtitle style', () => {
  const {edit} = validateEdit({width: 1080, height: 1920, clips: [{file: 'a.mp4', seconds: 2}], subtitles: 's.srt'});
  assert.match(planAssembly(edit, '/x', {subtitleFile: 'subtitles.srt'}).filter.join(';'), /FontSize=11,.*MarginV=70/);
});

test('pictures, fades, voice, music ducking and effects are all in the graph', () => {
  const {edit} = validateEdit({
    clips: [
      {file: 'a.mp4', seconds: 2, from: 1.5},
      {file: 'p.jpg', seconds: 2.5, fadeIn: 0.4, fadeOut: 0.4},
    ],
    voice: {file: 'v.wav', at: 0.3},
    music: {file: 'm.wav', from: 2},
    effects: [{file: 'e.wav', at: 3.2, volume: 0.25}],
  });
  const plan = planAssembly(edit, '/x');
  const g = plan.filter.join(';');
  assert.deepEqual(plan.args.slice(5, 9), ['-ss', '1.5', '-i', '/x/a.mp4']);
  assert.ok(plan.args.join(' ').includes('-loop 1 -framerate 30 -t 2.5 -i /x/p.jpg'));
  assert.match(g, /fade=in:st=0:d=0\.4,fade=out:st=2\.1:d=0\.4\[v1\]/);
  assert.match(g, /adelay=300:all=1,volume=1,apad,atrim=0:4\.5,asplit=2\[vo\]\[key\]/);
  assert.match(g, /\[mu\]\[key\]sidechaincompress/);
  assert.match(g, /volume=0\.25,adelay=3200:all=1/);
  assert.match(g, /\[vo\]\[md\]\[fx0\]amix=inputs=3/);
  assert.deepEqual(plan.args.slice(plan.args.indexOf('-ss', 9), plan.args.indexOf('-ss', 9) + 2), ['-ss', '2']);
});

test('a voice without music is sent to a null sink, as before', () => {
  const {edit} = validateEdit({clips: [{file: 'a.mp4', seconds: 2}], voice: {file: 'v.wav'}});
  assert.ok(planAssembly(edit, '/x').filter.includes('[key]anullsink'));
});

test('silent films are allowed: no audio map, no audio codec', () => {
  const {edit} = validateEdit({clips: [{file: 'a.mp4', seconds: 2}]});
  const plan = planAssembly(edit, '/x');
  assert.equal(plan.hasAudio, false);
  assert.ok(!plan.args.includes('-c:a'));
});

test('a clip shorter than one frame is refused', () => {
  const {edit} = validateEdit({clips: [{file: 'a.mp4', seconds: 0.01}]});
  assert.throws(
    () => planAssembly(edit, '/x'),
    (e) => e instanceof ToolError && /shorter than one frame/.test(e.message),
  );
});

test('numbers in filters never use exponent notation', () => {
  assert.equal(fmt(1e-7), '0');
  assert.equal(fmt(0.000123), '0.000123');
  assert.equal(fmt(123456789), '123456789');
  assert.throws(() => fmt(NaN));
});

/** A fake ffprobe: file name → streams and duration. @param {Record<string, {v?: boolean, a?: boolean, d?: number | null}>} table */
const fakeProbe = (table) => (/** @type {string} */ file) => {
  const x = table[path.basename(file)];
  if (!x) throw new ToolError('unreadable');
  return {streams: [...(x.v ? [{codec_type: 'video'}] : []), ...(x.a ? [{codec_type: 'audio'}] : [])], duration: x.d ?? null, formatName: 'x'};
};

/** @param {import('node:test').TestContext} t @param {string[]} files */
function folder(t, files) {
  const d = tmpDir(t);
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(d, f)), {recursive: true});
    fs.writeFileSync(path.join(d, f), f.endsWith('.srt') ? '1\n00:00:00,000 --> 00:00:01,000\nHi\n' : 'x');
  }
  return d;
}

test('T06 missing files are all listed, subtitles included', (t) => {
  const d = folder(t, ['a.mp4']);
  const {edit} = validateEdit({
    clips: [
      {file: 'a.mp4', seconds: 1},
      {file: 'gone.mp4', seconds: 1},
    ],
    music: {file: 'm.wav'},
    subtitles: 'subs.srt',
  });
  assert.throws(
    () => preflight(edit, d, {probe: fakeProbe({})}),
    (e) =>
      e instanceof ToolError &&
      /Missing files/.test(e.message) &&
      /gone\.mp4/.test(e.message) &&
      /m\.wav/.test(e.message) &&
      /subs\.srt/.test(e.message) &&
      !/a\.mp4  \(/.test(e.message),
  );
});

test('T06 a clip without a picture or a sound without audio is refused', (t) => {
  const d = folder(t, ['a.mp4', 'm.wav']);
  const {edit} = validateEdit({clips: [{file: 'a.mp4', seconds: 1}], music: {file: 'm.wav'}});
  assert.throws(
    () => preflight(edit, d, {probe: fakeProbe({'a.mp4': {a: true, d: 5}, 'm.wav': {v: true, d: 5}})}),
    (e) => e instanceof ToolError && /a\.mp4 has no picture/.test(e.message) && /m\.wav has no sound/.test(e.message),
  );
});

test('the output may not overwrite an input', (t) => {
  const d = folder(t, ['out/film.mp4']);
  const {edit} = validateEdit({clips: [{file: 'out/film.mp4', seconds: 1}]});
  assert.throws(() => preflight(edit, d, {probe: fakeProbe({'film.mp4': {v: true, d: 5}})}), /same file as clips\[0\]/);
});

test('T09 short sources: up to 2 s is held with a note, more is refused', (t) => {
  const d = folder(t, ['a.mp4']);
  const probe = fakeProbe({'a.mp4': {v: true, d: 3}});
  assert.deepEqual(preflight(validateEdit({clips: [{file: 'a.mp4', seconds: 3}]}).edit, d, {probe}).warnings, []);
  assert.match(preflight(validateEdit({clips: [{file: 'a.mp4', seconds: 4.5}]}).edit, d, {probe}).warnings[0], /1\.50 s too short; its last frame is held/);
  assert.throws(() => preflight(validateEdit({clips: [{file: 'a.mp4', seconds: 4, from: 1.5}]}).edit, d, {probe}), /needs 5\.50 s but is 3\.00 s long/);
  assert.throws(
    () => preflight(validateEdit({clips: [{file: 'a.mp4', seconds: 1, from: 3}]}).edit, d, {probe}),
    /starts at 3 s, but the file is only 3\.00 s long/,
  );
});

test('pictures and silent intentional gaps are fine; effects after the end are noted', (t) => {
  const d = folder(t, ['p.png', 'e.wav']);
  const {edit} = validateEdit({clips: [{file: 'p.png', seconds: 2}], effects: [{file: 'e.wav', at: 5}]});
  const {warnings} = preflight(edit, d, {probe: fakeProbe({'p.png': {v: true, d: null}, 'e.wav': {a: true, d: 1}})});
  assert.deepEqual(warnings, ['effects[0] starts at 5 s, after the film ends (2.00 s); it will not be heard']);
});

test('subtitle files get a basic format check', () => {
  assert.equal(subtitleProblem('1\n00:00:00,500 --> 00:00:03,900\nHi\n', '.srt'), null);
  assert.equal(subtitleProblem('\uFEFF1\r\n00:00:00,500 --> 00:00:03,900\r\nHi\r\n', '.srt'), null);
  assert.match(subtitleProblem('  \n', '.srt') ?? '', /empty/);
  assert.match(subtitleProblem('hello', '.srt') ?? '', /SRT/);
  assert.match(subtitleProblem('00:00.000 --> 00:01.000\nHi', '.vtt') ?? '', /WEBVTT/);
  assert.equal(subtitleProblem('WEBVTT\n\n00:00.000 --> 00:01.000\nHi', '.vtt'), null);
  assert.match(subtitleProblem('[Script Info]', '.ass') ?? '', /Events/);
});

test('the subtitle style is the original one; only the file reference changed', () => {
  const {edit} = readEdit(path.join(ROOT, 'films/starter/edit.json'));
  const sub = planAssembly(edit, '/x', {subtitleFile: 'subtitles.srt'}).filter.find((f) => f.includes('subtitles='));
  // The original wrote: [vc]subtitles='<escaped absolute path>':force_style='…'[vs]
  assert.equal(
    sub,
    "[vc]subtitles=subtitles.srt:force_style='FontName=Inter,FontSize=15,PrimaryColour=&H00FFFFFF,BackColour=&H99000000,BorderStyle=4,Outline=0,Shadow=0,MarginV=34'[vs]",
  );
});

test('decimal frame rates reach FFmpeg exactly as written', () => {
  const fps = 30000 / 1001;
  const {edit} = validateEdit({
    fps,
    clips: [
      {file: 'a.mp4', seconds: 2},
      {file: 'p.png', seconds: 1},
    ],
  });
  const plan = planAssembly(edit, '/x');
  assert.ok(plan.filter[0].startsWith(`[0:v]fps=${String(fps)},`));
  assert.equal(plan.args[plan.args.indexOf('-framerate') + 1], String(fps));
});

test('a fade-out longer than the clip keeps the original (negative) start, as before', () => {
  const {edit} = validateEdit({clips: [{file: 'a.mp4', seconds: 1, fadeOut: 1.5}]});
  assert.match(planAssembly(edit, '/x').filter[0], /fade=out:st=-0\.5:d=1\.5\[v0\]/);
});

test('UTF-16 subtitle files (Windows "Unicode") are read like FFmpeg reads them', () => {
  const srt = '1\n00:00:00,500 --> 00:00:03,900\nHi ğ\n';
  const le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(srt, 'utf16le')]);
  const be = Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(srt, 'utf16le').swap16()]);
  assert.equal(decodeText(le), srt);
  assert.equal(decodeText(be), srt);
  assert.equal(decodeText(Buffer.from(srt)), srt);
  assert.equal(subtitleProblem(decodeText(le), '.srt'), null);
});
