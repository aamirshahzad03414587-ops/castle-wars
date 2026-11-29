import { hashString } from "./rng.js";
import { heroPower } from "./power.js";
import type { AbilitySig, AbilityType, CombatAbility, Rarity, Role } from "./types.js";
import { ABILITY_TYPES, ROLES } from "./types.js";

export interface HeroDraft {
  name: string;
  title: string;
  story: string;
  role: Role;
  atk: number;
  def: number;
  hp: number;
  armyBoost: number;
  ability: CombatAbility;
}

export interface BalancedHero {
  name: string;
  title: string;
  story: string;
  role: Role;
  atk: number;
  def: number;
  hp: number;
  armyBoost: number;
  ability: CombatAbility;
  power: number;
  adjustments: string[];
}

interface Caps {
  atk: [number, number];
  def: [number, number];
  hp: [number, number];
  armyBoost: [number, number];
  damage: [number, number];
  cooldownSec: [number, number];
  durationSec: [number, number];
  bonus: [number, number];
}

export const RARITY_BUDGET: Record<Rarity, { min: number; max: number }> = {
  rare: { min: 92, max: 110 },
  epic: { min: 132, max: 154 },
  legendary: { min: 186, max: 210 },
};

export const RARITY_CAPS: Record<Rarity, Caps> = {
  rare: {
    atk: [22, 40],
    def: [18, 34],
    hp: [120, 220],
    armyBoost: [4, 10],
    damage: [20, 55],
    cooldownSec: [10, 18],
    durationSec: [3, 6],
    bonus: [4, 14],
  },
  epic: {
    atk: [36, 58],
    def: [28, 50],
    hp: [180, 320],
    armyBoost: [8, 16],
    damage: [40, 100],
    cooldownSec: [9, 16],
    durationSec: [3, 7],
    bonus: [8, 24],
  },
  legendary: {
    atk: [48, 86],
    def: [36, 74],
    hp: [240, 460],
    armyBoost: [12, 24],
    damage: [70, 160],
    cooldownSec: [8, 16],
    durationSec: [3, 8],
    bonus: [10, 32],
  },
};

const ROLE_ABILITY: Record<Role, AbilityType> = {
  striker: "strike",
  warden: "shield",
  marshal: "rally",
  siege: "sunder",
  mender: "heal",
};

const EPITHETS = [
  "of the Second Dawn",
  "the Unburnt",
  "Ash-Sworn",
  "Gatebreaker",
  "the Patient",
  "Embercrowned",
];

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function cleanText(input: string, max: number, fallback: string): string {
  const cleaned = input
    .replace(/<[^>]*>/g, "")
    .replace(/[^\S\n]+/g, " ")
    .replace(/[^\p{L}\p{N} '\-.,!?:]/gu, "")
    .trim()
    .slice(0, max);
  return cleaned.length >= 2 ? cleaned : fallback;
}

function tokens(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 2),
  );
}

function nameSimilarity(a: string, b: string): number {
  const left = tokens(a);
  const right = tokens(b);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / Math.max(left.size, right.size);
}

export function isNearDuplicate(a: AbilitySig, b: AbilitySig): boolean {
  if (a.type !== b.type) return false;
  const names = nameSimilarity(a.name, b.name);
  const denom = Math.max(a.damage, b.damage, 1);
  const damageClose = Math.abs(a.damage - b.damage) / denom <= 0.15;
  const cooldownClose = Math.abs(a.cooldownSec - b.cooldownSec) <= 2;
  if (names >= 0.8) return true;
  if (names >= 0.6 && damageClose) return true;
  if (damageClose && cooldownClose && names >= 0.34) return true;
  return false;
}

