# Phase 2 implementation report: scene engine and efficient rendering

**Verdict: fully verified on macOS (Apple silicon), Node.js 24 and 26.** Every check in the plan's test matrix (P2-01 to P2-16) has been run. That includes real Remotion renders of the JSON demo (draft and final), units compared with a whole render, the cache, Ctrl+C and resume with the real browser, and a check that no browser process is left behind. Linux is covered by CI's real-render tier, which since Phase 2.1 runs after a merge to `main` ([ci.md](ci.md)); until that run has passed, Linux is **expected, not verified** here. Windows is not verified.

An earlier version of this report said "partially verified": headless Chrome had stopped working on the development Mac overnight. A later investigation found that to be temporary and environmental; it went away after a restart (see [The overnight browser hang](#the-overnight-browser-hang)).

## Baseline (M0)

| | |
|---|---|
| Base | `main` at `855ea52` (merge of PR #3, the architecture foundation) |
| Branch | `phase-2-engine`, worktree `odk-phase2`; all changes uncommitted |
| Machine | Apple M1, 8 cores, 8 GiB RAM (about 1.2–1.7 GB free during the work, 4.3 of 5 GB swap used), macOS 26.5.2 |
| Node, pnpm | Node 26.13.0 (also tested on 22.21.1 and 24.22.1), pnpm 12.30.1 |
| FFmpeg | 8.1 (no libass, so 2 subtitle tests skip; FFmpeg 6 with libass was used for PR #3) |
| Remotion | 4.0.550, Chrome headless shell 158.0.8127.2 |

**Phase 1 and foundation readiness.** At `855ea52`: `pnpm check` passed (94 unit tests), integration 13 passed and 1 skipped on FFmpeg 6, Python 11 OK, smoke 8/8 in 76 s, and all 8 required CI checks green, including real renders on Linux and macOS. Baseline timings from the foundation report (same machine): `render starter list` 3.0–3.5 s; an 8 s starter render 57.4 s with 962 MB peak; warm install 1.2 s.

**Deviations from the plan's text**, all within its stated defaults:

- **pnpm, not npm.** The plan says "npm conventions", but its default decision 1 is "keep the current package manager", which is pnpm since PR #3. The commands are therefore `pnpm project …`.
- **`src/` modules instead of `scripts/lib/project`.** The foundation moved all tooling to `src/` with an enforced module table. The new code went in as `src/project`, `cache`, `checkpoint`, `resources` and `pipeline`. ARCHITECTURE.md had planned `scene-engine/` and `scheduler/`. `project` checks and plans whole projects, not just scenes. `resources` is not a scheduler: units are rendered one after another, and the only parallelism is Remotion's concurrency.
- **ProRes units, not H.264 pieces.** Remotion refuses lossless H.264 (CRF 0), and joining H.264 pieces means re-encoding them or cutting on keyframes. Units are ProRes rendered from the whole composition, joined without re-encoding, then encoded once ([ADR 0007](architecture/adr/0007-project-units-prores.md)).

## Milestones

| Milestone | Status | Evidence |
|---|---|---|
| M0 audit and baseline | done | above |
| M1 hybrid JSON scene engine | done | Versioned manifest (`schemaVersion: 1`, newer versions refused with guidance). Runtime validation with JSON paths. Typed registry (`defineSceneType`, 3 built-in types and 1 overlay type). Custom TSX types with a declared `renderScope`. Integer-frame compiler, half-open ranges. Opt-in demo `films/declarative-demo` (390 frames). `validate` passes; Remotion renders it at 390 frames (draft 960x540 and final 1920x1080). |
| M2 planner, segmented render, assembly | done | Planner with grouping and key parts. With the stand-in renderer, segmented output is bit-identical to the whole (framemd5 and audio md5); sound starts within 3 ms of its frame. With Remotion, units match a whole render within the tolerance measured for repeated renders; exact equality is not possible, because two whole Remotion renders differ from each other too (see [Rendering is not bit-repeatable](#rendering-is-not-bit-repeatable)). |
| M3 persistent cache | done | Atomic publish, read-only artifacts, verification on every reuse, quarantine, locks, status, prune with `--dry-run`, size and free-disk limits, `--no-cache` |
| M4 checkpoint and resume | done | Durable checkpoint. Ctrl+C gives exit 130 and records `cancelled`, also with the real browser (smoke test). Hard kill recovers on resume. Failed unit or join keeps the old film. Resume refuses changed inputs and says which. A missing unit is rendered again. Orphaned Chrome after a hard kill is not handled (limitation). |
| M5 resources, profiles, benchmarks | done; memory model still an estimate | Budget from CPUs, cgroups and memory; one bounded retry; process-tree memory sampling; draft and final profiles. Real render times and peak memory measured (below). The memory model was not re-fitted to them: the measured peaks are below it, so it stays a cautious estimate. |
| M6 tests, CI, docs, review | done | 91 new unit tests and 28 new integration tests. The smoke test renders the JSON demo, compares it with a whole render, interrupts and resumes it, and checks for leftover browsers, with a time limit on every step. Docs written. Independent review done; its findings are fixed (see below). |

## Commands run and results

Run in the worktree on the final state of the code, on Node.js 24.22.1 and 26.13.0 (macOS 26.5.2, Apple M1, 8 GB):

| Command | Node 24 | Node 26 |
|---|---|---|
| `pnpm install --frozen-lockfile` | lockfile unchanged | — |
| `biome ci`, `pnpm typecheck` (3 `tsc` projects; there is no build step, Node runs the TypeScript directly) | passed | passed |
| `pnpm test` (unit) | **185 passed** (94 before Phase 2) | 185 passed |
| `pnpm test:integration` | **40 passed, 2 skipped** (subtitles: no libass in this FFmpeg 8.1) | 40 passed, 2 skipped |
| `pnpm test:smoke` (real Remotion) | **all 14 steps passed**, 103 s | all 14 steps passed, 93 s |
| `pnpm test:python` | 11 OK (Python 3.14) | — |
| `pnpm project render films/declarative-demo/project.json` (final) | passed, 25.8 s; media below | — |

Node.js 22 is no longer supported: `scripts/start.mjs` and `pnpm run doctor` refuse it with a clear message.

## What is verified, and how

The table follows the plan's test matrix P2-01 to P2-16.

| | What | Where | Status |
|---|---|---|---|
| P2-01 | valid demo; wrong or future versions; unknown keys, props and types; duplicate ids; missing, empty, folder and symlink-escaping assets; URLs, `..`, absolute paths; output outside `out/` | `tests/unit/project-manifest.test.ts`, `project-runtime.test.ts` (assets) | verified |
| P2-02 | 390-frame demo boundaries; 120 + 180 with a 12-frame crossfade = 288; invalid crossfades; overlay and sound ranges; length limits | `project-manifest.test.ts` | verified |
| P2-03 | legacy films still work; no showcase or asset changes | the smoke test lists all three showcase films, draws placeholder stills of two, renders 1 s of the starter and assembles it; `git status` shows no change to `films/{starter,apple-50,yusuf}` or to existing `shared/` files | verified |
| P2-04 | demo renders 390 frames | real Remotion: draft 960x540 and final 1920x1080, 390 decoded frames each, AAC, 13.000 s (smoke test and the final render below) | verified |
| P2-05 | segmented equals whole; sound alignment | stand-in: `project-pipeline.test.ts` (framemd5 and audio md5 identical; sound at 0.3333 s ± 3 ms). Remotion: `tests/smoke/project-whole.ts`, exact frame count, size, rate and unit boundaries, pixels within the measured tolerance (33–36 of 390 frames differ, lowest 62.2 dB, largest difference 10.1 %). `tests/integration/compare.test.ts` shows the comparison fails for missing, extra, duplicated, reordered and shifted frames, a wrong cut, a 3 % colour shift, a 2-pixel move and a 12-pixel patch | verified |
| P2-06 | one prop edit re-renders that unit only; reorder, length, crossfade and overlay changes | `project-plan.test.ts` (16 invalidation cases) and pipeline test (edit scene d → `[[60, 80]]` only) | verified |
| P2-07 | asset bytes under the same name; code; renderer; profile; size and rate | `project-plan.test.ts`, pipeline test (picture replaced → only `b+c`) | verified |
| P2-08 | stable keys; key order irrelevant; array order relevant; NaN, undefined and Date refused | `project-manifest.test.ts` (canonical hashing), `project-plan.test.ts` | verified |
| P2-09 | warm unchanged: zero renders, even with too little memory for a browser; damaged, truncated or mismatched entries not reused | pipeline tests, cache store tests | verified |
| P2-10 | locks; 6 processes contending 5 times each, never two inside (shown to fail when creation is made non-exclusive); stale-lock takeover; other host; unreadable new lock; atomic publish; prune touches only key folders | `project-runtime.test.ts` | verified |
| P2-11 | failure, Ctrl+C (exit 130), hard kill (SIGKILL), resume, missing unit, changed inputs, inputs edited during the render, two renders of one project at once | `project-pipeline.test.ts` (child processes); Ctrl+C and resume with the real browser in the smoke test (exit 130, 1 unit reused and 3 rendered on resume, no browser left) | verified; hard kill with the stand-in only |
| P2-12 | renderer failure; join failure; low disk (cache write skipped); corrupt checkpoint; old film kept | pipeline and runtime tests | verified. A real FFmpeg disk-full error is not injected. |
| P2-13 | budget, cgroup quotas and limits, impossible overrides, `vm_stat` and `cpu.max` parsing, one retry at half concurrency, cancellation | `project-runtime.test.ts`, pipeline test | verified |
| P2-14 | draft and final: different keys and files; final untouched by a draft; 960x540 draft | plan and pipeline tests; real draft and final renders probed | verified |
| P2-15 | benchmarks | below: the pipeline with the stand-in, and real Remotion renders | verified (one machine) |
| P2-16 | CI: pure tests plus short real-media smoke, no keys or downloads | the integration job runs the new tests; the smoke job runs the JSON demo in draft (synthetic picture, generated music) | wired; runs when the branch is pushed |

## Samples

`pnpm project validate films/declarative-demo/project.json`:

```text
films/declarative-demo/project.json is valid: 4 scenes, 1 overlays, 1 sounds, 390 frames (13.00 s at 30 fps), 1920x1080.
  intro                    title            [0, 120)  isolated
  chapter-one              image-caption    [120, 270)  isolated
  numbers                  stat             [270, 330)  isolated
  outro                    credits          [330, 390)  timeline-dependent
```

Without the generated music, it fails before any work starts: `assets.music: media/demo-music.wav does not exist`, with the command that makes it.

`pnpm project plan` on a test project after one stand-in render. Every unit says "renderer or browser changed", because the real renderer's identity (Remotion + Chrome) differs from the stand-in's: the key check is doing its job.

```text
  a                            [0, 20)  render  renderer or browser changed
  b+c                          [20, 60)  render  renderer or browser changed  (grouped: overlay "o" spans these scenes)
  d                            [60, 80)  render  scene content changed (props, type, length or overlays); renderer or browser changed
80 of 80 frames to render. Nothing was rendered or changed.
```

`runs`, `cache status`, `cache prune --dry-run --max-gb 0`:

```text
20261221-023426-192cbc  final  finished     3/3 units  inputs changed since
3 entries, 2 MB of 10240 MB; 0 quarantined (0 MB).
would remove 848622b14a4faf73…  1 MB  last used 2026-12-21T02:34:26.470Z
…
3 entries (2 MB) would be removed; 0 MB of quarantined entries too.
```

After the dry run, `cache status` still showed 3 entries.

## Cache identity

A unit's key is the SHA-256 of canonical JSON of seven parts. Sorted keys; NaN, Infinity, `undefined` in arrays and non-plain objects are refused rather than silently encoded.

1. **content**: the scenes' types, props, lengths, offsets inside the unit, crossfades and render scopes; the overlays over the unit.
2. **assets**: the SHA-256 of the bytes of every asset the unit's scenes use.
3. **theme**.
4. **timeline**: for units with a `timeline-dependent` scene, the whole visual timeline plus the unit's start frame; otherwise empty.
5. **code**: the SHA-256 of every file in `shared/` and the project's `src/`, plus `package.json` and `pnpm-lock.yaml`.
6. **renderer**: the Remotion, bundler and React versions; the browser (Remotion's pinned build, or `CHROME_PATH` with size and date); GL; OS; CPU type.
7. **settings**: size, frame rate, the profile's scale, ProRes profile and JPEG quality; cache-schema and planner versions.

Part 4, for units with a `timeline-dependent` scene, is the whole compiled timeline (sounds and picture paths included), every asset's hash, and the unit's start frame: such a scene receives all of it. Part 5 also includes `src/renderer/project.ts`, which holds the encoding options.

Isolated units do not depend on the sounds. The sounds are in `finalKey`, together with the unit keys in order and the encode settings. The film-unchanged shortcut also requires the join version and the FFmpeg version line, the same output path, and the same SHA-256 of the file on disk. That SHA-256 is the one taken of the staged file the join verified, before publishing, and only one render per project and profile runs at a time, so another run cannot slip a different film under the record.

Inputs are hashed once at planning and checked again after bundling and after joining. A change in between stops the render before anything is stored under the old key or recorded as finished. `snapshotDigest` covers the project, the asset hashes, the code, the renderer and the profile; a resume must match it exactly.

## Fallback rules

| Situation | What happens |
|---|---|
| A cache entry is damaged, truncated, mismatched or has bad metadata | Quarantined; treated as a miss with the reason; the unit is rendered. |
| The cache would exceed `ODK_CACHE_MAX_GB`, or less than 2 GB of disk would remain | The entry is not written; the render continues and the summary says why. |
| `--no-cache` | No cache reads or writes; the run's own units still allow `--resume`. |
| A finished unit of the run being resumed is missing or fails its check | Rendered again, with a warning. |
| Resume, but the inputs changed | Refused, naming the changed parts. A plain render reuses what is still valid from the cache. |
| A lock held by a dead process on this computer | Taken over. |
| A lock from another computer, or a live one | Waited for, then refused, naming the holder. |
| An unreadable lock younger than 10 s | Treated as being written. Older: stale. |
| Renderer failure that looks like running out of memory (page crashed, target closed, `ENOMEM`) | Retried once with half the concurrency. |
| Any other renderer failure | Not retried; the unit is `failed`, the old film is kept. |
| Not even one browser tab fits in memory | Refused before rendering, with the numbers. `--memory-budget` overrides. |
| Draft profile with an odd half size | Refused (use final, or an evenly halving size). |
| Placeholder asset in the final profile | Refused unless `--allow-placeholders`. |
| A scene type that cannot be split (`composition` scope) | The whole film is one unit. |
| Code-first films | Not touched; `pnpm render` as before. |

## Resume demonstration

From `project-pipeline.test.ts`, run as separate processes like the CLI.

**Ctrl+C.** The run is interrupted while unit `b+c` renders. The process exits with **130** and prints `Interrupted (SIGINT). Continue with: pnpm project render … --resume 20261221-…`. The checkpoint holds `complete, cancelled, pending`, with no partial file and the lock released. The resume renders exactly 2 units (60 frames) and exits with 0.

**Hard kill.** The process is SIGKILLed in unit `d`. The checkpoint holds `complete, complete, running`, and the dead process's lock remains. `--resume` takes the lock over, re-checks units `a` and `b+c` (SHA-256 and ffprobe), renders only `d`, and publishes 80 frames.

**Join failure.** The old film is kept, and the checkpoint records `assembly: failed`. The resume joins again with zero renders.

## Real media metadata

The demo rendered with **real Remotion** (`pnpm project render films/declarative-demo/project.json`, Node 24; ffprobe, every frame decoded):

| File | Video | Audio | Size |
|---|---|---|---|
| final `declarative-demo.mp4` | h264 High, 1920x1080, yuv420p, 30/1, **390 frames**, 13.000 s | AAC LC, 48 kHz, stereo | 0.97 MB |
| draft `declarative-demo.draft.mp4` | h264, 960x540, 30/1, **390 frames**, 13.000 s | AAC, 48 kHz, stereo | — |

The same project rendered with the stand-in renderer (a busy test pattern, hence the larger files):

| File | Video | Audio | Size |
|---|---|---|---|
| final `…mp4` | h264 High, 1920x1080, yuv420p, 30/1, **390 frames**, 13.000 s | AAC LC, 48 kHz, stereo, 13.000 s | 15.4 MB |
| draft `….draft.mp4` | h264 High, 960x540, yuv420p, 30/1, **390 frames**, 13.000 s | AAC LC, 48 kHz, stereo, 13.000 s | 1.4 MB |
| a cached final unit (`numbers`) | ProRes HQ, 1920x1080, yuv422p10le, 30/1, 60 frames | none | 19.0 MB, read-only |

Assets: `public/assets/hero.png` is an original synthetic 960x540 picture made for the demo, 29,007 bytes, SHA-256 `cfc6c4e7…`. `media/demo-music.wav` is generated by `scripts/demo-music.mjs` and gitignored: 768,044 bytes, SHA-256 `84d4300a…`.

## Benchmarks

These measure the pipeline with the stand-in renderer: FFmpeg writes ProRes HQ 1080p frames of a test pattern in place of Remotion. They cover planning, cache checks, checksums, verification, checkpoints and the H.264 join, at the demo's real size (390 frames, 1920x1080). They **do not** measure Remotion. Setup: same machine, Node 26.13, FFmpeg 8.1, demo project (id changed), state in a fresh folder, two repetitions.

| Case | Wall time (s), rep 1 / rep 2 | Units rendered | Frames rendered | "Render" time (s) | Cache check (s) | Join (s) | Peak RSS of the tree |
|---|---|---|---|---|---|---|---|
| cold | 23.15 / 23.85 | 4 | 390 | 15.0 / 15.6 | 0 | 7.8 / 8.0 | 823 / 768 MB |
| warm, unchanged | **0.43 / 0.41** | 0 | 0 | 0 | 0.25 | 0 (film kept) | 108 / 55 MB |
| one scene edited (`numbers`, which also re-renders the timeline-dependent `outro`) | 13.83 / 13.20 | 2 | 120 | 5.2 / 5.1 | 0.14 | 8.4 / 7.8 | 795 / 760 MB |
| interrupted at unit 3 (`--no-cache`) | 12.30 / 10.34 | 2 before failing | — | — | — | — | — |
| resume (`--no-cache`) | 14.63 / 13.12 | 2 | 120 | 6.0 / 5.0 | 0 | 8.2 / 7.8 | 746 / 775 MB |
| cold, `--no-cache` | 25.64 / 23.22 | 4 | 390 | 16.4 / 15.2 | 0 | 8.9 / 7.8 | 733 / 775 MB |

Before the film-unchanged shortcut, a warm run took 7.99 s, of which 7.61 s was joining again. With the shortcut it takes 0.43 s.

These runs were made before the review fixes. Those fixes add one more hash of the assets and code after bundling and after joining: a few milliseconds for this project. They change nothing in the warm path, which neither bundles nor joins. The table was not re-measured.

Overhead of the engine itself: preparing and planning took 9–15 ms, and checking 4 cached units (SHA-256 plus ffprobe) took 0.25 s. The cache for this 13 s film held 162 MB of ProRes HQ.

Memory: peak RSS is the sum over the process and its children, sampled every 500 ms. That is an upper bound: shared pages count once per process, and peaks shorter than 500 ms can be missed. It is reported for macOS and Linux; Windows gets none.

For comparison, the foundation baseline rendered 8 s of the starter with Remotion in 57.4 s at a 962 MB peak.

**Real Remotion renders** of the demo (390 frames, 13 s; same Mac, one run each, other programs open, so take them as rough):

| Case | Wall time | Units rendered | Render | Join | Peak RSS of the tree | Concurrency |
|---|---|---|---|---|---|---|
| draft, cold | 20.7–27.2 s | 4 | 24.1 s | 0.6 s | 1303 MB | 1 (memory gate, 2.3 GB free) |
| draft, warm (unchanged) | **0.3–0.8 s** | 0 | 0 | 0 (film kept) | no browser | — |
| draft, resume after Ctrl+C in unit 2 | 16.8–17.8 s | 3 (1 reused) | — | — | — | 1 |
| final, cold | 25.8 s | 4 | 20.3 s | 2.7 s | 1454 MB | 2 |

Remotion's drawing dominates a cold render (bundle 1.4–1.6 s, join 0.6–2.7 s). Reusing units saves the drawing time of the reused frames; the warm case shows the floor, under a second.

## Independent review

An independent review agent read the diff, Remotion 4.0.550's sources, and ran `pnpm check` and the integration tests, without seeing these conclusions. It confirmed:

- `frameRange` is inclusive, and the ProRes, cancel and close options match the API;
- units tile the film;
- the cache and resume rules hold.

Its findings, each checked against the code, and what was done:

| Finding | Severity | Fix | Test |
|---|---|---|---|
| Two runs of one project could publish at once; the film record re-hashed the output after publishing, so it could describe the other run's film | bug | One render per project and profile (lock); the join returns the SHA-256 of the file it verified | two renders at once |
| Assets and code were hashed at planning but read later (bundle, join): an edit during a long render could be stored under the old key | bug | Inputs checked again after bundling and after joining; the render stops before storing or recording | asset and music edited mid-render |
| `timeline-dependent` keys left out sounds, picture paths and other scenes' assets, which such a scene receives | risk | Whole timeline and all asset hashes in their key | planner cases updated |
| Remotion adds its own SIGINT listener that kills Chrome and exits at once, so with the real browser, Ctrl+C skipped recording `cancelled` and the resume hint (resume still worked; the stand-in test could not show this) | bug | The pipeline removes that listener after opening the browser and cancels itself; Remotion's exit listener stays, so Chrome is still killed on any exit | smoke test with the real browser: exit 130, resume hint, no browser left |
| Reaping a stale lock could delete a reap lock that was still being written, letting two processes in | risk | Same 10 s grace as for locks; the reap lock is removed only with our token | 6-process contention |
| Scene type `"constructor"` crashed validation with a TypeError | bug | Own-property lookup | manifest cases |
| Code outside `shared/` and `src/`, and the renderer wrapper's encode options, were not fingerprinted | risk | Wrapper added; the rest documented as a rule | — |
| A concurrent prune could make quarantining fail | risk | Falls back to deleting the damaged entry | — |
| The lock contention test ran in one process and could not fail | test | Rewritten with 6 processes; shown to fail with a broken lock | — |
| `--resume latest` could pick a run that is still running | nit | Prevented by the project lock | — |
| Staging folders in `tmp/` after a hard kill; Remotion bundle folders | nit | Not fixed; listed under limitations | — |

After the review, the completion pass fixed three more things. Subprocesses had no time limits: the smoke steps, version checks, ffprobe calls and the browser's start, load and close now have them, and a step that runs too long gets SIGTERM, then SIGKILL, and fails with its output. The memory gate printed amounts rounded so far that "1.9 GB needed, 1.9 GB available" could appear; it now shows two decimals and the shortfall. And the units-against-whole check demanded identical pixels, which real renders cannot meet (above).

A further problem found while re-running: a test that failed before killing its child process left a waiting stand-in render behind. That process was stopped, and the test helper now kills its child whenever a test ends.

## Rendering is not bit-repeatable

Two whole Remotion renders of the demo, same settings, same machine, one after the other, are **not** bit-for-bit equal: 30 of 390 frames differed with two browser tabs, and 19 with one. Every difference is in `chapter-one`, the scene that zooms a picture with a fractional CSS `scale()`. It is drawn by the software backend (`swangle`, the default), so it is not GPU noise. The exact cause inside Chrome is not known.

The differences are invisible (PSNR at least 61.47 dB; largest difference of one sample 10.1 % of the range). So the units-against-whole check (`tests/smoke/project-whole.ts`) compares frame counts, size, rate and unit boundaries exactly, and pixels within a tolerance (`src/ffmpeg/compare.ts`):

| | PSNR (all planes) | Largest difference of one sample |
|---|---|---|
| Noise between repeated renders (4 pairs, 128 differing frames, plus 2 smoke runs) | ≥ 61.47 dB | ≤ 10.1 % |
| One frame late, per scene of the demo | 25.5–57.1 dB at the worst frame | 44–75 % |
| **Limit: a frame passes when both hold** | **≥ 55 dB** | **≤ 20 %** |

A PSNR limit alone is not enough: a frame one step late in a slow zoom or fade scores 57–60 dB, close to the noise, so a 50 dB limit would have passed a one-frame shift in two of the four scenes. The largest difference catches it: with these limits, a one-frame shift fails 32 or more frames in every scene. `tests/integration/compare.test.ts` checks that the comparison passes the same frames, a faint 5 % local change, and units joined from two files, and fails for a missing, extra, duplicated or reordered frame, the whole clip one frame late, a 5-frame wrong cut, a 3 % colour shift, a 2-pixel move, a 12-pixel wrong patch, another size and another frame rate. With the tolerance loosened to accept anything, all 7 pixel cases fail (checked).

## The overnight browser hang

During the first part of this work every Remotion render on the development Mac stopped at "Waiting for root component to load", from 01:58 to 02:53, including the untouched starter in the clean `main` checkout. The same browser binary (identical SHA-256) had rendered the starter at 01:25. After a restart, every render works.

A later investigation (standalone Chromium, Playwright on Node 24 and 26, plain Remotion, Phase 1, Phase 2, the smoke test) found:

- Remotion's Chromium 158 works under DevTools control: Playwright drove it through launch, page load, JavaScript, `requestAnimationFrame`, a screenshot and a clean close, 6 of 6 runs.
- The same binary hangs in Chrome's own `--screenshot` and `--dump-dom` modes, even on `about:blank` and with Playwright's 41 flags, while the 156, 159 and 161 builds do not. That quirk of this one build was taken as evidence for the hang at first. It is not: it is still there while every render works.
- The cause of the overnight hang is **not known**. At the time memory was very low (4.3 of 5 GB swap in use, 1.2–1.7 GB free) and Chrome's GPU process never got past 128 KB. It no longer reproduces, so neither can be confirmed.

Neither Remotion, the Phase 2 engine, nor FFmpeg failed. Moving to Playwright is not justified by this.

## Limitations

- **Memory model is a cautious estimate.** 1.2 GB base plus 0.35 GB per tab plus 0.75 GB headroom. Measured peaks are lower (1.30 GB with one tab, 1.45 GB with two), but they are upper bounds from one machine, so the model was not changed. With less than about 1.95 GB free it refuses to render without `--memory-budget`.
- **Real renders are not bit-repeatable** (above). Cached units are compared within a tolerance, never by hash, when checked against a fresh render.
- **Scene code must live in `shared/` or the project's `src/`.** Imports from elsewhere, and folders linked into `src/`, are not fingerprinted.
- **Leftovers after a hard kill:** cache staging folders in `.open-docu-kit/tmp/` are not cleaned automatically. Remotion's bundle folders in the system temp folder are not removed, as with `pnpm render`.
- **Orphaned Chrome after SIGKILL.** Nothing can clean up after a hard kill. Remotion's headless Chrome may keep running; the docs say how to find it.
- **Disk use.** ProRes HQ units take 12–27 MB per second of 1080p film; the default 10 GB cache holds roughly 6–13 minutes. Nothing is deleted without `cache prune`.
- **Units render one after another.** Each unit renders with Remotion's concurrency, and the browser is opened once per run. There are no parallel unit processes.
- **Plan explanations compare with the last finished plan** of the project and profile, not with every cache entry. The reuse decision is always made from the cache itself.
- **Not verified on Windows**: locks use PIDs and hostnames, and the memory sampler uses `ps`, so on Windows it reports no memory.
- **Format v1** has no video clips inside scenes, no transitions besides crossfade, and no captions.

## Files

Added (about 4,400 lines with tests):

- **Code:** `src/project/{manifest,timeline,plan,load,code,profile}.ts`, `src/cache/store.ts`, `src/checkpoint/run-state.ts`, `src/resources/{budget,monitor}.ts`, `src/pipeline/{render-project,verify}.ts`, `src/renderer/project.ts`, `src/ffmpeg/join.ts`, `src/files/lock.ts`, `src/core/hash.ts`, `src/cli/commands/project.ts`, `scripts/project.mjs`.
- **Scenes:** `shared/scenes/{contract.ts,components.tsx,ProjectFilm.tsx,entry.tsx}`.
- **Demo:** `films/declarative-demo/{project.json,public/assets/hero.png,src/*}`.
- **Comparison:** `src/ffmpeg/compare.ts` (frames within a measured tolerance).
- **Tests:** `tests/unit/project-{manifest,plan,runtime}.test.ts`, `tests/integration/{project-pipeline,compare}.test.ts`, `tests/integration/fixtures/{fake-renderer,run-project}.ts`, `tests/smoke/project-whole.ts`.
- **Docs:** `docs/{project-manifest,render-workflow,phase-2-implementation-report}.md`, `docs/architecture/adr/0007-project-units-prores.md`.

Changed:

- **Code and tests:** `src/files/output.ts` (holding the first Ctrl+C for long work; durable small writes), `src/config/env.ts` (`ODK_STATE_DIR`, `ODK_CACHE_MAX_GB`), `src/cli/run.ts`, `src/process/run.ts` (time limits), time limits at every short tool call (`src/ffmpeg/{probe,join,sheet}.ts`, `src/doctor/checks.ts`, `src/renderer/render.ts`, `src/resources/{budget,monitor}.ts`), `scripts/start.mjs` and `src/doctor/checks.ts` (Node.js 24 and 26), `tests/unit/architecture.test.ts` (five modules, and the one allowed file outside `src/`), `tests/smoke/starter.ts` (bounded steps, Ctrl+C and resume, leftover browsers).
- **Configuration:** `package.json` (`project` script; `engines` Node 24 or 26), `.nvmrc` (24), `.github/workflows/ci.yml` (Node 24 and 26), `tsconfig.films.json`, `.gitignore` (`.open-docu-kit/`), `.env.example`.
- **Docs:** `docs/architecture/ARCHITECTURE.md`, `README.md`, `AGENTS.md`, `CONTRIBUTING.md`.

No dependency was added or upgraded. No showcase film, existing scene code or asset was changed.
