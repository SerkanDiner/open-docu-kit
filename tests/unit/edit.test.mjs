// T01, T02: the edit file format.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {DEFAULTS, frameTimeline, readEdit, validateEdit} from '../../scripts/lib/edit.mjs';
import {ToolError} from '../../scripts/lib/validation.mjs';
import {ROOT, tmpDir} from '../helpers.mjs';

test('T01 the starter edit is valid and keeps its values', () => {
  const {edit, warnings} = readEdit(path.join(ROOT, 'films/starter/edit.json'));
  assert.deepEqual(warnings, []);
  assert.equal(edit.width, 1920);
  assert.equal(edit.height, 1080);
  assert.equal(edit.fps, 30);
  assert.deepEqual(edit.clips, [{file: 'out/main.mp4', seconds: 8, from: 0, fadeIn: 0, fadeOut: 0, image: false}]);
  assert.deepEqual(edit.music, {file: 'media/demo-music.wav', from: 0, volume: 0.8});
  assert.equal(edit.voice, null);
  assert.equal(edit.subtitles, 'script.srt');
  assert.equal(edit.output, 'out/film.mp4');
});

test('T01 documented defaults are filled in', () => {
  const {edit} = validateEdit({clips: [{file: 'a.mp4', seconds: 1}], voice: {file: 'v.wav'}, music: {file: 'm.wav'}, effects: [{file: 'e.wav', at: 1}]});
  assert.equal(edit.width, DEFAULTS.width);
  assert.equal(edit.height, DEFAULTS.height);
  assert.equal(edit.fps, DEFAULTS.fps);
  assert.equal(edit.output, 'out/film.mp4');
  assert.deepEqual(edit.voice, {file: 'v.wav', at: 0, volume: 1});
  assert.deepEqual(edit.music, {file: 'm.wav', from: 0, volume: 0.6});
  assert.deepEqual(edit.effects, [{file: 'e.wav', at: 1, volume: 0.5}]);
});

test('T01 the example in docs/EDIT-FILE.md is valid', () => {
  const md = fs.readFileSync(path.join(ROOT, 'docs/EDIT-FILE.md'), 'utf8');
  const json = md.match(/```json\n([\s\S]*?)```/)?.[1];
  assert.ok(json, 'example found');
  const {edit, warnings} = validateEdit(JSON.parse(json));
  assert.deepEqual(warnings, []);
  assert.equal(edit.clips.length, 3);
  assert.equal(edit.clips[2].image, true);
});

/** @param {unknown} raw @param {RegExp} message */
const rejects = (raw, message) =>
  assert.throws(
    () => validateEdit(raw),
    (e) => e instanceof ToolError && message.test(e.message),
  );

test('T02 bad edits are refused field by field, before FFmpeg', () => {
  rejects([], /must contain one JSON object/);
  rejects({}, /clips must be a list with at least one clip/);
  rejects({clips: []}, /clips must be a list with at least one clip/);
  rejects({clips: ['a.mp4']}, /clips\[0\] must be an object/);
  rejects({clips: [{file: '', seconds: 2}]}, /clips\[0\]\.file must be a file name/);
  rejects({clips: [{file: 'a.mp4'}]}, /clips\[0\]\.seconds must be a finite number, got nothing/);
  rejects({clips: [{file: 'a.mp4', seconds: 0}]}, /clips\[0\]\.seconds must be greater than 0/);
  rejects({clips: [{file: 'a.mp4', seconds: -1}]}, /clips\[0\]\.seconds must be greater than 0/);
  rejects({clips: [{file: 'a.mp4', seconds: NaN}]}, /must be a finite number, got NaN/);
  rejects({clips: [{file: 'a.mp4', seconds: Infinity}]}, /must be a finite number, got Infinity/);
  rejects({clips: [{file: 'a.mp4', seconds: 2, from: -1}]}, /clips\[0\]\.from must be at least 0/);
  rejects({clips: [{file: 'a.mp4', seconds: 2, fadeOut: -0.1}]}, /fadeOut must be at least 0/);
  rejects({width: 1921, clips: [{file: 'a.mp4', seconds: 2}]}, /width must be even/);
  rejects({height: 1079, clips: [{file: 'a.mp4', seconds: 2}]}, /height must be even/);
  rejects({width: 1920.5, clips: [{file: 'a.mp4', seconds: 2}]}, /width must be a whole number/);
  rejects({fps: 0, clips: [{file: 'a.mp4', seconds: 2}]}, /fps must be greater than 0/);
  rejects({fps: 1000, clips: [{file: 'a.mp4', seconds: 2}]}, /fps must be at most 240/);
  rejects({clips: [{file: 'a.mp4', seconds: 2}], voice: 'v.wav'}, /voice must be an object/);
  rejects({clips: [{file: 'a.mp4', seconds: 2}], music: {file: 'm.wav', volume: -1}}, /music\.volume must be at least 0/);
  rejects({clips: [{file: 'a.mp4', seconds: 2}], effects: [{file: 'e.wav'}]}, /effects\[0\]\.at must be a finite number/);
  rejects({clips: [{file: 'a.mp4', seconds: 2}], effects: {file: 'e.wav', at: 1}}, /effects must be a list/);
  rejects({clips: [{file: 'a.mp4', seconds: 2}], subtitles: 'subs.txt'}, /subtitles must be one of \.srt/);
  rejects({clips: [{file: 'a.mp4', seconds: 2}], output: 'out/film.gif'}, /output must end in \.mp4/);
  rejects({clips: [{file: 'a.mp4', seconds: 'three'}]}, /clips\[0\]\.seconds must be a finite number, got "three"/);
  rejects({clips: [{file: 'a.mp4', seconds: 2}], music: {file: 'm.wav', volume: '-6dB'}}, /music\.volume must be a finite number, got "-6dB"/);
});

