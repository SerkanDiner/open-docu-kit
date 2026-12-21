// T13: Pexels with mocked responses. No key, no network, no stock media.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {onTestFinished, test} from 'vitest';
import {downloadFile, fetchJson, retryAfterMs} from '../../src/assets/download.ts';
import {addCredit, avoidIds, bestMp4, getClip, parsePexelsRequest, resultsPage, search} from '../../src/assets/pexels.ts';
import {ToolError} from '../../src/core/errors.ts';
import {partialFiles, runScript, tmpDir} from '../helpers.ts';

const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(4000, 7)]);
const VIDEO = {
  id: 9129751,
  url: 'https://www.pexels.com/video/9129751/',
  duration: 12,
  user: {name: 'Some Maker'},
  image: 'https://images.pexels.com/x.jpg',
  video_files: [
    {file_type: 'video/mp4', width: 3840, height: 2160, link: 'https://videos.pexels.com/4k.mp4'},
    {file_type: 'video/mp4', width: 1920, height: 1080, link: 'https://videos.pexels.com/hd.mp4'},
    {file_type: 'video/webm', width: 1920, height: 1080, link: 'https://videos.pexels.com/hd.webm'},
  ],
};
const noSleep = async () => {};

type Route = (init?: RequestInit) => Response | Promise<Response>;

function mockFetch(routes: Record<string, Route>) {
  const calls: {url: string; headers: Record<string, string> | undefined}[] = [];
  const f: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({url, headers: init?.headers as Record<string, string> | undefined});
    const route = Object.keys(routes).find((k) => url.startsWith(k));
    const handler = route === undefined ? undefined : routes[route];
    if (!handler) throw new TypeError(`fetch failed: ${url}`);
    return handler(init);
  };
  return Object.assign(f, {calls});
}
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', ...headers}});
function stream(buf: Buffer, {length, failAfter}: {length?: number; failAfter?: number} = {}) {
  let sent = 0;
  const body = new ReadableStream({
    pull(c) {
      if (failAfter !== undefined && sent >= failAfter) return c.error(new Error('connection reset'));
      const part = buf.subarray(sent, sent + 1000);
      sent += part.length;
      if (part.length) c.enqueue(new Uint8Array(part));
      else c.close();
    },
  });
  return new Response(body, {status: 200, headers: {'content-type': 'video/mp4', 'content-length': String(length ?? buf.length)}});
}

test('request parsing', () => {
  assert.deepEqual(parsePexelsRequest(['get', '9129751', 'yusuf'], new Set(), new Map()), {cmd: 'get', id: '9129751', film: 'yusuf'});
  assert.throws(() => parsePexelsRequest(['get', '91x', 'yusuf'], new Set(), new Map()), /digits only/);
  assert.throws(() => parsePexelsRequest(['get', '1'], new Set(), new Map()), /Usage/);
  assert.throws(() => parsePexelsRequest([], new Set(), new Map()), /What should I search for/);
  assert.throws(() => parsePexelsRequest(['sand'], new Set(), new Map([['page', '0']])), /--page must be at least 1/);
  assert.deepEqual(parsePexelsRequest(['old', 'book'], new Set(['portrait']), new Map([['page', '2']])), {
    cmd: 'search',
    query: 'old book',
    photos: false,
    portrait: true,
    page: 2,
    avoid: null,
  });
});

test('the MP4 closest to 1080p is chosen; none is a clear error', async () => {
  assert.equal(bestMp4(VIDEO)?.link, 'https://videos.pexels.com/hd.mp4');
  assert.equal(bestMp4({video_files: [{file_type: 'video/webm', width: 1, height: 1, link: 'https://x'}]}), null);
  assert.equal(bestMp4({}), null);
  const dir = tmpDir();
  const f = mockFetch({'https://api.pexels.com/videos/videos/1': () => json({...VIDEO, id: 1, video_files: []})});
  await assert.rejects(getClip({id: '1', mediaDir: dir, key: 'k', fetch: f}), /has no MP4 file/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('T13 a good download is published and credited once; the key goes only in the header', async () => {
  const dir = tmpDir();
  const f = mockFetch({'https://api.pexels.com/videos/videos/9129751': () => json(VIDEO), 'https://videos.pexels.com/hd.mp4': () => stream(MP4)});
  const r = await getClip({id: '9129751', mediaDir: dir, key: 'secret', fetch: f});
  assert.equal(path.basename(r.file), 'pexels-9129751.mp4');
  assert.ok(fs.readFileSync(r.file).equals(MP4));
  await getClip({id: '9129751', mediaDir: dir, key: 'secret', fetch: f});
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'credits.json'), 'utf8')), [
    {id: 9129751, by: 'Some Maker', url: 'https://www.pexels.com/video/9129751/', seconds: 12},
  ]);
  assert.ok(f.calls.every((c) => !c.url.includes('secret')));
  assert.equal(f.calls[0]?.headers?.Authorization, 'secret');
  assert.equal(f.calls[1]?.headers, undefined, 'the key is not sent to the video host');
  assert.deepEqual(partialFiles(dir), []);
});

