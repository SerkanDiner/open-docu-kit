// Errors every module may throw. No imports: core depends on nothing.

/** An error caused by the user's input or environment. The CLI prints only its message and hint (no stack). */
export class ToolError extends Error {
  readonly hint: string | undefined;

  constructor(message: string, options: {hint?: string; cause?: unknown} = {}) {
    super(message, options.cause === undefined ? undefined : {cause: options.cause});
    this.name = 'ToolError';
    this.hint = options.hint;
  }
}

/** The message of anything thrown, for error text. */
export const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));
