# Visual quality assurance and critic loop

Use before delivery of any visual output. Separate producer from critic when available. Give a reviewer actual images/video, brief, factual references, output constraints and previous findings, not a persuasive summary from the builder. If no separate critic exists, run self-review and label it. No unseen output can pass visual QA.

## Gates (scale to scope)

G0 Direction: subject, style, shot purpose, constraints and reference provenance. G1 Form: silhouette, scale, characteristic features, contact, topology and off-axis views. G2 Look: material identity, grounding, motivated lighting, composition, readability and post-off baseline. G3 Motion: key poses, timing, contact, camera continuity, transitions, audio sync, loop seam as applicable. G4 Technical: deterministic seek/repeatability, no runtime errors, dimensions/fps/duration, decoding, performance budget, resource cleanup. G5 Delivery: final output reviewed, factual caveats, credits, outstanding issues. A small local patch needs only impacted gates plus regression checks.

Capture evidence: model front/side/rear/three-quarter and hero close-up; film contact sheet across shots, frames immediately before/after cuts, fast action, beginning/middle/end and full-speed playback. Check a representative final-resolution crop and encoded output. Compare reference at aligned view/scale. Use neutral clay, post-off, isolated lights, normal/depth views when debugging. Mark checks not applicable or unmeasured rather than passing them by default. Geometry tests cannot substitute for visual judgment; visual approval cannot substitute for decoding or determinism.

## Rubric

Score each applicable dimension 0–4: 0 missing/broken, 1 major problem, 2 usable but clearly weak, 3 convincing at target scale, 4 exceptional and verified. Dimensions: subject accuracy/identity, geometry/contact, style/variety, materials/lighting, composition/readability, motion/continuity, temporal/technical integrity. Use scores as prioritization, not objective measurements. A critical blocker (wrong subject/fact, missing requested asset, unreadable content, broken render, severe clipping, repeatability failure for deterministic delivery) overrides average. For quality-focused final work aim for all applicable dimensions >=3, no blockers; report exceptions transparently. Do not inflate scores for more polygons or effects.

## Critic prompt

'Inspect the attached render evidence against the brief and references. Identify concrete visible defects with shot/frame/region, severity (blocker/major/minor), likely cause, a targeted fix and verification view. Distinguish observed defects from hypotheses. Evaluate at actual delivery size and motion if available. Check whether the hero remains convincing without effects and whether style choices serve the story. Return accept/revise/unverified, not generic praise.'

Keep a defect ledger with before evidence, fix, after evidence and status. Fix blockers and high-impact defects first; rerender affected frames and adjacent boundaries. Avoid infinite loops: normally 2–3 targeted review rounds before reassessing construction or reporting remaining constraints. Do not sacrifice approved aspects to chase arbitrary scores. Verify fixes independently where possible. Review-only requests return findings without changing files unless asked.
