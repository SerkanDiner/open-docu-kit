# Looks: light, surfaces and colour

Optional tools for how a Three.js scene in a film looks:
- lighting rigs named by situation;
- physically plausible materials;
- a grade applied once, in a fixed order.

All of it is opt-in. A scene that uses none of it draws exactly as before, and a scene can always place its own lights and materials.

| Module | What it gives |
|---|---|
| `shared/looks/color.ts` | colour temperature to RGB, sRGB transfer, luminance |
| `shared/looks/lighting.ts` | the rigs (`RIGS`, `rig(name, overrides)`), checked |
| `shared/looks/Lighting.tsx` | `<Lighting rig={…}>`: lights and reflections in the scene |
| `shared/looks/materials.ts` | the materials (`MATERIALS`, `material(name, overrides)`), checked |
| `shared/looks/grade.ts` | the grade's settings and their order |
| `shared/post/FinalPass.tsx` | `<FinalPass depthOfField grade backdrop>`: the one pass that applies them |

The cinematic lab film (`films/cinematic-lab`) uses all of them. Its `film-plain` composition is the same film without them, for before/after comparisons.

## Who owns each colour transform (LOOK1)

Each step happens in exactly one place. These were read from the installed versions (three 0.187, @react-three/fiber 9.8, @remotion/three 4.0), not assumed.

| Step | Owner | Notes |
|---|---|---|
| Colours given as hex or CSS names | three.js colour management (on by default) | read as display sRGB and converted to linear |
| Colour textures (`map`, `emissiveMap`) | R3F marks them sRGB | 8-bit RGBA only; a texture loaded by hand must set `colorSpace = SRGBColorSpace` itself |
| Data textures (normal, roughness, metalness, AO) | left linear | they must never be marked sRGB |
| Lighting and shading | three.js, in linear light | light colours come from colour temperatures (`kelvinToLinear`) |
| Depth of field, backdrop, exposure, white balance | the final pass | still in linear light |
| Tone mapping | the canvas or the grade, never both | `ThreeCanvas` tone-maps with ACES unless it is `flat`. The lab and the starter are `flat`; apple-50 and yusuf use ACES. `<FinalPass>` refuses a grade with `toneMapping` on a canvas that already tone-maps. |
| Encoding to display sRGB | the renderer's output (`outputColorSpace`), or the final pass when there is one | three.js skips both tone mapping and encoding when it draws into a render target, so the final pass applies them once |
| Contrast, saturation, vignette, grain | the final pass, on display values | |
| Captions, labels, maps, archive images (HTML) | not graded | they sit over the canvas; the grade never touches them, so text stays as designed |

The CSS background behind a canvas is not graded either. Give a graded scene its sky or wall as the final pass's `backdrop`: it is drawn behind the scene and graded with it.

## Lighting rigs (LOOK2)

`rig(name, overrides)` returns a rig. Overrides change single values; `null` removes a light. Every value is range-checked, and a wrong value throws with the reason. `<Lighting rig={…} target shadowExtent shadowMapSize>` places it in the scene.

| Rig | Situation | Key | Sky and fill | Reflections |
|---|---|---|---|---|
| `daylight` | clear day | sun 5200 K, hard shadows | blue sky 10000 K, warm ground bounce | sky gradient |
| `overcast` | cloud cover | weak sun 6500 K, soft faint shadows | the sky is the main light | sky gradient |
| `interior` | lamps, a window | 3000 K lamp | weak 6500 K window fill | three's room |
| `night` | moonlight | dim 8500 K (the film convention; the moon is about 4100 K) | very dim | none |
| `scientific` | explanation | soft, near neutral 6000 K | generous fill | three's room |
| `studio` | products (secondary) | key, rim light | little ambient | three's room |

Notes:
- **Light colour:** from colour temperature, along the Planckian locus (the Kang et al. 2002 fit). The unit test holds it within 4/255 of the published black-body sRGB table at 2000–10000 K.
- **Directions:** elevation and azimuth in degrees. Azimuth 0 is +z, the usual camera side; 90 is +x.
- **Shadows:** `shadowSoftness` is the PCF filter radius in texels. The normal bias is 2.5 shadow-map texels.
- **Reflections:** made once per rig with three's PMREM prefilter, from `RoomEnvironment` (part of three, no asset) or from a dome in the sky's colours. Nothing depends on time.
- **No HDRI files.** The roadmap allows one only when it is licensed and pinned; none is needed yet.
- **Intensities** are three.js light units, tuned for scenes rendered `flat`. A canvas that tone-maps needs its own tuning.

## Materials (LOOK3)

`material(name, overrides)` returns props for `meshStandardMaterial`: `color`, `roughness`, `metalness`. They are checked against what real surfaces do:

- **Metalness is 0 or 1.** Values in between describe no real surface; a painted metal is not a metal.
- **A metal's colour is its reflectance.** Iron, aluminium, brass, copper and gold use the values tabulated in Real-Time Rendering (4th ed., table 9.2). Steel uses iron's, since the table lists no steel. A metal must reflect at least about 45 %.
- **Any other surface reflects 2–90 %** of the light (charcoal to fresh snow).

The presets cover stone, earth, building materials, plants, wood, paper, paints and water. There is no plain-plastic preset. Metals need reflections to read as metal: use a rig with an environment.

Texture loading (normal, roughness and metalness maps) is not here yet. It comes with the asset registry (slice 12), which tracks files, revisions and licences. The colour-space rule above already applies to it.

## The grade (LOOK4)

`<FinalPass grade={…}>` with any of:

| Setting | Range | Default (no change) |
|---|---|---|
| `exposure` | −5 to 5 stops | 0 |
| `whiteBalance` | 2000–15000 K: the temperature that looks white. Below 6500 the picture turns cooler, above it warmer. | 6500 |
| `toneMapping` | `none`, `aces`, `agx`, `neutral` (three's own operators) | `none` |
| `contrast` | 0.5–2, around mid-grey | 1 |
| `saturation` | 0–2 | 1 |
| `vignette` | 0–1 | 0 |
| `grain` | 0–0.2 | 0 |

The order is fixed, and the same for every film:
1. the scene in linear light;
2. depth of field;
3. the backdrop;
4. exposure, then white balance;
5. tone mapping;
6. encoding to sRGB;
7. contrast, then saturation;
8. vignette, then grain.

Notes:
- **Grain** comes from an integer hash (PCG) of the pixel and the frame number. It differs on every frame, is the same on every render, and is the same on every GPU.
- **No bloom, and no LUT.** Nothing in the lab needs them yet, so there is no code for them.
- **One final pass per scene.** `<DepthOfField>` is the final pass with depth of field only. To grade as well, use `<FinalPass depthOfField={…} grade={…}>`.

## Before and after (LOOK5)

[phase-3c-looks-report.md](phase-3c-looks-report.md) has the comparison stills for the three domains (science, history, nature), what changed in each, and the cost on the CPU and the GPU.
