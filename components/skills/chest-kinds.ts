import type { ChestId } from "../../lib/catalog/content";

export const chestKinds = [
  "moon",
  "star",
  "astral",
  "nebula",
  "pirate",
] as const;
export type ChestKind = (typeof chestKinds)[number];

export const chestKind: Record<ChestId, ChestKind> = {
  frontend: "astral",
  backend: "star",
  mobile: "moon",
  tools: "pirate",
  quality: "star",
  design: "astral",
  ai: "nebula",
};
