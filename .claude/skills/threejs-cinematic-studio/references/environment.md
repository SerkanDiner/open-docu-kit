# Environment and world design

Start from geographic, architectural or narrative context and scale. Establish horizon, terrain profile, ground materials, access paths, supporting props and foreground/midground/background hierarchy. For factual reconstructions document which buildings, geography and period details are verified. A generic city grid is not evidence of a specific place.

Use coherent noise at multiple world-unit scales: large terrain shapes, medium erosion/strata, small surface detail. Generate normals consistent with displacement; place vegetation by slope, altitude, water, habitat and clustering, not uniform random scatter. Seed placement, use minimum spacing when needed, keep pathways and hero views clear. Vary species/size and use instancing or merged static geometry only when it preserves needed semantics and culling. Use distant silhouettes and simplified LOD, but prevent visible popping across the intended camera path.

Buildings: establish structural grid, entrances, roof logic, story heights, support, windows and material breaks. Repeated modules need meaningful variations and scale anchors. Interiors need plausible furniture placement and light sources. For dioramas design base, terrain edge and composition intentionally. Use decals, texture atlases and local details to convey context without clutter.

Atmospheric perspective should separate distance layers consistently; do not cover all geometry with fog. Align sky, sun, shadow direction and reflections. Test hero contact with terrain, horizon seams, gaps, repeating tiles, floating objects, foliage alpha aliasing and occlusion during motion. Build one representative area before populating the entire world. See `techniques/atmosphere-vfx.md` for special environmental phenomena.
