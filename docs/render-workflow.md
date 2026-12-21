# Rendering a project: units, cache and resume

`pnpm project` renders a [project file](project-manifest.md) in **units**, keeps every verified unit in a local **cache**, and records each run in a **checkpoint**. Change one scene and only its unit is drawn again; stop a render and it continues where it stopped.

```bash
pnpm project validate films/declarative-demo/project.json            # check only
pnpm project plan     films/declarative-demo/project.json            # what would be rendered, and why
pnpm project render   films/declarative-demo/project.json --profile draft
pnpm project render   films/declarative-demo/project.json            # final
pnpm project runs     films/declarative-demo/project.json            # earlier runs and their state
pnpm project render   films/declarative-demo/project.json --resume latest
pnpm project cache status
pnpm project cache prune --dry-run
```

## Commands

| Command | Does |
|---|---|
| `validate PROJECT.json` | Checks the file, the scene props, the assets (existence, containment, bytes) and the timeline. Renders nothing, writes nothing. |
| `plan PROJECT.json [--profile P] [--no-cache] [--json]` | Shows the units, which would be reused and why each other one must be rendered ("scene content changed", "an asset it uses changed", "not rendered before", …). Changes nothing. |
| `render PROJECT.json [options]` | Renders and publishes the film. |
| `runs PROJECT.json` | Lists runs of this project: finished, stopped or running now, and whether the inputs changed since. |
| `cache status` | Entries, size, limit, quarantined entries. |
| `cache prune [--dry-run] [--max-gb N] [--older-than-days N]` | Removes least recently used entries until the cache fits its limit (or `--max-gb`), and entries unused for N days. `--dry-run` only lists them. Entries in use by a running render are kept. |

Options of `render`:

| Option | Meaning |
|---|---|
| `--profile final\|draft` | `final` (default): the declared size, ProRes HQ units, x264 `medium` CRF 18. `draft`: half size, ProRes Proxy units, x264 `veryfast` CRF 28, written as `out/<id>.draft.mp4`. |
| `--concurrency N` | Frames rendered at once (browser tabs). Default: from CPUs and memory (below). Refused above the CPUs this process may use. |
| `--memory-budget 4G` | Memory the render may use, instead of what the system reports free. |
| `--cpu-budget N` | At most N CPUs for frames rendered at once. |
| `--acceleration auto\|gpu\|cpu` | GPU or CPU for drawing and encoding; `auto` (default) uses the GPU when it really works ([platform-support.md](platform-support.md)). `--render-acceleration` and `--encode-acceleration` set one stage. |
| `--encoder auto\|libx264\|h264_…` | The H.264 encoder of the film. |
| `--browser-executable PATH\|remotion\|system\|playwright` | Which browser draws. Default: Remotion's own. |
| `--ffmpeg-executable PATH`, `--ffprobe-executable PATH` | Which FFmpeg and ffprobe run. Default: those on `PATH`. |
| `--browser-timeout SECONDS` | How long the browser may take to start and load the film (default 60). |
| `--no-cache` | Neither read nor write the cache; units still go into the run's own folder, so `--resume` works. |
| `--resume RUN-ID\|latest` | Continue an interrupted run (below). |
| `--allow-placeholders` | Let the final profile use assets marked `"placeholder": true`. |
| `--json` | Print the run summary as JSON on stdout (progress goes to stderr). |

The exit code is 0 when the film was published, 1 on any error, 130 after Ctrl+C (143 after SIGTERM).

## How a render works