test('T13 HTTP errors: 401 and 404 fail at once with advice; 429 and 5xx retry a bounded number of times', async () => {
  let n = 0;
  const f401 = mockFetch({
    'https://api.pexels.com/': () => {
      n++;
      return json({}, 401);
    },
  });
  await assert.rejects(
    fetchJson('https://api.pexels.com/v1/x', {fetch: f401, sleep: noSleep, describeStatus: (s) => (s === 401 ? 'Check PEXELS_API_KEY in .env.' : '')}),
    /answered 401\. Check PEXELS_API_KEY/,
  );
  assert.equal(n, 1, 'no retry for 401');
  n = 0;
  const waits: number[] = [];
  const f429 = mockFetch({
    'https://api.pexels.com/': () => {
      n++;
      return json({}, 429, {'retry-after': '3'});
    },
  });
  await assert.rejects(fetchJson('https://api.pexels.com/v1/x', {fetch: f429, sleep: async (ms) => void waits.push(ms)}), /answered 429/);
  assert.equal(n, 3);
  assert.deepEqual(waits, [3000, 3000]);
  n = 0;
  const flaky = mockFetch({'https://api.pexels.com/': () => (++n < 3 ? json({}, 503) : json({ok: true}))});
  assert.deepEqual(await fetchJson('https://api.pexels.com/v1/x', {fetch: flaky, sleep: noSleep}), {ok: true});
  n = 0;
  const longWait = mockFetch({
    'https://api.pexels.com/': () => {
      n++;
      return json({}, 429, {'retry-after': '3600'});
    },
  });
  await assert.rejects(fetchJson('https://api.pexels.com/v1/x', {fetch: longWait, sleep: noSleep}), /429/);
  assert.equal(n, 1, 'a wait longer than the cap is not attempted');
  const notJson = mockFetch({'https://api.pexels.com/': () => new Response('<html>', {status: 200})});
  await assert.rejects(fetchJson('https://api.pexels.com/v1/x', {fetch: notJson, sleep: noSleep}), /not JSON/);
  const down = mockFetch({});
  await assert.rejects(fetchJson('https://api.pexels.com/v1/x', {fetch: down, sleep: noSleep}), /No answer from api\.pexels\.com/);
  assert.equal(retryAfterMs('7'), 7000);
  assert.equal(retryAfterMs(null), null);
  assert.equal(retryAfterMs('soon'), null);
});

test('T13 interrupted, oversized, short or wrong downloads leave no file and no credit', async () => {
  const cases: [string, Route, RegExp][] = [
    ['interrupted', () => stream(MP4, {failAfter: 2000}), /interrupted/],
    ['too big (declared)', () => stream(MP4, {length: 10 ** 10}), /more than the limit/],
    ['short', () => stream(MP4, {length: MP4.length + 500}), /incomplete/],
    ['not an mp4', () => stream(Buffer.alloc(3000, 1)), /not an MP4/],
    ['http error', () => new Response('nope', {status: 403}), /answered 403/],
  ];
  for (const [name, video, message] of cases) {
    const dir = tmpDir();
    fs.writeFileSync(path.join(dir, 'pexels-9129751.mp4'), 'earlier good download');
    const f = mockFetch({'https://api.pexels.com/videos/videos/9129751': () => json(VIDEO), 'https://videos.pexels.com/hd.mp4': video});
    await assert.rejects(getClip({id: '9129751', mediaDir: dir, key: 'k', fetch: f}), (e) => e instanceof ToolError && message.test(e.message), name);
    assert.equal(fs.readFileSync(path.join(dir, 'pexels-9129751.mp4'), 'utf8'), 'earlier good download', name);
    assert.equal(fs.existsSync(path.join(dir, 'credits.json')), false, name);
    assert.deepEqual(partialFiles(dir), [], name);
  }
});

