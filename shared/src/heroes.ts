import type { CombatAbility, HeroRecord, Rarity, Role } from "./types.js";
import { MAX_HERO_LEVEL, MAX_STARS, emptyResources, type ResourceBag } from "./types.js";

const RARITY_MULT: Record<Rarity, number> = { rare: 1, epic: 1.35, legendary: 1.8 };
const ASCEND_MULT: Record<Rarity, number> = { rare: 1, epic: 1.65, legendary: 2.5 };

export function heroLevelCost(level: number, rarity: Rarity): ResourceBag {
  const m = RARITY_MULT[rarity];
  const cost = emptyResources();
  cost.gold = Math.round(28 * m * Math.pow(level, 1.48));
  cost.food = Math.round(16 * m * Math.pow(level, 1.36));
  cost.heroXp = Math.round(24 * m * Math.pow(level, 1.52));
  cost.wood = level >= 5 ? Math.round(8 * m * Math.pow(level - 4, 1.3)) : 0;
  cost.stone = level >= 8 ? Math.round(8 * m * Math.pow(level - 7, 1.3)) : 0;
  return cost;
}

export function heroAscendCost(star: number, rarity: Rarity): ResourceBag {
  const m = ASCEND_MULT[rarity];
  const cost = emptyResources();
  cost.gold = Math.round(90 * m * Math.pow(star, 1.55));
  cost.food = Math.round(40 * m * Math.pow(star, 1.4));
  cost.wood = Math.round(22 * m * Math.pow(star, 1.35));
  cost.stone = Math.round(22 * m * Math.pow(star, 1.35));
  cost.shards = Math.round(5 * m * Math.pow(star, 1.62));
  return cost;
}

const STAR_LEVEL: Record<number, number> = { 2: 2, 3: 5, 4: 9, 5: 13, 6: 17 };

export function levelRequiredForStar(nextStar: number): number {
  return STAR_LEVEL[nextStar] ?? 1;
}

export function effectiveHero(hero: HeroRecord): {
  name: string;
  atk: number;
  def: number;
  hp: number;
  armyBoost: number;
  ability: CombatAbility;
} {
  const growth = 1 + (hero.level - 1) * 0.08 + (hero.stars - 1) * 0.12;
  const abilityScale = 1 + (hero.level - 1) * 0.03 + (hero.stars - 1) * 0.04;
  return {
    name: hero.name,
    atk: Math.round(hero.atk * growth),
    def: Math.round(hero.def * growth),
    hp: Math.round(hero.hp * growth),
    armyBoost: Math.round((hero.armyBoost + (hero.stars - 1) * 1.2 + (hero.level - 1) * 0.12) * 10) / 10,
    ability: {
      ...hero.ability,
      damage: Math.round(hero.ability.damage * abilityScale),
      bonus: Math.round(hero.ability.bonus * (1 + (hero.stars - 1) * 0.04) * 10) / 10,
    },
  };
}

export function heroLevelCap(hallLevel: number): number {
  return Math.min(MAX_HERO_LEVEL, Math.max(1, hallLevel * 3));
}

export function maxStars(): number {
  return MAX_STARS;
}

export const ROLE_LABEL: Record<Role, string> = {
  striker: "Striker",
  warden: "Warden",
  marshal: "Marshal",
  siege: "Siege",
  mender: "Mender",
};

export const RARITY_LABEL: Record<Rarity, string> = {
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};
