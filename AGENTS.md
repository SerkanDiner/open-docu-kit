# For AI coding agents

Read `docs/RECIPE.md` first. Copy `films/starter` for a new film; do not edit the showcase films unless asked.

Working order: sources → script → narration with word times → shot list (one picture per sentence) → scenes → stills → render in pieces → assemble → contact sheet.

- Show the user the script and shot list before you build.
- State the cost and wait for a yes before any paid step.
- Never publish, schedule or upload without a yes for that exact version.
- Look at stills yourself (`npm run render -- FILM still COMP SECONDS…`) before a long render.
- Frames must be repeatable: no `Math.random()`, no clock, no `useFrame`.
- Full renders take about a second per frame on two cores. Run them in the background, in pieces.
- Note the source, maker and licence of every picture, clip and sound.
- Do not commit stock clips, narration, model files or `.env`.
- You cannot hear the result. Say so, and name the seconds the user should listen to.
