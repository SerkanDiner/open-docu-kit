// Compiling a checked project into the timeline the renderer and the assembler use. This is the only place
// where frame positions are computed. Frames are integers; every range is half-open: [startFrame, endFrame).
import type {CompiledTimeline, Problem} from '../../shared/scenes/contract.ts';
import type {Project} from './manifest.ts';
import {problemsError} from './manifest.ts';

export const COMPILER_VERSION = 1;

/**
 * Places the scenes one after another. A scene with a crossfade of k frames starts k frames before the
 * previous one ends, so a 120-frame and a 180-frame scene with a 12-frame crossfade last 288 frames.
 * Throws a ToolError for transitions that do not fit, and for overlays or sounds outside the film.
 */
export function compileTimeline(project: Project, label = 'project.json'): CompiledTimeline {
  const problems: Problem[] = [];
  const scenes: CompiledTimeline['scenes'] = [];
  let end = 0;
  project.scenes.forEach((s, i) => {
    const t = s.transitionFrames;
    const prev = project.scenes[i - 1];
    const next = project.scenes[i + 1];
    if (prev && t >= prev.durationFrames)
      problems.push({
        path: `${label}.scenes[${i}].transition.frames`,
        message: `(${t}) must be shorter than the previous scene (${prev.durationFrames} frames)`,
      });
    if (t >= s.durationFrames)
      problems.push({path: `${label}.scenes[${i}].transition.frames`, message: `(${t}) must be shorter than the scene itself (${s.durationFrames} frames)`});
    if (next && t + next.transitionFrames > s.durationFrames)
      problems.push({
        path: `${label}.scenes[${i}]`,
        message: `its crossfades in (${t}) and out (${next.transitionFrames}) together are longer than the scene (${s.durationFrames} frames)`,
      });
    const startFrame = end - t;
    scenes.push({
      id: s.id,
      type: s.type,
      props: s.props,
      startFrame,
      endFrame: startFrame + s.durationFrames,
      transitionInFrames: t,
      renderScope: s.renderScope,
    });
    end = startFrame + s.durationFrames;
  });
  const totalFrames = end;
  const {fps} = project.video;
  if (totalFrames > 3 * 60 * 60 * fps)
    problems.push({path: `${label}.scenes`, message: `the film would be ${(totalFrames / fps / 60).toFixed(1)} minutes; the limit is 180`});

  const overlays = project.overlays.map((o, i) => {
    const endFrame = o.startFrame + o.durationFrames;
    if (endFrame > totalFrames) problems.push({path: `${label}.overlays[${i}]`, message: `ends at frame ${endFrame}, after the film ends (${totalFrames})`});
    return {id: o.id, type: o.type, props: o.props, startFrame: o.startFrame, endFrame};
  });

  const audio = project.audio.map((a, i) => {
    const p = `${label}.audio[${i}]`;
    if (a.startFrame >= totalFrames) problems.push({path: `${p}.startFrame`, message: `(${a.startFrame}) is not before the end of the film (${totalFrames})`});
    const endFrame = a.durationFrames === null ? totalFrames : a.startFrame + a.durationFrames;
    if (endFrame > totalFrames)
      problems.push({path: `${p}.durationFrames`, message: `the sound would end at frame ${endFrame}, after the film ends (${totalFrames})`});
    if (a.fadeInFrames + a.fadeOutFrames > endFrame - a.startFrame)
      problems.push({
        path: p,
        message: `its fades (${a.fadeInFrames} + ${a.fadeOutFrames} frames) are longer than the sound plays (${endFrame - a.startFrame})`,
      });
    return {
      id: a.id,
      assetId: a.assetId,
      startFrame: a.startFrame,
      endFrame: Math.min(endFrame, totalFrames),
      trimStartFrames: a.trimStartFrames,
      gain: a.gain,
      fadeInFrames: a.fadeInFrames,
      fadeOutFrames: a.fadeOutFrames,
    };
  });

  if (problems.length) throw problemsError(label, problems);
  const images: Record<string, string> = {};
  for (const [id, a] of Object.entries(project.assets)) if (a.kind === 'image') images[id] = a.path.slice('public/'.length);
  return {schemaVersion: 1, id: project.id, ...project.video, totalFrames, theme: project.theme, scenes, overlays, audio, images};
}
