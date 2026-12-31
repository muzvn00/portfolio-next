import { useEffect, useMemo } from "react";
import {
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  Float32BufferAttribute,
  Vector3,
} from "three";
import { air, hazeGLSL, noiseGLSL, skyGLSL } from "../core/air";
import Shader from "./Shader";

const flow = [
  [-5.6, -0.4, -12.6],
  [-5.2, 2.4, -14.2],
  [-3.4, 5.6, -15.8],
  [-0.6, 6.75, -16.6],
  [3.2, 6.55, -16.5],
  [7.2, 6.7, -17],
  [10.4, 7.5, -17.6],
  [12.6, 10.2, -19.5],
  [14.6, 15, -25],
  [13, 24, -38],
].map(([x, y, z]) => new Vector3(x, y, z));
/** Water that climbs out of the flood, runs under the name and leaves for the sky. */
export default function Current() {
  const geometry = useMemo(() => {
    const curve = new CatmullRomCurve3(flow);
    const along = 260;
    const around = 22;
    const frames = curve.computeFrenetFrames(along);
    const position: number[] = [];
    const normal: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= along; i++) {
      const s = i / along;
      const p = curve.getPointAt(s);
      for (let k = 0; k <= around; k++) {
        const a = (k / around) * Math.PI * 2;
        const n = new Vector3()
          .addScaledVector(frames.normals[i], Math.cos(a))
          .addScaledVector(frames.binormals[i], Math.sin(a));
        position.push(p.x, p.y, p.z);
        normal.push(n.x, n.y, n.z);
        uv.push(s, k / around);
        if (i < along && k < around) {
          const at = i * (around + 1) + k;
          index.push(
            at,
            at + around + 1,
            at + 1,
            at + 1,
            at + around + 1,
            at + around + 2
          );
        }
      }
    }
    const shape = new BufferGeometry();
    const set = (name: string, values: number[], size: number) =>
      shape.setAttribute(name, new Float32BufferAttribute(values, size));
    set("position", position, 3);
    set("normal", normal, 3);
    set("uv", uv, 2);
    shape.setIndex(index);
    return shape;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const uniforms = useMemo(
    () => ({ ...air, uCyan: { value: new Color("#1fb4dc") } }),
    []
  );
  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <Shader
        uniforms={uniforms}
        transparent
        vertexShader={`uniform float uTime; varying vec3 vWorld, vN; varying vec2 vUv;
${noiseGLSL}
float body(vec2 q) {
  float run = q.x * 26. - uTime * 2.3;
  float lobes = noise2(vec2(run, sin(q.y * 6.283) * 1.2 + 4.)) * .9 + noise2(vec2(run * 2.6, cos(q.y * 6.283) * 2.2 + 9.)) * .45;
  return (.07 + .22 * lobes) * smoothstep(0., .05, q.x) * mix(1., .25, smoothstep(.7, 1., q.x));
}
void main() {
  vUv = uv; float r = body(uv);
  vec3 p = position + normal * r;
  p.y += sin(uv.x * 22. - uTime * 1.9) * .07; p.z += cos(uv.x * 17. - uTime * 1.5) * .09;
  float a = body(uv + vec2(.004, 0.)) - r, b = body(uv + vec2(0., .04)) - r;
  vec3 side = normalize(cross(normal, vec3(.3, .2, 1.)));
  vN = normalize(normal - side * b * 9. - vec3(1., .3, 0.) * a * 7.);
  vec4 w = modelMatrix * vec4(p, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
}`}
        fragmentShader={`uniform float uTime; uniform vec3 uCyan; varying vec3 vWorld, vN; varying vec2 vUv;
${noiseGLSL}${skyGLSL}${hazeGLSL}
void main() {
  vec3 n = normalize(vN + (vec3(exact2(vUv * vec2(150., 12.) - vec2(uTime * 7., 0.)), exact2(vUv * vec2(120., 16.) - vec2(uTime * 6., 3.)), .5) - .5) * .7);
  vec3 e = normalize(cameraPosition - vWorld), r = reflect(-e, n);
  float rim = pow(1. - abs(dot(n, e)), 2.2);
  float light = pow(max(0., dot(r, normalize(vec3(-.35, .55, .75)))), 26.) * 3.2 + pow(max(0., dot(r, normalize(vec3(.7, .35, .5)))), 60.) * 4.;
  vec3 c = uCyan * (.16 + .30 * max(0., n.y * .5 + .5)) + skyAt(r.y) * 1.6 * rim + uCyan * rim * .75 + vec3(.8, .95, 1.) * light;
  c += vec3(1., .42, .14) * pow(max(0., -r.y), 4.) * .18;
  gl_FragColor = vec4(hazed(c, vWorld), (.50 + .45 * rim + min(.4, light)) * smoothstep(1., .82, vUv.x) * smoothstep(1., 4.5, distance(cameraPosition, vWorld)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`}
      />
    </mesh>
  );
}
