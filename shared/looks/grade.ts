// The grade: optional picture adjustments applied once, in the final pass (shared/post/FinalPass.tsx), to the 3D
// picture only. Captions, labels, maps and archive images in HTML are never graded.
//
// The order, fixed and the same for every film:
//   1. the scene, drawn in linear light;            5. tone mapping (the grade's or the canvas's, never both);
//   2. depth of field, if any;                      6. encoding to display sRGB;
//   3. the backdrop behind the scene, if any;       7. contrast, then saturation (display values);
//   4. exposure, then white balance (linear light); 8. vignette, then grain (seeded by frame and pixel).
//
// Defaults change nothing: a grade of {} leaves every colour as it is.
import {hexToLinear, kelvinToLinear, luminance, type Rgb} from './color.ts';

export type ToneMapping = 'none' | 'aces' | 'agx' | 'neutral';

export type Grade = {
  /** Stops: +1 doubles the light, −1 halves it. */
  exposure: number;
  /** Like a camera's white balance: the colour temperature that will look white. Below 6500 K the picture turns cooler, above it warmer. */
  whiteBalance: number;
  /** Tone mapping to fit bright light into the picture; "none" clips. */
  toneMapping: ToneMapping;
  /** Around mid-grey: 1 unchanged, above 1 more contrast. */
  contrast: number;
  /** 0 grey, 1 unchanged, above 1 more colourful. */
  saturation: number;
  /** How much the corners darken, 0–1. */
  vignette: number;
  /** Film grain strength, 0–0.2 (as a fraction of full scale). Different on every frame, the same on every render. */
  grain: number;
};

export const NO_GRADE: Grade = {exposure: 0, whiteBalance: 6500, toneMapping: 'none', contrast: 1, saturation: 1, vignette: 0, grain: 0};

export function checkGrade(g: Grade): string[] {
  const out: string[] = [];
  const range = (what: keyof Grade, lo: number, hi: number) => {
    const v = g[what] as number;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) out.push(`${what} must be from ${lo} to ${hi} (got ${v})`);
  };
  range('exposure', -5, 5);
  range('whiteBalance', 2000, 15000);
  range('contrast', 0.5, 2);
  range('saturation', 0, 2);
  range('vignette', 0, 1);
  range('grain', 0, 0.2);
  if (!['none', 'aces', 'agx', 'neutral'].includes(g.toneMapping)) out.push(`toneMapping must be none, aces, agx or neutral (got "${g.toneMapping}")`);
  return out;
}

/** A vertical gradient behind the scene, top (0) to bottom (1): 1 to 4 colours (#rrggbb), each at a position. */
export type Backdrop = {at: number; color: string}[];

export function checkBackdrop(b: Backdrop): string[] {
  const out: string[] = [];
  if (b.length < 1 || b.length > 4) out.push(`a backdrop has 1 to 4 colours (got ${b.length})`);
  for (const [i, s] of b.entries()) {
    if (!Number.isFinite(s.at) || s.at < 0 || s.at > 1) out.push(`backdrop stop ${i + 1} must be at 0 to 1 (got ${s.at})`);
    if (i > 0 && s.at < (b[i - 1]?.at ?? 0)) out.push('backdrop stops must go from top (0) to bottom (1)');
    try {
      hexToLinear(s.color);
    } catch (e) {
      out.push((e as Error).message);
    }
  }
  return out;
}

/** A grade with defaults filled in, checked. */
export function grade(g: Partial<Grade> = {}): Grade {
  const full = {...NO_GRADE, ...g};
  const problems = checkGrade(full);
  if (problems.length > 0) throw new Error(`grade: ${problems.join('; ')}`);
  return full;
}

/**
 * The channel gains of a white balance: what makes light of `kelvin` neutral (as 6500 K is), scaled to keep the
 * luminance of a grey unchanged. 6500 K gives gains of about 1.
 */
export function whiteBalanceGains(kelvin: number): Rgb {
  const light = kelvinToLinear(kelvin);
  const white = kelvinToLinear(6500);
  const gains = light.map((c, i) => (white[i] ?? 1) / c) as Rgb;
  const y = luminance(gains);
  return gains.map((c) => c / y) as Rgb;
}
