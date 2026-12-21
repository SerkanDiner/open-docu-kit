// The engine's choices without hardware: settings and their precedence, GPU/CPU rules, executable checks,
// encoder choice with a mocked FFmpeg, browser discovery, the project's render block and doctor's report.
// Mocks prove the logic only; real hardware is covered by the smoke test and docs/platform-support.md.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {afterEach, test} from 'vitest';
import {resolveEngine} from '../../src/config/engine.ts';
import {type EngineFacts, engineChecks, supportFor} from '../../src/doctor/engine.ts';
import {chooseEncoder, encoderArgs, forgetEncoderTests, testEncodeArgs, testEncoder, videotoolboxQuality} from '../../src/ffmpeg/encoders.ts';
import {removePath} from '../../src/files/remove.ts';
import {
  acceptsEncoder,
  acceptsGl,
  chooseGl,
  looksLikeGpuFailure,
  renderAttempts,
  renderStage,
  reusableGls,
  variantKey,
} from '../../src/pipeline/acceleration.ts';
import {childProcesses} from '../../src/process/children.ts';
import type {RunResult, RunSync} from '../../src/process/run.ts';
import {runSync} from '../../src/process/run.ts';
import {archFit, checkExecutable, findOnPath, readExecutableHeader, resolveAppBundle, setToolPath, toolLabel} from '../../src/process/tools.ts';
import {parseRenderBlock} from '../../src/project/manifest.ts';
import {browserVersion, chromeModeOf, playwrightBrowserCandidates, resolveBrowser} from '../../src/renderer/browsers.ts';
import {isSoftwareRenderer} from '../../src/renderer/project.ts';
import {decideConcurrency} from '../../src/resources/budget.ts';
import {tmpDir} from '../helpers.ts';

afterEach(() => {
  setToolPath('ffmpeg', null);
  setToolPath('ffprobe', null);
  forgetEncoderTests();
});

// ---- settings -------------------------------------------------------------------------------------------

test('engine settings: command line > project file > environment > default, each with its source', () => {
  const env = {ODK_ACCELERATION: 'cpu', ODK_BROWSER_TIMEOUT: '30', ODK_CPU_BUDGET: '2'};
  const d = resolveEngine({env: {}});
  assert.equal(d.render.value, 'auto');
  assert.equal(d.render.source, 'default');
  assert.equal(d.browserTimeoutMs.value, 60_000);
  const e = resolveEngine({env});
  assert.deepEqual([e.render.value, e.render.source, e.render.name], ['cpu', 'environment', 'ODK_ACCELERATION']);
  assert.equal(e.browserTimeoutMs.value, 30_000);
  const p = resolveEngine({env, project: {acceleration: 'gpu', browserTimeoutSeconds: 45}});
  assert.deepEqual([p.render.value, p.render.name], ['gpu', 'render.acceleration']);
  assert.equal(p.browserTimeoutMs.value, 45_000);
  const c = resolveEngine({env, project: {acceleration: 'gpu'}, cli: {acceleration: 'auto', browserTimeout: '90'}});
  assert.deepEqual([c.render.value, c.render.source], ['auto', 'command line']);
  assert.equal(c.browserTimeoutMs.value, 90_000);
  assert.equal(c.cpuBudget.value, 2);
});

test('a stage’s own option beats the general one at its level, but not a higher level', () => {
  const s = resolveEngine({cli: {acceleration: 'gpu', encodeAcceleration: 'cpu'}, env: {}});
  assert.deepEqual([s.render.value, s.encode.value], ['gpu', 'cpu']);
  const t = resolveEngine({cli: {acceleration: 'cpu'}, project: {renderAcceleration: 'gpu'}, env: {}});
  assert.equal(t.render.value, 'cpu', 'the command line wins over the project file');
  const u = resolveEngine({project: {renderAcceleration: 'gpu'}, env: {ODK_ACCELERATION: 'cpu'}});
  assert.deepEqual([u.render.value, u.encode.value], ['gpu', 'cpu']);
});

test('an encoder named implies its mode; a contradiction is refused', () => {
  const hw = resolveEngine({cli: {encoder: 'h264_videotoolbox'}, env: {}});
  assert.deepEqual([hw.encoder.value, hw.encode.value], ['h264_videotoolbox', 'gpu']);
  assert.equal(resolveEngine({cli: {encoder: 'libx264'}, env: {}}).encode.value, 'cpu');
  assert.equal(resolveEngine({cli: {encoder: 'auto'}, env: {}}).encoder.value, null);
  const bad = resolveEngine({cli: {encoder: 'h264_nvenc', encodeAcceleration: 'cpu'}, env: {}});
  assert.match(bad.errors.join(), /--encoder h264_nvenc is a hardware encoder, but --encode-acceleration cpu/);
  assert.match(resolveEngine({cli: {encoder: 'x265'}, env: {}}).errors.join(), /--encoder must be auto or one of libx264/);
});

