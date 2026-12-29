import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  Camera,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  RawShaderMaterial,
  Scene,
  Vector2,
  WebGL3DRenderTarget,
  WebGLRenderTarget,
  type Texture,
  type WebGLRenderer,
} from "three";
import type { World } from "../../../lib/catalog/world";
import { air } from "../core/air";
import { quality } from "../core/quality";

/** How many steps each colour of the grade has. */
const depth = 40;

const vertexShader = `attribute vec3 position; void main() { gl_Position = vec4(position.xy, 0., 1.); }`;

/**
 * Half the size, thirteen look-ups (Jimenez 2014). The first one keeps only
 * what shines, and counts a single glittering point for less, or it would
 * flicker through the whole glare.
 */
const shrink = `precision highp float;
uniform sampler2D uFrom; uniform vec2 uTexel; uniform float uFirst;
vec3 at(vec2 off) {
  vec3 c = texture2D(uFrom, (gl_FragCoord.xy * 2. + off) * uTexel).rgb;
  if (uFirst > .5) { float l = dot(c, vec3(.2126, .7152, .0722)); c *= smoothstep(.62, 1.3, l) / (1. + l * .12); }
  return c;
}
void main() {
  vec3 c = at(vec2(0)) * .125;
  c += (at(vec2(-1, -1)) + at(vec2(1, -1)) + at(vec2(-1, 1)) + at(vec2(1, 1))) * .125;
  c += (at(vec2(-2, 0)) + at(vec2(2, 0)) + at(vec2(0, -2)) + at(vec2(0, 2))) * .0625;
  c += (at(vec2(-2, -2)) + at(vec2(2, -2)) + at(vec2(-2, 2)) + at(vec2(2, 2))) * .03125;
  gl_FragColor = vec4(min(c, vec3(40.)), 1.);
}`;

/** Back to twice the size, a soft tent of nine look-ups over the finer glare. */
const spread = `precision highp float;
uniform sampler2D uFrom, uFiner; uniform vec2 uTexel, uSize;
void main() {
  vec2 p = gl_FragCoord.xy / uSize; vec3 e = vec3(uTexel, 0.);
  vec3 c = texture2D(uFrom, p).rgb * 4.;
  c += (texture2D(uFrom, p + e.xz).rgb + texture2D(uFrom, p - e.xz).rgb + texture2D(uFrom, p + e.zy).rgb + texture2D(uFrom, p - e.zy).rgb) * 2.;
  c += texture2D(uFrom, p + e.xy).rgb + texture2D(uFrom, p - e.xy).rgb + texture2D(uFrom, p + vec2(e.x, -e.y)).rgb + texture2D(uFrom, p + vec2(-e.x, e.y)).rgb;
  gl_FragColor = vec4(mix(texture2D(uFiner, p).rgb, c / 16., .68), 1.);
}`;

/**
 * The last step, always drawn for every pixel of the screen however large the
 * scene was: a firm enlargement (Catmull-Rom in five look-ups, on light already
 * pressed together so bright edges leave no dark line), glare, film curve,
 * sharpness, grade, grain and dither.
 */
