# Phase 2.1 implementation report: GPU-first rendering, CPU fallback, overrides, diagnostics, tiered CI

**Verdict: implemented, and verified on macOS (Apple silicon, M1), Node.js 24 and 26.** Every check below ran
there: all tests, the smoke test on both Node versions, and real renders drawn on the GPU and on the CPU, encoded
with VideoToolbox and with libx264, with system Chrome and Playwright's Chromium, a forced CPU fallback and
invalid overrides. **Not verified:** Linux real renders of this branch (Tier 2 runs them after a merge to `main`),
every other platform (Tier 3 has not run), and every GPU other than Apple's (no hardware here; Tier 4 is
manual). Their statuses in [platform-support.md](platform-support.md) say so.

Phase 2 (`dc0a129`) was complete and verified before this work started; this phase extends its engine without
replacing it. The film scripts of Phase 1 are unchanged: they still draw with `GL=swangle` by default.

## What was built

| Area | Result |
|---|---|
| Acceleration modes | `auto` (default), `gpu`, `cpu`, for drawing and encoding separately; all four combinations work (`--render-acceleration`, `--encode-acceleration`, `--acceleration` for both, `--encoder`). |
| Deciding "GPU works" | drawing: the browser's own WebGL renderer, asked after starting it with the GPU back end (SwiftShader, llvmpipe, Microsoft Basic Render Driver count as no GPU); encoding: a one-second test encode with the real options. Never from a list of encoders. Results kept per run. |
| Fallback | `auto` only, once per run, logged with the reason and kept in the summary and run record: browser start or page load failing on the GPU back end, software WebGL, a graphics failure in a unit (finished units kept), a hardware encoder failing on the film (encoded again with libx264). Never for scene errors, missing files, changed inputs or Ctrl+C. `gpu` mode turns each case into an error with a hint. |
| Back ends | GPU: `angle` (macOS, Windows), `angle-egl` (Linux). CPU: `swangle`. `GL` still overrides either. Encoders: VideoToolbox (macOS), NVENC, QSV, AMF (Windows), NVENC, QSV, VAAPI, AMF (Linux), libx264. |
| Cache | unit keys no longer contain GL, CPU type or anything hardware-specific; each unit is stored per GL back end that drew it. `auto` reuses either (GPU first), `gpu` and `cpu` only their own. Resume and the published film follow the same rule; a film is joined again if its units were drawn differently or its encoder does not suit the mode. |
| Browsers | `remotion` (default), `system`, `playwright` (found, not installed: Playwright is not a dependency), or a path, macOS `.app` bundles included. Checked before use; version read without risk (see below); a browser other than Remotion's draws its own cache entries and is announced. Browser start and page load are bounded (`--browser-timeout`, default 60 s); a browser that never starts is killed with its process group. No security flag added. |
| FFmpeg and ffprobe | `--ffmpeg-executable`, `--ffprobe-executable`, `ODK_FFMPEG`, `ODK_FFPROBE`; an overridden FFmpeg brings its sibling ffprobe. Every call goes through the override; messages name it. |
| Executable checks | exists, is a file, executable (POSIX), `.exe` (Windows), Mach-O/ELF/PE matches the system, CPU type native, emulated (Rosetta, Windows on Arm: a note) or incompatible (an error), and FFmpeg/ffprobe say what they are. |
| Settings | command line > project `render` block > environment/`.env` > default; at one level a stage's own setting beats the general one; contradictions refused. A project file cannot name programs. Budgets: `--cpu-budget`, `--memory-budget`, `--concurrency`. |
| Doctor | `pnpm run doctor [--probe] [--json]` plus the engine options: platform status, CPUs and memory, each setting with its source, FFmpeg/ffprobe path, version and CPU type, hardware encoders (listed, and with `--probe` tested), browser (source, version, mode), with `--probe` each back end's WebGL renderer and start time, the cache. Fails exactly when a render with the same options would. No environment values beyond its own settings, no keys. |
| CI | four tiers ([ci.md](ci.md)): fast checks on every push; real renders on merges, release candidates and by hand; a platform matrix weekly and by hand; GPU hardware by hand on a self-hosted runner. |

New modules: `src/config/engine.ts`, `src/ffmpeg/encoders.ts`, `src/renderer/browsers.ts`,
`src/pipeline/acceleration.ts`, `src/process/tools.ts`, `src/process/children.ts`, `src/files/remove.ts`,
`src/cli/engine.ts`, `src/doctor/engine.ts`. Upstream behaviour was checked against Remotion 4.0.550's own source
(`gl` values, `chromeMode`, `openBrowser`, its launch timeout and process handling) and `ffmpeg -h encoder=…` of
FFmpeg 8.1; Remotion's `chrome://gpu` check fails in the headless shell (`net::ERR_FAILED`), which is why the
engine asks WebGL directly.