test('bad values are reported once each, naming where they came from', () => {
  const s = resolveEngine({
    cli: {acceleration: 'fast', browserTimeout: '2', cpuBudget: '0', memoryBudget: 'lots'},
    env: {CONCURRENCY: '1.5'},
  });
  assert.deepEqual(s.errors, [
    '--acceleration must be auto, gpu or cpu (got "fast").',
    '--browser-timeout must be at least 5, got 2.',
    '--memory-budget must be a size like 4G or 512M (got "lots").',
    '--cpu-budget must be at least 1, got 0.',
    'CONCURRENCY must be a whole number, got 1.5.',
  ]);
});

test('GL names the back end of its kind; CHROME_PATH still names a browser', () => {
  assert.deepEqual([resolveEngine({env: {GL: 'vulkan'}}).gpuGl, resolveEngine({env: {GL: 'vulkan'}}).cpuGl], ['vulkan', 'swangle']);
  assert.deepEqual([resolveEngine({env: {GL: 'swiftshader'}}).gpuGl, resolveEngine({env: {GL: 'swiftshader'}}).cpuGl], [null, 'swiftshader']);
  assert.equal(resolveEngine({env: {CHROME_PATH: '/x/chrome'}}).browserExecutable.value, '/x/chrome');
  assert.equal(resolveEngine({env: {CHROME_PATH: '/x/chrome', ODK_BROWSER_EXECUTABLE: 'system'}}).browserExecutable.value, 'system');
});

test('the project render block is checked, and cannot name a program', () => {
  assert.deepEqual(parseRenderBlock({acceleration: 'gpu', encoder: 'libx264', browserTimeoutSeconds: 30, cpuBudget: 2}).config, {
    acceleration: 'gpu',
    encoder: 'libx264',
    browserTimeoutSeconds: 30,
    cpuBudget: 2,
  });
  const bad = parseRenderBlock({browserExecutable: '/tmp/evil', ffmpeg: 'x', acceleration: 'turbo', cpuBudget: 1.5, speed: 1});
  const text = bad.problems.map((p) => `${p.path} ${p.message}`).join('\n');
  assert.match(text, /render\.browserExecutable programs cannot be chosen in a project file/);
  assert.match(text, /render\.ffmpeg programs cannot be chosen/);
  assert.match(text, /render\.acceleration must be "auto", "gpu" or "cpu"/);
  assert.match(text, /render\.cpuBudget must be a whole number/);
  assert.match(text, /render\.speed is not known/);
  assert.equal(parseRenderBlock([]).problems[0]?.message, 'must be an object');
});

// ---- GPU and CPU rules ----------------------------------------------------------------------------------

test('render attempts and reusable variants per mode', () => {
  const s = (mode: 'auto' | 'gpu' | 'cpu') => renderStage(mode, {gpuGl: null, cpuGl: 'swangle'}, 'darwin');
  assert.deepEqual(renderAttempts(s('auto')), [
    {gl: 'angle', gpu: true},
    {gl: 'swangle', gpu: false},
  ]);
  assert.deepEqual(renderAttempts(s('gpu')), [{gl: 'angle', gpu: true}]);
  assert.deepEqual(renderAttempts(s('cpu')), [{gl: 'swangle', gpu: false}]);
  assert.equal(renderStage('auto', {gpuGl: null, cpuGl: 'swangle'}, 'linux').gpuGl, 'angle-egl');
  assert.equal(renderStage('auto', {gpuGl: 'vulkan', cpuGl: 'swangle'}, 'linux').gpuGl, 'vulkan');
  assert.deepEqual(reusableGls(s('auto')), ['angle', 'swangle']);
  assert.ok(acceptsGl(s('auto'), 'angle') && acceptsGl(s('auto'), 'swangle'));
  assert.ok(acceptsGl(s('cpu'), 'swangle') && !acceptsGl(s('cpu'), 'angle'));
  assert.ok(acceptsGl(s('gpu'), 'angle') && !acceptsGl(s('gpu'), 'swangle'));
  assert.ok(!acceptsGl(s('auto'), undefined), 'a unit of unknown origin is not reused');
  assert.notEqual(variantKey('k', 'angle'), variantKey('k', 'swangle'));
  assert.equal(variantKey('k', 'angle'), variantKey('k', 'angle'));
});

