# Open Docu Kit: Documentary-first Cinematic Engine

**Implementation roadmap · Phases 1–3**  
**Repository:** https://github.com/SerkanDiner/open-docu-kit  
**Date:** 21 December 2026  
**Status:** Proposed implementation plan, not a claim that all features already exist.  
**Primary users:** Claude Code, Codex and developers creating narrated documentaries from code.  
**Companion skill:** `threejs-cinematic-studio` (single SKILL.md, 48 references, 24 style guides).

## 1. Product vision

Open Docu Kit remains a **documentary-first, code-first, open-source video production kit**. Its core job is to turn a factual, sourced story into understandable, distinctive and visually convincing scenes, synchronized with narration, then render and assemble a reliable film.

Higgsfield Cinema Studio is inspiration for cinematographic controls, shot direction and asset continuity, not a feature-parity target. We are not building a text-to-video diffusion model, a generic AI video SaaS or a replacement for Blender, Remotion, Three.js or FFmpeg.

### 1.1 Content priorities

| Priority | Domain | Visual outcome | Typical approach |
|---|---|---|---|
| P0 | Documentary / narrative nonfiction | One clear visual claim per story beat | Mixed 3D, maps, archival media, illustration |
| P0 | Science / anatomy | Accurate structure, scale, relationships and processes | Cutaways, sectional models, explanatory animation |
| P0 | Historical events | Period-correct reconstruction, dates and geography | Custom environments, maps, diagrams, credited archive |
| P0 | Nature | Distinct species, ecosystems, weather and natural processes | Organic geometry, terrain, reference-based assets |
| P0 | Technology / engineering | Explain operation, change and construction | Functional assemblies, exploded views, annotated timelines |
| P1 | Educational Shorts | Readable, fast-paced factual stories | Reframed scenes, purposeful cuts, native vertical layouts |
| P2 | Product films, stylized fiction, motion graphics | Optional secondary capabilities | Same rendering and cinematography primitives |

Secondary capabilities must reuse the documentary infrastructure rather than drive separate subsystems. Prioritize improvements that demonstrably improve one of the five primary domains. Do not confuse cinematic quality with dramatic camera movement, heavy bloom or photorealism. Clarity, credibility and deliberate visual design are the first quality criteria.

### 1.2 Non-negotiable principles

1. **Narration and evidence first.** Preserve `docs/RECIPE.md`: sources → script → voice and word times → shot list → scenes → stills → pieces → assembly → contact sheet. For new films, show script and shot list to the user before building the film. A shot must communicate what the sentence says. A multi-shot beat is allowed when it improves comprehension; the link to narration remains explicit.
2. **JSON is optional.** Existing TSX compositions must continue working. Custom TypeScript/Three.js/React scenes are first-class, not an unsupported escape hatch. Mixed films are a primary deliverable.
3. **A reusable capability is not a mandatory visual template.** Share camera math, asset loading, timing and materials; avoid making every hero object or every environment look alike.
4. **Repeatable frames.** All visual state is derived from explicit frame/time, approved assets and seeded variation. No wall-clock-driven animation, `Math.random()`, free-running `useFrame` or dependence on preceding frames in capture. Tooling may use wall-clock time for logging and leases, never for pixel generation.
5. **Keep current stack and CLI working.** TypeScript, React/R3F, Three.js, GSAP, Remotion, MapLibre, FFmpeg, pnpm, Python optional tools. Existing user commands, output paths and showcase film behavior are protected.
6. **Local-first.** No paid model, API key, GPU, Blender or cloud service required for starter/demo or supported core features. Optional tools must be explicit, reproducible where feasible and separately documented. Paid steps require approval with estimated cost.
7. **Actual visual evidence.** A successful build or ffprobe result does not prove visual quality or factual accuracy. Render representative stills and motion; inspect them. Report unverified visual/audio stages honestly.
8. **Factual and ethical handling.** Sources, maker, license, attribution, reconstruction status, uncertainty, and historical accuracy are tracked. Do not present synthetic footage as verified archive. Respect subject-specific depiction constraints and user-approved editorial choices.
9. **Do not add architecture for hypothetical features.** No placeholder modules, premature monorepo, new UI or mandatory provider framework. Add each module only with a working vertical slice and tests.

## 2. Current repository and planning assumptions

The following observations are from the default branch files inspected for this plan (not a full clone or executed baseline). Recheck the actual implementation before opening each PR.

| Evidence | Current behavior / constraint |
|---|---|
| `README.md`, `docs/RECIPE.md` | Narrated 3D documentary and Shorts; `films/starter`, Yusuf and Apple showcases; one sentence, one visual claim; stock where it communicates better |
| `AGENTS.md` | No showcase changes for tooling; deterministic frames; actual still inspection; approval before paid steps; strict original assets for final; test gates |
| `docs/architecture/ARCHITECTURE.md` | Single package; Node tooling in `src/`, browser film code in `films/*/src` and `shared/`; no imports between the two; planned scene engine/cache/checkpoint/scheduler are explicitly absent in inspected docs |
| `package.json` | Pinned pnpm 12.30.1; Node >=22.18; Three.js 0.187.0, R3F 9.8.2, Remotion 4.0.550, GSAP 3.15.1, MapLibre 6.23.0; verify versions again at kickoff |
| `src/renderer/render.ts` | Bundles film entry, selects composition, renders stills/pieces, writes staged output, checks video with ffprobe when available; `PIECE_ENCODING` H.264 CRF20 medium, JPEG94; concurrency defaults to half CPU cores |
| `src/renderer/request.ts` | `list`, `still`, `png`, `vid`; seconds converted to frame ranges, inclusive renderer end; named pieces validated |
| `src/cli/commands/render.ts` | Validates requests/settings; `--strict-assets` calls existing photo validation; CLI passes events |
| `tests/unit/architecture.test.ts` | Explicit allowed dependency rows, package allowlists, no cycles, env access only config/cli, thin entrypoints |
| `films/starter/src/index.tsx`, `scenes.tsx` | Native React scenes in Remotion `Sequence`, frame-driven GSAP, procedural geometry and deterministic random |
| `docs/EDIT-FILE.md` | Existing `edit.json` for clips, voice, music, effects and subtitles; cumulative frame rounding; FFmpeg validation and atomic output |

Phase 1 foundation appears substantially implemented already. This roadmap does not recreate it. The first milestone is a gap audit, baseline and targeted fixes only. Previous phase decisions must be reconciled with code on the checked-out branch; do not blindly overwrite implemented work.

### 2.1 Required inputs before implementation

- Record branch, exact HEAD, toolchain versions and working tree status. Do not discard existing user changes.
- Read `AGENTS.md`, `docs/RECIPE.md`, architecture ADRs, `docs/EDIT-FILE.md`, `CONTRIBUTING.md`, relevant renderer/FFmpeg modules and tests.
- Read the installed cinematic skill's `SKILL.md` and `references/project-integration.md`. Load other references according to the task (section 8).
- Locate prior Phase 1/2 plans if present and mark each item implemented, partial, pending or superseded. Report any discrepancy rather than duplicating work.
- Capture existing starter and representative showcase frames as regression baselines. Run existing tests before changing anything. Record skipped tests and reasons.

## 3. Roadmap at a glance

| Phase | Workstream | Priority | Exit condition |
|---|---|---|---|
| 1 | Foundation verification and unresolved defects | P0 | Stable, measurable current pipeline |
| 2A | Optional JSON Scene Engine + mixed/custom authoring | P0 | One JSON-only, one TSX-only and one mixed fixture render through existing pipeline |
| 2B | Incremental render / cache | P0 | Verified cache hits and safe invalidation, no stale frames |
| 2C | Checkpoint/resume | P0 | Interrupt and resume independently validated pieces, preserve final output |
| 2D | CPU/RAM and render benchmarking | P0 | Same-quality measured performance, bounded resources |
| 3A | Cinematic camera engine | P0 | Frame-seekable camera primitives, framing tests |
| 3B | Lens and optics | P0 | Calibrated lens parameters, optional effects with safe fallback |
| 3C | Lighting and color grading | P0 | Deliberate looks, shared color pipeline, inspected previews |
| 3D | Asset Registry and continuity | P0 | Stable assets, license and readiness validation, per-film continuity |
| 3E | 24 style guides supported through capabilities | P0 | Each style mapped to techniques or explicit custom implementation; no fake style completeness |
| 3F | AI Director / shot-plan authoring | P0 | Agent-driven, evidence-linked plans, approval and visual QA; no compulsory API |
| 3G | Documentary benchmark suite and integration | P0 | Five domain fixtures and a short mixed-mode film, verified existing workflows |