function charter(role: Role, rarity: Rarity): Pick<HeroDraft, "atk" | "def" | "hp" | "armyBoost" | "ability"> {
  const caps = RARITY_CAPS[rarity];
  const mid = (pair: [number, number], bias = 0.5) => Math.round(pair[0] + (pair[1] - pair[0]) * bias);
  const abilityType = ROLE_ABILITY[role];
  const base = {
    atk: mid(caps.atk, 0.55),
    def: mid(caps.def, 0.5),
    hp: mid(caps.hp, 0.45),
    armyBoost: mid(caps.armyBoost, 0.45),
    ability: {
      name: "Charter Oath",
      type: abilityType,
      description: "A measured gift, sworn inside the legendary charter.",
      damage: mid(caps.damage, abilityType === "strike" || abilityType === "sunder" ? 0.55 : 0.4),
      cooldownSec: mid(caps.cooldownSec, 0.45),
      durationSec: abilityType === "strike" || abilityType === "sunder" ? 0 : mid(caps.durationSec, 0.5),
      bonus: abilityType === "strike" || abilityType === "sunder" ? 0 : mid(caps.bonus, 0.45),
    } satisfies CombatAbility,
  };
  if (role === "striker") base.atk = mid(caps.atk, 0.72);
  if (role === "warden") base.def = mid(caps.def, 0.75);
  if (role === "marshal") base.armyBoost = mid(caps.armyBoost, 0.7);
  if (role === "mender") base.hp = mid(caps.hp, 0.7);
  if (role === "siege") base.ability.damage = mid(caps.damage, 0.7);
  return base;
}

function applyCaps(draft: HeroDraft, caps: Caps): HeroDraft {
  const ability = { ...draft.ability };
  ability.damage = clamp(Math.round(ability.damage), caps.damage[0], caps.damage[1]);
  ability.cooldownSec = clamp(Math.round(ability.cooldownSec), caps.cooldownSec[0], caps.cooldownSec[1]);
  ability.durationSec =
    ability.type === "rally" || ability.type === "shield"
      ? clamp(Math.round(ability.durationSec), caps.durationSec[0], caps.durationSec[1])
      : clamp(Math.round(ability.durationSec), 0, caps.durationSec[1]);
  ability.bonus =
    ability.type === "strike" || ability.type === "sunder"
      ? 0
      : clamp(Math.round(ability.bonus), caps.bonus[0], caps.bonus[1]);
  return {
    ...draft,
    atk: clamp(Math.round(draft.atk), caps.atk[0], caps.atk[1]),
    def: clamp(Math.round(draft.def), caps.def[0], caps.def[1]),
    hp: clamp(Math.round(draft.hp), caps.hp[0], caps.hp[1]),
    armyBoost: clamp(Math.round(draft.armyBoost), caps.armyBoost[0], caps.armyBoost[1]),
    ability,
  };
}

function fitBudget(draft: HeroDraft, rarity: Rarity): HeroDraft {
  const caps = RARITY_CAPS[rarity];
  const budget = RARITY_BUDGET[rarity];
  let next = applyCaps(draft, caps);
  for (let i = 0; i < 18 && heroPower(next) > budget.max; i++) {
    next = {
      ...next,
      atk: Math.max(caps.atk[0], Math.round(next.atk * 0.96)),
      hp: Math.max(caps.hp[0], Math.round(next.hp * 0.97)),
      armyBoost: Math.max(caps.armyBoost[0], Math.round(next.armyBoost * 0.96)),
      ability: {
        ...next.ability,
        damage: Math.max(caps.damage[0], Math.round(next.ability.damage * 0.92)),
        bonus: Math.max(
          next.ability.type === "strike" || next.ability.type === "sunder" ? 0 : caps.bonus[0],
          Math.round(next.ability.bonus * 0.92),
        ),
        cooldownSec: Math.min(caps.cooldownSec[1], next.ability.cooldownSec + 1),
      },
    };
    next = applyCaps(next, caps);
  }
  for (let i = 0; i < 18 && heroPower(next) < budget.min; i++) {
    next = {
      ...next,
      atk: Math.min(caps.atk[1], next.atk + 2),
      def: Math.min(caps.def[1], next.def + 1),
      hp: Math.min(caps.hp[1], next.hp + 10),
      armyBoost: Math.min(caps.armyBoost[1], next.armyBoost + 1),
      ability: {
        ...next.ability,
        damage: Math.min(caps.damage[1], next.ability.damage + 4),
      },
    };
    next = applyCaps(next, caps);
  }
  return next;
}

