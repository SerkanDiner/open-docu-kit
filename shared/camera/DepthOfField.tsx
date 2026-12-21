// Optional depth of field for a Three.js scene in a Remotion film. Put <DepthOfField> inside the ThreeCanvas, after
// the camera. Without it, everything is sharp, as before.
//
// How a frame is drawn: the scene is rendered into a target with a depth texture. A full-screen pass then blurs each
// pixel by the thin-lens blur disc for its depth (optics.ts), gathering samples on a fixed spiral. Nothing is random
// and nothing depends on an earlier frame, so any frame can be drawn alone.
//
// It takes over R3F's draw step with useFrame at priority 1: that is R3F's only way to replace how a frame is drawn.
// The callback reads no clock and keeps no state between frames (the repository's rule is against animating with
// useFrame). The focus and every input come from the Remotion frame.
//
// HTML on top of the canvas (captions, labels) is never blurred: it is not part of the scene.
import {useFrame, useThree} from '@react-three/fiber';
import type React from 'react';
import {useEffect, useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import type {Vec3} from './camera.ts';
import {checkLens, type FocusPlan, focusDistanceAt, frameHeightOnSensorMm, type Lens} from './optics.ts';

/** Spiral steps: about (largest blur radius in pixels)² / (2 × RAD_SCALE) samples per pixel. */
const RAD_SCALE = 1.0;
const MAX_SAMPLES = 400;

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// The gather follows Dennis Gustafsson's single-pass bokeh ("Bokeh depth of field in a single pass", 2018): each
// sample counts when its own blur disc reaches the centre pixel, and samples behind the centre cannot spread their
// blur over it, so a sharp object keeps its edge against a blurred background.
const fragmentShader = /* glsl */ `
#include <packing>
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 pixel;          // one pixel in UV
uniform float cameraNear;
uniform float cameraFar;
uniform float focus;         // metres
uniform float lensFactor;    // f² / (N (s − f)), metres
uniform float frameHeightM;  // the frame's height on the sensor, metres
uniform float heightPx;      // the frame's height in pixels
uniform float metresPerUnit;
uniform float maxBlurPx;     // largest blur radius, pixels

float distanceAt(vec2 uv) {
  float viewZ = perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar);
  return -viewZ * metresPerUnit;
}
float blurRadiusPx(float d) {
  float diameter = lensFactor * abs(d - focus) / d; // on the sensor, metres
  return min(0.5 * diameter / frameHeightM * heightPx, maxBlurPx);
}

void main() {
  float centerDepth = distanceAt(vUv);
  float centerSize = blurRadiusPx(centerDepth);
  vec4 color = texture2D(tColor, vUv);
  float total = 1.0;
  float radius = ${RAD_SCALE.toFixed(1)};
  float angle = 0.0;
  for (int i = 0; i < ${MAX_SAMPLES}; i++) {
    if (radius >= maxBlurPx) break;
    vec2 uv = vUv + vec2(cos(angle), sin(angle)) * pixel * radius;
    vec4 sampleColor = texture2D(tColor, uv);
    float sampleDepth = distanceAt(uv);
    float sampleSize = blurRadiusPx(sampleDepth);
    if (sampleDepth > centerDepth) sampleSize = clamp(sampleSize, 0.0, centerSize * 2.0);
    float m = smoothstep(radius - 0.5, radius + 0.5, sampleSize);
    color += mix(color / total, sampleColor, m);
    total += 1.0;
    radius += ${RAD_SCALE.toFixed(1)} / radius;
    angle += 2.39996323; // the golden angle
  }
  color /= total;
  // The target holds linear, premultiplied colour (transparent where the page's background shows through). Tone
  // mapping and the output colour space apply to the colour itself, so undo the premultiplication around them.
  float a = color.a;
  gl_FragColor = vec4(a > 0.0 ? color.rgb / a : vec3(0.0), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;

export type DepthOfFieldProps = {
  /** Focal length and f-number. Give the camera the same focal length (`fovFromFocalLength`), or the blur will be that of another sensor size. */
  lens: Lens;
  /** What is in focus at the current frame (optics.ts). Frames count from the start of the shot, like camera moves. */
  focus: FocusPlan;
  /** How long one scene unit is. The blur depends on real distances, so a model at the wrong scale is blurred wrongly. Default 1 (metres). */
  metresPerUnit?: number;
  /**
   * Largest blur radius, as a fraction of the frame's height (default 0.012: 13 pixels at 1080p). Blur larger than
   * this is cut to it. The cost grows with its square.
   */
  maxBlur?: number;
};

export const DepthOfField: React.FC<DepthOfFieldProps> = ({lens, focus, metresPerUnit = 1, maxBlur = 0.012}) => {
  const frame = useCurrentFrame();
  const {gl, size} = useThree();
  const problems = [...checkLens(lens)];
  if (!Number.isFinite(metresPerUnit) || metresPerUnit <= 0) problems.push(`metresPerUnit must be a positive number (got ${metresPerUnit})`);
  if (!Number.isFinite(maxBlur) || maxBlur <= 0 || maxBlur > 0.05)
    problems.push(`maxBlur must be above 0 and at most 0.05 of the frame height (got ${maxBlur})`);
  if (problems.length > 0) throw new Error(`Depth of field: ${problems.join('; ')}`);
  // The colour is kept in half floats: blurring 8-bit linear colour would band in the shadows. Refuse rather than draw
  // a sharp or banded frame without saying so.
  if (!gl.capabilities.isWebGL2 || !gl.extensions.has('EXT_color_buffer_float')) {
    throw new Error(
      'Depth of field needs WebGL 2 with EXT_color_buffer_float (float render targets); this renderer has neither, so the effect cannot be drawn',
    );
  }

  const ratio = gl.getPixelRatio();
  const buffer = useMemo(() => new THREE.Vector2(Math.round(size.width * ratio), Math.round(size.height * ratio)), [size.width, size.height, ratio]);
  const target = useMemo(() => {
    const t = new THREE.WebGLRenderTarget(buffer.x, buffer.y, {type: THREE.HalfFloatType, samples: 4, depthBuffer: true});
    t.depthTexture = new THREE.DepthTexture(buffer.x, buffer.y, THREE.FloatType);
    return t;
  }, [buffer]);
  const pass = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        tColor: {value: null},
        tDepth: {value: null},
        pixel: {value: new THREE.Vector2()},
        cameraNear: {value: 0.1},
        cameraFar: {value: 1000},
        focus: {value: 1},
        lensFactor: {value: 0},
        frameHeightM: {value: 0.024},
        heightPx: {value: 1080},
        metresPerUnit: {value: 1},
        maxBlurPx: {value: 1},
      },
      depthTest: false,
      depthWrite: false,
      premultipliedAlpha: true,
      transparent: true,
      blending: THREE.NoBlending,
      toneMapped: true,
    });
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
    return {material, scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)};
  }, []);
  useEffect(() => () => target.dispose(), [target]);
  useEffect(
    () => () => {
      pass.material.dispose();
      for (const o of pass.scene.children) if (o instanceof THREE.Mesh) o.geometry.dispose();
    },
    [pass],
  );

  useFrame(({scene, camera}) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) throw new Error('Depth of field needs a perspective camera');
    camera.updateMatrixWorld();
    const position = camera.getWorldPosition(new THREE.Vector3());
    const forward = camera.getWorldDirection(new THREE.Vector3());
    const focusUnits = focusDistanceAt(focus, frame, position.toArray() as Vec3, forward.toArray() as Vec3);
    const f = lens.focalLengthMm / 1000;
    const focusM = focusUnits * metresPerUnit;
    if (focusM <= f) throw new Error(`Depth of field: focus at ${focusM.toFixed(3)} m is not beyond the focal length (${f} m)`);

    const u = pass.material.uniforms;
    u.tColor.value = target.texture;
    u.tDepth.value = target.depthTexture;
    u.pixel.value.set(1 / buffer.x, 1 / buffer.y);
    u.cameraNear.value = camera.near;
    u.cameraFar.value = camera.far;
    u.focus.value = focusM;
    u.lensFactor.value = (f * f) / (lens.fNumber * (focusM - f));
    u.frameHeightM.value = frameHeightOnSensorMm(lens.focalLengthMm, camera.fov) / 1000;
    u.heightPx.value = buffer.y;
    u.metresPerUnit.value = metresPerUnit;
    u.maxBlurPx.value = Math.max(1, maxBlur * buffer.y);

    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.clear();
    gl.render(pass.scene, pass.camera);
  }, 1);
  return null;
};
