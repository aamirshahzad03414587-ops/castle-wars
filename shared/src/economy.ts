import { BUILDINGS, TROOPS, hallForTier, keepForTier, trainingHall } from "./catalog.js";
import { dayKey } from "./rng.js";
import type { BuildingId, BuildingState, PrivateState, ResourceBag, TroopId, TroopState } from "./types.js";
import {
  BUILDING_IDS,
  MAX_BUILDING_LEVEL,
  MAX_TROOP_TIER,
  STARTER_RESOURCES,
  STARTER_SWORDS,
  TROOP_IDS,
  emptyResources,
} from "./types.js";

const BUILDING_TIME_EXP = 2.65;

export function buildingUpgradeCost(
  id: BuildingId,
  nextLevel: number,
): { cost: ResourceBag; seconds: number } {
  const base = BUILDINGS[id];
  const n = Math.max(1, nextLevel);
  const cost: ResourceBag = {
    gold: Math.round(base.gold * Math.pow(n, 1.72)),
    food: Math.round(base.food * Math.pow(n, 1.5)),
    wood: Math.round(base.wood * Math.pow(n, 1.62)),
    stone: Math.round(base.stone * Math.pow(n, 1.66)),
    tickets: 0,
    heroXp: 0,
    shards: 0,
  };
  const seconds = Math.max(20, Math.round(base.time * Math.pow(n, BUILDING_TIME_EXP)));
  return { cost, seconds };
}

export function tierUpgradeCost(
  troopId: TroopId,
  nextTier: number,
): { cost: ResourceBag; seconds: number } {
  const weight = TROOPS[troopId].weight;
  const n = Math.max(2, nextTier);
  const cost: ResourceBag = {
    gold: Math.round(120 * weight * Math.pow(n, 1.9)),
    food: Math.round(50 * weight * Math.pow(n, 1.65)),
    wood: Math.round(40 * weight * Math.pow(n, 1.75)),
    stone: Math.round(40 * weight * Math.pow(n, 1.75)),
    tickets: 0,
    heroXp: 0,
    shards: 0,
  };
  const seconds = Math.max(25, Math.round(30 * Math.pow(n, 2.4)));
  return { cost, seconds };
}

export function trainCost(troopId: TroopId, count: number, tier = 1): ResourceBag {
  const unit = TROOPS[troopId].cost;
  const mult = Math.pow(1.85, Math.max(0, tier - 1));
  const cost = emptyResources();
  for (const key of Object.keys(cost) as (keyof ResourceBag)[]) {
    cost[key] = Math.round(unit[key] * count * mult);
  }
  return cost;
}

export function tierGate(buildings: PrivateState["buildings"], troopId: TroopId, tier: number): { open: boolean; keepNeed: number; hallNeed: number; hall: BuildingId } {
  const hall = trainingHall(troopId);
  const keepNeed = keepForTier(tier);
  const hallNeed = hallForTier(tier);
  return {
    open: buildings.keep.level >= keepNeed && buildings[hall].level >= hallNeed,
    keepNeed,
    hallNeed,
    hall,
  };
}

export function trainSeconds(troopId: TroopId, count: number, barracksLevel: number): number {
  const speed = 1 + Math.max(0, barracksLevel - 1) * 0.07;
  return Math.max(3, Math.round((TROOPS[troopId].trainSec * count) / speed));
}

export function productionPerHour(buildings: PrivateState["buildings"]): ResourceBag {
  const scale = (base: number, level: number, growth: number) =>
    level <= 0 ? 0 : base * level * Math.pow(growth, level - 1);
  return {
    gold: scale(40, buildings.goldMine.level, 1.12),
    food: scale(36, buildings.farm.level, 1.12),
    wood: scale(28, buildings.lumberMill.level, 1.11),
    stone: scale(24, buildings.quarry.level, 1.11),
    tickets: buildings.shrine.level * 0.08,
    heroXp: buildings.shrine.level * 14,
    shards: buildings.shrine.level * 0.18,
  };
}

export function upkeepPerHour(state: PrivateState): number {
  const weights: Record<TroopId, number> = { swordsman: 0.35, archer: 0.28, knight: 1.05, ram: 0.55 };
  let food = 0;
  for (const id of TROOP_IDS) {
    const tier = state.troops[id].tier;
    const away = (state.garrison ?? []).reduce((sum, stack) => sum + (stack.troops[id] ?? 0), 0);
    const count = state.troops[id].count + (state.attackLock?.escrow[id] ?? 0) + away;
    food += count * weights[id] * (1 + (tier - 1) * 0.18);
  }
  return food;
}

