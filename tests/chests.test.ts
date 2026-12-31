import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { chestIds } from "../lib/catalog/content";

type Node = {
  name: string;
  children?: number[];
  extras?: { when?: number[]; lamp?: number[]; tint?: number[] };
};

/** The description at the start of a .glb file. */
function describeModel(path: string) {
  const file = readFileSync(path);
  return JSON.parse(
    file.subarray(20, 20 + file.readUInt32LE(12)).toString()
  ) as { nodes: Node[] };
}

describe("the chests' model", () => {
  const { nodes } = describeModel("public/models/chests.glb");

  it.each(chestIds)("has a chest for %s that can open", (id) => {
    const chest = nodes.find(({ name }) => name === id);
    expect(chest?.extras?.lamp).toHaveLength(3);
    expect(chest?.extras?.tint).toHaveLength(3);
    const parts = nodes.filter(({ name }) => name.startsWith(id + "-"));
    expect(parts.length).toBeGreaterThan(2);
    for (const { name, extras } of parts) {
      const [from, to] = extras?.when ?? [];
      expect(from, name).toBeGreaterThan(0);
      expect(to, name).toBeGreaterThan(from);
      // Later than this and the part would never arrive.
      expect(to, name).toBeLessThanOrEqual(1);
    }
  });
});
