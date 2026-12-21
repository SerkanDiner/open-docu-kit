# For AI coding agents

Read `docs/RECIPE.md` first. Copy `films/starter` for a new film; do not edit the showcase films unless asked.

Working order: sources → script → narration with word times → shot list (one picture per sentence) → scenes → stills → render in pieces → assemble → contact sheet.

With a paid narrator, the voice can come last instead: sources → script and shot list with seconds → picture references → world → one file per shot → music → assembly → voice placed into the shots → subtitles. The author approves each stage before the next. See `docs/STAGES.md` and `films/apollo8`.

- Show the user the script and shot list before you build.
- State the cost and wait for a yes before any paid step.
- Never publish, schedule or upload without a yes for that exact version.
- Look at stills yourself (`pnpm render FILM still COMP SECONDS…`) before a long render.
- Frames must be repeatable: no `Math.random()`, no clock, no `useFrame` (the one exception is `shared/post/FinalPass.tsx`, behind `<DepthOfField>` and the grade, which uses it only to draw the frame, never to animate).
- Full renders take about a second per frame on two cores. Run them in the background, in pieces.
- Note the source, maker and licence of every picture, clip and sound.
- Do not commit stock clips, narration, model files or `.env`.
- You cannot hear the result. Say so, and name the seconds the user should listen to.
- For a final export, render with `--strict-assets` so placeholder photos are refused.
- For 3D models, cameras, lighting and visual review in Three.js scenes, use the skill in `.claude/skills/threejs-cinematic-studio/` (start with its `SKILL.md`). It guides the look of a film; it does not change the engine. For camera moves and lenses use `shared/camera/` ([docs/camera.md](docs/camera.md)) rather than easing a camera by hand. Which of the skill's style guides the kit has shown, and how to build each one: [docs/styles.md](docs/styles.md).
- A film can also be declared in JSON ([docs/project-manifest.md](docs/project-manifest.md)) and rendered with `pnpm project render FILE --profile draft`, then without `--profile` for the final. Check it first with `pnpm project validate` and `pnpm project plan`; only changed units are rendered again. Do not convert code-first films to JSON unless asked.

## Changing the tooling (`src/`, `scripts/`, `shared/`, `tests/`)

- Use pnpm (the version pinned in `package.json`), never npm or yarn: `pnpm install`, never a new `package-lock.json`. The kit's doctor is `pnpm run doctor`; `pnpm doctor` is pnpm's own.
- Keep the module boundaries in `docs/architecture/ARCHITECTURE.md`: `core` imports nothing, Remotion stays in `src/renderer`, only `src/config` and `src/cli` read `process.env`, nothing imports `src/cli`. `tests/unit/architecture.test.ts` enforces this; extend its table when a module is really added, do not loosen it to make a change fit.
- No empty modules, placeholder interfaces or frameworks for features that do not exist yet. No new runtime dependency without a reason written in the pull request.
- Refactor in small steps behind tests; keep the command names, arguments, messages' meaning and output files the same.
- Do not edit the showcase films for tooling changes. If a change to `shared/` is unavoidable, check that their stills do not change.
- Run `pnpm check` (Biome, types, unit tests) and, with FFmpeg installed, `pnpm test:integration`; for rendering changes also `pnpm test:smoke`. See `CONTRIBUTING.md`. Do not weaken a check or a test to make it pass.
- Branches and pull requests: before opening a pull request, and again before merging it, rebase the branch onto the latest `main` (`git fetch origin && git rebase origin/main`); never merge `main` into a branch. Merge pull requests with a squash merge only (`gh pr merge N --squash`), one commit on `main` per pull request. Push a rebased branch with `git push --force-with-lease`, never a plain `--force`.
- Performance claims need measurements made before and after under the same conditions (`docs/architecture/IMPLEMENTATION_REPORT.md` shows how). Do not change quality, frame rate, resolution or concurrency to get a better number.
