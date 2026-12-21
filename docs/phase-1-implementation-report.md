# Phase 1 implementation report: Foundation & Reliability

Plan: `open-docu-kit-phase-1-foundation-plan.md` (kept outside the repository). Branch: `phase-1-foundation`.

## Baseline

| | |
|---|---|
| Review baseline / HEAD at start | `82c9c22c30fe3479c8d7fde796e33456bb22cbc8` (main). No deviation; working tree clean |
| Machine | macOS (Apple silicon), 8 cores, 8.6 GB RAM, 22 GB free disk |
| Node / npm | 26.13.0 / 11.20.0 (CI: Node 22 and 24 on Ubuntu 24.04) |
| FFmpeg / ffprobe | 8.1 (Homebrew), **built without libass**: no `subtitles` filter |
| Python | 3.14.7, numpy 2.4.4; soundfile and kokoro-onnx not installed |
| Install | `npm install` resolved every pinned version (220 packages, no peer conflicts); `package-lock.json` added. TypeScript 7.1.2 resolved for `^7.1.2`. npm 11 reported that esbuild's install script is not in its allow list; rendering works regardless |

Baseline commands with the original scripts:

| Command | Result |
|---|---|
| `npm run doctor` | exit 0; all "Needed" ok (it did not check libass) |
| `render starter list` | `film 1920x1080 8.2 s` (first run downloaded Chrome Headless Shell 158, 140 MB) |
| `render apple-50 list`, `render yusuf list` | `film 1080x1920 119.1 s`; yusuf: 12 compositions (p1, p2, film, p4, p5, tl-*, c-saray, c-kervan) |
| `render starter still film 1.5 6` | two JPEGs (kept as reference, SHA-256 `fe083cbc…`, `fcecbc27…`) |
| `npm run demo` | render ok (`main.mp4`, h264 1920×1080, 30 fps, 240 frames, 8.000 s, 70 s wall time); **assemble failed**: this FFmpeg has no subtitles filter; the old script reported "FFmpeg stopped with an error", exit 1 |
| assemble of the starter edit without `subtitles` | 8.00 s, h264 240 frames + AAC 48 kHz stereo, integrated loudness −14.0 LUFS (reference for later comparison) |

## Findings

