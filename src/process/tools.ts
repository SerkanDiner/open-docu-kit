// Which program runs for "ffmpeg" and "ffprobe", and what an executable file is. An override replaces the
// name looked up on PATH for every call in this process. An executable is described from its header
// (Mach-O, ELF, PE), without running it, so a file built for another CPU is refused with a clear message
// instead of failing to start.
import fs from 'node:fs';
import path from 'node:path';

export type ToolName = 'ffmpeg' | 'ffprobe';
const overrides = new Map<string, string>();

/** Makes every later call of `name` run `file` instead (null: back to the name on PATH). */
export function setToolPath(name: ToolName, file: string | null): void {
  if (file) overrides.set(name, file);
  else overrides.delete(name);
}

/** The program to start for a command name: its override, or the name itself (found on PATH). */
export const toolPath = (command: string): string => overrides.get(command) ?? command;

/** How a command is named in messages: "ffmpeg", or "ffmpeg (/opt/ffmpeg/bin/ffmpeg)" when overridden. */
export const toolLabel = (command: string): string => {
  const p = overrides.get(command);
  return p ? `${command} (${p})` : command;
};

export type ExecutableFormat = 'mach-o' | 'elf' | 'pe' | 'script' | 'unknown';
/** CPU architectures in Node's names (process.arch). */
export type Arch = 'x64' | 'arm64' | 'ia32' | 'arm' | 'riscv64' | 'ppc64' | 's390x' | 'other';

export type ExecutableInfo = {format: ExecutableFormat; archs: Arch[]};

const MACHO_CPU: Record<number, Arch> = {16777223: 'x64', 16777228: 'arm64', 7: 'ia32', 12: 'arm'};
const ELF_MACHINE: Record<number, Arch> = {62: 'x64', 183: 'arm64', 3: 'ia32', 40: 'arm', 243: 'riscv64', 21: 'ppc64', 22: 's390x'};
const PE_MACHINE: Record<number, Arch> = {34404: 'x64', 43620: 'arm64', 332: 'ia32', 452: 'arm'};

/** Reads the format and architectures from the first bytes of an executable. Pure; for tests and files. */
export function readExecutableHeader(head: Buffer): ExecutableInfo {
  if (head.length >= 2 && head[0] === 0x23 && head[1] === 0x21) return {format: 'script', archs: []};
  if (head.length >= 8) {
    const be = head.readUInt32BE(0);
    const le = head.readUInt32LE(0);
    if (le === 0xfeedfacf || le === 0xfeedface) return {format: 'mach-o', archs: [MACHO_CPU[head.readInt32LE(4)] ?? 'other']};
    // Universal binary. Java class files share the magic number but never have so few entries.
    if ((be === 0xcafebabe || be === 0xcafebabf) && head.readUInt32BE(4) > 0 && head.readUInt32BE(4) < 16) {
      const n = head.readUInt32BE(4);
      const size = be === 0xcafebabf ? 32 : 20;
      const archs: Arch[] = [];
      for (let i = 0; i < n && 8 + i * size + 4 <= head.length; i++) archs.push(MACHO_CPU[head.readInt32BE(8 + i * size)] ?? 'other');
      return {format: 'mach-o', archs};
    }
  }
  if (head.length >= 20 && head[0] === 0x7f && head.toString('latin1', 1, 4) === 'ELF') {
    const machine = head[5] === 2 ? head.readUInt16BE(18) : head.readUInt16LE(18);
    return {format: 'elf', archs: [ELF_MACHINE[machine] ?? 'other']};
  }
  if (head.length >= 0x40 && head.toString('latin1', 0, 2) === 'MZ') {
    const pe = head.readUInt32LE(0x3c);
    if (pe + 6 <= head.length && head.toString('latin1', pe, pe + 4) === 'PE\0\0')
      return {format: 'pe', archs: [PE_MACHINE[head.readUInt16LE(pe + 4)] ?? 'other']};
    return {format: 'pe', archs: []};
  }
  return {format: 'unknown', archs: []};
}

/** How this computer can run a file built for `archs`. Rosetta 2 and Windows on Arm run x64 programs. */
export function archFit(info: ExecutableInfo, platform: NodeJS.Platform, hostArch: string): 'native' | 'emulated' | 'incompatible' | 'unknown' {
  if (!info.archs.length) return 'unknown';
  if (info.archs.includes(hostArch as Arch)) return 'native';
  if (hostArch === 'arm64' && info.archs.includes('x64') && (platform === 'darwin' || platform === 'win32')) return 'emulated';
  if (hostArch === 'x64' && info.archs.includes('ia32') && platform === 'win32') return 'emulated';
  return 'incompatible';
}

