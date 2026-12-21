// Colour helpers for looks: the colour of a light from its colour temperature, sRGB encoding, and luminance.
// Pure functions. Colours are linear-light sRGB (Rec. 709 primaries, D65 white), the working space of three.js;
// hex strings are display sRGB, as CSS and three.js's Color.set read them.

export type Rgb = [number, number, number];

/** Display sRGB (0–1) to linear light, the sRGB transfer function. */
export const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
/** Linear light (0–1) to display sRGB. */
export const linearToSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

/** "#rrggbb" to linear RGB. */
export function hexToLinear(hex: string): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) throw new Error(`a colour must be written #rrggbb (got "${hex}")`);
  const n = Number.parseInt(m[1], 16);
  return [srgbToLinear(((n >> 16) & 255) / 255), srgbToLinear(((n >> 8) & 255) / 255), srgbToLinear((n & 255) / 255)];
}

/** Linear RGB (each 0–1) to "#rrggbb". */
export function linearToHex(rgb: Rgb): string {
  return `#${rgb
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, linearToSrgb(c))) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** Relative luminance of linear Rec. 709 RGB. */
export const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * The colour of a black body at `kelvin` (1667–25000 K) as linear sRGB, scaled so its largest channel is 1. The
 * chromaticity follows the Planckian locus as fitted by Kang et al. (2002); 6500 K is close to, not exactly, D65
 * white, which lies slightly off the locus.
 */
export function kelvinToLinear(kelvin: number): Rgb {
  if (!Number.isFinite(kelvin) || kelvin < 1667 || kelvin > 25000) throw new Error(`colour temperature must be from 1667 to 25000 K (got ${kelvin})`);
  const t = kelvin;
  const x =
    t <= 4000
      ? -0.2661239e9 / t ** 3 - 0.2343589e6 / t ** 2 + 0.8776956e3 / t + 0.17991
      : -3.0258469e9 / t ** 3 + 2.1070379e6 / t ** 2 + 0.2226347e3 / t + 0.24039;
  const y =
    t <= 2222
      ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683
      : t <= 4000
        ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867
        : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483;
  // xyY (Y = 1) to XYZ to linear sRGB (IEC 61966-2-1 matrix, D65).
  const X = x / y;
  const Z = (1 - x - y) / y;
  const rgb: Rgb = [3.2404542 * X - 1.5371385 - 0.4985314 * Z, -0.969266 * X + 1.8760108 + 0.041556 * Z, 0.0556434 * X - 0.2040259 + 1.0572252 * Z];
  const clipped = rgb.map((c) => Math.max(0, c)) as Rgb;
  const max = Math.max(...clipped);
  return clipped.map((c) => c / max) as Rgb;
}
