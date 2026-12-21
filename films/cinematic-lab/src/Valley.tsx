// Geography, in the isometric-diorama style with low-poly-flat as its secondary (skill guides styles/isometric-diorama.md
// and styles/low-poly-flat.md): a square of river valley 1 km across, cut out like a museum block so its layers show
// at the edges. Faceted terrain in flat colours, an orthographic camera (no perspective, so sizes compare anywhere in
// the picture) arcing slowly. It explains a common pattern of settlement: fields on the floodplain, the town on a
// terrace above flood level, the bridge where the floodplain is narrowest. An illustrative landscape, not a real place.
// One scene unit is 100 m; heights are not exaggerated. Every placement comes from a fixed formula, not chance.
import type React from 'react';
import {useLayoutEffect, useMemo, useRef} from 'react';
import {AbsoluteFill} from 'remotion';
import * as THREE from 'three';
import type {CameraMove, Vec3} from '../../../shared/camera/camera.ts';
import {ShotCamera} from '../../../shared/camera/Camera.tsx';
import {rig} from '../../../shared/looks/lighting.ts';
import {Lighting} from '../../../shared/looks/Lighting.tsx';
import {FinalPass} from '../../../shared/post/FinalPass.tsx';
import {Caption, Fade, Label, Stage, Tag} from './lib.tsx';

const HALF = 5; // the block is 10 × 10 units: 1 km
const BASE = -1; // its bottom, 100 m below the water
const BRIDGE_Z = -1.2;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** A fixed pseudo-random number in [0, 1) for an integer, so placements repeat exactly on every render. */
const hash = (n: number) => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};

/** The river's centre line, x as a function of z: a gentle meander. */
const river = (z: number) => 0.9 * Math.sin(0.55 * z + 0.4);
/** Half the floodplain's width: 150 m, narrowing to 65 m at the crossing. */
const floodplain = (z: number) => 1.5 - 0.85 * Math.exp(-((z - BRIDGE_Z) ** 2) / 1.5);

/** Ground height at (x, z), in units: channel −0.1, floodplain 0.07, terrace 0.52 (east), hills to about 1.3. */
function height(x: number, z: number): number {
  const u = x - river(z);
  const a = Math.abs(u);
  const w = floodplain(z);
  const east = 0.45 * smooth(w, w + 0.4, u) + 0.7 * smooth(w + 1.8, w + 3.2, u);
  const west = 1.1 * smooth(w, w + 2.4, -u);
  const roll = 0.12 * Math.sin(1.1 * x + 0.3) * Math.cos(0.8 * z + 1.1) * Math.max(smooth(w + 1.8, w + 2.6, u), smooth(w + 0.5, w + 1.5, -u));
  return -0.1 + 0.17 * smooth(0.2, 0.32, a) + east + west + roll;
}

const FIELDS = ['#a9b664', '#c2b96f', '#8fab5a', '#b3a35e'];

