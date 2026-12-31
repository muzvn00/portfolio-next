import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clothes, hangsOn } from "../components/worlds/model/look";

/** The names in the description at the start of a .glb file. */
function namesIn(path: string) {
  const file = readFileSync(path);
  const { nodes } = JSON.parse(
    file.subarray(20, 20 + file.readUInt32LE(12)).toString()
  ) as { nodes: { name: string }[] };
  return nodes.map(({ name }) => name);
}

describe("the model of the other visitors", () => {
  it("has every piece of clothing the visitor can wear", () => {
    expect(namesIn("public/models/worlds/crowd.glb")).toEqual(
      expect.arrayContaining([
        "hips",
        "torso",
        "head",
        ...Object.keys(clothes.coat.layers),
        ...Object.keys(hangsOn),
      ])
    );
  });
});
