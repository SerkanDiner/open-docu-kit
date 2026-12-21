# Slice 13: styles, capabilities and proof scenes

This slice covers roadmap items STYLE1–5 and finishes L5 ([roadmap-status.md](roadmap-status.md)). The style index is [styles.md](styles.md).

## What was built

- **STYLE1:** [styles.md](styles.md) maps all 24 style guides of the skill to the kit's pieces. For each it gives what is missing, an honest status and the evidence. It links to the skill's guides rather than copying them, and the kit gained no style setting.
- **STYLE2:** one shared addition, **orthographic views**, in `shared/camera`. A pose with `viewHeight` is orthographic, and `ShotCamera`, paths, checks and `projectToScreen` all handle it. It went into `shared/` because three guides need it (isometric-diorama, architectural, exploded-technical) and the roadmap's L5 asks for it.
  - **Film-owned:** everything else stays in the film: the torch's parts, the Earth's layers, the valley's terrain and strata.
  - **The lab's helpers:** they gained small options of their own, for a dark caption on light pictures (`ink`) and callouts out to the side (`side`, `reach`). They are the lab's, not the kit's.
- **STYLE3/4:** three proof scenes, in the lab's `styles` composition (6 s each). Each one varies construction, composition, camera, light and material response from the others:

| Seconds | Domain | Primary (secondary) guide | Construction | Camera | Light |
|---|---|---|---|---|---|
| 0–6 | technology | exploded-technical | lathed half-shells with flat red cut faces, a coil spring, a parabolic reflector with the bulb at its focus; parts leave in order along the axis and return to their exact places | locked, 60 mm, slightly from above | `studio` rig, light paper ground |
| 6–12 | science | scientific | a sphere with a 90° wedge removed from pole to pole; each layer a half-annulus on the cut faces, at its real radius | 50 mm, a slow 16° arc | `scientific` rig, dark slate backdrop |
| 12–18 | geography | isometric-diorama (low-poly-flat) | a faceted height field, one flat colour per face; cut sides whose strata follow the landform; instanced houses and trees placed by formula | orthographic, isometric, a 20° arc | low warm `daylight` with sky fill, cream backdrop |

With the earlier lab shots, all five primary domains now have an inspected example:
- **technology:** the torch, and the gears;
- **science:** the Earth;
- **history:** the aqueduct, and the amphora (continuity);
- **nature:** the stream, and the focus pull;
- **geography and architecture:** the valley, and the aqueduct.

## Facts drawn, and their sources

- **The Earth's layers:** radii from the Preliminary Reference Earth Model (Dziewonski and Anderson, 1981), rounded:
  - inner core 1,221 km;
  - core–mantle boundary 3,480 km (2,891 km deep);
  - the 660 km discontinuity at 5,711 km;
  - surface 6,371 km.
- **The Earth's crust:** drawn 35 km thick, a continental average. The label gives its real range (5–70 km) and says it is a line at this scale. The colours are conventional, and the caption says so.
- **The torch:** D cells are 34.2 × 61.5 mm and give 1.5 V each; two in series give 3 V. A parabolic reflector sends light from its focus out as a beam, so the bulb sits at the focus. It is a simplified torch of the common type, not any product, and the caption says so.
- **The valley:** an illustrative landscape, and the caption says so. It shows a common pattern, not a law: fields on the floodplain, the town on a terrace above flood level, the bridge where the floodplain narrows. One unit is 100 m and heights are not exaggerated; the 8 m layer of soil and weathered rock on the cut sides is to scale too.

## Checks

| Check | Result |
|---|---|
| Orthographic projection | matches three.js's `OrthographicCamera` exactly, in 16:9 and 9:16, with roll. A point further along the line of sight stays put. Paths ease `viewHeight`; `zoom` and mixed paths are refused (unit test) |
| Existing lab shots | `film` at 2.5, 7.5, 12.5 and 17.2 s, `film-plain` at 4.5 and 14 s, and `continuity` at 2 and 7 s are byte-identical to `main` |
| Repeatability | style frames byte-identical in another render order |
| GPU vs CPU | 51.5 dB (torch), 56.9 dB (Earth), 48.4 dB (valley: many small shadowed instances) |
| Showcase films | untouched; they do not use `shared/camera` |

## The three scenes, inspected

Problems found in the renders and fixed:
- **Torch:** when exploded, one cell stayed inside the barrel and read as "one cell out". Both cells now leave it.
- **Torch:** the bulb was invisible, so its glass is now less transparent.
- **Torch:** two labels overlapped, so one now has a longer leader.
- **Earth:** labels drawn above their points covered each other and the layers. Callouts now go out to the sides, and two labels were shortened so they stay in frame.
- **Valley:** the block sat under the caption, and the bridge could not be seen.
- **Valley:** the cut sides showed 140 m of "soil" under the hills. The strata now follow the landform: bedrock rises into the hills, and river gravel fills the valley floor and thins out under the terrace.

Left as is:
- **The valley's east wall:** it is in shadow, as one side of a lit block is. The strata read on the lit south wall.
- **The torch's lens and the bulb's glass:** they are faint, because glass is drawn as plain transparency. Transmission is not verified (see frosted-glass in styles.md).

## Visual diversity (STYLE5)

This follows the skill's `visual-diversity.md`. Previews inspected:
- the lab's `film` and `continuity` stills;
- `apple-50` at 14 and 45 s;
- `yusuf` at 25 s;
- `starter` at 4 s;
- the new `styles` stills listed above.

| Dimension | Earlier work | New scenes |
|---|---|---|
| Silhouette and construction | gears (extruded), aqueduct (arcade), stream (terrain and water), amphora (lathed model), globes in `yusuf` and `apple-50` | an axial assembly in parts, a sphere with a wedge removed, a square block of land |
| Projection and lens | all perspective, 24–85 mm | a 60 mm locked view, a 50 mm arc, the first orthographic view |
| Camera grammar | static, crane, truck, focus pull, dolly, arc | locked with motion inside the frame (explode and reassemble), a slow arc on a diagram, an orthographic arc |
| Light | `scientific` on dark, low and high `daylight`, `studio` on dark | `studio` on a light ground, `scientific` on slate, warm low `daylight` on cream |
| Palette roles | light captions on dark or mid-toned pictures; no light studio background | two light backgrounds with dark captions; a semantic red for cut faces; layers in conventional temperature colours |
| Surface response | PBR metals, stone, water | painted metal and bare steel; matte diagram fills; flat-shaded facets |

Repeated on purpose:
- **The Earth is a sphere**, as are the globes in the showcase films. It is the right shape for a planet. The cut, the drawing to scale and the labels make it a different picture, a cross-section rather than a map.
- **The shot chrome is the same throughout:** the lab's caption, tag and label style, because it is one test film.

No visual history file was made; the skill makes one optional. The kit computes no similarity score.

## Not done, and why

- **Twelve guides are custom-scene** and have no scene in the repository. The kit has what they need, but their look is unproven, and styles.md does not claim it.
- **Five guides are partial**, for want of:
  - a texture loader for films (photorealistic-pbr, hand-painted, ink-illustration, retro-ps1);
  - bloom (neon-cyberpunk);
  - low-resolution drawing (retro-ps1).
- **One guide is not yet verified:** frosted-glass needs transmission checked against the final pass and the CPU renderer.
- Each missing piece comes with the first film that needs it, not before.
