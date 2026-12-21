// Lights a Three.js scene with a rig from lighting.ts: a key light (with shadows when the rig says so), an optional
// fill, a sky light, and reflections for shiny surfaces. Put <Lighting rig={rig('daylight')} /> inside the
// ThreeCanvas. Shadows need the canvas's `shadows` and meshes that cast and receive them.
//
// Nothing here depends on time: the reflections are made once from a fixed scene (three's PMREM prefilter), and the
// lights are placed from the rig's numbers.
import {useThree} from '@react-three/fiber';
import type React from 'react';
import {useEffect, useMemo} from 'react';
import * as THREE from 'three';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {Vec3} from '../camera/camera.ts';
import {hexToLinear} from './color.ts';
import {type DirectionalLight, lightColor, lightDirection, type Rig} from './lighting.ts';

export type LightingProps = {
  rig: Rig;
  /** What the lights aim at and the shadows are centred on (scene units). Default the origin. */
  target?: Vec3;
  /** Half the width of the area that gets shadows, in scene units: the smaller, the sharper the shadow map. Default 10. */
  shadowExtent?: number;
  /** Shadow map size in texels (default 2048). */
  shadowMapSize?: number;
};

const color = (kelvin: number) => new THREE.Color().setRGB(...lightColor(kelvin));

const Directional: React.FC<{light: DirectionalLight; target: Vec3; extent: number; mapSize: number}> = ({light, target, extent, mapSize}) => {
  const distance = extent * 3;
  const [dx, dy, dz] = lightDirection(light.elevation, light.azimuth);
  const position: Vec3 = [target[0] + dx * distance, target[1] + dy * distance, target[2] + dz * distance];
  const targetObject = useMemo(() => new THREE.Object3D(), []);
  targetObject.position.set(...target);
  targetObject.updateMatrixWorld();
  return (
    <>
      <primitive object={targetObject} />
      <directionalLight
        position={position}
        target={targetObject}
        intensity={light.intensity}
        color={color(light.kelvin)}
        castShadow={light.castShadow}
        shadow-mapSize={[mapSize, mapSize]}
        shadow-radius={light.shadowSoftness}
        shadow-bias={-0.0004}
        // Shadow acne is about a texel deep: push the lookup 2.5 texels along the surface normal.
        shadow-normalBias={(2.5 * 2 * extent) / mapSize}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-near={0.1}
        shadow-camera-far={distance * 2}
      />
    </>
  );
};

/** A sky dome from the sky light's colour at the top to the ground's at the bottom, for reflections. */
function skyScene(sky: NonNullable<Rig['sky']>): THREE.Scene {
  const top = new THREE.Color().setRGB(...lightColor(sky.kelvin));
  const bottom = new THREE.Color().setRGB(...hexToLinear(sky.groundColor));
  const geometry = new THREE.SphereGeometry(1, 32, 16);
  const p = geometry.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.lerpColors(bottom, top, THREE.MathUtils.smoothstep(p.getY(i), -0.2, 0.3));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.BackSide})));
  return scene;
}

export const Lighting: React.FC<LightingProps> = ({rig, target = [0, 0, 0], shadowExtent = 10, shadowMapSize = 2048}) => {
  const {gl, scene} = useThree();
  const sky = rig.sky;
  const skyKey = sky ? `${sky.kelvin}/${sky.groundColor}` : '';
  // biome-ignore lint/correctness/useExhaustiveDependencies: the reflections depend on the sky's colours, which skyKey names
  const environment = useMemo(() => {
    if (rig.environment === 'none') return null;
    const source = rig.environment === 'room' ? new RoomEnvironment() : sky ? skyScene(sky) : null;
    if (!source) return null;
    const pmrem = new THREE.PMREMGenerator(gl);
    const texture = pmrem.fromScene(source, rig.environment === 'room' ? 0.04 : 0).texture;
    pmrem.dispose();
    source.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
      }
    });
    return texture;
  }, [gl, rig.environment, skyKey]);

  useEffect(() => {
    const before = {environment: scene.environment, intensity: scene.environmentIntensity};
    scene.environment = environment;
    scene.environmentIntensity = rig.environmentIntensity;
    return () => {
      scene.environment = before.environment;
      scene.environmentIntensity = before.intensity;
    };
  }, [scene, environment, rig.environmentIntensity]);
  useEffect(() => () => environment?.dispose(), [environment]);

  return (
    <>
      {sky ? <hemisphereLight args={[color(sky.kelvin), new THREE.Color().setRGB(...hexToLinear(sky.groundColor)), sky.intensity]} /> : null}
      {rig.key ? <Directional light={rig.key} target={target} extent={shadowExtent} mapSize={shadowMapSize} /> : null}
      {rig.fill ? <Directional light={rig.fill} target={target} extent={shadowExtent} mapSize={shadowMapSize} /> : null}
    </>
  );
};
