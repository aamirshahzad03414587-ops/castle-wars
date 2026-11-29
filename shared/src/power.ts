import { TROOPS, tierMultiplier } from "./catalog.js";
import { effectiveHero } from "./heroes.js";
import type { HeroRecord, PrivateState, PublicPlayer, TroopId } from "./types.js";
import { TROOP_IDS } from "./types.js";
import { lootBand } from "./economy.js";

export interface PowerHero {
  atk: number;
  def: number;
  hp: number;
  armyBoost: number;
  ability: { damage: number; cooldownSec: number; durationSec: number; bonus: number; type: string };
}

export function abilityPower(ability: PowerHero["ability"]): number {
  const cooldown = Math.max(4, ability.cooldownSec);
  const dps = ability.damage / cooldown;
  const uptime = Math.min(1, Math.max(0, ability.durationSec) / cooldown);
  let power = dps * 4.5;
  if (ability.type === "rally") power += ability.bonus * uptime * 1.4;
  if (ability.type === "shield") power += ability.bonus * uptime * 1.1;
  if (ability.type === "heal") power += dps * 2.2;
  if (ability.type === "sunder") power += dps * 1.2;
  if (ability.type === "strike") power += dps * 0.6;
  return power;
}

export function heroPower(hero: PowerHero): number {
  return (
    hero.atk * 0.62 +
    hero.def * 0.5 +
    hero.hp * 0.085 +
    hero.armyBoost * 2.4 +
    abilityPower(hero.ability)
  );
}

export function recordPower(hero: HeroRecord): number {
  return Math.round(heroPower(effectiveHero(hero)));
}

export function armyPower(
  troops: Record<TroopId, { count: number; tier: number }>,
  hero: PowerHero | null,
  wallLevel: number,
): number {
  let power = 0;
  for (const id of TROOP_IDS) {
    const troop = troops[id];
    const stats = TROOPS[id];
    const mult = tierMultiplier(troop.tier);
    power += troop.count * (stats.atk * 1.1 + stats.def * 0.8 + stats.hp * 0.25) * mult;
  }
  power += wallLevel * 55 + Math.pow(Math.max(0, wallLevel), 1.25) * 20;
  if (hero) power += heroPower(hero) * 1.15;
  return Math.round(power);
}

export function countsWithEscrow(state: PrivateState): Record<TroopId, { count: number; tier: number }> {
  const counts = {} as Record<TroopId, { count: number; tier: number }>;
  for (const id of TROOP_IDS) {
    counts[id] = {
      count: state.troops[id].count + (state.attackLock?.escrow[id] ?? 0),
      tier: state.troops[id].tier,
    };
  }
  return counts;
}

export function playerPower(state: PrivateState, heroes: HeroRecord[]): number {
  const hero = heroes.find((item) => item.id === state.armyHeroId) ?? null;
  const combat = hero ? effectiveHero(hero) : null;
  return armyPower(countsWithEscrow(state), combat, state.buildings.walls.level);
}

export function toPublicPlayer(state: PrivateState, heroes: HeroRecord[], now: number): PublicPlayer {
  return {
    uid: state.uid,
    stateId: state.stateId,
    displayName: state.displayName,
    isBot: state.isBot,
    trophies: state.trophies,
    power: playerPower(state, heroes),
    keepLevel: state.buildings.keep.level,
    wallLevel: state.buildings.walls.level,
    lootBand: lootBand(state.resources),
    castleSkinId: state.cosmetics?.castleSkinId ?? null,
    updatedAt: now,
  };
}
