# ADR 0003: one package, organised into modules

Status: accepted (2026-12-21)

## Context

The tooling lived in `scripts/` (entry points) and `scripts/lib/` (13 flat files). It was tested and worked, but the folder had no stated boundaries: any file could import any other, the environment was read in several places, and the Remotion import sat next to path helpers. Upcoming work (JSON scene engine, render cache, checkpoints, scheduling) needs clear places to go.

## Decision

Keep one package. Move the tooling into `src/` with modules by responsibility: `core`, `config`, `process`, `files`, `ffmpeg`, `assets`, `renderer`, `doctor`, `cli`. Responsibilities and the allowed dependency direction are in `../ARCHITECTURE.md` and enforced by `tests/unit/architecture.test.ts`.

- Modules are created only for code that exists. There is no `cache`, `scheduler`, `checkpoint` or `scene-engine` folder yet.
- No `utils` or `helpers` module. `core` holds only what every module needs (`ToolError`, validation).
- Settings are read from the environment only in `config` and `cli`; other modules take them as arguments.
- Remotion is imported only in `renderer`, and lazily, so commands that do not render never load it.
- The refactor kept behaviour: command names, arguments, output paths, encoding settings and messages stayed the same (except that hints now name pnpm). The tests from before the refactor were ported unchanged in what they assert, and the outputs were compared byte for byte (see `../IMPLEMENTATION_REPORT.md`).
- Runtime validation stays hand-written (`core/validation.ts`, `ffmpeg/edit.ts`). Zod was evaluated and not adopted: the current inputs are few, the validators are tested and give precise messages, and a runtime dependency is not justified yet. The JSON scene engine is the point to revisit this, because a published schema for scene files is then useful.

## Consequences

- Module boundaries are checked by a test, without a workspace or a build tool.
- Moving a module to a workspace package later is a folder move plus a `package.json` (see `../MONOREPO_MIGRATION.md`).
