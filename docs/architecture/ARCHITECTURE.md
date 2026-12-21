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
    commands/       one file per command: assemble, render, doctor, setup, sheet, pexels, demo-music
  doctor/           what `pnpm run doctor` checks
  renderer/         Remotion: bundling, browser, compositions, stills, video pieces; render arguments and frame math
  ffmpeg/           ffprobe, FFmpeg capabilities, the edit file, the assembly graph, assembling, contact sheets
  assets/           photos and placeholders, setup after install (MapLibre worker), demo music, downloads, Pexels
  files/            writing results safely: temporary file → check → rename; cleanup on exit and Ctrl+C
  process/          running programs; every way they can fail becomes a message
  config/           the repository root, film folders, settings from the environment and .env
  core/             ToolError and validation of untrusted values; imports nothing
shared/             browser-side helpers every film uses: the GSAP clock, loading, timing
films/              the films (starter, and the two showcase films)
tools/              Python tools (meshes, textures, offline voice), independent of the Node code
tests/              unit (Vitest), integration (Vitest + FFmpeg), python (unittest), smoke (real renders)
```

There are no `cache`, `scheduler`, `checkpoint` or `scene-engine` modules yet, because there is no such functionality yet. They are added when the features arrive (see "Where future work goes").

## Module responsibilities and dependency direction

```text
cli ──► doctor ──► renderer ──► ffmpeg ──► files ──► process ──► core
                         └────► assets ──┘     └────────► config ──┘
```

| Module | Responsibility | May import |
|---|---|---|
| `core` | `ToolError`, checks of untrusted numbers and objects | nothing |
| `config` | repository root, film names and folders, `.env`, settings (`CHROME_PATH`, `GL`, `CONCURRENCY`, `STRICT_ASSETS`, `PEXELS_API_KEY`) | core |
| `process` | `run`/`runSync`: spawn errors, signals, statuses, captured output | core |
| `files` | staged output, owned temporary files, exit code after Ctrl+C | core, process |
| `ffmpeg` | probing, capabilities, edit file, filter graph (pure), preflight checks, assembly, contact sheet | core, config, process, files |
| `assets` | `photos.json`, placeholder PNGs, setup after install, demo music, bounded HTTP, Pexels | core, config, process, files |
| `renderer` | everything Remotion: `@remotion/bundler` and `@remotion/renderer` are imported only here | + ffmpeg, assets |
| `doctor` | the list of checks and the exit code; no printing | core, config, process, ffmpeg, assets |
| `cli` | parse arguments, call one module function, print, set the exit code | everything |

Rules, enforced by `tests/unit/architecture.test.ts` on every test run:

- A module imports only the modules in its row. Nothing imports `cli`.
- No import cycles between files.
- Only `config` and `cli` read `process.env`. Other modules receive settings as arguments.
- Packages: only `renderer` imports one (Remotion). Everything else uses Node's built-in modules only.
- `scripts/*.mjs` only start a command.

Modules never call `process.exit` and never print (except the signal handler in `files`, which must exit after cleaning up). They return values or throw a `ToolError`.

## How a command runs

```text
pnpm render starter still film 2
  └─ node scripts/render.mjs starter still film 2
       └─ scripts/start.mjs       Node ≥ 22.18? otherwise a clear message and exit 1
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

All settings come from the environment, with `.env` filling gaps (`config/env.ts`). `readConfig(env)` returns the render settings with their errors, `strictAssets` and the Pexels key. The key is never part of a message. `.env.example` lists every setting.

## Testing strategy

| Layer | Where | Runs | What |
|---|---|---|---|
| Unit | `tests/unit` | `pnpm test` (every push, Node 22/24/26, Linux and macOS) | argument parsing, settings, paths, frame math, the FFmpeg graph, edit validation, placeholders, doctor, process failures, HTTP limits, the shared film helpers, module boundaries |
| Integration | `tests/integration` | `pnpm test:integration` (every push, with FFmpeg) | real FFmpeg on generated media: lengths, streams, audio levels, subtitles, failure paths (missing FFmpeg, killed FFmpeg, wrong result, Ctrl+C) |
| Python | `tests/python` | `pnpm test:python` | the voice tool with a fake voice |
| Smoke | `tests/smoke/starter.ts` | `pnpm test:smoke` (every push; `--full` weekly) | real renders of all films, 1 s of the starter, stills, an assembly; ffprobe checks the outputs |

Outputs are checked by their properties (ffprobe: size, frame rate, frames, duration, streams, codec), not by bytes, so tests pass across FFmpeg versions and operating systems. Byte comparisons are used only during a refactoring, on one machine, to show that nothing changed.

## Where future work goes

| Planned work | Home | Builds on |
|---|---|---|
| JSON scene engine | new `src/scene-engine/` (Node side) + film-side runtime in `shared/` | `core` validation; a schema library may be justified then (see ADR 0003) |
| Content-addressed render cache | new `src/cache/` | `files` (staged writes), `renderer` (piece rendering) |
| Checkpoint and resume | new `src/checkpoint/` | pieces already render independently and are written atomically |
| Render scheduling, CPU/RAM limits | new `src/scheduler/` | `defaultConcurrency` in `renderer/render.ts` is the only scheduling today |
| Plugins, SDK, other apps | workspace packages | see [MONOREPO_MIGRATION.md](MONOREPO_MIGRATION.md) |

Each gets a row in the architecture test's table when it is added.

## Decisions

- [ADR 0001: pnpm](adr/0001-pnpm.md)
- [ADR 0002: Node.js as the runtime, TypeScript without a build step](adr/0002-nodejs-runtime.md)
- [ADR 0003: modular single package](adr/0003-modular-single-package.md)
- [ADR 0004: monorepo deferred](adr/0004-monorepo-deferred.md)
- [ADR 0005: Turborepo deferred](adr/0005-turborepo-deferred.md)
- [ADR 0006: Vitest and Biome](adr/0006-vitest-biome.md)
