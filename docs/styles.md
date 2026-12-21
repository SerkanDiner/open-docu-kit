# Styles: what the kit can draw, and what has been shown

The cinematic skill ([`.claude/skills/threejs-cinematic-studio/`](../.claude/skills/threejs-cinematic-studio/SKILL.md)) has 24 style guides. Each one is an artistic contract: how a style builds its geometry, surfaces, light, camera and motion. This page maps each guide to the kit's capabilities and says honestly how far it has been shown.

It does not copy the guides; read the guide itself before using a style. The kit has no style setting: a film builds its look in its own scene code (TSX) from the shared pieces below, so a style that is not listed here needs no change to the kit.

## Status words

- **demonstrated:** a scene in this repository uses the guide, and a real render of it has been inspected. The evidence column says where (composition and seconds).
- **custom-scene:** a film can build it today with three.js and the shared modules; nothing it needs is missing from the kit. No scene shows it yet, so no claim is made about how it looks.
- **partial:** something the guide relies on is missing from the kit. The row says what.
- **not-yet-verified:** it is not yet known whether the kit can draw it correctly.

## The shared pieces

| Piece | What it gives a style |
|---|---|
| `shared/camera/` ([camera.md](camera.md)) | moves by frame, lenses in mm, **orthographic views** (`viewHeight`), depth of field, labels that follow points |
| `shared/looks/` ([looks.md](looks.md)) | six lighting rigs, 23 checked materials, colour maths |
| `shared/post/FinalPass.tsx` | depth of field, backdrop, grade (exposure, white balance, tone mapping, contrast, saturation, vignette, grain) |
| `shared/assets/` ([assets.md](assets.md)) | registered models by id and revision, checked and credited |
| three.js itself | flat shading, vertex colours, `MeshToonMaterial`, instancing, lines and edges, custom shaders, fog |

A film builds the subject itself: its geometry, staging and motion. The labels, captions and shot chrome of the cinematic lab (`films/cinematic-lab/src/lib.tsx`) belong to that film; copy them rather than import them.

## The 24 guides

P0, P1 and P2 are the roadmap's priorities. P0 covers the documentary domains: nature, science, history, geography and technology.

