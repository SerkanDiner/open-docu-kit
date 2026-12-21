# Foundation plan

The plan for the architecture and tooling foundation (December 2026), written after the audit and before the changes. What was actually done, with measurements, is in [IMPLEMENTATION_REPORT.md](IMPLEMENTATION_REPORT.md).

## Audit (state on `main` at aedb9ef)

| Area | Found |
|---|---|
| Package manager | npm, `package-lock.json`. `postinstall` runs `scripts/setup.mjs` (MapLibre worker copy, placeholder photos) |
| Runtime | Node.js; `engines` said `>=20`, but the tests already needed 22.18 (TypeScript in `shared/` loaded directly) |
| Tooling code | `scripts/*.mjs` entry points and 13 flat modules in `scripts/lib/`, JavaScript with JSDoc types, checked by `tsc` (`tsconfig.scripts.json`) |
| Boundaries | None stated. `process.env` read in four files; Remotion imported next to path helpers; a separate `scripts/env.mjs` and `scripts/png.mjs` outside `lib/` |
| Tests | 80 unit tests and 14 integration tests on `node:test`; a Python suite; a smoke script with real renders |
| Lint and format | `tsc` as lint, Prettier for format |
| CI | Ubuntu, Node 22 and 24: check, integration, Python, smoke, audit |
| Films | starter (strict TypeScript), two dense showcase films (`tsconfig.legacy.json`, strict off) |
| Duplicated logic | Small: the Node.js minimum in two places; `.env` parsing once. No large duplication |
| Reliability | Phase 1 already made process execution, staged output and cleanup sound. Gaps: `setup.mjs` silently skipped a missing `maplibre-gl` and found it by a fixed path; doctor did not check the map worker |

Baseline measured on an Apple M1 (8 GB), Node 26.13, npm 11.20, FFmpeg 6.1.4; see the report.

## Target

One package; tooling in `src/` modules with a checked dependency direction (see [ARCHITECTURE.md](ARCHITECTURE.md)); pnpm; TypeScript run without a build step; Vitest; Biome; CI on pnpm.

## Steps, each kept working

1. **Baseline.** Clean clone of `main`: install, doctor, usage error, list, stills, 2 s and 8 s renders, demo music, assembly; timings, peak memory, checksums of every output.
2. **pnpm.** `pnpm import` from the npm lockfile (same versions); pin `packageManager`; review install scripts (`allowBuilds`); confirm the MapLibre worker and every film still bundle under the isolated `node_modules`.
3. **Modules.** Move `scripts/lib/*.mjs` into `src/<module>/*.ts` one responsibility at a time, keeping every exported function's behaviour; turn `scripts/*.mjs` into two-line entry points; read the environment once in `config`.
4. **Tests.** Port the tests to Vitest with the same assertions; add the architecture test and tests for the new setup and doctor checks.
5. **Lint and format.** Biome over the tooling, `shared/` and tests; not over the films.
6. **CI.** pnpm with a frozen lockfile and store cache; Node 22/24/26; macOS; Windows for information; smoke test separate.
7. **Measure again** under the same conditions; compare checksums.
8. **Document**: this plan, the architecture, the ADRs, the migration path, the report.

## Not in scope

Microservices, a queue, a database, Turborepo/Nx/Bazel/Lerna, Bun/Deno, a web app, replacing Remotion or FFmpeg, unrelated dependency upgrades, plugin systems, and empty modules for future features. The showcase films are not edited.

## Risks considered

| Risk | Handling |
|---|---|
| A film depends on a hoisted package | Bundle every film and render stills of the showcase films under pnpm |
| Type stripping cannot run some TypeScript | `erasableSyntaxOnly` makes it a type error |
| A refactor changes output | Byte comparison of stills, video, music and the assembled film against the baseline |
| `pnpm doctor` is pnpm's command | Document `pnpm run doctor` everywhere |
| Windows | Not verified; CI collects evidence without blocking |
