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

## Asset Studio and REA

- Prefer the local browser-first workflow in `docs/ASSET-STUDIO.md`; provider APIs are optional.
- Save reference URLs separately from production media. Verify permissions, creator and licence before approving an import; never bulk scrape or bypass provider restrictions.
- Keep downloaded media and private investigation evidence out of Git. Use the catalogue to attach approved files and preserve credits.
- REA is optional; see `integrations/rea/README.md`. Investigate only authorized targets and implement original scenes. Do not assume REA can download assets.
- Run `npm run test:assets` after changes to the asset workflow.

## Production Studio v1.2

- Prefer the deterministic local Music Studio score for original audio; audit licences of any third-party SoundFonts or models.
- Use `npm run blender -- engine preview` before a full example render. Keep generated Blender files, narration and media out of Git.
- Use MLT export for basic visual cuts; retain `edit.json` for the authoritative audio/effects/subtitle mix.
- Read `docs/PRODUCTION-STUDIO.md`. Optional CLI tools must be explicitly installed and reviewed. Run `npm test` before committing changes.