test('only graphics-stack failures fall back to the CPU; scene errors do not', () => {
  for (const m of [
    'Error: WebGL: CONTEXT_LOST_WEBGL',
    'GPU process exited unexpectedly',
    'Target closed',
    'Error: Page crashed!',
    'Protocol error (Runtime.callFunctionOn): Session closed.',
    'ANGLE Metal device lost',
  ])
    assert.ok(looksLikeGpuFailure(m), m);
  for (const m of [
    'TypeError: Cannot read properties of undefined (reading "title")',
    'Error: ENOENT: no such file or directory, open hero.png',
    'simulated renderer failure',
    'delayRender() "Loading font" was called but not cleared after 28000ms',
  ])
    assert.ok(!looksLikeGpuFailure(m), m);
});

test('a kept film’s encoder must fit the mode', () => {
  assert.ok(acceptsEncoder('auto', null, 'h264_videotoolbox') && acceptsEncoder('auto', null, 'libx264'));
  assert.ok(acceptsEncoder('cpu', null, 'libx264') && !acceptsEncoder('cpu', null, 'h264_videotoolbox'));
  assert.ok(acceptsEncoder('gpu', null, 'h264_nvenc') && !acceptsEncoder('gpu', null, 'libx264'));
  assert.ok(!acceptsEncoder('gpu', 'h264_nvenc', 'h264_qsv') && acceptsEncoder('gpu', 'h264_qsv', 'h264_qsv'));
  assert.ok(!acceptsEncoder('auto', null, undefined), 'a record without an encoder is joined again');
});

test('WebGL renderer strings: software rasterizers are told apart from graphics cards', () => {
  assert.ok(isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)'));
  assert.ok(isSoftwareRenderer('llvmpipe (LLVM 15.0.7, 256 bits)'));
  assert.ok(isSoftwareRenderer('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)'));
  assert.ok(isSoftwareRenderer('no WebGL'));
  assert.ok(!isSoftwareRenderer('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)'));
  assert.ok(!isSoftwareRenderer('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)'));
});

// ---- executables ----------------------------------------------------------------------------------------

const macho = (cpu: number) => {
  const b = Buffer.alloc(32);
  b.writeUInt32LE(0xfeedfacf, 0);
  b.writeInt32LE(cpu, 4);
  return b;
};
const fat = (...cpus: number[]) => {
  const b = Buffer.alloc(8 + cpus.length * 20);
  b.writeUInt32BE(0xcafebabe, 0);
  b.writeUInt32BE(cpus.length, 4);
  for (const [i, c] of cpus.entries()) b.writeInt32BE(c, 8 + i * 20);
  return b;
};
const elf = (machine: number) => {
  const b = Buffer.alloc(64);
  Buffer.from([0x7f, 0x45, 0x4c, 0x46, 2, 1]).copy(b);
  b.writeUInt16LE(machine, 18);
  return b;
};
const pe = (machine: number) => {
  const b = Buffer.alloc(0x100);
  b.write('MZ', 0, 'latin1');
  b.writeUInt32LE(0x80, 0x3c);
  b.write('PE\0\0', 0x80, 'latin1');
  b.writeUInt16LE(machine, 0x84);
  return b;
};

test('executable headers: format and CPU of Mach-O, universal, ELF, PE and scripts', () => {
  assert.deepEqual(readExecutableHeader(macho(0x0100000c)), {format: 'mach-o', archs: ['arm64']});
  assert.deepEqual(readExecutableHeader(macho(0x01000007)), {format: 'mach-o', archs: ['x64']});
  assert.deepEqual(readExecutableHeader(fat(0x01000007, 0x0100000c)), {format: 'mach-o', archs: ['x64', 'arm64']});
  assert.deepEqual(readExecutableHeader(elf(0x3e)), {format: 'elf', archs: ['x64']});
  assert.deepEqual(readExecutableHeader(elf(0xb7)), {format: 'elf', archs: ['arm64']});
  assert.deepEqual(readExecutableHeader(pe(0x8664)), {format: 'pe', archs: ['x64']});
  assert.deepEqual(readExecutableHeader(pe(0xaa64)), {format: 'pe', archs: ['arm64']});
  assert.deepEqual(readExecutableHeader(Buffer.from('#!/bin/sh\n')), {format: 'script', archs: []});
  assert.deepEqual(readExecutableHeader(Buffer.from('hello world, not a program')), {format: 'unknown', archs: []});
  // A Java class file shares the universal-binary magic number but has a large "count".
  const java = Buffer.alloc(16);
  java.writeUInt32BE(0xcafebabe, 0);
  java.writeUInt32BE(52, 4);
  assert.equal(readExecutableHeader(java).format, 'unknown');
});