/** The ground: a faceted height field, each triangle one flat colour by what it is (field, terrace, slope, hill). */
function groundGeometry(): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(2 * HALF, 2 * HALF, 60, 60);
  plane.rotateX(-Math.PI / 2);
  const p = plane.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  const g = plane.toNonIndexed();
  g.computeVertexNormals();
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nrm = g.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let t = 0; t < pos.count; t += 3) {
    const x = (pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3;
    const y = (pos.getY(t) + pos.getY(t + 1) + pos.getY(t + 2)) / 3;
    const z = (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3;
    const ny = nrm.getY(t);
    const u = x - river(z);
    if (y < 0.01) c.set('#77715c'); // the river bed and banks
    else if (y < 0.13) c.set(FIELDS[Math.floor(hash(Math.floor((z + HALF) / 0.8) * 7 + (u > 0 ? 3 : 0)) * FIELDS.length)] as string);
    else if (ny < 0.82) c.set('#8a7d5e'); // a steep face: bare earth
    else if (u > 0 && y > 0.4 && y < 0.62) c.set('#a3b468'); // the terrace
    else c.set(y > 1.05 ? '#91a05d' : '#7c9852');
    for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (t + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

/** The block's four cut sides, as strips between a bottom and a top that follow the ground along each edge. */
function wallGeometry(bottom: (h: number) => number, top: (h: number) => number): THREE.BufferGeometry {
  const n = 60;
  const edges: [(t: number) => [number, number]][] = [
    [(t) => [-HALF + 2 * HALF * t, HALF]],
    [(t) => [HALF, HALF - 2 * HALF * t]],
    [(t) => [HALF - 2 * HALF * t, -HALF]],
    [(t) => [-HALF, -HALF + 2 * HALF * t]],
  ];
  const v: number[] = [];
  for (const [edge] of edges)
    for (let i = 0; i < n; i++) {
      const [x0, z0] = edge(i / n);
      const [x1, z1] = edge((i + 1) / n);
      const h0 = height(x0, z0);
      const h1 = height(x1, z1);
      const b0 = bottom(h0);
      const b1 = bottom(h1);
      const t0 = Math.max(b0, top(h0));
      const t1 = Math.max(b1, top(h1));
      v.push(x0, b0, z0, x1, b1, z1, x1, t1, z1, x0, b0, z0, x1, t1, z1, x0, t0, z0);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

/** Layers seen in the cut sides, from the bottom: bedrock, which rises into the hills; river gravel filling the
 *  valley floor, 45 m deep under the floodplain and thinning out under the terrace; 8 m of soil and weathered rock
 *  over everything; and the river's water. */
const WEATHERED = 0.08;
const gravel = (h: number) => 0.45 * (1 - smooth(0.1, 0.55, h));
const STRATA = [
  {key: 'bedrock', color: '#77706a', bottom: () => BASE, top: (h: number) => h - WEATHERED - gravel(h)},
  {key: 'gravel', color: '#a39377', bottom: (h: number) => h - WEATHERED - gravel(h), top: (h: number) => h - WEATHERED},
  {key: 'soil', color: '#6b5443', bottom: (h: number) => h - WEATHERED, top: (h: number) => h},
  {key: 'water', color: '#5b93b0', bottom: (h: number) => h, top: () => 0},
];

type Placed = {x: number; y: number; z: number; turn: number; size: number};

/** Houses on the terrace east of the crossing, on a rough grid; some plots are left empty. */
function houses(): Placed[] {
  const out: Placed[] = [];
  for (let j = 0; j < 12; j++)
    for (let i = 0; i < 5; i++) {
      const k = j * 5 + i;
      if (hash(k + 0.5) < 0.38) continue;
      const z = BRIDGE_Z - 1.6 + j * 0.28 + (hash(k + 1.5) - 0.5) * 0.08;
      const x = river(z) + floodplain(z) + 0.55 + i * 0.26 + (hash(k + 2.5) - 0.5) * 0.08;
      const y = height(x, z);
      if (y < 0.45 || y > 0.6) continue;
      out.push({x, y, z, turn: (hash(k + 3.5) - 0.5) * 0.3, size: 0.85 + hash(k + 4.5) * 0.35});
    }
  return out;
}

/** Trees on the valley sides and hills, not on the floodplain, the terrace or the steepest faces. */
function trees(): Placed[] {
  const out: Placed[] = [];
  for (let j = 0; j < 23; j++)
    for (let i = 0; i < 23; i++) {
      const k = j * 23 + i + 1000;
      const x = -HALF + 0.25 + i * 0.42 + (hash(k) - 0.5) * 0.3;
      const z = -HALF + 0.25 + j * 0.42 + (hash(k + 0.5) - 0.5) * 0.3;
      const y = height(x, z);
      const u = x - river(z);
      if (y < 0.66 || hash(k + 0.25) < 0.45 || (u > 0 && y < 0.75)) continue;
      out.push({x, y, z, turn: hash(k + 0.75) * Math.PI, size: 0.8 + hash(k + 0.9) * 0.5});
    }
  return out;
}

/** Many copies of one mesh, placed once. */
const Instances: React.FC<{items: Placed[]; geometry: THREE.BufferGeometry; color: string; place: (p: Placed, m: THREE.Matrix4) => void}> = ({
  items,
  geometry,
  color,
  place,
}) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    items.forEach((p, i) => {
      place(p, m);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [items, place]);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, items.length]} castShadow receiveShadow>
      <meshStandardMaterial color={color} roughness={1} metalness={0} flatShading />
    </instancedMesh>
  );
};

const at = (p: Placed, y: number, s: Vec3, m: THREE.Matrix4) =>
  m.compose(new THREE.Vector3(p.x, p.y + y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.turn), new THREE.Vector3(...s));

// Houses: 14 × 9 m, walls 6 m, a gable roof 5 m high. Trees: crowns about 12 m across on 4 m trunks.
const placeWalls = (p: Placed, m: THREE.Matrix4) => at(p, 0.03 * p.size, [0.14 * p.size, 0.06 * p.size, 0.09 * p.size], m);
const placeRoof = (p: Placed, m: THREE.Matrix4) => at(p, 0.06 * p.size, [0.15 * p.size, 0.05 * p.size, 0.1 * p.size], m);
const placeCrown = (p: Placed, m: THREE.Matrix4) => at(p, 0.1 * p.size, [0.06 * p.size, 0.08 * p.size, 0.06 * p.size], m);
const placeTrunk = (p: Placed, m: THREE.Matrix4) => at(p, 0.02 * p.size, [0.012, 0.04 * p.size, 0.012], m);

/** A unit gable roof: a triangular prism 1 wide (x), 1 deep (z), 1 high, standing on y = 0. */
function roofGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(shape, {depth: 1, bevelEnabled: false});
  g.translate(0, 0, -0.5);
  return g;
}

/** A road as a strip 6 m wide laid on the ground, from a to b. */
function roadGeometry(a: [number, number], b: [number, number]): THREE.BufferGeometry {
  const n = 40;
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  const side: [number, number] = [(-dz / len) * 0.03, (dx / len) * 0.03];
  const v: number[] = [];
  const point = (t: number, s: number): number[] => {
    const x = a[0] + dx * t + side[0] * s;
    const z = a[1] + dz * t + side[1] * s;
    return [x, height(x, z) + 0.012, z];
  };
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    v.push(...point(t0, -1), ...point(t1, -1), ...point(t1, 1), ...point(t0, -1), ...point(t1, 1), ...point(t0, 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}

const Valley: React.FC = () => {
  const built = useMemo(() => {
    const bx = river(BRIDGE_Z);
    const w = floodplain(BRIDGE_Z);
    return {
      ground: groundGeometry(),
      walls: STRATA.map((s) => ({key: s.key, color: s.color, geometry: wallGeometry(s.bottom, s.top)})),
      houses: houses(),
      trees: trees(),
      box: new THREE.BoxGeometry(1, 1, 1),
      roof: roofGeometry(),
      crown: new THREE.IcosahedronGeometry(1, 0),
      trunk: new THREE.CylinderGeometry(1, 1, 1, 5),
      bridge: {x: bx, w},
      roads: [roadGeometry([bx + 0.48, BRIDGE_Z], [bx + w + 1.7, BRIDGE_Z - 0.2]), roadGeometry([bx - 0.48, BRIDGE_Z], [-HALF, BRIDGE_Z + 0.9])],
    };
  }, []);
  const {bridge} = built;
  return (
    <group>
      <mesh geometry={built.ground} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={1} metalness={0} flatShading />
      </mesh>
      {built.walls.map((w) => (
        <mesh key={w.key} geometry={w.geometry} receiveShadow>
          <meshStandardMaterial color={w.color} roughness={1} metalness={0} flatShading side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2 * HALF, 2 * HALF]} />
        <meshStandardMaterial color="#5b93b0" roughness={0.35} metalness={0} />
      </mesh>
      {built.roads.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow>
          <meshStandardMaterial color="#cdbf9c" roughness={1} metalness={0} />
        </mesh>
      ))}
      {/* A stone bridge of three arches' length: deck, parapets and two piers in the channel. */}
      <group position={[bridge.x, 0, BRIDGE_Z]}>
        <mesh position={[0, 0.13, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.0, 0.06, 0.12]} />
          <meshStandardMaterial color="#d9cfbd" roughness={1} metalness={0} flatShading />
        </mesh>
        {[-0.14, 0.14].map((x) => (
          <mesh key={x} position={[x, 0.02, 0]} castShadow>
            <boxGeometry args={[0.05, 0.22, 0.08]} />
            <meshStandardMaterial color="#a99f8d" roughness={1} metalness={0} flatShading />
          </mesh>
        ))}
      </group>
      <Instances items={built.houses} geometry={built.box} color="#e6dac4" place={placeWalls} />
      <Instances items={built.houses} geometry={built.roof} color="#a4553f" place={placeRoof} />
      <Instances items={built.trees} geometry={built.trunk} color="#6a5542" place={placeTrunk} />
      <Instances items={built.trees} geometry={built.crown} color="#4f7a43" place={placeCrown} />
    </group>
  );
};

export const ValleyShot: React.FC<{durationFrames: number}> = ({durationFrames}) => {
  const target: Vec3 = [0, -1.1, 0];
  // An isometric view: 35.26° down, from the south-east corner; the picture is 11.5 units (1.15 km) tall.
  const move: CameraMove = {
    kind: 'arc',
    from: {position: [target[0] + 17.3, target[1] + 14.1, target[2] + 17.3], target, fovDegrees: 30, viewHeight: 11.5},
    degrees: -20,
    toFrame: durationFrames,
    ease: 'sine-in-out',
  };
  const bx = river(BRIDGE_Z);
  const w = floodplain(BRIDGE_Z);
  return (
    <AbsoluteFill>
      <Stage background="#ece5d6" shadows orthographic>
        <ShotCamera move={move} near={0.1} far={100} />
        <FinalPass
          grade={{toneMapping: 'neutral', exposure: 0.05, contrast: 1.04, saturation: 1.02, vignette: 0.12, grain: 0.006}}
          backdrop={[
            {at: 0, color: '#f1ebde'},
            {at: 1, color: '#ddd3bf'},
          ]}
        />
        <Lighting rig={rig('daylight', {key: {elevation: 38, azimuth: -70, kelvin: 4800}, sky: {intensity: 1.6}})} shadowExtent={8} />
        <Valley />
      </Stage>
      <Label move={move} at={[river(2.4) - 0.95, 0.08, 2.4]} from={18} to={80}>
        Floodplain: fields, no houses
      </Label>
      <Label move={move} at={[bx, 0.16, BRIDGE_Z]} from={76} to={132}>
        The bridge, where the floodplain narrows
      </Label>
      <Label move={move} at={[bx + w + 1.0, 0.62, BRIDGE_Z - 0.6]} from={128}>
        The town, on a terrace above the floods
      </Label>
      <Caption text="Why the town stands where it does" note="Illustrative landscape, not a real place · 1 km across · heights not exaggerated" from={20} ink="dark" />
      <Tag text="ISOMETRIC DIORAMA · LOW-POLY · ORTHOGRAPHIC" ink="dark" />
      <Fade durationFrames={durationFrames} />
    </AbsoluteFill>
  );
};
