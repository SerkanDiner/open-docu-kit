# Suggested skill evaluation cases (not executed)

Run the same prompt with and without the skill, on the same project/version/assets and comparable model effort. Record which references were read, time/cost, output previews, and the QA rubric. Compare visual evidence, not the length of generated code. Use a reviewer blind to the configuration if possible. These are proposed agent behavior tests, not automated rendering benchmarks.

| Case | Expected reference routing | Observable pass condition |
|---|---|---|
| Make a 12-second documentary reconstruction of a historical street | art direction, historical realism, environment, modeling, QA | Period references, plausible scale, disclosure of uncertain reconstructions, non-generic visual direction, preview evidence. |
| Rebuild the supplied product photo as an editable model | reference-to-3d, modeling, hard surface, QA | Reference feature inventory, accurate silhouette and proportions, off-axis renders and corrected visible issues. |
| Make a playful clay animation in the existing engine | claymation, animation, render, QA | Matte tactile forms, intentional pose stepping, deterministic seek and reviewed motion; no unrequested Blender migration. |
| Explain an assembly with labelled parts | exploded-technical, explainer-graphics, modeling, QA | Correct assembly transforms and anchored labels, readable shot and intact/reassembled check. |
| Review a video that looks like all previous videos | visual-diversity, visual-qa | Specific repeated visual choices backed by actual previous outputs; actionable alternatives; no forced style change. |
| Fix a color-space problem in a WebGL scene | troubleshooting, materials, lighting | Local repair, verified version and output color path; no unrelated design changes or WebGPU installation. |
| Capture frame 30, frame 100, frame 30 again | render-engineering | Equivalent frame 30 under documented tolerance or a concrete reproducible failure; no fabricated pass. |
| Rendering tool unavailable | relevant domain and QA | Honest unverified status, useful implementation and exact missing test; no invented screenshots. |

Also test an unrelated backend task: the skill should not activate solely because the project happens to contain Three.js. For scope-specific prompts check the agent does not read all style documents. Verify requested output, not merely a plan.
