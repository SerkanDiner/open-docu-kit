# The project file (`project.json`)

A project film can be declared in JSON instead of written as a Remotion composition: scenes of known types, one after another, with overlays and sounds on top. `pnpm project` checks it, plans it, renders it in units, and reuses every unit that did not change (see [render-workflow.md](render-workflow.md)).

This is an addition, not a replacement. The starter and the showcase films stay code-first compositions and are rendered with `pnpm render` as before. A JSON project can still use React for anything the built-in scene types cannot do: [custom scene types](#custom-scene-types).

The example is [`films/declarative-demo/project.json`](../films/declarative-demo/project.json): 4 scenes, an overlay and music, 390 frames (13 s at 30 fps).

```bash
node scripts/demo-music.mjs declarative-demo        # its music is generated, not committed
pnpm project validate films/declarative-demo/project.json
pnpm project render   films/declarative-demo/project.json --profile draft
```

## Rules for every value

- Times are **whole frames**, never seconds. A range is half-open: a scene of 120 frames starting at 0 covers frames 0–119; the next starts at 120.
- Unknown keys are errors, everywhere, so a typo is not silently ignored.
- Ids (`id`, scene, overlay, sound and asset ids) are lowercase letters, digits and dashes, starting with a letter or digit, at most 64 characters, and unique within their list.
- Every problem is reported at once, with its JSON path: `project.json.scenes[2].props.value: must be a number`.
- Paths are relative to the folder of `project.json`, with forward slashes. URLs, absolute paths, `..`, `.` and empty parts are refused. After symbolic links are followed, a file must still be inside the project folder (and inside `public/` for images).

## Top level

| Key | Required | Meaning |
|---|---|---|
| `schemaVersion` | yes | `1`. A newer number is refused with a request to update Open Docu Kit, never guessed at. |
| `id` | yes | The project's id. Names the default output and the cache's per-project records. |
| `title` | no | Text, for people. |
| `video` | yes | `{"width", "height", "fps"}`: whole numbers; width 16–7680, height 16–4320, both even; fps 1–120. |
| `theme` | no | `{"background", "textColor", "accentColor"}` as `#rrggbb`, `"font": "sans" \| "serif"`. Defaults: `#121212`, `#ffffff`, `#e0b050`, `sans`. |
| `assets` | no | Files the scenes and sounds use, by id (below). |
| `scenes` | yes | At least one scene, played in order (below). |
| `overlays` | no | Text over the scenes at given frames (below). |
| `audio` | no | Sounds placed at given frames (below). |
| `output` | no | Where the film goes, inside `out/`, ending in `.mp4` or `.mov`. Default `out/<id>.mp4`. The draft profile writes `out/<id>.draft.mp4`. |
| `render` | no | How this project prefers to be rendered: GPU or CPU, encoder, browser timeout, CPU budget ([below](#render-settings)). Not part of any cache key. |

The whole film may last at most 3 hours.

## Assets

```json
"assets": {
  "hero":  {"path": "public/assets/hero.png", "kind": "image"},
  "music": {"path": "media/demo-music.wav", "kind": "audio"},
  "temp":  {"path": "public/assets/temp.png", "kind": "image", "placeholder": true}
}
```

- `kind` is `"image"` (`.png`, `.jpg`, `.jpeg`, `.webp`, inside `public/` so the renderer can load it) or `"audio"` (`.wav`, `.mp3`, `.m4a`, `.aac`, `.flac`, `.ogg`, `.opus`).
- Every asset must exist, be a regular non-empty file, and stay inside the project after symbolic links are followed. All missing assets are reported together, before anything is bundled or rendered.
- An asset is identified by its **bytes** (SHA-256), not by its name or date: replace a picture and exactly the units that show it are rendered again.
- `"placeholder": true` marks a stand-in. The final profile refuses placeholders unless `--allow-placeholders` is given; the draft profile allows them with a warning.
- An asset that nothing uses is a warning.

## Scenes

```json
{"id": "intro", "type": "title", "durationFrames": 120, "props": {"title": "The Story"}}
{"id": "chapter-one", "type": "image-caption", "durationFrames": 150,
 "transition": {"type": "crossfade", "frames": 12}, "props": {"assetId": "hero"}}
```

| Key | Required | Meaning |
|---|---|---|
| `id` | yes | Unique among scenes. |
| `type` | yes | A built-in type or one of the project's own. |
| `durationFrames` | yes | 1 or more. |
| `props` | depends on the type | Checked by the type; unknown props are errors. |
| `transition` | no | `{"type": "crossfade", "frames": N}`: the scene fades in over the end of the previous one. Not allowed on the first scene. |

A crossfade of N frames starts the scene N frames earlier, so the two overlap: 120 + 180 frames with a 12-frame crossfade make 288 frames. N must be shorter than both scenes, and the fades into and out of one scene must fit in it together.

### Built-in scene types

| Type | Props | Draws |
|---|---|---|
| `title` | `title` (text, ≤ 200), `subtitle` (text, optional) | a title card |
| `image-caption` | `assetId` (an image asset), `caption` (optional), `fit` (`cover` default, or `contain`), `zoom` (1–1.5, default 1.08) | a picture with a slow zoom and an optional caption |
| `stat` | `value` (number), `label` (text, ≤ 120), `prefix`, `suffix` (≤ 8 characters, optional), `decimals` (0–4, default 0) | a number that counts up |

All built-in types are **isolated**: what they draw depends only on their props, assets, the theme and their own frame, so a unit holding them can be reused wherever it moves in the film.

## Overlays

```json
"overlays": [
  {"id": "place", "type": "text", "startFrame": 150, "durationFrames": 90, "props": {"text": "Valley of the Moon", "position": "top"}}
]
```

An overlay is drawn over whatever scenes it covers. The only type in version 1 is `text`: `text` (≤ 160 characters), `position` (`bottom` default, or `top`). It must end by the end of the film. All scenes an overlay touches are rendered as one unit.

## Sounds

```json
"audio": [
  {"id": "bed", "assetId": "music", "startFrame": 0, "gain": 0.8, "fadeOutFrames": 30}
]
```

| Key | Default | Meaning |
|---|---|---|
| `id`, `assetId` | required | `assetId` must be an audio asset. |
| `startFrame` | 0 | Where the sound starts in the film. |
| `trimStartFrames` | 0 | How much of the file's beginning to skip. |
| `durationFrames` | to the end of the film | How long it plays. A sound shorter than this ends in silence. |
| `gain` | 1 | Volume factor, 0–4. |
| `fadeInFrames`, `fadeOutFrames` | 0 | Linear fades, inside the sound's length. |

Sounds are placed by sample at 48 kHz (frame × 48000 / fps), so they stay in step with the picture at any frame rate. They are mixed without normalisation: two sounds at gain 1 add up. Sounds never change an isolated scene's picture, so changing them re-joins the film without rendering those again (scenes of a `timeline-dependent` type see the whole film, sounds included, and are rendered again).

## Render settings

The optional `render` block sets defaults for this project's renders. The command line beats it; it beats the
environment and `.env` ([platform-support.md](platform-support.md#all-engine-settings)).

```json
"render": {"acceleration": "auto", "encoder": "auto", "browserTimeoutSeconds": 90, "cpuBudget": 4}
```

| Key | Meaning |
|---|---|
| `acceleration` | `"auto"`, `"gpu"` or `"cpu"`, for drawing and encoding ([modes](platform-support.md#modes)) |
| `renderAcceleration`, `encodeAcceleration` | the same for one stage |
| `encoder` | `"auto"`, `"libx264"` or a hardware H.264 encoder (`"h264_videotoolbox"`, `"h264_nvenc"`, `"h264_qsv"`, `"h264_amf"`, `"h264_vaapi"`) |
| `browserTimeoutSeconds` | how long the browser may take to start and load the film, at least 5 (default 60) |
| `cpuBudget` | at most this many CPUs for frames rendered at once |

Programs (a browser, FFmpeg, ffprobe) cannot be chosen here: a project file is shared, and must not decide what
runs on someone else's computer. Use the command line or the environment.

The block changes how a film is made, never what it shows, so it is in no cache key: switching it reuses every unit
the new setting accepts.

## Custom scene types

A project can add its own scene types, drawn by React like any Remotion film. The demo adds `credits`:

- `src/scene-types.ts`: the types' checks, loaded by Node (no React here):

  ```ts
  import {defineSceneType, objectWith, text} from '../../../shared/scenes/contract.ts';
  export const sceneTypes = {
    credits: defineSceneType<{title: string}>({
      renderScope: 'timeline-dependent',
      assets: () => [],
      parseProps(input, path, problems) { /* check input, push problems, return the props */ },
    }),
  };
  ```

- `src/index.tsx`: the film's entry, with the components: `registerRoot(projectRoot({credits: Credits}))`.
- The component receives `{props, theme, durationFrames, startFrame, timeline}`. It must draw from its frame (`useCurrentFrame()`, local to the scene) only: no `Math.random()`, no clock.

A custom type must say what its picture depends on, with `renderScope`. This decides when a cached copy may be reused, so choose the strictest one that is true:

| `renderScope` | Meaning | Reuse |
|---|---|---|
| `isolated` | Depends only on its props, assets, the theme and its local frame. | Reused wherever the scene moves, as long as those are the same. |
| `timeline-dependent` | Also looks at the rest of the film (like `credits`, which shows how much of the film has played). | Reused only when the whole timeline and its start frame are the same. |
| `composition` | Cannot be drawn in pieces at all (for example it simulates from frame 0). | The whole film becomes one unit. |

The JSON cannot choose the scope; only the scene type's code can. A type name of the project may not replace a built-in one. Custom types without a `src/index.tsx` are refused, since nothing could draw them.

Scene code is trusted like any film's code. The project file is data: it selects types by name and never names a file to import.

## What is not in version 1

Video clips inside scenes, transitions other than crossfade, per-scene sounds, captions from a script, and editing on a timeline are not part of the format yet. Code-first films can do all of these today.
