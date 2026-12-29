import { useEffect, useRef } from "react";
import { advance, useThree } from "@react-three/fiber";
import { measure, quality, timerOf, type Load } from "../core/quality";
import { rig } from "../core/rig";

/**
 * Draws the scene in step with the screen. Time comes from the screen's own
 * clock instead of the moment the script happens to run, so equal frames are
 * equal steps. It also measures the frames, which decides how large the next
 * ones are drawn.
 */
export default function Pulse({
  active,
  onLost,
}: {
  active: boolean;
  /** The graphics card let go of everything, so it has to be built again. */
  onLost: () => void;
}) {
  const gl = useThree((state) => state.gl);
  useEffect(() => {
    const canvas = gl.domElement;
    canvas.addEventListener("webglcontextlost", onLost);
    return () => canvas.removeEventListener("webglcontextlost", onLost);
  }, [gl, onLost]);
  // The scene's clock. It must never run backwards, even after the tab slept:
  // every step would then be negative and the whole picture would turn black.
  const clock = useRef(0);
  useEffect(() => {
    if (!active) return;
    const timer = timerOf(gl.getContext() as WebGL2RenderingContext);
    let frame = 0;
    let last = 0;
    let warming = 6;
    let load: Load | null = null;
    let gaps: number[] = [];
    let costs: number[] = [];
    let spent = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const gap = now - last;
      last = now;
      if (warming && warming--) return;
      clock.current += Math.min(gap, 100) / 1000;
      quality.load = null;
      timer?.begin();
      advance(clock.current);
      // A world that is still loading says nothing about the next minutes.
      const drawn = rig.tunnel || gap > 250 ? null : quality.load;
      timer?.end(drawn);
      timer?.read((tag, cost) => tag === load && costs.push(cost));
      if (drawn !== load) {
        load = drawn;
        gaps = [];
        costs = [];
        spent = 0;
        return;
      }
      if (!load) return;
      gaps.push(gap);
      spent += gap;
      if (spent < 600 || gaps.length < 12) return;
      measure(load, gaps, costs);
      gaps = [];
      costs = [];
      spent = 0;
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [active, gl]);
  return null;
}
