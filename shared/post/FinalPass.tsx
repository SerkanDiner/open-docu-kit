// The final pass of a Three.js scene in a Remotion film: optional depth of field, a backdrop and a grade, applied
// once, in the fixed order written in shared/looks/grade.ts. Put <FinalPass> inside the ThreeCanvas, after the
// camera. Without it the scene is drawn as before. <DepthOfField> (shared/camera) is this pass with only depth of
// field.
//
// How a frame is drawn: the scene is rendered into a half-float target (with a depth texture when depth of field is
// on), then one full-screen shader writes the picture. Nothing is random and nothing depends on an earlier frame:
// the grain comes from a hash of the pixel and the frame number, so any frame can be drawn alone.
//
// It takes over R3F's draw step with useFrame at priority 1, R3F's only way to replace how a frame is drawn. The
// callback reads no clock and keeps no state between frames. Only one FinalPass may be in a scene.
//
// Tone mapping has one owner: the canvas (its toneMapping) or the grade, never both. HTML over the canvas (captions,
// labels, maps, archive images) is never blurred or graded.
import {useFrame, useThree} from '@react-three/fiber';
import type React from 'react';
import {useEffect, useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import * as THREE from 'three';
import type {Vec3} from '../camera/camera.ts';
import {checkLens, type FocusPlan, focusDistanceAt, frameHeightOnSensorMm, type Lens} from '../camera/optics.ts';
import {hexToLinear} from '../looks/color.ts';
import {type Backdrop, checkBackdrop, grade as checkedGrade, type Grade, whiteBalanceGains} from '../looks/grade.ts';

export type {Backdrop};

/** Spiral steps: about (largest blur radius in pixels)² / (2 × RAD_SCALE) samples per pixel. */
const RAD_SCALE = 1.0;
const MAX_SAMPLES = 400;
const TONE = {none: 0, aces: 1, agx: 2, neutral: 3} as const;
const TONE_FUNCTION = {1: 'ACESFilmicToneMapping', 2: 'AgXToneMapping', 3: 'NeutralToneMapping'} as const;

export type DepthOfFieldSettings = {
  /** Focal length and f-number. Give the camera the same focal length (`lensFov`), or the blur will be that of another sensor size. */
  lens: Lens;
  /** What is in focus at the current frame (optics.ts). Frames count from the start of the shot, like camera moves. */
  focus: FocusPlan;
  /** How long one scene unit is. The blur depends on real distances. Default 1 (metres). */
  metresPerUnit?: number;
  /** Largest blur radius, as a fraction of the frame's height (default 0.012). Larger blur is cut to it; the cost grows with its square. */
  maxBlur?: number;
};

export type FinalPassProps = {
  depthOfField?: DepthOfFieldSettings;
  /** Missing values change nothing (shared/looks/grade.ts). */
  grade?: Partial<Grade>;
  /**
   * Drawn behind the scene and graded with it. Without it, where the scene is empty the page behind the canvas shows
   * through ungraded (a CSS background, for example): give the sky here when the picture is graded.
   */
  backdrop?: Backdrop;
};

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

function fragmentShader(o: {dof: boolean; backdrop: boolean; grade: boolean; tone: number}): string {
  const defines = [o.dof ? '#define USE_DOF' : '', o.backdrop ? '#define USE_BACKDROP' : '', o.grade ? '#define USE_GRADE' : ''].join('\n');
  const tone =
    o.tone === 0 ? '' : `${THREE.ShaderChunk.tonemapping_pars_fragment}\nvec3 gradeToneMap(vec3 c) { return ${TONE_FUNCTION[o.tone as 1 | 2 | 3]}(c); }`;
  return /* glsl */ `
${defines}
#include <packing>
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 pixel;
uniform float cameraNear;
uniform float cameraFar;
uniform float focus;
uniform float lensFactor;
uniform float frameHeightM;
uniform float heightPx;
uniform float metresPerUnit;
uniform float maxBlurPx;
uniform vec3 backdropColors[4];
uniform float backdropStops[4];
uniform int backdropCount;
uniform float exposure;
uniform vec3 whiteBalance;
uniform float contrast;
uniform float saturation;
uniform float vignette;
uniform float grain;
uniform float aspect;
uniform float frame;
${tone}

#ifdef USE_DOF
// Dennis Gustafsson's single-pass bokeh ("Bokeh depth of field in a single pass", 2018): each sample counts when its
// own blur disc reaches the centre pixel, and samples behind the centre cannot spread their blur over it.
float distanceAt(vec2 uv) {
  return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, cameraNear, cameraFar) * metresPerUnit;
}
float blurRadiusPx(float d) {
  return min(0.5 * lensFactor * abs(d - focus) / d / frameHeightM * heightPx, maxBlurPx);
}
vec4 depthOfField() {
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
  return color / total;
}
#endif

#ifdef USE_BACKDROP
vec3 backdropAt(float t) {
  vec3 c = backdropColors[0];
  for (int i = 1; i < 4; i++) {
    if (i >= backdropCount) break;
    float a = backdropStops[i - 1];
    float b = backdropStops[i];
    c = t <= a ? c : mix(backdropColors[i - 1], backdropColors[i], clamp((t - a) / max(b - a, 1e-6), 0.0, 1.0));
  }
  return c;
}
#endif

#ifdef USE_GRADE
// PCG hash (Jarzynski and Olano, "Hash Functions for GPU Rendering", 2020): integer arithmetic, so the same on every GPU.
uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
#endif

void main() {
#ifdef USE_DOF
  vec4 color = depthOfField();
#else
  vec4 color = texture2D(tColor, vUv);
#endif
  // Linear, premultiplied colour; transparent where nothing was drawn.
#ifdef USE_BACKDROP
  color = vec4(color.rgb + (1.0 - color.a) * backdropAt(1.0 - vUv.y), 1.0);
#endif
  float a = color.a;
  vec3 c = a > 0.0 ? color.rgb / a : vec3(0.0);
#ifdef USE_GRADE
  c *= exp2(exposure) * whiteBalance;
  ${o.tone === 0 ? '' : 'c = gradeToneMap(c);'}
#endif
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
#ifdef USE_GRADE
  vec3 d = gl_FragColor.rgb;
  d = (d - 0.5) * contrast + 0.5;
  d = mix(vec3(dot(d, vec3(0.2126, 0.7152, 0.0722))), d, saturation);
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
  float r = length(p) / length(vec2(0.5 * aspect, 0.5));
  d *= 1.0 - vignette * smoothstep(0.4, 1.0, r);
  uvec3 h = pcg3d(uvec3(uvec2(gl_FragCoord.xy), uint(frame)));
  d += (float(h.x) / 4294967295.0 - 0.5) * grain;
  gl_FragColor.rgb = clamp(d, 0.0, 1.0);
#endif
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;
}

export const FinalPass: React.FC<FinalPassProps> = ({depthOfField, grade, backdrop}) => {
  const frame = useCurrentFrame();
  const {gl, size} = useThree();
  const dof = depthOfField ? {metresPerUnit: 1, maxBlur: 0.012, ...depthOfField} : null;
  const g = grade ? checkedGrade(grade) : null;

  const problems: string[] = [];
  if (dof) {
    problems.push(...checkLens(dof.lens));
    if (!Number.isFinite(dof.metresPerUnit) || dof.metresPerUnit <= 0) problems.push(`metresPerUnit must be a positive number (got ${dof.metresPerUnit})`);
    if (!Number.isFinite(dof.maxBlur) || dof.maxBlur <= 0 || dof.maxBlur > 0.05)
      problems.push(`maxBlur must be above 0 and at most 0.05 of the frame height (got ${dof.maxBlur})`);
  }
  if (backdrop) problems.push(...checkBackdrop(backdrop));
  if (g && g.toneMapping !== 'none' && gl.toneMapping !== THREE.NoToneMapping)
    problems.push('the canvas already applies tone mapping; set it in one place only (make the canvas flat, or leave toneMapping out of the grade)');
  if (problems.length > 0) throw new Error(`Final pass: ${problems.join('; ')}`);
  // Colour is kept in half floats: grading or blurring 8-bit linear colour bands in the shadows. Refuse rather than
  // draw a worse frame without saying so.
  if (!gl.capabilities.isWebGL2 || !gl.extensions.has('EXT_color_buffer_float')) {
    throw new Error('The final pass needs WebGL 2 with EXT_color_buffer_float (float render targets); this renderer has neither, so it cannot be drawn');
  }

  const ratio = gl.getPixelRatio();
  const buffer = useMemo(() => new THREE.Vector2(Math.round(size.width * ratio), Math.round(size.height * ratio)), [size.width, size.height, ratio]);
  const withDepth = dof !== null;
  const target = useMemo(() => {
    const t = new THREE.WebGLRenderTarget(buffer.x, buffer.y, {type: THREE.HalfFloatType, samples: 4, depthBuffer: true});
    if (withDepth) t.depthTexture = new THREE.DepthTexture(buffer.x, buffer.y, THREE.FloatType);
    return t;
  }, [buffer, withDepth]);
  const tone = g ? TONE[g.toneMapping] : 0;
  const shape = {dof: withDepth, backdrop: backdrop !== undefined, grade: g !== null, tone};
  const shapeKey = JSON.stringify(shape);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the shader depends on the shape only, which shapeKey names
  const pass = useMemo(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader: fragmentShader(shape),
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
        backdropColors: {value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]},
        backdropStops: {value: [0, 1, 1, 1]},
        backdropCount: {value: 0},
        exposure: {value: 0},
        whiteBalance: {value: new THREE.Vector3(1, 1, 1)},
        contrast: {value: 1},
        saturation: {value: 1},
        vignette: {value: 0},
        grain: {value: 0},
        aspect: {value: 16 / 9},
        frame: {value: 0},
        toneMappingExposure: {value: 1},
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
  }, [shapeKey]);
  useEffect(() => () => target.dispose(), [target]);
  useEffect(
    () => () => {
      pass.material.dispose();
      for (const o of pass.scene.children) if (o instanceof THREE.Mesh) o.geometry.dispose();
    },
    [pass],
  );

  useFrame(({scene, camera}) => {
    const u = pass.material.uniforms;
    u.tColor.value = target.texture;
    u.pixel.value.set(1 / buffer.x, 1 / buffer.y);
    u.aspect.value = buffer.x / buffer.y;
    u.frame.value = frame;
    if (dof) {
      if (!(camera instanceof THREE.PerspectiveCamera)) throw new Error('Depth of field needs a perspective camera');
      camera.updateMatrixWorld();
      const position = camera.getWorldPosition(new THREE.Vector3());
      const forward = camera.getWorldDirection(new THREE.Vector3());
      const focusM = focusDistanceAt(dof.focus, frame, position.toArray() as Vec3, forward.toArray() as Vec3) * dof.metresPerUnit;
      const f = dof.lens.focalLengthMm / 1000;
      if (focusM <= f) throw new Error(`Depth of field: focus at ${focusM.toFixed(3)} m is not beyond the focal length (${f} m)`);
      u.tDepth.value = target.depthTexture;
      u.cameraNear.value = camera.near;
      u.cameraFar.value = camera.far;
      u.focus.value = focusM;
      u.lensFactor.value = (f * f) / (dof.lens.fNumber * (focusM - f));
      u.frameHeightM.value = frameHeightOnSensorMm(dof.lens.focalLengthMm, camera.fov) / 1000;
      u.heightPx.value = buffer.y;
      u.metresPerUnit.value = dof.metresPerUnit;
      u.maxBlurPx.value = Math.max(1, dof.maxBlur * buffer.y);
    }
    if (backdrop) {
      backdrop.forEach((s, i) => {
        u.backdropColors.value[i].set(...hexToLinear(s.color));
        u.backdropStops.value[i] = s.at;
      });
      u.backdropCount.value = backdrop.length;
    }
    if (g) {
      u.exposure.value = g.exposure;
      u.whiteBalance.value.set(...whiteBalanceGains(g.whiteBalance));
      u.contrast.value = g.contrast;
      u.saturation.value = g.saturation;
      u.vignette.value = g.vignette;
      u.grain.value = g.grain;
    }
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.clear();
    gl.render(pass.scene, pass.camera);
  }, 1);
  return null;
};
