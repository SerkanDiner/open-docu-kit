# Camera, lens and composition

Choose camera to convey information and feeling. In a perspective camera, field of view and camera distance are separate decisions. With a full-frame 36x24 mm assumption and vertical sensor fit, vertical FOV = 2 atan(24/(2*focalLength)) in radians; actual film gate and aspect change the relationship. Prefer project camera APIs and explicit FOV convention. Orthographic cameras preserve parallelism and are ideal for technical diagrams and some dioramas.

## Shot vocabulary

- Establishing wide: spatial relationships and scale; avoid excessive distortion of important objects near edges.
- Medium/action: readable relationships, controlled depth, contact and movement.
- Insert/macro: specific evidence, surface, mechanism or emotion; enough depth of field to understand it.
- Dolly/push: changing perspective toward a motivated detail; zoom changes framing without moving position.
- Truck/parallax: reveal layers or compare objects; foreground must serve the story.
- Locked camera: diagrams, comparison, emotional stillness, precise product movement.
- Orbit: justified for spatial inspection, not a universal introduction. Arc should reveal a new form or face.
- Follow/POV: maintain readable orientation and stable target framing; design head motion from intent, avoid uncontrolled shake.

Use shot-specific paths, target anchors and eased timing. Interpolate orientation with quaternions or a stable look-at strategy; avoid singularities near up vector. One system owns the camera transform. Test near/far planes, collisions, perspective distortion, occlusion and focus throughout the shot. Do not update camera with wall-clock smoothing during offline capture. Use world-space trajectories or explicit deterministic frame evaluation.

## Composition and transitions

Place focal subject by visual weight, leading lines and negative space; rule of thirds is a tool, not a mandate. Compose for target aspect ratio and overlay safe areas; check vertical crops separately rather than blindly cropping widescreen. Use foreground/middle/background layers only where meaningful. Maintain screen direction and match scale or motion across cuts when continuity matters. Use a clear hold before/after a reveal. Avoid repeated orbit-zoom-dissolve patterns. Inspect frames at beginning/middle/end and fast movement at actual speed.