const develop = `precision highp float; precision highp sampler3D;
uniform sampler2D uScene, uGlare, uGrain; uniform sampler3D uLook; uniform vec2 uSize, uRes, uDice; uniform float uExposure, uSharp;
out vec4 oColor;
vec3 low(vec3 c) { c = clamp(c, 0., 64.); return c / (1. + max(c.r, max(c.g, c.b))); }
vec3 back(vec3 c) { return c / max(.01, 1. - max(c.r, max(c.g, c.b))); }
vec3 look(vec2 p) { return low(textureLod(uScene, p / uSize, 0.).rgb); }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, at = uv * uSize, c0 = floor(at - .5) + .5, f = at - c0;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 w = w1 + w2, m = c0 + w2 / w, l = c0 - 1., r = c0 + 2.;
  vec3 mid = look(m), up = look(vec2(m.x, r.y)), down = look(vec2(m.x, l.y)), left = look(vec2(l.x, m.y)), right = look(vec2(r.x, m.y));
  vec3 c = (mid * w.x * w.y + down * w.x * w0.y + left * w0.x * w.y + right * w3.x * w.y + up * w.x * w3.y) / (w.x * w.y + w.x * w0.y + w0.x * w.y + w3.x * w.y + w.x * w3.y);
  // Sharper where there is little contrast; an edge is firm enough already.
  vec3 least = min(mid, min(min(up, down), min(left, right))), most = max(mid, max(max(up, down), max(left, right)));
  vec3 span = most - least; float quiet = 1. - smoothstep(.06, .30, max(span.r, max(span.g, span.b)));
  c += (c - (up + down + left + right) * .25) * uSharp * quiet;
  c = back(clamp(c, least, most)) + textureLod(uGlare, uv, 0.).rgb * .85;
  c = texture(uLook, log2(c * uExposure * 512. + 1.) / 15. * (${depth - 1}. / ${depth}.) + .5 / ${depth}.).rgb;
  vec2 q = uv - .5; c *= 1. - dot(q, q) * .62;
  // Grain, and two throws of the dice that hide the steps of eight bits.
  ivec2 seed = ivec2(gl_FragCoord.xy + uDice);
  float one = texelFetch(uGrain, seed & 255, 0).r, two = texelFetch(uGrain, (seed.yx + 101) & 255, 0).r;
  oColor = vec4(c + (one - .5) * .022 * (1. - dot(c, vec3(.2126, .7152, .0722)) * .7) + (one + two - 1.) / 255., 1.);
}`;

/**
 * Film curve and grade for every colour there is, worked out once. The steps
 * are half a stop of light apart, which is finer than the curve bends.
 */
const print = `precision highp float;
#define saturate(a) clamp(a, 0., 1.)
#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>
uniform float uLayer; out vec4 oColor;
void main() {
  vec3 at = vec3(gl_FragCoord.xy - .5, uLayer) / ${depth - 1}.;
  vec3 c = clamp(AgXToneMapping((exp2(at * 15.) - 1.) / 512. / toneMappingExposure), 0., 1.);
  c = pow(c, vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .42);
  c = clamp(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, 1.16), 0., 1.);
  oColor = sRGBTransferOETF(vec4(pow(c, vec3(2.2)), 1.));
}`;

const levels = 6;

