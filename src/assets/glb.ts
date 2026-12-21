// A minimal glTF 2.0 binary (.glb) writer for meshes the kit makes itself (src/assets/models.ts). Triangle meshes
// with positions, normals and indices, each with one metal-or-not PBR material. Byte for byte the same output for
// the same input: no time stamps, no random ids, keys in a fixed order.
//
// glTF 2.0: https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html (sections 4.4 binary format, 5 properties).

export type GlbMaterial = {name: string; color: [number, number, number]; roughness: number; metalness: 0 | 1};
export type GlbPart = {name: string; positions: Float32Array; normals: Float32Array; indices: Uint16Array | Uint32Array; material: GlbMaterial};

const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;
const FLOAT = 5126;
const UNSIGNED_SHORT = 5123;
const UNSIGNED_INT = 5125;

const pad4 = (n: number) => (4 - (n % 4)) % 4;

/** One .glb with one node per part. Colours are linear RGB, as glTF defines baseColorFactor. */
export function writeGlb(parts: GlbPart[], generator: string): Buffer {
  if (parts.length === 0) throw new Error('a model needs at least one part');
  const chunks: Buffer[] = [];
  let offset = 0;
  const bufferViews: object[] = [];
  const accessors: object[] = [];
  const view = (bytes: Buffer, target: number) => {
    chunks.push(bytes);
    const pad = pad4(bytes.length);
    if (pad) chunks.push(Buffer.alloc(pad));
    bufferViews.push({buffer: 0, byteOffset: offset, byteLength: bytes.length, target});
    offset += bytes.length + pad;
    return bufferViews.length - 1;
  };
  const vec3 = (data: Float32Array, bounds: boolean) => {
    if (data.length % 3 !== 0) throw new Error('positions and normals come in threes');
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < data.length; i++) {
      const v = data[i] as number;
      if (!Number.isFinite(v)) throw new Error('a vertex value is not a finite number');
      const k = i % 3;
      min[k] = Math.min(min[k] as number, v);
      max[k] = Math.max(max[k] as number, v);
    }
    const bufferView = view(Buffer.from(data.buffer, data.byteOffset, data.byteLength), ARRAY_BUFFER);
    // glTF requires min and max on POSITION; they are written as float32 values, like the data.
    const range = bounds ? {min: min.map(Math.fround), max: max.map(Math.fround)} : {};
    accessors.push({bufferView, componentType: FLOAT, count: data.length / 3, type: 'VEC3', ...range});
    return accessors.length - 1;
  };
  const meshes: object[] = [];
  const materials: object[] = [];
  const nodes: object[] = [];
  for (const p of parts) {
    if (p.positions.length !== p.normals.length) throw new Error(`${p.name}: one normal per position`);
    const count = p.positions.length / 3;
    for (const i of p.indices) if (i >= count) throw new Error(`${p.name}: index ${i} is past the last vertex (${count - 1})`);
    if (p.indices.length % 3 !== 0) throw new Error(`${p.name}: indices come in threes (triangles)`);
    const position = vec3(p.positions, true);
    const normal = vec3(p.normals, false);
    const indexView = view(Buffer.from(p.indices.buffer, p.indices.byteOffset, p.indices.byteLength), ELEMENT_ARRAY_BUFFER);
    accessors.push({
      bufferView: indexView,
      componentType: p.indices instanceof Uint16Array ? UNSIGNED_SHORT : UNSIGNED_INT,
      count: p.indices.length,
      type: 'SCALAR',
    });
    const indices = accessors.length - 1;
    materials.push({
      name: p.material.name,
      pbrMetallicRoughness: {baseColorFactor: [...p.material.color, 1], metallicFactor: p.material.metalness, roughnessFactor: p.material.roughness},
    });
    meshes.push({name: p.name, primitives: [{attributes: {POSITION: position, NORMAL: normal}, indices, material: materials.length - 1}]});
    nodes.push({name: p.name, mesh: meshes.length - 1});
  }
  const gltf = {
    asset: {version: '2.0', generator},
    scene: 0,
    scenes: [{nodes: nodes.map((_, i) => i)}],
    nodes,
    meshes,
    materials,
    accessors,
    bufferViews,
    buffers: [{byteLength: offset}],
  };
  const json = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonChunk = Buffer.concat([json, Buffer.alloc(pad4(json.length), 0x20)]);
  const bin = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  const total = 12 + 8 + jsonChunk.length + 8 + bin.length;
  header.writeUInt32LE(0x46546c67, 0); // "glTF"
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const chunkHeader = (length: number, type: number) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(length, 0);
    h.writeUInt32LE(type, 4);
    return h;
  };
  return Buffer.concat([header, chunkHeader(jsonChunk.length, 0x4e4f534a), jsonChunk, chunkHeader(bin.length, 0x004e4942), bin]);
}

/** The JSON of a .glb and the size of its binary chunk, for checks. Throws when the file is not a glTF 2.0 binary. */
export function readGlb(file: Buffer): {json: Record<string, unknown>; binLength: number} {
  if (file.length < 20 || file.readUInt32LE(0) !== 0x46546c67) throw new Error('not a .glb file (no glTF header)');
  if (file.readUInt32LE(4) !== 2) throw new Error(`glTF version ${file.readUInt32LE(4)}, not 2`);
  if (file.readUInt32LE(8) !== file.length) throw new Error('the .glb header gives a different length than the file has');
  const jsonLength = file.readUInt32LE(12);
  if (file.readUInt32LE(16) !== 0x4e4f534a) throw new Error('the first chunk of a .glb must be JSON');
  const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString('utf8')) as Record<string, unknown>;
  const at = 20 + jsonLength;
  const binLength = at < file.length ? file.readUInt32LE(at) : 0;
  return {json, binLength};
}
