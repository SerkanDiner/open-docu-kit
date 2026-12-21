// Lighting setups named by situation, as data. Lighting.tsx turns one into three.js lights. A scene can override
// any value, or ignore these and place its own lights: they are a starting point, not a rule.
//
// Every light has a colour temperature, not a hex colour, so a rig's lights agree with each other and with the
// grade's white balance. Intensities are three.js's (physically based light units since r155), tuned for the
// lab's scenes rendered without tone mapping, so a rig keeps a mid-grey surface in the middle of the range.
import {kelvinToLinear, type Rgb} from './color.ts';

/** A light from a direction, like the sun: elevation above the horizon and azimuth, in degrees. */
export type DirectionalLight = {
  kelvin: number;
  intensity: number;
  /** Degrees above the horizon, 0–90. */
  elevation: number;
  /** Degrees around the vertical axis, measured from +z (the usual camera side) towards +x. */
  azimuth: number;
  castShadow: boolean;
  /** Blur radius of the shadow's edge, in shadow-map texels (three's PCF soft shadows). */
  shadowSoftness: number;
};

/** Light from the whole sky and its bounce from the ground (a hemisphere light). */
export type SkyLight = {kelvin: number; groundColor: string; intensity: number};

/** Reflections for shiny surfaces: none, three's procedural room, or a sky gradient built from the rig's sky. */
export type Environment = 'none' | 'room' | 'sky';

export type Rig = {
  key: DirectionalLight | null;
  /** A second, weaker directional light, opposite the key or behind the subject. */
  fill: DirectionalLight | null;
  sky: SkyLight | null;
  environment: Environment;
  environmentIntensity: number;
};

const sun = (o: Partial<DirectionalLight> & Pick<DirectionalLight, 'kelvin' | 'intensity' | 'elevation' | 'azimuth'>): DirectionalLight => ({
  castShadow: true,
  shadowSoftness: 1,
  ...o,
});

/** The setups. Product studio is last: documentary subjects are lit by their place first. */
export const RIGS = {
  /** Clear day, sun high to the side: hard shadows, a blue sky fill, warm bounce from the ground. */
  daylight: {
    key: sun({kelvin: 5200, intensity: 2.6, elevation: 40, azimuth: 45}),
    fill: null,
    sky: {kelvin: 10000, groundColor: '#6b5b3e', intensity: 0.9},
    environment: 'sky',
    environmentIntensity: 0.35,
  },
  /** Cloud cover: the sky is the main light, shadows are soft and faint, colours are cooler and flatter. */
  overcast: {
    key: sun({kelvin: 6500, intensity: 0.9, elevation: 60, azimuth: 20, shadowSoftness: 6}),
    fill: null,
    sky: {kelvin: 7000, groundColor: '#4b4a3c', intensity: 1.9},
    environment: 'sky',
    environmentIntensity: 0.6,
  },
  /** A room lit by warm lamps, with weak daylight from a window. */
  interior: {
    key: sun({kelvin: 3000, intensity: 2.2, elevation: 35, azimuth: -40, shadowSoftness: 3}),
    fill: sun({kelvin: 6500, intensity: 0.45, elevation: 15, azimuth: 120, castShadow: false}),
    sky: {kelvin: 3600, groundColor: '#3a3028', intensity: 0.35},
    environment: 'room',
    environmentIntensity: 0.25,
  },
  /** Moonlight: dim and cool, by film convention (the moon itself is about 4100 K); shapes, not detail. */
  night: {
    key: sun({kelvin: 8500, intensity: 0.5, elevation: 30, azimuth: -60, shadowSoftness: 2}),
    fill: null,
    sky: {kelvin: 14000, groundColor: '#0d0f14', intensity: 0.18},
    environment: 'none',
    environmentIntensity: 0,
  },
  /** Neutral and even, for explanation: soft key, generous fill, neutral reflections so metals read. */
  scientific: {
    key: sun({kelvin: 6000, intensity: 2.1, elevation: 50, azimuth: 30, shadowSoftness: 4}),
    fill: sun({kelvin: 6500, intensity: 0.8, elevation: 20, azimuth: -120, castShadow: false}),
    sky: {kelvin: 6500, groundColor: '#3c3c3c', intensity: 0.8},
    environment: 'room',
    environmentIntensity: 0.6,
  },
  /** Product studio: key, rim light from behind, little ambient. */
  studio: {
    key: sun({kelvin: 5600, intensity: 2.5, elevation: 35, azimuth: 40, shadowSoftness: 4}),
    fill: sun({kelvin: 5600, intensity: 1.6, elevation: 25, azimuth: 200, castShadow: false}),
    sky: {kelvin: 6500, groundColor: '#202020', intensity: 0.35},
    environment: 'room',
    environmentIntensity: 0.8,
  },
} as const satisfies Record<string, Rig>;