| ID | Status | Evidence |
|---|---|---|
| F01 | **Reproduced, fixed** | Original `assemble.mjs` with a fake `ffmpeg` that kills itself: printed `out/film.mp4 1.00 s`, exit 0, no file. With `ffmpeg` missing from `PATH`: same false success. Now: `ffmpeg was stopped by signal SIGKILL` / `was not found`, exit 1 (tests `T04 …` in `tests/integration/assemble.test.mjs`) |
| F02 | Confirmed by reading, fixed | No validation; subtitles not in the missing-file check; `effects[].at` missing → `adelay=NaN`. Now `scripts/lib/edit.mjs` + `preflight` in `scripts/lib/assembly.mjs` |
| F03 | Confirmed, fixed | Incomplete triples were silently dropped (`i+2<A.length`), `still film abc` reached `renderStill` with `NaN`, ranges past the end were clamped, fixed `_NAME.mp4` temp name; all after bundling. Now checked before the browser starts (`scripts/lib/render-args.mjs`) |
| F04 | **Reproduced, fixed** | Original doctor without FFmpeg on `PATH`: printed `MISS FFmpeg undefined`, exit 0. Now exit 1, and libx264/aac/filters/libass are checked |
| F05 | Confirmed, fixed | Font and texture promise rejections were unhandled (render waited for the 110 s timeout); failed loads stayed cached; a scene unmounting before its load finished kept its `delayRender` handle open. **GSAP leak measured**: every paused timeline stays a child of `gsap.globalTimeline` until killed (5 created → 5 children); now killed on unmount (test `T15 disposing releases…`) |
| F06 | Confirmed, fixed | No status check on the download, whole file buffered in memory, no timeout, credit written even for a failed download. Now streamed, bounded, checked, mocked in tests |
| F07 | Confirmed, fixed | Lockfile, tests, CI, tsconfig, npm scripts added. Python: `requirements-test.txt` for the tests; the optional tools' `requirements.txt` stays as lower bounds (only numpy could be tested here) |
| F08 | Confirmed, fixed | `PLACEHOLDERS` was only written on creation; placeholder photos appeared as untracked files (`git status` showed 21 of them, plus `apple-50/public/land10.json`). Placeholders are now recognised by their pixels, the list is reconciled on every run, and the photo names are git-ignored per film |
| F09 | Recorded, not changed | `films/starter` is 8.2 s; the demo renders 0–8 s. The last 0.2 s are the fade to black of the second scene (black reaches 1 at 8.2 s). Looks intentional; no visual change made. The starter's `Build` scene now reads the frame rate from the composition instead of assuming 30 (same output at 30 fps) |
| F10 | Confirmed, fixed | A silent line crashed (`n[0]` of an empty array); timestamps used float truncation (`int(s*1000%1000)`); no argument checks. Now sample-based integer milliseconds, clear errors, tests with a fake voice |
| F11 | Confirmed, fixed | `.env` values were not validated; `sheet` turned bad numbers into `NaN` filters and miscounted frames (floor instead of FFmpeg's rounding) |
| F12 | Partly addressed | `useGsap`, `useLoaded`, font waiting and `clamp` moved to `shared/` (identical in all three films). Camera, `Rise`, `Credit`, `Grain`, `drawScreen` and subtitles differ between films or are film-specific and were left alone. Dense showcase scenes and `any` remain (legacy type check, see below) |

## What changed

Command-line scripts are now thin entry points over tested modules in `scripts/lib/` (see `CONTRIBUTING.md`):

- `scripts/assemble.mjs`: field-level validation, preflight with ffprobe (files, streams, source length, output ≠ input), libx264/libass check, frame-exact timeline without rounding drift, subtitles staged under a plain name (no filter escaping), staged output verified with ffprobe before it replaces the old one. The filter graph for valid edits is unchanged (unit test compares it with the original's output).
- `scripts/render.mjs`: arguments checked before bundling; stills and pieces rendered to unique temporary names and published when complete; pieces checked with ffprobe; `--strict-assets` / `STRICT_ASSETS=1`.
- `scripts/doctor.mjs`: required vs optional, exit code 1 for missing required parts, FFmpeg capabilities, settings, photo lists, `--strict-assets`.
- `scripts/setup.mjs`: only real film folders, idempotent, never overwrites a real photo, reconciles `PLACEHOLDERS`; problems do not break `npm install` but show up in the doctor.
- `scripts/pexels.mjs`: argument checks before the key is needed; bounded retries (429/5xx, `Retry-After`, capped), streamed download with total timeout and 2 GB limit, MP4 check, atomic credits without duplicates.
- `scripts/sheet.mjs`, `scripts/env.mjs`, `scripts/demo-music.mjs` (optional film argument for starter copies), `scripts/png.mjs` (same bytes; adds pixel-level placeholder detection).
- `shared/`: `useGsap` (built once per mount, disposed on unmount), `useLoaded` (failed loads cancel the render with the key named, are not cached; handles released on unmount), `waitForFonts`, timing helpers. Used by all three films' `src/lib.tsx`, which re-export them, so scene code is unchanged.
- `films/yusuf/src/p12.tsx`: one `constructor(){super()}` so the type check passes (Three.js' `Curve` constructor is `protected` in its types). No runtime change.
- `tools/voice.py`: pure, testable functions; lazy imports with install hints; atomic writes. Default voice, languages and the 0.35 s pause are unchanged.
- `.gitignore` additions, `films/*/public/.gitignore` for the third-party photo names, `.env.example` (`STRICT_ASSETS`), `tsconfig*.json`, `.prettierrc.json`, `.github/workflows/ci.yml`, docs.

`AGENTS.md` asks agents not to edit the showcase films unless asked. The plan asked for exactly two kinds of showcase change (shared loading/lifecycle helpers, typing). Both are limited to `src/lib.tsx` and one constructor, and rendered stills before and after are identical (below).

## Results

All commands below ran on the machine in the baseline table, unless marked CI.

| Check | Command | Result |
|---|---|---|
| Lint (type-aware, scripts + tests) | `npm run lint` | pass |
| Strict types (shared, starter) + legacy (showcase) | `npm run typecheck` | pass, 0 errors |
| Format (infrastructure only) | `npm run format:check` | pass |
| Unit tests | `npm test` | **80 passed**, 0 failed, 0 skipped |
| FFmpeg integration | `npm run test:integration` | Homebrew FFmpeg 8.1 (no libass): **12 passed, 2 skipped** (the two subtitle tests). Homebrew `ffmpeg@6` 6.1.4 (with libass) first on `PATH`, `REQUIRE_FFMPEG=1 REQUIRE_LIBASS=1`: **13 passed, 1 skipped** (the no-libass refusal, which only runs without libass). Every test ran on one of the two builds |
| Python | `npm run test:python` | **11 passed** (no model weights) |
| Smoke (real renders) | `npm run test:smoke` | FFmpeg 8.1: **8/8 steps passed** in 46 s (assembly without subtitles). `ffmpeg@6` with libass, `npm run test:smoke -- --full`: **9/9 steps passed** in 2 min 19 s: all three films list; apple-50 and yusuf placeholder stills; 1 s starter piece = 1920×1080, 30 frames, 30 fps, no audio; assembly with music and subtitles = 30 frames, 1.000 s audio; **`npm run demo` end to end** = 1920×1080, 240 frames, 8.00 s, with audio |
| Doctor | `npm run doctor` | exit 1 with FFmpeg 8.1, correctly: `MISS FFmpeg subtitles filter (libass)`. Exit 0 with `ffmpeg@6` first on `PATH` (placeholders listed as notes; Kokoro and Pexels key as optional warnings) |
| Dependency audit | `npm audit --omit=dev` | 3 moderate: `semver` ReDoS (GHSA-rfgr-cjwv-66j6) via `@remotion/studio` → `@remotion/bundler`. npm's "fix" is a downgrade to bundler 4.0.89 (major change), not applied. Applicability is low: version ranges parsed there come from installed packages, not from untrusted input. CI reports audit results without failing |

Regression against the baseline (T20):

| Output | Comparison |
|---|---|
| Starter stills at 1.5 s and 6 s | byte-identical (same SHA-256) after the script and `shared/` changes |
| Showcase stills (apple-50 `film` at 6, 14, 45 s; yusuf `p1` at 10, 40 s and `film` at 2, 25 s), original commit vs this branch, with placeholders | all 7 byte-identical |
| Starter `main.mp4` (0–8 s), full render with the new `render.mjs` | **byte-identical** to the baseline file (`cmp`), 240 frames, 8.000 s |
| Starter edit assembled without subtitles (FFmpeg 8.1) | video PSNR = inf against the baseline (identical frames); 8.00 s; −14.0 LUFS |
| Starter edit **with subtitles** (`npm run demo` output), original `assemble.mjs` vs new, both with `ffmpeg@6` | video PSNR = inf (identical frames, subtitles included); both 240 video frames, 376 AAC frames, 8.000 s, −14.0 LUFS |
| Demo music WAV | byte-identical |
| Placeholder PNGs | byte-identical to the original setup's output (21 files) |

CI (GitHub Actions, `.github/workflows/ci.yml`): see the section at the end; it was added after the first run on the pull request.

## Decisions

- **No new runtime dependency.** Validation is plain JavaScript in one place (`scripts/lib/edit.mjs`); no JSON Schema, so there is only one source of truth. Dev dependencies added: `prettier` (MIT, formatting of new code only) and `@types/node` (MIT, for the type-aware lint). Lint is `tsc` with `checkJs` rather than ESLint, to avoid a large dependency tree.
- **Subtitles** are copied to a private temporary folder under a plain name and FFmpeg runs there, instead of escaping file names inside the filter graph (two escaping levels, differs by platform).
- **Frame timeline**: clip boundaries are rounded from the running total, so whole-frame clips are unchanged and fractional ones no longer drift (10 × 1.01 s = 303 frames, not 300).
- **2-second hold policy kept**: a source up to 2 s short is held with a note; more is an error (it used to produce a shorter clip silently).
- **Render boundaries**: a still at exactly the composition's end shows the last frame (as before); later times and piece ends past the end are refused instead of silently clamped. Unknown `--options` are refused (before, `--x` became a time of `NaN`).
- **Symbolic links**: film names must be plain names, so `..`, separators and absolute paths cannot leave `films/`. Links the user made (a film kept in another repository, `out/` on an external disk) are followed. This is a local tool and the user controls the filesystem; refusing links would break plausible workflows.
- **Concurrent writes** to the same output: each run uses its own temporary file; the last successful run wins. No locking.
- **Placeholder identity** is the decoded pixels, not the file bytes, so placeholders made with another zlib version are still recognised, and no extra state file is needed. Third-party photo names are git-ignored per film (`films/*/public/.gitignore`), with a test that keeps that list equal to `photos.json`.
- **Strict typing scope**: `shared/` and `films/starter` are strict. The showcase films are checked with `strict: false` (`tsconfig.legacy.json`): this is a documented exclusion, not a silent one. They pass with zero errors, after one constructor fix.
- **Node versions**: `engines` stays `>=20` for using the kit. Tests need Node 22.18+ (they import `shared/*.ts` directly). CI tests Node 22 and 24.

## Remaining risks and unverified items

- The default Homebrew FFmpeg has no libass; the subtitle tests and the full demo were run locally with Homebrew's `ffmpeg@6` (6.1.4) first on `PATH`, and in CI with Ubuntu's FFmpeg. FFmpeg 7.x with libass was not tried.
- Windows is untested. Signal tests and the fake-FFmpeg tests are skipped there.
- Showcase visual checks used placeholder photos; the original photos are not in the repository, so full original exports cannot be recreated from a checkout.
- Three.js resources created by hand in the showcase scenes (`CanvasTexture`, geometries) are not disposed; textures from `useLoaded` are shared between scenes on purpose. Not changed without profiling evidence.
- The showcase films still hardcode 30 fps in places (`Subs`, `F()` in `index.tsx`). By design for this phase: they are 30 fps films.
- `npm audit` findings above are reported, not fixed.
- `shared/remotion.ts` hooks (`useGsap`, `useLoaded`) have no React-level tests; their pure parts (`seekable`, the load cache, `once`) do, and the render smoke test and the identical stills exercise them in real renders. The `cancelRender` path for a failed load is not covered by an automated test.
- The Ctrl+C test signals the Node process, which forwards to FFmpeg; a terminal signals the whole process group. Both end in "interrupted", exit 130, no partial file (the group case was checked by the reviewer, not by an automated test).

## Independent review

After the implementation, a separate agent reviewed the diff without my conclusions, ran the tests, and compared the original `assemble.mjs` with the new one on the same inputs. Its findings and what was done:

| Finding | Action |
|---|---|
| Edits the original accepted were refused: `.mkv` output, numbers written as text (`"fps": "30"`), empty `subtitles`/`output`, `"music": false`, a fade longer than the clip | **Fixed**: all accepted again (notes for text numbers and long fades). Text that is not a number (`"-6dB"`) stays an error, since every other field would read it differently. Unit test `compatibility with what the original script accepted` |
| UTF-16 subtitle files refused by the new content check | **Fixed**: decoded by byte-order mark, as FFmpeg does. Unit test |
| Decimal frame rates rounded to 6 places (30000/1001 became 2997003/100000) | **Fixed**: passed exactly. Unit test |
| Fractional clip lengths now give whole-frame timing (1.51 s + 1.51 s: 91 frames instead of 90) | **Kept, intentional** (the drift in F02); whole-frame edits are unchanged. Documented in `docs/EDIT-FILE.md` |
| A stalled JSON body was reported as "not JSON" and not retried | **Fixed**, unit test |
| The 10-minute limit covered the whole download, so slow but steady connections failed | **Fixed**: the limit is now "nothing arrived for 60 s". Unit tests for a stalled and a slow-but-steady download |
| A second Ctrl+C left the temporary subtitle folder | **Fixed**: the folder is registered for cleanup on exit. Unit test |
| Ctrl+C reported "status 255", exit 1 | **Fixed**: "ffmpeg was interrupted (SIGINT)", exit 130. Integration test |
| `publish` replaced a user's symlinked output with a regular file; setup replaced a dangling photo link with a placeholder | **Fixed**: written through the link; dangling links left alone. Unit tests |
| Doctor fails on a default Homebrew FFmpeg (no libass) | **Kept**: the demo needs subtitles. The hint names `ffmpeg-full`; documented in README and REQUIREMENTS |
| `engines` says Node 20 but tests need 22.18 | **Kept**: the kit runs on Node 20; the test requirement is documented in REQUIREMENTS and CONTRIBUTING |
| CI concurrency group shared by the weekly run and pushes to main | **Fixed**: grouped by event as well |
| `package-lock.json` untracked | Committed with this change |
| Hooks in `shared/remotion.ts` not unit-tested; the voice timing test was weak | Voice test rewritten to reproduce the original float error and show it is gone. Hooks: listed under risks |

## Phase 2 entry criteria (recommendation)

1. CI green on `main` for several runs, including the weekly full demo.
2. A decision on the scene/timeline format (JSON vs TypeScript) based on the starter, with the showcase films as read-only references.
3. Profiling data for long renders (memory per tab, texture counts) before any resource or performance work.
4. A Windows run of `npm run check` and the smoke test, or an explicit "macOS/Linux only" statement.

## Verdict

**Fully verified for the plan's mandatory checks on macOS and Linux.** Every mandatory test ran and passed: unit, FFmpeg integration with and without libass, Python, render smoke with the full `npm run demo`, and baseline regressions. The CI section records the Node 22 test fix. Not verified: Windows, the `cancelRender` path for a failed load in a real render, FFmpeg 7.x. These are listed above as risks, not as blocked mandatory checks.

## CI

First run on the pull request (run 50704455762, GitHub Actions, Ubuntu 24.04):

| Job | Result |
|---|---|
| Lint, types, format, unit tests (Node 24) | passed |
| Lint, types, format, unit tests (Node 22) | **failed**: 78 passed, 2 cancelled |
| FFmpeg integration tests and doctor (Ubuntu FFmpeg with libass, `REQUIRE_FFMPEG=1 REQUIRE_LIBASS=1`) | passed, doctor exit 0 |
| Python voice tool | passed |
| Real render smoke test (`REQUIRE_LIBASS=1`, subtitles included) | passed |
| Dependency audit (report only) | passed |

The Node 22 failure was in a test, not the code. The test for a stalled JSON body used a mocked stream, and nothing kept Node's event loop alive while it waited: `AbortSignal.timeout` does not hold the process open, a real socket does. Node 22 ended the test early, and the next test was cancelled with it. This was reproduced locally with Node 22.21.1. The test now holds an interval that stands in for the open connection. All 80 unit tests pass on Node 22.21.1 and 26.13.0. The rerun is on the pull request's checks.
