import { bumpQuest, refreshDerived } from "./progress.js";
import { fail, ok, type Result } from "./result.js";
import { rollRarity } from "./summon.js";
import { TROOPS, BUILDINGS, trainingHall } from "./catalog.js";
import { recordPower } from "./power.js";
import {
  MAX_TROOP_TIER,
  TROOP_IDS,
  buildingLevelCap,
  canAfford,
  grantCapped,
  spend,
  type BuildingId,
  type HeroRecord,
  type PrivateState,
  type ResourceBag,
  type TroopId,
} from "./types.js";
import {
  buildingBusy,
  buildingUpgradeCost,
  settleState,
  storageCaps,
  tierBusy,
  tierGate,
  tierUpgradeCost,
  trainCost,
  trainSeconds,
} from "./economy.js";
import { heroAscendCost, heroLevelCap, heroLevelCost, levelRequiredForStar } from "./heroes.js";

function touch(state: PrivateState, now: number): PrivateState {
  return { ...state, lastActionAt: now };
}

export function assertPace(state: PrivateState, now: number): Result<true> {
  if (now - state.lastActionAt < 350) return fail("The castle is still catching its breath.");
  return ok(true);
}

export function startBuildingUpgrade(
  state: PrivateState,
  buildingId: BuildingId,
  now: number,
): Result<{ state: PrivateState; finishAt: number; seconds: number; cost: ResourceBag }> {
  const building = state.buildings[buildingId];
  if (!building) return fail("Unknown hall.");
  const cap = buildingLevelCap(buildingId, state.buildings.keep.level);
  if (building.level >= cap) {
    return fail(buildingId === "keep" ? "The keep has reached level 25." : "Raise the keep before this hall can climb higher.");
  }
  if (building.upgradeFinishAt && building.upgradeFinishAt > now) return fail("That work is already underway.");
  if (buildingBusy(state, now)) return fail("Your mason is already at work on another hall.");
  const nextLevel = building.level + 1;
  if (buildingId !== "keep" && nextLevel > state.buildings.keep.level) {
    return fail("A hall cannot stand taller than the keep.");
  }
  const quote = buildingUpgradeCost(buildingId, nextLevel);
  if (!canAfford(state.resources, quote.cost)) return fail("The stores can't bear that cost.");
  const finishAt = now + quote.seconds * 1000;
  let next: PrivateState = {
    ...state,
    resources: spend(state.resources, quote.cost),
    buildings: { ...state.buildings, [buildingId]: { ...building, upgradeFinishAt: finishAt } },
    stats: { ...state.stats, buildingsStarted: state.stats.buildingsStarted + 1 },
  };
  next = bumpQuest(next, "daily_build", 1);
  next = refreshDerived(touch(next, now));
  return ok({ state: next, finishAt, seconds: quote.seconds, cost: quote.cost });
}

export function startTraining(
  state: PrivateState,
  troopId: TroopId,
  count: number,
  now: number,
): Result<{ state: PrivateState; finishAt: number; seconds: number; cost: ResourceBag }> {
  if (!Number.isInteger(count) || count < 1 || count > 30) return fail("Train between 1 and 30 at a time.");
  const info = TROOPS[troopId];
  const tier = state.troops[troopId].tier;
  const gate = tierGate(state.buildings, troopId, tier);
  if (!gate.open) {
    return fail(`${info.name} tier ${tier} needs Keep Lv ${gate.keepNeed} and ${BUILDINGS[gate.hall].name} Lv ${gate.hallNeed}.`);
  }
  const hallLevel = state.buildings[trainingHall(troopId)].level;
  const active = state.training.filter((order) => order.finishAt > now);
  if (active.length >= hallLevel + 1) return fail("The training yard is full.");
  const cost = trainCost(troopId, count, tier);
  if (!canAfford(state.resources, cost)) return fail("The stores can't bear that muster.");
  const seconds = trainSeconds(troopId, count, hallLevel);
  const lastFinish = active.reduce((max, order) => Math.max(max, order.finishAt), now);
  const startedAt = Math.max(now, lastFinish);
  const finishAt = startedAt + seconds * 1000;
  const order = { id: `t_${startedAt}_${troopId}_${count}_${active.length}`, troopId, count, startedAt, finishAt };
  let next: PrivateState = {
    ...state,
    resources: spend(state.resources, cost),
    training: [...state.training, order],
  };
  next = bumpQuest(next, "daily_train", count);
  next = refreshDerived(touch(next, now));
  return ok({ state: next, finishAt, seconds, cost });
}

