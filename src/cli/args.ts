// Command-line arguments: `--name` and `--name value` options, positional arguments, and `--`.
import {ToolError} from '../core/errors.ts';

export type ParsedArgs = {positional: string[]; flags: Set<string>; values: Map<string, string>};

/**
 * Splits `--name` and `--name value` options from positional arguments. `flags` take no value; `values` take
 * the next argument (or `--name=value`).
 *
 * pnpm passes a `--` typed after the script name on to the script (npm removed it). A leading `--` is
 * therefore ignored, so `pnpm run doctor -- --strict-assets` still sets the flag and `pnpm render -- FILM list`
 * means the same as `pnpm render FILM list`. A `--` later on ends the options: everything after it is positional.
 */
export function parseArgs(argv: string[], {flags = [], values = []}: {flags?: string[]; values?: string[]} = {}): ParsedArgs {
  const positional: string[] = [];
  const seen = new Set<string>();
  const vals = new Map<string, string>();
  for (let i = argv[0] === '--' ? 1 : 0; i < argv.length; i++) {
    const a = argv[i] ?? '';
    if (a === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--') && a.length > 2) {
      const [name = '', inline] = a.slice(2).split(/=(.*)/s, 2);
      if (flags.includes(name)) {
        if (inline !== undefined) throw new ToolError(`--${name} takes no value.`);
        seen.add(name);
      } else if (values.includes(name)) {
        const v = inline ?? argv[++i];
        if (v === undefined || (inline === undefined && v.startsWith('--'))) throw new ToolError(`--${name} needs a value.`);
        vals.set(name, v);
      } else {
        const known = [...flags, ...values].map((x) => `--${x}`).join(', ');
        throw new ToolError(`Unknown option --${name}.${known ? ` Known: ${known}` : ''}`);
      }
    } else positional.push(a);
  }
  return {positional, flags: seen, values: vals};
}
