// Small, dependency-free validation helpers shared by the command-line scripts.

/** An error caused by the user's input or environment. The CLI prints only its message (no stack). */
export class ToolError extends Error {
  /** @param {string} message @param {{hint?: string, cause?: unknown}} [options] */
  constructor(message, options = {}) {
    super(message, options.cause === undefined ? undefined : {cause: options.cause});
    this.name = 'ToolError';
    /** @type {string | undefined} */
    this.hint = options.hint;
  }
}

/** @param {unknown} v @returns {v is number} */
export const isFiniteNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/** @param {unknown} v @returns {v is Record<string, unknown>} */
export const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

const NUMBER_TEXT = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/**
 * Parses a number typed on the command line. Unlike `+text`, an empty string is not 0.
 * @param {string | undefined} text
 * @param {string} label what the number means, for the error message
 * @param {{min?: number, max?: number, integer?: boolean, positive?: boolean}} [rules]
 * @returns {number}
 */
export function parseNumber(text, label, rules = {}) {
  if (text === undefined || !NUMBER_TEXT.test(String(text).trim())) {
    throw new ToolError(`${label} must be a number, got ${text === undefined ? 'nothing' : JSON.stringify(text)}.`);
  }
  const n = Number(text);
  checkNumber(n, label, rules);
  return n;
}

/**
 * Throws a ToolError unless n follows the rules.
 * @param {unknown} n
 * @param {string} label
 * @param {{min?: number, max?: number, integer?: boolean, positive?: boolean}} [rules]
 */
export function checkNumber(n, label, rules = {}) {
  const problem = numberProblem(n, rules);
  if (problem) throw new ToolError(`${label} ${problem}.`);
}

/**
 * Returns why n breaks the rules, or null.
 * @param {unknown} n
 * @param {{min?: number, max?: number, integer?: boolean, positive?: boolean}} [rules]
 * @returns {string | null}
 */
export function numberProblem(n, {min, max, integer, positive} = {}) {
  if (!isFiniteNumber(n)) return `must be a finite number, got ${describe(n)}`;
  if (integer && !Number.isInteger(n)) return `must be a whole number, got ${n}`;
  if (positive && n <= 0) return `must be greater than 0, got ${n}`;
  if (min !== undefined && n < min) return `must be at least ${min}, got ${n}`;
  if (max !== undefined && n > max) return `must be at most ${max}, got ${n}`;
  return null;
}

/** @param {unknown} v */
export function describe(v) {
  if (typeof v === 'number') return String(v);
  if (v === undefined) return 'nothing';
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v);
  }
}
