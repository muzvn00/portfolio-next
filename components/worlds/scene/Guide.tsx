import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { World } from "../../../lib/catalog/world";
import { clamp, ease, shortest } from "../core/math";
import { rig } from "../core/rig";
import type { Spot } from "../model/villages";
import { useFigure } from "./figures";
import { turn } from "./pose";

/** Someone who lives here. Waves from afar, then turns to you and talks. */
export default function Guide({
  world,
  at: [x, z],
  height,
  index,
  tint,
}: {
  world: World;
  at: Spot;
  height: number;
  index: number;
  tint?: string;
}) {
  const { body, joints } = useFigure(
    world === "anas" ? "guide" : "keeper",
    tint
  );
  const group = useRef<Group>(null);
  const mood = useMemo(() => ({ wave: 0, talk: 0, facing: 0, look: 0 }), []);
  useFrame(({ clock, camera }, rawDelta) => {
    if (!group.current) return;
    const delta = Math.min(rawDelta, 0.05);
    const t = clock.elapsedTime + index * 7;
    const dx = rig.player.x - x;
    const dz = rig.player.z - z;
    const away = Math.hypot(dx, dz);
    // Nobody can tell a person from a lantern at this distance, and nobody
    // wants the back of a head between the camera and the visitor.
    const eyeX = camera.position.x - x;
    const eyeZ = camera.position.z - z;
    const alongX = rig.player.x - camera.position.x;
    const alongZ = rig.player.z - camera.position.z;
    const way = clamp(
      -(eyeX * alongX + eyeZ * alongZ) / (alongX ** 2 + alongZ ** 2 + 0.01),
      0,
      1
    );
    const beside = Math.hypot(eyeX + alongX * way, eyeZ + alongZ * way);
    const inTheWay =
      way < 0.85 &&
      Math.hypot(eyeX, eyeZ) < 5 &&
      beside < (group.current.visible ? 0.75 : 1);
    group.current.visible = away < 52 && !inTheWay;
    if (away >= 52) return;
    const soft = ease(3.5, delta);
    mood.wave += (+(away > 6.5 && away < 24) - mood.wave) * soft;
    mood.talk += (+(away <= 6.5) - mood.talk) * soft;
    const toward = away < 26 ? Math.atan2(dx, dz) : 0.5 * Math.sin(t * 0.2);
    mood.facing += shortest(toward - mood.facing) * ease(2, delta);
    mood.look +=
      (clamp(shortest(toward - mood.facing), -0.8, 0.8) - mood.look) *
      ease(6, delta);
    const { wave, talk } = mood;
    const breath = Math.sin(t * 1.5);
    const beat = Math.sin(t * 2.9) * Math.sin(t * 1.3 + 1);
    group.current.rotation.y = mood.facing + Math.PI;
    turn(
      joints.body,
      breath * 0.008 + talk * 0.03 * beat,
      talk * 0.06 * beat,
      Math.sin(t * 0.8) * 0.014
    );
    turn(
      joints.head,
      talk * (0.07 * beat - 0.02),
      mood.look,
      0.05 * Math.sin(t * 0.7) + talk * 0.05 * beat
    );
    // One arm waves or speaks, the other keeps the lantern.
    turn(
      joints.armR,
      wave * 0.35 + talk * (0.5 + 0.22 * beat),
      0,
      0.1 + wave * 2.15 + talk * 0.2
    );
    turn(
      joints.foreR,
      0.15 + talk * (0.95 + 0.4 * Math.sin(t * 3.4) * talk),
      0,
      wave * (0.55 + 0.5 * Math.sin(t * 6))
    );
    turn(joints.armL, 0.28 + 0.03 * breath, 0, -0.1);
    turn(
      joints.foreL,
      0.5 + 0.05 * Math.sin(t * 1.1),
      0,
      0.04 * Math.sin(t * 1.9)
    );
  });
  return (
    <group ref={group} position={[x, height, z]}>
      <primitive object={body} />
    </group>
  );
}