Sequence: 1 → 2A → 2B → 2C → 2D → 3A → 3B → 3C → 3D → 3E → 3F → 3G. The skill's directorial workflow is usable immediately; formal shot-plan integration lands in 3F. 3D registry design may inform the Phase 2 minimal asset dependency contract, but do not implement the full registry ahead of its need. Some independent tests may proceed in parallel once their interfaces are stable. Every phase is releasable without requiring the next.

## 4. Target architecture

```mermaid
flowchart TD
  S[Sources and evidence] --> D[Script / narration / word times]
  D --> A[Claude Code or Codex + cinematic skill]
  A --> P[Reviewed shot plan and asset requirements]
  P --> J[Optional declarative scene JSON]
  P --> T[Custom TypeScript / React / Three.js scenes]
  J --> V[Node validation / compile to static data]
  V --> B[Browser-side scene runtime]
  T --> B
  B --> C[Shared camera / optics / lighting / assets]
  C --> R[Existing Remotion renderer]
  R --> Q[Stills / motion preview / visual review]
  Q -->|revise| P
  Q -->|approved| K[Validated render cache / checkpoint]
  K --> F[Existing FFmpeg assembly]
  F --> O[Film / contact sheet / credits]
```

This diagram shows workflow, not source-code imports. **Node tooling and browser-side film code remain separate.** They exchange versioned serializable data, not imports across the boundary. Cache is checked before actual rendering during execution; the diagram emphasizes preview approval before final rendering, not the call order.

### 4.1 Proposed homes, not mandatory folder scaffolding

```text
src/                         # Node tooling, existing single package
  core/                      # existing dependency-free validation/errors
  config/                    # existing paths/settings/environment
  renderer/                  # existing Remotion boundary and actual capture
  ffmpeg/                    # existing edit and final assembly
  assets/                    # existing Node-side asset checks and downloads
  files/                     # existing safe output publication
  scene-engine/              # Phase 2A: read/validate/compile declarative scenes
  cache/                     # Phase 2B: key, verified artifacts, safe persistence
  checkpoint/                # Phase 2C: job state and recovery
  scheduler/                 # Phase 2D: only if measured resource control warrants it
  cli/                       # orchestrates commands; no lower module imports CLI
shared/                      # browser film helpers, never import src/
  ...                        # extend existing clock/readiness helpers
  scene/                     # optional declarative runtime / local scene registry
  camera/                    # shared deterministic camera & lens helpers
  look/                      # lighting/material/color helpers, if justified
  assets/                    # browser loaders and asset ownership, if justified
films/
  starter/                   # retain existing demo; add documented examples without breaking it
  cinematic-lab/             # proposed dedicated test/example film (not a showcase rewrite)
    src/                     # native TSX + mixed composition + explicit registry
    scenes/                  # optional authored JSON
    ...                      # validated static artifacts, manifest, shot plan where used
  yusuf/                     # protected showcase
  apple-50/                  # protected showcase
```

Choose final filenames after inspecting existing helpers. Avoid new directories if an existing module is the natural owner. Keep scripts as thin entrypoints. For every new `src/` module extend `tests/unit/architecture.test.ts` and `docs/architecture/ARCHITECTURE.md` narrowly; do not weaken architecture tests. Keep `@remotion/bundler` / `@remotion/renderer` tooling imports in renderer. No browser runtime imported by Node.

Proposed dependency arrangement: `scene-engine` uses `core/config/files` as needed; `cache` uses `core/config/files` plus specific validation services if justified; `checkpoint` owns job manifests, not renderer internals; `renderer` may use cache verification through a one-way dependency if that is the smallest design, or orchestration can remain above renderer. Prefer CLI/orchestrator owning the sequence; no cache↔renderer or checkpoint↔renderer cycles. `scheduler` owns bounded execution only if created. Add allowed package entries only for justified dependencies. A schema library is optional, not assumed; avoid maintaining duplicate incompatible schema implementations.

## 5. Phase 1 — Foundation verification and bug fixes

**Goal:** Confirm that the existing production pipeline is a sound base. Do not rewrite already working features.

### 5.1 Audit and tasks

- [ ] F1. Inventory prior foundation changes and open defects. Reproduce each suspected issue in the current branch. Classify resolved vs pending.
- [ ] F2. Test render input validation: invalid composition/name/time, zero-frame range, duplicate pieces, end boundary, unknown flag, invalid `CONCURRENCY`, wrong GL, missing browser, invalid film paths.
- [ ] F3. Test FFmpeg/ffprobe handling: missing binary, wrong stream, corrupt/short clip, unsupported encoder/subtitles, invalid edit fields, Unicode/spaces in paths, audio/subtitle synchronization, rounding across short cuts. Use existing integration fixtures and extend only where a regression exists.
- [ ] F4. Verify safe staging and Ctrl+C: failed render/assembly cannot replace a previously valid output; remove only owned temporary files. Check same-output concurrency behavior and document limitations rather than changing semantics silently.
- [ ] F5. Review readiness of fonts, maps, textures, GLB and photos. Existing `--strict-assets` checks placeholder photos; later extend to registry-managed inputs without weakening existing behavior. Ensure browser errors are surfaced; distinguish warnings from fatal failures on supported strict routes.
- [ ] F6. Determinism baseline: isolated frame vs after forward/backward seek and multiple piece orders. Compare decoded same-environment frames with justified tolerances, not universal bit equality across OS/GPU/Chrome.
- [ ] F7. Baseline wall time, peak CPU/RAM, bundle time, frame throughput, piece size and output properties for the starter and a heavier example. Fixed machine/renderer/quality/concurrency. No speed claims from reduced resolution.
- [ ] F8. Fix confirmed defects in small PRs with failing-before/passing-after tests. If no defects remain in a workstream, record verification instead of changing code.

### 5.2 Acceptance

Existing `pnpm check`, `pnpm test:integration`, `pnpm test:smoke`, `pnpm test:python` (when applicable), `pnpm run doctor`, and `pnpm demo` pass or exact blockers are recorded. Showcase stills unchanged on affected shared-code changes under same environment. No change to existing CLI semantics, output locations, video quality or approved showcase content without an explicit documented decision. Save baseline report, not large video outputs in Git.

## 6. Phase 2 — Optional declarative scenes and efficient rendering

### 6.1 Phase 2A: JSON Scene Engine, mixed authoring

**Goal:** Reduce repetitive glue code, not constrain creative work. A new film can use any of three modes:

| Mode | Use when | Runtime |
|---|---|---|
| Native TSX | Unique complex models, custom shaders, unusual choreography, maps, scientific reconstructions, unsupported JSON capabilities | Existing React / Three.js / GSAP / Remotion composition, no JSON needed |
| Declarative JSON | Common objects, simple layout, repeatable charts, known asset compositions, basic shot controls | Validated static data + browser-side renderer with explicit registry |
| Mixed | Most larger documentaries | TSX and declarative shots on the same frame timeline; shared helpers and assets |

Never require migrating existing films or converting hand-written geometry into JSON. Do not invent a universal visual programming language. JSON cannot contain arbitrary executable code, arbitrary module paths, dynamic imports, GLSL strings interpreted as code, or filesystem/network commands. Custom TSX is trusted repository-authored code, selected through explicit local registry entries or a normal native composition; it is not a sandbox for untrusted third-party code.

**MVP scene schema proposal** (illustrative, not a current API):

```json
{
  "schemaVersion": 1,
  "filmId": "science-demo",
  "fps": 30,
  "width": 1920,
  "height": 1080,
  "durationFrames": 360,
  "shots": [
    {
      "id": "opening-diagram",
      "startFrame": 0,
      "durationFrames": 120,
      "kind": "declarative",
      "scene": {
        "background": "#20252b",
        "objects": [
          {"id": "sample", "factory": "simple-box", "position": [0, 0, 0], "props": {"size": [2, 1, 1], "color": "#b4bdc4"}}
        ],
        "camera": {"position": [4, 3, 6], "target": [0, 0, 0], "fovDegrees": 42}
      }
    },
    {
      "id": "custom-process",
      "startFrame": 120,
      "durationFrames": 240,
      "kind": "custom",
      "sceneId": "TurbineCutaway",
      "props": {"showFlow": true}
    }
  ]
}
```