1. **Check.** The project file, scene props, assets and timeline are checked before anything heavy starts. Problems are listed together.
2. **Plan.** The scenes are grouped into units. Each scene is a unit of its own unless something joins it to its neighbours: a crossfade joins the two scenes, an overlay joins every scene it covers, and one `composition`-scoped scene makes the whole film one unit. Each unit gets a **cache key** (below).
3. **Each unit, in order:** use this run's verified copy (when resuming), else a verified cache entry, else render it. Rendering opens the browser once, on the first unit that needs it.
4. **Verify.** A rendered unit must be ProRes with exactly the expected number of frames, size and frame rate, and no sound (ffprobe), before it is kept. A file that only exists is not enough.
5. **Join.** FFmpeg's concat demuxer reads the units in order; the sounds are trimmed, faded, delayed and mixed sample-accurately; the film is encoded once with libx264 and AAC to a temporary file. It is published (renamed over the old film) only when ffprobe confirms its size, frame rate, exact frame count and sound. If the film already published is byte for byte the one these units, sounds and settings make, it is kept and not joined again.
6. **Record.** The checkpoint, the plan (for the next "why"), and a summary with timings and peak memory are written to the run's folder.

### Why units are ProRes, rendered from the whole film

Every unit is rendered from the **whole** composition with Remotion's frame range, so each frame is drawn with its true frame number in the film; splitting never changes what a frame shows. Units are written as ProRes, which stores every frame on its own: joining them is a plain concatenation, no frame is encoded twice, and the only lossy step is the one final H.264 encode. Remotion's H.264 cannot be lossless (CRF 0 is refused), and joining H.264 pieces would either re-encode them or cut on keyframes. See [ADR 0007](architecture/adr/0007-project-units-prores.md).

The price is disk space. ProRes HQ at 1920x1080 and 30 fps measured 12.5 MB per second of film with FFmpeg's test pattern (162 MB for 13 s), and can reach about 27 MB/s for detailed pictures (Apple's nominal 220 Mbit/s). The default 10 GB cache therefore holds roughly 6 to 13 minutes of final-quality 1080p units. Draft units (Proxy, half size) are several times smaller.

## What a cache key covers

A unit is reused only if every part of its key is the same. An unnecessary re-render is acceptable; a wrong reuse is not.

| Part | Contains | Changes when |
|---|---|---|
| content | each scene's type, props, length, place inside the unit, crossfade, render scope; overlays over the unit | you edit those scenes or overlays |
| assets | SHA-256 of every asset its scenes use | a picture's bytes change |
| theme | colours and font | the theme changes (every unit) |
| timeline | **only** for units with a `timeline-dependent` scene: the whole compiled timeline (sounds and picture paths included), every asset's SHA-256, and the unit's start | anything in the film changes, for those units |
| code | SHA-256 of `shared/`, the project's `src/`, `package.json`, `pnpm-lock.yaml` and the renderer wrapper `src/renderer/project.ts` (its encoding options) | scene code, a dependency or the wrapper changes (every unit) |
| renderer | Remotion, bundler and React versions, the browser (Remotion's own, or another's mode and version), the operating system | any of them changes (every unit) |
| settings | size, frame rate, the profile's scale, ProRes profile and JPEG quality, cache and planner versions | profile or video settings change (every unit) |

