// The shared start of every script in this folder: checks the Node.js version, then runs one command from
// src/cli. Kept as plain JavaScript so an old Node.js gets this message instead of a TypeScript error.
const MIN_MAJOR = 22;
const MIN_MINOR = 18;
const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
// Type stripping without a flag: 22.18+, 23.6+ and every later major (not 23.0 to 23.5).
if (major < MIN_MAJOR || (major === MIN_MAJOR && minor < MIN_MINOR) || (major === 23 && minor < 6)) {
  console.error(`Open Docu Kit needs Node.js ${MIN_MAJOR}.${MIN_MINOR} or newer; this is ${process.versions.node}. See .nvmrc and README.md.`);
  process.exit(1);
}

/** @param {import('../src/cli/run.ts').CommandName} name */
export async function start(name) {
  const {runCommand} = await import('../src/cli/run.ts');
  await runCommand(name, process.argv.slice(2));
}
