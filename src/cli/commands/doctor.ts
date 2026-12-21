// pnpm run doctor [--strict-assets]: checks this computer. Exits with 1 when something required is missing;
// optional things only print a warning. It never downloads anything.
import os from 'node:os';
import {readConfig, renderSettings} from '../../config/env.ts';
import {ROOT} from '../../config/paths.ts';
import {type Check, collectChecks, doctorExitCode} from '../../doctor/checks.ts';
import {parseArgs} from '../args.ts';

const line = (c: Check): void => {
  const tag = c.level === 'note' ? ' note ' : c.ok ? '  ok  ' : c.level === 'required' ? ' MISS ' : ' warn ';
  console.log(tag + c.label + (c.level !== 'note' && !c.ok ? `   [needed for: ${c.group}]` : '') + (!c.ok && c.hint ? `\n        ${c.hint}` : ''));
};

export function main(argv: string[]): void {
  const {flags} = parseArgs(argv, {flags: ['strict-assets']});
  const checks = collectChecks({
    root: ROOT,
    env: process.env,
    nodeVersion: process.versions.node,
    totalMem: os.totalmem(),
    cpus: os.cpus().length,
    strictAssets: flags.has('strict-assets') || readConfig(process.env).strictAssets,
    settings: renderSettings,
  });
  console.log('Needed');
  checks.filter((c) => c.level === 'required').forEach(line);
  console.log('Optional');
  checks.filter((c) => c.level === 'optional').forEach(line);
  const notes = checks.filter((c) => c.level === 'note');
  if (notes.length) {
    console.log('Notes');
    notes.forEach(line);
  }
  const code = doctorExitCode(checks);
  console.log(code ? '\nSomething needed is missing (see MISS above).' : '\nAll needed parts are there.');
  if (code) process.exitCode = 1;
}