## Problems found and fixed on the way

| Problem | Evidence | Fix |
|---|---|---|
| **Lock race (Phase 2 code):** a process that saw the lock file vanish counted "missing" like "unreadable", and could delete a lock another process had just created but not yet written, so two processes held it. | The six-process lock test failed once under load; a scripted replay against `dc0a129`'s `lock.ts` deleted the fresh lock. | A missing lock is retried, never reaped; a stale lock is removed only if it is still the very file seen (same token, or same inode and change time if unreadable). Regression test added. |
| A browser override that hangs on `--version` left its child processes running (only the direct child was killed), and delayed the run by 10 s. On Windows, `chrome.exe --version` opens the browser instead of printing. | End-to-end run with a hanging fake browser: one orphaned process left. | The version check runs in its own process group, killed as a whole on timeout; on Windows the version is read from Chrome's versioned folder. A test fails without the fix. |
| Remotion gives up on a browser that does not answer in time without stopping it. | Remotion 4.0.550 `BrowserRunner.js`: the launch timeout rejects without killing the process. | The engine kills new browser processes (process group / `taskkill /T`) when a start fails. Verified: nothing left. |
| A required hardware encoder was checked only after all units were drawn. | `--encoder h264_nvenc` on the Mac rendered first, then failed. | A required encoder is tested before anything is rendered (0 s instead of 21 s to the error). |
| Read-only cache files: Windows refuses to delete them; Node 24's recursive `rmSync` reports a locked folder as `ENOTEMPTY`. | The test for the remover failed with `ENOTEMPTY` before that code was handled. | `removePath` restores the owner's write permission and tries once more; used everywhere cache files or their links are removed or replaced. |
| An ELF program on macOS was reported as "built for x64" rather than "a Linux program". | Manual check with a fake ELF file. | The system format is checked before the CPU type. |
| `--acceleration fast` was reported twice. | Manual check. | Errors are de-duplicated. |

## Tests

| Check | Node 24.22.1 | Node 26.13.0 |
|---|---|---|
| `pnpm install --frozen-lockfile` | unchanged | unchanged |
| Biome | pass (102 files) | pass |
| Types (3 projects) | pass | pass |
| Unit | 212 passed | 212 passed |
| Integration (FFmpeg 8.1, no libass) | 54 passed, 2 skipped (libass) | 54 passed, 2 skipped |
| Python | OK | OK |
| Smoke (real Remotion) | 15/15 in 118 s | 15/15 in 116 s |

The final smoke runs used `ODK_MEMORY_BUDGET=2G`: other programs on the 8 GB machine left about 1.85 GB free,
0.1 GB below the engine's cautious estimate for one browser, and the engine refused to start (as it should). The
measured peak of these renders is about 1.4 GB. Full runs without a budget passed earlier, when more memory was
free, before the last change (the browser version check): 126 s and 124 s.

New tests: `tests/unit/engine.test.ts` (settings and precedence, contradictions, GL overrides, the project's
`render` block, GPU/CPU rules, graphics-failure detection, WebGL renderer classification, executable headers and
checks with paths containing spaces and non-ASCII letters, app bundles, FFmpeg overrides, PATH lookup, encoder
choice with a simulated FFmpeg, browser discovery, the version check, the doctor's report, CPU budget, child
processes, read-only removal) and `tests/integration/acceleration.test.ts` (through the real pipeline with real
FFmpeg and a simulated card and encoder: GPU works; no GPU; GPU fails to start; `gpu` mode errors; `cpu` mode; a
GPU crash mid-film keeping finished units (mixed back ends); scene errors not taken for GPU failures; cache
after fallback across modes; resume across modes; hardware encoding, its fallback and a missing required
encoder; an awkward path). Simulated hardware proves the engine's decisions, not hardware compatibility.

The smoke test's units-against-whole comparison now runs on the CPU (see below), and a new step renders with the
default engine and checks the film and which back end drew it. On the M1: drawn with `{"angle":390}` (ANGLE,
Metal, Apple M1), encoded with `h264_videotoolbox`; units against whole (CPU) 62.2 dB at worst.

## Real renders on the M1 (section 22)

JSON demo, final profile, 1920×1080, 390 frames, memory budget 2 GB (8 GB machine, 1.6 GB free):

