import { describe, expect, it } from "vitest";
import {
  MAX_BUILDING_LEVEL,
  STARTER_RESOURCES,
  buildingUpgradeCost,
  canAfford,
  createPlayer,
  heroAscendCost,
  heroLevelCost,
  materializeBots,
  playerPower,
  productionPerHour,
  settleState,
  startBuildingUpgrade,
  startTierUpgrade,
  startTraining,
  storageCaps,
  tierUpgradeCost,
  trainCost,
} from "../shared/src/index.js";

const now = Date.parse("2026-06-01T12:00:00Z");

function addCost(a: typeof STARTER_RESOURCES, b: typeof STARTER_RESOURCES) {
  return {
    gold: a.gold + b.gold,
    food: a.food + b.food,
    wood: a.wood + b.wood,
    stone: a.stone + b.stone,
    tickets: a.tickets + b.tickets,
    heroXp: a.heroXp + b.heroXp,
    shards: a.shards + b.shards,
  };
}

describe("resource economy", () => {
  it("makes every upgrade path cost more at the next step", () => {
    for (let level = 2; level < MAX_BUILDING_LEVEL; level++) {
      const current = buildingUpgradeCost("keep", level);
      const next = buildingUpgradeCost("keep", level + 1);
      expect(next.cost.gold).toBeGreaterThan(current.cost.gold);
      expect(next.cost.stone).toBeGreaterThan(current.cost.stone);
      expect(next.seconds).toBeGreaterThan(current.seconds);
    }
    for (let tier = 2; tier < 5; tier++) {
      expect(tierUpgradeCost("knight", tier + 1).cost.gold).toBeGreaterThan(tierUpgradeCost("knight", tier).cost.gold);
    }
    for (let level = 1; level < 20; level++) {
      expect(heroLevelCost(level + 1, "epic").heroXp).toBeGreaterThan(heroLevelCost(level, "epic").heroXp);
      expect(heroLevelCost(level + 1, "epic").gold).toBeGreaterThan(heroLevelCost(level, "epic").gold);
    }
    for (let star = 1; star < 5; star++) {
      expect(heroAscendCost(star + 1, "legendary").shards).toBeGreaterThan(heroAscendCost(star, "legendary").shards);
    }
  });

  it("spends gold, food, wood, stone, hero XP, and shards across upgrade kinds", () => {
    const hall = buildingUpgradeCost("shrine", 4);
    expect(hall.cost.gold).toBeGreaterThan(0);
    expect(hall.cost.food).toBeGreaterThan(0);
    expect(hall.cost.wood).toBeGreaterThan(0);
    expect(hall.cost.stone).toBeGreaterThan(0);
    const tier = tierUpgradeCost("ram", 4);
    expect(tier.cost.wood).toBeGreaterThan(0);
    expect(tier.cost.stone).toBeGreaterThan(0);
    const level = heroLevelCost(10, "legendary");
    expect(level.heroXp).toBeGreaterThan(0);
    expect(level.wood).toBeGreaterThan(0);
    expect(level.stone).toBeGreaterThan(0);
    expect(heroAscendCost(2, "rare").shards).toBeGreaterThan(0);
    expect(trainCost("archer", 5).wood).toBeGreaterThan(0);
    expect(trainCost("knight", 2).stone).toBeGreaterThan(0);
  });

  it("forces a new castle to choose instead of buying the whole yard", () => {
    const player = createPlayer({ uid: "aamir", displayName: "Aamir", isGuest: false, now });
    const keep = buildingUpgradeCost("keep", 2).cost;
    const mine = buildingUpgradeCost("goldMine", 2).cost;
    const barracks = buildingUpgradeCost("barracks", 2).cost;
    expect(canAfford(player.resources, keep)).toBe(true);
    expect(canAfford(player.resources, addCost(keep, barracks))).toBe(false);
    expect(canAfford(player.resources, addCost(keep, mine))).toBe(false);
    expect(startBuildingUpgrade(player, "goldMine", now).ok).toBe(false);
    expect(startTierUpgrade(player, "swordsman", now).ok).toBe(false);
    expect(startTraining(player, "swordsman", 10, now).ok).toBe(true);
  });

  it("accrues production, finishes timers, and respects the storehouse", () => {
    let player = createPlayer({ uid: "aamir", displayName: "Aamir", isGuest: false, now });
    const before = player.resources.gold;
    player = settleState(player, now + 3_600_000);
    const hourly = productionPerHour(player.buildings).gold;
    expect(player.resources.gold - before).toBeCloseTo(hourly, 5);
    player.buildings = {
      ...player.buildings,
      goldMine: { level: 1, upgradeFinishAt: now + 1_800_000 },
    };
    player.lastResourceAt = now;
    player.resources.gold = before;
    player = settleState(player, now + 3_600_000);
    const second = 40 * 2 * 1.12;
    expect(player.buildings.goldMine.level).toBe(2);
    expect(player.resources.gold - before).toBeCloseTo(40 * 0.5 + second * 0.5, 1);
    player.resources.gold = 0;
    player.lastResourceAt = now;
    player = settleState(player, now + 100_000 * 3_600_000);
    expect(player.resources.gold).toBe(storageCaps(player.buildings).gold);
  });

  it("lets a large army eat the farm down to empty", () => {
    let player = createPlayer({ uid: "aamir", displayName: "Aamir", isGuest: false, now });
    player.troops.knight.count = 500;
    player.resources.food = 40;
    player = settleState(player, now + 5 * 3_600_000);
    expect(player.resources.food).toBe(0);
  });

  it("keeps an early building timer short and a late keep timer long", () => {
    expect(buildingUpgradeCost("goldMine", 2).seconds).toBeLessThan(180);
    expect(buildingUpgradeCost("goldMine", 2).seconds).toBeGreaterThan(20);
    expect(buildingUpgradeCost("keep", 15).seconds).toBeGreaterThan(60 * 60);
  });

  it("orders bot castles from weakest to strongest", () => {
    const bots = materializeBots(now);
    const powers = bots.map((bot) => playerPower(bot.state, bot.hero ? [bot.hero] : []));
    for (let i = 1; i < powers.length; i++) expect(powers[i]!).toBeGreaterThan(powers[i - 1]!);
    const started = startBuildingUpgrade(
      createPlayer({ uid: "x", displayName: "X", isGuest: true, now }),
      "keep",
      now,
    );
    expect(started.ok).toBe(true);
  });
});