The box is only a schema fixture, not a recommended hero model. Camera/lens presets, asset identities and style metadata are introduced incrementally in Phase 3. Define discriminated unions for supported object and animation types, explicit defaults, unknown-field policy (prefer error for new schema), supported units, bounded counts, finite values, unique IDs, and version compatibility. Validate film/shot frames and references before heavy rendering. JSON errors must name field and shot. Avoid schema fields for unimplemented features.

**Time contract:** internal intervals `[startFrame, endFrameExclusive)` in integer frames. Preserve current seconds-based CLI and `frameRange` behavior at its boundary. Convert voice/shot cut points from absolute time once, not per-shot duration rounding. Define gap/overlap semantics; v1 reject unintended overlaps and holes, use explicit blank shot where needed; later transitions may support explicit overlapping windows. Custom scenes receive the same local frame and global offset contract as declarative ones. Reuse `Sequence` local frame semantics; no double offset. No frame-order dependence.

**Node ↔ browser contract:** validated JSON or generated data artifact lives in film-owned, bundler-visible path. The Node compiler must not execute scene TSX. Browser registry maps known `sceneId`/factory IDs to statically imported components and validates relevant props through typed/checked contracts. Agree one versioned schema source and parity fixtures across boundaries (e.g. generated data/types, or a portable documented contract), without importing `src/` into films or vice versa. Generated outputs must be deterministic, atomic and included in cache inputs. Explicit local imports only; no code generation from user strings.

**Work items:**

- [ ] S1. ADR: optional JSON, native TSX, mixed scenes, validation boundary and migration policy.
- [ ] S2. Implement smallest schema, parser, validation errors and static scene plan compiler. Test unknown versions, malformed values, duplicate IDs, references, frame gaps/overlaps, limits, path traversal and unsupported features.
- [ ] S3. Implement browser composition adapter and static registry. Start with primitive/known factory, fixed camera, simple light and one deterministic transform/keyframe mechanism; do not build every model type in v1.
- [ ] S4. Add native/mixed integration fixtures. Native TSX without JSON, JSON-only and mixed compositions must work via existing `pnpm render` commands and FFmpeg assembly. Custom TSX should be able to import shared camera/lighting helpers without adopting JSON.
- [ ] S5. Add an opt-in validation workflow, e.g. proposed `pnpm scene validate FILM`, only if necessary; preserve all original commands. Document authoring both ways. No blanket auto-conversion.
- [ ] S6. Test same frame in isolation/out of order, boundary alignment, vertical and horizontal composition, scene readiness, strict error for unknown registry IDs, stable data generation and no regression to starter/showcases.

**Acceptance:** A representative film with a native custom scene and a declarative scene can render and assemble with no second renderer. Invalid declarative input fails early and clearly. Existing TSX films run unmodified. A custom scene can implement a new visual technique without editing JSON schema or core engine. No mandatory new dependencies.

### 6.2 Phase 2B: Content-addressed render cache and incremental rendering

**Goal:** Avoid re-rendering unchanged, validated pieces while never showing stale content. Keep existing manual piece rendering; make reuse explicit/opt-in initially.

The unit of caching is a verified piece with canonical frame bounds and render context, not a user filename. Initially cache existing rendered video pieces (and optionally stills later if there is a demonstrated benefit). Do not build a per-frame database or distributed cache.

**Key inputs** (SHA-256 of canonical manifest; preserve meaningful array order, stable object key order):

| Input category | Required coverage |
|---|---|
| Source | Film entry, transitive local TS/TSX/GLSL/JSON/CSS, shared helpers, generated scene data, registry code and relevant renderer behavior version |
| Assets | Actual bytes of textures, GLB, fonts, maps, local clips and other pixel dependencies; not merely filenames or timestamps |
| Composition | ID, width, height, fps, duration, canonical piece range, render props, seed |
| Rendering | Encoding parameters, image format, quality, GL backend, browser/renderer version, dependency lock fingerprint, relevant platform/environment settings |
| Policy | Cache key version, strict asset mode and relevant validation policy; separate draft/final quality and prohibit draft artifact satisfying strict final |

Start **conservative**: hash whole film render-relevant source/public tree, shared code and relevant lock/tooling/config. Exclude output, cache, logs, `.git`, secrets and unrelated media only when their exclusion is proven safe. Do not assume all files under `public/` are unrelated; custom code may load them dynamically. Remote/unpinned data (live maps, HTTP textures, fonts) must be locally pinned with hash or make affected renders uncacheable. Unknown dependencies, nondeterministic custom scenes or generated output without verified inputs → miss or no-cache, never speculative reuse.

After baseline correctness, introduce **fine-grained per-shot/piece manifests** for declarative scenes and explicit custom dependency declarations. A piece that spans a transition depends on both shots. Shared scene code, asset revision, changed fps or absolute-time dependence may invalidate multiple pieces. For native TSX, cache conservatively at film/bundle scope unless dependency completeness and local/global timing are verified. A changed voice/music track only invalidates assembly if it is genuinely not used in pixels/timing; changes to word-timed captions, shot timing or audio-reactive visuals invalidate relevant renders. Never promise single-shot invalidation for arbitrary TSX without evidence.

**Proposed local cache** (gitignored, film-owned or project-owned path selected via existing safe path rules):

```text
.cache/open-docu-kit/
  renders/v1/<sha256>/
    artifact.mp4
    manifest.json
```

Manifest: key/version, input fingerprint, media properties, artifact byte checksum, length and creation metadata (not secrets); write artifact and manifest to private staging, validate, publish atomically as an entry or commit manifest last. A hit requires matching key, trusted path, checksum and ffprobe verification; missing or corrupt manifest/artifact becomes miss. If ffprobe unavailable, do not grant a verified hit or mark final cache success. Materialize cache hits into expected output location via existing staging/publication semantics; do not hand out writable cache links or let output edits mutate cache entries. Use per-key locking or safe competing writers with unique staging and atomic publication. Protect against symlinks, traversal, partial writes and deleting non-owned paths. Record hit/miss reasons, not secret data.

- [ ] C1. Canonical fingerprint implementation and tests, including order, asset change, source change, quality, strict policy, frame range, dependency and renderer version.
- [ ] C2. Validated artifact storage and atomic lookup/publication; corruption, truncated entry, race, symlink and interrupted write tests.
- [ ] C3. Opt-in cache control with explicit bypass (e.g. proposed `--cache`, `--no-cache`; choose consistent syntax with current CLI), hit/miss output and existing output compatibility.
- [ ] C4. Conservative render dependency manifest and diagnostics. Never skip strict preflight on hits. Test stale asset replacement at same path and changes to shared code.
- [ ] C5. Incremental fixture: three independent shots with explicit dependency coverage; change one supported shot/asset and verify correct invalidation. Whole-film fallback for untracked native code. Compare decoded output against fresh no-cache render.
- [ ] C6. Optional cache inspect/prune only after need is established; safe bounded disk use, explicit prune, no removal of active entries, no unbounded storage. Document manual fallback.

**Acceptance:** unchanged verified pieces reuse without calling renderMedia; changed or corrupted inputs cause correct misses; strict final never accepts placeholder draft; failed cache use falls back safely. Changing one independent declarative shot re-renders only its dependent pieces in the fine-grained fixture. Whole-film invalidation is acceptable for opaque custom scenes; correct output is more important than hit rate.

### 6.3 Phase 2C: Checkpoint and resume

**Goal:** A long render interrupted by crash, Ctrl+C or failed piece can resume without recomputing completed valid pieces. This is a piece-level checkpoint, not in-flight frame resumption.

A versioned job manifest contains job ID, canonical plan fingerprint, composition/settings, expected named ranges, artifact keys/checksums, state and diagnostics. Use states `pending`, `running`, `verified`, `failed`; an interrupted `running` piece is retried unless a fully committed verified artifact is recoverable. Never trust the state alone. Resolve expected pieces, check fingerprints and actual files/checksums/media before skip. Preserve ordered assembly list; do not use filesystem glob order. Changed plan/settings → new job or explicit safe reuse via matching cache key; do not resume stale plan silently.

