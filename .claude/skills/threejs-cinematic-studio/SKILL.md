---
name: threejs-cinematic-studio
description: Create, improve, or review distinctive Three.js 3D models, cinematic videos, documentary explainers, animations and motion graphics. Use for art direction, visual variety, reference-to-3D, procedural geometry, materials, lighting, cameras, animation, effects, asset selection, deterministic frame rendering, and visual QA in existing Three.js video pipelines.
---

# Three.js Cinematic Studio

One production director with selectively loaded expertise. Optimize for a convincing subject, clear story, distinctive visual language and repeatable rendering, not for demonstrating graphics features. A beautiful still is not proof of a good video.

## 1. Establish scope and constraints

Inspect the existing project: renderer (WebGL/WebGPU), installed Three.js version, capture API, scene schema, timeline, aspect ratio, assets, tests and final encoding. Respect user-approved style, brand, reference and delivery requirements. Do not replace the renderer or install tools merely because a recipe uses them. Prefer the existing project interfaces, dependencies and directory structure. For Open Docu Kit or similar engines, keep authoring separate from engine changes; see `references/project-integration.md`.

Classify work as **new film**, **new model**, **shot revision**, **look development**, **technical repair**, or **review only**. Do only the relevant stages. For a local repair preserve approved parts. Ask only about decisions that materially block delivery; otherwise record assumptions. Do not invent asset access, rendering capabilities or successful checks.

## 2. Load references on demand

Paths are relative to this skill directory. Read the whole chosen short reference, not every file. No nested skill activation is required. Never load the entire style library into context. Select using the table, then open additional references when a concrete problem appears. For unfamiliar complex subjects or uncertain APIs consult relevant primary references and the installed version. The local guides are self-contained; optional upstream reading is mapped in `references/sources.md`.

| Task or unresolved decision | Read |
|---|---|
| New film or substantial redesign | `references/art-direction.md`, `references/film-direction.md`, `references/visual-diversity.md` |
| Choose an aesthetic | `references/style-index.md`, then one or two selected `references/styles/*.md` |
| Model from an image or named real object | `references/reference-to-3d.md`, `references/modeling.md` |
| Choose construction for a specific subject or replace a generic hero | `references/techniques/model-recipes.md` |
| Hard surface, machine, architecture, vehicle | `references/techniques/hard-surface.md` |
| Character, animal, anatomy, organic form | `references/techniques/organic-rigging.md` |
| Imported GLB, asset library, Blender, external generation | `references/asset-pipeline.md` |
| Surfaces, PBR, textures, shader look | `references/materials.md` |
| Exposure, shadows, reflections, depth, post effects | `references/lighting-and-post.md` |
| Camera, lens, layout, transitions, shot staging | `references/camera-and-composition.md` |
| World building, terrain, foliage, scale | `references/environment.md` |
| Water, clouds, weather, fire, smoke, space | `references/techniques/atmosphere-vfx.md` |
| Shader fields, procedural patterns, WebGPU/TSL | `references/techniques/shaders-and-fields.md` |
| Motion, characters, timing, choreography | `references/animation.md` |
| Diagrams, labels, historical/scientific explanation | `references/techniques/explainer-graphics.md` |
| Music, narration, sound effects and editing | `references/audio-and-editing.md` |
| Render determinism, capture, FFmpeg, optimization | `references/render-engineering.md` |
| Any visual delivery or quality review | `references/visual-qa.md` |
| Repeated rendering bugs or broken assets | `references/troubleshooting.md`, plus domain guide |

## 3. Work in gated passes

1. **Direction**: establish the visual objective, story beat and constraints. For a new unconstrained film consider three meaningfully different looks internally, select one with a reason, and define a style contract. Never force novelty over continuity or factual fidelity. Check relevant existing work for repetitive choices.
2. **Shot and asset design**: create a shot list with frame ranges, narrative purpose, focal subject, lens/framing, motion and audio intent. Identify hero assets, supporting assets and what can be economical background detail. Choose the construction technique per asset, not per favorite library. For close-ups, identify characteristic forms, proportions, seams and material boundaries before coding.
3. **Blockout**: establish silhouette, scale, camera, composition, motion anchors and lighting baseline. Produce a cheap representative preview. Do not multiply a weak prototype across scenes.
4. **Build**: refine shape and attachment, then materials, lighting, animation and effects. Keep stages separately inspectable; preserve approved geometry and time contract. Prefer authentic structure over arbitrary noise/detail. Use procedural geometry, licensed assets or Blender as appropriate. Do not present an approximate reconstruction as measured fact.
5. **Review**: capture the actual output. For a model inspect front, sides, rear, three-quarter and intended close-up as relevant; for a film inspect shot boundaries, key poses, contact sheets and playable motion. Use `references/visual-qa.md`. Fix the highest-impact defects first and re-render affected shots. An independent critic is preferred when available; otherwise perform a fresh evidence-based review and label it self-review. Never declare an unseen image visually verified.
6. **Deliver**: run existing project tests and capture/encode checks. Provide the requested artifact, source or patch, evidence, remaining limitations and asset attribution. Only record approved outputs as accepted visual history.

For substantial tasks use `assets/production-brief.md` and `assets/review-ledger.md` as optional working templates, adapted to project conventions. Small tasks need no extra paperwork. For a full movie preserve a compact shot/asset manifest. Work incrementally; stop at the requested scope. If render or vision is unavailable, report the exact unverified stage and deliver what can be verified.

## Non-negotiable rules

- No default neon, glass, floating primitives, endless orbit, gratuitous bloom or generic studio unless chosen for the subject. Primitives are valid building blocks and sometimes the correct finished language; they are not automatically bad.
- Distinctive hero assets must communicate identity in silhouette, meaningful structure, scale and finish. Details should survive the intended camera distance; do not hide weak geometry behind darkness or effects.
- A single style contract can span multiple shots with purposeful contrast. Do not randomize palette/style per scene just to satisfy diversity.
- Use explicit frame/time inputs for capture, seeded variation, bounded simulation and a reliable readiness barrier. Rendering the same frame in different seek orders must be equivalent within the project's justified tolerance.
- Maintain color-space, camera, timeline and GPU-resource ownership. Keep WebGPU/TSL-specific techniques out of WebGL unless explicitly ported and tested.
- Use factual references for documentary/scientific/technical content; disclose reconstructions and uncertainty. Respect asset licenses and privacy. Do not download or execute arbitrary scripts from upstream repositories; get approval before paid APIs or external uploads.
- Review structure before look, look before effects, and actual motion before final export. Never fake results or critic independence.