export function storageCaps(buildings: PrivateState["buildings"]): ResourceBag {
  const keep = buildings.keep.level;
  const hall = buildings.shrine.level;
  const cap = 1800 + keep * 900 + keep * keep * 140;
  return {
    gold: cap,
    food: cap,
    wood: cap,
    stone: cap,
    tickets: 999,
    heroXp: 800 + hall * 600,
    shards: 40 + hall * 35,
  };
}

export function carryCap(keepLevel: number): number {
  return 180 + keepLevel * 120;
}

function accrue(state: PrivateState, from: number, to: number): PrivateState {
  if (to <= from) return state;
  const hours = (to - from) / 3_600_000;
  const rate = productionPerHour(state.buildings);
  const caps = storageCaps(state.buildings);
  const resources = { ...state.resources };
  for (const key of ["gold", "wood", "stone", "tickets", "heroXp", "shards"] as const) {
    resources[key] = Math.min(caps[key], resources[key] + rate[key] * hours);
  }
  const foodDelta = (rate.food - upkeepPerHour(state)) * hours;
  resources.food = Math.min(caps.food, Math.max(0, resources.food + foodDelta));
  return { ...state, resources };
}

interface TimedEvent {
  time: number;
  kind: "building" | "tier" | "train";
  id: string;
}

