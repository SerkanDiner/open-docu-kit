# Roadmap status: documentary-first cinematic engine

Where the repository stands against [the roadmap](documentary-cinematic-roadmap.md), item by item. The roadmap was
written from a few files of `main`. This page checks it against the code, as its section 2.1 asks. Audited on
21 December 2026 at `main` 8a52504. Slice 09 (camera) was merged as 37bc088, slice 10 (optics) as 37a2333, the GPU
default for every command as 45586ab, slice 11 (looks) as 8fc1497, slice 12 (assets) as 395ee3d; slice 13 (styles) is
on the branch `roadmap-13-styles`. From slice 13 on, pull requests are rebased and squash-merged (AGENTS.md).

Status words: **done** (implemented and tested), **partial** (part of it, or in another form; the row says which),
**pending** (not started), **superseded** (a different decision was taken; the row says where).

The roadmap's Phases 1 and 2 match the work this repository already calls Phases 1, 2 and 2.1, in a somewhat
different shape. Its Phase 3 is new. (`docs/phase-3-roadmap.md` is an older, separate list of engine performance
proposals; it is not this roadmap's Phase 3.)

## Phase 1: foundation verification

| Item | Status | Evidence |
|---|---|---|
| F1 inventory of defects | done | [phase-1 report](phase-1-implementation-report.md), [architecture report](architecture/IMPLEMENTATION_REPORT.md) |
| F2 render input validation | done | `tests/unit/render-args.test.ts` (requests, frame ends, unknown flags, exit before bundling), `tests/unit/paths-output.test.ts` (film names), `tests/unit/engine.test.ts` (concurrency, GL, browser) |
| F3 FFmpeg and ffprobe handling | done | `tests/integration/assemble.test.ts` (missing FFmpeg, short clips, libass, Unicode and odd paths, drift), `tests/unit/edit.test.ts` |
| F4 safe staging and Ctrl+C | done | `tests/unit/paths-output.test.ts` (T19), `tests/integration/assemble.test.ts` (failed or interrupted FFmpeg keeps the old film), `src/files/` |
| F5 readiness of fonts, maps, textures | partial | fonts and loads hold the frame and fail with the key (`shared/loading.ts`, `shared/remotion.ts`, `tests/unit/shared.test.ts`); `--strict-assets` refuses placeholder photos. GLB and map readiness have no shared helper yet. |
| F6 determinism baseline | partial | GSAP seeking in any order (`tests/unit/shared.test.ts` T15), the shared camera (`tests/unit/camera.test.ts`), units against the whole film by PSNR in `pnpm test:smoke`. No frame A–B–A image check for the code-first films. |
| F7 performance baseline | done | [architecture report](architecture/IMPLEMENTATION_REPORT.md) benchmarks, [phase-2.1 report](phase-2.1-implementation-report.md) |
| F8 fixes with failing-before tests | done | the reports above list each fix and its test |

## Phase 2: declarative scenes and efficient rendering

The roadmap describes a scene engine for `pnpm render`. Phase 2 built it as **project films**, declared in
`project.json` and run with `pnpm project` ([project-manifest.md](project-manifest.md), [render-workflow.md](render-workflow.md),
[ADR 0007](architecture/adr/0007-project-units-prores.md)). Code-first films keep `pnpm render` unchanged.

| Item | Status | Evidence |
|---|---|---|
| S1 ADR: optional JSON, native, mixed | done | ADR 0007, [project-manifest.md](project-manifest.md) ("an addition, not a replacement") |
| S2 schema, parser, errors, compiler | done | `src/project/manifest.ts`, `timeline.ts`, `plan.ts`; `tests/unit/project-manifest.test.ts`, `project-plan.test.ts` |
| S3 browser adapter and static registry | done | `shared/scenes/ProjectFilm.tsx` (types by name, no imports from JSON) |
| S4 native, JSON-only and mixed fixtures | done | native: `films/starter`; JSON with a custom React type (mixed): `films/declarative-demo` (`credits`) |
| S5 opt-in validation command | done | `pnpm project validate`, `pnpm project plan` |
| S6 seeking, boundaries, aspect ratios, unknown ids | partial | unit boundaries and invalidation in unit tests; smoke compares units with the whole film. No vertical JSON fixture. |
| C1 canonical fingerprint | done | `src/project/plan.ts` keys, `tests/unit/project-plan.test.ts` |
| C2 verified storage, atomic publication | done | `src/cache/store.ts`, `tests/unit/project-runtime.test.ts` (corruption, races, locks) |
| C3 opt-in control (`--cache`/`--no-cache`) | done, differently | the cache is on by default for project films, `--no-cache` turns it off; code-first films are not cached |
| C4 conservative dependency manifest | done | film code hashed as a whole; scene scopes `isolated` / `timeline-dependent` / `composition` |
| C5 incremental fixture | done | `tests/integration/project-pipeline.test.ts` |
| C6 inspect and prune | done | `pnpm project cache status`, `pnpm project cache prune` |
| R1–R5 checkpoint and resume | done | `src/checkpoint/run-state.ts`, `--resume RUN-ID\|latest`, `pnpm project runs`; integration tests for interruption and resume |
| P1–P5 measurement and resources | done | `src/resources/budget.ts`, CPU and memory budgets, [phase-2.1 report](phase-2.1-implementation-report.md) measurements, GPU-first rendering with CPU fallback ([platform-support.md](platform-support.md)) |

## Phase 3: cinematic production capabilities

| Item | Status | Evidence or next step |
|---|---|---|
| CAM1 inspect `Cam`, `Stage`, `useGsap`; pure pose math | **done in slice 09** | `shared/camera/camera.ts`; the starter's `Cam` is left as it is |
| CAM2 tier A moves and custom paths, TSX API | **done in slice 09** | static, pan, tilt, dolly, truck, pedestal, crane, arc, zoom, path; `ShotCamera`. The JSON adapter is pending: JSON scene types are 2D, so there is no 3D JSON scene to drive yet |
| CAM3 tier B (spline, tracking an unknown path, seeded shake) | pending | when a film needs it; the lab tracks a known path with a linear truck |
| CAM4 three story beats, inspected | **done in slice 09** | `films/cinematic-lab`, stills and motion reviewed ([report](phase-3a-camera-report.md)) |
| L1 focal length, sensor, FOV | **done in slice 09** | `fovFromFocalLength`, `focalLengthFromFov`, explicit sensor fit, tests against published angles |
| L2 focus distance and focus pulls | **done in slice 10** | `shared/camera/optics.ts`, `tests/unit/optics.test.ts` |
| L3 depth of field | **done in slice 10** | `shared/camera/DepthOfField.tsx`: thin-lens blur, off by default, cost measured ([report](phase-3b-optics-report.md)) |
| L4 motion blur, distortion, bokeh shapes | pending | the roadmap asks for a measured need first; none yet |
| L5 lenses named by use | **done in slice 13** | `LENSES` (five perspective lenses) and orthographic views (a pose's `viewHeight`, [camera.md](camera.md)), used by the lab's valley |
| LOOK1 owner of each colour transform | **done in slice 11** | [looks.md](looks.md#who-owns-each-colour-transform-look1), read from the installed three.js, R3F and Remotion |
| LOOK2 lighting rigs | **done in slice 11** | `shared/looks/lighting.ts`, `Lighting.tsx`: six rigs by situation, colour temperatures, overrides; no HDRI file (none licensed or needed yet) |
| LOOK3 materials | partial | `shared/looks/materials.ts`: checked metal/non-metal presets. The registry (slice 12) accepts and checks textures; a texture loader for films comes with the first film that uses one |
| LOOK4 grade | **done in slice 11** | `shared/post/FinalPass.tsx`: one fixed order, grain seeded by frame and pixel, HTML never graded; no bloom or LUT (not needed yet) |
| LOOK5 before/after, cost | **done in slice 11** | science, history and nature beats against `film-plain` ([report](phase-3c-looks-report.md)) |
| A1 asset manifest and validation | **done in slice 12** | `films/NAME/assets.json`, `shared/assets/manifest.ts`: exact id + revision, unsafe paths, duplicates, hash and size, variants, licence status, all tested ([assets.md](assets.md)) |
| A2 loading, readiness, safe copies | **done in slice 12** | `shared/assets/useModel.ts`: SHA-256 checked in the browser, one copy per use with its own materials; skinned meshes cloned with their skeletons (not exercised: no skinned asset yet) |
| A3 JSON registry, native TSX, procedural models | partial | TSX by explicit id + revision; models the kit makes itself (`generator`). JSON scenes are 2D, so there is no 3D JSON scene to wire yet; their cache already hashes asset bytes |
| A4 strict final checks | **done in slice 12** | `--strict-assets` refuses missing, changed, linked-out or uncleared assets before the browser starts; never downloads |
| A5 continuity in two shots, attribution | **done in slice 12** | the lab's `continuity` composition: one amphora, two variants, poses, lenses and lights; `out/ATTRIBUTION.md` with every video piece ([report](phase-3d-assets-report.md)) |
| STYLE1 style and capability index | **done in slice 13** | [styles.md](styles.md): all 24 guides, what each is built from, what is missing, status and evidence; links to the skill, copies nothing |
| STYLE2 shared controls only where reused | **done in slice 13** | orthographic views in `shared/camera` (three guides and L5 need them); subject geometry stays in the films |
| STYLE3 proof scenes for the primary domains | **done in slice 13** | the lab's `styles`: a technical cutaway (torch), a science cutaway to scale (Earth), a geographic diorama (valley); with the earlier shots, all five domains ([report](phase-3e-styles-report.md)) |
| STYLE4 small examples, honest coverage | partial | 6 guides demonstrated, 12 custom-scene, 5 partial (no texture loader for films, no bloom, no low-resolution drawing), 1 not yet verified (transmission) |
| STYLE5 visual diversity | **done in slice 13** | compared by hand against the inspected previews, as the skill's `visual-diversity.md` asks; no similarity score, no history file |
| DIR1–DIR5 director workflow, shot plan | partial | the skill and AGENTS.md give the workflow; no shot-plan file or validation |
| BENCH1–BENCH5 documentary benchmark | partial | the lab covers technology, history and nature beats for the camera only; science and documentary/map beats are not built |

## Next slice

**14: director and shot plan (DIR)**, the next in the roadmap's order. Pending from earlier slices:
- a texture loader for films (LOOK3; four style guides wait on it);
- L4 (only with a measured need);
- tier B camera moves (CAM3);
- the JSON camera adapter (CAM2).
