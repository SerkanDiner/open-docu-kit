# ADR 0006: Vitest for tests, Biome for lint and format

Status: accepted (2026-12-21)

## Context

Tests ran on Node's built-in test runner; lint was `tsc` over JSDoc-typed JavaScript; formatting was Prettier. With the tooling in TypeScript, the foundation work asked for a test runner and a linter/formatter fit for the next stage.

## Decision

**Vitest** (one dev dependency) with two projects, `unit` and `integration`, so they run separately with their own time limits. The smoke test stays a plain script (`tests/smoke/starter.ts`), because it runs real renders and is not a test suite. Tests use Node's `assert`, which they already used; Vitest's `onTestFinished` replaces per-test cleanup, and `test.skipIf` marks platform-specific tests. Vitest runs tests in forked processes (`pool: 'forks'`), because some tests send signals and change `process.exitCode`.

**Biome** (one dev dependency) replaces Prettier and the `tsc`-based lint. It lints and formats TypeScript, JavaScript and JSON in one fast tool, and orders imports. `tsc` stays as the type checker. Biome covers `src/`, `scripts/`, `shared/`, `tests/` and the config files; the films and the Python tools keep their own style.

Removed: Prettier, `tsconfig.scripts.json`.

## Consequences

- Biome does not format YAML (the CI workflow); it is kept tidy by hand.
- The dense one-line demo music score keeps its form with a `biome-ignore format` comment.
- Two React hooks in `shared/remotion.ts` deliberately run once per mount; the rule for effect dependencies is suppressed there with the reason, rather than changing film behaviour.
