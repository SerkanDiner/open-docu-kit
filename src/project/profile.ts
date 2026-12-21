// Output profiles. "final" is the project's declared size and full quality; "draft" is a quicker preview at
// half size. Both keep every scene's frames and the frame rate, so timing is the same. They never share
// cache entries or output files.

export type Profile = {
  name: 'final' | 'draft';
  /** Size factor for rendering (Remotion's scale). */
  scale: number;
  /** Intermediate pieces: ProRes, which codes every frame on its own (see docs/render-workflow.md). */
  proResProfile: 'proxy' | 'standard' | 'hq';
  jpegQuality: number;
  /** The one lossy encode of the film. */
  x264Preset: 'veryfast' | 'medium';
  crf: number;
  /** Added before the output file's extension. */
  suffix: string;
  /** Placeholder assets (marked "placeholder": true) are refused unless allowed. */
  allowPlaceholders: boolean;
};

export const PROFILES: Record<Profile['name'], Profile> = {
  final: {name: 'final', scale: 1, proResProfile: 'hq', jpegQuality: 94, x264Preset: 'medium', crf: 18, suffix: '', allowPlaceholders: false},
  draft: {name: 'draft', scale: 0.5, proResProfile: 'proxy', jpegQuality: 80, x264Preset: 'veryfast', crf: 28, suffix: '.draft', allowPlaceholders: true},
};

/** The part of a profile that changes the pixels of rendered pieces (part of every piece's cache key). */
export const pieceSettings = (p: Profile) => ({scale: p.scale, proResProfile: p.proResProfile, imageFormat: 'jpeg', jpegQuality: p.jpegQuality});

/** The output size of a profile, which must stay even for 4:2:2 and 4:2:0 video. */
export function scaledSize(width: number, height: number, p: Profile): {width: number; height: number} | null {
  const w = width * p.scale;
  const h = height * p.scale;
  return Number.isInteger(w) && Number.isInteger(h) && w % 2 === 0 && h % 2 === 0 ? {width: w, height: h} : null;
}

/** "out/film.mp4" → "out/film.draft.mp4" for the draft profile. */
export const outputFor = (output: string, p: Profile): string => output.replace(/(\.[^./]+)$/, `${p.suffix}$1`);