- [ ] R1. Atomic manifest persistence; job and output locks as necessary; handling of stale job ownership with explicit recovery policy.
- [ ] R2. Persist after successful verified piece, before reporting it complete. Fault injection before/after output publication and manifest write.
- [ ] R3. Resume entrypoint/flag (e.g. proposed `pnpm render ... --resume`); validate original requested plan and existing strict policy. Report reused/pending pieces and failures.
- [ ] R4. Ctrl+C and process-kill tests; recover corrupted checkpoint gracefully without overwriting previous good final film; avoid cleaning unrelated files.
- [ ] R5. Assembly only when all requested pieces and edit dependencies are valid. Existing atomic FFmpeg assembly remains authoritative. Optional rerun assembly separately when only nonvisual audio/edit changes.

**Acceptance:** render at least three pieces, interrupt after one, resume and prove the verified first piece was reused, remaining pieces rendered, final ordered output matches clean run within documented decoded-frame and audio tolerances. Test corrupt output and changed plan. No claim of recovery of a half-written MP4.

### 6.4 Phase 2D: CPU/RAM, scheduling and measurement

The current renderer already bundles once per `renderFilm` call and uses configurable concurrency. Preserve and measure before adding a scheduler.

- [ ] P1. Instrument bundle/select/render/probe/assemble durations, per-piece cache results, peak RSS (include child processes where feasible), CPU, and disk use. Keep logs machine-readable only if useful; no credentials.
- [ ] P2. Compare concurrency 1, existing default, and explicitly chosen safe higher value on fixed hardware. Use same dimensions, fps, codec, quality, source assets and GL. Separate cold/warm cache and changed-piece benchmarks.
- [ ] P3. Add bounded resource controls only if needed: avoid nested concurrency multiplication (piece workers × browser tabs), keep conservative defaults, explicit max workers, graceful cancellation; reject invalid values. Avoid parallelizing heavy pieces by default. Do not guarantee a hard OS RAM cap unless implemented and verified; distinguish budget heuristics from OS enforcement.
- [ ] P4. Profile geometry, shader cost, texture readiness, disposal and bundling; fix measured bottlenecks without altering look. Document optional preview quality profile, isolated from final/cache identity. Use real GPU only as optional path; CPU-compatible default remains.
- [ ] P5. Measure before/after with repeated runs and median/range; publish exact hardware/tool versions and limitations. Suggested goals: no unchanged cold-render regression beyond measured noise without justification; warm verified hits materially faster; resume avoids completed renders. Do not fabricate percentages.

## 7. Phase 3 — Cinematic production capabilities

Shared browser helpers and film-owned creative code are the default. Extend JSON adapters only for stable, useful capabilities; native TSX access is always available. Introduce small tested features incrementally, not an all-or-nothing engine rewrite.

### 7.1 Phase 3A: Cinematic Camera Engine

**Goal:** reusable frame-addressable camera controls with documentary-friendly framing, not a collection of mandatory flashy moves.

Proposed pure camera evaluation contract (illustrative):

```ts
type Vec3 = readonly [number, number, number];
type CameraPose = {
  position: Vec3;
  target: Vec3;
  up?: Vec3;
  verticalFovDegrees?: number;
  rollRadians?: number;
};
// Pure evaluation: same inputs -> same pose, irrespective of seek order.
// The implementation maps the result onto the existing camera/Stage.
// Track the scene-specific moving target at the supplied frame, not previous frame.
```

Use a camera evaluator with explicit local frame, duration, anchors/target pose, coordinate units, seed and easing. Use existing frame-driven GSAP clock when appropriate. Normalize interpolation and use quaternion/slerp or stable lookAt with pole/zero-distance handling. No free-running damping, time-based shake or global mutable camera state. R3F ownership and Remotion capture readiness are explicit. Support camera keyframes and user-authored paths; do not require presets. Keep target/actor framing and vertical format in mind. Document coordinate convention and transform order.

| Tier | Moves | Documentary purpose |
|---|---|---|
| A (first) | static, pan, tilt, dolly in/out, truck, crane/pedestal, arc, focus/framing lock | Show evidence, reveal context, establish scale |
| B (next) | tracking, spline path, orbit segment, overhead-to-oblique, controlled handheld (seeded), parallax reveal | Follow process, explore geometry, nature and history |
| C (only on demand) | dolly zoom, FPV, whip pan, crash zoom, bullet time / time remap | Specific narrative moment; avoid as default |

Do not implement 50 presets just to match a competitor. Start with 8–12 reliable moves and custom paths, expand after real use. Dolly is position change; zoom is lens/FOV change; perspective depends on camera position. Keep camera collision checks, near/far clipping, target visibility, horizon and overlays within appropriate boundaries. A simple collision/visibility diagnostic or preview review is preferable to a full physics solver initially.

- [ ] CAM1. Inspect current `Cam`, `Stage`, `useGsap` and shared helpers; wrap/extend rather than replace. Add pure camera pose math and validation.
- [ ] CAM2. Implement Tier A and custom paths, expose native TSX API, add JSON adapter for proven controls.
- [ ] CAM3. Tier B based on actual fixtures; deterministic moving target and seeded shake. Test start/end, midpoint, degenerate cases, invalid easing/duration, out-of-order frames, 16:9/9:16.
- [ ] CAM4. Render contact sheets and motion for three distinctly different story beats; inspect composition, clarity, target visibility and clipping. Preserve existing native camera behavior.

**Acceptance:** camera presets and custom paths work from both modes; a technical cutaway can stay static and readable; historical reveal and nature tracking use different meaningful camera grammar. No renderer migration.

### 7.2 Phase 3B: Lens and optics

**Goal:** predictable cinematic lens/framing controls with realistic intent and explicit approximation limits.

Lens contract: focal length in mm, sensor width/height or aspect-fit policy, near/far planes in scene units, focus target/distance, aperture (f-number), optional shutter angle, exposure settings where supported. Use Three.js perspective camera parameters; derive vertical FOV from effective sensor height `2 * atan(sensorHeight / (2 * focalLength))`, convert to degrees. Sensor fit/crop must be explicit for vertical format. Compare the same camera position at different focal lengths; do not conflate focal length with perspective distortion. Support orthographic camera for diagrams/isometric work where useful.

- [ ] L1. Implement focal length/sensor/FOV conversion and inverse/validation, explicit manual FOV precedence (reject ambiguous simultaneous settings or document override). Test numerical examples, portrait crop, near/far and finite values.
- [ ] L2. Add focus distance and target-based focus pulls as explicit frame-dependent controls. F-number and shutter angle alone do not create DOF/motion blur; mark unsupported parameters instead of pretending physical effects exist.
- [ ] L3. Prototype optional depth of field with compatible post-processing in existing WebGL/R3F pipeline. Verify depth buffer, transparent objects, overlays and edge artifacts. Allow disabled/low-cost preview, no dependency until justified.
- [ ] L4. Optional deterministic motion blur via sampled transforms/frames or compatible effect only after measured need. No wall-clock accumulation. Anamorphic/distortion/bokeh as optional approximations with documented constraints, not priority parity.
- [ ] L5. Lens presets named by use (wide context, normal documentary, detail/telephoto, orthographic explanation) with overrides. Use clear framing before shallow DOF for scientific or technical labels.

**Acceptance:** measurable FOV/framing across aspects; one focus-pull demo and comparison stills if DOF implemented; optional unsupported effects reported, never silently degrade strict final. No blurred critical evidence or captions. No claim of exact physical camera emulation.

### 7.3 Phase 3C: Lighting, materials and color grading

**Goal:** believable, subject-specific surface and lighting, with one deliberate color pipeline. Do not force every scene into a dark cinematic studio.

- [ ] LOOK1. Inspect Three.js renderer defaults, color space, tone mapping, exposure, material conventions, map/2D overlay integration. Define the owner of each transform. Color textures vs data textures (normal/roughness/metallic); avoid double linear/sRGB conversion and double tone mapping.
- [ ] LOOK2. Reusable lighting setups with explicit parameter overrides: natural daylight, overcast, interior, night, scientific neutral, product studio (secondary). Start with directional/hemisphere/ambient and appropriate shadow settings; add HDRI/environment only when licensed/pinned and useful. Native TSX may freely author lights.
- [ ] LOOK3. PBR material helpers and texture loading for roughness, metalness, normals and appropriate scale. Avoid using pure metal/plastic indiscriminately. Use existing Python texture tools where meaningful; no universal geometry/noise shader. Test color calibration and resource ownership/disposal.
- [ ] LOOK4. Optional grading controls: exposure, contrast, saturation, white balance, vignette, grain, LUT if justified. Single consistent application order. Preserve subtitle/diagram readability and avoid applying grade twice to archive/map/2D UI. Grain seeded by frame; no nondeterministic noise. Bloom off by default unless motivated.
- [ ] LOOK5. Capture before/after comparisons for nature, historical and science scenes under same camera and dimensions; inspect shadows, material cues, highlights, labels and black levels. CPU cost measured. Use simpler compatible fallback where appropriate, recorded in preview/final manifest.

