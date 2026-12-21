// Checks this computer: npm run doctor [-- --strict-assets]
// Exits with 1 when something required is missing; optional things only print a warning.
// It never downloads anything.
import os from 'node:os';
import {ROOT, renderSettings} from './env.mjs';
import {parseArgs, runCli} from './lib/cli.mjs';
import {collectChecks, doctorExitCode} from './lib/doctor.mjs';

runCli(() => {
  const {flags} = parseArgs(process.argv.slice(2), {flags: ['strict-assets']});
  const checks = collectChecks({
    root: ROOT,
    env: process.env,
    nodeVersion: process.versions.node,
    totalMem: os.totalmem(),
    cpus: os.cpus().length,
    strictAssets: flags.has('strict-assets') || process.env.STRICT_ASSETS === '1',
    settings: renderSettings,
  });
  /** @param {import('./lib/doctor.mjs').Check} c */
  const line = (c) => {
    const tag = c.level === 'note' ? ' note ' : c.ok ? '  ok  ' : c.level === 'required' ? ' MISS ' : ' warn ';
    console.log(tag + c.label + (c.level !== 'note' && !c.ok ? `   [needed for: ${c.group}]` : '') + (!c.ok && c.hint ? '\n        ' + c.hint : ''));
  };
  console.log('Needed');
  checks.filter((c) => c.level === 'required').forEach(line);
  console.log('Optional');
  checks.filter((c) => c.level === 'optional').forEach(line);
  const notes = checks.filter((c) => c.level === 'note');
  if (notes.length) (console.log('Notes'), notes.forEach(line));
  const code = doctorExitCode(checks);
  console.log(code ? '\nSomething needed is missing (see MISS above).' : '\nAll needed parts are there.');
  if (code) process.exitCode = 1;
});
