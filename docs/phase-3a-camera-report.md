# Slice 09 report: camera primitives and lens math (roadmap 3A, L1)

The first unfinished slice of [the roadmap](documentary-cinematic-roadmap.md), chosen after the audit in
[roadmap-status.md](roadmap-status.md): Phases 1 and 2 were already in place, so the work starts at 3A. Branch
`roadmap-3a-camera`, from `main` 8a52504.

## What was built

- `shared/camera/camera.ts`: camera poses and ten moves (static, pan, tilt, dolly, truck, pedestal, crane, arc, zoom,
  path), five named eases, checks that explain why a move cannot work, focal length ↔ field of view with an explicit
  sensor fit, and projection of scene points to the picture for labels. Pure functions of the frame, no imports.
- `shared/camera/Camera.tsx`: `ShotCamera`, which puts a move on the scene's camera by the shot's own frame and stops
  the render with the reason if the move cannot work.
- `films/cinematic-lab`: a test film of three 5-second beats from three documentary domains, each with a different
  camera grammar: locked 50 mm for a labelled gear train, a 24 mm crane reveal of an illustrative arcade across a
  valley, an 85 mm tracking truck along a stream. Original procedural geometry only; no assets, no downloads.
- [docs/camera.md](camera.md), the saved roadmap and its audit, and links from README, AGENTS.md and ARCHITECTURE.md.

Nothing existing changed behaviour: no existing file in `shared/`, `src/` or any film was edited, so the showcase films
and the starter render as before. No dependency was added.

## Decisions

| Decision | Why |
|---|---|
| One move changes one thing; combinations are paths | The name says what the camera does; a reviewer can read the shot from its code. |
| Moves hold before `fromFrame` and after `toFrame` | Holds before and after a reveal are the common case and need no extra code. |
| Tilts checked exactly, other moves by 18 sampled poses | A tilt can pass straight up between two sample frames; its angles are known, so it is checked exactly. The first test run found this: a 95° tilt passed the sampled check. |
| Sensor fit `auto` by default, `width` and `height` on request | The roadmap asks for an explicit fit for vertical frames; `auto` matches turning a real camera on its side. |
| Labels are HTML placed by `projectToScreen` | Sharp at any size, never blurred or lit by the scene, and tested against Three.js's own projection. |
| No JSON adapter yet | JSON project scene types are 2D. An adapter would have no 3D scene to drive, which AGENTS.md forbids ("no placeholder interfaces"). |
| The starter's own `Cam` is left alone | The roadmap asks to wrap and extend, not replace; films opt in. |

## Tests

| Check | Result |
|---|---|
| `tests/unit/camera.test.ts` (new, 7 tests) | pass: lens math against the published 39.6° / 27.0° angles of a 50 mm lens and round trips; every move's start, end and holds; easing; paths; the same pose for 120 frames in order, shuffled and reversed; refusals with reasons; projection equal to `THREE.Vector3.project` (with roll, 16:9 and 9:16, to 1e-9) |
| Biome (105 files), types (the lab is in the strict film check), unit, integration, Python | pass: 219 unit tests, 54 integration (2 skipped, as on `main`), Python OK |
| `pnpm test:smoke` (`ODK_MEMORY_BUDGET=2G`, M1, 8 GB) | first run: one check failed, second run: all pass (see below) |
| Seeking: frames 7.3 s (mid-crane) and 12 s (mid-track) rendered after different frames, in three orders | byte-identical JPEGs each time |

**Smoke outlier, not fixed here.** On the first smoke run, the check that a JSON project's units equal the whole
film failed on one frame of `films/declarative-demo`. Frame 179 scored 54.1 dB, with 25.3 % of samples faintly
different, against the limits of 55 dB and 20 %. The same check passed on the next run, at 62.25 dB at worst, which
matches the 62.2 dB measured in Phase 2. That film imports nothing from this branch.

So it is a rare difference between two CPU renders, larger than the 61.47 dB that Phase 2 measured over six pairs.
The tolerance was not changed. If it happens again, measure more repeated whole renders before deciding whether the
limit or the renderer is wrong.

Two failures on the first run were fixed in the code, not in the tests:
- **Tilt check:** the sampled check let a tilt pass over the top between two sample frames. Tilts now get the exact
  angle check described above.
- **Expected lens value:** one expected value had been computed by hand. The test now derives it from the published
  angle of view.

## Visual review (self-review, not independent)

Stills of every beat were inspected at full resolution, then a contact sheet of every 15th frame of the whole film.
Defects found and fixed before this report:

| Beat | Defect seen | Fix |
|---|---|---|
| Gears | Label cut off at the top; teeth running into the caption; the back plate read as a tilted board | camera further back and lower target; label anchored on the rim; a wall wider than the frame; shadows on it |
| Aqueduct | Piers looked as if they hovered | Projecting the piers' feet showed the geometry was right, so the problem was how the scene read. Fixes: sun moved to light the slope, footings bedded below the lowest ground, shrubs on the slopes for surface and scale, shadows |
| Aqueduct | Striped shadow artefacts | shadow normal bias |
| Stream | Camera at the near bank's height: the bank hid the water and the leaf | camera raised and aimed across to the far bank; mottled bed seen through clearer water; shadows |

Remaining limits:
- **Looks:** these are camera tests, not finished looks. Materials are plain, the water has no ripples and the reeds
  are simple sticks. Lighting and material work is roadmap 3C.
- **Vertical frame:** not rendered. The 9:16 lens and projection math is unit-tested, but the lab composes for 16:9
  only.
- **Speed:** rendered on the CPU (SwiftShader, the `pnpm render` default) on an Apple M1, 8 GB: 450 frames in 167 s.
  No GPU comparison was made for this film.

## Next

Slice 10, lens and optics (L2–L5): a focus distance that follows a target by frame, then depth of field measured
before it is offered, off by default.
