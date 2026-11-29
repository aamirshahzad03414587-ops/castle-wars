import { describe, expect, it } from "vitest";
import {
  buildingLevelCap,
  buildingUpgradeCost,
  createPlayer,
  dispatchReinforcement,
  garrisonHeadcount,
  hallForTier,
  houseStack,
  keepForTier,
  materializeBots,
  recallReinforcement,
  reinforcementCap,
  startBuildingUpgrade,
  startTierUpgrade,
  startTraining,
  tierGate,
  tierMultiplier,
  trainCost,
  trainingHall,
} from "../shared/src/index.js";

const now = Date.parse("2026-06-01T12:00:00Z");

function withLevels(keep: number, halls: Partial<Record<"barracks" | "archeryRange" | "stables" | "walls", number>>) {
  const player = createPlayer({ uid: "aamir", displayName: "Aamir", isGuest: false, now });
  player.buildings.keep.level = keep;
  for (const [id, level] of Object.entries(halls)) {
    player.buildings[id as "barracks"].level = level ?? 1;
  }
  player.resources.gold = 5_000_000;
  player.resources.food = 5_000_000;
  player.resources.wood = 5_000_000;
  player.resources.stone = 5_000_000;
  return player;
}

describe("keep and tier ladder", () => {
  it("caps the keep at 25 and refuses a hall taller than the keep", () => {
    expect(buildingLevelCap("keep", 25)).toBe(25);
    expect(buildingLevelCap("farm", 7)).toBe(7);
    const player = withLevels(3, {});
    expect(startBuildingUpgrade(player, "keep", now).ok).toBe(true);
    player.buildings.farm.level = 3;
    expect(startBuildingUpgrade(player, "farm", now).ok).toBe(false);
    for (let level = 2; level <= 25; level++) {
      expect(buildingUpgradeCost("keep", level).cost.gold).toBeGreaterThan(0);
      expect(buildingUpgradeCost("keep", level).cost.stone).toBeGreaterThan(0);
      if (level < 25) expect(buildingUpgradeCost("keep", level + 1).cost.gold).toBeGreaterThan(buildingUpgradeCost("keep", level).cost.gold);
    }
  });

  it("opens a troop tier every five keep levels and only after the training hall matches", () => {
    expect(keepForTier(1)).toBe(1);
    expect(keepForTier(2)).toBe(5);
    expect(keepForTier(3)).toBe(10);
    expect(keepForTier(4)).toBe(15);
    expect(keepForTier(5)).toBe(20);
    expect(hallForTier(3)).toBe(3);
    expect(trainingHall("swordsman")).toBe("barracks");
    expect(trainingHall("archer")).toBe("archeryRange");
    expect(trainingHall("knight")).toBe("stables");

    const early = withLevels(4, { barracks: 5 });
    expect(tierGate(early.buildings, "swordsman", 2).open).toBe(false);
    expect(startTierUpgrade(early, "swordsman", now).ok).toBe(false);

    const hallShort = withLevels(5, { barracks: 1 });
    expect(tierGate(hallShort.buildings, "swordsman", 2).open).toBe(false);
    const blocked = startTierUpgrade(hallShort, "swordsman", now);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.error).toMatch(/Barracks Lv 2/);

    const ready = withLevels(5, { barracks: 2 });
    const drilled = startTierUpgrade(ready, "swordsman", now);
    expect(drilled.ok).toBe(true);

    const knight = withLevels(10, { stables: 2 });
    expect(tierGate(knight.buildings, "knight", 3).open).toBe(false);
    knight.buildings.stables.level = 3;
    expect(startTierUpgrade({ ...knight, troops: { ...knight.troops, knight: { ...knight.troops.knight, tier: 2 } } }, "knight", now).ok).toBe(true);

    const top = withLevels(19, { barracks: 5 });
    top.troops.swordsman.tier = 4;
    expect(startTierUpgrade(top, "swordsman", now).ok).toBe(false);
    top.buildings.keep.level = 20;
    expect(startTierUpgrade(top, "swordsman", now).ok).toBe(true);
  });

  it("makes higher tiers hit harder and cost more to train", () => {
    expect(tierMultiplier(5)).toBeGreaterThan(tierMultiplier(3));
    expect(tierMultiplier(3)).toBeGreaterThan(tierMultiplier(1));
    expect(trainCost("knight", 4, 5).gold).toBeGreaterThan(trainCost("knight", 4, 1).gold);
    expect(trainCost("archer", 3, 2).wood).toBeGreaterThan(trainCost("archer", 3, 1).wood);
    const player = withLevels(1, { barracks: 1 });
    expect(startTraining(player, "swordsman", 5, now).ok).toBe(true);
    player.troops.knight.tier = 3;
    const lockedKnight = startTraining(player, "knight", 1, now);
    expect(lockedKnight.ok).toBe(false);
  });

  it("keeps bot companies inside the keep and hall gates", () => {
    for (const bot of materializeBots(now)) {
      const keep = bot.state.buildings.keep.level;
      expect(keep).toBeLessThanOrEqual(25);
      for (const [id, troop] of Object.entries(bot.state.troops)) {
        const troopId = id as "swordsman";
        expect(troop.tier).toBeLessThanOrEqual(5);
        expect(keep).toBeGreaterThanOrEqual(keepForTier(troop.tier));
        expect(bot.state.buildings[trainingHall(troopId)].level).toBeGreaterThanOrEqual(hallForTier(troop.tier));
      }
    }
  });
});

describe("reinforcements", () => {
  it("marches soldiers into a friendly keep and lets the host send them home", () => {
    const sender = withLevels(4, {});
    sender.troops.swordsman.count = 30;
    sender.resources.food = 100;
    const host = withLevels(2, {});
    host.uid = "holt";
    host.displayName = "Holt";
    const sent = dispatchReinforcement(sender, host, { swordsman: 12 }, now);
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    expect(sent.value.sender.troops.swordsman.count).toBe(18);
    const housed = houseStack(host, sent.value.stack, now);
    expect(garrisonHeadcount(housed.garrison)).toBe(12);
    expect(reinforcementCap(2)).toBe(40);
    const packed = houseStack(host, { ...sent.value.stack, id: "full", troops: { ...sent.value.stack.troops, swordsman: 40 } }, now);
    const crowded = dispatchReinforcement(sent.value.sender, packed, { swordsman: 1 }, now);
    expect(crowded.ok).toBe(false);
    const back = recallReinforcement(housed, sent.value.sender, sent.value.stack.id, now + 1000);
    expect(back.ok).toBe(true);
    if (!back.ok) return;
    expect(back.value.host.garrison).toHaveLength(0);
    expect(back.value.owner.troops.swordsman.count).toBe(30);
    expect(dispatchReinforcement(sender, { ...host, stateId: "state-002" }, { swordsman: 1 }, now).ok).toBe(false);
  });
});