export function startTierUpgrade(
  state: PrivateState,
  troopId: TroopId,
  now: number,
): Result<{ state: PrivateState; finishAt: number; seconds: number; cost: ResourceBag }> {
  const troop = state.troops[troopId];
  if (troop.tier >= MAX_TROOP_TIER) return fail("That company has reached its last tier.");
  if (troop.tierUpgradeFinishAt && troop.tierUpgradeFinishAt > now) return fail("They are already drilling.");
  if (tierBusy(state, now)) return fail("The drillmaster is sworn to another company.");
  const nextTier = troop.tier + 1;
  const gate = tierGate(state.buildings, troopId, nextTier);
  if (!gate.open) {
    return fail(`Tier ${nextTier} needs Keep Lv ${gate.keepNeed} and ${BUILDINGS[gate.hall].name} Lv ${gate.hallNeed}.`);
  }
  const quote = tierUpgradeCost(troopId, nextTier);
  if (!canAfford(state.resources, quote.cost)) return fail("The stores can't bear that drill.");
  const finishAt = now + quote.seconds * 1000;
  const next = refreshDerived(
    touch(
      {
        ...state,
        resources: spend(state.resources, quote.cost),
        troops: { ...state.troops, [troopId]: { ...troop, tierUpgradeFinishAt: finishAt } },
      },
      now,
    ),
  );
  return ok({ state: next, finishAt, seconds: quote.seconds, cost: quote.cost });
}

export function levelUpHero(
  state: PrivateState,
  hero: HeroRecord,
  now: number,
): Result<{ state: PrivateState; hero: HeroRecord }> {
  if (hero.level >= heroLevelCap(state.buildings.shrine.level)) {
    return fail("Expand the hero hall before they can learn more.");
  }
  const cost = heroLevelCost(hero.level, hero.rarity);
  if (!canAfford(state.resources, cost)) return fail("Not enough gold, food, XP, or material.");
  const leveled: HeroRecord = { ...hero, level: hero.level + 1 };
  leveled.power = recordPower(leveled);
  const next = refreshDerived(touch({ ...state, resources: spend(state.resources, cost) }, now));
  return ok({ state: next, hero: leveled });
}

export function ascendHero(
  state: PrivateState,
  hero: HeroRecord,
  now: number,
): Result<{ state: PrivateState; hero: HeroRecord }> {
  if (hero.stars >= 6) return fail("This hero already wears six stars.");
  const nextStar = hero.stars + 1;
  const needed = levelRequiredForStar(nextStar);
  if (hero.level < needed) return fail(`Reach level ${needed} before star ${nextStar}.`);
  const cost = heroAscendCost(hero.stars, hero.rarity);
  if (!canAfford(state.resources, cost)) return fail("The ascension wants more shards and stores than you hold.");
  const ascended: HeroRecord = { ...hero, stars: nextStar };
  ascended.power = recordPower(ascended);
  const next = refreshDerived(touch({ ...state, resources: spend(state.resources, cost) }, now));
  return ok({ state: next, hero: ascended });
}

export function assignCommander(state: PrivateState, heroId: string | null, now: number): PrivateState {
  return touch({ ...state, armyHeroId: heroId }, now);
}

export function performSummon(
  state: PrivateState,
  count: number,
  rng: () => number,
  now: number,
): Result<{ state: PrivateState; rolls: ("rare" | "epic" | "legendary")[] }> {
  if (state.pendingLegendaries > 0) return fail("Forge the Legendary waiting at the shrine before you draw again.");
  if (count !== 1 && count !== 10) return fail("Summon once, or summon ten.");
  if (Math.floor(state.resources.tickets) < count) return fail("Not enough tickets.");
  let pity = state.pity;
  const rolls: ("rare" | "epic" | "legendary")[] = [];
  let pending = 0;
  for (let i = 0; i < count; i++) {
    const rolled = rollRarity(pity, rng);
    pity = rolled.pity;
    rolls.push(rolled.rarity);
    if (rolled.rarity === "legendary") pending += 1;
  }
  let next: PrivateState = {
    ...state,
    resources: { ...state.resources, tickets: state.resources.tickets - count },
    pity,
    summons: state.summons + count,
    pendingLegendaries: state.pendingLegendaries + pending,
    stats: { ...state.stats, legendaries: state.stats.legendaries + pending },
  };
  next = bumpQuest(next, "daily_summon", count);
  next = refreshDerived(touch(next, now));
  return ok({ state: next, rolls });
}

