import { createGltfLoader } from "../../lib/gltf-loader";
import { asset } from "../../lib/asset";
import type { Group } from "three";
import { chestKind, chestKinds } from "./chest-kinds";
let pending: Promise<Group> | undefined;
export function loadEquipment() {
  return (pending ??= createGltfLoader()
    .loadAsync(asset("/models/loot-chest.glb"))
    .then((asset) => {
      for (const name of [
        ...chestKinds.flatMap((kind) => [
          "Chassis_" + kind,
          "HingedLid_" + kind,
        ]),
        ...Object.keys(chestKind).map((id) => "Payload_" + id),
      ]) {
        if (!asset.scene.getObjectByName(name))
          throw Error("Incomplete loot chest: " + name);
      }
      return asset.scene;
    })
    .catch((error) => {
      pending = undefined;
      throw error;
    }));
}