**Acceptance:** at least three primary domain scenes have visibly appropriate different lighting/material treatments; no generic plastic appearance as default, no washed-out/double-gamma regression. Color/DOF effects remain optional and native/custom overridable.

### 7.4 Phase 3D: Asset Registry and continuity

**Goal:** repeat the *same identity* where the story demands it while allowing subject-specific model construction and new designs across films. Resolve the tension between current recipe's “never use an asset twice” (avoid repetitive stock imagery) and character/subject continuity: intentional reuse of same identity is allowed; avoid repeatedly staging the same picture or shot. Update docs explicitly after review.

Start with per-film manifest extending current asset conventions (`photos.json`, strict checks, public/media). Shared approved assets later when at least two films need them. No central database, cloud asset server or mandatory model download. Keep large assets, narration, stock, private files and cache out of Git per policy.

Proposed metadata example (not current API):

```json
{
  "schemaVersion": 1,
  "assets": [
    {
      "id": "turbine-assembly",
      "revision": "v1",
      "kind": "procedural",
      "factoryId": "TurbineAssembly",
      "units": "m",
      "source": {"type": "original-reconstruction", "referenceIds": ["source-01"], "license": "MIT"},
      "variants": ["cutaway", "exterior"],
      "continuityGroup": "turbine-01",
      "status": "approved"
    }
  ]
}
```

Other supported entries can use local pinned GLB, image/texture, map snapshot, archive/video or audio as appropriate. Do not claim a reconstruction is measured geometry unless evidence supports it. Hash actual file bytes at preflight/cache boundary; procedural assets depend on code and parameters. Record asset ID, revision, kind, location/factory, units/scale, orientation, variant IDs, material/rig/clip metadata when needed, source/maker/license/attribution, approved preview, status, and optional historical period. Store references and status separately from executable code. Avoid inventing licenses; unknown → needs review and blocked in strict final when required.

- [ ] A1. Design minimal local asset manifest and validation with existing asset module. Explicit deterministic resolve by ID+revision; duplicate/unknown IDs, unsafe paths, missing original, hash mismatch, invalid variant and license status tested.
- [ ] A2. Browser loader for supported local assets with readiness and ownership; clone instances appropriately, handle skinned meshes/materials correctly, prevent unintended shared mutation; release only owned resources. No generic asset factory framework before real use.
- [ ] A3. Integrate into JSON registry and native TSX via explicit refs/imports; support custom procedural model creation without registry for small local scene if policy/credits still met. For cache, unknown deps remain conservative.
- [ ] A4. Extend strict final checks to registry-managed missing/placeholder/unapproved inputs as appropriate, maintaining old photo validation. No automatic downloads during final capture; preflight tells author what to resolve. Record cost/permission where applicable.
- [ ] A5. Demonstrate continuity using same model/character identity in two visually distinct shots, separate pose/variant and camera; review actual silhouette, scale and surface. Provide attribution manifest for film export, not automatic publication.

**Acceptance:** asset changes invalidate relevant cache inputs; reused model does not unexpectedly mutate other scenes; missing/unverified assets fail strict final; intentional continuity coexists with distinct staging. Complex heroes can be authored with Three.js, external licensed GLB or optional Blender pipeline, chosen per subject.

### 7.5 Phase 3E: Support the 24 design languages without a template engine

**Goal:** make all 24 skill style guides usable through real, composable rendering capabilities. A style guide is an artistic contract, not a JSON enum that automatically produces a good scene. A model with the same silhouette and a different color is not a new visual design.

Use a shared capability catalogue (geometry, textures, materials, camera projection, lighting, overlays, transitions, post-processing). A style can be achieved by native TSX, a combination of declarative controls, or both. Do not create 24 parallel renderers or force every style into the JSON schema. For every style, maintain a small documented recipe/example and explicit capability status: `demonstrated`, `custom-scene`, `partial`, or `not-yet-verified`. Only promote to demonstrated after a representative real render has been inspected.

| Skill style / guide | Priority and documentary application | Runtime building blocks / authoring approach |
|---|---|---|
| `photorealistic-pbr` | P0 nature, technology, historical context | Subject-specific meshes, licensed textures, PBR, natural light; custom assets |
| `scientific` | P0 anatomy, processes, science | Accurate volumes and cross-sections, clear neutral light, labels, scale and data overlays; custom TSX |
| `exploded-technical` | P0 machines, construction, engineering | Part hierarchy, separate transforms, cutaways and ordered reassembly; custom or mixed |
| `historical-realism` | P0 period reconstruction | Era-specific objects, architecture, terrain, natural atmospheres, evidence and reconstruction labels |
| `architectural` | P0 buildings, infrastructure, geography | Orthographic/perspective views, sectional buildings, dimension overlays, realistic scale |
| `isometric-diorama` | P0 spatial explanations | Orthographic camera, readable levels and composition, independent parts |
| `hand-painted` | P0 illustrative nature and history | Painted textures, stylized geometry, diffuse light, controlled outlines |
| `low-poly-flat` | P0 efficient explainers and environments | Intentional faceted meshes, designed silhouettes, flat shading, readable staging |
| `minimal-flat` | P0 charts, chronology, definitions | 2D/3D hybrid overlays, layout and typography, restrained color |
| `ink-illustration` | P1 editorial historical scenes | Linework, ink/paper textures, masks, selective motion |
| `papercraft` | P1 education, layered timelines | Layered meshes, cutout depth, paper surface, controlled shadows |
| `claymation` | P1 approachable educational stories | Rounded sculptural assets, matte materials, grounded contact, deliberate motion cadence |
| `abstract-organic` | P1 concepts where literal depiction is misleading | Purposeful fields, curves or surfaces, controlled deformation, labels clarifying metaphor |
| `holographic` | P1 technology conceptual overlays | Wireframe/blueprint, meaningful lines and annotations; avoid generic sci-fi decoration |
| `steampunk-industrial` | P1 historical workshop/industrial context | Period-grounded mechanical assets and material detail; fictional embellishment only if disclosed |
| `bold-cartoon` (`cartoon-bold`) | P1 accessible education | Expressive silhouettes, readable motion, illustrated faces/objects |
| `cel-anime` | P1 illustrative explanatory sequences | Toon shading, intentional outlines, graphic staging, custom animation |
| `voxel` | P1 discrete data or grid concepts | Grid-based geometry, instancing, purposeful quantization |
| `retro-ps1` | P2 computing history or explicit retro story | Low-poly meshes and controlled low-fidelity textures; optional effects |
| `luxury-product` | P2 product-focused films | Precision geometry, studio light, macro framing, selective reflections |
| `frosted-glass` | P2 conceptual/product work | Compatible transparency/refraction approximation, fallback, limited use |
| `puffy-bubbly` | P2 mascots and playful explainers | Rounded custom forms, squash/stretch, matte or soft materials |
| `neon-cyberpunk` | P2 fictional/motivated city/night sequences | Emissive signage, restrained bloom, readable depth, justified narrative context |
| `dark-fantasy` | P2 explicitly fictional stories | Atmospheric custom environments, contrast, silhouettes; not a substitute for history |

The canonical guide IDs are the filenames in `references/styles/` (`cartoon-bold`, not `bold-cartoon`). A film's style contract can use any suitable original style beyond these 24, too. Choose one primary guide and at most one secondary as a starting point; explicitly assign their roles if combined. Primary documentary genres get actual end-to-end fixtures before secondary looks get specialized engine work. No requirement to fully implement expensive effects just to mark every style as supported. Distinguish **authorable via custom TSX** from **verified reusable preset** and **demonstrated output** in documentation.

- [ ] STYLE1. Create a lightweight style/capability index in repo docs; link the companion skill rather than copying all its guides into runtime source. Track guide ID, intended uses, required/optional capabilities and verification status.
- [ ] STYLE2. Add composable controls only where the same technical implementation benefits multiple real scenes; keep subject-specific geometry and narrative staging film-owned. Native code can use custom shaders, model factories, animation and light rigs.
- [ ] STYLE3. Build representative proof scenes for the five primary domains, including at least one technical cutaway, one geographic/architectural scene, one nature scene and one historical environment. Deliberately vary composition, scale, construction technique, camera and material response.
- [ ] STYLE4. Add small representative style examples when there is an actual demand, validate and record visual evidence, and avoid claims about untested styles. Map all 24 styles to authoring paths by the end of this phase; report gaps in demonstrated coverage.
- [ ] STYLE5. Check visual diversity against existing accepted previews using the skill's `visual-diversity.md`. Preserve meaningful continuity. Do not force random variation or implement an arbitrary image-similarity threshold. Keep any visual history optional, project-owned and compact.