test('T13 a stream that grows past the limit is stopped while streaming', async () => {
  const dir = tmpDir();
  const big = Buffer.concat([MP4, Buffer.alloc(50000)]);
  const f = mockFetch({'https://x/': () => new Response(new Blob([big]).stream(), {status: 200})});
  await assert.rejects(downloadFile('https://x/a.mp4', path.join(dir, 'a.mp4'), {fetch: f, maxBytes: 10000}), /Download stopped: more than/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('credits: no duplicates, corrupt file reported, written atomically', () => {
  const dir = tmpDir();
  const f = path.join(dir, 'credits.json');
  addCredit(f, {id: 1, by: 'a', url: 'u', seconds: 3});
  addCredit(f, {id: 1, by: 'a', url: 'u', seconds: 3});
  addCredit(f, {id: 2, by: 'b', url: 'v', seconds: 4});
  assert.deepEqual(
    (JSON.parse(fs.readFileSync(f, 'utf8')) as {id: number}[]).map((x) => x.id),
    [1, 2],
  );
  fs.writeFileSync(f, '[{');
  assert.throws(() => addCredit(f, {id: 3, by: 'c', url: 'w', seconds: 1}), /not valid JSON/);
  assert.equal(fs.readFileSync(f, 'utf8'), '[{');
  assert.deepEqual(avoidIds(null), new Set());
  assert.throws(() => avoidIds(f), /not a credits list/);
  assert.throws(() => avoidIds(path.join(dir, 'none.json')), /does not exist/);
});

test('search filters used clips and the page escapes text', async () => {
  const f = mockFetch({
    'https://api.pexels.com/videos/search': () => json({videos: [VIDEO, {...VIDEO, id: 5, user: {name: '<script>x</script>'}, video_files: []}]}),
  });
  const list = await search({query: 'sand', photos: false, portrait: false, page: 1, used: new Set([9129751]), key: 'k', fetch: f, sleep: noSleep});
  assert.deepEqual(
    list.map((v) => v.id),
    [5],
  );
  const html = resultsPage('<b>sand</b>', list, false);
  assert.ok(!html.includes('<script>x'));
  assert.ok(html.includes('&lt;b&gt;sand&lt;/b&gt;'));
  assert.match(f.calls[0]?.url ?? '', /query=sand&orientation=landscape&per_page=30&page=1/);
});

test('the pexels command checks its arguments before asking for the key', () => {
  const noKey = {PEXELS_API_KEY: ''};
  assert.match(runScript('pexels.mjs', ['get', 'abc', 'starter'], {env: noKey}).stderr, /digits only/);
  assert.match(runScript('pexels.mjs', ['get', '1', 'nope'], {env: noKey}).stderr, /Unknown film "nope"/);
  const r = runScript('pexels.mjs', ['sand'], {env: noKey});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Put PEXELS_API_KEY in \.env first/);
});

test('a JSON answer whose body stalls is a timeout (retried), not "not JSON"', async () => {
  // A real stalled connection keeps Node's event loop alive with its socket; AbortSignal.timeout does not.
  // This interval stands in for that socket, so the process cannot end before the timeout fires.
  const connection = setInterval(() => {}, 1000);
  onTestFinished(() => clearInterval(connection));
  let n = 0;
  const stalled = mockFetch({
    'https://api.pexels.com/': (init) => {
      n++;
      const body = new ReadableStream({
        start(c) {
          c.enqueue(new TextEncoder().encode('{"a":'));
          init?.signal?.addEventListener('abort', () => c.error(init.signal?.reason));
        },
      });
      return new Response(body, {status: 200});
    },
  });
  await assert.rejects(
    fetchJson('https://api.pexels.com/v1/x', {fetch: stalled, sleep: noSleep, timeoutMs: 100, retries: 1}),
    /did not arrive: nothing arrived for 0 s/,
  );
  assert.equal(n, 2, 'retried once');
});

test('a download that stalls is stopped after the stall time and leaves nothing; a slow steady one completes', async () => {
  const dir = tmpDir();
  const stalled = mockFetch({
    'https://x/': (init) =>
      new Response(
        new ReadableStream({
          start(c) {
            c.enqueue(new Uint8Array(MP4.subarray(0, 100)));
            init?.signal?.addEventListener('abort', () => c.error(init.signal?.reason));
          },
        }),
        {status: 200},
      ),
  });
  const t0 = Date.now();
  await assert.rejects(downloadFile('https://x/a.mp4', path.join(dir, 'a.mp4'), {fetch: stalled, stallMs: 200}), /interrupted after 0\.0 MB: nothing arrived/);
  assert.ok(Date.now() - t0 < 3000);
  assert.deepEqual(fs.readdirSync(dir), []);
  // 12 chunks, 50 ms apart: 600 ms in total, longer than the 200 ms stall limit, but never silent for 200 ms.
  let i = 0;
  const slow = mockFetch({
    'https://x/': () =>
      new Response(
        new ReadableStream({
          async pull(c) {
            await new Promise((r) => setTimeout(r, 50));
            const part = MP4.subarray(i * 400, (i + 1) * 400);
            i++;
            if (part.length) c.enqueue(new Uint8Array(part));
            else c.close();
          },
        }),
        {status: 200},
      ),
  });
  const r = await downloadFile('https://x/a.mp4', path.join(dir, 'a.mp4'), {fetch: slow, stallMs: 200});
  assert.equal(r.bytes, MP4.length);
});
