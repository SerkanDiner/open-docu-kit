# Phase 3 roadmap

This is the engine's performance follow-up to Phase 2.1. The product roadmap, whose Phase 3 is cinematic
capabilities, is [documentary-cinematic-roadmap.md](documentary-cinematic-roadmap.md); where it stands:
[roadmap-status.md](roadmap-status.md).

Proposals only: nothing here is implemented. Each item starts from something measured in Phase 2 or 2.1 and says
what to measure before building it. Where the numbers come from: the JSON demo (13 s, 390 frames) on an
Apple M1 with 8 GB, Node 24, unless noted ([phase-2.1 report](phase-2.1-implementation-report.md),
[platform-support.md](platform-support.md)).

## What the measurements say

| Measured | Value | What it means |
|---|---|---|
| drawing the units, 1080p, cold | CPU 19.5 s, GPU 9.0–11.1 s of a 14–25 s run | drawing is still the largest cost, even on the GPU |
| first unit of a run (GPU) | 120 frames 4.8–5.6 s against 150 frames 3.6–4.5 s for the next | starting the browser and loading the film cost about 2–3 s per run |
| bundling | 1.6–1.8 s on every run that renders anything | paid again for a one-scene edit |
| ProRes 422 HQ units (final) | 60 MB for 13 s: about 4.6 MB/s, 16.6 GB per hour of film | the default 10 GB cache cannot hold a one-hour final film's units |
| x264 `medium` CRF 18 on 1080p | 120 frames in 7.96 s (about 15 frames/s) | the join is 2–4 s for the demo, but for a one-hour film (108,000 frames) about 2 hours |
| VideoToolbox at the same quality | 1.28 s for the same 120 frames (6× faster), 40.7 dB against x264's 41.4 dB | hardware encoding is what makes long finals practical |
| peak memory at concurrency 3 | 1240–1391 MB measured | the planner assumes about 2.25 GB (1.2 GB + 0.35 GB per tab), so it is cautious by about 40 % |
| repeated GPU renders | 67.6 dB apart on average; one frame with 20.3 % of pixels faintly different | the units-against-whole check cannot run on the GPU with the CPU's tolerance |

## Proposals, most useful first

1. **Measure a long film.** All timings above come from a 13-second film. Render a one-hour project (generated
   scenes are enough), draft and final, CPU and GPU, and record where the time goes per stage. Every other
   proposal should be re-ranked against that profile. Nothing else in this list should be built first.

2. **Hardware ProRes for units on macOS.** Remotion supports `hardwareAcceleration` for ProRes through
   VideoToolbox (since 4.0.228). Measure first how much of a unit's time is ProRes encoding rather than drawing
   (Remotion's progress callbacks report frames drawn and frames encoded separately). Unit files would change,
   so the encoder must enter the cache key, as GL does now.

3. **Units that fit the cache.** 16.6 GB per hour of final ProRes HQ exceeds the default cache. Options to compare
   by size, write speed and the join's result (PSNR against HQ): ProRes LT or 422 for final units, a lossless
   H.264/FFV1 intermediate, or a larger default limit with a warning. Measure, then choose.

4. **Faster final joins for long films.** With x264 `medium` at about 15 frames/s, the join dominates any long
   final film on the CPU. Options: encode the film in independent segments in parallel and concatenate, or
   default to a hardware encoder where one passes its test (already the case in `auto`). Measure on the long
   film from item 1; check that segment boundaries are not visible.

5. **Keep the bundle between runs.** The bundle is rebuilt on every run that renders (1.6–1.8 s). Its inputs are
   already fingerprinted for the cache key (the code part); a bundle stored under that fingerprint could be
   reused safely. Small win for each edit-and-render loop; measure how often it applies.

6. **Calibrate the memory model.** Measured peaks are about 40 % below the planner's estimate. Measure
   per-tab memory at 1080p and 4K with real scenes (pictures, overlays) on macOS and Linux, then set the estimate
   from the data, so 8 GB machines can run more tabs safely. Keep the out-of-memory retry.

7. **A GPU tolerance from data.** Render the same film on the GPU 10+ times, on more than one machine, and derive a
   tolerance that passes repeated renders and still fails a one-frame shift (as was done for the CPU). Then the
   smoke test can compare units with the whole film on the GPU too.

8. **Evidence for the other platforms and encoders.** Run Tier 3 (`platforms.yml`) and fix what fails, then a
   Tier 4 run on NVIDIA (NVENC, `angle-egl` on Linux, `angle` on Windows), Intel (QSV/VAAPI) and AMD (AMF/VAAPI)
   hardware. Update [platform-support.md](platform-support.md) from the results only.

9. **A browser that stays open between runs.** Item 1 will show whether the 2–3 s start matters for long films
   (probably not) or only for short edit loops. Only if it matters: a background process that keeps the browser
   open, with its own lifecycle and cleanup.

Not proposed: anything to make renders bit-for-bit repeatable. Chrome's drawing is not, on the CPU or the GPU, and
the engine is built to check results within a measured tolerance instead.