**Acceptance:** the repository documents practical authoring paths and honest status for all 24 guides. Five priority domains have evidence-backed, distinct examples. Custom TypeScript remains able to express new designs without editing a global style enum. Where a reusable preset exists, it has a demonstrated purpose and override controls.

### 7.6 Phase 3F: AI Director and automatic shot planning

**Goal:** allow Claude Code/Codex to function as a documentary director, not merely a code generator. The agent is the planning intelligence; the repository provides validated artifacts and deterministic execution. Do not implement a mandatory LLM client, agent orchestration server or recurring external API call.

The initial director is a **structured workflow** driven by the companion skill. A human can produce or edit the same shot plan without an agent. Later, if needed, an optional adapter can accept plans from another model, but it must use the same contract and cannot bypass review or preflight. Do not run arbitrary downloaded prompts or generated code automatically in a privileged process.

#### Production stages

1. **Evidence brief:** topic, audience, scope, source quality, factual claims, what is disputed or uncertain, reconstruction limitations, depiction restrictions, assets/rights. No fabricated primary sources or visuals presented as archival footage.
2. **Script and narration:** clear factual sentences, narration language, word timestamps and pronunciation. Approve script before unnecessary scene work or paid steps, respecting `AGENTS.md`.
3. **Art direction:** consider three materially different approaches for unconstrained work, select one primary style based on the story, record color/shape/lighting/motion conventions. Do not default to a generic blue-purple glossy scene.
4. **Shot plan:** map each narrative beat to a clear visual objective, evidence and frame span; choose explanatory format (3D, map, text, graph, archive, hybrid), camera intent, hero model, assets, custom/declarative authoring decision and continuity requirements. Approve shot plan before full implementation.
5. **Asset design:** model from subject references, not primitive stacks. Inspect silhouette, proportion, scale, functional parts, material and intended camera distance. Determine where optional Blender, approved local GLB or bespoke geometry is appropriate. Use stock/archival media when it communicates better than a reconstruction.
6. **Blockout and prototype:** render a hero asset or difficult shot early. Inspect views, layout and focal point. Fix the weak concept before copying it across dozens of scenes.
7. **Implement shots:** native TSX and optional JSON can be mixed. Evaluate all animation from frame/time. Use asset revisions and shared camera/look controls where useful. Preserve approved story and timing.
8. **Preview and critic:** render representative frames, cuts and motion. Independent reviewer if available; otherwise labelled self-review. Evaluate factual accuracy, geometry, readability, motion, style and technical quality, not just successful output. Revise affected scenes only.
9. **Verified final:** strict asset preflight, piece cache/resume, existing FFmpeg assembly, final duration/streams/subtitle checks, contact sheet, credits and outstanding limitations. Do not publish automatically.

#### Proposed shot-plan contract

Keep the documentary editorial plan distinct from the optional JSON scene engine. A shot plan may reference a native scene, a declarative shot, archive or a map; it does not describe all rendering implementation. The following is illustrative, and source IDs must be resolved against a real film evidence manifest before acceptance:

```json
{
  "schemaVersion": 1,
  "filmId": "how-turbines-work",
  "fps": 30,
  "primaryStyle": "exploded-technical",
  "evidenceManifest": "sources.json",
  "shots": [
    {
      "id": "energy-transfer",
      "startFrame": 0,
      "endFrameExclusive": 180,
      "narrationBeatId": "sentence-01",
      "visualClaim": "Show how moving fluid transfers energy to the rotor",
      "evidenceIds": ["source-01"],
      "depiction": "schematic-reconstruction",
      "visualObjective": "Make the flow and rotor relationship legible",
      "authoring": {"kind": "custom", "sceneId": "TurbineCutaway"},
      "assets": [{"id": "turbine-assembly", "revision": "v1"}],
      "cameraIntent": "stable three-quarter cutaway; no orbit during labels",
      "continuityGroup": "turbine-01",
      "reviewChecks": ["flow direction", "rotor alignment", "label readability"]
    }
  ]
}
```

Use statuses (draft/approved/revised) or a simple approval record tied to revision and fingerprint where approval matters. A change in narration, a factual claim or the shot plan after approval must be surfaced; avoid silently using stale approval. For simple one-shot work the full manifest can be optional. Do not turn creative work into needless paperwork.

- [ ] DIR1. Document a film authoring recipe that explicitly invokes the installed skill and routes references by domain/task. Preserve current recipe and approval flow.
- [ ] DIR2. Add optional versioned shot-plan/evidence validation. Validate IDs, claim links, frame coverage, narration alignment, approved asset refs, known scene references and depiction classification. It verifies structure and provenance links, not factual truth.
- [ ] DIR3. Provide agent-ready production brief and review ledger templates based on the skill's `assets/production-brief.md` and `assets/review-ledger.md`. Keep film-specific data in the film, not in the installed skill. Record only relevant decisions.
- [ ] DIR4. Connect plan to render pieces where explicit shot mapping is safe; if a custom composition is opaque, retain manual selection and conservative caching. A shot plan must not force automatic generation of all scenes from JSON.
- [ ] DIR5. Deliver a real mixed documentary sample, traceable from claim → script/voice → shot → model → preview → review → render artifact. Use a clearly identified independent critic only when available; otherwise document self-review.

**Acceptance:** Claude Code or Codex can produce a coherent plan using local repo/skill files, then implement any of the three authoring modes without new API credentials. Plans can be hand-edited and validated. An invalid plan or missing asset produces actionable errors. At least one documentary sample demonstrates targeted revisions after actual visual review rather than a one-pass code dump.

### 7.7 Phase 3G: Documentary benchmark and integration

Create a dedicated small fixture/example set, not a redesign of the existing showcases. Use original, small procedural assets and approved/pinned data so smoke tests remain local and reproducible. Fixtures can live together in the cinematic lab composition or separate films if that is clearer. Use short shots for CI, longer playable demos for manual visual review.

| Benchmark | What must be shown | Recommended authoring and differentiation | Reviewer checks |
|---|---|---|---|
| Documentary | A real-world process or geographic change tied to a verified claim | Mixed map, editorial annotation, native and declarative shots | Evidence and map/date accuracy, narrative correspondence, legibility |
| Science | A biological/physical process, e.g. a schematic cell or water cycle | Custom mesh/diagram, cutaway or layer-based explanation; stable camera | Structural accuracy, scale/approximation disclosure, direction of process |
| History | A sourced historical place or period reconstruction | Custom architecture and materials, map/timeline inserts, purposeful reveal | Era-appropriate details, uncertain features labelled, no false archival claim |
| Nature | A terrain or ecosystem process | Organic forms, terrain and reference-informed materials, tracking or fixed observation | Species/environment relevance, believable scale, non-generic silhouettes |
| Technology | A turbine or comparable mechanical assembly | Part hierarchy, exploded technical view, custom TSX with common camera controls | Meaningful component geometry, separation, clear flow, readable labels |
| Secondary optional | One restrained product or stylized educational shot | Reuse existing capabilities only | No new subsystem merely for this example |

- [ ] BENCH1. Define compact fixtures, verified sources, target frames, known failure cases and expected behavior. Review factual assertions before using examples publicly.
- [ ] BENCH2. Render a short horizontal mixed film and one vertical composition with captions/graphics. Inspect native TSX-only, JSON-only and mixed paths.
- [ ] BENCH3. Perform deterministic-seek comparisons, output validation, cache hit/miss and interrupted-resume tests using the same representative film.
- [ ] BENCH4. Record visual rubric scores, actual defects and before/after evidence, not inflated claims. Ensure no repeated generic environment/camera/material pattern across five benchmark domains unless specifically justified.
- [ ] BENCH5. Run regression suite and publish documented examples, performance report, limitations, credits and guide updates. Keep outputs out of Git except small approved reference imagery if consistent with policy.

## 8. Companion skill integration: progressive disclosure