test('which CPUs can run what: native, emulated (Rosetta, Windows on Arm) or not at all', () => {
  assert.equal(archFit({format: 'mach-o', archs: ['arm64']}, 'darwin', 'arm64'), 'native');
  assert.equal(archFit({format: 'mach-o', archs: ['x64']}, 'darwin', 'arm64'), 'emulated');
  assert.equal(archFit({format: 'pe', archs: ['x64']}, 'win32', 'arm64'), 'emulated');
  assert.equal(archFit({format: 'elf', archs: ['x64']}, 'linux', 'arm64'), 'incompatible');
  assert.equal(archFit({format: 'elf', archs: ['arm64']}, 'linux', 'x64'), 'incompatible');
  assert.equal(archFit({format: 'script', archs: []}, 'linux', 'x64'), 'unknown');
});

test('checking an executable: missing, a folder, not executable, wrong system, wrong CPU, emulated', () => {
  const dir = tmpDir('docu exe ğü 目录 ');
  const write = (name: string, data: Buffer, mode = 0o755) => {
    const f = path.join(dir, name);
    fs.writeFileSync(f, data);
    fs.chmodSync(f, mode);
    return f;
  };
  const linux = {platform: 'linux' as const, arch: 'x64'};
  assert.match(checkExecutable(path.join(dir, 'nope'), '--x', linux).problems.join(), /--x .*nope does not exist/);
  assert.match(checkExecutable(dir, '--x', linux).problems.join(), /is not a file/);
  if (process.platform !== 'win32') {
    assert.match(checkExecutable(write('noexec', elf(0x3e), 0o644), '--x', linux).problems.join(), /is not executable/);
    assert.ok(checkExecutable(write('ok ffmpeg', elf(0x3e)), '--x', linux).ok, 'spaces and Unicode in the path are fine');
    assert.match(checkExecutable(write('mac', macho(0x0100000c)), '--x', linux).problems.join(), /is a macOS program, which linux cannot run/);
    assert.match(checkExecutable(write('arm', elf(0xb7)), '--x', linux).problems.join(), /built for arm64, but this computer is linux-x64\. Use a x64 build/);
    const emu = checkExecutable(write('intel', macho(0x01000007)), '--x', {platform: 'darwin', arch: 'arm64'});
    assert.ok(emu.ok);
    assert.match(emu.warnings.join(), /runs under emulation/);
  }
  assert.match(checkExecutable(write('tool', pe(0x8664)), '--x', {platform: 'win32', arch: 'x64'}).problems.join(), /is not a Windows program \(\.exe\)/);
});

test('a macOS app bundle resolves to the program inside it', () => {
  const app = path.join(tmpDir(), 'Some Browser.app');
  fs.mkdirSync(path.join(app, 'Contents', 'MacOS'), {recursive: true});
  fs.writeFileSync(path.join(app, 'Contents', 'MacOS', 'Some Browser'), '#!/bin/sh\n');
  fs.writeFileSync(path.join(app, 'Contents', 'MacOS', 'helper'), '#!/bin/sh\n');
  fs.writeFileSync(
    path.join(app, 'Contents', 'Info.plist'),
    '<plist><dict><key>CFBundleExecutable</key>\n<string>Some Browser</string><key>CFBundleShortVersionString</key><string>1.2.3</string></dict></plist>',
  );
  assert.equal(resolveAppBundle(app), path.join(app, 'Contents', 'MacOS', 'Some Browser'));
  assert.equal(resolveAppBundle('/not/an/app'), '/not/an/app');
});

test('an FFmpeg override is used by every call and named in messages; PATH lookup finds tools', () => {
  setToolPath('ffmpeg', process.execPath);
  assert.equal(toolLabel('ffmpeg'), `ffmpeg (${process.execPath})`);
  const r = runSync('ffmpeg', ['-e', 'process.stdout.write("from the override")']);
  assert.equal(r.stdout, 'from the override');
  setToolPath('ffmpeg', path.join(tmpDir(), 'missing-ffmpeg'));
  assert.match(runSync('ffmpeg', ['-version']).problem ?? '', /^ffmpeg \(.*missing-ffmpeg\) was not found/);
  setToolPath('ffmpeg', null);
  assert.equal(toolLabel('ffmpeg'), 'ffmpeg');
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, 'tool'), '');
  fs.writeFileSync(path.join(dir, 'tool.EXE'), '');
  assert.equal(findOnPath('tool', {PATH: `/nowhere:${dir}`}, 'linux'), path.join(dir, 'tool'));
  assert.equal(findOnPath('tool', {PATH: `C:\\nowhere;${dir}`, PATHEXT: '.EXE'}, 'win32'), path.join(dir, 'tool.EXE'));
  assert.equal(findOnPath('absent', {PATH: dir}, 'linux'), null);
});

