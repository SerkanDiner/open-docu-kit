// Models the kit makes itself, so a film can use a real model file without shipping one: a manifest entry with
// "generator" names one of these, and pnpm run setup writes the file (src/assets/registry.ts). Each is plain math,
// the same bytes on every machine, so the manifest can pin its SHA-256.
import {type GlbPart, writeGlb} from './glb.ts';

/** A smooth curve through control points (centripetal enough for gentle profiles: uniform Catmull-Rom). */
function catmullRom(points: [number, number][], perSegment: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)] as [number, number];
    const p1 = points[i] as [number, number];
    const p2 = points[i + 1] as [number, number];
    const p3 = points[Math.min(points.length - 1, i + 2)] as [number, number];
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const c = (a: number, b: number, d: number, e: number) => 0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t2 + (-a + 3 * b - 3 * d + e) * t3);
      out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(points[points.length - 1] as [number, number]);
  return out;
}

/** A surface of revolution about the y axis from a profile of (radius, height) points, bottom to top. */
function lathe(profile: [number, number][], segments: number): Omit<GlbPart, 'name' | 'material'> {
  const rings = profile.length;
  const positions = new Float32Array(rings * (segments + 1) * 3);
  const normals = new Float32Array(rings * (segments + 1) * 3);
  for (let i = 0; i < rings; i++) {
    const [r, y] = profile[i] as [number, number];
    const prev = profile[Math.max(0, i - 1)] as [number, number];
    const next = profile[Math.min(rings - 1, i + 1)] as [number, number];
    // The profile's outward normal: its tangent turned a quarter, so it points away from the axis on the outside.
    let nr = next[1] - prev[1];
    let ny = -(next[0] - prev[0]);
    const len = Math.hypot(nr, ny) || 1;
    nr /= len;
    ny /= len;
    for (let j = 0; j <= segments; j++) {
      const a = (j / segments) * Math.PI * 2;
      const k = (i * (segments + 1) + j) * 3;
      positions.set([r * Math.cos(a), y, -r * Math.sin(a)], k);
      normals.set([nr * Math.cos(a), ny, -nr * Math.sin(a)], k);
    }
  }
  const indices = new Uint16Array((rings - 1) * segments * 6);
  let n = 0;
  for (let i = 0; i < rings - 1; i++)
    for (let j = 0; j < segments; j++) {
      const a = i * (segments + 1) + j;
      const b = a + segments + 1;
      indices.set([a, a + 1, b, b, a + 1, b + 1], n);
      n += 6;
    }
  return {positions, normals, indices};
}

/** A tube of radius `radius` along a path in the x-y plane, with `sides` around. */
function tube(path: [number, number, number][], radius: number, sides: number): Omit<GlbPart, 'name' | 'material'> {
  const positions = new Float32Array(path.length * (sides + 1) * 3);
  const normals = new Float32Array(path.length * (sides + 1) * 3);
  for (let i = 0; i < path.length; i++) {
    const p = path[i] as [number, number, number];
    const a = path[Math.max(0, i - 1)] as [number, number, number];
    const b = path[Math.min(path.length - 1, i + 1)] as [number, number, number];
    const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const tl = Math.hypot(t[0] as number, t[1] as number, t[2] as number) || 1;
    // The path lies in a plane through the y axis, so that plane's normal is a steady binormal.
    const angle = Math.atan2(-p[2], p[0]);
    const bn = [-Math.sin(angle), 0, -Math.cos(angle)];
    const tn = t.map((v) => v / tl);
    // normal = binormal × tangent
    const nn = [
      (bn[1] as number) * (tn[2] as number) - (bn[2] as number) * (tn[1] as number),
      (bn[2] as number) * (tn[0] as number) - (bn[0] as number) * (tn[2] as number),
      (bn[0] as number) * (tn[1] as number) - (bn[1] as number) * (tn[0] as number),
    ];
    for (let j = 0; j <= sides; j++) {
      const c = Math.cos((j / sides) * Math.PI * 2);
      const s = Math.sin((j / sides) * Math.PI * 2);
      const d = [0, 1, 2].map((k) => (nn[k] as number) * c + (bn[k] as number) * s);
      const k = (i * (sides + 1) + j) * 3;
      positions.set([p[0] + radius * (d[0] as number), p[1] + radius * (d[1] as number), p[2] + radius * (d[2] as number)], k);
      normals.set(d, k);
    }
  }
  const indices = new Uint16Array((path.length - 1) * sides * 6);
  let n = 0;
  for (let i = 0; i < path.length - 1; i++)
    for (let j = 0; j < sides; j++) {
      const a = i * (sides + 1) + j;
      const b = a + sides + 1;
      indices.set([a, b, a + 1, a + 1, b, b + 1], n);
      n += 6;
    }
  return {positions, normals, indices};
}

/** Unglazed fired clay: sRGB #a65a3a as linear RGB. */
const CLAY = {name: 'clay', color: [0.381, 0.102, 0.042] as [number, number, number], roughness: 0.85, metalness: 0 as const};

/**
 * A Roman transport amphora of the Dressel 1 type, simplified: tall body, carinated shoulder, long neck, two handles,
 * a solid spike toe. One unit is one metre; it stands 1.0 m on its toe, the y axis up through its centre.
 */
export function amphora(): Buffer {
  const outline: [number, number][] = [
    [0.0, 0.0],
    [0.028, 0.004],
    [0.032, 0.06],
    [0.03, 0.13],
    [0.07, 0.22],
    [0.125, 0.33],
    [0.15, 0.45],
    [0.152, 0.56],
    [0.142, 0.64],
    [0.105, 0.69],
    [0.058, 0.72],
    [0.05, 0.8],
    [0.05, 0.9],
    [0.066, 0.93],
    [0.066, 0.965],
    [0.042, 0.97],
    [0.038, 0.92],
    [0.0, 0.91],
  ];
  const body = lathe(catmullRom(outline, 6), 48);
  const handle = (side: 1 | -1): [number, number, number][] => {
    // From the neck out and down to the shoulder, a quadratic arc in the plane x-y.
    const from = [0.05, 0.875];
    const via = [0.15, 0.88];
    const to = [0.128, 0.655];
    return Array.from({length: 17}, (_, i) => {
      const t = i / 16;
      const x = (1 - t) ** 2 * (from[0] as number) + 2 * (1 - t) * t * (via[0] as number) + t * t * (to[0] as number);
      const y = (1 - t) ** 2 * (from[1] as number) + 2 * (1 - t) * t * (via[1] as number) + t * t * (to[1] as number);
      return [side * x, y, 0];
    });
  };
  return writeGlb(
    [
      {name: 'body', ...body, material: CLAY},
      {name: 'handle-right', ...tube(handle(1), 0.016, 12), material: CLAY},
      {name: 'handle-left', ...tube(handle(-1), 0.016, 12), material: CLAY},
    ],
    'open-docu-kit models.ts',
  );
}

/** The generators a manifest may name. */
export const MODEL_GENERATORS: Record<string, () => Buffer> = {amphora};
