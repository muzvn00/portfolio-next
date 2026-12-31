import { useMemo } from "react";
import { useTexture } from "@react-three/drei";
import { SRGBColorSpace } from "three";
import { air, hazeGLSL, noiseGLSL, skyGLSL } from "../core/air";
import Shader from "./Shader";

/** A picture that plays quietly: slow drift, scan lines, a flicker of the tube. */
export default function Screen({
  image,
  at,
  width,
  yaw,
}: {
  image: string;
  at: [number, number, number];
  width: number;
  yaw: number;
}) {
  const map = useTexture(image, (texture) => {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
  });
  const uniforms = useMemo(() => ({ ...air, uMap: { value: map } }), [map]);
  return (
    <mesh position={at} rotation={[0, yaw, 0]}>
      <planeGeometry args={[width, (width * 9) / 16]} />
      <Shader
        uniforms={uniforms}
        vertexShader={`varying vec2 vUv; varying vec3 vWorld; void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`}
        fragmentShader={`uniform sampler2D uMap; uniform float uTime; uniform vec3 uTouch; varying vec2 vUv; varying vec3 vWorld;
${noiseGLSL}${skyGLSL}${hazeGLSL}
void main() {
  float breathe = .045 + .035 * sin(uTime * .16);
  vec2 uv = (vUv - .5) * (1. - breathe) + .5 + vec2(sin(uTime * .11), cos(uTime * .13)) * .014;
  float tear = step(.985, exact2(vec2(floor(vUv.y * 24.), floor(uTime * 9.)))) * .006;
  vec3 c = vec3(texture2D(uMap, uv + vec2(tear + .0012, 0.)).r, texture2D(uMap, uv).g, texture2D(uMap, uv - vec2(tear + .0012, 0.)).b);
  c *= (.97 + .03 * sin(vUv.y * 420.)) * (.96 + .04 * exact2(vec2(uTime * 7., 1.)));
  vec2 edge = smoothstep(vec2(0.), vec2(.012, .02), vUv) * smoothstep(vec2(0.), vec2(.012, .02), 1. - vUv);
  gl_FragColor = vec4(hazed(c * 1.75 * edge.x * edge.y, vWorld), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`}
      />
    </mesh>
  );
}
