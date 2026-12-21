# Open Docu Kit

Make narrated 3D documentaries and Shorts from code. One sentence, one scene, one picture that proves it.

[![Play the one-minute showreel](docs/img/showreel-play.jpg)](https://assets.vidiq.com/compositions/067258f1-b333-4731-bc0b-6b112baad3bc/lx6r55ixf18kf5t0em69jlpz.mp4)

**▶ [Watch the one-minute showreel](https://assets.vidiq.com/compositions/067258f1-b333-4731-bc0b-6b112baad3bc/lx6r55ixf18kf5t0em69jlpz.mp4)** (Turkish narration, turn the sound on). Scenes from the Yusuf film, all drawn by the code in this repository, with original music.

This is the complete kitchen behind three finished films:

| Film | Format | Code |
|---|---|---|
| **Hz. Yusuf**, a documentary in five chapters (Turkish) | 1920×1080, 5:21 | [`films/yusuf`](films/yusuf) |
| **Apple, fifty years**, a Curious Fox Short (English) | 1080×1920, 1:59 | [`films/apple-50`](films/apple-50) |
| **Apollo 8, Christmas 1968**, a Curious Fox Short (English), made from picture references with the voice recorded last | 1080×1920, 1:28 | [`films/apollo8`](films/apollo8) |

![Frames from the Yusuf film](docs/img/yusuf.jpg)
![Frames from the Apple film](docs/img/apple-50.jpg)
![Frames from the Apollo 8 film](docs/img/apollo8.jpg)

Every frame above is drawn by code: [Three.js](https://threejs.org) scenes, timed by [GSAP](https://gsap.com), put on frames by [Remotion](https://www.remotion.dev), with maps by [MapLibre](https://maplibre.org) and the final cut by [FFmpeg](https://ffmpeg.org).

## Try it in five minutes

You need [Node.js](https://nodejs.org) 24 or 26 (24 is the primary release and the one `.nvmrc` names), [pnpm](https://pnpm.io/installation) and FFmpeg with subtitle support (libass). No account, no API key, no graphics card.

```bash
npm install -g pnpm@12      # once, if you have no pnpm; the exact version is pinned in package.json
pnpm install                # the exact versions in pnpm-lock.yaml; also prepares the films
pnpm run doctor             # says what is missing, if anything; exits with an error if something needed is missing
pnpm demo                   # makes films/starter/out/film.mp4, 8 seconds with music and subtitles
```

`pnpm doctor` (without `run`) is pnpm's own check of pnpm itself; the kit's check is `pnpm run doctor`. The first render downloads a headless Chrome. On macOS, Homebrew's `ffmpeg` has no subtitle support; `brew install ffmpeg-full` has it (`pnpm run doctor` tells you).

## Make your own film

```bash
cp -r films/starter films/my-film
```

1. Write the script, one sentence per line.
2. In `src/scenes.tsx`, write one scene per sentence. In `src/index.tsx`, put them on the clock.
3. Look at single frames before you render anything: `pnpm render my-film still film 2 6.5`
4. Render the film: `pnpm render my-film vid film main 0 8`
5. Add voice, music, stock clips and subtitles in `edit.json`: `pnpm assemble films/my-film/edit.json`
6. Check it sentence by sentence: `pnpm sheet films/my-film/out/film.mp4 2`

Read [**the recipe**](docs/RECIPE.md) before you start. It holds what we learned, including the mistakes.

Every command checks its input before it starts the heavy work, and says what is wrong. Renders and the assembled film are written to a temporary file first and replace the old file only when they are complete and checked, so a failed run never destroys a good file. A copy of the starter makes its own demo music with `node scripts/demo-music.mjs my-film`.

For a final export, add `--strict-assets` (or set `STRICT_ASSETS=1`): the render then refuses to run while placeholder photos are still in place, or while a registered model or texture ([docs/assets.md](docs/assets.md)) is missing, changed or not cleared to use. Previews keep working with placeholders.

## Documentation

- [Recipe](docs/RECIPE.md): the method, from the first line to the last check
- [Seven stages](docs/STAGES.md): picture references first, the paid voice last, each stage approved before the next (the Apollo 8 film)
- [Requirements](docs/REQUIREMENTS.md): what to install, which accounts, what is free, what it cost us
- [Stock footage from Pexels](docs/PEXELS.md): with the API or by hand in the browser
- [The edit file](docs/EDIT-FILE.md): all options of `edit.json`
- [Project films in JSON](docs/project-manifest.md): scenes, overlays and sounds declared in a file, rendered with `pnpm project`
- [Rendering in units](docs/render-workflow.md): what is reused, the cache, draft and final, resuming an interrupted render
- [The shared camera](docs/camera.md): camera moves, lenses, focus and depth of field for Three.js scenes, frame by frame
- [Roadmap](docs/documentary-cinematic-roadmap.md) and [where it stands](docs/roadmap-status.md)
- [Platforms, GPU and CPU](docs/platform-support.md): what is supported where, GPU-first rendering with CPU fallback, choosing the browser and FFmpeg, `pnpm run doctor --probe`
- [Türkçe kısa rehber](docs/TURKCE.md)
- [Credits and licences](CREDITS.md)
- [Contributing](CONTRIBUTING.md): tests, checks and development commands; [CI tiers](docs/ci.md)
- [Architecture](docs/architecture/ARCHITECTURE.md): the modules in `src/`, how a command runs, and the decisions behind them

Working with an AI coding agent? [`AGENTS.md`](AGENTS.md) tells it how to work in this repository.

## What is in the box

```
films/starter     small, commented example: start here
films/yusuf       about 60 scenes: well, caravan, palace, prison, maps, dreams
films/apple-50    vertical film with photo depth scenes, timeline, word subtitles, NumPy score
films/apollo8     vertical film: Saturn V, Moon, Earth, cabin, Mission Control, night sea; shots as files, voice placed last
scripts/          the commands: render, assemble, contact sheet, Pexels search, doctor (thin entry points)
src/              what the commands do, in TypeScript modules: renderer, ffmpeg, assets, config, …
shared/           helpers all films use in the browser: the GSAP clock, loading, timing
tests/            unit, FFmpeg integration, Python and render smoke tests
tools/sculpt.py   people, camels and cows as meshes, from mathematics
tools/textures.py stone, cracked earth and sand
tools/voice.py    free offline English narration
```

The showcase films are the original production code, written dense and fast. The starter is the readable one.

Product photos, stock clips, narration and the fox are **not** in this repository, because they belong to other people or to the channel. Missing photos are replaced by placeholders, and `photos.json` in each film names the originals.

## Licence

Our code is [MIT](LICENSE). **Remotion has its own licence**: free for individuals, non-profits and companies of up to three people; larger companies need a paid one. See [CREDITS.md](CREDITS.md).
