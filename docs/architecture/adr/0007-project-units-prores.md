# ADR 0007: project units rendered as ProRes from the whole composition

Status: accepted (2026-12-21)

## Context

Phase 2 renders a project film in units so that unchanged units can be reused. Two questions decide whether a film joined from units is the same film as one rendered at once:

1. Does a unit draw the same frames it would draw inside the whole film? Scene components may read their frame, and some may read the whole timeline.
2. Does joining change the frames? Remotion's H.264 output cannot be lossless (it refuses CRF 0), and concatenating H.264 pieces either re-encodes them (a second lossy step) or must cut on keyframes.

## Decision

- **Every unit is rendered from the whole compiled composition** with Remotion's `frameRange`, never from a smaller composition. Each frame is drawn with its true frame number and the full timeline in its props. Splitting therefore cannot change what a frame shows; the planner only has to decide what each unit's pixels depend on (its cache key), and scenes that see the whole film (`timeline-dependent`) are keyed by it.
- **Units are ProRes** (Remotion `codec: 'prores'`; HQ for final, Proxy for draft), which codes every frame on its own. They are joined with FFmpeg's concat demuxer without re-encoding, and the film is encoded once with libx264.
- Sounds are not in the units. They are placed by sample during the one final encode.

## Consequences

- The joined film's decoded frames equal those of the whole composition rendered once with the same settings. This is checked by the smoke test with real Remotion (`tests/smoke/project-whole.ts`) and by the integration tests with a stand-in renderer.
- Units take much more disk than H.264 (ProRes HQ 1080p: about 12–27 MB per second of film). The cache has a size limit and an explicit prune.
- Opening the browser and bundling happen once per render, not once per unit; units are rendered one after another, each with Remotion's own concurrency.
- Final MP4 bytes are not compared across machines: x264 and FFmpeg versions differ. Decoded frames are compared instead: exactly with the stand-in renderer, and within a measured tolerance with Remotion, whose renders are not bit-repeatable even on one machine (`src/ffmpeg/compare.ts`; `docs/phase-2-implementation-report.md`).