export function beginMarch(
  state: PrivateState,
  input: {
    counts: Partial<Record<TroopId, number>>;
    now: number;
    targetKey: string;
    mode: "pvp" | "pve";
    battleId: string;
  },
): Result<{ state: PrivateState; escrow: Record<TroopId, number> }> {
  if (state.attackLock && state.attackLock.expiresAt > input.now) return fail("Your army is already in the field.");
  const previous = state.recentAttacks[input.targetKey] ?? 0;
  const wait = input.mode === "pvp" ? 90_000 : 12_000;
  if (input.now - previous < wait) return fail("That gate is still braced. Give it a moment.");
  const escrow = {} as Record<TroopId, number>;
  let total = 0;
  const troops = { ...state.troops };
  for (const id of TROOP_IDS) {
    const asked = input.counts[id] ?? 0;
    if (!Number.isInteger(asked) || asked < 0) return fail("Send a whole number of soldiers.");
    if (asked > troops[id].count) return fail(`You don't have ${asked} ${TROOPS[id].name.toLowerCase()}s at home.`);
    escrow[id] = asked;
    total += asked;
    troops[id] = { ...troops[id], count: troops[id].count - asked };
  }
  if (total <= 0) return fail("Send at least one soldier.");
  const foodCost: ResourceBag = {
    gold: 0,
    food: 8 + Math.floor(total / 8),
    wood: 0,
    stone: 0,
    tickets: 0,
    heroXp: 0,
    shards: 0,
  };
  if (!canAfford(state.resources, foodCost)) return fail("The march needs more food than the stores hold.");
  const next = touch(
    {
      ...state,
      troops,
      resources: spend(state.resources, foodCost),
      attackLock: {
        battleId: input.battleId,
        escrow,
        expiresAt: input.now + 15 * 60 * 1000,
        mode: input.mode,
        targetId: input.targetKey,
      },
      recentAttacks: { ...state.recentAttacks, [input.targetKey]: input.now },
    },
    input.now,
  );
  return ok({ state: next, escrow });
}

export function applyBattleReturn(
  state: PrivateState,
  input: {
    losses: Partial<Record<TroopId, number>>;
    loot: ResourceBag;
    trophies: number;
    won: boolean;
    mode: "pvp" | "pve";
    stageId?: string;
    now: number;
  },
): PrivateState {
  const escrow = state.attackLock?.escrow ?? {};
  const troops = { ...state.troops };
  for (const id of TROOP_IDS) {
    const sent = escrow[id] ?? 0;
    const lost = Math.min(sent, Math.max(0, input.losses[id] ?? 0));
    troops[id] = { ...troops[id], count: troops[id].count + (sent - lost) };
  }
  const cleared = [...state.campaignCleared];
  if (input.won && input.mode === "pve" && input.stageId && !cleared.includes(input.stageId)) cleared.push(input.stageId);
  let next: PrivateState = {
    ...state,
    troops,
    attackLock: null,
    resources: grantCapped(state.resources, input.loot, storageCaps(state.buildings)),
    trophies: Math.max(0, state.trophies + input.trophies),
    campaignCleared: cleared,
    stats: {
      ...state.stats,
      battlesWon: state.stats.battlesWon + (input.won ? 1 : 0),
      battlesLost: state.stats.battlesLost + (input.won ? 0 : 1),
      pvpWins: state.stats.pvpWins + (input.won && input.mode === "pvp" ? 1 : 0),
    },
  };
  if (input.won) next = bumpQuest(next, "daily_battle", 1);
  return refreshDerived(touch(next, input.now));
}

export function settled(state: PrivateState, now: number): PrivateState {
  return refreshDerived(settleState(state, now));
}

