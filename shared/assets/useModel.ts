// Loads a registered model (assets.json) in a film: by id and revision, checked against the SHA-256 the manifest
// pins before it is used. Each call gets its own copy, so changing one shot's materials or pose never changes
// another's.
//
// Ownership: the loaded file (geometry, the original materials) is kept for the whole render and shared by every
// copy; nothing disposes it while frames are drawn. Each copy owns its cloned materials, and disposes them when its
// component unmounts. Skinned meshes are cloned with their skeletons (three's SkeletonUtils), not left pointing at
// the original's bones.
import {useEffect, useMemo, useState} from 'react';
import {cancelRender, continueRender, delayRender, staticFile} from 'remotion';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {clone as cloneSkinned} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {type AssetManifest, type AssetRef, parseAssetManifest, resolveAsset} from './manifest.ts';

const loaded = new Map<string, Promise<THREE.Group>>();

async function load(url: string, sha256: string, bytes: number, label: string): Promise<THREE.Group> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${label}: ${url} could not be read (HTTP ${response.status}); run pnpm run setup, or put the file there`);
  const data = await response.arrayBuffer();
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (b) => b.toString(16).padStart(2, '0')).join('');
  if (digest !== sha256 || data.byteLength !== bytes)
    throw new Error(
      `${label}: ${url} is not the file assets.json pins (SHA-256 ${digest.slice(0, 12)}…, ${data.byteLength} bytes); a changed model needs a new revision`,
    );
  const gltf = await new GLTFLoader().parseAsync(data, '');
  if (gltf.animations.length > 0 || gltf.cameras.length > 0)
    console.warn(`${label}: its animations and cameras are ignored; poses and cameras come from the scene, by frame`);
  return gltf.scene;
}

/** Checks a manifest imported as JSON (import manifest from '../assets.json'); throws with every problem. */
export function assetManifest(json: unknown): AssetManifest {
  const r = parseAssetManifest(json);
  if (!r.manifest) throw new Error(`assets.json has problems:\n  ${r.problems.join('\n  ')}`);
  return r.manifest;
}

/**
 * A copy of a registered model, or null until it has loaded (the frame waits for it). `dress` is called once per
 * copy with each mesh and its own material, for the variant (`ref.variant`, which must be one the asset lists).
 */
export function useModel(
  manifest: AssetManifest,
  ref: AssetRef,
  dress?: (mesh: THREE.Mesh, material: THREE.MeshStandardMaterial, variant: string | undefined) => void,
): THREE.Object3D | null {
  const asset = resolveAsset(manifest, ref);
  if (asset.kind !== 'model') throw new Error(`asset "${asset.id}" is a ${asset.kind}, not a model`);
  const key = `${asset.id}@${asset.revision}`;
  const [source, setSource] = useState<THREE.Group | null>(null);
  useEffect(() => {
    const handle = delayRender(`loading the model ${key}`);
    let cancelled = false;
    let promise = loaded.get(key);
    if (!promise) {
      promise = load(staticFile(asset.file), asset.sha256, asset.bytes, `model ${key}`);
      loaded.set(key, promise);
    }
    promise.then(
      (scene) => {
        if (!cancelled) setSource(scene);
        continueRender(handle);
      },
      (e: unknown) => cancelRender(e instanceof Error ? e : new Error(String(e))),
    );
    return () => {
      cancelled = true;
    };
  }, [key, asset.file, asset.sha256, asset.bytes]);

  // The copy depends on the loaded model and the variant; `dress` is the scene's code, fixed for the variant (a new
  // function on every render would otherwise make a new copy on every frame).
  // biome-ignore lint/correctness/useExhaustiveDependencies: see above
  const copy = useMemo(() => {
    if (!source) return null;
    const object = cloneSkinned(source);
    const owned: THREE.Material[] = [];
    object.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const materials = (Array.isArray(o.material) ? o.material : [o.material]).map((m: THREE.Material) => {
        const c = m.clone();
        owned.push(c);
        if (dress && c instanceof THREE.MeshStandardMaterial) dress(o, c, ref.variant);
        return c;
      });
      o.material = Array.isArray(o.material) ? materials : materials[0];
    });
    return {object, owned};
  }, [source, ref.variant]);
  useEffect(
    () => () => {
      for (const m of copy?.owned ?? []) m.dispose();
    },
    [copy],
  );
  return copy?.object ?? null;
}
