// Small, dependency-free checks of untrusted values: numbers typed on the command line and fields from JSON files.
import {ToolError} from './errors.ts';

export type NumberRules = {min?: number; max?: number; integer?: boolean; positive?: boolean};

export const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** A decimal number as text, optionally with an exponent; surrounding spaces are allowed. */
export const NUMBER_TEXT = /^\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?\s*$/;

/** Parses a number typed on the command line. Unlike `+text`, an empty string is not 0. */
export function parseNumber(text: string | undefined, label: string, rules: NumberRules = {}): number {
  if (text === undefined || !NUMBER_TEXT.test(String(text))) {
    throw new ToolError(`${label} must be a number, got ${text === undefined ? 'nothing' : JSON.stringify(text)}.`);
  }
  const n = Number(text);
  checkNumber(n, label, rules);
  return n;
}

/** Throws a ToolError unless n follows the rules. */
export function checkNumber(n: unknown, label: string, rules: NumberRules = {}): void {
  const problem = numberProblem(n, rules);
  if (problem) throw new ToolError(`${label} ${problem}.`);
}

/** Returns why n breaks the rules, or null. */
export function numberProblem(n: unknown, {min, max, integer, positive}: NumberRules = {}): string | null {
  if (!isFiniteNumber(n)) return `must be a finite number, got ${describe(n)}`;
  if (integer && !Number.isInteger(n)) return `must be a whole number, got ${n}`;
  if (positive && n <= 0) return `must be greater than 0, got ${n}`;
  if (min !== undefined && n < min) return `must be at least ${min}, got ${n}`;
  if (max !== undefined && n > max) return `must be at most ${max}, got ${n}`;
  return null;
}

/** A short text form of any value, for error messages. */
export function describe(v: unknown): string {
  if (typeof v === 'number') return String(v);
  if (v === undefined) return 'nothing';
  try {
    return JSON.stringify(v) ?? String(v);
  } catch {
    return String(v);
  }
}

/** "4G", "512M" or a number of bytes. */
export function parseBytes(text: string, label: string): number {
  const m = /^\s*(\d+(?:\.\d+)?)\s*([kKmMgG])?[bB]?\s*$/.exec(text);
  if (!m) throw new ToolError(`${label} must be a size like 4G or 512M (got "${text}").`);
  const n = Number(m[1]) * {k: 1024, m: 1024 ** 2, g: 1024 ** 3}[(m[2] ?? '').toLowerCase() as 'k' | 'm' | 'g'] || Number(m[1]);
  if (!(n > 0)) throw new ToolError(`${label} must be more than 0.`);
  return n;
}