export type RigName = keyof typeof RIGS;

export type RigOverrides = {
  key?: Partial<DirectionalLight> | null;
  fill?: Partial<DirectionalLight> | null;
  sky?: Partial<SkyLight> | null;
  environment?: Environment;
  environmentIntensity?: number;
};

const merge = <T extends object>(base: T | null, o: Partial<T> | null | undefined): T | null => {
  if (o === null) return null;
  if (o === undefined) return base;
  if (base === null) throw new Error('cannot override a light the rig does not have; give the whole light in your own scene');
  return {...base, ...o};
};

/** A rig with overrides; `null` removes a light. Checked: a wrong value throws with the reason. */
export function rig(name: RigName, overrides: RigOverrides = {}): Rig {
  const base: Rig = RIGS[name];
  if (!base) throw new Error(`unknown lighting rig "${name}"; use one of ${Object.keys(RIGS).join(', ')}`);
  const out: Rig = {
    key: merge(base.key, overrides.key),
    fill: merge(base.fill, overrides.fill),
    sky: merge(base.sky, overrides.sky),
    environment: overrides.environment ?? base.environment,
    environmentIntensity: overrides.environmentIntensity ?? base.environmentIntensity,
  };
  const problems = checkRig(out);
  if (problems.length > 0) throw new Error(`lighting rig "${name}": ${problems.join('; ')}`);
  return out;
}

export function checkRig(r: Rig): string[] {
  const out: string[] = [];
  const range = (what: string, v: number, lo: number, hi: number) => {
    if (!Number.isFinite(v) || v < lo || v > hi) out.push(`${what} must be from ${lo} to ${hi} (got ${v})`);
  };
  for (const [what, l] of [
    ['key', r.key],
    ['fill', r.fill],
  ] as const) {
    if (!l) continue;
    range(`${what}.kelvin`, l.kelvin, 1667, 25000);
    range(`${what}.intensity`, l.intensity, 0, 50);
    range(`${what}.elevation`, l.elevation, -90, 90);
    range(`${what}.azimuth`, l.azimuth, -360, 360);
    range(`${what}.shadowSoftness`, l.shadowSoftness, 0, 20);
  }
  if (r.sky) {
    range('sky.kelvin', r.sky.kelvin, 1667, 25000);
    range('sky.intensity', r.sky.intensity, 0, 50);
    if (!/^#[0-9a-f]{6}$/i.test(r.sky.groundColor)) out.push(`sky.groundColor must be #rrggbb (got "${r.sky.groundColor}")`);
  }
  if (!['none', 'room', 'sky'].includes(r.environment)) out.push(`environment must be none, room or sky (got "${r.environment}")`);
  range('environmentIntensity', r.environmentIntensity, 0, 10);
  if (r.environment === 'sky' && !r.sky) out.push('a sky environment needs the sky light it is built from');
  return out;
}

/** The unit vector pointing from the scene towards a light at this elevation and azimuth (degrees). */
export function lightDirection(elevation: number, azimuth: number): [number, number, number] {
  const e = (elevation * Math.PI) / 180;
  const a = (azimuth * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
}

/** A light's colour (linear RGB, largest channel 1) from its colour temperature. */
export const lightColor = (kelvin: number): Rgb => kelvinToLinear(kelvin);
