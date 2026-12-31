import { useEffect, useMemo } from "react";
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
} from "three";
import { air, hazeGLSL, noiseGLSL, skyGLSL } from "../core/air";
import { scatter } from "../core/math";
import Shader from "./Shader";

/** Petals that let go of an old tree, one after the other. */
export default function Petals({
  count,
  at,
  colors,
}: {
  count: number;
  at: [number, number, number];
  colors: [string, string];
}) {
  const uniforms = useMemo(
    () => ({
      ...air,
      uFrom: { value: new Color(colors[0]) },
      uTo: { value: new Color(colors[1]) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fixed for the life of a world
    []
  );
  const geometry = useMemo(() => {
    const shape = new BufferGeometry();
    const corners: number[] = [];
    const seeds: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < count; i++) {
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        corners.push(x, y, i);
        seeds.push(scatter(i), scatter(i + 300), scatter(i + 600));
      }
      const at = i * 4;
      index.push(at, at + 1, at + 2, at, at + 2, at + 3);
    }
    shape.setAttribute("position", new Float32BufferAttribute(corners, 3));
    shape.setAttribute("aSeed", new Float32BufferAttribute(seeds, 3));
    shape.setIndex(index);
    return shape;
  }, [count]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} position={at} frustumCulled={false}>
      <Shader
        uniforms={uniforms}
        side={DoubleSide}
        vertexShader={`attribute vec3 aSeed; uniform float uTime; varying vec3 vWorld; varying float vTone;
void main() {
  float fall = fract(uTime * (.045 + aSeed.z * .04) + aSeed.x), t = uTime + aSeed.y * 40.;
  vec3 at = vec3((aSeed.x - .5) * 9., 4. * (1. - fall), (aSeed.y - .5) * 9.);
  at.x += sin(t * 1.1) * .5 + fall * 1.2; at.z += cos(t * .8) * .4;
  vec2 c = position.xy * vec2(.030, .045); float a = t * 2.1, b = t * 1.4;
  vec3 p = vec3(c.x * cos(a), c.x * sin(a) * .6 + c.y * sin(b), c.y * cos(b) + c.x * .3 * sin(a));
  vTone = aSeed.z;
  vec4 w = modelMatrix * vec4(at + p * smoothstep(0., .05, fall), 1.); vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`}
        fragmentShader={`uniform float uTime; uniform vec3 uFrom, uTo; varying vec3 vWorld; varying float vTone;
${noiseGLSL}${skyGLSL}${hazeGLSL}
void main() {
  gl_FragColor = vec4(hazed(mix(uFrom, uTo, vTone), vWorld), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`}
      />
    </mesh>
  );
}
