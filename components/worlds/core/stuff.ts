import {
  ExternalTexture,
  ImageBitmapLoader,
  Vector3,
  Vector4,
  type WebGLRenderer,
} from "three";
import { asset } from "../../../lib/asset";
import { isWeak } from "./power";

/** One side of each picture on the sheet, and how many there are. */
const side = 512;
const count = 12;

/**
 * What surfaces are made of, in the order of KINDS in scripts/worlds/bake.py:
 * pictures per metre, how deep the relief is, how smooth it shines, and how
 * bright the material is by itself. The first has no picture.
 */
const kinds = [
  ["plain", 1, 0, 0, 0.3],
  ["plaster", 0.62, 0.62, 0.12, 0.36],
  ["lime", 0.9, 0.5, 0.25, 0.66],
  ["carved", 1.1, 1, 0.3, 0.62],
  ["wood", 1.25, 0.75, 0.5, 0.1],
  ["brass", 2.6, 0.9, 0.72, 0.26],
  ["clay", 1.7, 0.6, 0.35, 0.26],
  ["rock", 0.6, 0.85, 0.15, 0.3],
  ["cloth", 2.4, 0.55, 0.1, 0.25],
  ["leather", 1.9, 0.7, 0.55, 0.12],
  ["paper", 1.6, 0.6, 0.15, 0.55],
  ["iron", 2, 0.8, 0.5, 0.1],
  ["sand", 0.8, 0.45, 0.1, 0.42],
  ["glaze", 1.7, 0.2, 0.9, 0.12],
  ["tile", 3.6, 1, 0.92, 0.33],
  ["warm tile", 3.6, 1, 0.92, 0.33],
  ["bricks", 3.36, 1, 0.55, 0.22],
] as const;
/** Which picture on the sheet shows a material. */
export const layerOf = (kind: (typeof kinds)[number][0]) =>
  kinds.findIndex(([name]) => name === kind) - 1;

/** Shared by everything that has its own relief. */
export const stuff = {
  uStuff: { value: null as ExternalTexture | null },
  uKinds: { value: kinds.map(([, ...numbers]) => new Vector4(...numbers)) },
  /** Where the sun stands, outdoors. */
  uSun: { value: new Vector3() },
  /** A lamp over the middle of the room, indoors. */
  uLamp: { value: new Vector3(0, 3.5, -5) },
};

let sheet: Promise<ImageBitmap> | undefined;
/** Fetched early, so it is there before the first wall. */
export const loadStuff = () =>
  (sheet ??= new ImageBitmapLoader()
    .setOptions({ premultiplyAlpha: "none", colorSpaceConversion: "none" })
    .loadAsync(asset("/models/worlds/stuff.webp"))
    .catch((error) => {
      sheet = undefined;
      throw error;
    }));

let owner: WebGLRenderer | undefined;
/** Cuts the sheet into a stack, so neighbours never bleed into each other. */
export async function layStuff(renderer: WebGLRenderer) {
  if (owner === renderer) return;
  const picture = await loadStuff();
  if (owner === renderer) return;
  owner = renderer;
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const stack = gl.createTexture();
  const target = gl.TEXTURE_2D_ARRAY;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(target, stack);
  gl.texStorage3D(target, Math.log2(side) + 1, gl.RGBA8, side, side, count);
  gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  for (let layer = 0; layer < count; layer++) {
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, layer * side);
    gl.texSubImage3D(
      target,
      0,
      0,
      0,
      layer,
      side,
      side,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      picture
    );
  }
  gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  gl.generateMipmap(target);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  if (sharp)
    gl.texParameteri(
      target,
      sharp.TEXTURE_MAX_ANISOTROPY_EXT,
      isWeak() ? 1 : 4
    );
  renderer.resetState();
  stuff.uStuff.value = new ExternalTexture(stack);
}

/**
 * Relief, gloss and tiles for one pixel, on top of its baked light. Needs the
 * noise and the sky of air.ts.
 */
