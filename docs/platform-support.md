# Platforms, GPU and CPU rendering

`pnpm project render` (the [project engine](render-workflow.md)) uses the graphics card when it really works,
and the CPU when it does not. This page says what is supported where, how the engine decides, how to choose
programs yourself, and how to check a computer with `pnpm run doctor`.

Every command draws on the GPU by default: `pnpm project render`, and the film scripts `pnpm render` and
`pnpm run demo`. Each starts the browser with the GPU back end, checks that WebGL really runs on a graphics card, and
draws on the CPU (`gl=swangle`) otherwise, saying why. `ODK_ACCELERATION=cpu` always draws on the CPU; `gpu` requires
the GPU. `GL` in `.env` names a back end and is used as given. The film scripts' video pieces are still encoded with
libx264, at the settings their quality depends on; the project engine chooses its encoder as described below.

## Support by platform

A status is changed only by evidence: a real render checked on that platform. Compiling, or finding an encoder
listed, is not evidence.

| Platform | Status | What has really been run there |
|---|---|---|
| macOS, Apple silicon (arm64) | **verified** | Apple M1, macOS 26, Node 24.22 and 26.13: all tests, the smoke test, real renders drawn on the GPU (ANGLE on Metal) and on the CPU (SwiftShader), encoded with VideoToolbox and with libx264; the CPU fallback; system Chrome and Playwright's Chromium as browsers. |
| Linux x64 | **expected** | CI runs the tests and real CPU renders (Ubuntu 24.04, Node 24 and 26) once this branch's Tier 2 run has passed. GPU drawing and hardware encoding on Linux have never been run. |
| Linux arm64 | **expected** | Remotion publishes its browser for it. Tier 3 (`platforms.yml`) covers it; not run yet. |
| macOS, Intel (x64) | **expected** | Remotion publishes its browser for it. Tier 3 covers it; not run yet. |
| Docker (Linux x64, arm64) | **expected** | As Linux; Tier 3 runs the tests and smoke test in `node:24-bookworm`; not run yet. No GPU in a container unless you pass one through, which has never been tried. |
| Windows x64 | **experimental** | Unit tests ran in CI for information and did not all pass before this phase. No real render has been checked. Tier 3 covers it. |
| Windows on Arm (arm64) | **experimental** | Remotion's Windows browser is x64 and runs under emulation. Never run. |
| anything else | unsupported | Remotion publishes no browser for it. |

`pnpm run doctor` prints this status for the computer it runs on.

## GPU and CPU: what each stage can use

A render has two stages that use the hardware differently. Each has its own mode.

| Stage | GPU means | CPU means |
|---|---|---|
| **render**: the browser draws each frame | WebGL through ANGLE on the graphics card: `gl=angle` on macOS (Metal) and Windows (Direct3D), `gl=angle-egl` on Linux | `gl=swangle`: SwiftShader, Chrome's software rasterizer |
| **encode**: FFmpeg makes the H.264 film | a hardware encoder: `h264_videotoolbox` (macOS), `h264_nvenc` (NVIDIA), `h264_qsv` (Intel), `h264_amf` (AMD, Windows), `h264_vaapi` (Linux) | `libx264` |

Units are always written as ProRes by Remotion's software encoder. Using hardware for that is a [Phase 3](phase-3-roadmap.md) candidate.

### Modes

| Mode | render stage | encode stage |
|---|---|---|
| `auto` (default) | GPU if the browser really gets one, else the CPU | a hardware encoder if one passes a test encode, else libx264 |
| `gpu` | GPU or an error: never the CPU | a hardware encoder or an error: never libx264 |
| `cpu` | CPU only; no GPU back end is started | libx264 only; no hardware encoder is tried |

`--acceleration` sets both stages; `--render-acceleration` and `--encode-acceleration` set one. All four
combinations work, for example `--render-acceleration gpu --encode-acceleration cpu`. `--encoder NAME` names an
encoder, and implies its stage's mode (`--encoder libx264` means CPU encoding); naming a hardware encoder with
`--encode-acceleration cpu` is refused as a contradiction.

### How "the GPU works" is decided

Not from a list. For drawing, the engine starts the browser with the GPU back end and asks WebGL which renderer it
got (about 0.2 s in the open browser). A renderer that names SwiftShader, llvmpipe, a "Basic Render Driver" or no
WebGL at all is software, and counts as no GPU. For encoding, FFmpeg listing an encoder proves nothing (Homebrew's
FFmpeg lists `h264_videotoolbox` on any Mac; Linux builds list `h264_nvenc` without an NVIDIA card), so each
candidate encodes one second of a test pattern with the real options; only one that succeeds is used. Results are
kept for the run (encoders: per FFmpeg, encoder and quality).

