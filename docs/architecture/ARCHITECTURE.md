# Architecture

Open Docu Kit is one package with two kinds of code:

- **Film code**, which Remotion bundles and runs in a headless Chrome: `films/*/src` and `shared/`.
- **Tooling**, which runs in Node.js and drives Remotion, FFmpeg and the files: `scripts/` and `src/`.

The two never import each other. A film knows nothing about the CLI, and the CLI only knows a film by its folder (`films/NAME/src/index.tsx`).

## Layout

```text
scripts/            entry points: node scripts/render.mjs …  (pnpm render … runs these)
  start.mjs         checks the Node.js version, then starts one command from src/cli
src/
  cli/              arguments, command dispatch, printing, exit codes
    commands/       one file per command: assemble, render, doctor, setup, sheet, pexels, demo-music, project
  doctor/           what `pnpm run doctor` checks, including the render engine's report (engine.ts: platform status, settings, programs, probes)
  pipeline/         a project render from start to end: plan → reuse or render each unit → join → publish; acceleration.ts: GPU/CPU attempts, which cached drawings a mode accepts, what counts as a graphics failure
  project/          project films declared in JSON: checking, compiling to frames, render units and their keys
  cache/            the local render cache: verified units by content key, quarantine, pruning
  checkpoint/       the state of a render run on disk, so an interrupted run can continue
  resources/        how many frames to render at once from CPUs and memory; measuring a render's memory
  renderer/         Remotion: bundling, browser, compositions, stills, video pieces, project units; frame math; browsers.ts: which browser (Remotion's, system, Playwright, a path) and its version
  ffmpeg/           ffprobe, FFmpeg capabilities, the edit file, the assembly graph, assembling, joining units, contact sheets; encoders.ts: H.264 encoders, their options and the test encode that decides whether one works
  assets/           photos and placeholders, the asset registry (assets.json: checks, made models, attribution), setup after install (MapLibre worker), demo music, downloads, Pexels
  files/            writing results safely: temporary file → check → rename; durable writes; locks; cleanup on exit and Ctrl+C; removing read-only files
  process/          running programs; every way they can fail becomes a message; tools.ts: FFmpeg/ffprobe overrides and checking an executable (format, CPU type); children.ts: stopping a browser that never started
  config/           the repository root, film folders, settings from the environment and .env; engine.ts: the render engine's settings with their precedence and source
  core/             ToolError, validation of untrusted values, canonical JSON and hashes; imports nothing
shared/             browser-side helpers every film uses: the GSAP clock, loading, timing; camera/ (moves, lenses);
                    assets/ (the asset manifest's rules, pure; loading registered models)
  scenes/           the scene contract (pure, used by Node and the browser) and the built-in scene components
films/              the films (starter, the two showcase films, and declarative-demo: a film declared in JSON)
tools/              Python tools (meshes, textures, offline voice), independent of the Node code
tests/              unit (Vitest), integration (Vitest + FFmpeg), python (unittest), smoke (real renders)
```

The project engine (Phase 2) added `project`, `cache`, `checkpoint`, `resources` and `pipeline`; see [render-workflow.md](../render-workflow.md).

## Module responsibilities and dependency direction

```text
cli ──► doctor ──► renderer ──► ffmpeg ──► files ──► process ──► core
                         └────► assets ──┘     └────────► config ──┘
```

