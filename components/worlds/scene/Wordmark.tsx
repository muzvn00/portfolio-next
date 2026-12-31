import { useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { air, hazeGLSL, noiseGLSL, skyGLSL } from "../core/air";
import { firstMesh, useModel } from "./Baked";
import Shader from "./Shader";

/**
 * The approved wordmark in polished inox. Its flat faces would mirror a single
 * point of any environment, so the metal is given a slight hammer wave and a
 * night of its own to reflect. The letters stand still, only light moves.
 */
export default function Wordmark() {
  const { scene } = useModel("name");
  const tall = useThree(({ size }) => size.height > size.width);
  const geometry = useMemo(() => firstMesh(scene).geometry, [scene]);
  return (
    <mesh
      geometry={geometry}
      position={tall ? [0.9, 7.7, -17.2] : [4.4, 8.3, -17.2]}
      rotation={[0, -0.1, 0]}
      scale={tall ? 5.6 : 10.5}
    >
      <Shader
        uniforms={air}
        vertexShader={`varying vec3 vWorld, vN, vAt; void main() { vAt = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`}
        fragmentShader={`uniform float uTime; varying vec3 vWorld, vN, vAt;
${noiseGLSL}${skyGLSL}${hazeGLSL}
// Softer where the metal turns faster than pixels can follow, or it would glitter.
float strip(float at, float wide, float soft, float x) { float blur = min(fwidth(x), .6); return smoothstep(wide + soft + blur, wide - blur * .5, abs(x - at)) * (wide + soft) / (wide + soft + blur * .5); }
// What hangs around the letters: night above, a lit horizon, black water, lamps.
vec3 night(vec3 r) {
  float lean = r.y + r.x * .22;
  vec3 c = mix(vec3(.006, .012, .02), vec3(.09, .19, .28), smoothstep(-.05, .5, lean));
  c = mix(c, vec3(.012, .03, .055), smoothstep(.42, .62, lean));
  c += vec3(.95, 1.05, 1.15) * strip(.17, .045, .05, lean);
  c += vec3(.62, .84, 1.) * .55 * strip(.74, .05, .12, lean);
  c += vec3(.10, .62, .85) * .9 * strip(-.24, .03, .10, lean + r.x * .1);
  c += vec3(1., .42, .14) * .7 * strip(-.5, .05, .16, lean);
  c += vec3(1.3, 1.45, 1.6) * strip(sin(uTime * .22) * 1.1, .015, .07, r.x - r.y * .55) * smoothstep(-.4, .2, r.y);
  return c;
}
void main() {
  vec2 p = vAt.xy * vec2(9., 12.); float e = .03;
  vec2 wave = (vec2(exact2(p + vec2(e, 0.)), exact2(p + vec2(0., e))) - exact2(p)) / e;
  p *= 3.1; wave += (vec2(exact2(p + vec2(e, 0.)), exact2(p + vec2(0., e))) - exact2(p)) / e * .25;
  vec3 eye = normalize(vWorld - cameraPosition);
  vec3 n = normalize(normalize(vN) + vec3(wave * .16, 0.));
  vec3 r = reflect(eye, n);
  float edge = pow(1. - max(0., dot(-eye, n)), 4.);
  vec3 c = night(r) * mix(vec3(.80, .88, .94), vec3(1.), edge);
  gl_FragColor = vec4(hazed(c, vWorld), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`}
      />
    </mesh>
  );
}
