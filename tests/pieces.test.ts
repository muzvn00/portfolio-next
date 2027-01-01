import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { describe, expect, it } from "vitest";
import { inPieces, thin } from "../components/worlds/core/pieces";

/** Boxes of one size on a square field, each a thing of its own. */
function field(count: number, size: number, step: number): BufferGeometry {
  const row = Math.ceil(Math.sqrt(count));
  return mergeGeometries(
    Array.from({ length: count }, (_, i) =>
      new BoxGeometry(size, size, size).translate(
        (i % row) * step,
        0,
        Math.floor(i / row) * step
      )
    )
  );
}

/** Every face by its corners, in an order of its own. */
const faces = (shape: BufferGeometry) => {
  const index = shape.index!;
  return Array.from({ length: index.count / 3 }, (_, i) =>
    [0, 1, 2].map((k) => index.getX(i * 3 + k)).join()
  ).sort();
};

describe("cutting a world into pieces", () => {
  it("keeps every face once, and inside the sphere of its piece", async () => {
    const whole = field(1100, 1, 1.5);
    const before = faces(whole);
    const pieces = await inPieces(whole);
    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.flatMap(faces).sort()).toEqual(before);
    const corner = new Vector3();
    for (const piece of pieces) {
      const { center, radius } = piece.boundingSphere!;
      for (let i = 0; i < piece.index!.count; i++) {
        corner.fromBufferAttribute(
          piece.attributes.position,
          piece.index!.getX(i)
        );
        expect(corner.distanceTo(center)).toBeLessThan(radius + 1e-3);
      }
    }
  });

  it("leaves out only what is smaller than a pixel", async () => {
    const [piece] = await inPieces(
      mergeGeometries([new BoxGeometry(0.01, 0.01, 0.01), new BoxGeometry()])
    );
    thin(piece, 1);
    expect(piece.drawRange.count).toBe(piece.index!.count);
    thin(piece, 60);
    expect(piece.drawRange.count).toBe(6 * 6);
    // What is left is the large box: its corners came second.
    expect(piece.index!.getX(0)).toBeGreaterThanOrEqual(24);
  });

  it("keeps the trunk and part of the leaves of a distant tree", async () => {
    const whole = mergeGeometries([new BoxGeometry(), field(100, 0.1, 0.2)]);
    const { count } = whole.attributes.position;
    // The page reads 1 - y: above zero means no material, which is a leaf.
    whole.setAttribute(
      "uv1",
      new BufferAttribute(
        Float32Array.from({ length: count * 2 }, (_, i) =>
          i % 2 ? (i < 48 ? -3.5 : 0.5) : 0
        ),
        2
      )
    );
    const [piece] = await inPieces(whole, 1, true);
    thin(piece, 10);
    expect(piece.drawRange.count).toBe(piece.index!.count);
    thin(piece, 500);
    expect(piece.drawRange.count / 3).toBe(12 + 1200 * 0.3);
  });
});