### Fallback in `auto`

The engine falls back to the CPU, once per run, and says why in the log, the summary (`Fallback:` lines,
`acceleration.fallbacks` in `--json`) and the run record, when:

- the browser does not start, or the film's page does not load, with the GPU back end in time (`--browser-timeout`);
- WebGL reports a software renderer;
- a unit fails with what looks like a graphics failure (lost WebGL context, GPU process gone, ANGLE, Metal, Vulkan,
  EGL, Direct3D errors, a crashed page or closed browser). Units already finished on the GPU are kept; that unit
  and the rest are drawn on the CPU;
- a hardware encoder passes its test but fails on the film: the film is encoded again with libx264.

It does **not** fall back for errors that the CPU would repeat: a scene that throws, a missing file, a project
that changed during the render, Ctrl+C. Those fail as before, with `--resume` to continue. Running out of memory
is handled separately (one retry with fewer tabs, as in Phase 2).

In `gpu` mode, every one of those cases is an error that names the stage and suggests `auto` or `cpu`.

### Films drawn by both

After a fallback, one film can hold units drawn on the GPU and units drawn on the CPU. The two are not identical
pixel for pixel; measured on the demo (1080p): GPU against CPU 57.1 dB PSNR on average, 52.6 dB at worst. That
is invisible, but it means:

- the cache keeps GPU and CPU drawings of a unit apart (one entry per GL back end). `auto` reuses either, the GPU's
  first; `gpu` only reuses GPU drawings and `cpu` only CPU drawings;
- a resumed run keeps a finished unit only if its mode accepts how it was drawn;
- the published film is joined again when the units it is made of were drawn differently, and when the encoder it
  was made with does not suit the mode asked for (a `cpu` run does not keep a VideoToolbox film).

### Measured on Apple M1 (8 GB), the JSON demo, final profile (1920×1080, 390 frames)

| | CPU (`swangle`) | GPU (`angle`, Metal) |
|---|---|---|
| drawing the units | 19.5 s | 9.0–11.1 s (3 runs) |
| whole run, cold | 25.3 s | 14.2–17.1 s |
| peak memory | 1391 MB | 1240–1373 MB |

