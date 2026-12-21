# Materials, textures and surface identity

Design a material library by physical or stylized role: substrate, finish, roughness variation, color, wear, thickness and edge behavior. A matte painted housing is not bare metal; rubber differs from glossy plastic; polished stone differs from frosted glass. Assign per-part properties and avoid the same roughness on everything.

## PBR starting points (artistic ranges, not measured constants)

- Painted plastic: metalness 0, roughness roughly 0.3–0.7; use subtle molded texture and edge highlights.
- Bare metal: metalness near 1, roughness roughly 0.15–0.55 by finish; reflections need a coherent environment. Paint/oxide layers are not metallic by default.
- Rubber: metalness 0, roughness roughly 0.65–0.95. Glass: use supported physical transmission, IOR and thickness where needed; test sorting and refraction limitations. An opaque surrogate may be better at a distance.
- Ceramic/wood/fabric: metalness 0; roughness and normal detail at physically plausible scale. Use UV grain direction or triplanar mapping as suited to geometry.

For installed Three.js verify color space and API. Typical color/albedo and emissive image maps are sRGB; roughness, metalness, normal and AO maps are data (no color space conversion). Preserve correct glTF imports; do not double-convert. Generate mipmaps/filtering where appropriate; inspect moire and distant shimmering. Use environment maps with correct projection and filtering for roughness-dependent reflection.

## Detail and wear

Use spatially coherent masks: edges exposed to contact, dirt in recesses, gravity-dependent drips, wetness on horizontal catchments, grain direction aligned to material. Layer macro color variation, medium pattern and micro roughness separately. Avoid uniform noise, fake scratches on every object, heavy grunge by default and oversized texture scales. Displacement or actual geometry is for silhouette/large relief; normal/bump for fine relief. Use UV seams in natural part boundaries and test mirrored normals.

## Validation

Render material swatches under neutral light, then under production light. Inspect highlights, dark regions, edges and grazing angles. Turn off bloom and grading to verify color and surface cues. Keep opacity/transmission and sorting tests for overlapping layers. Share immutable material instances where appropriate; clone for per-object edits and dispose only owned GPU resources. Prefer native material features before custom shaders. See `techniques/shaders-and-fields.md` for custom effects.
