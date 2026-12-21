// The common frame of every command: load .env, run, print a clear message on failure, set the exit code.
import path from 'node:path';
import {resolveEngine} from '../config/engine.ts';
import {loadDotEnv} from '../config/env.ts';
import {ROOT} from '../config/paths.ts';
import {ToolError} from '../core/errors.ts';
import {interruptedExitCode} from '../files/output.ts';
import {applyTools} from './engine.ts';

export type Command = {
  main: (argv: string[]) => Promise<void> | void;
  /** Exit as soon as the command is done, even if a library left timers or sockets open (Remotion does). */
  exitWhenDone?: boolean;
};

/** Each command is loaded only when it runs, so a quick command never loads the renderer. */
export const COMMANDS = {
  assemble: () => import('./commands/assemble.ts'),
  'demo-music': () => import('./commands/demo-music.ts'),
  doctor: () => import('./commands/doctor.ts'),
  pexels: () => import('./commands/pexels.ts'),
  project: () => import('./commands/project.ts'),
  render: () => import('./commands/render.ts'),
  setup: () => import('./commands/setup.ts'),
  sheet: () => import('./commands/sheet.ts'),
} satisfies Record<string, () => Promise<Command>>;

export type CommandName = keyof typeof COMMANDS;

/**
 * Runs `main` and sets the exit code: unchanged (0) when it finishes, 1 when it throws, 130/143 when it was
 * interrupted. A ToolError prints only its message and hint; any other error is a bug and prints its stack.
 */
export async function runCli(main: () => Promise<void> | void): Promise<void> {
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
 * Loads .env (values already in the environment win), applies ODK_FFMPEG and ODK_FFPROBE to every command
 * (doctor reports a bad one instead), then runs the command with its arguments.
 */
export async function runCommand(name: CommandName, argv: string[]): Promise<void> {
  loadDotEnv(path.join(ROOT, '.env'), process.env);
  const command: Command = await COMMANDS[name]();
  await runCli(() => {
    if (name !== 'doctor') applyTools(resolveEngine({env: process.env}));
    return command.main(argv);
  });
  if (command.exitWhenDone) process.exit();
}
