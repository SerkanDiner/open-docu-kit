# Contributing

## Checks

```bash
npm ci                     # exact dependency versions from package-lock.json
npm run check              # lint + typecheck + format:check + unit tests (about 5 s, no FFmpeg needed)
npm run test:integration   # real FFmpeg on generated test media (about 10 s)
npm run test:python        # tools/voice.py with a fake voice; needs numpy only (pip install -r requirements-test.txt)
npm run test:smoke         # real renders: all films list, 1 s of the starter, two stills, an assembly (about 1 min)
npm run test:smoke -- --full   # also the whole npm run demo
```

| Script | What it does |
|---|---|
| `npm test` | Unit tests in `tests/unit/` (Node's built-in test runner) |
| `npm run lint` | Type-aware checks of `scripts/` and `tests/` (JavaScript with JSDoc types, `tsconfig.scripts.json`): unused code, wrong types, missing null checks |
| `npm run typecheck` | Strict TypeScript for `shared/` and `films/starter` (`tsconfig.json`); the showcase films with strict mode off (`tsconfig.legacy.json`) |
| `npm run format:check` | Prettier, only for the infrastructure code (`scripts/lib`, the rewritten scripts, `shared/`, `tests/`, CI). The films keep their own style |

Tests need Node 22.18 or newer. Tests that need FFmpeg are skipped when it is missing, and the subtitle tests when FFmpeg has no libass. In CI, `REQUIRE_FFMPEG=1` and `REQUIRE_LIBASS=1` turn those skips into failures. No test needs an API key, the network (beyond installing), stock media or model weights.

CI (`.github/workflows/ci.yml`) runs all of this on every pull request, without secrets. The full demo render runs weekly and on demand.

## How the scripts are built

The files in `scripts/` are thin command-line entry points. They read arguments, call functions from `scripts/lib/`, and turn a `ToolError` into a message and exit code 1. The functions in `scripts/lib/` never exit the process, so they can be tested.

| Module | Holds |
|---|---|
| `validation.mjs` | `ToolError`, number parsing that does not turn `""` into 0 |
| `process.mjs` | running programs; a missing program, a signal or a non-zero status is always a failure |
| `output.mjs` | temporary file → check → rename; cleanup on exit and Ctrl+C |
| `paths.mjs` | film names and the folders the scripts write into |
| `edit.mjs`, `assembly.mjs` | the edit file format, the FFmpeg graph, the checks before FFmpeg |
| `media.mjs` | ffprobe, FFmpeg capabilities, checking a finished video |
| `render-args.mjs` | `npm run render` arguments and frame math |
| `assets.mjs` | `photos.json`, placeholders, strict asset mode |
| `doctor.mjs` | what `npm run doctor` checks |
| `download.mjs`, `pexels.mjs` | bounded requests, streamed downloads, Pexels |

`shared/` holds TypeScript used by all films: `useGsap` (the GSAP timeline moved by the frame number), `useLoaded` (load once, fail clearly, release the frame), `waitForFonts`, and small timing helpers. Change only what is the same for every film; a film's own camera, type and colours stay in its `src/lib.tsx`.

## Rules

- A new dependency needs a reason, a compatible licence and a test.
- Do not weaken a check or a test to make it pass. A deliberate change of a picture needs a reviewed new reference, not an automatic refresh.
- Do not commit stock clips, narration, model files, generated photos or `.env`.
- Showcase films (`films/apple-50`, `films/yusuf`) are original production code; change them only for a demonstrated problem, and compare stills before and after.
