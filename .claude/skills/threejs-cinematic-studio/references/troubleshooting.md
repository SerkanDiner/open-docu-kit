# Troubleshooting by observable symptom

Reproduce with a minimal representative frame and inspect actual console/GPU errors. Change one owner or variable at a time. Record before/after evidence.

| Symptom | Diagnose / fix |
|---|---|
| Invisible/black mesh | Check load readiness, bounds, frustum, near/far, layer mask, scale, winding, lights, environment, alpha, shader compilation. Isolate known-good unlit material. |
| Washed-out/dark colors | Check map color spaces, tone mapping/output conversion ownership, exposure, ambient intensity and duplicate gamma. |
| Flat plastic look | Inspect silhouette, roughness, environment reflections, bevels and motivated light; don't add bloom first. |
| Floating or detached parts | Inspect world transforms, pivots, bounding boxes, support plane, shadow bias and intentional clearances in neutral view. |
| Z-fighting/shimmer | Remove coplanar duplicates, adjust depth range, inspect texture mipmaps, specular aliasing, thin geometry and shadow stability. |
| Wrong texture or upside down | Inspect UVs, color space, loader flipY convention, normal map orientation and texture transform. |
| Jitter or nondeterminism | Isolate multiple camera writers, wall-clock time, random calls, simulation history, temporal effects and readiness races; test A/B/A frames. |
| Slow headless render | Verify actual GPU, profile capture versus draw/encode time, bound post and shadow passes, resource leaks, concurrency and texture memory. |
| GLB animation wrong | Inspect clips, bone names, bind transforms, scale, root motion, mixer time and action weights in isolation. |
| Transparency artifacts | Inspect sorting, alphaTest/depthWrite, intersecting transparent surfaces and renderer-specific transmission; prefer correct geometry/material strategy. |
| Flickering post/VFX | Inspect temporal history, subpixel movement, random sample seeds, guard bands and reset at cuts. |
| Video duration or sync wrong | Verify frame count and rational fps, input start index, PTS, audio sample count, explicit mux mapping; inspect encoded output. |

Do not add dependencies for a symptom until the underlying cause is understood. Use existing tests and known-good render path. If unavailable, state which diagnostic is missing.