/**
 * The program inside a macOS app bundle ("/Applications/Google Chrome.app" → ".../Contents/MacOS/Google
 * Chrome"), so a bundle can be named directly. Any other path is returned unchanged.
 */
export function resolveAppBundle(file: string): string {
  if (!/\.app\/?$/.test(file) || !fs.existsSync(file) || !fs.statSync(file).isDirectory()) return file;
  const macos = path.join(file, 'Contents', 'MacOS');
  try {
    const plist = fs.readFileSync(path.join(file, 'Contents', 'Info.plist'), 'utf8');
    const name = /<key>CFBundleExecutable<\/key>\s*<string>([^<]+)<\/string>/.exec(plist)?.[1];
    if (name && fs.existsSync(path.join(macos, name))) return path.join(macos, name);
  } catch {
    // no readable Info.plist: fall back to the only program in Contents/MacOS
  }
  const files = fs.existsSync(macos) ? fs.readdirSync(macos) : [];
  return files.length === 1 ? path.join(macos, files[0] ?? '') : file;
}

export type ExecutableCheck = {path: string; ok: boolean; problems: string[]; warnings: string[]; info: ExecutableInfo | null};

/**
 * Checks that `file` can be started here: it exists, is a file, may be executed, and is built for this CPU
 * (or one it emulates). Never runs it. `what` names it in messages ("--ffmpeg-executable").
 */
export function checkExecutable(file: string, what: string, host: {platform: NodeJS.Platform; arch: string} = process): ExecutableCheck {
  const resolved = resolveAppBundle(path.resolve(file));
  const problems: string[] = [];
  const warnings: string[] = [];
  let info: ExecutableInfo | null = null;
  if (!fs.existsSync(resolved)) problems.push(`${what} ${resolved} does not exist.`);
  else if (!fs.statSync(resolved).isFile()) problems.push(`${what} ${resolved} is not a file.`);
  else {
    if (host.platform !== 'win32')
      try {
        fs.accessSync(resolved, fs.constants.X_OK);
      } catch {
        problems.push(`${what} ${resolved} is not executable (chmod +x, or check the mount options).`);
      }
    else if (!/\.(exe|com)$/i.test(resolved)) problems.push(`${what} ${resolved} is not a Windows program (.exe).`);
    const fd = fs.openSync(resolved, 'r');
    try {
      const head = Buffer.alloc(4096);
      const n = fs.readSync(fd, head, 0, head.length, 0);
      info = readExecutableHeader(head.subarray(0, n));
    } finally {
      fs.closeSync(fd);
    }
    const expected = host.platform === 'darwin' ? 'mach-o' : host.platform === 'win32' ? 'pe' : 'elf';
    const FORMAT_NAMES: Record<ExecutableFormat, string> = {'mach-o': 'macOS', elf: 'Linux', pe: 'Windows', script: 'script', unknown: 'unknown'};
    if (info.format !== expected && info.format !== 'script' && info.format !== 'unknown')
      problems.push(`${what} ${resolved} is a ${FORMAT_NAMES[info.format]} program, which ${host.platform} cannot run.`);
    else {
      const fit = archFit(info, host.platform, host.arch);
      if (fit === 'incompatible')
        problems.push(
          `${what} ${resolved} is built for ${info.archs.join(', ')}, but this computer is ${host.platform}-${host.arch}. Use a ${host.arch} build.`,
        );
      else if (fit === 'emulated')
        warnings.push(`${what} is built for ${info.archs.join(', ')} and runs under emulation here, which is slower. A ${host.arch} build is better.`);
    }
  }
  return {path: resolved, ok: problems.length === 0, problems, warnings, info};
}

/**
 * The file a command name runs when it is not overridden: the first match on PATH (with PATHEXT's
 * extensions on Windows), or null. For reports only; running a command still lets the system find it.
 */
export function findOnPath(command: string, env: Record<string, string | undefined>, platform: NodeJS.Platform = process.platform): string | null {
  const delimiter = platform === 'win32' ? ';' : ':';
  const exts = platform === 'win32' ? (env.PATHEXT ?? '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean) : [''];
  for (const dir of (env.PATH ?? env.Path ?? '').split(delimiter).filter(Boolean))
    for (const ext of exts) {
      const file = path.join(dir, command + ext);
      try {
        if (fs.statSync(file).isFile()) return file;
      } catch {
        // not here
      }
    }
  return null;
}
