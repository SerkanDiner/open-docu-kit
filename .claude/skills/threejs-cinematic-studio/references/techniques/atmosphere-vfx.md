# Atmosphere, water, weather and VFX

Use this only if the story needs the phenomenon. Decide its physical or artistic cause, world scale, motion, light interaction and silhouette. Begin with a cheap effect and escalate complexity only when the intended frame proves it insufficient. Do not use particle effects as filler.

| Phenomenon | Practical approach and diagnostics |
|---|---|
| Fog/haze | Depth-dependent aerial perspective, world height/density when needed. Match light and sky; check foreground contrast and horizon. |
| Clouds | Layered billboards/sky textures for distant shots; bounded raymarch for hero volumes if supported. Coherent density, lighting, self-shadow and motion; check temporal flicker and clipping. |
| Water | Shared wave displacement and normal field, Fresnel and depth-dependent absorption, reflections/refraction within renderer limits. For shore add depth/slope-driven foam and wetness. Check horizon aliasing, seams and underwater transition. |
| Rain/snow | Seeded paths and speed, wind, accumulation on plausible surfaces, puddle ripples and changed roughness. Distinguish falling from accumulated material. |
| Fire/smoke/steam | Animated volume or particle fields, buoyancy and source position, correlated motion, density falloff, appropriate emission; separate emissive core from smoke. |
| Space | Scale-aware lighting, consistent apparent size, orbital trajectories when factual, physically motivated atmosphere/glow; label illustrative effects. |
| Energy/magic | Design source, direction, readable silhouette, controlled HDR hierarchy, anticipation/impact/decay. |

Use native shader/material methods for the installed renderer. For expensive raymarch effects limit volume bounds, sample count and render scale, apply a stable noise strategy and test disocclusion/camera cuts. WebGPU compute/TSL features are not automatically WebGL compatible. For WebGL prefer compatible GLSL, analytic fields, instancing or pre-baked assets. Keep effects deterministic across seeks and shutter samples. Verify ungraded/isolated effect, camera extremes and motion; compare with effect off to ensure it adds meaning. Do not silently claim physically accurate simulation from artistic approximations.
