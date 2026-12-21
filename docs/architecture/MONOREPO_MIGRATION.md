# Moving to a monorepo, when it is needed

Today the repository is one package (see [ADR 0004](adr/0004-monorepo-deferred.md) for why). This page is the path for when a split is justified.

## Signals that it is time

- Another project wants to import a module (an SDK, the scene schema) as a dependency.
- A module needs its own version or release (published to npm).
- Code with a different runtime appears (a browser editor UI), with dependencies the CLI should not install.
- Plugins are written outside the core.

## Likely packages

| Package | From | Notes |
|---|---|---|
| `@open-docu-kit/core` | `src/core`, `src/config` (without `.env` loading) | no dependencies |
| `@open-docu-kit/ffmpeg` | `src/ffmpeg`, `src/process`, `src/files` | Node built-ins only |
| `@open-docu-kit/renderer` | `src/renderer` | Remotion as a dependency |
| `@open-docu-kit/assets` | `src/assets` | |
| `@open-docu-kit/scene-engine` | future `src/scene-engine` | the first likely candidate to publish |
| `open-docu-kit` (CLI) | `src/cli`, `src/doctor`, `scripts/` | depends on the others |
| films | `films/*` | stay as folders, or become private workspace packages if they need their own dependencies |

## Steps

1. Add `packages:` to `pnpm-workspace.yaml` (the file exists already).
2. Move one module at a time, starting with the one that has the outside consumer. The architecture test's table becomes the packages' `dependencies`; the test can then check `package.json` files instead of import paths.
3. Use `workspace:*` for internal dependencies. Each package gets `exports` pointing at its `.ts` sources while only this repository uses it.
4. A package that is published needs a build step (`tsc` emitting `.js` and `.d.ts`), because Node.js does not strip types inside `node_modules`.
5. Keep one lockfile and one CI workflow; run checks with `pnpm -r`. Add a task runner only per [ADR 0005](adr/0005-turborepo-deferred.md).

## What already makes this cheap

- Module boundaries are enforced now, so no module reaches into another's internals.
- Settings arrive as arguments, not from `process.env` in library code.
- Remotion is confined to one module.
- pnpm's isolated `node_modules` already catches undeclared dependencies.