| Module | Responsibility | May import |
|---|---|---|
| `core` | `ToolError`, checks of untrusted numbers and objects, canonical JSON, SHA-256 | nothing |
| `config` | repository root, film names and folders, `.env`, settings (`CHROME_PATH`, `GL`, `CONCURRENCY`, `STRICT_ASSETS`, `PEXELS_API_KEY`) | core |
| `process` | `run`/`runSync`: spawn errors, signals, statuses, captured output | core |
| `files` | staged output, durable small files, owned temporary files, lock files, exit code after Ctrl+C, holding the first Ctrl+C for long work | core, process |
| `ffmpeg` | probing, capabilities, edit file, filter graph (pure), preflight checks, assembly, contact sheet | core, config, process, files |
| `assets` | `photos.json`, placeholder PNGs, `assets.json` checks and made models, setup after install, demo music, bounded HTTP, Pexels | core, config, process, files, and `shared/assets/manifest.ts` |
| `renderer` | everything Remotion: `@remotion/bundler` and `@remotion/renderer` are imported only here | + ffmpeg, assets |
| `doctor` | the list of checks and the exit code; no printing | core, config, process, ffmpeg, assets |
| `project` | project manifest checks, timeline compiler, render planner and cache keys (pure); loading a project and hashing its assets and code | core, config, and `shared/scenes/contract.ts` |
| `cache` | the content-addressed unit cache: lookup with verification, atomic publish, quarantine, status, prune | core, files |
| `checkpoint` | run ids, `checkpoint.json` (written durably), listing runs | core, files |
| `resources` | CPU and memory budget (cgroups, `vm_stat`, `/proc/meminfo`), concurrency decision, process-tree memory sampling | core, process |
| `pipeline` | one project render: plan, reuse or render each unit, verify, checkpoint, join, publish, summary | core, config, files, ffmpeg, renderer, project, cache, checkpoint, resources |
| `cli` | parse arguments, call one module function, print, set the exit code | everything |

Rules, enforced by `tests/unit/architecture.test.ts` on every test run:

- A module imports only the modules in its row. Nothing imports `cli`.
- No import cycles between files.
- Only `config` and `cli` read `process.env`. Other modules receive settings as arguments.
- Packages: only `renderer` imports one (Remotion). Everything else uses Node's built-in modules only.
- Outside `src/`, only two files may be imported, both pure (no React, no Remotion, no three.js), so Node can check what the browser will draw without a browser: `shared/scenes/contract.ts` (by `project` and `renderer`) and `shared/assets/manifest.ts` (by `assets`).
- `scripts/*.mjs` only start a command.

Modules never call `process.exit` and never print (except the signal handler in `files`, which must exit after cleaning up). They return values or throw a `ToolError`.

## How a command runs

```text
pnpm render starter still film 2
  └─ node scripts/render.mjs starter still film 2
       └─ scripts/start.mjs       Node ≥ 24? otherwise a clear message and exit 1
            └─ src/cli/run.ts     loads .env (environment wins), loads the command module
                 └─ src/cli/commands/render.ts
                      ├─ parseArgs, resolveFilm, parseRenderRequest   (no browser yet)
                      ├─ readConfig(process.env)                      (settings checked)
                      ├─ requireOriginals (with --strict-assets)
                      └─ renderer.renderFilm(...)                     (Remotion imported here)
                 └─ runCli: ToolError → message, exit 1; Ctrl+C → 130; bug → stack, exit 1
```

Command modules are loaded on demand, so `pnpm run doctor` or a bad argument never loads Remotion. Remotion keeps timers open after rendering, so the render command exits explicitly when it is done.

pnpm passes a literal `--` to the script (`pnpm render -- FILM list`). `parseArgs` treats it as the end of the options, so the old `npm run render -- …` form keeps working.

## Rendering flow

1. Arguments are checked: film name, mode, composition, times or pieces (`renderer/request.ts`).
2. Settings are checked (`config/env.ts`). A missing browser is downloaded by Remotion unless `CHROME_PATH` is set.
3. The film is bundled (`@remotion/bundler`) and the composition selected.
4. Times become frames (`stillFrame`, `frameRange`). A time after the end is refused, not clamped.
5. Each still or piece is rendered to a temporary file next to its destination. It is checked (not empty; for video, ffprobe confirms size, frame rate, length and no audio). Only then is it renamed over the old file.

Encoding settings (`PIECE_ENCODING`: H.264, CRF 20, preset medium, JPEG frames at 94) and concurrency (`CONCURRENCY` or half the cores) are fixed in one place.

## FFmpeg integration

