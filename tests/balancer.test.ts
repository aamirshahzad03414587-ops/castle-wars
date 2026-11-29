import { describe, expect, it } from "vitest";
import {
  RARITY_BUDGET,
  RARITY_CAPS,
  balanceHero,
  draftFromDescription,
  forgeLegendarySpec,
  heroPower,
  isNearDuplicate,
  signatureOf,
  type HeroDraft,
} from "../shared/src/index.js";

function absurd(overrides: Partial<HeroDraft> = {}): HeroDraft {
  return {
    name: "Pyra the Unmeasured",
    title: "World-Eater",
    story: "Too much.",
    role: "striker",
    atk: 5000,
    def: 5000,
    hp: 90000,
    armyBoost: 400,
    ability: {
      name: "Erase the Map",
      type: "strike",
      description: "Everything dies.",
      damage: 8000,
      cooldownSec: 1,
      durationSec: 0,
      bonus: 900,
    },
    ...overrides,
  };
}

function expectCharter(hero: { atk: number; def: number; hp: number; armyBoost: number; ability: HeroDraft["ability"]; power: number }) {
  const caps = RARITY_CAPS.legendary;
  const budget = RARITY_BUDGET.legendary;
  expect(hero.atk).toBeGreaterThanOrEqual(caps.atk[0]);
  expect(hero.atk).toBeLessThanOrEqual(caps.atk[1]);
  expect(hero.def).toBeGreaterThanOrEqual(caps.def[0]);
  expect(hero.def).toBeLessThanOrEqual(caps.def[1]);
  expect(hero.hp).toBeGreaterThanOrEqual(caps.hp[0]);
  expect(hero.hp).toBeLessThanOrEqual(caps.hp[1]);
  expect(hero.armyBoost).toBeGreaterThanOrEqual(caps.armyBoost[0]);
  expect(hero.armyBoost).toBeLessThanOrEqual(caps.armyBoost[1]);
  expect(hero.ability.damage).toBeGreaterThanOrEqual(caps.damage[0]);
  expect(hero.ability.damage).toBeLessThanOrEqual(caps.damage[1]);
  expect(hero.ability.cooldownSec).toBeGreaterThanOrEqual(caps.cooldownSec[0]);
  expect(hero.ability.cooldownSec).toBeLessThanOrEqual(caps.cooldownSec[1]);
  expect(hero.power).toBeGreaterThanOrEqual(budget.min);
  expect(hero.power).toBeLessThanOrEqual(budget.max);
  expect(["strike", "rally", "shield", "sunder", "heal"]).toContain(hero.ability.type);
}

describe("legendary balancer", () => {
  it("pulls an outrageous draft back inside the legendary charter", () => {
    const balanced = balanceHero(absurd(), [], "legendary");
    expectCharter(balanced);
    expect(balanced.adjustments.length).toBeGreaterThan(0);
    expect(balanced.power).toBe(Math.round(heroPower(balanced)));
  });

  it("lifts an empty draft up to legendary instead of leaving it weak", () => {
    const balanced = balanceHero(
      absurd({
        atk: 0,
        def: 0,
        hp: 0,
        armyBoost: 0,
        ability: { name: "Whisper", type: "heal", description: "Barely.", damage: 0, cooldownSec: 99, durationSec: 0, bonus: 0 },
      }),
      [],
      "legendary",
    );
    expectCharter(balanced);
  });

  it("replaces an illegal ability and keeps rare below epic below legendary", () => {
    const broken = balanceHero(
      absurd({ ability: { ...absurd().ability, type: "explode" as "strike" } }),
      [],
      "legendary",
    );
    expectCharter(broken);
    const rare = balanceHero(draftFromDescription("a quiet hunter", 4), [], "rare");
    const epic = balanceHero(draftFromDescription("a banner queen", 4), [], "epic");
    const legendary = balanceHero(draftFromDescription("a fire dragon knight", 4), [], "legendary");
    expect(rare.power).toBeLessThanOrEqual(RARITY_BUDGET.rare.max);
    expect(epic.power).toBeGreaterThan(RARITY_BUDGET.rare.max);
    expect(epic.power).toBeLessThanOrEqual(RARITY_BUDGET.epic.max);
    expect(legendary.power).toBeGreaterThan(RARITY_BUDGET.epic.max);
  });

  it("shifts a near-duplicate ability off an existing signature", () => {
    const first = balanceHero(draftFromDescription("a fire blade named Pyra", 11), [], "legendary");
    const copy = balanceHero(
      {
        ...absurd(),
        name: "Mirror",
        ability: { ...first.ability },
        atk: first.atk,
        def: first.def,
        hp: first.hp,
        armyBoost: first.armyBoost,
        role: first.role,
      },
      [signatureOf(first)],
      "legendary",
    );
    expect(isNearDuplicate(signatureOf(first), signatureOf(copy))).toBe(false);
    expect(copy.adjustments.some((note) => note.includes("Too close"))).toBe(true);
    expectCharter(copy);
  });

  it("uses the rule fallback when Gemini is missing or nonsense, and still balances Gemini", async () => {
    const fallback = await forgeLegendarySpec({
      description: "a fire dragon shieldmaiden named Pyra who guards the gate",
      seed: 42,
      existing: [],
    });
    expect(fallback.source).toBe("rules");
    expect(fallback.name.toLowerCase()).toContain("pyra");
    expectCharter(fallback);
    const junk = await forgeLegendarySpec({
      description: "a storm saint",
      seed: 3,
      existing: [],
      gemini: async () => "no json here",
    });
    expect(junk.source).toBe("rules");
    expectCharter(junk);
    const tempered = await forgeLegendarySpec({
      description: "an impossible god of war",
      seed: 9,
      existing: [signatureOf(fallback)],
      gemini: async () => absurd({ name: "Vespera", title: "the Overgod", role: "marshal" }),
    });
    expect(tempered.source).toBe("gemini");
    expect(tempered.name).toBe("Vespera");
    expectCharter(tempered);
    const again = await forgeLegendarySpec({ description: "fate", seed: 42, existing: [] });
    const same = await forgeLegendarySpec({ description: "fate", seed: 42, existing: [] });
    expect(again).toEqual(same);
  });
});