export const stuffGLSL = `
uniform sampler2DArray uStuff; uniform vec4 uKinds[${kinds.length}]; uniform vec3 uSun, uLamp;
// Both are the same on a whole face, yet not "flat": on Windows that word alone
// sends every triangle through a stage of its own, at four milliseconds a frame.
varying vec2 vMade; varying vec3 vFacing;
// No picture is read inside an "if" below: the card would then work out every
// branch for every pixel, tiles on a plain wall included.
#ifdef TILES
float star(vec2 q, float r) { q = abs(q); return min(max(q.x, q.y) - r, (q.x + q.y) * .7071 - r); }
// Every piece of a cut tile lies a little askew, which is what makes a wall of them glitter.
vec2 askew(float id) { return vec2(hash21(vec2(id, 3.7)), hash21(vec2(id, 9.1))) - .5; }

// The eight-pointed stars of scripts/worlds/medina.py, with a soft edge one pixel wide.
// Gives the colour next to the mean of the pattern, and how the piece leans.
vec3 zellige(vec2 p, float w, bool warm, out vec3 lean) {
  vec2 cell = floor(p), q = p - cell - .5;
  float d = star(q, .345), d2 = star(q, .22), d3 = star(q, .15), cd = star(fract(q) - .5, .115);
  bool odd = mod(cell.x + cell.y, 2.) < .5, third = mod(cell.x * 2. + cell.y, 3.) < .5;
  vec3 cream = warm ? vec3(.76, .68, .55) : vec3(.74, .66, .53), ochre = warm ? vec3(.58, .33, .08) : vec3(.56, .30, .07);
  vec3 c = mix(warm ? (odd ? vec3(.40, .10, .045) : vec3(.44, .13, .05)) : odd ? vec3(.015, .17, .20) : vec3(.02, .12, .22), cream, smoothstep(-w, w, d));
  c = mix(cream, c, smoothstep(-w, w, d2));
  c = mix(third ? (warm ? vec3(.03, .10, .24) : ochre) : (warm ? ochre : vec3(.02, .20, .17)), c, smoothstep(-w, w, d3));
  c = mix(warm ? vec3(.03, .10, .24) : ochre, c, smoothstep(-w, w, cd));
  // Which of the eight arms: each is a piece of its own.
  float arm = floor(atan(q.y, q.x) * 1.2732 + 4.), id = dot(cell, vec2(17., 59.)) + (cd < 0. ? 400. : d3 < 0. ? 0. : d2 < 0. ? 10. + arm : d < 0. ? 20. + arm : 30. + arm);
  float own = hash21(vec2(id, 1.3)); c *= .78 + .44 * own;
  float g = min(min(abs(d), abs(d2)), min(abs(d3), abs(cd)));
  if (d > 0.) g = min(g, min(abs(q.x), abs(q.y)));
  float grout = 1. - smoothstep(.011 - w * .5, .011 + w * .5, g), blur = smoothstep(.14, .45, w);
  lean = vec3(askew(id) * .16 * (1. - grout), (1. - grout * .9) * (1. - blur * .6));
  c = mix(c, vec3(.25, .22, .19), grout);
  return mix(c / (warm ? vec3(.516, .387, .308) : vec3(.409, .393, .331)), vec3(1.), blur);
}

// Hand-made bricks in a basket weave, three by three.
vec3 bricks(vec2 p, float w, out vec3 lean) {
  vec2 cell = floor(p), q = p - cell; if (mod(cell.x + cell.y, 2.) > .5) q = q.yx;
  float row = min(2., floor(q.x * 3.)), across = fract(q.x * 3.), id = dot(cell, vec2(17., 59.)) + row * 5., own = hash21(vec2(id, 1.3));
  float g = min(min(across, 1. - across) / 3., min(q.y, 1. - q.y)), grout = 1. - smoothstep(.016 - w * .5, .022 + w * .5, g), blur = smoothstep(.10, .34, w);
  vec3 c = mix(vec3(.43, .18, .085), vec3(.64, .36, .18), own) * (.8 + .4 * hash21(vec2(id, 7.7)));
  lean = vec3(askew(id) * .12 * (1. - grout), (1. - grout * .9) * (1. - blur * .6));
  return mix(mix(c, vec3(.20, .12, .08), grout) / vec3(.485, .247, .126), vec3(1.), blur);
}
#endif

/** What a polished thing sees around it. */
vec3 around(vec3 r) {
#ifdef ROOM
  vec3 c = mix(vec3(.30, .125, .055), vec3(.46, .25, .135), smoothstep(-.5, .25, r.y));
  return mix(c, vec3(.22, .11, .06), smoothstep(.45, .95, r.y));
#else
  return mix(vec3(.40, .20, .11), skyAt(r.y), smoothstep(-.12, .06, r.y));
#endif
}

vec3 made(vec3 c, float far) {
  int kind = int(vMade.y); float own = fract(vMade.y); vec4 k = uKinds[kind];
  vec3 n = normalize(vFacing); if (!gl_FrontFacing) n = -n;
  // The side it is seen from. Leaning a little, because many walls stand at
  // exactly 45 degrees, and there every pixel would choose anew in every frame.
  vec3 a = abs(n) * vec3(1., 1.12, .89), U, V; vec2 p;
  if (a.y > a.x && a.y > a.z) { U = vec3(1, 0, 0); V = vec3(0, 0, 1); }
  else if (a.x > a.z) { U = vec3(0, 0, 1); V = vec3(0, 1, 0); }
  else { U = vec3(1, 0, 0); V = vec3(0, 1, 0); }
  // Wood runs along the plank.
  int run = int(vMade.x * 3.); vec3 along = run == 0 ? vec3(1, 0, 0) : run == 1 ? vec3(0, 0, 1) : vec3(0, 1, 0);
  if (kind == 4 && dot(V, along) > .5) { vec3 s = U; U = V; V = s; }
  p = vec2(dot(vWorld, U), dot(vWorld, V)) * k.x; vec2 wide = fwidth(p);
  // Read for every pixel, outside the choice below: only so does the card know
  // how large a pixel is without being told, which is four times as quick.
  vec3 t = texture(uStuff, vec3(p + own * vec2(7.3, 3.1), float(max(kind, 1) - 1))).rgb * 2. - 1.;
  vec3 m = n; float gloss = k.z;
#ifdef TILES
  if (kind > 13) {
    vec3 lean; float w = max(wide.x, wide.y) * .5 + .002;
    c *= kind == 16 ? bricks(p, w, lean) : zellige(p, w, kind == 15, lean);
    m = normalize(n + U * lean.x + V * lean.y); gloss *= lean.z;
  } else
#endif
  if (kind > 0 && kind < 13) {
    c *= 1. + t.z; m = normalize(n + (U * t.x + V * t.y) * k.y); gloss *= clamp(1. + t.z, .5, 1.3);
  }
  // How much light falls here: what was baked, next to how bright the stuff is.
  float day = dot(c, vec3(.3, .55, .15)) / k.w; vec3 eye = normalize(cameraPosition - vWorld);
#ifdef ROOM
  vec3 to = uLamp - vWorld, L = normalize(to + vec3(0, .6, 0)); float lit = .55 * clamp(day, 0., 1.), flat_ = max(dot(n, L), 0.), now = max(dot(m, L), 0.); vec3 sun = vec3(1., .70, .42) * 1.5;
#else
  vec3 L = uSun; float flat_ = max(dot(n, L), 0.), now = max(dot(m, L), 0.), full = 1.78 * flat_, lit = smoothstep(.35 + full * .2, .35 + full * .7, day) * smoothstep(0., .08, flat_); vec3 sun = vec3(1., .65, .36) * 5.;
#endif
  vec3 bent = m - n;
  c *= max(0., mix(1. + dot(bent, vec3(.35, .8, .45)) * .9, (now + .12) / (flat_ + .12), lit));
  // Plaster, stone, sand and cloth hardly shine, and they fill most of the picture.
  if (k.z < .2) return c;
  float facing = clamp(dot(m, eye), 0., 1.), edge = pow(1. - facing, 5.); bool metal = kind == 5;
  vec3 r = reflect(-eye, m), tint = metal ? vec3(1., .62, .24) : vec3(.045 + edge * .6 * gloss);
  float soft = exp2(2. + gloss * 7.) / (1. + far * far * .004), hit = pow(max(dot(m, normalize(L + eye)), 0.), soft) * (soft + 8.) * .04;
  vec3 shine = around(r) * clamp(day * 1.1, .12, 1.) * (metal ? 1. : gloss) + sun * hit * lit * (metal ? .55 : 1.);
#ifdef ROOM
  // The lantern itself, seen in the glaze.
  shine += vec3(1., .72, .40) * 7. * pow(max(dot(r, normalize(to)), 0.), soft * .7) * gloss * gloss * clamp(day, .2, 1.);
#endif
  return (metal ? c * .45 : c * (1. - .3 * gloss * edge)) + shine * tint;
}`;