- **Command construction is pure.** `planAssembly(edit, baseDir)` returns the arguments and the filter graph without touching a file. Tests check the graph directly.
- **Checks before running.** `preflight` probes every input: files exist, videos have a picture, sounds have sound, sources are long enough, the output does not overwrite an input. `ffmpegCapabilities` checks for libx264 and, when the edit has subtitles, libass.
- **Execution.** `assemble` runs FFmpeg once, writing to a temporary file. Subtitles are copied under a plain name into a private folder, because FFmpeg's filter syntax cannot escape every file name.
- **Result checking.** A zero exit status is not enough. `checkVideo` compares the result's streams, size, frame rate and length with the plan before the old film is replaced.
- **Failures.** A missing program, a signal, a non-zero status or a wrong result becomes a `ToolError` naming the cause. The old output is kept and the temporary files are removed, also after Ctrl+C.

## Configuration

All settings come from the environment, with `.env` filling gaps (`config/env.ts`). `readConfig(env)` returns the render settings with their errors, `strictAssets` and the Pexels key. The key is never part of a message. The project engine reads `ODK_STATE_DIR` (where its cache and run states live, default `.open-docu-kit/` in the repository) and `ODK_CACHE_MAX_GB` (default 10). `.env.example` lists every setting.

## Testing strategy

| Layer | Where | Runs | What |
|---|---|---|---|
| Unit | `tests/unit` | `pnpm test` (every push, Node 24/26, Linux and macOS) | argument parsing, settings, paths, frame math, the FFmpeg graph, edit validation, placeholders, doctor, process failures, HTTP limits, the shared film helpers, module boundaries; project manifests, timelines, planner invalidation, locks, cache store, checkpoints, resource budget |
| Integration | `tests/integration` | `pnpm test:integration` (every push, with FFmpeg) | real FFmpeg on generated media: lengths, streams, audio levels, subtitles, failure paths (missing FFmpeg, killed FFmpeg, wrong result, Ctrl+C); the project pipeline with a stand-in renderer: reuse, invalidation, units equal the whole, sound timing, damaged cache, failure, resume, Ctrl+C, hard kill |
| Python | `tests/python` | `pnpm test:python` | the voice tool with a fake voice |
| Smoke | `tests/smoke/starter.ts` | `pnpm test:smoke` (every push; `--full` weekly) | real renders of all films, 1 s of the starter, stills, an assembly; the JSON demo in draft (390 frames), again from the cache, and its units compared frame by frame with the whole composition; ffprobe checks the outputs |

Outputs are checked by their properties (ffprobe: size, frame rate, frames, duration, streams, codec), not by bytes, so tests pass across FFmpeg versions and operating systems. Byte comparisons are used only during a refactoring, on one machine, to show that nothing changed.

## Where future work goes

| Planned work | Home | Builds on |
|---|---|---|
| Plugins, SDK, other apps | workspace packages | see [MONOREPO_MIGRATION.md](MONOREPO_MIGRATION.md) |
| Rendering units in parallel processes, remote workers | `pipeline` and `resources` | units are independent and keyed by content already |

Done in Phase 2: the JSON scene engine (`src/project/` and `shared/scenes/`; the plan's name `scene-engine` became `project`, since the module checks and plans whole projects), the render cache (`src/cache/`), checkpoint and resume (`src/checkpoint/`), and the CPU/memory budget (`src/resources/`, instead of `scheduler/`: units are rendered one after another, so there is nothing to schedule beyond Remotion's concurrency).

Each gets a row in the architecture test's table when it is added.

## Decisions

- [ADR 0001: pnpm](adr/0001-pnpm.md)
- [ADR 0002: Node.js as the runtime, TypeScript without a build step](adr/0002-nodejs-runtime.md)
- [ADR 0003: modular single package](adr/0003-modular-single-package.md)
- [ADR 0004: monorepo deferred](adr/0004-monorepo-deferred.md)
- [ADR 0005: Turborepo deferred](adr/0005-turborepo-deferred.md)
- [ADR 0006: Vitest and Biome](adr/0006-vitest-biome.md)
- [ADR 0007: project units rendered as ProRes from the whole composition](adr/0007-project-units-prores.md)
