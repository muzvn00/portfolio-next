import type { MeshStandardMaterial } from "three";
import { layerOf, stuff } from "./stuff";

/**
 * Gives an ordinary material the relief of one picture on the sheet of
 * core/stuff.ts, measured in the thing's own space: pictures per metre, and
 * how deep. `onto` says which way the picture lies.
 */
export function withRelief(
  material: MeshStandardMaterial,
  kind: Parameters<typeof layerOf>[0],
  scale: number,
  depth: number,
  onto: "xy" | "xz" = "xy"
) {
  const picture = layerOf(kind);
  const before = material.onBeforeCompile;
  const up = onto === "xy" ? "vec3(0., 1., 0.)" : "vec3(0., 0., 1.)";
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.uStuff = stuff.uStuff;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec2 vOn; varying vec3 vRight, vUpward;"
      )
      .replace(
        "#include <fog_vertex>",
        `#include <fog_vertex>
vOn = position.${onto} * ${scale.toFixed(3)};
vRight = normalMatrix * vec3(1., 0., 0.); vUpward = normalMatrix * ${up};`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform highp sampler2DArray uStuff; varying vec2 vOn; varying vec3 vRight, vUpward;"
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
vec3 touch = texture(uStuff, vec3(vOn, ${picture.toFixed(1)})).rgb * 2. - 1.;
diffuseColor.rgb *= 1. + touch.z;`
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
normal = normalize(normal + (vRight * touch.x + vUpward * touch.y) * ${depth.toFixed(2)});`
      );
  };
  material.customProgramCacheKey = () =>
    `relief ${kind} ${scale} ${depth} ${onto}`;
  return material;
}