The installed `threejs-cinematic-studio` skill is a production expert and reference library. It does not replace repo engineering rules, the authoring workflow or automated tests. Keep a single skill source; the project can refer to it from `AGENTS.md`/authoring docs, and users can install the same skill in each agent's supported skill location. Do not create 24 separate skills or duplicate every Markdown guide in repo docs. No requirement that CI or the Node renderer depend on a skill installation.

At the start of a new task, read the skill's `SKILL.md` and only the relevant files. Read full selected short references, not the entire library. For an Open Docu Kit task, always read `references/project-integration.md` and repository instructions. If the skill is not installed, report it and use repository docs; do not claim it ran or install from an unknown source.

| Task | Read from `threejs-cinematic-studio/references/` |
|---|---|
| New film/directorial brief | `art-direction.md`, `film-direction.md`, `visual-diversity.md` |
| Style selection | `style-index.md` + one primary guide under `styles/`; optional secondary with justification |
| Hero model or reference mismatch | `reference-to-3d.md`, `modeling.md`, `techniques/model-recipes.md` |
| Scientific, historical, engineering diagrams | `techniques/explainer-graphics.md` + relevant style |
| Buildings / machines / vehicles | `techniques/hard-surface.md` + relevant style |
| Animals / anatomy / people | `techniques/organic-rigging.md` + relevant style |
| Imported assets / registry / Blender | `asset-pipeline.md` |
| Camera and lens implementation | `camera-and-composition.md` |
| Lighting, color and materials | `lighting-and-post.md`, `materials.md` |
| Nature, landscape, atmosphere | `environment.md`, `techniques/atmosphere-vfx.md` when needed |
| Shader or procedural effects | `techniques/shaders-and-fields.md`, confirm actual backend and installed versions |
| Motion and timing | `animation.md` |
| Narration, audio and assembly | `audio-and-editing.md` |
| Rendering, cache and performance | `render-engineering.md`; repo architecture and actual tests govern implementation |
| Bugs | `troubleshooting.md` + relevant domain guide |
| Any visual delivery | `visual-qa.md` |
| Upstream research (only if necessary) | `sources.md` for original resources; inspect license and compatibility |

For substantial work use the skill's optional production brief and review ledger. For a small patch, load only the relevant guide and applicable QA gates. Example: lens math fix does not need to brainstorm three art directions or reapprove the script. Engineering agents should keep work focused on the current phase. Film authors should use the director workflow without refactoring the engine unless a missing capability is demonstrated.

### 8.1 Quality gates adapted from the skill

| Gate | Required evidence | Fail examples |
|---|---|---|
| G0 Direction | Factual brief, approved script/plan where required, meaningful visual objective, style choice | Scene contradicts narration, uncredited source, inaccurate depiction |
| G1 Form | Multi-angle or relevant shot previews of important models | Wrong silhouette/proportions, floating contact, missing functional part |
| G2 Look | Full-resolution representative still and optional neutral/post-off comparison | Repetitive generic look, unreadable diagram, inaccurate material, excessive effects |
| G3 Motion | Playable motion, key poses, shot boundaries and sync checks | Frame-order-dependent animation, clipped subject, misleading movement, timing mismatch |
| G4 Technical | Automated validation, deterministic seek, output probes and measurements | Broken video, stale cache, missing required original, unacceptable resource usage |
| G5 Delivery | Final contact sheet/playable output, attribution and uncertainty, outstanding issues | Unverified critical claim, corrupt final, hidden placeholders, unreported limitations |

Use the skill rubric (0–4 per applicable dimension; aim >=3 for quality-focused final delivery, no blocker). Ratings are review judgments, not scientific measurements. Blockers override averages. Review with before/after images and identified shot/frame/region; prioritize factual errors and major visual defects before polishing. Normally 2–3 focused correction passes, then reassess or report remaining limitation rather than looping indefinitely. If vision or rendering is unavailable, mark gate unverified and do not claim completion. For audio, automated probes/levels do not replace listening.

## 9. Cross-cutting testing and definition of done

### 9.1 Automated checks

Use current project commands and pinned environment. Check actual scripts before running; do not add aliases unnecessarily. Proposed future feature-specific tests should integrate with the existing suites.

```bash
pnpm install --frozen-lockfile
pnpm run doctor
pnpm check
pnpm test:integration
pnpm test:python
pnpm test:smoke
pnpm demo
```

Run relevant checks for each PR; Python suite when touching Python or related assets. Check baseline and changed outputs using `ffprobe`, frame counts, durations, dimensions, fps, expected streams and subtitles. For same-environment regression tests, compare selected decoded frames with documented tolerance and difference images. Browser GPU and encoder differences can make bitwise MP4 comparison inappropriate. Do not relax tolerances simply to hide a regression.

| Test layer | Required coverage |
|---|---|
| Unit | Schema fields/ranges/errors, frame rounding, native/mixed timing, cache canonicalization, paths, job state, camera and FOV math, color/config transforms |
| Architecture | New module ownership, no cycles/cross-boundary imports, package allowlist, env access, thin scripts |
| Integration | Real FFmpeg, valid/invalid manifests, cache invalidation/corruption/strict policy, resume and cancellation, local asset resolution |
| Render smoke | Existing starter/showcases where relevant; short JSON, TSX, mixed examples; out-of-order frames and aspect ratios; no unintended browser errors |
| Visual review | Domain fixtures, hero models, factual overlays, camera variety, asset continuity, actual motion and final encode inspection |
| Performance | Fixed machine/quality, cold and warm render, one-shot edit, resume, CPU/RAM/disk and repeatability |

### 9.2 Critical invariants and fault matrix

- Same inputs + same supported environment → same visual frame within calibrated tolerance independent of seek order. Cache keys include every material input or conservatively miss.
- Existing output is never replaced by incomplete/failed output; invalid artifact or checkpoint state is not a verified hit.
- Native TSX with no JSON stays functional, custom shot registry cannot execute arbitrary path from untrusted JSON, mixed timeline has no unintended frame gap/overlap.
- Strict final fails on required placeholder/missing assets, unresolved supported registry dependencies, or invalid output. Previews are allowed to use clearly marked placeholders and reduced quality only with distinct identity.
- Force failure cases: invalid schema, unknown version/scene/asset, traversal/symlink, mutated input at same path, missing `ffprobe`, corrupt cache/manifest, simultaneous cache writers, Ctrl+C, process kill, changed job plan, browser error, missing font/texture/map, FFmpeg failure, and no visual capability. Log actionable diagnostics and preserve last good output.
- Do not silently alter film length, audio timing, codecs, quality, or existing CLI output compatibility. New opt-in features can have documented explicit behavior.

### 9.3 PR definition of done

A PR is complete when its bounded feature works end-to-end, relevant tests pass, documentation and architecture rules are updated, output compatibility is demonstrated, and remaining gaps are stated. A schema/type alone, a placeholder preset, a generated plan, or a screenshot not reviewed against its purpose is not enough. No unapproved external costs, automatic publication or unrelated showcase refactors.

Each phase report should include: scope, exact commit, changed files, completed/pending IDs, decisions, tests and skips, render evidence paths, performance observations when relevant, compatibility risks and the next dependency. Separate observed results from proposed improvements.

## 10. Implementation slices and dependencies

| Slice / suggested PR grouping | Depends on | Deliverable |
|---|---|---|
| 01 Foundation audit and reproducible baseline | Current repo | Gap matrix, test/performance baseline, no unnecessary refactor |
| 02 Confirmed foundation defects | 01 | Regression-tested targeted fixes |
| 03 Schema and time contract | 01–02 | Optional v1 validated data, ADR, unit tests |
| 04 Browser runtime and mixed film | 03 | Actual native, JSON and mixed renders through current CLI |
| 05 Conservative cache | 04 | Canonical keys, verified artifacts, opt-in reuse |
| 06 Fine-grained invalidation | 05 | Supported per-shot dependencies, safe native fallback |
| 07 Checkpoint/resume | 05–06 | Recovery with validated artifacts, cancellation tests |
| 08 Measure and resource controls | 01, 05–07 | Reproducible performance report, targeted optimizations |
| 09 Camera primitives | 04, 08 | Frame-seekable camera moves and custom paths |
| 10 Lens/optics | 09 | FOV/projection controls, tested optional effects |
| 11 Lighting/material/color | 09–10 | Composable looks and verified domain previews |
| 12 Asset continuity | 04–06, 11 | Local registry, readiness/strict checks and cache integration |
| 13 Style capabilities and examples | 09–12 | All style routes documented, priority genres visually proven |
| 14 Director/shot plan | 04, 12–13 | Optional editorial contract, source/shot linking, agent recipe |
| 15 Integrated documentary benchmark | 03–14 | Five primary domain demos, mixed workflow, regression and recovery evidence |

