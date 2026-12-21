# Requirements

Run `npm run doctor` to check your computer.

## Install (free)

| Program | Needed for | macOS | Windows | Ubuntu / Debian |
|---|---|---|---|---|
| Node.js 20+ | everything | `brew install node` | `winget install OpenJS.NodeJS.LTS` | [nodejs.org](https://nodejs.org) |
| FFmpeg 6+ with libx264 and libass | assembling, contact sheets | `brew install ffmpeg-full` | `winget install Gyan.FFmpeg` | `sudo apt install ffmpeg` |
| Python 3.10+ | optional tools only | `brew install python` | `winget install Python.Python.3.12` | `sudo apt install python3-pip` |

Then `npm ci` (exact versions from `package-lock.json`; `npm install` also works), and for the Python tools `pip install -r requirements.txt`. The Python tools are optional; the demo does not need Python.

Homebrew's plain `ffmpeg` formula is built without libass, so it cannot draw subtitles; `ffmpeg-full` can. Without libass, everything works except `"subtitles"` in `edit.json` (the demo uses it).

### What `npm run doctor` checks

| Check | Needed for | If missing |
|---|---|---|
| Node.js 20+, npm packages | everything | error (exit code 1) |
| FFmpeg, ffprobe, libx264, aac, the filters `assemble` uses | `assemble`, `sheet`, checking renders | error |
| FFmpeg `subtitles` filter (libass) | `"subtitles"` in `edit.json`, the demo | error |
| `CHROME_PATH`, `GL`, `CONCURRENCY` in `.env` are valid | `render` | error |
| Every film's `photos.json` is valid and every photo exists | `render` of that film | error (`node scripts/setup.mjs` fixes missing ones) |
| Placeholder photos | a final export | note; error with `npm run doctor -- --strict-assets` |
| 8 GB memory, Python 3.10+, Kokoro model, `PEXELS_API_KEY` | speed, `tools/*.py`, `tools/voice.py`, `npm run pexels` | warning only |

The doctor never downloads anything.

On Linux, headless Chrome may need system libraries; Remotion lists them under [Linux dependencies](https://www.remotion.dev/docs/miscellaneous/linux-dependencies).

**Computer:** 8 GB of memory is comfortable. A graphics card is not needed. If you have one, try `GL=angle` in `.env`; it is faster.

Tested on Linux with Node 22, FFmpeg 6.1 and Python 3.13. The Phase 1 checks also ran on macOS (Apple silicon) with Node 26.13, npm 11.20, FFmpeg 8.1 and Python 3.14, and in CI on Ubuntu 24.04 with Node 22 and 24 (see `.github/workflows/ci.yml`). Windows has not been tested.

Running the tests needs Node 22.18 or newer (they load the TypeScript helpers in `shared/` directly).

## Accounts

None is needed for the demo or for 3D-only films.

| Account | Used for | Cost | Free way |
|---|---|---|---|
| [Pexels](https://www.pexels.com/api/) | stock clips and photos | free, with a key | download by hand in the browser |
| A voice service: we used [vidIQ](https://vidiq.com) | narration in many languages, word times | paid credits | `tools/voice.py` (English), or your own voice |
| A video generator: we used vidIQ and [OpenArt](https://openart.ai) | the talking fox | paid credits | leave the host out |
| An online editor: we used vidIQ and [Cloudinary](https://cloudinary.com) | assembling in the cloud | paid credits, or a free plan with limits | `npm run assemble` on your own computer |
| [YouTube](https://studio.youtube.com) | publishing | free | |

## What our films cost

The Yusuf film used about 565 vidIQ credits over its whole life. Assembling took 402 of them, because each chapter was put together several times; narration took 84, stock search 49, music 25. The final version alone took about 190. `npm run assemble` now does that step for free.

Look at stills before you pay for anything, and decide on the subtitle style first. We lost 53 credits by choosing the wrong one.

## Settings

Copy `.env.example` to `.env`. Never commit `.env`; it is in `.gitignore`. Values already set in your environment win over `.env`. Wrong values (an unknown `GL`, a `CONCURRENCY` that is not a whole number, a `CHROME_PATH` that does not exist) stop `npm run render` before it starts.
