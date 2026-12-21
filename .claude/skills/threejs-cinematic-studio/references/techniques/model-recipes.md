# Model construction recipes by subject

Use these as starting points for selecting geometry, not fixed model templates. For each subject use real references where appropriate, vary morphology according to the actual subject and inspect silhouette at the intended camera scale. Reuse construction methods rather than finished generic shapes. Dimensions are project units unless tied to measured sources.

| Subject | Primary construction | Identity details | Alternative for demanding hero |
|---|---|---|---|
| Vehicle | Cross-section loft or curved surface patch, wheel arch cutouts, separate chassis | Wheelbase, greenhouse, stance, lamp contours, glazing boundaries, panel gaps | Licensed model or Blender sculpted/retopologized shell |
| Aircraft | Profile loft for fuselage, tapered airfoil sections for wings, separate control surfaces | Wing sweep/dihedral, tail geometry, glazing, nacelles and attachment | Reference-driven asset with articulation |
| Ship | Loft hull stations, deck outline, superstructure, named rig/propeller groups | Bow/stern profiles, waterline, rail scale, deck arrangements | Licensed hull mesh or Blender surface modeling |
| Building | Footprint extrusion, wall sections, openings, roof structure and modular bays | Floor heights, real facade rhythm, door scale, period materials | Survey-based model or verified architectural asset |
| Industrial machine | Component-specific sweeps, extrusions, revolved parts, bores and fasteners | Structural support, actual joints, cable routes, assembly clearances | CAD-derived asset where available; simplify and inspect |
| Tree | Tapered branching sweeps with hierarchical variation, leaf clusters/cards | Species silhouette, branching angle, bark grain, trunk-to-canopy ratio | Licensed botanical mesh or authored Blender tree |
| Terrain | Multi-scale heightfield or custom mesh with coherent drainage | Ridge profile, strata, shoreline, vegetation bands | Licensed elevation data or scanned terrain with provenance |
| Animal | Landmark-driven connected torso and limb sections with rigged joints | Species proportions, jaw/eye positions, posture, paw/hoof anatomy | Licensed rigged animal or Blender sculpt/rig |
| Human | Anatomical landmark blockout, continuous skin and independent clothing layers | Face silhouette, body ratios, hand shapes, garment fit | Licensed rigged character; do not approximate exact likeness with generic blobs |
| Organ or biological structure | Source-validated surface/sections and branching systems | Correct spatial relationships, vessels, tissue boundaries, labels | Validated scientific mesh with permissions and simplification notes |
| Planet | Spherical/ellipsoidal geometry with scale-appropriate terrain/atmosphere | Orientation, actual surface maps, terminator and atmosphere | Licensed scientific imagery and documented reconstruction |
| Consumer device | Profile extrusion/loft, scale-correct edge radii, separate glass/buttons | Accurate bezel, screen, ports, hinges, logo rights | Product CAD or measured mesh |
| Fabric / garment | Surface panels or sculpted draped mesh, layered thickness and seams | Fold direction, tension/contact, weave at target scale | Blender cloth or baked deformation |
| Rock / geological sample | Irregular closed mesh, broad fracture planes, multi-scale displacement | Strata, mineral grain, weathered edges | Scan or geological reference asset |
| Abstract diagram | Shape grammar built from actual data or semantic relations | Scale, labels, visual hierarchy and interaction of parts | Hybrid 2D/3D graphic when clarity improves |

## Example: vehicle body from profiles

1. Extract front/side/top silhouette evidence; define local longitudinal axis, wheel centers and ground height. Use transverse stations along the longitudinal axis; define closed perimeter points consistently ordered and oriented. The stations should describe shoulder, roofline, wheel arch region and taper instead of identical ellipses.
2. Connect neighboring sections with indexed quads triangulated consistently. Handle topology changes at openings separately; do not create degenerate coincident rings. Compute or author normals with intentional creases; map longitudinal UVs by distance. Use true arch cutouts when wheel openings affect silhouette.
3. Add glass as fitted surfaces, wheels with tire profile and hub/spoke details, trim and lighting assemblies as semantic children. Verify wheel clearance, contact patch and steering pivot. Use different materials for painted body, rubber, glazing, lamps and exposed metal.
4. Render side/profile and three-quarter clay before paint. Check wheelbase, stance and roof against reference. Add fine seams only after form passes. Test moving camera and any wheel rotation.

## Example: a machine with visible assembly

1. Establish static frame and moving subassemblies using plausible joints. Draw a simple hierarchy and identify movement axes and stops. Separate exterior shell from functional components; where unknown, avoid inventing internal claims.
2. Use profiles/revolved solids for round parts; actual cutouts, brackets and thickness for structural pieces. Add fasteners at meaningful joins and place hoses with sweeps and supported end attachments.
3. Store rest transforms, define motion in local frames, check clearances across travel, then implement exploded animation from those rest transforms. Test reassembly and projection of callouts at all shot keyframes.
4. Build a material swatch with painted, machined and flexible surfaces. Use contact shadows and broad reflections to reveal form; avoid metallic everything.

## Example: natural landscape

1. Design a topographic profile and focal route; create large terrain shapes first. Add mid-frequency channels/ridges consistent with elevation and slope, then fine surface variations only where visible.
2. Derive vegetation and soil masks from slope, moisture and altitude. Place clusters with seeded variation and exclusion zones; avoid independent random scatter on cliffs or paths. Use species-specific branching/canopy shape, not a universal trunk and sphere.
3. Add background silhouettes and atmospheric separation, check horizon and ground contact. Use instance groups and distance-appropriate detail, with stable transitions. Test travel camera for repeated tiles, floating plants, aliasing and visual scale.

## Selection rule

If the same construction method cannot express a subject's characteristic profile or articulation at the required shot size, change the method rather than layering decorations. A new mesh is not necessarily a better mesh; use proven licensed geometry when it serves the brief and preserves editability requirements. Record the choice and evidence in the asset plan.