| Run | Drawing | Total | Peak memory | Film |
|---|---|---|---|---|
| `--acceleration cpu --no-cache` | 19.5 s (`swangle`) | 25.3 s | 1391 MB | h264 High, yuv420p, 390 frames, AAC 48 kHz stereo, 13.000 s, 0.96 MB, decodes cleanly |
| `--render-acceleration gpu --encode-acceleration cpu --no-cache` | 9.0 s (`angle`) | 14.2 s | 1353 MB | same format, 1.00 MB |
| the same again | 11.1 s | 17.1 s | 1373 MB | |
| `--render-acceleration gpu --encoder h264_videotoolbox` | 9.7 s | 15.0 s | 1240 MB | same format, 1.42 MB, decodes cleanly |
| `auto` afterwards | — | 0.3 s | 105 MB | kept: units reused from the cache, film already made with an accepted encoder |

Draft profile with `auto`: GPU drawing and VideoToolbox in 13.8 s. Overrides: system Chrome 159 (CPU, draft)
43 s and Playwright's headless shell 159 21 s, both complete; an invalid browser, FFmpeg or ffprobe, a
contradiction or a bad value each stop at once with a message naming the setting. A fake browser that hangs:
refused after the 5 s timeout, nothing left running. `doctor --probe`: 1.5 s (GPU back end 728 ms, CPU back end
205 ms, VideoToolbox test encode 220 ms); without probes 0.4 s.

Comparisons (PSNR, ffmpeg's `psnr` filter): CPU against GPU 57.1 dB average, 52.6 dB worst; libx264 against
VideoToolbox films 52.1 dB average; two GPU renders 67.6 dB average, 56.8 dB worst.

### GPU renders are noisier

Two GPU renders of the same film differ more than two CPU renders: one frame of 390 had 20.3 % of its pixels
faintly different (59.2 dB), above the 20 % that Phase 2 measured as the CPU's noise and set as the tolerance.
The tolerance was not loosened. The units-against-whole check, which tests the segmentation and not the drawing,
runs on the CPU where its tolerance was measured; a GPU tolerance needs more data ([Phase 3](phase-3-roadmap.md),
item 7).

## Not verified, and risks

- **Linux:** this branch's real renders run in Tier 2 after a merge; until then Linux is *expected*. `angle-egl` on
  a Linux GPU and every Linux hardware encoder: never run.
- **Windows:** *experimental*. Unit tests did not all pass there in CI before this phase (informational job at
  `855ea52`); not looked into here because no Windows machine was available. The process-tree cleanup through
  PowerShell, termination, drive letters and long paths are untested there.
- **NVENC, QSV, AMF, VAAPI:** options follow FFmpeg's documentation and are guarded by the test encode; no film has
  been made with them.
- **Tier 3 and 4 workflows** have not run yet; runner labels (`macos-15-intel`, `windows-11-arm`,
  `ubuntu-24.04-arm`) are GitHub's at the time of writing.
- The workflow files were checked by a YAML parser and by hand, not by GitHub, before the push.
- Mixed films (GPU and CPU units after a fallback) differ from a single-back-end film by about 52–57 dB in the
  affected units: invisible, but not identical.

## Phase 3

[phase-3-roadmap.md](phase-3-roadmap.md): proposals from these measurements, starting with measuring a long film.

## Commits and CI

Branch `phase-2-engine`, on top of Phase 2 (`dc0a129`):

| Commit | |
|---|---|
| `7c54bc7` | fix(files): never reap a lock another process has just created |
| `eb115cc` | feat(engine): add cross-platform GPU-first rendering and CPU fallback |
| `89bf68f` | feat(cli): add environment diagnostics and executable overrides |
| `ec77df2` | ci: introduce efficient tiered platform validation |
| `fe9ae26` | docs: document platform support and phase 3 roadmap |

`eb115cc` and `89bf68f` were each checked on their own (Biome, types, tests) in a separate worktree.

CI on GitHub for `fe9ae26`: **Tier 1 passed** (run 50809291062): Biome, types, unit tests (14 files), the doctor,
integration tests 55 passed and 1 skipped (the "subtitles without libass" test, which only runs where FFmpeg lacks
libass; Ubuntu's FFmpeg 6.1.1 has it), Python 11 tests. Tiers 2–4 have not run: Tier 2 starts after a merge to
`main`; Tiers 3 and 4 run by hand once their workflows are on `main`. GitHub notes that `actions/checkout@v4`,
`setup-node@v4` and `setup-python@v5` target the deprecated Node 20 runtime; they still run, and updating them is
separate work.
