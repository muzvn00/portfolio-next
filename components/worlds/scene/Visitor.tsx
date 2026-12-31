import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group, Mesh, MeshStandardMaterial, Object3D } from "three";
import { step } from "../core/ambience";
import { clamp, ease, shortest } from "../core/math";
import { rig } from "../core/rig";
import {
  clothes,
  dyes,
  glasses,
  hangsOn,
  isSpare,
  worn,
  type Dyed,
  type Look,
} from "../model/look";
import type { Secret } from "../model/secrets";
import { useFigure, useThings } from "./figures";
import { makeGait, pose, turn } from "./pose";

type Parts = Record<string, Object3D>;
/** The second file of clothes, fetched once somebody wants to wear it. */
function Spare({ onHung }: { onHung: (parts: Parts) => void }) {
  const { joints } = useFigure("wardrobe");
  useEffect(() => onHung(joints), [joints, onHung]);
  return null;
}

/** The visitor. Every joint is posed here, from distance walked, never from time. */
export default function Visitor({
  hidden = false,
  found,
  look,
}: {
  /** Out of the picture while something is being read. */
  hidden?: boolean;
  /** What was found can be worn. */
  found: Secret[];
  look: Look;
}) {
  const { body, joints } = useFigure("visitor");
  const [spare, setSpare] = useState<Parts | null>(null);
  // Once fetched the clothes stay: a second copy would leave the first one
  // hanging on the joints, out of reach, so two hats could show at once.
  const [dressing, setDressing] = useState(false);
  if (!dressing && isSpare(look)) setDressing(true);
  const [sheathed, sheath, mask, drawn] = useThings(
    "blade",
    "sheath",
    "mask",
    "blade"
  );
  const owned = found.includes("sword");
  useEffect(() => {
    // At the left hip, edge up, the way it is carried.
    for (const part of [sheathed, sheath]) {
      part.position.set(-0.27, 0.05, -0.1);
      part.rotation.set(-1.05, 0, -0.08);
      joints.hips?.add(part);
    }
    drawn.position.set(0.022, -0.29, -0.02);
    drawn.visible = false;
    joints.foreR?.add(drawn);
    // Carved around the middle of the helmet, so it sits on the face.
    mask.position.set(0, 0.185, 0);
    joints.head?.add(mask);
    for (const [layer, joint] of Object.entries(hangsOn))
      if (spare?.[layer]) joints[joint]?.add(spare[layer]);
  }, [joints, sheathed, sheath, mask, drawn, spare]);
  useEffect(() => {
    // Until the other clothes are here, he keeps on what he has.
    const set = worn(
      spare ? look : { ...look, clothes: "coat", hat: "none" },
      found
    );
    const show = (part: Object3D | undefined, name: string) => {
      if (part) part.visible = set.has(name);
    };
    for (const layer of Object.keys(clothes.coat.layers))
      show(joints[layer], layer);
    show(joints.gear, "gear");
    for (const layer of Object.keys(hangsOn)) show(spare?.[layer], layer);
    show(mask, "mask");
    show(mask.getObjectByName("ears"), "ears");
    show(sheath, "sheath");
    show(sheathed, "sheath");
    const dye: Record<Dyed, string> = {
      ...dyes[look.dye],
      ...glasses[look.glass],
    };
    for (const part of [body, ...Object.values(spare ?? {})])
      part.traverse((object) => {
        const material = (object as Mesh).material as
          | MeshStandardMaterial
          | undefined;
        if (material && material.name in dye)
          material.color.set(dye[material.name as Dyed]);
      });
  }, [body, joints, spare, mask, sheath, sheathed, look, found]);
  const group = useRef<Group>(null);
  const gait = useMemo(() => ({ ...makeGait(), look: 0, tilt: 0 }), []);
  useFrame(({ clock, camera }, rawDelta) => {
    if (!group.current) return;
    const delta = Math.min(rawDelta, 0.05);
    const t = clock.elapsedTime;
    const { speed, facing, player } = rig;
    // With its back to a wall the camera looks past the visitor, not into them.
    group.current.parent!.visible =
      !hidden &&
      Math.hypot(
        camera.position.x - player.x,
        camera.position.y - player.y - 1.3,
        camera.position.z - player.z
      ) > 1.5;
    // Down on the knees for a cat on the ground, a bow for one on a stool.
    const { stroke } = rig;
    const low = stroke * (rig.strokeUp > 0.3 ? 0.35 : 1);
    const foot = Math.floor(gait.phase / Math.PI + 0.5);
    const { walk, run, still, bob } = pose(joints, gait, {
      speed,
      facing,
      t,
      delta,
      low,
      stroke,
    });
    if (speed > 0.8 && Math.floor(gait.phase / Math.PI + 0.5) !== foot) step();
    rig.bob = bob;
    if (owned) {
      const { cut } = rig;
      sheathed.visible = look.sword && !cut;
      drawn.visible = cut > 0;
      // From over the shoulder down to the other side.
      if (cut) {
        turn(joints.armR, 0.5 + 2.3 * cut, 0, 0.5 * cut - 0.35);
        turn(joints.foreR, 0.25 + 0.5 * cut);
      }
    }
    if (stroke > 0.01) {
      // The hand goes over the head and down the back, again and again.
      const reach = Math.sin(t * 2.6);
      turn(joints.armR, stroke * (0.74 + 0.1 * reach), 0, stroke * 0.12);
      turn(joints.foreR, 0.22 + stroke * (0.35 + 0.22 * reach), 0, 0);
    }

    // The helmet follows the pointer, or the way ahead.
    const pointed = rig.pointer.x < 5;
    const posing = rig.posing;
    const aside = pointed
      ? rig.pointer.x * 0.9
      : Math.sin(t * 0.4) * 0.35 * still;
    const want = posing
      ? aside * 0.6
      : clamp(shortest(Math.PI - rig.yaw - aside - facing), -1, 1);
    gait.look += (want - gait.look) * ease(5, delta);
    gait.tilt +=
      ((pointed ? rig.pointer.y * 0.4 : 0) - gait.tilt) * ease(5, delta);
    turn(
      joints.head,
      gait.tilt * (1 - stroke) + (0.04 + 0.14 * run) * walk - stroke * 0.2,
      gait.look * (1 - stroke),
      gait.look * -0.12
    );

    group.current.position.copy(player);
    // The model was built looking away from the camera.
    group.current.rotation.y = facing + Math.PI;
  });
  return (
    <group>
      <group ref={group}>
        <primitive object={body} />
      </group>
      {dressing && (
        <Suspense fallback={null}>
          <Spare onHung={setSpare} />
        </Suspense>
      )}
    </group>
  );
}
