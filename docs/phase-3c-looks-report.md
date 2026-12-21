# Slice 11: lighting, materials and colour

Roadmap items LOOK1–LOOK5 ([roadmap-status.md](roadmap-status.md)). The guide is [looks.md](looks.md).

## What was built

- **`shared/looks/color.ts`:**
  - colour temperature to linear RGB along the Planckian locus (the Kang et al. 2002 fit);
  - the sRGB transfer function, hex conversion and luminance.
- **`shared/looks/lighting.ts` and `Lighting.tsx`:** six lighting rigs by situation (daylight, overcast, interior, night, scientific, studio). Each has:
  - colour temperatures, directions, shadow softness and reflections;
  - overrides per value, with checked ranges.
- **`shared/looks/materials.ts`:** 23 material presets, checked against what real surfaces do:
  - metalness is 0 or 1;
  - a metal reflects at least about 45 %;
  - any other surface reflects 2–90 %.
- **`shared/looks/grade.ts` and `shared/post/FinalPass.tsx`:** one final pass per scene, in a fixed order:
  1. depth of field;
  2. backdrop;
  3. exposure, then white balance;
  4. tone mapping;
  5. sRGB;
  6. contrast, then saturation;
  7. vignette, then grain.

  The grain comes from an integer hash of the pixel and the frame.
- **`<DepthOfField>`** is now that pass with depth of field only.
- **The cinematic lab:**
  - each beat has a rig, materials and a grade;
  - `film-plain` keeps the film exactly as it was;
  - `rack-sharp` follows the graded look.

## Checks

| Check | Result |
|---|---|
| Unit tests | 240 pass, including: <br>• the black-body colours against the published table (Charity, 2° observer): within 4/255 from 2000 to 10000 K, the measured worst case; <br>• every rig and material valid, rigs that differ where their situations do; <br>• white balance that makes the chosen light neutral and keeps grey's luminance; <br>• backdrop rules |
| `<DepthOfField>` after it became the final pass | focus-pull stills at 15.5, 16.7 and 19 s **byte-identical** to before |
| `film-plain` against `main` | 12 stills across all four beats **byte-identical** to `main` (45586ab) |
| Repeatability | the same graded frames rendered in another order: byte-identical |
| Grain | a static corner of the gears beat changes from one frame to the next (50 dB between neighbouring frames), and is the same on every render |
| Tone mapping owned once | `<FinalPass>` refuses a grade with tone mapping on a canvas that already tone-maps (apple-50 and yusuf do; the lab and the starter are `flat`) |

## Before and after (LOOK5)

Rendered on an Apple M1 at 1920×1080, the same camera, frame and size. Left `film-plain`, right `film`. The stills are not committed (`films/*/stills/` is ignored); re-make them with:

```bash
pnpm render cinematic-lab still film-plain 2.5 9 12.5 19
```

```bash
pnpm render cinematic-lab still film 2.5 9 12.5 19
```

What I saw in the stills:
- **Science (gears, 2.5 s):**
  - Before, the gears were flat painted shapes: an orange driver, a grey driven gear.
  - Now they are brass and machined steel, lit by the scientific rig. Their bevels catch highlights, the reflections in the faces fall off softly, and the shadows on the housing wall are softer.
  - The first try had reflections that were too strong: steel came out almost white and brass pale. I lowered the environment to 0.35 and the exposure to 0.
  - Labels and captions are unchanged: they are HTML over the canvas.
- **History (aqueduct, 9 s):**
  - The low afternoon sun is warmer (4300 K) and the grade is warm (white balance 7000 K, saturation 0.92).
  - The stone stays limestone-coloured, not orange.
  - The river now reflects the sky and reads as water rather than a blue strip.
  - The sky gradient is the pass's backdrop, so it is graded with the scene.
- **Nature (stream, 12.5 s; focus pull, 19 s):**
  - Soft daylight with a cooler sky.
  - The water reflects the sky and comes out blue-grey where it was green. That is a look choice, not a correction: real water mirrors the sky.
  - The focus pull still works under the grade: the near reeds are blurred and the leaf is sharp.
- **No washed-out or double-gamma frames:**
  - Blacks stay dark: the gaps between the gear teeth, the arches' shadow.
  - Highlights do not clip on the brass.
  - The vignette darkens only the corners, and stays away from the captions.

## Cost (LOOK5)

Setup:
- Apple M1, 8 GB, macOS.
- `pnpm render cinematic-lab vid …` at 1920×1080, `film-plain` against `film`, the same frames.
- Runs alternated plain/graded, two pairs each.
- Times are wall-clock for the whole command, including bundling and starting the browser (about 4–5 s).
- The measurement was taken twice: the first set's runs are the first two columns, the second set's the last two.

| Drawing | Frames | Plain (s) | Graded (s) | Plain, 2nd set (s) | Graded, 2nd set (s) |
|---|---|---|---|---|---|
| GPU (ANGLE Metal), gears | 150 | 6.5, 6.4 | 7.8, 8.5 | 7.1, 7.2 | 10.1, 7.7 |
| GPU (ANGLE Metal), stream | 150 | 11.4, 10.8 | 12.4, 12.6 | 8.4, 8.6 | 10.9, 12.6 |
| CPU (SwiftShader), gears | 30 | 12.5, 10.2 | 20.7 (one run failed, see below) | 11.6, 10.1 | 22.2, 27.2 |
| CPU (SwiftShader), stream | 30 | 16.3, 15.7 | 30.6, 28.7 | 19.4, 20.5 | 30.1, 33.2 |

What the numbers say:
- **GPU, the default:** the looks cost about 1–3 s per 150 frames, under 0.02 s a frame. The spread between runs is about as large as the difference.
- **CPU:** they cost about 0.3–0.5 s a frame, roughly doubling the time. The extra comes from the reflections (PMREM, made once per shot), the half-float target with MSAA, and the full-screen pass.
- **The failed run:** one CPU graded run in the first set failed after 3.8 s. I had edited `FinalPass.tsx` while the measurement was running, and that render bundled a half-finished file. After the code was frozen, a lone CPU graded render and every run of the second set succeeded.
- **Possible noise:** during the second set, a `pnpm` call in another worktree relinked `node_modules` with an unchanged lockfile. That may have added noise to one run.

## Not done, and why

- **Texture loading (LOOK3):** waits for the asset registry (slice 12), which tracks files, revisions and licences.
- **HDRI environments:** none is licensed and pinned, and none is needed. The rigs use three's `RoomEnvironment` and a sky dome made from the rig.
- **Bloom and LUTs:** nothing in the lab needs them, so there is no code for them.
- **A preview fallback** (the roadmap's "simpler compatible fallback"): the pass is cheap on the GPU, which is now the default everywhere. On the CPU, a preview can render `film-plain`. Recording the choice in a manifest belongs to the project engine, whose scenes are 2D and use no final pass.