Each unit is stored once per GL back end that drew it: GPU and CPU drawings differ slightly, so they are kept apart, and which ones a render may reuse depends on its mode ([platform-support.md](platform-support.md#films-drawn-by-both)). The CPU type and the graphics card are not in the key: a cache belongs to one state folder, normally on one computer, and a key that changed with them would throw the cache away for nothing. If a state folder is moved to a computer with another CPU or card, its units are reused; whether they would be drawn identically there has not been measured, and any difference would be of the kind measured between GPU and CPU drawings (invisible, within the render tolerance or near it).

Sounds are not part of an isolated unit's key: changing them re-joins the film, and re-renders only units with a `timeline-dependent` scene. Moving an isolated scene elsewhere keeps its key; a `timeline-dependent` scene is rendered again whenever anything in the film changes.

Scene code must live in `shared/` or the project's `src/`: code imported from elsewhere, or a folder linked into `src/`, is not part of the fingerprint, so a change there would not be noticed.

Inputs are checked again during the render: after the bundle is made (it copies the code and `public/`), and after the join (which reads the sounds). If an asset or the code changed since planning, the render stops with the file's name; nothing changed is stored under the old key and the run is not recorded as finished. Only one render of a project and profile runs at a time (a lock in `projects/<id>/`); a draft and a final may run together.

`draft` and `final` never share a key or an output file.

## The cache

```text
.open-docu-kit/                       (ODK_STATE_DIR to move it)
  cache/v1/<key>/artifact.mov         read-only once published
  cache/v1/<key>/metadata.json        key, SHA-256, size, expected frames/size/rate, unit, producer
  cache/v1/<key>/last-used
  cache/quarantine/                   damaged entries moved aside, with the reason
  locks/<key>.lock                    held while an entry is written, checked or removed
  runs/<run-id>/checkpoint.json, summary.json, lock, units/
  projects/<id>/last-plan-<profile>.json, last-film-<profile>.json
  tmp/
```

- **Writing** is atomic: the entry is built in `tmp/` and renamed into place in one step. If another process published the same key first, ours is dropped. The artifact is hard-linked from the run's folder when possible, so it costs no extra disk space.
- **Reading** checks the metadata, the SHA-256 of the artifact, and the video itself (codec, frames, size, rate) before use. Anything wrong is a miss with the reason ("cache entry rejected and quarantined: artifact damaged …"), and the entry is moved to `quarantine/`. A damaged entry is never used.
- **Size.** An entry is not written when the cache would exceed `ODK_CACHE_MAX_GB` (default 10) or when less than 2 GB of disk would be left; the render goes on and says so. Nothing is deleted automatically: `cache prune` does that, only when asked, only inside the cache folder, and only folders named by a cache key, plus the quarantine.
- **Locks** name their owner (process, computer, purpose). A lock whose process has died is taken over; a lock from another computer (shared folder) is never taken over: the message names it and how to remove it.
- `.open-docu-kit/` is in `.gitignore`.

## Interruption and resume

- **Ctrl+C or SIGTERM** during a render cancels the unit being rendered, records it as `cancelled` in the checkpoint, removes its partial file, releases the locks and exits with 130 (or 143). The message names the command to continue. A second Ctrl+C ends the process at once.
- **A failed unit** is recorded as `failed` with the error; the old film is left untouched; the message names the command to continue.
- **A hard kill** (SIGKILL, power loss) leaves the run marked `running` and its lock behind. The checkpoint is always complete, since it is written with flush and rename. `--resume` takes over the dead process's lock, deletes partial files, and re-checks every unit it already finished.
- **`--resume RUN-ID`** (or `latest`) continues only when the run's inputs are exactly the same: project, asset bytes, code, renderer and profile. Otherwise it is refused and says what changed. A plain render then reuses whatever is unchanged from the cache anyway.
- A unit counts as done only when its file was verified and its SHA-256 recorded. On resume it is checked again (checksum and ffprobe) before it is used; one that fails the check is rendered again.
- After a hard kill, the headless Chrome that Remotion started may still be running, because no process can clean up after SIGKILL. Look for `chrome-headless-shell` processes and end them.

## CPUs and memory

When something has to be rendered (not when everything is reused), the concurrency is the smallest of:

- half the CPUs this process may use (`os.availableParallelism()`, limited by a container's `cpu.max`), leaving the rest for the browser's other work and FFmpeg;
- what fits in memory: available memory (Linux `MemAvailable` and the container's `memory.max`; macOS `vm_stat` free + inactive + speculative + purgeable) minus 0.75 GB kept for the system, for about 1.2 GB plus 0.35 GB per tab. These are cautious first estimates, not yet measured with the project renderer; `--memory-budget` overrides them;
- `--concurrency` or `CONCURRENCY`, when given.

If even one tab does not fit, the render is refused with the numbers, instead of making the computer swap. If rendering fails with a clear sign of running out of memory (a crashed page, a closed target, `ENOMEM`), the unit is retried **once** with half the concurrency; any other failure is not retried. The summary reports peak memory of the process tree (sum of RSS, sampled every 500 ms: an upper bound, since shared pages count once per process).

## When the engine is not the right tool

Keep code-first films (`pnpm render`) for anything with state that runs across scenes (simulations, a camera path through several scenes), for video clips inside scenes, and for the showcase films. A JSON project with a `composition`-scoped scene type still works, but as a single unit, without partial reuse.
