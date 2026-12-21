# Requirements

Run `pnpm run doctor` to check your computer.

## Install (free)

| Program | Needed for | macOS | Windows | Ubuntu / Debian |
|---|---|---|---|---|
| Node.js 22.18+ (LTS 22, 24 or 26) and pnpm | everything | `brew install node` | `winget install OpenJS.NodeJS.LTS` | [nodejs.org](https://nodejs.org) |
| FFmpeg 6+ with libx264 and libass | assembling, contact sheets | `brew install ffmpeg-full` | `winget install Gyan.FFmpeg` | `sudo apt install ffmpeg` |
| Python 3.10+ | optional tools only | `brew install python` | `winget install Python.Python.3.12` | `sudo apt install python3-pip` |

Then [install pnpm](https://pnpm.io/installation) (for example `npm install -g pnpm@12`; `package.json` pins the exact version and pnpm switches to it by itself) and run `pnpm install` (exact versions from `pnpm-lock.yaml`). For the Python tools, `pip install -r requirements.txt`. The Python tools are optional; the demo does not need Python.

`pnpm install` also runs `node scripts/setup.mjs`, which copies the MapLibre worker into the films and writes placeholder photos. It downloads nothing. Dependency install scripts are off unless listed in `pnpm-workspace.yaml` (none is needed).

Homebrew's plain `ffmpeg` formula is built without libass, so it cannot draw subtitles; `ffmpeg-full` can. Without libass, everything works except `"subtitles"` in `edit.json` (the demo uses it).

### What `pnpm run doctor` checks

| Check | Needed for | If missing |
|---|---|---|
| Node.js 22.18+, installed packages | everything | error (exit code 1) |
| FFmpeg, ffprobe, libx264, aac, the filters `assemble` uses | `assemble`, `sheet`, checking renders | error |
| FFmpeg `subtitles` filter (libass) | `"subtitles"` in `edit.json`, the demo | error |
| `CHROME_PATH`, `GL`, `CONCURRENCY` in `.env` are valid | `render` | error |
| Every film's `photos.json` is valid and every photo exists | `render` of that film | error (`node scripts/setup.mjs` fixes missing ones) |
| Placeholder photos | a final export | note; error with `pnpm run doctor --strict-assets` |
| 8 GB memory, Python 3.10+, Kokoro model, `PEXELS_API_KEY` | speed, `tools/*.py`, `tools/voice.py`, `pnpm pexels` | warning only |

The doctor never downloads anything.

On Linux, headless Chrome may need system libraries; Remotion lists them under [Linux dependencies](https://www.remotion.dev/docs/miscellaneous/linux-dependencies).

**Computer:** 8 GB of memory is comfortable. A graphics card is not needed. If you have one, try `GL=angle` in `.env`; it is faster.

Tested on macOS (Apple silicon) with Node 22.21, 24.22 and 26.13, pnpm 12.30, FFmpeg 6.1 and 8.1, and Python 3.14, and in CI on Ubuntu 24.04 with Node 22, 24 and 26 and on macOS with Node 26 (see `.github/workflows/ci.yml`). Windows is not verified: CI runs the unit tests there for information only.

Node 22.18 is the oldest version that runs the kit: the commands are TypeScript files that Node runs directly, without a build step. An older Node gets a clear message instead of an error.

## Accounts

None is needed for the demo or for 3D-only films.

| Account | Used for | Cost | Free way |
|---|---|---|---|
| [Pexels](https://www.pexels.com/api/) | stock clips and photos | free, with a key | download by hand in the browser |
| A voice service: we used [vidIQ](https://vidiq.com) | narration in many languages, word times | paid credits | `tools/voice.py` (English), or your own voice |
| A video generator: we used vidIQ and [OpenArt](https://openart.ai) | the talking fox | paid credits | leave the host out |
| An online editor: we used vidIQ and [Cloudinary](https://cloudinary.com) | assembling in the cloud | paid credits, or a free plan with limits | `pnpm assemble` on your own computer |
| [YouTube](https://studio.youtube.com) | publishing | free | |

## What our films cost

The Yusuf film used about 565 vidIQ credits over its whole life. Assembling took 402 of them, because each chapter was put together several times; narration took 84, stock search 49, music 25. The final version alone took about 190. `pnpm assemble` now does that step for free.

Look at stills before you pay for anything, and decide on the subtitle style first. We lost 53 credits by choosing the wrong one.

## Settings

Copy `.env.example` to `.env`. Never commit `.env`; it is in `.gitignore`. Values already set in your environment win over `.env`. Wrong values (an unknown `GL`, a `CONCURRENCY` that is not a whole number, a `CHROME_PATH` that does not exist) stop `pnpm render` before it starts.