These are proposed slices, not a mandate for 15 exact commits. Group small related changes if appropriate; split high-risk work further. Prefer incremental working software over scaffolding every planned module. A phase can stop with a verified current feature and documented next step. Engineering effort estimates remain relative until the baseline audit; no promised delivery dates.

### Decision register

| Decision | Default / rationale | Revisit if |
|---|---|---|
| Primary product | Documentary-first; other film styles secondary | User changes product goal explicitly |
| Authoring modes | Native TSX + optional JSON + mixed | Never remove native support without an explicit breaking-change decision |
| Repository structure | Existing modular single package | Measured need for reusable package boundaries or separately deployable product |
| AI integration | Existing Claude Code/Codex skill; no runtime LLM dependency | User needs unattended external generation and approves budget/security model |
| Rendering | Existing Three.js/Remotion/GSAP pipeline, existing FFmpeg assembly | Demonstrated blocker not solvable compatibly; separate ADR |
| Cache | Local, conservative correctness first | Verified fine-grained dependencies or real distributed demand |
| Resume | Completed verified pieces, not individual in-progress frames | Proven need and suitable renderer contract |
| Style support | Composable controls + custom code + selective skill docs | Repeated production use warrants an additional reusable control |
| Asset pipeline | Local pinned assets, per-film registry, optional Blender | Cross-film demand or supported advanced workflow justifies complexity |
| Review | Actual visual evidence + human/agent review; independent when available | Add automated metrics only when calibrated and useful |

## 11. Explicit non-goals for Phases 1–3

- A Higgsfield clone or competitor feature parity; diffusion/video-generation model training; text-to-video/image-to-video as mandatory production path.
- Cloud render farm, queues/services, subscriptions, authentication, marketplace, collaboration SaaS, full NLE/editor UI or web dashboard.
- Mandatory migration to WebGPU, Blender, monorepo, a different programming language or a new renderer.
- Full physically accurate lens simulation, complex fluid/cloth/character physics engine, huge stock asset library or procedural generation of every conceivable object.
- A single universal model factory or JSON schema that attempts to represent all possible Three.js programs.
- Mandatory 24 preset shaders or 24 renderer implementations, expensive optional effects enabled by default, automatic random style changes.
- Fully automatic factual verification, style similarity scores presented as objective truth, or automated publishing without human approval.

After Phase 3 is proven, optional research can evaluate image-to-3D, local generative-video inserts, depth reconstruction, Gaussian splatting, richer physics, visual editors or external providers. Those require their own scope, quality/license/provenance review, cost and hardware assessment. None block the documentary roadmap.

## 12. Kickstart prompt for Claude Code / Codex

Use the following as an implementation kickoff with this roadmap saved in the repository or supplied as a file. Start at the first incomplete phase; do not implement all phases in one run.

```text
You are working on Open Docu Kit. Read this roadmap, AGENTS.md, docs/RECIPE.md,
docs/architecture/ARCHITECTURE.md, the relevant ADRs, docs/EDIT-FILE.md,
CONTRIBUTING.md, package.json, current source, tests and any existing Phase 1/2 plans.
Inspect the actual checked-out branch and record HEAD. Do not discard local changes.

Use the threejs-cinematic-studio skill. Read SKILL.md and
references/project-integration.md first, then only the reference files relevant
to the current task. Do not load all 24 style guides or install new dependencies
just because a guide mentions them. Follow repo architecture and test rules.

PRODUCT GOAL
Open Docu Kit is a documentary-first, code-first video production kit. Primary
outputs are factual documentaries, scientific explanations, historical events,
nature and technology/engineering films. Cinematic camera, optics, lighting,
asset continuity, and structured direction are in service of those outputs.
Other styles are secondary capabilities, not a change in the product goal.
Higgsfield is inspiration, not a feature-parity target.

NON-NEGOTIABLE
- JSON is optional. Existing native TypeScript/React/Three.js scenes remain
  first-class. Mixed films are a core use case. Do not convert existing films
  to JSON, force complex scenes into presets, or create a universal schema.
- Preserve Three.js, GSAP, Remotion, MapLibre and FFmpeg, existing CLI behavior,
  local-first rendering, approved output quality and module boundaries.
- Keep deterministic frame rendering; use explicit frame/time and seeded
  variation. No wall-clock-driven visual state or free-running animation.
- Do not add cloud services, paid APIs, GPU requirements, monorepo migration,
  or runtime AI orchestration as prerequisites.
- Preserve user approvals and asset licenses. Factual claims must have sources;
  identify reconstructions and uncertainty. No automatic publication.
- Do not claim visual quality without inspecting actual renders. Do not claim
  performance improvements without like-for-like measurements.

FIRST TASK
1. Reconcile the existing repository against Phase 1 and Phase 2 plans.
   Identify implemented, partial, missing, superseded and unverified items,
   with file paths and relevant tests. Foundation code already exists: do not
   rewrite it without a demonstrated defect.
2. Run the relevant baseline checks and capture representative output evidence.
   Record blockers and what cannot be verified. Establish performance baseline
   only under fixed, documented conditions.
3. Select the first incomplete dependency-ordered slice from the roadmap.
   Implement it in the smallest coherent increment, with tests and docs.
   For a rendering change, demonstrate actual rendered output when possible.
4. Review code and visual results independently when available; otherwise
   label self-review. Fix regressions before continuing. Do not skip tests,
   weaken architecture rules, hide failed output or alter unrelated films.
5. Produce a phase report: changes, decisions, evidence, tests, measurements,
   unresolved issues, compatibility risks and the next recommended slice.

For future film-authoring tasks, follow evidence -> script -> narration and
word times -> approved shot plan -> subject-specific assets -> scene authoring
(native TSX / optional JSON / mixed) -> stills and motion previews -> visual
critic -> corrections -> strict verified pieces -> FFmpeg assembly -> review.
Reuse identity and shared technical primitives intentionally, but avoid repeated
hero silhouettes, generic plastic materials, the same orbit/zoom in every shot,
excessive neon/bloom, and template-driven composition. Select the visual style
because it explains the subject. Preserve factual and narrative clarity.

Start with the audit and the first incomplete slice. Do not build speculative
modules for later phases. Stop at a coherent verified milestone and report the
next dependency. If a required capability or tool is unavailable, report the
precise limitation and provide the work that can be verified.
```

## 13. Evidence and limitations of this roadmap

Repository sources consulted (default branch as accessible on the planning date):

- https://github.com/SerkanDiner/open-docu-kit/blob/main/README.md
- https://github.com/SerkanDiner/open-docu-kit/blob/main/AGENTS.md
- https://github.com/SerkanDiner/open-docu-kit/blob/main/docs/RECIPE.md
- https://github.com/SerkanDiner/open-docu-kit/blob/main/docs/architecture/ARCHITECTURE.md
- https://github.com/SerkanDiner/open-docu-kit/blob/main/docs/EDIT-FILE.md
- https://github.com/SerkanDiner/open-docu-kit/blob/main/package.json
- https://github.com/SerkanDiner/open-docu-kit/blob/main/src/renderer/render.ts
- https://github.com/SerkanDiner/open-docu-kit/blob/main/src/renderer/request.ts
- https://github.com/SerkanDiner/open-docu-kit/blob/main/src/cli/commands/render.ts
- https://github.com/SerkanDiner/open-docu-kit/blob/main/tests/unit/architecture.test.ts
- https://github.com/SerkanDiner/open-docu-kit/blob/main/films/starter/src/index.tsx
- https://github.com/SerkanDiner/open-docu-kit/blob/main/films/starter/src/scenes.tsx
- Local companion skill: `threejs-cinematic-studio/SKILL.md`, `references/project-integration.md`, `references/style-index.md`, `references/visual-qa.md`, style guide inventory and `references/visual-diversity.md`.

This is a detailed proposal informed by selected repository files and the existing skill, not a full code audit or executed implementation. No repository changes, dependency installs, rendering or performance tests were performed while preparing it. Paths, schemas, commands marked proposed, phase grouping and acceptance targets are design choices to confirm against the checked-out branch. Exact historical Phase 1/2 plan files should be reconciled at kickoff if available. No claims of physical optics accuracy, proven style coverage, exact Higgsfield parity, or measured speed gains are made.