test('T02 all problems are listed at once', () => {
  assert.throws(
    () => validateEdit({width: 3, fps: -1, clips: [{file: 'a.mp4', seconds: 0}]}),
    (e) => e instanceof ToolError && /has \d+ problems/.test(e.message) && /width/.test(e.message) && /fps/.test(e.message) && /seconds/.test(e.message),
  );
});

test('T02 invalid JSON names the file', (t) => {
  const d = tmpDir(t);
  const f = path.join(d, 'edit.json');
  fs.writeFileSync(f, '{"clips": [');
  assert.throws(
    () => readEdit(f),
    (e) => e instanceof ToolError && e.message.includes(f) && /not valid JSON/.test(e.message),
  );
  assert.throws(() => readEdit(path.join(d, 'nope.json')), /Cannot read the edit file/);
});

test('unknown fields are reported as warnings, not errors (typos like "subtitle")', () => {
  const {warnings} = validateEdit({clips: [{file: 'a.mp4', seconds: 2, fade: 1}], subtitle: 'x.srt'});
  assert.deepEqual(warnings, ['edit.json: unknown field "subtitle" is ignored', 'clips[0]: unknown field "fade" is ignored']);
});

test('null voice/music/subtitles mean "none", as before', () => {
  const {edit} = validateEdit({clips: [{file: 'a.mp4', seconds: 2}], voice: null, music: null, subtitles: null, effects: null});
  assert.equal(edit.voice, null);
  assert.equal(edit.music, null);
  assert.equal(edit.subtitles, null);
  assert.deepEqual(edit.effects, []);
});

test('frameTimeline: whole-frame clips are unchanged; fractional ones do not drift', () => {
  assert.deepEqual(frameTimeline([8], 30), {frames: [240], totalFrames: 240});
  assert.deepEqual(frameTimeline([2.5, 3, 1.2], 30), {frames: [75, 90, 36], totalFrames: 201});
  // Ten clips of 1.01 s at 30 fps: rounding each would give 10 × 30 = 300 frames, but 10.1 s is 303.
  const t = frameTimeline(Array(10).fill(1.01), 30);
  assert.equal(t.totalFrames, 303);
  assert.equal(
    t.frames.reduce((a, b) => a + b, 0),
    303,
  );
  // Near frame boundaries: 1/60 s rounds to one frame at 30 fps only when it adds up.
  assert.deepEqual(frameTimeline([0.4999 / 30, 0.0002 / 30 + 0.5 / 30], 30).totalFrames, 1);
});

test('compatibility with what the original script accepted', () => {
  // Empty, false and null mean "not used"; output falls back to the default.
  const a = validateEdit({clips: [{file: 'a.mp4', seconds: 2}], subtitles: '', output: '', music: false, voice: '', effects: false});
  assert.equal(a.edit.subtitles, null);
  assert.equal(a.edit.output, 'out/film.mp4');
  assert.equal(a.edit.music, null);
  assert.equal(a.edit.voice, null);
  assert.deepEqual(a.edit.effects, []);
  // Matroska output worked before.
  assert.equal(validateEdit({clips: [{file: 'a.mp4', seconds: 2}], output: 'out/film.mkv'}).edit.output, 'out/film.mkv');
  // Numbers written as text are read as numbers, with a note.
  const b = validateEdit({fps: '30', clips: [{file: 'a.mp4', seconds: '2.5'}], music: {file: 'm.wav', volume: '0.5'}});
  assert.equal(b.edit.fps, 30);
  assert.equal(b.edit.clips[0].seconds, 2.5);
  assert.equal(b.edit.music?.volume, 0.5);
  assert.equal(b.warnings.length, 3);
  assert.match(b.warnings[0], /fps is written as text \("30"\); read as the number 30/);
  // A fade longer than the clip is allowed (partly seen), with a note.
  const c = validateEdit({clips: [{file: 'a.mp4', seconds: 2, fadeIn: 3, fadeOut: 2.5}]});
  assert.equal(c.edit.clips[0].fadeIn, 3);
  assert.match(c.warnings.join('\n'), /fadeIn \(3 s\) is longer than the clip \(2 s\); only part of the fade is seen/);
});
