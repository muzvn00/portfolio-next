import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
} from "react";
import { Canvas } from "@react-three/fiber";
import { AgXToneMapping, ShaderChunk } from "three";
import type { World } from "../../../lib/catalog/world";
import { preloadWorld } from "./Baked";
import BlackHoles from "./BlackHoles";
import Film from "./Film";
import Pulse from "./Pulse";
import { Tunnel, type End } from "./Wormhole";
import WorldScene from "./WorldScene";

export type Stage = "gate" | World;

// One pixel that is not a number would spread through the glare and turn the
// whole picture black, so no material here may write one.
const guard = "\ngl_FragColor = clamp(gl_FragColor, 0., 64.);";
if (!ShaderChunk.tonemapping_fragment.endsWith(guard))
  ShaderChunk.tonemapping_fragment += guard;

export default function WorldsCanvas({
  stage,
  from,
  to,
  active,
  aim,
  ...world
}: {
  stage: Stage;
  /** Both ends of the wormhole being travelled. */
  from: End;
  to: End;
  active: boolean;
  aim: World | null;
} & Omit<ComponentProps<typeof WorldScene>, "world" | "children">) {
  const [lives, setLives] = useState(0);
  const revive = useCallback(() => setLives((count) => count + 1), []);
  useEffect(() => {
    if (aim) preloadWorld(aim);
  }, [aim]);
  // The canvas always has the pixels of the screen. What is drawn into it may be
  // smaller, see quality.ts; past two for each point nobody sees a difference.
  const dpr = useMemo(
    () =>
      Math.min(
        window.devicePixelRatio,
        2,
        Math.sqrt(8.4e6 / (window.innerWidth * window.innerHeight))
      ),
    []
  );
  return (
    <Canvas
      key={lives}
      dpr={dpr}
      shadows="percentage"
      frameloop="never"
      camera={{ near: 0.1, far: 400, fov: 40 }}
      onCreated={({ gl }) => {
        // Asking whether a shader compiled makes the page wait for it.
        gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
      }}
      gl={{
        toneMapping: AgXToneMapping,
        toneMappingExposure: 0.82,
        powerPreference: "high-performance",
        // Both scenes smooth their own edges.
        antialias: false,
        depth: false,
        stencil: false,
      }}
    >
      <Pulse active={active} onLost={revive} />
      <Suspense fallback={null}>
        {stage === "gate" ? (
          <BlackHoles still={!world.motion} onReady={world.onReady} />
        ) : (
          <WorldScene key={stage} world={stage} {...world}>
            <Film world={stage} />
          </WorldScene>
        )}
      </Suspense>
      <Tunnel from={from} to={to} />
    </Canvas>
  );
}
