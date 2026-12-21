# Reference-to-3D workflow

Use for an image, real product, vehicle, animal, architecture or recognizable object. A single image cannot establish hidden geometry. Treat unknown views as hypotheses, not measured truth. Obtain additional licensed views when available; otherwise state assumptions and keep concealed details conservative.

## Evidence and specification

Inspect supplied image and determine visible camera angle, perspective, occlusion and lens distortion. Identify front/up and any scale anchors. Separate observed geometry from reflections, cast shadows, patterns and background. Build an inventory: feature ID, visible region, shape, relative dimensions, position, material, confidence, implementation (mesh/map/rig), evidence and test view. For complex subjects inspect crops of important regions. Prioritize distinctive silhouettes, negative spaces, edges, characteristic proportions and attachment points. Estimate dimensions relative to a stable anchor, not pixels as physical measurements. If camera cannot be solved, document the approximation.

## Iteration

- Pass A: bounding boxes, silhouette and major volumes, neutral material; match reference viewpoint as closely as practical.
- Pass B: structural geometry, negative spaces, thickness, seams and attachment anchors. Review silhouette/part ratios in the reference view and additional angles.
- Pass C: secondary identifying features and accurate surface assignments. Build geometry for shape; use textures for paint or relief below silhouette resolution.
- Pass D: finish and rigging. If using reference image textures, check license and remove baked lighting where appropriate; use UVs and avoid projection stretching. Do not project a photo onto all sides or hallucinate measured hidden details.
- Pass E: neutral and final lighting, intended shot distance, multiple views and moving joints if applicable.

At each pass save reference/render comparison at matched scale/framing, log missing features, diagnose whether the gap is shape, placement, camera, material or lighting. Use overlays/masks only when alignment is meaningful; do not optimize an image score at the expense of real 3D shape. For nonplanar heroes inspect at least two off-axis views plus the target view; ideally front, sides, rear and three-quarter. Check contacts, disconnected components, penetration, symmetry where applicable, and local feature inventory completion. Correct the largest mismatch and recapture before declaring completion.

Optional segmentation, landmark detection or monocular depth can help if installed and permitted. Depth is relative and estimates can be wrong; validate against image evidence. Do not require external services or paid APIs. If exact identity cannot be verified, label the result approximate. For an upstream scripted pipeline see `sources.md`; this skill does not bundle that tooling.
