import { describe, expect, it } from "vitest";
import {
  canCommitAbility,
  computeCasualties,
  pvpLoot,
  simulateBattle,
  stageById,
  stageSide,
  trophyDelta,
  wallHitPoints,
  type BattleSetup,
} from "../shared/src/index.js";

function setup(wall: number, defenderCount: number): BattleSetup {
  return {
    attacker: {
      name: "Aamir",
      wallLevel: 0,
      hero: {
        name: "Pyra",
        atk: 70,
        def: 40,
        hp: 300,
        armyBoost: 16,
        ability: {
          name: "Sunder the Lintel",
          type: "sunder",
          description: "The gate learns a new shape.",
          damage: 110,
          cooldownSec: 10,
          durationSec: 0,
          bonus: 0,
        },
      },
      troops: [
        { troopId: "swordsman", count: 18, tier: 1 },
        { troopId: "ram", count: 2, tier: 1 },
      ],
    },
    defender: {
      name: "Holt",
      wallLevel: wall,
      hero: null,
      troops: [{ troopId: "swordsman", count: defenderCount, tier: 1 }],
    },
  };
}

describe("battle resolution", () => {
  it("is deterministic for the same seed and ability timing", () => {
    const battle = setup(3, 14);
    const left = simulateBattle(battle, 99, [{ tick: 30 }]);
    const right = simulateBattle(battle, 99, [{ tick: 30 }]);
    expect(left.winner).toBe(right.winner);
    expect(left.ticks).toBe(right.ticks);
    expect(left.attackerHp).toBe(right.attackerHp);
    expect(left.defenderHp).toBe(right.defenderHp);
    expect(left.wallHp).toBe(right.wallHp);
    expect(left.squads.map((squad) => squad.hp)).toEqual(right.squads.map((squad) => squad.hp));
  });

  it("lets a timed sunder crack more wall than holding the ability", () => {
    const battle = setup(4, 20);
    let tick = -1;
    for (let cursor = 0; cursor < 80; cursor++) {
      if (canCommitAbility(battle, 4, [], cursor)) {
        tick = cursor;
        break;
      }
    }
    expect(tick).toBeGreaterThanOrEqual(25);
    expect(canCommitAbility(battle, 4, [], 0)).toBe(false);
    const patient = simulateBattle(battle, 4, []);
    const struck = simulateBattle(battle, 4, [{ tick }]);
    expect(struck.wallHp).toBeLessThan(patient.wallHp);
  });

  it("makes higher walls a real defense and empty marches a loss", () => {
    expect(wallHitPoints(8)).toBeGreaterThan(wallHitPoints(2));
    const low = simulateBattle(setup(1, 8), 2, []);
    const high = simulateBattle(setup(8, 8), 2, []);
    expect(high.wallMax).toBeGreaterThan(low.wallMax);
    expect(high.wallHp).toBeGreaterThan(low.wallHp);
    const empty = simulateBattle(
      { ...setup(1, 8), attacker: { ...setup(1, 8).attacker, troops: [] } },
      1,
      [],
    );
    expect(empty.winner).toBe("defender");
  });

  it("lets a new castle clear the first stage and not the last", () => {
    const opener = stageById("c1s1");
    const finale = stageById("c3s4");
    expect(opener).toBeTruthy();
    expect(finale).toBeTruthy();
    const attacker = {
      name: "Aamir",
      wallLevel: 0,
      hero: null,
      troops: [{ troopId: "swordsman" as const, count: 16, tier: 1 }],
    };
    expect(simulateBattle({ attacker, defender: stageSide(opener!) }, 5, []).winner).toBe("attacker");
    expect(simulateBattle({ attacker, defender: stageSide(finale!) }, 5, []).winner).toBe("defender");
  });

  it("pays loot and trophies only through the server-side result rules", () => {
    const stores = { gold: 2000, food: 1000, wood: 800, stone: 600, tickets: 4, heroXp: 10, shards: 3 };
    const loot = pvpLoot(stores, 1, true);
    expect(loot.gold).toBeGreaterThan(0);
    expect(loot.gold).toBeLessThanOrEqual(2000);
    expect(loot.tickets).toBe(0);
    expect(pvpLoot(stores, 1, false).gold).toBe(0);
    expect(trophyDelta(true, true)).toBeGreaterThan(trophyDelta(true, false));
    expect(trophyDelta(false, false)).toBeLessThan(0);
    const summary = simulateBattle(setup(2, 10), 8, []);
    const losses = computeCasualties(summary.squads, "attacker", summary.winner === "attacker", "pvp");
    const sent = 20;
    expect(losses.swordsman + losses.ram).toBeGreaterThan(0);
    expect(losses.swordsman + losses.ram).toBeLessThan(sent);
  });
});