| Guide | Priority and use | Built from | Missing | Status | Evidence |
|---|---|---|---|---|---|
| [scientific](../.claude/skills/threejs-cinematic-studio/references/styles/scientific.md) | P0 structures, processes, science | to-scale geometry, cutaway faces, the `scientific` rig, side callouts | — | **demonstrated** | lab `styles` 6–12 s: Earth's layers to scale |
| [exploded-technical](../.claude/skills/threejs-cinematic-studio/references/styles/exploded-technical.md) | P0 machines, engineering | parts in their own groups, ordered explode and exact reassembly, half-shell cutaway, the `studio` rig | — | **demonstrated** | lab `styles` 0–6 s: a torch |
| [isometric-diorama](../.claude/skills/threejs-cinematic-studio/references/styles/isometric-diorama.md) | P0 spatial explanation, geography | orthographic camera, a cut block with layered sides, instanced details | — | **demonstrated** | lab `styles` 12–18 s: a river valley |
| [low-poly-flat](../.claude/skills/threejs-cinematic-studio/references/styles/low-poly-flat.md) | P0 efficient explainers, landscapes | faceted geometry, one flat colour per face, flat shading | — | **demonstrated** (as a secondary style) | lab `styles` 12–18 s: the valley's terrain, trees and houses |
| [historical-realism](../.claude/skills/threejs-cinematic-studio/references/styles/historical-realism.md) | P0 period reconstruction | period objects, stone and soil materials, natural light, a reconstruction note on screen | photo textures (see photorealistic-pbr) | **demonstrated** | lab `film` 5–10 s: an aqueduct; `continuity` 0–10 s: an amphora excavated, then in a museum |
| [minimal-flat](../.claude/skills/threejs-cinematic-studio/references/styles/minimal-flat.md) | P0 charts, chronology, definitions | 2D React layouts and type over or instead of 3D | — | **demonstrated** (2D) | `apple-50` 45 s: a timeline; the JSON scene types (`title`, `stat`) |
| [photorealistic-pbr](../.claude/skills/threejs-cinematic-studio/references/styles/photorealistic-pbr.md) | P0 nature, technology, history | PBR materials, natural rigs, depth of field, registered models | a texture loader for films, HDR environment images | partial | lab `film` 10–20 s (stream, focus pull): physically based but untextured, so not photographic |
| [architectural](../.claude/skills/threejs-cinematic-studio/references/styles/architectural.md) | P0 buildings, infrastructure | orthographic or perspective views, sections built like the torch's cutaway, labels, real units | — | custom-scene | the aqueduct is a structure, but not shown as a section or plan |
| [hand-painted](../.claude/skills/threejs-cinematic-studio/references/styles/hand-painted.md) | P0 illustrative nature and history | stylised geometry, vertex colours (`tint` in the lab), diffuse light | painted textures (no texture loader for films) | partial | — |
| [ink-illustration](../.claude/skills/threejs-cinematic-studio/references/styles/ink-illustration.md) | P1 editorial history | lines from three's edge geometry, masks, selective motion | paper and ink textures | partial | — |
| [papercraft](../.claude/skills/threejs-cinematic-studio/references/styles/papercraft.md) | P1 layered timelines, education | layered thin meshes, the `paper` material, controlled shadows | — | custom-scene | — |
| [claymation](../.claude/skills/threejs-cinematic-studio/references/styles/claymation.md) | P1 approachable stories | rounded geometry, matte materials, motion stepped by frame (on twos) | — | custom-scene | — |
| [abstract-organic](../.claude/skills/threejs-cinematic-studio/references/styles/abstract-organic.md) | P1 concepts where literal is misleading | custom shaders driven by the frame number, deformed surfaces, labels | — | custom-scene | — |
| [holographic](../.claude/skills/threejs-cinematic-studio/references/styles/holographic.md) | P1 technology overlays | lines and wireframes, additive materials, annotations | bloom (optional in the guide) | custom-scene | — |
| [steampunk-industrial](../.claude/skills/threejs-cinematic-studio/references/styles/steampunk-industrial.md) | P1 historical workshops | the metal materials (brass, copper, iron), interior rig, mechanisms as in the gears shot | — | custom-scene | — |
| [cartoon-bold](../.claude/skills/threejs-cinematic-studio/references/styles/cartoon-bold.md) | P1 accessible education | `MeshToonMaterial`, outlines as an inverted hull, bold silhouettes | — | custom-scene | — |
| [cel-anime](../.claude/skills/threejs-cinematic-studio/references/styles/cel-anime.md) | P1 illustrative sequences | toon shading with a gradient made in code, outlines, graphic staging | — | custom-scene | — |
| [voxel](../.claude/skills/threejs-cinematic-studio/references/styles/voxel.md) | P1 grid and discrete data | instanced boxes on a grid (instancing is shown in the valley) | — | custom-scene | — |
| [retro-ps1](../.claude/skills/threejs-cinematic-studio/references/styles/retro-ps1.md) | P2 computing history | low-poly meshes, vertex snapping in a custom shader | low-resolution textures; drawing at a low resolution and scaling up | partial | — |
| [luxury-product](../.claude/skills/threejs-cinematic-studio/references/styles/luxury-product.md) | P2 product films | the `studio` rig, long lenses, depth of field, reflections from the rig's environment | — | custom-scene | the museum shot (`continuity` 5–10 s) uses the same rig and an 85 mm lens, for an artefact |
| [frosted-glass](../.claude/skills/threejs-cinematic-studio/references/styles/frosted-glass.md) | P2 conceptual products | `MeshPhysicalMaterial` transmission | untested with the final pass's render target and on the CPU | not-yet-verified | — |
| [puffy-bubbly](../.claude/skills/threejs-cinematic-studio/references/styles/puffy-bubbly.md) | P2 mascots, playful explainers | rounded geometry, squash and stretch by frame, soft materials | — | custom-scene | — |
| [neon-cyberpunk](../.claude/skills/threejs-cinematic-studio/references/styles/neon-cyberpunk.md) | P2 motivated night scenes | emissive materials, the `night` rig, fog | bloom | partial | — |
| [dark-fantasy](../.claude/skills/threejs-cinematic-studio/references/styles/dark-fantasy.md) | P2 explicitly fictional stories | fog, the `night` rig, silhouettes, contrast in the grade | — | custom-scene | — |

Counts: 6 demonstrated, 12 custom-scene, 5 partial, 1 not yet verified.

The missing pieces, by how many guides wait on them:
- **A texture loader for films** (4 guides): the registry already checks and credits textures.
- **Bloom** (2 guides; optional in one of them).
- **Low-resolution drawing** (1 guide).
- **Transmission checked against the final pass** (1 guide).

None is built yet: each will come with the first film that needs it.

## Choosing and combining

Follow the skill's [style index](../.claude/skills/threejs-cinematic-studio/references/style-index.md):
- **One primary guide**, and at most one secondary guide with a reason. Say which parts of the picture each one owns. For example, the valley is an isometric diorama in its composition and camera, and low-poly-flat in its surfaces.
- **Keep a film's approved style across its shots.** Change style only where the story turns.
- **An original style** is as welcome as a listed one: write its contract with the skill's `art-direction.md`. Nothing in the kit needs to change.

## Visual diversity

Before a new film, compare it with earlier previews as the skill's `visual-diversity.md` describes. The [slice 13 report](phase-3e-styles-report.md) is a worked example. The kit keeps no visual history and computes no similarity score; a film that wants a history keeps it in its own folder.
