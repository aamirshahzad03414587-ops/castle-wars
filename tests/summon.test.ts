import { describe, expect, it } from "vitest";
import { createPlayer, mulberry32, performSummon, rollBaseRarity, rollRarity } from "../shared/src/index.js";

describe("summon odds and pity", () => {
  it("lands near the published 80/17/3 rates", () => {
    const rng = mulberry32(20260601);
    const counts = { rare: 0, epic: 0, legendary: 0 };
    const n = 20000;
    for (let i = 0; i < n; i++) counts[rollBaseRarity(rng)] += 1;
    expect(counts.rare / n).toBeGreaterThan(0.785);
    expect(counts.rare / n).toBeLessThan(0.815);
    expect(counts.epic / n).toBeGreaterThan(0.155);
    expect(counts.epic / n).toBeLessThan(0.185);
    expect(counts.legendary / n).toBeGreaterThan(0.02);
    expect(counts.legendary / n).toBeLessThan(0.04);
  });

  it("tracks pity until a legendary resets it", () => {
    expect(rollRarity(0, () => 0.5)).toEqual({ rarity: "rare", pity: 1 });
    expect(rollRarity(4, () => 0.05)).toEqual({ rarity: "epic", pity: 5 });
    expect(rollRarity(9, () => 0.01)).toEqual({ rarity: "legendary", pity: 0 });
  });

  it("guarantees a legendary on the 30th pull without one", () => {
    let pity = 0;
    const rng = () => 0.99;
    for (let i = 0; i < 29; i++) {
      const rolled = rollRarity(pity, rng);
      expect(rolled.rarity).toBe("rare");
      pity = rolled.pity;
    }
    expect(pity).toBe(29);
    expect(rollRarity(pity, rng)).toEqual({ rarity: "legendary", pity: 0 });
  });

  it("spends a ticket and parks a owed legendary on the player", () => {
    const now = Date.parse("2026-06-01T00:00:00Z");
    const player = createPlayer({ uid: "aamir", displayName: "Aamir", isGuest: false, now });
    player.pity = 29;
    const result = performSummon(player, 1, () => 0.99, now + 1000);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.rolls).toEqual(["legendary"]);
    expect(result.value.state.pity).toBe(0);
    expect(result.value.state.pendingLegendaries).toBe(1);
    expect(result.value.state.resources.tickets).toBe(player.resources.tickets - 1);
    const blocked = performSummon(result.value.state, 1, () => 0.5, now + 2000);
    expect(blocked.ok).toBe(false);
  });
});
