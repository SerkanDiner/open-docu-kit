# Three.js Cinematic Studio

A single portable skill for Claude Code and Codex. English instructions; no runtime dependencies or required network access. The skill selects local Markdown references only when relevant. It is not a video engine, asset pack or plugin installer.

## Install

Extract the ZIP, then from the directory containing `threejs-cinematic-studio/` copy that folder into your chosen project (replace `/path/to/project`). Use both locations if you use both agents. Keep copies synchronized or use local symlinks if your environment supports them. Do not overwrite customized copies without reviewing differences.

```sh
PROJECT=/path/to/project
mkdir -p "$PROJECT/.claude/skills" "$PROJECT/.agents/skills"
cp -R threejs-cinematic-studio "$PROJECT/.claude/skills/"
cp -R threejs-cinematic-studio "$PROJECT/.agents/skills/"
```

For global installation, use `~/.claude/skills/` for Claude Code and `~/.agents/skills/` for Codex. Restart/reload agent discovery if needed. No MCP connection, Blender, WebGPU or Remotion installation is mandatory. Rendering requires the existing project's own renderer/tools; optional techniques may need more.

## Usage

Claude Code: `/threejs-cinematic-studio` followed by a task. Codex: `$threejs-cinematic-studio` in your prompt, or explicitly ask it to read the skill. Automatic activation depends on the host and task match.

Example kickstart (new film):

> Use threejs-cinematic-studio. Inspect this repository and preserve the existing Three.js capture and FFmpeg pipeline. Develop a distinctive, topic-appropriate visual direction for the supplied narration. Choose among different construction/style approaches, read only the relevant guides, and avoid repeating our previous models, camera and materials unless justified. Build a representative hero asset/shot, capture actual previews, inspect multiple views and keyframes, correct observed issues, then integrate the remaining shots. Verify deterministic seeking, visual quality and final encode. Report evidence and any unverified checks. Do not redesign the engine or introduce unrelated dependencies.

Example model revision:

> Use threejs-cinematic-studio. Keep the approved scene, replace only the weak hero model. Study the reference, identify signature shapes and surface details, build in passes, render target and off-axis views, compare and fix. Preserve animation interface and existing style. Run affected tests and report evidence.

Example review only:

> Use threejs-cinematic-studio to inspect the actual rendered frames/video, identify repeated generic models and camera patterns, and return prioritized evidence-based findings. Do not change code yet.

## Structure and validation

`SKILL.md` is the only skill manifest; `references/` contains routed guides and independent style cards; `assets/` contains optional working templates; `scripts/validate_skill.py` checks packaging and local reference integrity with Python 3. No generated video, external models, upstream source snapshots or API credentials are included. The original synthesis and research boundaries are in `references/sources.md`. This package has static structural checks, not live Claude/Codex or video rendering benchmarks.
