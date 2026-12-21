# Contributing

## Setup

Node.js 24 or 26 (24 is primary; `.nvmrc` names it) and pnpm. `package.json` pins the exact pnpm version; any pnpm 12 switches to it by itself.

```bash
pnpm install               # exact versions from pnpm-lock.yaml; never commit a package-lock.json
```

## Checks

```bash
pnpm check                 # Biome (lint, format, import order) + types + unit tests (about 10 s, no FFmpeg needed)
pnpm test:integration      # real FFmpeg on generated test media, and the project pipeline with a stand-in renderer (about 1 min)
pnpm test:python           # tools/voice.py with a fake voice; needs numpy only (pip install -r requirements-test.txt)
pnpm test:smoke            # real renders: all films list, 1 s of the starter, two stills, an assembly, the JSON demo in units (a few minutes)
pnpm test:smoke --full     # also the whole pnpm demo
```

| Script | What it does |
|---|---|
| `pnpm test` / `pnpm test:unit` | Unit tests in `tests/unit/` (Vitest, project `unit`), including the architecture test |
| `pnpm test:integration` | Tests in `tests/integration/` (Vitest, project `integration`) |
| `pnpm lint` | Biome's linter: correctness, unused imports and variables, suspicious code |
| `pnpm format` / `pnpm format:check` | Biome's formatter and import order, for `src/`, `scripts/`, `shared/`, `tests/` and the config files. The films and `tools/` keep their own style |
| `pnpm typecheck` | Strict TypeScript for `src/`, `scripts/` and `tests/` (`tsconfig.json`); for `shared/` and `films/starter` (`tsconfig.films.json`); the showcase films with strict mode off (`tsconfig.legacy.json`) |

Tests that need FFmpeg are skipped when it is missing, and the subtitle tests when FFmpeg has no libass. In CI, `REQUIRE_FFMPEG=1` and `REQUIRE_LIBASS=1` turn those skips into failures. No test needs an API key, the network (beyond installing), stock media or model weights.

CI runs in four tiers ([docs/ci.md](docs/ci.md)), without secrets: every push gets the fast checks on Linux with Node 24 (Tier 1); merges to `main`, release candidates and manual runs get real renders with Node 24 and 26 (Tier 2); the platform matrix (Linux, Windows, macOS on x64 and arm64, Docker) runs weekly and on demand (Tier 3); GPU hardware runs by hand on a self-hosted machine (Tier 4). GPU code paths are tested with a simulated graphics card and encoder: that proves the decisions, not the hardware. Do not mark a platform or GPU as supported in [docs/platform-support.md](docs/platform-support.md) without a real run there.

## How the code is built

[docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) describes the modules, the dependency direction and how a command runs. In short:

- `scripts/*.mjs` are the entry points the documentation names (`node scripts/render.mjs …`). Each checks the Node.js version and starts one command.
- `src/cli/commands/*.ts` read arguments and print. They never render, run FFmpeg or touch films themselves.
- The other modules in `src/` (`core`, `config`, `process`, `files`, `ffmpeg`, `assets`, `renderer`, `doctor`) do the work. They never print or exit, so they can be tested; a user error is a `ToolError`, which the CLI prints as a message and exit code 1.
- Node runs the `.ts` files directly (type stripping). There is no build step: write only TypeScript that can be erased (no `enum`, `namespace` or parameter properties; `tsconfig.json` enforces this) and import with the `.ts` extension.

`shared/` holds TypeScript used by all films in the browser: `useGsap` (the GSAP timeline moved by the frame number), `useLoaded` (load once, fail clearly, release the frame), `waitForFonts`, and small timing helpers. Change only what is the same for every film; a film's own camera, type and colours stay in its `src/lib.tsx`.

## Rules

- A new dependency needs a reason, a compatible licence and a test. A dependency's install script runs only if `pnpm-workspace.yaml` allows it.
- Keep the module boundaries; `tests/unit/architecture.test.ts` checks them.
- Do not weaken a check or a test to make it pass. A deliberate change of a picture needs a reviewed new reference, not an automatic refresh.
- Do not commit stock clips, narration, model files, generated photos or `.env`.
- Showcase films (`films/apple-50`, `films/yusuf`) are original production code; change them only for a demonstrated problem, and compare stills before and after.
