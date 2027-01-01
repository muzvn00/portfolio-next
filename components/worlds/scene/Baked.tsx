import { use, useEffect, useMemo, useRef } from "react";
import {
  useFrame,
  useLoader,
  useThree,
  type ThreeElements,
} from "@react-three/fiber";
import {
  DoubleSide,
  FrontSide,
  ImageBitmapLoader,
  ShaderMaterial,
  type Group,
  type Mesh,
  type Object3D,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { World } from "../../../lib/catalog/world";
import { asset } from "../../../lib/asset";
import { createGltfLoader } from "../../../lib/gltf-loader";
import { air, hazeGLSL, noiseGLSL, skyGLSL } from "../core/air";
import { pack, queued } from "../core/pack";
import { reach } from "../core/cut";
import { inPieces, thin } from "../core/pieces";
import { isWeak } from "../core/power";
import { layStuff, loadStuff, stuff, stuffGLSL } from "../core/stuff";

const folder = "/models/worlds/";
const draco = createGltfLoader();
/** Reuses the site's loader, so the Draco worker starts only once. */
const withDraco = (loader: GLTFLoader) => {
  if (draco.dracoLoader) loader.setDRACOLoader(draco.dracoLoader);
};
/** Decoded away from the main thread, with the numbers left alone. */
const asIs = (loader: ImageBitmapLoader) => {
  loader.setOptions({ premultiplyAlpha: "none", colorSpaceConversion: "none" });
};
const model = (name: string) => asset(`${folder}${name}.glb`);
const image = (name: string) =>
  asset(`${folder}${name}${isWeak() ? "-small" : ""}.webp`);

export const useModel = (name: string) =>
  useLoader(GLTFLoader, model(name), withDraco);

/** Most files hold a single shape. */
export function firstMesh(scene: Object3D) {
  let found: Mesh | undefined;
  scene.traverse((object) => {
    if ((object as Mesh).isMesh) found ??= object as Mesh;
  });
  return found!;
}

const opening: Record<World, string[]> = {
  anas: ["ground", "far", "about", "doors", "tiles"],
  muzvn00: ["street", "night"],
};
/** Fetches what a world needs for its first view, while the visitor still aims. */
export function preloadWorld(world: World) {
  if (world === "anas") loadStuff().catch(() => undefined);
  for (const name of opening[world]) {
    useLoader.preload(GLTFLoader, model(name), withDraco);
    useLoader.preload(ImageBitmapLoader, image(name), asIs);
  }
  for (const name of ["visitor", world === "anas" ? "guide" : "keeper"])
    useLoader.preload(GLTFLoader, model(name), withDraco);
}

const fetched = new Set<string>();
/** Brings the files of a room close. Nothing is unpacked before it is entered. */
export function fetchRoom(id: string) {
  const name = `room-${id}`;
  if (fetched.has(name)) return;
  fetched.add(name);
  for (const file of [model(name), image(name)])
    fetch(file).catch(() => fetched.delete(name));
}

const vertexShader = `
attribute vec2 uv1;
uniform float uTime, uSway;
varying vec2 vUv; varying vec3 vWorld;
#ifdef MADE
varying vec2 vMade; varying vec3 vFacing;
#endif
void main() {
  vec2 wind = uv1 * ${reach.toFixed(1)};
  vUv = uv;
#ifdef MADE
  // The file counts this number downwards from one.
  vMade = vec2(wind.x, 1. - wind.y); vFacing = mat3(modelMatrix) * normal;
#endif
  vec3 p = position;
  if (uSway > 0.) {
    // wind.x says how far the wind may push, the rest of wind.y keeps neighbours out of step.
    float gust = .55 + .45 * sin(uTime * .5 + p.x * .15);
    float t = uTime * 1.7 + fract(wind.y) * 40.;
    p.x += wind.x * (sin(t) * .10 + .12) * gust + wind.x * sin(t * 2.7 + p.y * 2.4 + p.x * 3.) * .045;
    p.z += wind.x * (sin(t * .8 + p.y * 1.9 + p.x * 2.2) * .13 + sin(t * 3.1 + p.x * 6.) * .03) * gust;
    p.y += wind.x * sin(t * 2.2 + p.x * 2. + p.z * 2.) * .03;
  }
  vec4 w = modelMatrix * vec4(p, 1.); vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragmentShader = `
uniform sampler2D uMap; uniform float uTime, uGround, uSway;
uniform vec3 uTouch, uTouchColor, uLift;
varying vec2 vUv; varying vec3 vWorld;
${noiseGLSL}${skyGLSL}${hazeGLSL}
// Which way a surface faces. Leaning a little to one side, because walls and
// columns often stand at exactly 45 degrees, and there every pixel would choose
// anew in every frame.
vec2 along(vec3 p) {
  vec3 n = abs(cross(dFdx(p), dFdy(p))) * vec3(1., 1.12, .89);
  return n.y > n.x && n.y > n.z ? p.xz : n.x > n.z ? p.zy : p.xy;
}
#ifdef MADE
${stuffGLSL}
#endif
void main() {
  vec3 c = texture2D(uMap, vUv).rgb; c = c * c * c * 4.;
  float bright = max(c.r, max(c.g, c.b));
  // Flames breathe. Only texels brighter than sunlight belong to a flame.
  if (bright > 1.) {
    float id = hash21(floor(vWorld.xz * .9) + floor(vWorld.y * .6));
    float t = uTime * (2. + id * 2.) + id * 60.;
    c *= .94 + .05 * sin(t * 1.3 + id * 9.) * sin(t * .7) + .05 * sin(t * 3.7);
  }
  // No shadow is black under an open sky.
  c += uLift * (1. - min(1., bright * 4.));
  float far = distance(vWorld, cameraPosition);
#ifdef MADE
  c = made(c, far);
#else
  // Up close a texel is as big as a coin, so plaster, stone and wood get their grain here.
  if (uSway == 0. && far < 13. && bright < 1.) {
    vec2 s = along(vWorld), lean = vec2(.45, -.5);
    float relief = noise2(s * 52.) - noise2(s * 52. + lean) + 1.3 * (noise2(s * 15. + 9.) - noise2(s * 15. + 9. + lean * .6));
    c *= 1. + relief * .2 * smoothstep(13., 3., far);
  }
#endif
  // The pointer carries a small light.
  float near = length(vWorld.xz - uTouch.xy);
  float pool = uTouch.z * exp(-near * near * .16) * exp(-vWorld.y * .22);
  c *= 1. + uTouchColor * pool * 1.5;
  if (uGround > 0.) {
    float close = 1. / (1. + far * far * .004);
#ifndef MADE
    c *= 1. + (noise2(vWorld.xz * 34.) - .5) * .34 * close + (noise2(vWorld.xz * 9.) - .5) * .14;
#endif
    // Grains of mica flash as the eye moves past them.
    vec2 cell = floor(vWorld.xz * 46.); float grain = hash21(cell);
    vec3 eye = normalize(cameraPosition - vWorld);
    float flash = pow(max(0., sin(grain * 600. + dot(eye, vec3(37., 61., 43.)) * (4. + grain * 5.) + uTime * .25)), 60.);
    c += step(.965, grain) * flash * close * bright * vec3(5., 3.6, 2.8) * (1. + pool * 3.) * smoothstep(.9, .3, max(fwidth(vWorld.x), fwidth(vWorld.z)) * 46.);
    // Sand smoking along the crests.
    vec2 q = vec2(vWorld.x * .10 + vWorld.z * .16, vWorld.z * .75 - vWorld.x * .5);
    float sheet = fbm2(q + vec2(-uTime * .85, uTime * .12)) * noise2(vWorld.xz * .06 + uTime * .05);
    c += c * smoothstep(.22, .55, sheet) * vec3(.55, .38, .34);
  }
  gl_FragColor = vec4(hazed(c, vWorld), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** How many pieces show each picture right now. */
const showing = new Map<string, number>();

/** A piece of a world with its light already inside the texture. */
export default function Baked({
  name,
  ground = false,
  sway,
  ...props
}: {
  name: string;
  ground?: boolean;
  /** Only for what the wind can move: whether it blows. */
  sway?: boolean;
} & Omit<ThreeElements["group"], "name">) {
  const { scene } = useModel(name);
  const map = useLoader(ImageBitmapLoader, image(name), asIs);
  const geometry = useMemo(() => firstMesh(scene).geometry, [scene]);
  // What the wind pushes may lean out of its own piece.
  const pieces = use(
    inPieces(geometry, +(sway !== undefined), name === "wind")
  );
  useEffect(() => () => pieces.forEach((piece) => piece.dispose()), [pieces]);
  /** Whether its surfaces say what they are made of, see core/stuff.ts. */
  const own = "uv1" in geometry.attributes && "normal" in geometry.attributes;
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        defines: {
          ...(own && { MADE: "" }),
          ...(name.startsWith("room-") && { ROOM: "", TILES: "" }),
          ...(name === "tiles" && { TILES: "" }),
        },
        side: sway ? DoubleSide : FrontSide,
        uniforms: {
          ...air,
          ...(own && stuff),
          uMap: { value: null },
          uSway: { value: +!!sway },
          uGround: { value: +ground },
        },
      }),
    [name, own, sway, ground]
  );
  useEffect(() => () => material.dispose(), [material]);
  const group = useRef<Group>(null);
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const shown = group.current!;
    const { uMap } = material.uniforms;
    let current = true;
    showing.set(name, (showing.get(name) ?? 0) + 1);
    shown.visible = false;
    void queued(async () => {
      if (!current) return;
      // The shader undoes the picture's own curve, see scripts/worlds/bake.py.
      if (own) await layStuff(gl);
      const picture = await pack(gl, map, isWeak() ? 4 : 8);
      if (!current) return picture.dispose();
      uMap.value = picture;
      shown.visible = true;
      // The card has its own copy now.
      map.close();
    });
    return () => {
      current = false;
      uMap.value?.dispose();
      uMap.value = null;
      // Whoever comes back reads the file again. Not sooner: without its entry
      // the next render of this world would load everything a second time,
      // and hide the world while it does. React's strict mode unmounts and
      // mounts again at once, so wait and see whether anybody still shows it.
      showing.set(name, showing.get(name)! - 1);
      setTimeout(() => {
        if (!showing.get(name)) useLoader.clear(ImageBitmapLoader, image(name));
      });
    };
  }, [gl, material, map, name, own]);
  // Nearest first, the ground after the houses: what is hidden costs nothing.
  useFrame(({ camera }) => {
    group.current?.children.forEach((piece, index) => {
      const { center, radius } = pieces[index].boundingSphere!;
      const away = camera.position.distanceTo(center) - radius;
      piece.renderOrder = name === "far" ? 3 : away / 1000 + +ground;
      thin(pieces[index], away);
    });
  });
  return (
    <group ref={group} {...props}>
      {pieces.map((piece, index) => (
        <mesh key={index} geometry={piece} material={material} />
      ))}
    </group>
  );
}
