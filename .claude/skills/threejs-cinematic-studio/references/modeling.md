# Procedural modeling and model quality

Choose technique per component and required view, not per object name. Inspect silhouettes and structure first. Work in a consistent unit system and coordinate convention. Build stable semantic groups with named parts and pivots, local transforms, parameters and deterministic seeds. Expose only controls that make sense for the subject.

## Construction choices

- Revolve a measured or designed profile for axisymmetric parts; use enough segments for silhouette at the nearest camera. Keep caps, normals and seam behavior correct.
- Sweep a section along a path for pipes, rails, handles and cables. Use stable transported frames when twist matters; close seams and control radius changes.
- Loft corresponding cross sections for tapered housings, fuselages, organic limbs and asymmetric shapes. Match vertex ordering and avoid self-intersection. Use custom indexed BufferGeometry for irregular structures; preserve winding, UVs and intentional hard edges.
- Extrude actual outlines and cutout shapes for brackets, logos and sections. Add scale-correct bevels and distinct material boundaries. Boolean operations or imported assets are appropriate for complex openings; inspect topology afterward.
- Use real openings and structural thickness for silhouette-critical holes. Use normal/roughness maps or decals for fine non-silhouette detail. Instance repeated hardware when material and shape allow it.
- For complex organic anatomy, sculpted likeness or sophisticated deformation consider existing licensed rigged assets or Blender. Do not spend hours approximating a face with unrelated spheres if the result is visibly wrong.

## Build in passes

1. Establish dimensions, ratios, negative spaces, orientation and functional components. Identify the front and articulation axes. Block out at correct scale.
2. Refine primary shape and transitions. Check profile and off-axis views before detailing. Use connected surfaces where the subject has continuous skin; separate parts where seams and joints are real.
3. Add distinctive secondary features: recesses, vents, fasteners, surface transitions, thickness, seams, apertures, trims, handles. Only add plausible features. No random greebles to simulate complexity.
4. Add tertiary texture and microdetail based on pixel footprint. Check actual close-up distance, not polygon count alone. Tune tessellation and map resolution to visible detail.
5. Define materials and animation pivots, verify part motion and contacts, then inspect in neutral clay and final material views. Ensure geometry is not held together by accidental interpenetration. Intentional overlap (e.g. hidden mounting) is valid when documented.

Check bounding dimensions, finite coordinates, normals, winding, nonzero triangles, z-fighting, gaps, flipped/mirrored transforms, UV seams, support/contact, clipping and relative part size. Verify front/side/back/three-quarter and planned close-up. Export only after the final form and motion are credible. See `techniques/hard-surface.md` or `techniques/organic-rigging.md` for details.
