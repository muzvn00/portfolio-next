import type { ChestId } from "../../lib/catalog/content";

export type ChestKind = "moon" | "star" | "astral" | "nebula" | "pirate";

export const chestKind: Record<ChestId, ChestKind> = {
  frontend: "astral",
  backend: "star",
  mobile: "moon",
  tools: "pirate",
  quality: "star",
  design: "astral",
  ai: "nebula",
};
