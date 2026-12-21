// The common frame of every command-line script: run, print a clear message on failure, set the exit code.
import {interruptedExitCode} from './output.mjs';
import {ToolError} from './validation.mjs';

/**
 * Runs `main` and sets the exit code: unchanged (0) when it finishes, 1 when it throws, 130/143 when it was interrupted. A ToolError prints only its message and hint;
 * any other error is a bug and prints its stack.
 * @param {() => Promise<void> | void} main
 */
export async function runCli(main) {
  try {
    await main();
  } catch (e) {
    if (e instanceof ToolError) {
      console.error(e.message);
      if (e.hint) console.error(e.hint);
    } else {
      console.error(e);
    }
    process.exitCode = interruptedExitCode() || 1;
  }
}

/**
 * Splits `--name` and `--name value` options from positional arguments.
 * @param {string[]} argv
 * @param {{flags?: string[], values?: string[]}} spec flags take no value; values take the next argument
 * @returns {{positional: string[], flags: Set<string>, values: Map<string, string>}}
 */
export function parseArgs(argv, {flags = [], values = []} = {}) {
  const positional = [];
  const seen = new Set();
  const vals = new Map();
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--') && a.length > 2) {
      const [name, inline] = a.slice(2).split(/=(.*)/s, 2);
      if (flags.includes(name)) {
        if (inline !== undefined) throw new ToolError(`--${name} takes no value.`);
        seen.add(name);
      } else if (values.includes(name)) {
        const v = inline ?? argv[++i];
        if (v === undefined || (inline === undefined && v.startsWith('--'))) throw new ToolError(`--${name} needs a value.`);
        vals.set(name, v);
      } else {
        throw new ToolError(
          `Unknown option --${name}.${flags.length + values.length ? ' Known: ' + [...flags, ...values].map((x) => '--' + x).join(', ') : ''}`,
        );
      }
    } else positional.push(a);
  }
  return {positional, flags: seen, values: vals};
}
