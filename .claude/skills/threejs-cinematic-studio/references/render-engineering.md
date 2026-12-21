# Deterministic rendering and delivery

Preserve the existing capture interface and engine architecture. Discover renderer/version, GPU backend, headless browser, frame readiness, output size, fps, color management, audio mux and existing performance budget. Do not add a second render loop or switch WebGL to WebGPU without explicit scope.

## Frame contract

Use integer frame index and rational fps (e.g. 30000/1001) or project's explicit timebase. For CFR frame n at time n/fps, with n in [0,N). Choose frame count and report duration N/fps. Expose a seekable renderAt(time/frame) through the project's API; await textures, fonts, GLB, shader initialization and render completion as appropriate. Disable wall-clock animations, CSS transitions and uncontrolled RAF during capture. Seed object generation by stable identity; derive per-frame noise from frame/seed. Reset or replay any history-dependent state when seeking. Fixed-step sims should be baked or replayed with versioned checkpoints. Temporal accumulation and motion blur need explicit sample/reset policy. Test frame A, B, A and compare the A images with a documented tolerance (exact hash where stable, pixel diff otherwise).

## Rendering and resource budget

Profile a demanding shot first: frame time, GPU renderer, draw calls, triangles, texture memory, capture and encode costs. Headless may fall back to software; record actual backend, not assumed flags. Reuse static meshes/materials; instance repeated items; bound shadow, reflection, raymarch and post resolutions. Use distance-aware detail and test camera transitions. Dispose owned GPU resources, listeners and render targets; do not dispose shared resources while in use. Keep worker count within CPU/RAM/VRAM budget; avoid resource contention. For temporal effects with dependencies on earlier frames use isolated chronological chunks with warm-up/checkpoints, not arbitrary parallel seeks.

For quality, evaluate motion blur using deterministic shutter samples only when needed, accumulate in an appropriate linear representation and test edges/cuts. Keep random film grain tied to frame index or add in finishing if suitable. Preview low resolution first, then crop at final resolution and render representative full-quality shots.

## Capture, resume and encode

Use existing frame naming and encoder pipeline. Atomic frame writes plus a manifest keyed by scene/config/assets/renderer/quality help resume; verify dimensions and completeness, invalidate stale frames if inputs change. Do not quietly reuse incompatible cache. Check frame sequence begins at expected index with no missing frames, duplicated indices or truncated files. If existing pipeline lacks resumability, don't add it unless required; use a clean output folder.

Example only for an existing numbered PNG CFR sequence starting at zero (adapt paths, fps, codec and spec):

```sh
ffmpeg -framerate 30 -start_number 0 -i frames/frame-%06d.png -c:v libx264 -crf 18 -pix_fmt yuv420p -movflags +faststart output.mp4
ffprobe -v error -show_streams -show_format -of json output.mp4
```

Use even output dimensions for yuv420p; preserve aspect, color metadata and alpha requirements (H.264/yuv420p has no alpha). Audio mux with explicit mapping and duration policy; don't hide timing errors with `-shortest`. Validate file exists, decodes, correct codec/resolution/fps/duration/audio and playable first/last frames. Test selected cut boundaries for glitches. Report actual commands and evidence. Do not claim performance gains without measurements.
