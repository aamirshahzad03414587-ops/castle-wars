import type { BuildingId, ResourceBag, TroopId } from "./types.js";

export interface BuildingInfo {
  id: BuildingId;
  name: string;
  blurb: string;
  gold: number;
  food: number;
  wood: number;
  stone: number;
  time: number;
}

export const BUILDINGS: Record<BuildingId, BuildingInfo> = {
  keep: {
    id: "keep",
    name: "Keep",
    blurb: "Heart of the castle. It climbs to level 25. No other hall can stand taller than the keep.",
    gold: 100,
    food: 24,
    wood: 60,
    stone: 55,
    time: 18,
  },
  walls: {
    id: "walls",
    name: "Walls",
    blurb: "Crenels, gates, and killing ground. Higher walls soak a siege and shelter the garrison.",
    gold: 70,
    food: 20,
    wood: 40,
    stone: 140,
    time: 18,
  },
  barracks: {
    id: "barracks",
    name: "Barracks",
    blurb: "Drill yard for swordsmen and rams. Each tier needs this hall one level higher, and the keep's gate.",
    gold: 90,
    food: 55,
    wood: 75,
    stone: 50,
    time: 16,
  },
  archeryRange: {
    id: "archeryRange",
    name: "Archery Range",
    blurb: "Butts, bows, and fletchers. Archers cannot train a tier this range has not reached.",
    gold: 85,
    food: 30,
    wood: 90,
    stone: 30,
    time: 16,
  },
  stables: {
    id: "stables",
    name: "Stables",
    blurb: "Hay, harness, and the heavy horse. Knights wait on this hall as much as on the keep.",
    gold: 110,
    food: 70,
    wood: 80,
    stone: 45,
    time: 18,
  },
  goldMine: {
    id: "goldMine",
    name: "Gold Mine",
    blurb: "Veins under the hill. The reason a lord can pay masons, knights, and the shrine.",
    gold: 80,
    food: 20,
    wood: 60,
    stone: 40,
    time: 14,
  },
  farm: {
    id: "farm",
    name: "Farm",
    blurb: "Fields and pens. Armies eat. A hungry yard cannot march.",
    gold: 60,
    food: 12,
    wood: 55,
    stone: 30,
    time: 14,
  },
  lumberMill: {
    id: "lumberMill",
    name: "Lumber Mill",
    blurb: "Saws and river timber. Walls, rams, and halls are hungry for wood.",
    gold: 55,
    food: 16,
    wood: 22,
    stone: 42,
    time: 14,
  },
  quarry: {
    id: "quarry",
    name: "Quarry",
    blurb: "Pale stone cut for gates and keeps. The slowest resource, and the one sieges demand.",
    gold: 55,
    food: 16,
    wood: 48,
    stone: 18,
    time: 14,
  },
  shrine: {
    id: "shrine",
    name: "Hero Shrine",
    blurb: "Tickets, hero XP, and shards from the same blue flame. It also caps how high a hero can climb. Nothing here is bought with real coin.",
    gold: 110,
    food: 30,
    wood: 40,
    stone: 70,
    time: 20,
  },
};

export interface TroopInfo {
  id: TroopId;
  name: string;
  blurb: string;
  atk: number;
  def: number;
  hp: number;
  speed: number;
  range: number;
  cooldown: number;
  wallPressure: number;
  trainSec: number;
  weight: number;
  cost: ResourceBag;
  barracks: number;
}

export const TROOPS: Record<TroopId, TroopInfo> = {
  swordsman: {
    id: "swordsman",
    name: "Swordsman",
    blurb: "Shield and short steel. The line that holds a gate and cuts down rams.",
    atk: 11,
    def: 9,
    hp: 42,
    speed: 0.72,
    range: 6.5,
    cooldown: 8,
    wallPressure: 0.28,
    trainSec: 6,
    weight: 1,
    barracks: 1,
    cost: { gold: 14, food: 9, wood: 0, stone: 0, tickets: 0, heroXp: 0, shards: 0 },
  },
  archer: {
    id: "archer",
    name: "Archer",
    blurb: "Longbows that punish knights before the lines meet. Soft against a shield wall.",
    atk: 14,
    def: 4,
    hp: 24,
    speed: 0.55,
    range: 28,
    cooldown: 9,
    wallPressure: 0.06,
    trainSec: 8,
    weight: 1.15,
    barracks: 1,
    cost: { gold: 18, food: 7, wood: 5, stone: 0, tickets: 0, heroXp: 0, shards: 0 },
  },
  knight: {
    id: "knight",
    name: "Knight",
    blurb: "Heavy horse and plate. They shatter swordsmen and hate a prepared wall.",
    atk: 22,
    def: 16,
    hp: 74,
    speed: 0.46,
    range: 6,
    cooldown: 11,
    wallPressure: 0.2,
    trainSec: 14,
    weight: 1.55,
    barracks: 2,
    cost: { gold: 44, food: 26, wood: 0, stone: 12, tickets: 0, heroXp: 0, shards: 0 },
  },
  ram: {
    id: "ram",
    name: "Siege Ram",
    blurb: "A roofed log meant for gates. Poor in a melee, terrible to masonry.",
    atk: 8,
    def: 7,
    hp: 96,
    speed: 0.32,
    range: 8,
    cooldown: 12,
    wallPressure: 1.65,
    trainSec: 18,
    weight: 1.4,
    barracks: 3,
    cost: { gold: 36, food: 12, wood: 30, stone: 22, tickets: 0, heroXp: 0, shards: 0 },
  },
};

export const MATCHUP: Record<TroopId, Record<TroopId, number>> = {
  swordsman: { swordsman: 1, archer: 1.18, knight: 0.78, ram: 1.32 },
  archer: { swordsman: 0.88, archer: 1, knight: 1.32, ram: 1.05 },
  knight: { swordsman: 1.34, archer: 1.2, knight: 1, ram: 1.12 },
  ram: { swordsman: 0.48, archer: 0.42, knight: 0.46, ram: 0.55 },
};

const TIER_POWER = [1, 1.6, 2.35, 3.3, 4.5];

export function tierMultiplier(tier: number): number {
  const index = Math.min(TIER_POWER.length, Math.max(1, Math.floor(tier))) - 1;
  return TIER_POWER[index] ?? 1;
}

/** T1 is free at the start. Each later tier waits on another 5 keep levels. */
export function keepForTier(tier: number): number {
  if (tier <= 1) return 1;
  return (tier - 1) * 5;
}

/** The matching hall must be at least this level. T3 needs the hall at 3. */
export function hallForTier(tier: number): number {
  return Math.max(1, Math.min(5, Math.floor(tier)));
}

export function trainingHall(id: TroopId): BuildingId {
  if (id === "archer") return "archeryRange";
  if (id === "knight") return "stables";
  if (id === "ram") return "walls";
  return "barracks";
}
