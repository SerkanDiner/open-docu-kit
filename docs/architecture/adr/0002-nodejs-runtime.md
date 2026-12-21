# ADR 0002: Node.js as the runtime, TypeScript without a build step

Status: accepted (2026-12-21)

## Context

The kit drives Remotion (a Node.js library that controls headless Chrome) and FFmpeg. The tooling was JavaScript with JSDoc types. The foundation work asked whether to stay on Node.js and how to write the tooling in TypeScript.

## Decision

Stay on Node.js. Do not adopt Bun or Deno.

- Remotion supports Node.js; its renderer, bundler and browser handling are tested there. Another runtime would put the most important dependency on an unsupported path for no measured gain: the time goes into Chrome and FFmpeg, not the runtime (see the benchmark in `../IMPLEMENTATION_REPORT.md`).
- Supported versions: Node.js 22.18 or newer, which covers the active LTS releases 22, 24 and 26. `.nvmrc` names 26 for development. CI tests 22, 24 and 26.
- The tooling is TypeScript in `src/`, run directly by Node.js through type stripping (unflagged since 22.18). No build step, no `dist/`, no `tsx` or `ts-node`. `tsconfig.json` sets `erasableSyntaxOnly` and `verbatimModuleSyntax`, so code that type stripping cannot run (enums, namespaces, parameter properties, imports of types without `type`) is a type error.
- `scripts/start.mjs` is plain JavaScript and checks the Node.js version before loading any TypeScript, so an old Node.js gets a clear message instead of a syntax error.
- `tsc` is the type checker only (`noEmit`).

## Consequences

- Node.js 20 is no longer supported (it reached end of life in April 2026). The doctor reports anything older than 22.18 as an error.
- If the kit is ever published as a library for others to import, a build step will be needed then, because Node.js does not strip types inside `node_modules`.
- Stack traces point to the `.ts` source lines directly.
