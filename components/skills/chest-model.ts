import { Mesh, MeshStandardMaterial, type Group } from "three";
import { chestKind } from "./chest-kinds";
import { asset } from "../../lib/asset";
import { createGltfLoader } from "../../lib/gltf-loader";

let pending: Promise<Group> | undefined;
/** The seven chests of scripts/worlds/chests.py, in one file. */
export function loadChests() {
  return (pending ??= createGltfLoader()
    .loadAsync(asset("/models/chests.glb"))
    .then(({ scene }) => {
      const materials = new Map<string, MeshStandardMaterial>();
      scene.traverse((object) => {
        if (
          object instanceof Mesh &&
          object.material instanceof MeshStandardMaterial
        )
          materials.set(object.material.name, object.material);
      });
      for (const id of Object.keys(chestKind)) {
        if (!scene.getObjectByName(id)) throw Error("Missing chest: " + id);
        // Everything that shines is painted in the same picture as the rest.
        const picture = materials.get(id + " paint")?.map;
        for (const kind of ["glow", "light"]) {
          const material = materials.get(`${id} ${kind}`);
          if (picture && material)
            material.map = material.emissiveMap = picture;
        }
      }
      return scene;
    })
    .catch((error) => {
      pending = undefined;
      throw error;
    }));
}