function breakDuplicates(draft: HeroDraft, existing: AbilitySig[], notes: string[]): HeroDraft {
  let next = draft;
  for (let pass = 0; pass < 4; pass++) {
    const sig: AbilitySig = {
      name: next.ability.name,
      type: next.ability.type,
      damage: next.ability.damage,
      cooldownSec: next.ability.cooldownSec,
    };
    const clash = existing.find((other) => isNearDuplicate(sig, other));
    if (!clash) return next;
    const epithet = EPITHETS[hashString(`${next.ability.name}:${pass}`) % EPITHETS.length];
    const caps = { minCd: 4, maxCd: 30 };
    next = {
      ...next,
      ability: {
        ...next.ability,
        name: next.ability.name.includes(epithet) ? `${next.ability.name} II` : `${next.ability.name} ${epithet}`,
        damage: Math.round(next.ability.damage * 0.82),
        cooldownSec: clamp(next.ability.cooldownSec + 2, caps.minCd, caps.maxCd),
      },
    };
    notes.push(`Too close to ${clash.name}. The charter shifted its timing and force.`);
  }
  return next;
}

export function balanceHero(draft: HeroDraft, existing: AbilitySig[], rarity: Rarity): BalancedHero {
  const notes: string[] = [];
  const caps = RARITY_CAPS[rarity];
  const role = (ROLES as readonly string[]).includes(draft.role) ? draft.role : "striker";
  const abilityType = (ABILITY_TYPES as readonly string[]).includes(draft.ability?.type)
    ? draft.ability.type
    : ROLE_ABILITY[role];
  if (draft.ability?.type !== abilityType) notes.push("The ability was rewritten into a form the realm allows.");
  const seeded = charter(role, rarity);
  let next: HeroDraft = {
    name: cleanText(String(draft.name ?? ""), 28, "Unnamed"),
    title: cleanText(String(draft.title ?? ""), 36, "the Sworn"),
    story: cleanText(String(draft.story ?? ""), 320, "A hero stepped out of the shrine with no story but steel."),
    role,
    atk: num(draft.atk, seeded.atk),
    def: num(draft.def, seeded.def),
    hp: num(draft.hp, seeded.hp),
    armyBoost: num(draft.armyBoost, seeded.armyBoost),
    ability: {
      name: cleanText(String(draft.ability?.name ?? ""), 32, seeded.ability.name),
      type: abilityType,
      description: cleanText(String(draft.ability?.description ?? ""), 180, seeded.ability.description),
      damage: num(draft.ability?.damage, seeded.ability.damage),
      cooldownSec: num(draft.ability?.cooldownSec, seeded.ability.cooldownSec),
      durationSec: num(draft.ability?.durationSec, seeded.ability.durationSec),
      bonus: num(draft.ability?.bonus, seeded.ability.bonus),
    },
  };
  const before = heroPower(applyCaps(next, caps));
  next = breakDuplicates(next, existing, notes);
  next = fitBudget(next, rarity);
  next = breakDuplicates(next, existing, notes);
  next = fitBudget(next, rarity);
  let power = heroPower(next);
  const budget = RARITY_BUDGET[rarity];
  if (power > budget.max || power < budget.min) {
    const fallback = charter(role, rarity);
    next = fitBudget({ ...next, ...fallback, ability: { ...fallback.ability, name: next.ability.name, description: next.ability.description } }, rarity);
    power = heroPower(next);
    notes.push("The numbers were rebuilt on the charter so the hero stays fair.");
  }
  if (Math.abs(power - before) > 8) notes.push("Stats were tempered to the power budget for this rarity.");
  return {
    ...next,
    power: Math.round(power),
    adjustments: [...new Set(notes)],
  };
}

export function signatureOf(hero: Pick<BalancedHero, "ability">): AbilitySig {
  return {
    name: hero.ability.name,
    type: hero.ability.type,
    damage: hero.ability.damage,
    cooldownSec: hero.ability.cooldownSec,
  };
}