function collectEvents(state: PrivateState, from: number, to: number): TimedEvent[] {
  const events: TimedEvent[] = [];
  for (const id of BUILDING_IDS) {
    const finish = state.buildings[id].upgradeFinishAt;
    if (finish != null && finish <= to) events.push({ time: Math.max(finish, from), kind: "building", id });
  }
  for (const id of TROOP_IDS) {
    const finish = state.troops[id].tierUpgradeFinishAt;
    if (finish != null && finish <= to) events.push({ time: Math.max(finish, from), kind: "tier", id });
  }
  for (const order of state.training) {
    if (order.finishAt <= to) events.push({ time: Math.max(order.finishAt, from), kind: "train", id: order.id });
  }
  events.sort((a, b) => a.time - b.time || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  return events;
}

function applyEvent(state: PrivateState, event: TimedEvent): PrivateState {
  if (event.kind === "building") {
    const id = event.id as BuildingId;
    const building = state.buildings[id];
    if (!building.upgradeFinishAt) return state;
    const buildings = {
      ...state.buildings,
      [id]: { level: Math.min(MAX_BUILDING_LEVEL, building.level + 1), upgradeFinishAt: null },
    };
    return { ...state, buildings };
  }
  if (event.kind === "tier") {
    const id = event.id as TroopId;
    const troop = state.troops[id];
    if (!troop.tierUpgradeFinishAt) return state;
    const troops: PrivateState["troops"] = {
      ...state.troops,
      [id]: { ...troop, tier: Math.min(MAX_TROOP_TIER, troop.tier + 1), tierUpgradeFinishAt: null },
    };
    return { ...state, troops };
  }
  const order = state.training.find((item) => item.id === event.id);
  if (!order) return state;
  const troop = state.troops[order.troopId];
  const troops: PrivateState["troops"] = {
    ...state.troops,
    [order.troopId]: { ...troop, count: troop.count + order.count },
  };
  return {
    ...state,
    troops,
    training: state.training.filter((item) => item.id !== order.id),
    stats: { ...state.stats, troopsTrained: state.stats.troopsTrained + order.count },
  };
}

export function normalizeState(state: PrivateState): PrivateState {
  const buildings = freshBuildings(1);
  const raw = state.buildings as Partial<Record<string, BuildingState>> | undefined;
  for (const id of BUILDING_IDS) {
    const existing = raw?.[id];
    if (existing && typeof existing.level === "number") buildings[id] = { level: existing.level, upgradeFinishAt: existing.upgradeFinishAt ?? null };
  }
  const legacyHall = raw?.heroHall;
  if (legacyHall && buildings.shrine.level < legacyHall.level) {
    buildings.shrine = { level: legacyHall.level, upgradeFinishAt: buildings.shrine.upgradeFinishAt };
  }
  const troops = freshTroops(0);
  for (const id of TROOP_IDS) {
    const existing = state.troops?.[id];
    if (!existing) continue;
    troops[id] = {
      count: Math.max(0, existing.count || 0),
      tier: Math.min(MAX_TROOP_TIER, Math.max(1, existing.tier || 1)),
      tierUpgradeFinishAt: existing.tierUpgradeFinishAt ?? null,
    };
  }
  return {
    ...state,
    buildings,
    troops,
    garrison: Array.isArray(state.garrison) ? state.garrison : [],
    training: state.training ?? [],
    cosmetics: {
      castleSkinId: state.cosmetics?.castleSkinId ?? null,
      legionSkinId: state.cosmetics?.legionSkinId ?? null,
    },
  };
}

export function settleState(state: PrivateState, now: number): PrivateState {
  const normalized = normalizeState(state);
  const from = normalized.lastResourceAt;
  let next = ensureDaily(normalized, dayKey(now));
  const events = collectEvents(next, from, now);
  let cursor = from;
  for (const event of events) {
    if (event.time > cursor) {
      next = accrue(next, cursor, event.time);
      cursor = event.time;
    }
    next = applyEvent(next, event);
  }
  if (cursor < now) next = accrue(next, cursor, now);
  return { ...next, resources: { ...next.resources }, lastResourceAt: now };
}

export function freshBuildings(level = 1): PrivateState["buildings"] {
  const buildings = {} as PrivateState["buildings"];
  for (const id of BUILDING_IDS) buildings[id] = { level, upgradeFinishAt: null };
  return buildings;
}

export function freshTroops(swords = 0): PrivateState["troops"] {
  const troops = {} as PrivateState["troops"];
  for (const id of TROOP_IDS) {
    const troop: TroopState = { count: id === "swordsman" ? swords : 0, tier: 1, tierUpgradeFinishAt: null };
    troops[id] = troop;
  }
  return troops;
}

export function createPlayer(input: {
  uid: string;
  displayName: string;
  isGuest: boolean;
  now: number;
  stateId?: string;
}): PrivateState {
  const day = dayKey(input.now);
  return {
    uid: input.uid,
    stateId: input.stateId ?? "state-001",
    displayName: input.displayName,
    isGuest: input.isGuest,
    isBot: false,
    createdAt: input.now,
    lastResourceAt: input.now,
    lastDailyKey: day,
    resources: { ...STARTER_RESOURCES },
    buildings: freshBuildings(1),
    troops: freshTroops(STARTER_SWORDS),
    training: [],
    garrison: [],
    cosmetics: { castleSkinId: null, legionSkinId: null },
    pity: 0,
    summons: 0,
    armyHeroId: null,
    campaignCleared: [],
    quests: initialQuests(true),
    achievements: initialAchievements(),
    trophies: 120,
    attackLock: null,
    pendingLegendaries: 0,
    recentAttacks: {},
    stats: {
      troopsTrained: 0,
      battlesWon: 0,
      battlesLost: 0,
      pvpWins: 0,
      legendaries: 0,
      buildingsStarted: 0,
    },
    lastActionAt: 0,
  };
}

export function initialQuests(loginReady: boolean): PrivateState["quests"] {
  return {
    daily_login: { progress: loginReady ? 1 : 0, claimed: false },
    daily_train: { progress: 0, claimed: false },
    daily_battle: { progress: 0, claimed: false },
    daily_build: { progress: 0, claimed: false },
    daily_summon: { progress: 0, claimed: false },
  };
}

export function initialAchievements(): PrivateState["achievements"] {
  const ids = [
    "first_stone",
    "drillmaster",
    "blooded",
    "raider",
    "summoner",
    "legend",
    "chapter1",
    "high_walls",
    "renowned",
  ];
  const achievements: PrivateState["achievements"] = {};
  for (const id of ids) achievements[id] = { progress: 0, claimed: false };
  return achievements;
}

export function ensureDaily(state: PrivateState, day: string): PrivateState {
  if (state.lastDailyKey === day) return state;
  return { ...state, lastDailyKey: day, quests: initialQuests(true) };
}

export function buildingBusy(state: PrivateState, now: number): BuildingId | null {
  for (const id of BUILDING_IDS) {
    const finish = state.buildings[id].upgradeFinishAt;
    if (finish != null && finish > now) return id;
  }
  return null;
}

export function tierBusy(state: PrivateState, now: number): TroopId | null {
  for (const id of TROOP_IDS) {
    const finish = state.troops[id].tierUpgradeFinishAt;
    if (finish != null && finish > now) return id;
  }
  return null;
}

export function lootBand(resources: ResourceBag): "meager" | "modest" | "rich" | "overflowing" {
  const sum = resources.gold + resources.food + resources.wood + resources.stone;
  if (sum > 20000) return "overflowing";
  if (sum > 8000) return "rich";
  if (sum > 2200) return "modest";
  return "meager";
}

export function netRates(state: PrivateState): ResourceBag {
  const rate = productionPerHour(state.buildings);
  return { ...rate, food: rate.food - upkeepPerHour(state) };
}
