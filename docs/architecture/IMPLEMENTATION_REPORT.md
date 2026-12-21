# Architecture and tooling foundation: implementation report

December 2026. Branch `architecture-foundation`, based on `main` at aedb9ef (after Phase 1). The plan is in [FOUNDATION_PLAN.md](FOUNDATION_PLAN.md), the result in [ARCHITECTURE.md](ARCHITECTURE.md), the decisions in [adr/](adr/).

## Summary

- **pnpm 12.30.1** replaces npm, pinned in `packageManager`, with `pnpm-lock.yaml` imported from the npm lockfile. Resolved versions are unchanged except two transitive build-time data packages (below). No dependency install script runs.
- **The tooling is TypeScript in `src/`**, in nine modules with a dependency direction that a test enforces. Node.js runs it directly (type stripping, Node 22.18+); there is no build step. `scripts/*.mjs` are two-line entry points, so every documented command still works.
- **Vitest** replaces `node:test` and **Biome** replaces Prettier and the `tsc`-based lint. `tsc` remains the type checker, now strict over `src/`, `scripts/` and `tests/`.
- **CI** runs on pnpm with a frozen lockfile and a store cache: Node 22, 24 and 26 on Linux, Node 26 on macOS, Windows for information, plus the FFmpeg, Python, smoke and audit jobs.
- **Behaviour is the same**: under equal conditions the still, the 2 s and 8 s renders, the demo music and the assembled film are **byte-identical** to `main`'s. Timings are within noise, except a warm install (4.6× faster) and a slower usage error (+60 ms from type stripping).
- **Not touched:** the showcase films, Remotion, FFmpeg usage, encoding settings, any dependency version.

## Findings and decisions

