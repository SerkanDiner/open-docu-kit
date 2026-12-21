// Surface materials as physically plausible starting points for meshStandardMaterial: base colour, roughness and
// metalness. A surface is either a metal (metalness 1; the base colour is its reflectance) or not (metalness 0; the
// base colour is its albedo). Values in between describe nothing real except a dusty or patchy metal, so they are
// refused here. No preset is plain plastic: documentary subjects are stone, wood, earth, metal and water.
//
// The metals' colours are their reflectance at normal incidence (F0) in linear sRGB, as tabulated in Real-Time
// Rendering (4th ed., table 9.2), converted to display hex. The other colours are typical albedos, kept inside the
// range real surfaces have (about 2 % for charcoal to 90 % for fresh snow).
import {hexToLinear, linearToHex, luminance} from './color.ts';

export type Material = {color: string; roughness: number; metalness: 0 | 1};

export const MATERIALS = {
  // Metals: base colour = reflectance.
  // Steel is mostly iron and the table lists no steel: machined steel uses iron's reflectance, less rough.
  steel: {color: linearToHex([0.562, 0.565, 0.578]), roughness: 0.32, metalness: 1},
  iron: {color: linearToHex([0.562, 0.565, 0.578]), roughness: 0.55, metalness: 1},
  aluminium: {color: linearToHex([0.913, 0.922, 0.924]), roughness: 0.35, metalness: 1},
  brass: {color: linearToHex([0.91, 0.778, 0.423]), roughness: 0.3, metalness: 1},
  copper: {color: linearToHex([0.955, 0.638, 0.538]), roughness: 0.3, metalness: 1},
  gold: {color: linearToHex([1.0, 0.782, 0.344]), roughness: 0.2, metalness: 1},
  // Stone, earth and building materials.
  limestone: {color: '#c9b994', roughness: 0.85, metalness: 0},
  sandstone: {color: '#b98f62', roughness: 0.9, metalness: 0},
  granite: {color: '#8c8682', roughness: 0.6, metalness: 0},
  'river-stone': {color: '#77726a', roughness: 0.75, metalness: 0},
  brick: {color: '#9a5a45', roughness: 0.9, metalness: 0},
  concrete: {color: '#9d9a93', roughness: 0.9, metalness: 0},
  soil: {color: '#5a4a36', roughness: 0.95, metalness: 0},
  'wet-soil': {color: '#3d3428', roughness: 0.55, metalness: 0},
  // Living things and organic materials.
  grass: {color: '#5d6e34', roughness: 0.95, metalness: 0},
  foliage: {color: '#4a5a2a', roughness: 0.8, metalness: 0},
  bark: {color: '#5b4a3a', roughness: 0.95, metalness: 0},
  oak: {color: '#8c6b45', roughness: 0.7, metalness: 0},
  'dry-leaf': {color: '#b5652a', roughness: 0.75, metalness: 0},
  paper: {color: '#e6dfcc', roughness: 0.9, metalness: 0},
  // Coatings over metal: paint is not a metal, whatever is under it.
  'painted-metal': {color: '#5f666e', roughness: 0.45, metalness: 0},
  'machine-paint': {color: '#3f5f4f', roughness: 0.4, metalness: 0},
  // Water's surface: a dark dielectric with a sharp reflection; transparency and depth are the scene's choice.
  water: {color: '#1f3a38', roughness: 0.06, metalness: 0},
} as const satisfies Record<string, Material>;

export type MaterialName = keyof typeof MATERIALS;

/** Problems with a material, empty when it is plausible. */
export function checkMaterial(m: {color: string; roughness: number; metalness: number}): string[] {
  const out: string[] = [];
  let rgb: [number, number, number];
  try {
    rgb = hexToLinear(m.color);
  } catch (e) {
    return [(e as Error).message];
  }
  if (!Number.isFinite(m.roughness) || m.roughness < 0.02 || m.roughness > 1) out.push(`roughness must be from 0.02 to 1 (got ${m.roughness})`);
  if (m.metalness !== 0 && m.metalness !== 1)
    out.push(`metalness must be 0 (not a metal) or 1 (a metal); in between describes no real surface (got ${m.metalness})`);
  const y = luminance(rgb);
  if (m.metalness === 1 && y < 0.45) out.push(`a metal reflects at least about half the light; this colour reflects ${(y * 100).toFixed(0)} %`);
  if (m.metalness === 0 && (y < 0.015 || y > 0.9))
    out.push(`a surface reflects between about 2 % (charcoal) and 90 % (fresh snow) of the light; this colour reflects ${(y * 100).toFixed(1)} %`);
  return out;
}

/** The props for meshStandardMaterial: a named material with overrides, checked. */
export function material(name: MaterialName, overrides: Partial<Material> = {}): Material {
  const base = MATERIALS[name];
  if (!base) throw new Error(`unknown material "${name}"; use one of ${Object.keys(MATERIALS).join(', ')}`);
  const m: Material = {...base, ...overrides};
  const problems = checkMaterial(m);
  if (problems.length > 0) throw new Error(`material "${name}": ${problems.join('; ')}`);
  return m;
}
