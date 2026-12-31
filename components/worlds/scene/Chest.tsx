import { use, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  Color,
  MathUtils,
  Mesh,
  Quaternion,
  Vector3,
  type Group,
  type MeshStandardMaterial,
  type Object3D,
  type PointLight,
} from "three";
import type { ChestId } from "../../../lib/catalog/content";
import { loadChests } from "../../skills/chest-model";
import type { Exhibit } from "../model/rooms";

/** Seconds a chest takes to open and to shut. */
const opening = 1.9;
const shutting = 0.9;

const outBack = (t: number) => 1 + 2 * (t - 1) ** 3 + (t - 1) ** 2;
const unit = (t: number, from: number, to: number) =>
  MathUtils.clamp((t - from) / (to - from), 0, 1);
const vector = (list?: number[]) => new Vector3(...(list ?? [0, 0, 0]));
/** An axis whose length is the angle, as chests.py writes it. */
const spin = (list?: number[]) => {
  const axis = vector(list);
  const angle = axis.length();
  return { axis: axis.normalize(), angle };
};

/** What scripts/worlds/chests.py wrote on each part, ready to use. */
function moving(node: Object3D) {
  const { move, turn, when, grow, inside, arm, swing } = node.userData;
  return {
    node,
    move: vector(move),
    turn: spin(turn),
    when: when as [number, number],
    /** It comes out of nothing. */
    grow: !!grow,
    /** Nobody sees it while the chest is shut, so it is not drawn then. */
    inside: !!inside,
    /** An arm that carries it along a curve. */
    arm: arm ? { from: vector(arm), ...spin(swing) } : null,
    place: node.position.clone(),
    way: node.quaternion.clone(),
  };
}

const red = new Color("#e8551c");
const green = new Color("#1fe05a");
const rotation = new Quaternion();
const carried = new Vector3();

/** One of the seven chests: it opens into something about its skill. */
export default function Chest({
  chest,
  exhibit: { at, yaw },
  open,
}: {
  chest: ChestId;
  exhibit: Exhibit;
  open: boolean;
}) {
  const asset = use(loadChests());
  const body = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const progress = useRef(0);
  const { model, parts, lamp } = useMemo(() => {
    const model = asset.getObjectByName(chest)!.clone(true);
    const parts: ReturnType<typeof moving>[] = [];
    let lamp: MeshStandardMaterial | undefined;
    model.traverse((object) => {
      if (object.userData.when) parts.push(moving(object));
      if (!(object instanceof Mesh)) return;
      const { name } = object.material as MeshStandardMaterial;
      object.castShadow = name !== "lens";
      object.receiveShadow = true;
      // The same chest can stand in the room twice, each with its own lamps.
      if (name === "lamp")
        object.material = lamp ??= (
          object.material as MeshStandardMaterial
        ).clone();
    });
    return { model, parts, lamp };
  }, [asset, chest]);
  useEffect(() => () => lamp?.dispose(), [lamp]);

  const settled = useRef(-1);
  useFrame(({ clock }, rawDelta) => {
    if (!body.current) return;
    const delta = Math.min(rawDelta, 0.05);
    const p = (progress.current = MathUtils.clamp(
      progress.current + (open ? delta / opening : -delta / shutting),
      0,
      1
    ));
    // A shut chest stands still and costs nothing here.
    if (p === 0 && settled.current === 0) return;
    settled.current = p;
    // It rattles and squashes before it opens.
    const shake = open && p < 0.16 ? Math.sin((Math.PI * p) / 0.16) : 0;
    body.current.rotation.z = 0.035 * shake * Math.sin(p * 170);
    body.current.scale.set(
      1 + 0.03 * shake,
      1 - 0.05 * shake,
      1 + 0.03 * shake
    );
    parts.forEach((part, index) => {
      const { node, when, move, turn, arm } = part;
      const share = unit(p, ...when);
      const t =
        arm || !open ? MathUtils.smoothstep(share, 0, 1) : outBack(share);
      node.visible = !part.inside || p > 0.12;
      node.position.copy(part.place);
      if (arm) {
        carried.copy(arm.from).applyAxisAngle(arm.axis, arm.angle * t);
        node.position.add(carried).sub(arm.from);
      } else node.position.addScaledVector(move, t);
      node.quaternion
        .copy(part.way)
        .multiply(rotation.setFromAxisAngle(turn.axis, turn.angle * t));
      if (!part.grow) return;
      node.visible = share > 0;
      node.scale.setScalar(Math.max(t, 0.001));
      // What came out hangs in the air.
      node.position.y +=
        0.012 * share * Math.sin(clock.elapsedTime * 1.6 + index * 1.3);
    });
    const lit = unit(p, 0.2, 0.7);
    if (light.current) light.current.intensity = 2 * lit;
    if (lamp) {
      lamp.color.lerpColors(red, green, p > 0.2 ? 1 : 0);
      lamp.emissive.copy(lamp.color);
    }
  });
  const { lamp: glow, tint } = model.userData as Record<string, number[]>;
  return (
    <group position={[at[0], 0.42, at[2]]} rotation={[0, yaw, 0]} scale={1.05}>
      <group ref={body}>
        <primitive object={model} />
      </group>
      <pointLight
        ref={light}
        position={[glow[0], glow[1] + 0.1, glow[2] + 0.75]}
        color={new Color(...(tint as [number, number, number]))}
        intensity={0}
        distance={4}
        decay={1.7}
      />
    </group>
  );
}
