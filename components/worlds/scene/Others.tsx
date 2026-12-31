import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { HalfFloatType, Vector3, WebGLRenderTarget, type Group } from "three";
import type { World } from "../../../lib/catalog/world";
import { step, tags, type Someone } from "../core/company";
import { ease, shortest } from "../core/math";
import { rig } from "../core/rig";
import { useNeighbours } from "../hooks/useCompany";
import { heightAt } from "../model/terrain";
import { useModel } from "./Baked";
import { dress } from "./dress";
import { makeGait, pose } from "./pose";

/** Two people keep this much ground between them, however they got there. */
const elbow = 0.85;
/** Beyond this a name would only be a speck. */
const far = 34;
/** Where everybody is drawn right now, to keep them apart. */
const stands = new Map<number, { x: number; z: number }>();
const pin = new Vector3();

/** One of the others, walking where they walk on their own screen. */
function Neighbour({
  someone,
  world,
  indoors,
  hidden,
}: {
  someone: Someone;
  world: World;
  indoors: boolean;
  hidden: boolean;
}) {
  const { id, look } = someone;
  const { scene } = useModel("crowd");
  const worn = JSON.stringify(look);
  const { mesh, joints } = useMemo(
    () => dress(scene, JSON.parse(worn) as Someone["look"]),
    [scene, worn]
  );
  const group = useRef<Group>(null);
  const ready = useRef(false);
  const { gl, camera, scene: all } = useThree();
  useEffect(() => {
    let current = true;
    // Seen only once the graphics card knows how to draw them, or the whole
    // world would stop for whoever comes in first.
    const film = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
    const before = gl.getRenderTarget();
    gl.setRenderTarget(film);
    void gl.compileAsync(mesh, camera, all).then(() => {
      if (current) ready.current = true;
    });
    gl.setRenderTarget(before);
    film.dispose();
    return () => {
      current = false;
      mesh.geometry.dispose();
      mesh.skeleton.dispose();
    };
  }, [gl, camera, all, mesh]);
  useEffect(() => () => void stands.delete(id), [id]);

  const state = useMemo(
    () => ({ gait: makeGait(), x: NaN, z: 0, y: 0, facing: 0, speed: 0 }),
    []
  );
  useFrame(({ clock, camera, size }, rawDelta) => {
    const body = group.current;
    const tag = tags.get(id);
    if (!body) return;
    const [atX, atZ, facing = 0] = someone.at;
    body.visible = ready.current && !hidden && atX !== undefined;
    if (!body.visible) {
      if (tag) tag.style.opacity = "0";
      return;
    }
    const delta = Math.min(rawDelta, 0.05);
    // Nobody is inside anybody: whoever is in the way is drawn beside them.
    let x = atX;
    let z = atZ;
    const apart = (other: { x: number; z: number }) => {
      let dx = x - other.x;
      let dz = z - other.z;
      let away = Math.hypot(dx, dz);
      if (away >= elbow) return;
      if (away < 0.05) {
        [dx, dz] = [Math.sin(id), Math.cos(id)];
        away = 1;
      }
      x = other.x + (dx / away) * elbow;
      z = other.z + (dz / away) * elbow;
    };
    for (const [other, stand] of stands) if (other < id) apart(stand);
    apart(rig.player);

    const jumped =
      Number.isNaN(state.x) || Math.hypot(x - state.x, z - state.z) > 9;
    const ground = (x: number, z: number) =>
      indoors ? 0 : heightAt(world, x, z);
    if (jumped) {
      Object.assign(state, { x, z, y: ground(x, z), facing, speed: 0 });
      state.gait.facing = facing;
    }
    const soft = ease(8, delta);
    const dx = (x - state.x) * soft;
    const dz = (z - state.z) * soft;
    state.x += dx;
    state.z += dz;
    state.y += (ground(state.x, state.z) - state.y) * ease(14, delta);
    state.facing += shortest(facing - state.facing) * ease(10, delta);
    const speed = Math.hypot(dx, dz) / delta;
    state.speed += (Math.min(speed, 7.6) - state.speed) * ease(10, delta);
    stands.set(id, state);
    pose(joints, state.gait, {
      speed: state.speed < 0.08 ? 0 : state.speed,
      facing: state.facing,
      t: clock.elapsedTime + (id % 60),
      delta,
    });
    body.position.set(state.x, state.y, state.z);
    // The model was built looking away from the camera.
    body.rotation.y = state.facing + Math.PI;

    // Too close to the eye there is only cloth to see.
    const away = pin
      .set(state.x, state.y + 1.2, state.z)
      .distanceTo(camera.position);
    if (away < 1.1) body.visible = false;
    if (!tag) return;
    pin.set(state.x, state.y + 2.02, state.z).project(camera);
    const shown = body.visible && pin.z < 1 && away < far;
    tag.style.opacity = shown ? `${Math.min(1, (far - away) / 8)}` : "0";
    if (shown)
      tag.style.transform = `translate(${(((pin.x + 1) / 2) * size.width).toFixed(1)}px, ${(((1 - pin.y) / 2) * size.height).toFixed(1)}px)`;
  });
  return (
    <group ref={group} visible={false}>
      <primitive object={mesh} />
    </group>
  );
}

/** Whoever else is in this place, and the news of one's own steps for them. */
export default function Others({
  world,
  place,
  hidden,
}: {
  world: World;
  place: string | null;
  /** Something is being read: nobody stands in front of it. */
  hidden: boolean;
}) {
  const here = place ? `${world}/${place}` : world;
  const others = useNeighbours((someone) => someone.place === here);
  useFrame(() => {
    const { player, facing, indoors, tunnel } = rig;
    // The spot and the room can arrive a frame apart.
    if (indoors !== !!place || tunnel > 0.9) return;
    step([player.x, player.z, shortest(facing)]);
  });
  return (
    <Suspense fallback={null}>
      {others.map((someone) => (
        <Neighbour
          key={`${someone.id} ${here}`}
          someone={someone}
          world={world}
          indoors={!!place}
          hidden={hidden}
        />
      ))}
    </Suspense>
  );
}
