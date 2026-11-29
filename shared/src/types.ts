export const RESOURCE_KEYS = [
  "gold",
  "food",
  "wood",
  "stone",
  "tickets",
  "heroXp",
  "shards",
] as const;

export type ResourceKey = (typeof RESOURCE_KEYS)[number];

export type ResourceBag = Record<ResourceKey, number>;

export const RESOURCE_LABELS: Record<ResourceKey, string> = {
  gold: "Gold",
  food: "Food",
  wood: "Wood",
  stone: "Stone",
  tickets: "Tickets",
  heroXp: "Hero XP",
  shards: "Shards",
};

export const BUILDING_IDS = [
  "keep",
  "walls",
  "barracks",
  "archeryRange",
  "stables",
  "goldMine",
  "farm",
  "lumberMill",
  "quarry",
  "shrine",
] as const;

export type BuildingId = (typeof BUILDING_IDS)[number];

export const TROOP_IDS = ["swordsman", "archer", "knight", "ram"] as const;

export type TroopId = (typeof TROOP_IDS)[number];

export const RARITIES = ["rare", "epic", "legendary"] as const;

export type Rarity = (typeof RARITIES)[number];

export const ROLES = ["striker", "warden", "marshal", "siege", "mender"] as const;

export type Role = (typeof ROLES)[number];

export const ABILITY_TYPES = ["strike", "rally", "shield", "sunder", "heal"] as const;

export type AbilityType = (typeof ABILITY_TYPES)[number];

export interface CombatAbility {
  name: string;
  type: AbilityType;
  description: string;
  damage: number;
  cooldownSec: number;
  durationSec: number;
  bonus: number;
}

export interface BuildingState {
  level: number;
  upgradeFinishAt: number | null;
}

export interface TroopState {
  count: number;
  tier: number;
  tierUpgradeFinishAt: number | null;
}

export interface GarrisonStack {
  id: string;
  fromUid: string;
  fromName: string;
  troops: Record<TroopId, number>;
  tiers: Record<TroopId, number>;
  arrivedAt: number;
}

export interface TrainingOrder {
  id: string;
  troopId: TroopId;
  count: number;
  finishAt: number;
  startedAt: number;
}

export interface QuestState {
  progress: number;
  claimed: boolean;
}

export interface AchievementState {
  progress: number;
  claimed: boolean;
}

export interface AttackLock {
  battleId: string;
  escrow: Partial<Record<TroopId, number>>;
  expiresAt: number;
  mode: "pvp" | "pve";
  targetId: string;
  crossState?: boolean;
}

export interface PlayerStats {
  troopsTrained: number;
  battlesWon: number;
  battlesLost: number;
  pvpWins: number;
  legendaries: number;
  buildingsStarted: number;
}

export interface PrivateState {
  uid: string;
  stateId: string;
  displayName: string;
  isGuest: boolean;
  isBot: boolean;
  createdAt: number;
  lastResourceAt: number;
  lastDailyKey: string;
  resources: ResourceBag;
  buildings: Record<BuildingId, BuildingState>;
  troops: Record<TroopId, TroopState>;
  /** Soldiers another lord of this kingdom has marched in to help. */
  garrison: GarrisonStack[];
  cosmetics: CosmeticLoadout;
  training: TrainingOrder[];
  pity: number;
  summons: number;
  armyHeroId: string | null;
  campaignCleared: string[];
  quests: Record<string, QuestState>;
  achievements: Record<string, AchievementState>;
  trophies: number;
  attackLock: AttackLock | null;
  pendingLegendaries: number;
  recentAttacks: Record<string, number>;
  stats: PlayerStats;
  lastActionAt: number;
}

export interface HeroRecord {
  id: string;
  name: string;
  title: string;
  story: string;
  rarity: Rarity;
  role: Role;
  origin: "fated" | "described" | "forged" | "bot";
  level: number;
  stars: number;
  atk: number;
  def: number;
  hp: number;
  armyBoost: number;
  ability: CombatAbility;
  power: number;
  prompt: string;
  createdAt: number;
}

/** Cosmetic only. Null is the default painted look. Combat never reads these ids. */
export interface CosmeticLoadout {
  castleSkinId: string | null;
  legionSkinId: string | null;
}

export interface PublicPlayer {
  uid: string;
  stateId: string;
  displayName: string;
  isBot: boolean;
  trophies: number;
  power: number;
  keepLevel: number;
  wallLevel: number;
  lootBand: "meager" | "modest" | "rich" | "overflowing";
  castleSkinId: string | null;
  updatedAt: number;
}

export interface AbilitySig {
  name: string;
  type: AbilityType;
  damage: number;
  cooldownSec: number;
}

export const MAX_KEEP_LEVEL = 25;
export const MAX_BUILDING_LEVEL = 25;
export const MAX_TROOP_TIER = 5;

/** A hall cannot stand taller than the keep. The keep itself stops at 25. */
export function buildingLevelCap(id: BuildingId, keepLevel: number): number {
  if (id === "keep") return MAX_KEEP_LEVEL;
  return Math.min(MAX_KEEP_LEVEL, Math.max(1, keepLevel));
}
export const MAX_HERO_LEVEL = 30;
export const MAX_STARS = 6;
export const PITY_AT = 30;
export const DROP_RATES = { rare: 0.8, epic: 0.17, legendary: 0.03 } as const;

export const STARTER_RESOURCES: ResourceBag = {
  gold: 560,
  food: 400,
  wood: 260,
  stone: 220,
  tickets: 8,
  heroXp: 80,
  shards: 10,
};

export const STARTER_SWORDS = 16;

export function isBuildingId(value: unknown): value is BuildingId {
  return typeof value === "string" && (BUILDING_IDS as readonly string[]).includes(value);
}

export function isTroopId(value: unknown): value is TroopId {
  return typeof value === "string" && (TROOP_IDS as readonly string[]).includes(value);
}

export function isRarity(value: unknown): value is Rarity {
  return value === "rare" || value === "epic" || value === "legendary";
}

export function emptyResources(): ResourceBag {
  return { gold: 0, food: 0, wood: 0, stone: 0, tickets: 0, heroXp: 0, shards: 0 };
}

export function canAfford(have: ResourceBag, cost: ResourceBag): boolean {
  return RESOURCE_KEYS.every((key) => Math.floor(have[key]) >= (cost[key] ?? 0));
}

export function spend(have: ResourceBag, cost: ResourceBag): ResourceBag {
  const next = { ...have };
  for (const key of RESOURCE_KEYS) next[key] -= cost[key] ?? 0;
  return next;
}

export function spendFloor(have: ResourceBag, cost: ResourceBag): ResourceBag {
  const next = { ...have };
  for (const key of RESOURCE_KEYS) next[key] = Math.max(0, next[key] - (cost[key] ?? 0));
  return next;
}

export function grantCapped(have: ResourceBag, add: ResourceBag, caps: ResourceBag): ResourceBag {
  const next = { ...have };
  for (const key of RESOURCE_KEYS) next[key] = Math.min(caps[key], next[key] + (add[key] ?? 0));
  return next;
}
