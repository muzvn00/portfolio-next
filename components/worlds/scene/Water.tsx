import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import {
  Camera,
  HalfFloatType,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { air, hazeGLSL, noiseGLSL, skyGLSL } from "../core/air";
import { quality } from "../core/quality";
import { rig } from "../core/rig";

/** How many cells of rain, and how many waves, before each repeats. */
const across = 12;
const lap = 16;
const ripple = 512;

/** Rings of rain, drawn small once a frame and laid out over the whole flood. */
const rainShader = `varying vec2 vUv; uniform float uTime;
float hash21(vec2 p) { p = mod(p, ${across}.); vec3 q = fract(vec3(p.xyx + 3.) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float throwOf(vec2 id, float beat) { vec3 q = fract(vec3(mod(id, ${across}.), mod(beat, 97.)).xyz * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// One drop per cell and per second, spreading as a ring. Returns the slope.
void main() {
  vec2 p = vUv * ${across}., sum = vec2(0.), cell = floor(p);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 id = cell + vec2(x, y); float r = hash21(id);
    float beat = uTime * (.75 + r * .4) + r * 9., age = fract(beat);
    vec2 at = id + .2 + .6 * vec2(throwOf(id, floor(beat)), throwOf(id.yx + 5., floor(beat) + 31.));
    vec2 d = p - at; float l = length(d), front = age * 1.05;
    float ring = sin((l - front) * 34.) * smoothstep(.16, 0., abs(l - front)) * (1. - age) * (1. - age);
    sum += d / (l + .001) * ring;
  }
  gl_FragColor = vec4(sum, 0., 1.);
}`;
/** The slope of the wind's waves, which never changes: it only drifts. */
const windShader = `varying vec2 vUv;
${noiseGLSL}
float tile(vec2 p, float n) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  return mix(mix(hash21(mod(i, n)), hash21(mod(i + vec2(1, 0), n)), f.x), mix(hash21(mod(i + vec2(0, 1), n)), hash21(mod(i + vec2(1, 1), n)), f.x), f.y); }
float waves(vec2 p) { return tile(p, ${lap}.) * .55 + tile(p * 2. + 7., ${lap * 2}.) * .3 + tile(p * 4. + 3., ${lap * 4}.) * .15; }
void main() { vec2 p = vUv * ${lap}.; float e = .08; gl_FragColor = vec4((vec2(waves(p + vec2(e, 0.)), waves(p + vec2(0., e))) - waves(p)) / e, 0., 1.); }`;

function makeRipples() {
  const scene = new Scene();
  const eye = new Camera();
  const pass = (fragmentShader: string) =>
    new ShaderMaterial({
      uniforms: { uTime: air.uTime, uGrain: air.uGrain },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
  const rain = pass(rainShader);
  const wind = pass(windShader);
  const quad = new Mesh(new PlaneGeometry(2, 2), rain);
  quad.frustumCulled = false;
  scene.add(quad);
  const picture = () =>
    new WebGLRenderTarget(ripple, ripple, {
      type: HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: LinearMipmapLinearFilter,
      wrapS: RepeatWrapping,
      wrapT: RepeatWrapping,
      anisotropy: 4,
    });
  const rings = picture();
  const waves = picture();
  let blown = false;
  const draw = (
    gl: WebGLRenderer,
    material: ShaderMaterial,
    to: WebGLRenderTarget
  ) => {
    const before = gl.getRenderTarget();
    quad.material = material;
    gl.setRenderTarget(to);
    gl.render(scene, eye);
    gl.setRenderTarget(before);
  };
  return {
    uRings: { value: rings.texture },
    uWaves: { value: waves.texture },
    draw(gl: WebGLRenderer) {
      if (!blown) draw(gl, wind, waves);
      blown = true;
      draw(gl, rain, rings);
    },
    dispose() {
      blown = false;
      for (const each of [rain, wind, rings, waves, quad.geometry])
        each.dispose();
    },
  };
}

/** The flood: a mirror broken by rain rings, wind and the visitor's steps. */
const waterShader = {
  name: "Flood",
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uRain: { value: 1 },
  },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
void main() { vUv = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform sampler2D tDiffuse, uRings, uWaves; uniform float uTime, uRain; uniform vec3 uTouch, uPlayer, uTouchColor; uniform float uPace;
varying vec4 vUv; varying vec3 vWorld;
${noiseGLSL}${skyGLSL}${hazeGLSL}
void main() {
  vec2 p = vWorld.xz; vec3 eye = cameraPosition - vWorld; float far = length(eye);
  float calm = 1. / (1. + far * far * .0022);
  vec2 slope = uRain * (texture2D(uRings, p * 1.35 / 12.).rg * .55 + texture2D(uRings, (p.yx * 2.6 + 4.) / 12.).gr * .35) * calm;
  slope += texture2D(uWaves, (p * .55 + vec2(uTime * .16, uTime * .05)) / 16.).rg * .085;
  // Rings around whoever wades here, and around the pointer.
  vec2 d = p - uPlayer.xz; float l = length(d);
  slope += d / (l + .01) * sin(l * 11. - uTime * 9.) * exp(-l * 1.15) * (.10 + uPace * .22);
  d = p - uTouch.xy; l = length(d);
  slope += d / (l + .01) * sin(l * 9. - uTime * 7.) * exp(-l * 1.1) * uTouch.z * .30;
  vec4 uv = vUv; uv.xy += slope * .10 * uv.w * vec2(1., 1.6) / (1. + far * .03);
  // Far away the waves are finer than a pixel. What they mirror is drawn out
  // toward the eye instead, as every lamp is on a wet street.
  vec2 at = uv.xy / uv.w; float draw = .030 * smoothstep(3., 26., far); vec3 c = vec3(0.);
  float dice = hash21(gl_FragCoord.xy) - .5;
  for (int i = 0; i < 5; i++) { float t = (float(i) - 2. + dice) / 2.; vec3 one = texture2D(tDiffuse, at + vec2(t * .06, t) * draw).rgb; c += min(one, vec3(12.)) * (1. - .45 * abs(t)); }
  c /= 3.65;
  float face = clamp(normalize(eye).y + slope.x * .2, 0., 1.);
  float mirror = .16 + .84 * pow(1. - face, 3.);
  vec3 deep = vec3(.004, .014, .022) + uTouchColor * uTouch.z * exp(-l * l * .35) * .10;
  c = mix(deep, c * vec3(.86, .95, 1.), mirror) + skyAt(.5) * max(0., slope.y) * .7;
  gl_FragColor = vec4(hazed(c, vWorld), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
};

export default function Water({ motion }: { motion: boolean }) {
  const pace = useMemo(() => ({ value: 0 }), []);
  const water = useMemo(() => {
    const mirror = new Reflector(new PlaneGeometry(240, 240), {
      textureWidth: 1280,
      textureHeight: 720,
      clipBias: 0.002,
      multisample: 4,
      shader: waterShader,
    });
    const material = mirror.material as ShaderMaterial;
    const ripples = makeRipples();
    const draw = mirror.onBeforeRender;
    let turn = 0;
    mirror.onBeforeRender = (...scene) => {
      const [gl] = scene;
      ripples.draw(gl);
      // A card with nothing to spare mirrors less and every other frame, which
      // rippled water hides.
      const tight = quality.share.muzvn00 < 0.9;
      const picture = mirror.getRenderTarget();
      const wide = tight ? 800 : 1280;
      if (picture.width !== wide) {
        picture.setSize(wide, (wide * 9) / 16);
        turn = 0;
      }
      if (!tight || turn++ % 2 === 0) draw.apply(mirror, scene);
    };
    const { dispose } = mirror;
    mirror.dispose = () => {
      dispose.call(mirror);
      ripples.dispose();
    };
    // The reflector copies the uniforms, so the shared ones are put back.
    Object.assign(material.uniforms, air, {
      uPace: pace,
      uRain: { value: +motion },
      uRings: ripples.uRings,
      uWaves: ripples.uWaves,
    });
    return mirror;
  }, [motion, pace]);
  useEffect(() => () => water.dispose(), [water]);
  useFrame(() => {
    pace.value = Math.min(1, rig.speed / 4);
  });
  return (
    <primitive
      object={water}
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0, -40]}
    />
  );
}