function makeFilm() {
  const scene = new Scene();
  const eye = new Camera();
  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);
  const uniform = <T,>(value: T) => ({ value });
  const pass = <U extends Record<string, { value: unknown }>>(
    fragmentShader: string,
    uniforms: U,
    modern = false
  ) =>
    Object.assign(
      new RawShaderMaterial({
        vertexShader: modern
          ? vertexShader.replace("attribute", "in")
          : vertexShader,
        fragmentShader,
        uniforms,
        glslVersion: modern ? GLSL3 : null,
        depthTest: false,
        depthWrite: false,
      }),
      { uniforms }
    );
  const none: Texture | null = null;
  const shrinks = pass(shrink, {
    uFrom: uniform(none as Texture | null),
    uTexel: uniform(new Vector2()),
    uFirst: uniform(0),
  });
  const spreads = pass(spread, {
    uFrom: uniform(none as Texture | null),
    uFiner: uniform(none as Texture | null),
    uTexel: uniform(new Vector2()),
    uSize: uniform(new Vector2()),
  });
  const grade = new WebGL3DRenderTarget(depth, depth, depth, {
    type: HalfFloatType,
    depthBuffer: false,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
  });
  const prints = pass(print, { uLayer: uniform(0) }, true);
  const develops = pass(
    develop,
    {
      uScene: uniform(none as Texture | null),
      uGlare: uniform(none as Texture | null),
      uLook: uniform(grade.texture),
      uGrain: air.uGrain,
      uDice: uniform(new Vector2()),
      uSize: uniform(new Vector2()),
      uRes: uniform(new Vector2()),
      uExposure: uniform(1),
      uSharp: uniform(0.5),
    },
    true
  );
  let printed = false;
  const light = { type: HalfFloatType, depthBuffer: false };
  const picture = new WebGLRenderTarget(4, 4, {
    type: HalfFloatType,
    samples: 4,
  });
  const smaller = Array.from(
    { length: levels },
    () => new WebGLRenderTarget(4, 4, light)
  );
  const larger = Array.from(
    { length: levels - 1 },
    () => new WebGLRenderTarget(4, 4, light)
  );
  const draw = (
    gl: WebGLRenderer,
    material: RawShaderMaterial,
    to: WebGLRenderTarget | null
  ) => {
    quad.material = material;
    gl.setRenderTarget(to);
    gl.render(scene, eye);
  };
  const resize = (wide: number, high: number) => {
    if (picture.width === wide && picture.height === high) return;
    picture.setSize(wide, high);
    smaller.forEach((each, i) => {
      const w = Math.max(1, wide >> (i + 1));
      const h = Math.max(1, high >> (i + 1));
      each.setSize(w, h);
      larger[i]?.setSize(w, h);
    });
  };
  return {
    picture,
    resize,
    /** From the light of the scene to what the screen shows. */
    develop(gl: WebGLRenderer) {
      const clears = gl.autoClear;
      gl.autoClear = false;
      if (!printed) {
        quad.material = prints;
        for (let layer = 0; layer < depth; layer++) {
          prints.uniforms.uLayer.value = layer;
          gl.setRenderTarget(grade, layer);
          gl.render(scene, eye);
        }
        printed = true;
      }
      let from = picture;
      smaller.forEach((to, i) => {
        shrinks.uniforms.uFrom.value = from.texture;
        shrinks.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
        shrinks.uniforms.uFirst.value = +!i;
        draw(gl, shrinks, to);
        from = to;
      });
      for (let i = levels - 2; i >= 0; i--) {
        const to = larger[i];
        spreads.uniforms.uFrom.value = from.texture;
        spreads.uniforms.uFiner.value = smaller[i].texture;
        spreads.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
        spreads.uniforms.uSize.value.set(to.width, to.height);
        draw(gl, spreads, to);
        from = to;
      }
      develops.uniforms.uScene.value = picture.texture;
      develops.uniforms.uGlare.value = from.texture;
      develops.uniforms.uSize.value.set(picture.width, picture.height);
      develops.uniforms.uExposure.value = gl.toneMappingExposure;
      develops.uniforms.uDice.value
        .set(Math.random(), Math.random())
        .multiplyScalar(256);
      gl.getDrawingBufferSize(develops.uniforms.uRes.value);
      draw(gl, develops, null);
      gl.autoClear = clears;
    },
    dispose() {
      // Whoever comes back finds the pictures empty.
      printed = false;
      for (const each of [picture, grade, ...smaller, ...larger])
        each.dispose();
      for (const each of [shrinks, spreads, prints, develops]) each.dispose();
      quad.geometry.dispose();
    },
  };
}

/** More pixels than this in one picture nobody can see in motion. */
const most = 5.6e6;

/**
 * Draws a world into a picture of its own, as large as this machine can keep
 * up with, and develops it for the whole screen. So every machine gets the
 * same light and colours, and only the size of the picture differs.
 */
export default function Film({ world }: { world: World }) {
  const film = useMemo(() => makeFilm(), []);
  const size = useMemo(() => new Vector2(), []);
  const ready = useThree((state) => state.gl);
  useEffect(() => () => film.dispose(), [film, ready]);
  useFrame(({ gl, scene, camera }) => {
    gl.getDrawingBufferSize(size);
    const share =
      quality.share[world] * Math.min(1, Math.sqrt(most / (size.x * size.y)));
    film.resize(Math.round(size.x * share), Math.round(size.y * share));
    gl.setRenderTarget(film.picture);
    gl.clear();
    gl.render(scene, camera);
    film.develop(gl);
    quality.load = world;
  }, 1);
  return null;
}
