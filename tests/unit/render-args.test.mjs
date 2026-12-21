// T03: render arguments fail before the browser starts or the film is bundled.
import assert from 'node:assert/strict';
import test from 'node:test';
import {parseArgs} from '../../scripts/lib/cli.mjs';
import {frameRange, parseRenderRequest, stillFrame} from '../../scripts/lib/render-args.mjs';
import {ToolError} from '../../scripts/lib/validation.mjs';
import {runScript} from '../helpers.mjs';

test('T03 valid requests', () => {
  assert.deepEqual(parseRenderRequest('list', undefined, []), {mode: 'list'});
  assert.deepEqual(parseRenderRequest('still', 'film', ['1.5', '4']), {
    mode: 'still',
    id: 'film',
    times: [
      {text: '1.5', seconds: 1.5},
      {text: '4', seconds: 4},
    ],
  });
  assert.deepEqual(parseRenderRequest('vid', 'film', ['main', '0', '8', 'b', '8', '8.2']), {
    mode: 'vid',
    id: 'film',
    pieces: [
      {name: 'main', from: 0, to: 8},
      {name: 'b', from: 8, to: 8.2},
    ],
  });
});

test('T03 bad requests are refused with a reason', () => {
  /** @param {[string | undefined, string | undefined, string[]]} a @param {RegExp} m */
  const bad = (a, m) =>
    assert.throws(
      () => parseRenderRequest(...a),
      (e) => e instanceof ToolError && m.test(e.message),
    );
  bad([undefined, undefined, []], /Say what to draw/);
  bad(['film', undefined, []], /Unknown mode "film"/);
  bad(['still', undefined, []], /Name the composition/);
  bad(['still', 'film', []], /at least one time/);
  bad(['still', 'film', ['abc']], /must be a number/);
  bad(['still', 'film', ['']], /must be a number/);
  bad(['still', 'film', ['-1']], /at least 0/);
  bad(['still', 'film', ['Infinity']], /must be a number/);
  bad(['still', 'film', ['2', '2']], /given twice/);
  bad(['vid', 'film', ['main', '0']], /pieces of three/);
  bad(['vid', 'film', ['main', '0', '8', 'x']], /pieces of three/);
  bad(['vid', 'film', ['main', '4', '2']], /must end after it starts/);
  bad(['vid', 'film', ['main', '4', '4']], /must end after it starts/);
  bad(['vid', 'film', ['../x', '0', '1']], /Piece name/);
  bad(['vid', 'film', ['a', '0', '1', 'a', '1', '2']], /used twice/);
  bad(['list', 'extra', []], /list takes no more arguments/);
});

test('stills: the exact end shows the last frame; later is refused, not clamped', () => {
  assert.equal(stillFrame(0, 30, 246), 0);
  assert.equal(stillFrame(1.5, 30, 246), 45);
  assert.equal(stillFrame(8.2, 30, 246), 245);
  assert.throws(() => stillFrame(8.21, 30, 246), /after the end/);
});

test('video pieces: exclusive end, the composition end is allowed, later is refused', () => {
  assert.deepEqual(frameRange(0, 8, 30, 246), [0, 239]);
  assert.deepEqual(frameRange(8, 8.2, 30, 246), [240, 245]);
  assert.throws(() => frameRange(0, 9, 30, 246), /cannot end at 9 s; the composition is 8.2 s long/);
  assert.throws(() => frameRange(1, 1.01, 30, 246), /shorter than one frame/);
});

test('options: known flags, values, unknown options refused', () => {
  const r = parseArgs(['a', '--strict-assets', 'b', '--page', '2', '--avoid=x.json'], {flags: ['strict-assets'], values: ['page', 'avoid']});
  assert.deepEqual(r.positional, ['a', 'b']);
  assert.ok(r.flags.has('strict-assets'));
  assert.equal(r.values.get('page'), '2');
  assert.equal(r.values.get('avoid'), 'x.json');
  assert.throws(() => parseArgs(['--nope']), /Unknown option --nope/);
  assert.throws(() => parseArgs(['--page'], {values: ['page']}), /needs a value/);
  assert.throws(() => parseArgs(['--page', '--x'], {values: ['page']}), /needs a value/);
  assert.throws(() => parseArgs(['--flag=1'], {flags: ['flag']}), /takes no value/);
});

test('T03 the render command exits non-zero quickly for bad input (no bundling)', () => {
  for (const args of [[], ['starter'], ['starter', 'vid', 'film', 'main', '0'], ['nope', 'list'], ['starter', 'still', 'film', 'x']]) {
    const t0 = Date.now();
    const r = runScript('render.mjs', args);
    assert.equal(r.status, 1, args.join(' ') + '\n' + r.output);
    assert.ok(Date.now() - t0 < 5000, 'failed before bundling');
  }
  const r = runScript('render.mjs', ['starter', 'list'], {env: {CONCURRENCY: 'two'}});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /CONCURRENCY=two must be a whole number/);
});
