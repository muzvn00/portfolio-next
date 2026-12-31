import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BufferAttribute,
  Color,
  IcosahedronGeometry,
  Object3D,
  Vector3,
  type InstancedMesh,
} from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, scatter } from "../core/math";
import { isWeak } from "../core/power";
import { rig } from "../core/rig";
import { pathX } from "../model/villages";

const mossy = new Color("#34502f");
const soaked = new Color("#12181e");
const firstStone = 8.6;
const onPath = 56;
/** Off the path, stones belong to the cells of a grid that follows the visitor. */
const cells = 11;
const cell = 1.06;
const stones = onPath + cells * cells;
/** Stones rise out of the water under the next step and sink behind. */
export default function Stones() {
  const mesh = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const heights = useMemo(() => new Float32Array(stones).fill(-0.4), []);
  const owners = useMemo(() => new Float64Array(cells * cells), []);
  const geometry = useMemo(() => {
    // The corners are shared, or every face would catch the light on its own.
    const ball = new IcosahedronGeometry(1, isWeak() ? 4 : 7);
    ball.deleteAttribute("normal");
    ball.deleteAttribute("uv");
    const stone = mergeVertices(ball);
    ball.dispose();
    const points = stone.attributes.position;
    const p = new Vector3();
    const tone = new Color();
    const tones = new Float32Array(points.count * 3);
    for (let i = 0; i < points.count; i++) {
      p.fromBufferAttribute(points, i);
      const bump =
        1 +
        0.1 * Math.sin(p.x * 3.1 + p.z * 2.3) +
        0.07 * Math.sin(p.z * 5.2 - p.x * 2) +
        0.03 * Math.sin(p.x * 11 + p.y * 9 + p.z * 7) +
        // Cut in layers, like slate.
        0.018 * Math.sin(p.x * 23 - p.z * 17) * Math.sin(p.z * 19 + 2);
      points.setXYZ(
        i,
        p.x * bump,
        Math.sign(p.y) * Math.abs(p.y) ** 0.55 * bump,
        p.z * bump
      );
      // Wet and dark at the waterline, moss in the hollows, worn pale on top.
      const moss =
        Math.sin(p.x * 4.3 + 1) * Math.sin(p.z * 5.1 + p.x * 2) +
        0.5 * Math.sin(p.x * 13 + p.z * 9);
      tone
        .set("#3f4952")
        .lerp(mossy, clamp(moss * 1.3 - 0.1, 0, 1) * 0.85)
        .lerp(soaked, clamp(1.15 - p.y * 2.2, 0, 1));
      tone.toArray(tones, i * 3);
    }
    stone.setAttribute("color", new BufferAttribute(tones, 3));
    stone.computeVertexNormals();
    return stone;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(({ clock }, delta) => {
    const { player } = rig;
    const settle = (
      i: number,
      id: number,
      x: number,
      z: number,
      up: boolean
    ) => {
      heights[i] +=
        ((up ? 0 : -0.36) - heights[i]) *
        (1 - Math.exp(-delta * (up ? 6 : 1.8)));
      dummy.position.set(
        x,
        heights[i] - 0.045 + Math.sin(clock.elapsedTime + i) * 0.006,
        z
      );
      dummy.rotation.y = scatter(id) * 6.3;
      const wide = 0.43 + scatter(id + 40) * 0.12;
      dummy.scale.set(wide * 1.15, 0.12, wide * 0.92);
      dummy.updateMatrix();
      mesh.current?.setMatrixAt(i, dummy.matrix);
    };
    for (let i = 0; i < onPath; i++) {
      const z = firstStone - i * 1.02;
      const x = pathX(z, "muzvn00") + (scatter(i + 3) - 0.5) * 0.34;
      const ahead = player.z - z;
      const near = ahead > -5 && ahead < 5.5 && Math.abs(player.x - x) < 4;
      settle(i, i, x, z, near);
    }
    const middle = (cells - 1) / 2;
    const column = Math.round(player.x / cell) - middle;
    const row = Math.round(player.z / cell) - middle;
    for (let i = 0; i < cells * cells; i++) {
      // Each stone keeps its cell until the visitor is far enough away.
      const a = column + (((((i % cells) - column) % cells) + cells) % cells);
      const b =
        row + ((((Math.floor(i / cells) - row) % cells) + cells) % cells);
      const id = a * 31 + b * 57 + 4000;
      const slot = onPath + i;
      if (owners[i] !== id) {
        owners[i] = id;
        heights[slot] = -0.4;
      }
      const x = (a + (scatter(id) - 0.5) * 0.4) * cell;
      const z = (b + (scatter(id + 9) - 0.5) * 0.4) * cell;
      const away = Math.hypot(x - player.x, z - player.z);
      const free =
        z > firstStone + 0.6 ||
        z < firstStone - onPath * 1.02 ||
        Math.abs(x - pathX(z, "muzvn00")) > 0.95;
      settle(slot, id, x, z, free && away < 1.9 + rig.speed * 0.22);
    }
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={mesh}
      args={[geometry, undefined, stones]}
      receiveShadow
      castShadow
      frustumCulled={false}
    >
      <meshStandardMaterial vertexColors roughness={0.42} metalness={0.04} />
    </instancedMesh>
  );
}
