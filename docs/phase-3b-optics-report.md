# Slice 10 report: lens and optics (roadmap 3B, L2–L5)

Follows [slice 09](phase-3a-camera-report.md). Branch `roadmap-10-optics`, from `main` 37bc088.

## What was built

| Roadmap item | What | Where |
|---|---|---|
| L2 focus | Focus on a distance or a point, or a pull between two that holds before and after; eased in dioptres. A point's distance is taken along the line of sight. | `shared/camera/optics.ts` |
| L3 depth of field | Optional `<DepthOfField>`: thin-lens blur per pixel from the depth buffer, a fixed-spiral gather, no new dependency. It refuses to run, with the reason, instead of drawing a sharp frame. | `shared/camera/DepthOfField.tsx` |
| L5 lenses by use | `wide-context`, `documentary-normal`, `standard`, `detail`, `telephoto`, with overrides | `LENSES` in `optics.ts` |
| Demo | A fourth lab beat: locked 50 mm f/4 on the bank; the focus pulls from reeds 0.9 m away to a leaf caught against a stone 4 m away. The `rack-sharp` composition is the same beat without depth of field. | `films/cinematic-lab/src/Rack.tsx` |

The stream's world was split from its tracking camera (`StreamWorld`) so both beats share it. The tracking shot is
unchanged: its frame at 12.5 s matches the slice 09 video at 47.8 dB, which is the difference between a JPEG still and
an H.264 frame.

## Decisions

| Decision | Why |
|---|---|
| Own shader, not three's `BokehPass` | `BokehPass` blurs in proportion to the distance from the focus plane, scaled by an "aperture" that is not a lens setting. The roadmap asks not to pretend physical effects; the thin-lens formula gives the blur of a real focal length and f-number, and depth-of-field tables use it. |
| Off unless a scene adds it | Evidence and labels must stay readable; HTML captions and labels are outside the canvas and never blurred. |
| `useFrame` at priority 1, to draw only | It is R3F's way to replace the draw step. The callback reads no clock and keeps no state. AGENTS.md now names this one exception instead of leaving the rule broken silently. |
| Focus pulls in dioptres | Equal steps in 1 / distance give an even change of blur; a straight average of distances hurries through the near end. |
| No shutter or motion blur parameter | The roadmap allows motion blur (L4) only after a measured need, and none of the lab's beats has one. A parameter that does nothing would mislead. |
| No orthographic preset yet | Moves, labels and focus all assume a perspective camera; a second projection touches each of them. It is its own change. |
| Half-float colour target | Blurring 8-bit linear colour bands in the shadows. Without float render targets it stops instead of drawing worse. |

## Tests and measurements

| Check | Result |
|---|---|
| `tests/unit/optics.test.ts` (new, 11 tests) | the published 10.4 m hyperfocal distance of 50 mm f/8; near and far limits where the blur disc equals the circle of confusion, for four lenses; 4× blur from f/8 to f/2; the limit at infinity; a pull's holds and its dioptre midpoint; the same focus in any order; refusals; every named lens valid |
| Seeking | the mid-pull frame (16.7 s) rendered after other frames in three orders: byte-identical |
| GPU against CPU | with depth of field, 55.0 dB apart; without it, 55.2 dB: the effect adds no difference of its own |

Cost, measured like for like: the same frames, the same settings, back to back. The machine is an Apple M1 with 8 GB.

| Renderer | Frames | With depth of field | Without | Added per frame |
|---|---|---|---|---|
| CPU (SwiftShader, the `pnpm render` default) | 30 | 137 s, 140 s | 26 s, 21 s | about 3.8 s (about 6×) |
| GPU (`GL=angle`, Metal) | 150 | 20 s, 21 s | 7 s, 6 s | about 0.09 s (about 3×) |

The whole 20-second lab film (600 frames) took 921 s on the CPU. The slice 09 version, 15 seconds without the
depth-of-field beat, took 167 s: the difference is almost all that beat's 150 frames.

The gather takes about R² / 2 samples per pixel for a largest blur radius of R pixels: 0.02 of the frame height is
about 230 samples at 1080p. So on the CPU, depth of field belongs in final renders of the shots that need it, not
everywhere. The default limit is 0.012 of the frame height.

## Visual review (self-review, not independent)

Stills of the beat with and without depth of field were inspected at full size, with crops of the reed edges. A
contact sheet of every 10th frame showed the pull itself.

| Defect seen | Fix |
|---|---|
| The foreground reeds were outside the frame: one stem at the edge, so there was nothing to pull from | placed by projecting them into the left third |
| At f/2.8 the leaf (4 m) and the far bank (7 m) both hit the blur limit and blurred equally: no depth cue | f/4, so every blur in the shot stays under the limit (leaf 16 px, bank 18 px, reeds 15 px) |
| The mid-stream stone looked like a floating saucer: its underwater part ended above the bed | taller, resting on the bed, 10 cm out of the water |

The crops show no halo around sharp edges against blur, and no visible sample pattern.

Remaining limits:
- **Not physical in every detail:** the blur disc is round, with no lens shape, aberration or focus breathing.
- **What lies behind something:** a blurred foreground spreads over what is behind it using the colours visible in
  this frame. The hidden part behind a thin object is guessed from its neighbours.
- **Transparent surfaces:** water is blurred at the depth of its surface, not of the bed seen through it.
- **Not tested:** vertical frames with depth of field, and other GPUs or operating systems.

## Next

Slice 11, lighting, materials and colour (LOOK1–5). Motion blur (L4) and an orthographic camera wait for a shot that
needs them.
