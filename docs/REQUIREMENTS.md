# Requirements

Run `npm run doctor` to check your computer.

## Install (free)

| Program | Needed for | macOS | Windows | Ubuntu / Debian |
|---|---|---|---|---|
| Node.js 20+ | everything | `brew install node` | `winget install OpenJS.NodeJS.LTS` | [nodejs.org](https://nodejs.org) |
| FFmpeg 6+ | assembling, contact sheets | `brew install ffmpeg` | `winget install Gyan.FFmpeg` | `sudo apt install ffmpeg` |
| Python 3.10+ | optional tools only | `brew install python` | `winget install Python.Python.3.12` | `sudo apt install python3-pip` |

Then `npm install`, and for the Python tools `pip install -r requirements.txt`.

On Linux, headless Chrome may need system libraries; Remotion lists them under [Linux dependencies](https://www.remotion.dev/docs/miscellaneous/linux-dependencies).

**Computer:** 8 GB of memory is comfortable. A graphics card is not needed. If you have one, try `GL=angle` in `.env`; it is faster.

Tested on Linux with Node 22, FFmpeg 6.1 and Python 3.13. macOS and Windows should work but have not been tested.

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

Copy `.env.example` to `.env`. Never commit `.env`; it is in `.gitignore`.