| Encoding 120 noisy 1080p frames | time | size | PSNR against the source |
|---|---|---|---|
| libx264 medium, CRF 18 (final) | 7.96 s | 41.7 MB | 41.4 dB |
| `h264_videotoolbox`, `-q:v 75` (the final profile's mapping) | 1.28 s | 31.9 MB | 40.7 dB |
| libx264 veryfast, CRF 28 (draft) | 1.38 s | 1.18 MB | 36.1 dB |
| `h264_videotoolbox`, `-q:v 45` (the draft profile's mapping) | 1.04 s | 1.4 MB | 36.6 dB |

The demo film itself: libx264 0.96 MB, VideoToolbox 1.42 MB, 52 dB apart; both h264 High, yuv420p, 390 frames.

Two GPU renders of the same film are not identical either: 67.6 dB apart on average, 56.8 dB at worst, with up to
20.3 % of a frame's pixels faintly different, more than the 20 % the CPU-measured tolerance allows. The smoke
test's units-against-whole-film check therefore runs on the CPU, where its tolerance was measured
([phase-2.1 report](phase-2.1-implementation-report.md#gpu-renders-are-noisier)).

Only VideoToolbox has been run on real hardware. The NVENC, QSV, AMF and VAAPI options follow FFmpeg's own
documentation (`ffmpeg -h encoder=NAME`) and are guarded by the test encode, but have never produced a film.

## Choosing programs

| Setting | Command line | Environment |
|---|---|---|
| browser | `--browser-executable PATH\|remotion\|system\|playwright` | `ODK_BROWSER_EXECUTABLE` (`CHROME_PATH` is still read) |
| FFmpeg | `--ffmpeg-executable PATH` | `ODK_FFMPEG` |
| ffprobe | `--ffprobe-executable PATH` | `ODK_FFPROBE` |

Browser keywords: `remotion` is Remotion's own headless shell (the default; downloaded on the first render);
`system` is an installed Google Chrome (or Chromium); `playwright` is the newest browser Playwright has installed
(`PLAYWRIGHT_BROWSERS_PATH`, else Playwright's usual folder), its headless shell first. Playwright is not a
dependency of the kit; the keyword only finds what Playwright already installed. A macOS `.app` can be given as
the bundle. A browser other than Remotion's draws slightly differently, so its units are cached apart, and the run
says so. Measured here: system Chrome 159 rendered the demo (CPU, draft) in 43 s, Playwright's headless shell 159
in 21 s, both complete and valid.

An overridden FFmpeg brings the ffprobe next to it, unless ffprobe is set too.

Every override is checked before anything starts, with an error that says what to do: the file must exist, be a
file, be executable, be a program for this system (Mach-O, ELF or PE) and CPU (an x64 program on Apple silicon or
Windows on Arm works under emulation, with a note), and FFmpeg and ffprobe must say they are FFmpeg and ffprobe.
A project file cannot choose programs: a shared `project.json` must not decide what runs on your computer.

The browser keeps Chrome's security settings. The engine adds no flags of its own; Remotion itself starts its
browser with `--no-sandbox` and a few rendering flags, as it always has.

## All engine settings

The first that is set wins: command line, then the project's `render` block
([project-manifest.md](project-manifest.md#render-settings)), then the environment (or `.env`), then the default.
At the same level a stage's own setting beats the general one.

| Command line | Project `render` | Environment | Default |
|---|---|---|---|
| `--acceleration auto\|gpu\|cpu` | `acceleration` | `ODK_ACCELERATION` | `auto` |
| `--render-acceleration …` | `renderAcceleration` | `ODK_RENDER_ACCELERATION` | the above |
| `--encode-acceleration …` | `encodeAcceleration` | `ODK_ENCODE_ACCELERATION` | the above |
| `--encoder auto\|libx264\|h264_…` | `encoder` | `ODK_ENCODER` | `auto` |
| `--browser-timeout SECONDS` | `browserTimeoutSeconds` | `ODK_BROWSER_TIMEOUT` | 60 (at least 5) |
| `--cpu-budget N` | `cpuBudget` | `ODK_CPU_BUDGET` | all CPUs this process may use |
| `--memory-budget 4G` | — | `ODK_MEMORY_BUDGET` | what the system reports free |
| `--concurrency N` | — | `CONCURRENCY` | from CPUs and memory |
| `--browser-executable`, `--ffmpeg-executable`, `--ffprobe-executable` | never | as above | Remotion's browser; `ffmpeg`/`ffprobe` on `PATH` |

`GL` in the environment still works: a GPU back end (`angle`, `angle-egl`, `vulkan`, `egl`) replaces the GPU one
the engine would use, a software one (`swangle`, `swiftshader`) the CPU one.

The film scripts (`pnpm render`) read only the environment: `ODK_RENDER_ACCELERATION` or `ODK_ACCELERATION` (default
`auto`), and `GL`. With `GL` set they draw with that back end and check nothing; a `GL` that contradicts a mode set on
purpose (`GL=swangle` with `ODK_ACCELERATION=gpu`) is refused. In `auto`, a render that fails with what looks like a
graphics failure is tried once more on the CPU.

## Checking a computer: `pnpm run doctor`

```bash
pnpm run doctor            # fast: reads files and asks programs for their versions (well under a second)
pnpm run doctor --probe    # also starts the browser once per back end and test-encodes (a few seconds)
pnpm run doctor --json     # the same as JSON, for scripts and bug reports
```

It reports the platform and its status, CPUs and memory, every engine setting with where it came from, FFmpeg and
ffprobe (path, version, CPU type), the hardware encoders for this platform (in this FFmpeg or not, and with
`--probe` whether they really work), the browser (which, version, mode), with `--probe` the WebGL renderer of each
back end and how long it took to start, and the cache. It takes the same engine options as `render`, so
`pnpm run doctor --probe --acceleration gpu` fails exactly when such a render would. It prints no environment
values other than the engine's own settings, and never a key.

Its exit code is 1 when something needed is missing, as before. Here, on the M1: quick 0.4 s; with probes 1.5 s
(GPU back end 728 ms, CPU back end 205 ms, VideoToolbox test encode 220 ms).

## Paths, processes and permissions

Checked on macOS, and by tests that run on every platform in CI:

- paths with spaces and non-ASCII letters (project, assets, state folder, programs);
- programs are started directly, never through a shell, so no quoting rules apply;
- cache files are read-only and hard-linked into runs; removing them gives write permission back first, because
  Windows refuses to delete read-only files;
- locks, partial files and the published film are written by creating a new file and renaming it; a lock is taken
  over only from a process that has provably gone (this phase fixed a race where two processes could both enter);
- a browser that never finishes starting is killed with what it started (its process group on macOS and Linux,
  `taskkill /T` on Windows); Remotion closes browsers that did start;
- nothing needs administrator rights.

Not yet run on Windows: the process-tree cleanup (it uses PowerShell's `Get-CimInstance` to find the browser),
termination (Node sends `TerminateProcess` there, not a signal; Ctrl+C and resume are POSIX-only in the smoke
test), drive letters and paths over 260 characters.
