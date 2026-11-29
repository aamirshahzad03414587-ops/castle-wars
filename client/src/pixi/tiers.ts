import type { BuildingId } from "@castle-wars/shared";

/** Keep shows five painted stages from level 1 to 25. Other halls show three. */
export function visualStage(id: BuildingId, level: number): number {
  if (id === "keep") {
    if (level >= 20) return 5;
    if (level >= 15) return 4;
    if (level >= 10) return 3;
    if (level >= 5) return 2;
    return 1;
  }
  if (level >= 17) return 3;
  if (level >= 9) return 2;
  return 1;
}

const FILES: Partial<Record<BuildingId, Partial<Record<number, string>>>> = {
  keep: {
    2: "/art/buildings/keep-t2.webp",
    3: "/art/buildings/keep-t3.webp",
    4: "/art/buildings/keep-t4.webp",
    5: "/art/buildings/keep-t5.webp",
  },
  walls: { 2: "/art/buildings/walls-t2.webp", 3: "/art/buildings/walls-t3.webp" },
  barracks: { 2: "/art/buildings/barracks-t2.webp", 3: "/art/buildings/barracks-t3.webp" },
  archeryRange: {
    1: "/art/buildings/archery-t1.webp",
    2: "/art/buildings/archery-t2.webp",
    3: "/art/buildings/archery-t3.webp",
  },
  stables: {
    1: "/art/buildings/stables-t1.webp",
    2: "/art/buildings/stables-t2.webp",
    3: "/art/buildings/stables-t3.webp",
  },
  goldMine: { 2: "/art/buildings/mine-t2.webp", 3: "/art/buildings/mine-t3.webp" },
  farm: { 2: "/art/buildings/farm-t2.webp", 3: "/art/buildings/farm-t3.webp" },
  lumberMill: { 2: "/art/buildings/mill-t2.webp", 3: "/art/buildings/mill-t3.webp" },
  quarry: {
    1: "/art/buildings/quarry-t1.webp",
    2: "/art/buildings/quarry-t2.webp",
    3: "/art/buildings/quarry-t3.webp",
  },
  shrine: { 2: "/art/buildings/shrine-t2.webp", 3: "/art/buildings/shrine-t3.webp" },
};

/** Painted stand-in for this level. Stage 1 of a hall already in the town plate returns null. */
export function stageArt(id: BuildingId, level: number): string | null {
  const stage = visualStage(id, level);
  const files = FILES[id];
  if (!files) return null;
  return files[stage] ?? files[Math.min(stage, 2)] ?? files[1] ?? null;
}

export function tierPortrait(id: BuildingId, level: number): string | null {
  return stageArt(id, Math.max(level, id === "quarry" || id === "archeryRange" || id === "stables" ? 1 : 2));
}
