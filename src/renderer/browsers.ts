// Which browser draws the frames. By default Remotion's own Chrome Headless Shell, the build its version is
// tested with. It can be replaced by a path, or by a keyword: "system" (an installed Google Chrome or
// Chromium) or "playwright" (a browser Playwright downloaded; Playwright itself is not needed). Another browser
// may draw differently: Remotion warns that other Chrome versions are less deterministic.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from '../config/paths.ts';
import {ToolError} from '../core/errors.ts';
import {run} from '../process/run.ts';
import {checkExecutable} from '../process/tools.ts';

export type ChromeMode = 'headless-shell' | 'chrome-for-testing';
export type BrowserSource = 'remotion' | 'system' | 'playwright' | 'path';

export type BrowserChoice = {
  source: BrowserSource;
  /** null: Remotion's own, which Remotion finds (and downloads once if missing) */
  executable: string | null;
  chromeMode: ChromeMode;
  /** e.g. "Google Chrome 159.0.8154.112"; null when it could not be read */
  version: string | null;
  warnings: string[];
};

type Env = Record<string, string | undefined>;
type Host = {platform: NodeJS.Platform; arch: string; env: Env};

/**
 * Remotion's mode for an executable: Chrome Headless Shell runs with --headless=old, a full Chrome (or
 * Chrome for Testing, or Chromium) with --headless=new.
 */
export const chromeModeOf = (executable: string): ChromeMode =>
  /headless[_-]shell/i.test(path.basename(executable)) ? 'headless-shell' : 'chrome-for-testing';

