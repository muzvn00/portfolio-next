import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Matrix3,
  Matrix4,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Sphere,
  Vector3,
  type Mesh,
  type Object3D,
} from "three";
import {
  clothes,
  dyes,
  glasses,
  hangsOn,
  worn,
  type Look,
} from "../model/look";
import type { Joints } from "./pose";

const isJoint = /^(hips|torso|head|(leg|shin|foot|tail|arm|fore)[LR])$/;
/** Everything that somebody may have left at home. */
const isLayer = (name: string) =>
  name in hangsOn || name in clothes.coat.layers || name === "gear";

/** Every other visitor is painted with this: their colours are in the corners. */
const cloth = new MeshStandardMaterial({
  name: "crowd",
  vertexColors: true,
  roughness: 0.74,
  side: DoubleSide,
  envMapIntensity: 0.8,
});

/**
 * Sews crowd.glb into one body with the clothes somebody wears. The visitor's
 * own body is 25 things to draw, because it changes clothes in front of a
 * mirror. This one is a single thing, however many people there are.
 */
export function dress(source: Object3D, look: Look) {
  const set = worn(look, []);
  const dye: Record<string, string> = {
    ...dyes[look.dye],
    ...glasses[look.glass],
  };
  const bones: Bone[] = [];
  const joints: Joints = {};
  const pieces: { mesh: Mesh; to: Matrix4; bone: number }[] = [];

  const visit = (
    object: Object3D,
    parent: Object3D,
    bone: number,
    to: Matrix4
  ) => {
    const { name } = object;
    if (isLayer(name) && !set.has(name)) return;
    if (isJoint.test(name)) {
      const joint = new Bone();
      joint.position.copy(object.position);
      joint.quaternion.copy(object.quaternion);
      parent.add(joint);
      joints[name] = parent = joint;
      bone = bones.push(joint) - 1;
      to = new Matrix4();
    } else to = to.clone().multiply(object.matrix);
    if ((object as Mesh).isMesh)
      pieces.push({ mesh: object as Mesh, to, bone });
    for (const child of object.children) visit(child, parent, bone, to);
  };
  const root = source.getObjectByName("hips")!;
  root.updateWorldMatrix(false, true);
  const body = new Bone();
  visit(root, body, 0, new Matrix4());
  // The second file of clothes lies beside the body until it is worn.
  for (const [layer, joint] of Object.entries(hangsOn)) {
    const piece = source.getObjectByName(layer);
    if (!piece) continue;
    piece.updateMatrix();
    visit(piece, body, bones.indexOf(joints[joint] as Bone), new Matrix4());
  }

  let corners = 0;
  let turns = 0;
  for (const { mesh } of pieces) {
    corners += mesh.geometry.attributes.position.count;
    turns += mesh.geometry.index!.count;
  }
  const position = new Float32Array(corners * 3);
  const normal = new Float32Array(corners * 3);
  const color = new Uint16Array(corners * 3);
  const skinIndex = new Uint8Array(corners * 4);
  const skinWeight = new Uint8Array(corners * 4);
  const index = new Uint32Array(turns);
  const point = new Vector3();
  const tint = new Color();
  const level = new Matrix3();
  let corner = 0;
  let at = 0;
  for (const { mesh, to, bone } of pieces) {
    const { attributes, index: order } = mesh.geometry;
    const material = mesh.material as MeshStandardMaterial;
    tint.copy(material.color);
    if (material.name in dye) tint.set(dye[material.name]);
    level.getNormalMatrix(to);
    for (let i = 0; i < order!.count; i++)
      index[at++] = corner + order!.getX(i);
    for (let i = 0; i < attributes.position.count; i++, corner++) {
      point.fromBufferAttribute(attributes.position, i).applyMatrix4(to);
      point.toArray(position, corner * 3);
      point.fromBufferAttribute(attributes.normal, i).applyMatrix3(level);
      point.normalize().toArray(normal, corner * 3);
      const { color: paint } = attributes;
      color[corner * 3] = tint.r * (paint?.getX(i) ?? 1) * 65535;
      color[corner * 3 + 1] = tint.g * (paint?.getY(i) ?? 1) * 65535;
      color[corner * 3 + 2] = tint.b * (paint?.getZ(i) ?? 1) * 65535;
      skinIndex[corner * 4] = bone;
      skinWeight[corner * 4] = 255;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  geometry.setAttribute("color", new BufferAttribute(color, 3, true));
  geometry.setAttribute("skinIndex", new BufferAttribute(skinIndex, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(skinWeight, 4, true));
  geometry.setIndex(new BufferAttribute(index, 1));

  const mesh = new SkinnedMesh(geometry, cloth);
  mesh.add(body);
  // Every corner is counted from its own joint already.
  mesh.bind(
    new Skeleton(
      bones,
      bones.map(() => new Matrix4())
    ),
    new Matrix4()
  );
  // The arms move, the space around a person does not.
  mesh.boundingSphere = new Sphere(new Vector3(0, 0.95, 0), 1.4);
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, joints };
}