| Finding | Decision |
|---|---|
| `scripts/lib/` was 13 flat files with no stated boundaries; settings read from `process.env` in four places | Modules by responsibility in `src/`; only `config` and `cli` read the environment; enforced by `tests/unit/architecture.test.ts` ([ADR 0003](adr/0003-modular-single-package.md)) |
| `engines` said Node 20, but the tests already needed 22.18, and Node 20 reached end of life in April 2026 | Require Node 22.18+, which runs TypeScript without a build step. `scripts/start.mjs` gives older versions a clear message ([ADR 0002](adr/0002-nodejs-runtime.md)) |
| npm, no control over dependency install scripts | pnpm, install scripts allowed one by one ([ADR 0001](adr/0001-pnpm.md)) |
| One package, one consumer | No workspace packages, no Turborepo ([ADR 0004](adr/0004-monorepo-deferred.md), [ADR 0005](adr/0005-turborepo-deferred.md)); a path is in [MONOREPO_MIGRATION.md](MONOREPO_MIGRATION.md) |
| JSDoc types, `tsc` as lint, Prettier, `node:test` | TypeScript, Biome, Vitest ([ADR 0006](adr/0006-vitest-biome.md)) |
| Validation is hand-written | Kept. Zod evaluated, not adopted now; revisit with the JSON scene engine (ADR 0003) |
| `pnpm doctor` is pnpm's own command | The kit's doctor is `pnpm run doctor`, in every hint and document |
| Process execution, staged output, cleanup, bounded HTTP | Already sound since Phase 1; moved unchanged. No retries added (the only retries remain Pexels' bounded 429/5xx retries, which are safe because the requests are reads) |

## Bugs and gaps found and fixed

| Problem | Effect before | Fix | Test |
|---|---|---|---|
| `setup.mjs` skipped the MapLibre worker silently when `maplibre-gl` was missing | Map films failed later in the browser with an unclear worker error | `setupFilms` reports it; `pnpm install` prints the problem | `setup-config.test.ts` |
| `setup.mjs` found `maplibre-gl` by a fixed path under `node_modules/` | Fragile under other linkers or a different install root | Found by module resolution (`import.meta.resolve`) | `setup-config.test.ts` |
| Doctor did not check the map worker files | A stale or missing worker (after a `maplibre-gl` update without setup) was only found by a failed render | New required check for films that import `maplibre-gl`, with the fix in the hint | `setup-config.test.ts` |
| Node version minimum stated in two places, differently | Node 20–22.17 users got a syntax error from the tests | One check in `scripts/start.mjs` (before any TypeScript is loaded) and one in doctor | `assets-doctor.test.ts`, manual run on a faked 22.17 |
| `--` passed through by pnpm was read as an argument | `pnpm render -- FILM list` and `pnpm run doctor -- --strict-assets` would misbehave after the switch | `parseArgs` ignores a leading `--` (what npm used to remove); a later `--` ends the options | `setup-config.test.ts` |
| Found in review: the first version of the `--` rule made `pnpm run doctor -- --strict-assets` silently non-strict (exit 0) | A final-export check that passes when it should fail | Leading `--` ignored, as above | `setup-config.test.ts` |
| Found in review: doctor threw a stack trace when the installed maplibre-gl lacked a file a film still had a copy of | Diagnostic tool crashes instead of reporting | Missing files on either side count as a difference | `setup-config.test.ts` |
| Found in review: map detection only looked at files directly in `src/` and only at `from 'maplibre-gl'` | A film with its map in a subfolder or loaded with `import()` got no check | Recursive scan, all import forms | `setup-config.test.ts` |
| Found in review: Node 23.0–23.5 passed the version check but cannot run TypeScript without a flag | `ERR_UNKNOWN_FILE_EXTENSION` instead of a clear message | 23.x needs 23.6+ | `assets-doctor.test.ts` |
| `tests/helpers` `probeFile` returned an object without a video stream silently | A test of a broken file could fail with an unrelated error | It throws, naming the file | used by the integration tests |

## Files

**Added:** `src/` (31 files: `core/{errors,validation}`, `config/{env,paths}`, `process/run`, `files/output`, `ffmpeg/{probe,edit,assembly,assemble,sheet}`, `assets/{placeholder,photos,setup,demo-music,download,pexels}`, `renderer/{request,render}`, `doctor/checks`, `cli/{args,run}`, `cli/commands/{assemble,demo-music,doctor,pexels,render,setup,sheet}`), `scripts/start.mjs`, `tests/unit/architecture.test.ts`, `tests/unit/setup-config.test.ts`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.nvmrc`, `biome.json`, `vitest.config.ts`, `tsconfig.json` (tooling), `docs/architecture/*` (this folder).

**Moved and converted to TypeScript:** `scripts/lib/{paths,output,process,edit,assembly,render-args,assets,doctor,download}.mjs` → `src/…`; `scripts/png.mjs` → `src/assets/placeholder.ts`; every test `*.test.mjs` → `*.test.ts`; `tests/helpers.mjs` and `tests/smoke/starter.mjs` → `.ts`; the old `tsconfig.json` (films) → `tsconfig.films.json`.

**Split:** `scripts/lib/media.mjs` → `src/ffmpeg/probe.ts`; `scripts/lib/validation.mjs` → `src/core/{errors,validation}.ts`; `scripts/lib/cli.mjs` → `src/cli/{args,run}.ts`; `scripts/lib/pexels.mjs` → `src/assets/pexels.ts`; `scripts/env.mjs` → `src/config/env.ts`. The command logic in `scripts/{assemble,render,sheet,pexels,setup,demo-music,doctor}.mjs` → `src/cli/commands/` and the module functions they call (`assemble`, `renderFilm`, `makeSheet`, `setupFilms`, `demoMusic`).

**Modified:** `scripts/*.mjs` (now entry points), `package.json`, `tsconfig.legacy.json`, `shared/remotion.ts` (import order and two lint suppressions with reasons; no code change), `.github/workflows/ci.yml`, `README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `.env.example`, `docs/{REQUIREMENTS,EDIT-FILE,PEXELS,RECIPE,TURKCE}.md`.

**Removed:** `package-lock.json`, `.prettierrc.json`, `tsconfig.scripts.json`.

`docs/phase-1-implementation-report.md` is left as it was, as a record; its npm commands describe that time.

## Dependencies

| Change | Package | Why |
|---|---|---|
| added (dev) | `vitest` 5.1.2 | test runner |
| added (dev) | `@biomejs/biome` 2.6.11 | lint and format |
| removed (dev) | `prettier` | replaced by Biome |
| package manager | npm → pnpm 12.30.1 | ADR 0001 |

No runtime dependency was added, removed or upgraded. The lockfile import kept every version except, because pnpm refuses versions younger than 24 hours by default (`minimumReleaseAge`): `browserslist` 4.29.6 (npm lockfile: 4.30.0, published the day before) and `baseline-browser-mapping` 2.11.45 (npm: 2.11.46). Both are browser-target data for the bundler; bundling and output were verified identical. `esbuild`'s install script is denied in `pnpm-workspace.yaml`: Remotion uses esbuild's JavaScript API, which works without the faster launcher that script installs.

`node_modules` grew from 337 MB to 437 MB: Biome's native binary (75 MB) and Vitest with its Vite/Rolldown dependencies (about 29 MB), less Prettier. The pnpm store is 878 MB on first install (it keeps packages for reuse across projects; hard-linked, not copied, into `node_modules`).

## Test results

Apple M1, macOS 26.5, pnpm 12.30.1.

| Suite | Node 26.13 | Node 24.22 | Node 22.21 |
|---|---|---|---|
| Biome (`biome check`) | clean | — | — |
| Types (`tsc`, three projects) | clean | — | — |
| Unit (Vitest) | 94 passed | 91 passed (before the review fixes) | 91 passed (before the review fixes) |
| Integration, FFmpeg 6.1.4 with libass, `REQUIRE_FFMPEG=1 REQUIRE_LIBASS=1` | 13 passed, 1 skipped (Windows-only) | 13 + 1 | 13 + 1 |
| Integration, FFmpeg 8.1 without libass | 12 passed, 2 skipped (subtitles, Windows) | — | — |
| Python (`unittest`) | 11 passed | — | — |
| Smoke (`pnpm test:smoke`, FFmpeg 6.1.4) | 8 of 8 steps, 76 s | — | — |
| `pnpm run doctor` | exit 0 | exit 0 | exit 0 |

Before the change: 80 unit and 14 integration tests on `node:test`. All 80 were ported with the same assertions. One test's input changed on purpose: the doctor's "current Node.js" case used 22.1.0, which is now below the minimum; it uses 22.18.0, and new assertions check that 22.17.1 fails and 26.0.0 passes. The 14 new unit tests cover module boundaries, import cycles, environment access, thin scripts, MapLibre setup and doctor checks, settings, `--`, and the review findings below. The other Node versions are covered by CI after the fixes.

CI results are on the pull request.

An independent review of the whole diff (by a separate agent, given the code and not this report) found the four bugs marked "found in review" above, all fixed with tests. It also noted three small behaviour changes that are kept: `sheet` refuses a video name that starts with `--` and checks its numbers before the file; `demo-music` refuses a second argument instead of ignoring it; `assemble` and `sheet` now also load `.env`. Exit codes are unchanged.

## Benchmarks

Same machine, both runs back to back, each from a fresh clone, with the same Node.js (26.13.0), FFmpeg (6.1.4, with libass), `CONCURRENCY` (default: half the cores) and encoding settings. Each clone downloads the headless browser once in an unmeasured warm-up. Package caches are private to each run, so "cold" is really cold. The script is at the end of this report. Times are wall clock (`/usr/bin/time -l`); peak memory is the largest single process (`maxrss`), not the sum over Chrome's processes. One run of the slow steps, three of the fast ones (each shown); differences under about 5% are noise on this machine.

| Step | npm (main) | pnpm (this branch) |
|---|---|---|
| Install, cold (empty package cache) | 5.95 s | 6.17 s |
| Install, warm (cache filled, `node_modules` removed) | 5.36 s | **1.17 s** |
| `node scripts/doctor.mjs` | 0.93 s | 0.61 s |
| Usage error (`node scripts/render.mjs`), 5 runs | 0.06–0.07 s, 57 MB | 0.12 s, 92 MB |
| `render starter list`, 3 runs | 5.32 / 2.90 / 2.83 s | 3.47 / 3.18 / 3.00 s |
| One still, 3 runs | 5.31 / 5.15 / 5.24 s, 828 MB | 5.48 / 5.44 / 5.43 s, 883 MB |
| 2 s video piece | 21.45 s, 1014 MB | 22.16 s, 945 MB |
| Demo music | 0.26 s | 0.31 s |
| 8 s render (`main` piece) | 56.15 s, 977 MB | 57.38 s, 962 MB |
| Assemble the demo, 3 runs | 5.88 / 5.65 / 5.61 s | 5.95 / 5.62 / 5.67 s |

Output (md5), the same on both:

| File | Checksum |
|---|---|
| `stills/film-1.jpg` | 97ff0727f957fe95b96ba530e63c1a0e |
| `out/bench.mp4` (2 s piece) | 188c91c13d747eed7e55e71589f20807 |
| `out/main.mp4` (8 s) | 0483d135b45c82f90b6fcafb90366c12 |
| `media/demo-music.wav` | 92473b09d9cd7c28e067c13b7d9a3da1 |
| `out/film.mp4` (assembled; h264 1920×1080 30 fps, AAC, 8.000 s, 2,306,987 bytes) | decca449990ee7f46a8a3722cd3ac93b |

Reading: rendering and assembly are dominated by Chrome and FFmpeg, so the change neither helps nor hurts them; the 2–4% differences are within run-to-run noise. The warm install is where pnpm helps. The usage error is about 60 ms slower and uses 35 MB more, which is Node's TypeScript stripper loading (`node file.ts` with a one-line file costs about 35 ms more than `node -e ''` here); it is paid once per command. The doctor ran faster on this branch; it runs the same external programs (FFmpeg, ffprobe, Python) plus one file comparison, and the difference was not investigated further.

## Compatibility

| | Status |
|---|---|
| Commands, arguments, output paths | unchanged; `pnpm render FILM …` and `pnpm render -- FILM …` both work, and so does `pnpm run doctor -- --strict-assets` |
| `node scripts/<command>.mjs …` | unchanged |
| `npm run …` | works once dependencies are installed by pnpm; `npm install` is no longer supported (no `package-lock.json`) |
| Node.js | 22.18+ or 23.6+ (was 20+ in `engines`); 22, 24, 26 tested locally and in CI |
| Linux | CI (Ubuntu 24.04), including FFmpeg and real renders |
| macOS | locally (Apple silicon) and in CI (unit tests) |
| Windows | **not verified.** CI runs the unit tests there without blocking. First run (windows-2025, Node 26): 84 passed, 4 skipped (POSIX signals, symlinks), 3 failed: two tests that parse committed text files (`.gitignore`, the example in `docs/EDIT-FILE.md`) see Windows line endings from the checkout, and one assembly-graph expectation differs (likely path separators). FFmpeg and rendering have not been run on Windows |
| Showcase films | not edited; all films bundle and list their compositions under pnpm (smoke test) |

## Deferred

- **Windows** support, as above.
- **YAML formatting:** Biome does not format YAML; the workflow is kept tidy by hand.
- **`semver` advisory** (GHSA-rfgr-cjwv-66j6, moderate) via `@remotion/bundler` → `@remotion/studio`, unchanged since Phase 1. The only "fix" is a Remotion downgrade; the ranges parsed come from installed packages, not user input. The audit job reports it without failing.
- **esbuild's launcher** stays denied; allow it in `pnpm-workspace.yaml` if bundling ever becomes measurably slow.
- **Schema validation library:** revisit with the JSON scene engine.
- **Render cache, checkpoints, scheduling:** not started (not in this scope); places for them are named in ARCHITECTURE.md.

## Risks

| Risk | Mitigation |
|---|---|
| A contributor runs `npm install` and creates a `package-lock.json` | CI installs only from `pnpm-lock.yaml`; README, AGENTS.md and CONTRIBUTING.md say to use pnpm; a stray lockfile shows up in review |
| A contributor runs `pnpm doctor` and sees pnpm's own report | Every document and hint says `pnpm run doctor`; README explains the difference |
| Type stripping and an older Node.js | `start.mjs` (plain JavaScript) checks the version first |
| TypeScript that type stripping cannot run | `erasableSyntaxOnly` turns it into a type error in `pnpm check` |
| A future module ignores the boundaries | The architecture test fails; its table is the place to change them, in review |
| pnpm's isolated `node_modules` breaks an undeclared import in a film | All films bundle in the smoke test on every pull request |

## Next steps

1. Watch the Windows job for a few runs, fix what it shows, then decide whether to support Windows.
2. JSON scene engine in `src/scene-engine/` with a published schema (decide on a schema library then).
3. Content-addressed render cache for pieces (`src/cache/`), then checkpoint and resume.
4. Measure render concurrency against memory on 8 GB machines before adding any scheduler.

## Appendix: benchmark script

Run as `bench.sh CLONE_DIR npm|pnpm RESULTS_DIR` on a fresh clone of each branch.

```bash
#!/bin/bash
# Usage: bench.sh REPO_DIR npm|pnpm OUT_DIR
# Measures install and render steps in a clean clone. Caches live in OUT_DIR so "cold" is really cold
# and the user's own npm/pnpm caches are never touched.
set -u
DIR=$1 PM=$2 OUT=$3
mkdir -p "$OUT"
cd "$DIR" || exit 1
export PATH=/opt/homebrew/opt/ffmpeg@6/bin:$PATH
CACHE="$OUT/cache"

m() { # label, command...
  local label=$1; shift
  /usr/bin/time -l "$@" > "$OUT/$label.log" 2> "$OUT/$label.time"
  local code=$?
  local real=$(grep -E '^ *[0-9.]+ real' "$OUT/$label.time" | awk '{print $1}')
  local rss=$(grep 'maximum resident set size' "$OUT/$label.time" | awk '{print $1}')
  echo "$label exit=$code real=${real}s maxrss=$((rss/1048576))MB" | tee -a "$OUT/summary.txt"
}

install() {
  if [ "$PM" = npm ]; then
    m "$1" npm ci --cache "$CACHE/npm" --no-audit --no-fund
  else
    m "$1" pnpm install --frozen-lockfile --store-dir "$CACHE/pnpm-store" --cache-dir "$CACHE/pnpm-cache"
  fi
}

echo "pm=$PM node=$(node -v) $( [ "$PM" = pnpm ] && echo pnpm=$(pnpm -v) || echo npm=$(npm -v) ) ffmpeg=$(ffmpeg -version | head -1 | cut -d' ' -f3)" | tee "$OUT/summary.txt"
install install-cold
echo "node_modules_kb=$(du -sk node_modules | cut -f1)" | tee -a "$OUT/summary.txt"
[ "$PM" = pnpm ] && echo "store_kb=$(du -sk "$CACHE/pnpm-store" | cut -f1)" | tee -a "$OUT/summary.txt"
rm -rf node_modules
install install-warm

m doctor node scripts/doctor.mjs
for i in 1 2 3 4 5; do m cli-usage-$i node scripts/render.mjs; done
node scripts/render.mjs starter list > "$OUT/warmup.log" 2>&1   # downloads the headless browser once, not measured
for i in 1 2 3; do m render-list-$i node scripts/render.mjs starter list; done
for i in 1 2 3; do m still-$i node scripts/render.mjs starter still film 1; done
m vid-2s node scripts/render.mjs starter vid film bench 0 2
m demo-music node scripts/demo-music.mjs
m render-main-8s node scripts/render.mjs starter vid film main 0 8
for i in 1 2 3; do m assemble-$i node scripts/assemble.mjs films/starter/edit.json; done
ls -l films/starter/out/ films/starter/stills/ | tee -a "$OUT/summary.txt"
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate,duration:format=duration,size -of compact films/starter/out/film.mp4 | tee -a "$OUT/summary.txt"
```
