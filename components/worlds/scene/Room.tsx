import { Suspense, useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  MathUtils,
  Vector3,
  type DirectionalLight,
  type Group,
  type Mesh,
} from "three";
import type { MediumPost } from "../../../lib/feeds/medium";
import Baked from "./Baked";
import Chest from "./Chest";
import { Screen } from "./Flooded";
import { Books, Gallery, Plaques } from "./Pictures";
import { allQueued } from "../core/pack";
import { rig } from "../core/rig";
import { GreatStone } from "./Hidden";
import { content, desk, rooms, television } from "../model/rooms";

const roof = new Vector3(0, 8.5, -5);
/** The letter, once it is on its way: folded, lifted and gone through the roof. */
function Letter({ sent }: { sent: number }) {
  const group = useRef<Group>(null);
  const trail = useRef<Mesh>(null);
  const flight = useRef({ sent, age: 9 });
  useFrame((_, delta) => {
    if (!group.current || !trail.current) return;
    const state = flight.current;
    if (state.sent !== sent) Object.assign(state, { sent, age: 0 });
    state.age += Math.min(delta, 0.05);
    const t = state.age / 3.2;
    group.current.visible = t < 1;
    if (t >= 1) return;
    const lift = MathUtils.smootherstep(t, 0.12, 1) ** 1.5;
    const [x, y, z] = desk.at;
    const turn = t * 7;
    group.current.position.set(
      x + Math.sin(turn) * 0.9 * Math.sin(Math.PI * lift),
      y +
        0.15 +
        (roof.y - y) * lift +
        Math.sin(Math.min(1, t * 8) * Math.PI) * 0.1,
      z + (roof.z - z) * lift + Math.cos(turn) * 0.5 * Math.sin(Math.PI * lift)
    );
    group.current.rotation.set(
      -0.9 + lift * 0.9,
      turn,
      Math.sin(t * 15) * 0.25
    );
    trail.current.scale.setScalar(1 + lift * 1.5);
  });
  return (
    <group ref={group} visible={false}>
      <mesh>
        <boxGeometry args={[0.44, 0.28, 0.012]} />
        <meshStandardMaterial
          color="#f3e4c4"
          emissive="#ffd9a0"
          emissiveIntensity={0.7}
        />
      </mesh>
      <mesh position={[0, 0, 0.012]}>
        <circleGeometry args={[0.035, 20]} />
        <meshStandardMaterial color="#a3210f" />
      </mesh>
      <mesh ref={trail}>
        <sphereGeometry args={[0.3, 16, 12]} />
        <meshBasicMaterial
          color="#ff9a4a"
          transparent
          opacity={0.14}
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </mesh>
      <pointLight color="#ffc48a" intensity={5} distance={5} />
    </group>
  );
}

/** The inside of one building. The door is at the origin. */
export default function Room({
  id,
  open,
  posts,
  poster,
  sent,
  cut,
  onReady,
}: {
  id: string;
  /** The exhibit in use. */
  open: string | null;
  posts: MediumPost[];
  poster: string;
  sent: number;
  /** Whether the stone in the hidden hall is already in two. */
  cut: boolean;
  onReady: () => void;
}) {
  const room = rooms[id];
  const frames = useRef(-1);
  const sun = useRef<DirectionalLight>(null);
  useEffect(() => {
    // The walls go to the graphics card first, the frames count after that.
    void allQueued().then(() => (frames.current = 0));
  }, []);
  useFrame(() => {
    if (sun.current) {
      const { player } = rig;
      sun.current.position.set(player.x + 1.2, 8, player.z + 1.6);
      sun.current.target.position.copy(player);
      sun.current.target.updateMatrixWorld();
    }
    if (frames.current >= 0 && ++frames.current === 3) onReady();
  });
  const dim = id === "gameplay";
  return (
    <>
      <Baked name={`room-${id}`} />
      <hemisphereLight args={[room.light, room.shade, dim ? 1.1 : 2.1]} />
      <directionalLight
        ref={sun}
        color={room.light}
        intensity={dim ? 1.2 : 2.6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-3}
        shadow-camera-right={3}
        shadow-camera-top={3}
        shadow-camera-bottom={-3}
        shadow-camera-near={1}
        shadow-camera-far={14}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, dim ? 0.055 : 0.035, -7]}
        receiveShadow
      >
        <planeGeometry args={[20, 20]} />
        <shadowMaterial color="#1a0a08" opacity={0.42} depthWrite={false} />
      </mesh>
      {id === "about" && <Plaques />}
      {id === "projects" && <Gallery />}
      {id === "writing" && <Books posts={posts} />}
      {id === "skills" && (
        <Suspense fallback={null}>
          {room.exhibits.map((exhibit, index) => (
            <Chest
              key={exhibit.id}
              chest={content.skills[index].chest}
              exhibit={exhibit}
              open={open === exhibit.id}
            />
          ))}
        </Suspense>
      )}
      {id === "contact" && <Letter sent={sent} />}
      {id === "dojo" && <GreatStone cut={cut} />}
      {id === "gameplay" && (
        <Screen image={poster} at={[...television.at]} width={3.54} yaw={0} />
      )}
    </>
  );
}
