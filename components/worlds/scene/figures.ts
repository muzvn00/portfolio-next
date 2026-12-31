import { useMemo } from "react";
import {
  Color,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { useModel } from "./Baked";

/** Copies a jointed figure, so several can share one file. */
export function useFigure(name: string, tint?: string) {
  const { scene } = useModel(name);
  return useMemo(() => {
    const body = scene.clone(true);
    const joints: Record<string, Object3D> = {};
    body.traverse((object) => {
      joints[object.name] = object;
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      const material = mesh.material as MeshStandardMaterial;
      material.envMapIntensity = material.name === "visor" ? 1.7 : 0.8;
      if (
        tint &&
        material.name === "plain" &&
        !object.name.startsWith("head")
      ) {
        mesh.material = material.clone();
        (mesh.material as MeshStandardMaterial).color = new Color(tint);
      }
    });
    return { body, joints };
  }, [scene, tint]);
}

/** A copy of one thing in a file, so it can lie in several places. */
export function copyOf(scene: Object3D, name: string) {
  const thing = scene.getObjectByName(name)!.clone(true);
  thing.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    (mesh.material as MeshStandardMaterial).envMapIntensity = 0.8;
  });
  return thing;
}

/** Copies of the small things of scripts/worlds/people.py, each at its origin. */
export function useThings(...names: string[]) {
  const { scene } = useModel("things");
  const key = names.join(" ");
  return useMemo(
    () => key.split(" ").map((name) => copyOf(scene, name)),
    [scene, key]
  );
}