const exists = (p: string) => {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

/** Remotion's downloaded Chrome Headless Shell in node_modules/.remotion, if it is there. */
export function remotionBrowser(root = ROOT): {executable: string; version: string} | null {
  const base = path.join(root, 'node_modules', '.remotion', 'chrome-headless-shell');
  if (!fs.existsSync(base)) return null;
  for (const version of fs.readdirSync(base).sort().reverse())
    for (const plat of fs.existsSync(path.join(base, version)) ? fs.readdirSync(path.join(base, version)) : []) {
      const dir = path.join(base, version, plat, `chrome-headless-shell-${plat}`);
      for (const name of ['chrome-headless-shell', 'chrome-headless-shell.exe'])
        if (exists(path.join(dir, name))) return {executable: path.join(dir, name), version};
    }
  return null;
}

/** Where Google Chrome and Chromium are usually installed. The first that exists is used. */
export function systemBrowserCandidates({platform, env}: Host): string[] {
  if (platform === 'darwin') {
    const apps = ['Google Chrome.app/Contents/MacOS/Google Chrome', 'Chromium.app/Contents/MacOS/Chromium'];
    return [...apps.map((a) => path.join('/Applications', a)), ...(env.HOME ? apps.map((a) => path.join(env.HOME ?? '', 'Applications', a)) : [])];
  }
  if (platform === 'win32') {
    const roots = [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter((r): r is string => Boolean(r));
    return roots.map((r) => path.win32.join(r, 'Google', 'Chrome', 'Application', 'chrome.exe'));
  }
  const names = ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser'];
  const dirs = (env.PATH ?? '/usr/bin:/usr/local/bin').split(path.delimiter).filter(Boolean);
  return dirs.flatMap((d) => names.map((n) => path.join(d, n)));
}

/** Playwright's download folder (PLAYWRIGHT_BROWSERS_PATH or its default per platform). */
export function playwrightDir({platform, env}: Host): string | null {
  if (env.PLAYWRIGHT_BROWSERS_PATH && env.PLAYWRIGHT_BROWSERS_PATH !== '0') return env.PLAYWRIGHT_BROWSERS_PATH;
  if (platform === 'darwin') return env.HOME ? path.join(env.HOME, 'Library', 'Caches', 'ms-playwright') : null;
  if (platform === 'win32') return env.LOCALAPPDATA ? path.win32.join(env.LOCALAPPDATA, 'ms-playwright') : null;
  return env.XDG_CACHE_HOME ? path.join(env.XDG_CACHE_HOME, 'ms-playwright') : env.HOME ? path.join(env.HOME, '.cache', 'ms-playwright') : null;
}

/**
 * Browsers Playwright downloaded, newest revision first, headless shells before full builds (they are what
 * Remotion's own browser is). Only folders named chromium_headless_shell-N and chromium-N are looked at.
 */
export function playwrightBrowserCandidates(host: Host): string[] {
  const dir = playwrightDir(host);
  if (!dir || !fs.existsSync(dir)) return [];
  const rev = (name: string) => Number(/-(\d+)$/.exec(name)?.[1] ?? 0);
  const folders = fs.readdirSync(dir).filter((f) => /^chromium(_headless_shell)?-\d+$/.test(f));
  folders.sort((a, b) => Number(b.startsWith('chromium_headless_shell')) - Number(a.startsWith('chromium_headless_shell')) || rev(b) - rev(a));
  const out: string[] = [];
  for (const f of folders) {
    const base = path.join(dir, f);
    for (const sub of fs.readdirSync(base)) {
      const s = path.join(base, sub);
      out.push(
        path.join(s, 'chrome-headless-shell'),
        path.join(s, 'chrome-headless-shell.exe'),
        path.join(s, 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
        path.join(s, 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
        path.join(s, 'chrome'),
        path.join(s, 'chrome.exe'),
      );
    }
  }
  return out.filter(exists);
}

/**
 * The version a browser reports. On macOS it is read from the app's Info.plist when the executable is in a
 * bundle; otherwise `--version` is run (bounded; Chrome on Windows prints nothing, so it may be null).
 */
export async function browserVersion(executable: string, platform: NodeJS.Platform = process.platform, timeoutMs = 10_000): Promise<string | null> {
  const contents = executable.split(`${path.sep}Contents${path.sep}MacOS${path.sep}`)[0];
  if (contents && contents !== executable) {
    try {
      const plist = fs.readFileSync(path.join(contents, 'Contents', 'Info.plist'), 'utf8');
      const name = /<key>CFBundleName<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1];
      const v = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1];
      if (v) return `${name ?? 'Chrome'} ${v}`;
    } catch {
      // fall back to --version
    }
  }
  if (platform === 'win32') {
    // chrome.exe --version opens a browser window instead of printing: read the versioned folder beside it.
    try {
      const versions = fs
        .readdirSync(path.dirname(executable))
        .filter((n) => /^\d+\.\d+\.\d+\.\d+$/.test(n))
        .sort((a, b) => a.localeCompare(b, 'en', {numeric: true}));
      return versions.length ? `Chrome ${versions.at(-1)}` : null;
    } catch {
      return null;
    }
  }
  // In its own process group: a program that hangs instead of answering is stopped with all it started.
  const r = await run(executable, ['--version'], {timeoutMs, group: true});
  const line = (r.stdout || '').trim().split('\n')[0]?.trim();
  return r.ok && line ? line : null;
}

/**
 * Turns the browser setting into a browser to start: null or "remotion" is Remotion's own; "system" and
 * "playwright" are looked up; anything else is a path. Throws a ToolError naming the setting when the browser
 * is missing or cannot run here (wrong CPU, not executable).
 */
export async function resolveBrowser(
  setting: string | null,
  asked: string,
  o: {platform?: NodeJS.Platform; arch?: string; env?: Env; root?: string} = {},
): Promise<BrowserChoice> {
  const host: Host = {platform: o.platform ?? process.platform, arch: o.arch ?? process.arch, env: o.env ?? {}};
  if (setting === null || setting === 'remotion') {
    const own = remotionBrowser(o.root);
    return {source: 'remotion', executable: null, chromeMode: 'headless-shell', version: own ? `Chrome Headless Shell ${own.version}` : null, warnings: []};
  }
  let source: BrowserSource = 'path';
  let file = setting;
  if (setting === 'system' || setting === 'playwright') {
    source = setting;
    const found = (setting === 'system' ? systemBrowserCandidates(host) : playwrightBrowserCandidates(host)).find(exists);
    if (!found)
      throw new ToolError(
        setting === 'system'
          ? `${asked} system: no Google Chrome or Chromium was found in the usual places.`
          : `${asked} playwright: no Playwright browser was found${playwrightDir(host) ? ` in ${playwrightDir(host)}` : ''}.`,
        {
          hint:
            setting === 'system'
              ? 'Install Google Chrome, or give the full path to a browser.'
              : 'Run "npx playwright install chromium-headless-shell", set PLAYWRIGHT_BROWSERS_PATH, or give the full path.',
        },
      );
    file = found;
  }
  const check = checkExecutable(file, asked, host);
  if (!check.ok) throw new ToolError(check.problems.join(' '), {hint: 'Leave the browser setting empty to use Remotion’s own browser.'});
  const warnings = [...check.warnings];
  warnings.push(
    `${asked}: frames are drawn by ${check.path}, not Remotion's tested browser; output can differ slightly from it, and cached units of the two are kept apart.`,
  );
  return {source, executable: check.path, chromeMode: chromeModeOf(check.path), version: await browserVersion(check.path, host.platform), warnings};
}