// ---- encoders ---------------------------------------------------------------------------------------------

/** A fake FFmpeg: lists `listed` encoders; test encodes succeed for `working` ones. Records every call. */
function fakeFfmpeg(listed: string[], working: string[], calls: string[][] = []): RunSync {
  const ok = (stdout = ''): RunResult => ({ok: true, status: 0, signal: null, error: undefined, stdout, stderr: '', problem: null});
  return (_cmd, args) => {
    calls.push(args);
    if (args.includes('-encoders')) return ok(listed.map((e) => ` V....D ${e}  some encoder`).join('\n'));
    const enc = args[args.indexOf('-c:v') + 1] ?? '';
    return working.includes(enc)
      ? ok()
      : {
          ok: false,
          status: 1,
          signal: null,
          error: undefined,
          stdout: '',
          stderr: `[${enc}] No capable devices found`,
          problem: 'ffmpeg exited with status 1.',
        };
  };
}
const q = {preset: 'medium', crf: 18};

test('encoder choice: cpu tests nothing; auto prefers a working hardware encoder, else libx264 with the reason', () => {
  const calls: string[][] = [];
  assert.deepEqual(chooseEncoder({mode: 'cpu', explicit: null, asked: 'x', quality: q, runner: fakeFfmpeg([], [], calls)}), {
    encoder: 'libx264',
    reason: 'CPU encoding (x)',
    tests: [],
  });
  assert.equal(calls.length, 0);
  const hw = chooseEncoder({
    mode: 'auto',
    explicit: null,
    asked: 'x',
    quality: q,
    platform: 'linux',
    runner: fakeFfmpeg(['libx264', 'h264_nvenc', 'h264_vaapi'], ['h264_vaapi']),
  });
  assert.equal(hw.encoder, 'h264_vaapi');
  assert.deepEqual(
    hw.tests.map((t) => [t.encoder, t.ok]),
    [
      ['h264_nvenc', false],
      ['h264_qsv', false],
      ['h264_vaapi', true],
    ],
  );
  assert.match(hw.tests[0]?.problem ?? '', /No capable devices found/, 'listed but not working: the test encode says why');
  assert.equal(hw.tests[1]?.problem, 'not in this FFmpeg build');
  forgetEncoderTests();
  const none = chooseEncoder({mode: 'auto', explicit: null, asked: 'x', quality: q, platform: 'darwin', runner: fakeFfmpeg(['h264_videotoolbox'], [])});
  assert.equal(none.encoder, 'libx264');
  assert.match(none.reason, /no hardware encoder works here, so the CPU encodes \(h264_videotoolbox: ffmpeg exited/);
});

test('encoder choice: gpu and a named encoder are required; listing alone is not enough', () => {
  const runner = fakeFfmpeg(['h264_videotoolbox', 'h264_nvenc'], []);
  assert.throws(
    () => chooseEncoder({mode: 'gpu', explicit: null, asked: '--acceleration gpu', quality: q, platform: 'darwin', runner}),
    /--acceleration gpu needs a hardware H\.264 encoder, but none works here \(h264_videotoolbox: ffmpeg exited/,
  );
  assert.throws(
    () => chooseEncoder({mode: 'gpu', explicit: 'h264_qsv', asked: '--encoder h264_qsv', quality: q, runner}),
    /h264_qsv: not in this FFmpeg build/,
  );
  assert.equal(chooseEncoder({mode: 'cpu', explicit: 'libx264', asked: 'x', quality: q, runner}).encoder, 'libx264');
});

test('each encoder is tested once per FFmpeg and quality; the test uses the real encode options', () => {
  const calls: string[][] = [];
  const runner = fakeFfmpeg(['h264_videotoolbox'], ['h264_videotoolbox'], calls);
  testEncoder('h264_videotoolbox', q, runner);
  testEncoder('h264_videotoolbox', q, runner);
  assert.equal(calls.length, 1);
  const args = testEncodeArgs('h264_vaapi', q);
  const real = encoderArgs('h264_vaapi', q);
  assert.deepEqual(args.slice(3, 5), real.before, 'the device comes before the input');
  assert.ok(args.join(' ').includes(real.codec.join(' ')));
  assert.ok(args.join(' ').includes(`-vf ${real.filter}`));
  assert.deepEqual(encoderArgs('libx264', q).codec, ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p']);
  assert.ok(encoderArgs('h264_videotoolbox', q).codec.includes('-allow_sw'), 'VideoToolbox may not quietly use software');
  assert.deepEqual([videotoolboxQuality(18), videotoolboxQuality(28), videotoolboxQuality(0), videotoolboxQuality(60)], [75, 45, 100, 1]);
});

// ---- browsers ---------------------------------------------------------------------------------------------

test('browser mode follows the executable: headless shell or a full Chrome', () => {
  assert.equal(chromeModeOf('/x/chrome-headless-shell'), 'headless-shell');
  assert.equal(chromeModeOf('C:\\pw\\chrome-headless-shell.exe'), 'headless-shell');
  assert.equal(chromeModeOf('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'), 'chrome-for-testing');
  assert.equal(chromeModeOf('/usr/bin/chromium'), 'chrome-for-testing');
});

test('browser choice: Remotion’s own, a path, Playwright’s newest headless shell, or a clear error', async () => {
  const host = {platform: 'linux' as const, arch: process.arch};
  assert.deepEqual(await resolveBrowser(null, 'browser', {...host, root: tmpDir()}), {
    source: 'remotion',
    executable: null,
    chromeMode: 'headless-shell',
    version: null,
    warnings: [],
  });
  await assert.rejects(resolveBrowser('/no/such/chrome', '--browser-executable', host), /--browser-executable \/no\/such\/chrome does not exist/);
  await assert.rejects(resolveBrowser('system', 'ODK_BROWSER_EXECUTABLE', {...host, env: {PATH: tmpDir()}}), /ODK_BROWSER_EXECUTABLE system: no Google Chrome/);
  const pw = tmpDir();
  await assert.rejects(
    resolveBrowser('playwright', '--browser-executable', {...host, env: {PLAYWRIGHT_BROWSERS_PATH: pw}}),
    /no Playwright browser was found in/,
  );
  for (const [folder, sub] of [
    ['chromium_headless_shell-1200', 'chrome-headless-shell-linux64'],
    ['chromium_headless_shell-1255', 'chrome-headless-shell-linux64'],
    ['chromium-1300', 'chrome-linux64'],
  ] as const) {
    const d = path.join(pw, folder, sub);
    fs.mkdirSync(d, {recursive: true});
    const exe = path.join(d, folder.startsWith('chromium-') ? 'chrome' : 'chrome-headless-shell');
    fs.writeFileSync(exe, '#!/bin/sh\necho "Chromium 1.0"\n');
    fs.chmodSync(exe, 0o755);
  }
  const env = {PLAYWRIGHT_BROWSERS_PATH: pw};
  assert.equal(
    playwrightBrowserCandidates({...host, env})[0],
    path.join(pw, 'chromium_headless_shell-1255', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
  );
  if (process.platform !== 'win32') {
    const b = await resolveBrowser('playwright', '--browser-executable', {...host, env});
    assert.equal(b.source, 'playwright');
    assert.equal(b.chromeMode, 'headless-shell');
    assert.equal(b.version, 'Chromium 1.0');
    assert.match(b.warnings.join(), /not Remotion's tested browser/);
  }
});

test('a browser that hangs instead of telling its version is stopped with everything it started', async () => {
  if (process.platform === 'win32') return;
  const dir = tmpDir('docu hang ');
  const marker = path.join(dir, 'grandchild.pid');
  const exe = path.join(dir, 'fake-chrome');
  // Starts a grandchild that would outlive it, records its pid, then hangs.
  fs.writeFileSync(exe, `#!/bin/sh\nsleep 60 &\necho $! > '${marker}'\nwait\n`);
  fs.chmodSync(exe, 0o755);
  const t0 = Date.now();
  assert.equal(await browserVersion(exe, process.platform, 500), null);
  assert.ok(Date.now() - t0 < 5000, 'bounded by the time limit');
  const pid = Number(fs.readFileSync(marker, 'utf8'));
  await new Promise((r) => setTimeout(r, 100));
  assert.throws(() => process.kill(pid, 0), /ESRCH/, 'the grandchild is gone too');
});

test('on Windows the browser version is read from its folder, never by starting it', async () => {
  const dir = tmpDir();
  for (const v of ['158.0.8127.2', '159.0.8154.112', 'SetupMetrics']) fs.mkdirSync(path.join(dir, v));
  const exe = path.join(dir, 'chrome.exe');
  fs.writeFileSync(exe, 'not run');
  assert.equal(await browserVersion(exe, 'win32'), 'Chrome 159.0.8154.112');
  assert.equal(await browserVersion(path.join(tmpDir(), 'chrome.exe'), 'win32'), null);
});

// ---- doctor, budget, processes ----------------------------------------------------------------------------

function facts(over: Partial<EngineFacts> = {}): EngineFacts {
  const tool = {path: '/usr/bin/ffmpeg', overridden: false, version: 'ffmpeg version 8.1', archs: ['x64'], fit: 'native' as const, problems: []};
  return {
    support: supportFor('linux', 'x64'),
    os: 'Linux',
    cpus: 4,
    totalMemory: 8 * 1024 ** 3,
    freeMemory: 4 * 1024 ** 3,
    settings: resolveEngine({env: {}}),
    ffmpeg: tool,
    ffprobe: {...tool, path: '/usr/bin/ffprobe'},
    encoders: {listed: ['libx264'], candidates: ['h264_nvenc'], tests: null},
    browser: {source: 'remotion', executable: null, chromeMode: 'headless-shell', version: null, problems: [], warnings: []},
    probes: null,
    cache: null,
    gls: {gpu: 'angle-egl', cpu: 'swangle'},
    ...over,
  };
}

test('doctor: platform status, required GPU without one, bad overrides; the report is plain data', () => {
  assert.equal(supportFor('darwin', 'arm64').status, 'verified');
  assert.equal(supportFor('win32', 'x64').status, 'experimental');
  assert.equal(supportFor('freebsd', 'x64').status, 'unsupported');
  const plain = engineChecks(facts());
  assert.ok(
    plain.every((c) => c.level === 'note'),
    'nothing is required by default',
  );
  assert.ok(plain.some((c) => /doctor --probe/.test(c.label)));
  const gpu = engineChecks(
    facts({
      settings: resolveEngine({cli: {acceleration: 'gpu'}, env: {}}),
      probes: [{gl: 'angle-egl', ok: true, gpu: false, renderer: 'llvmpipe', ms: 300, problem: null}],
      encoders: {listed: ['libx264'], candidates: ['h264_nvenc'], tests: []},
    }),
  );
  assert.ok(gpu.some((c) => c.level === 'required' && !c.ok && /GPU rendering asked for \(--acceleration, command line\)/.test(c.label)));
  assert.ok(gpu.some((c) => c.level === 'required' && !c.ok && /Hardware encoding asked for/.test(c.label)));
  const badTool = engineChecks(facts({ffmpeg: {...facts().ffmpeg, problems: ['ODK_FFMPEG /x does not exist.']}}));
  assert.ok(badTool.some((c) => c.level === 'required' && !c.ok && /ODK_FFMPEG \/x does not exist/.test(c.label)));
  assert.doesNotThrow(() => JSON.stringify(facts()));
});

test('a CPU budget lowers the CPUs the concurrency is taken from', () => {
  const info = {
    platform: 'test',
    cpus: 8,
    cgroupCpus: null,
    totalMemory: 32 * 1024 ** 3,
    availableMemory: 16 * 1024 ** 3,
    memorySource: 'test',
    cgroupMemoryLimit: null,
    cgroupMemoryUsed: null,
  };
  assert.equal(decideConcurrency(info).concurrency, 4);
  const b = decideConcurrency(info, {cpuBudget: 2});
  assert.equal(b.concurrency, 1);
  assert.match(b.reasons[0] ?? '', /2 usable CPUs \(CPU budget 2 of 8\) → at most 1/);
  assert.throws(() => decideConcurrency(info, {cpuBudget: 2, requested: 3}), /--concurrency 3 is more than the 2 CPUs/);
  assert.throws(() => decideConcurrency(info, {cpuBudget: 0}), /--cpu-budget must be a whole number/);
});

test('child processes are read from ps, or PowerShell on Windows; none when neither answers', () => {
  const ps: RunSync = () => ({
    ok: true,
    status: 0,
    signal: null,
    error: undefined,
    stdout: '  10     1 /sbin/launchd\n  20    42 /opt/chrome-headless-shell --headless=old --user-data-dir=/tmp/a b\n  21    20 /opt/helper\n',
    stderr: '',
    problem: null,
  });
  assert.deepEqual(childProcesses(42, ps, 'linux'), [{pid: 20, command: '/opt/chrome-headless-shell --headless=old --user-data-dir=/tmp/a b'}]);
  const calls: string[] = [];
  const powershell: RunSync = (cmd, args) => {
    calls.push(`${cmd} ${args.at(-1)}`);
    return {
      ok: true,
      status: 0,
      signal: null,
      error: undefined,
      stdout: '7 42 C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe\r\n',
      stderr: '',
      problem: null,
    };
  };
  assert.deepEqual(childProcesses(42, powershell, 'win32'), [{pid: 7, command: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'}]);
  assert.match(calls[0] ?? '', /^powershell Get-CimInstance Win32_Process -Filter 'ParentProcessId=42'/);
  const fails: RunSync = () => ({ok: false, status: null, signal: null, error: undefined, stdout: '', stderr: '', problem: 'ps was not found.'});
  assert.deepEqual(childProcesses(42, fails, 'linux'), []);
});

test('removePath deletes read-only files and folders the owner cannot write to', () => {
  const dir = tmpDir();
  const inner = path.join(dir, 'units ğü', 'locked');
  fs.mkdirSync(inner, {recursive: true});
  const file = path.join(inner, 'artifact.mov');
  fs.writeFileSync(file, 'x');
  fs.linkSync(file, path.join(dir, 'units ğü', 'link.mov'));
  fs.chmodSync(file, 0o444);
  if (process.platform !== 'win32') fs.chmodSync(inner, 0o555);
  removePath(path.join(dir, 'units ğü'));
  assert.ok(!fs.existsSync(path.join(dir, 'units ğü')));
  assert.doesNotThrow(() => removePath(path.join(dir, 'never there')));
});

test('pnpm render draws GPU first: auto uses a real GPU, falls back to the CPU with the reason, GL is used as given', () => {
  const glOf = (r: ReturnType<typeof chooseGl>) => ('error' in r ? `error: ${r.error}` : r.gl);
  const stage = renderStage('auto', {gpuGl: null, cpuGl: 'swangle'}, 'darwin');
  const base = {explicit: null, mode: 'auto' as const, modeSet: false, stage};
  const gpu = {gl: 'angle' as const, ok: true, gpu: true, renderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M1)', problem: null};
  assert.deepEqual(chooseGl(base, gpu), {
    gl: 'angle',
    gpu: true,
    fallbackGl: 'swangle',
    note: 'drawing on the GPU (gl=angle: ANGLE (Apple, ANGLE Metal Renderer: Apple M1))',
  });

  const software = chooseGl(base, {...gpu, gpu: false, renderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'});
  assert.ok(!('error' in software) && software.gl === 'swangle' && !software.gpu && software.fallbackGl === null);
  assert.match(software.note, /CPU \(gl=swangle\): WebGL is software here \(.*SwiftShader/);
  const noStart = chooseGl(base, {...gpu, ok: false, gpu: false, renderer: null, problem: 'did not start within 60 s'});
  assert.ok(!('error' in noStart) && noStart.gl === 'swangle');
  assert.match(noStart.note, /browser did not start with gl=angle \(did not start within 60 s\)/);

  // gpu: required, no fallback; cpu: never probed.
  const required = {...base, mode: 'gpu' as const, modeSet: true, stage: renderStage('gpu', {gpuGl: null, cpuGl: 'swangle'}, 'linux')};
  assert.equal(glOf(chooseGl(required, {...gpu, gl: 'angle-egl'})), 'angle-egl');
  assert.deepEqual(chooseGl(required, {...gpu, gpu: false, renderer: 'llvmpipe'}), {error: 'The GPU was asked for, but WebGL is software here (llvmpipe).'});
  assert.deepEqual(chooseGl({...base, mode: 'cpu', modeSet: true}, null), {
    gl: 'swangle',
    gpu: false,
    fallbackGl: null,
    note: 'drawing on the CPU (gl=swangle)',
  });

  // GL set in .env keeps its old meaning and is not probed; it may not contradict a mode set on purpose.
  assert.deepEqual(chooseGl({...base, explicit: 'swangle'}, null), {gl: 'swangle', gpu: false, fallbackGl: null, note: 'drawing with gl=swangle (GL)'});
  assert.equal(glOf(chooseGl({...base, explicit: 'angle', mode: 'auto', modeSet: true}, null)), 'angle');
  assert.match(
    glOf(chooseGl({...base, explicit: 'swangle', mode: 'gpu', modeSet: true}, null)),
    /GL=swangle draws on the CPU, but the acceleration mode asks for the GPU/,
  );
  assert.deepEqual(chooseGl(base, null), {error: 'the GPU back end was not checked'});
});
