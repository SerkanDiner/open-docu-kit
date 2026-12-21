# Animation and choreography

Use an explicit timing sheet with frame ranges and easing per action. Establish what moves, why, and what remains stable. In offline video evaluate from frame or absolute time, not accumulated real-time deltas. Keep the timeline seekable; simulations require fixed-step replay, baked caches or deterministic checkpoints (see render guide).

## Motion principles

Anticipation prepares important action; follow-through conveys inertia; overlapping motion adds natural phase differences; arcs describe natural trajectories; spacing establishes acceleration and weight. Use squash/stretch only for deformable or deliberately stylized subjects, keep contact anchored and preserve volume approximately. For rigid mechanisms use constraints, local pivots, stops and monotone trajectories when needed. Springs should settle on purpose, not oscillate on every move. Linear motion is appropriate for constant-speed devices, not necessarily character gestures.

Design poses at meaningful contacts, lift, peak, release and settle. Use IK or authored joint transforms as suitable; check feet and hand grip across frames. Parent attachments deliberately and avoid double transforms. Use quaternion interpolation for orientations; unwrap angular tracks if needed. Mix clips or morphs with explicit weights, root-motion ownership and reset behavior; confirm seek independence in existing animation system.

## Motion graphics and pacing

Stagger dependent elements in semantic order, not random offsets. Keep a readable primary action, supportive secondary motion and quiet areas. Guide viewer attention through position, contrast and timing rather than simultaneous motion everywhere. Choose easing by cause: constant velocity, acceleration, settle, snap or overshoot. Avoid a universal bounce preset. For loops ensure phase and velocity continuity unless a hard cut is intended. For stop-motion quantize selected subject motion, keep camera continuous only if style calls for it, and use stable per-frame noise.

Review key poses, contact points, silhouettes, motion at real speed, abrupt velocity jumps, sliding, jitter, clipping, loop seam and audio alignment. A still cannot verify animation quality. Record what was actually played back.
