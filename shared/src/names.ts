import { mulberry32 } from "./rng.js";
import type { HeroDraft } from "./balancer.js";
import type { AbilityType, Rarity, Role } from "./types.js";

const FIRST = ["Ash", "Bram", "Cael", "Dara", "Elyn", "Fen", "Gor", "Hale", "Ivo", "Jora", "Kael", "Lira", "Mael", "Nyx", "Orin", "Pell", "Quin", "Rook", "Sera", "Tor", "Una", "Vesper", "Wyn", "Ysolde"];
const SECOND = ["wick", "holt", "mourne", "veil", "brand", "cairn", "dusk", "forge", "glen", "hart", "keep", "lance", "mire", "oak", "pyre", "quell", "rune", "spire", "thorn", "vale"];
const TITLES = ["of the Ember Gate", "the Wall-Sworn", "Banner-Lost", "of Quiet Steel", "the Toll-Taker", "Ashmantle", "the Second Watch", "River-Crowned", "the Patient Blade", "of Hollow Hill"];
const ROLES: Role[] = ["striker", "warden", "marshal", "siege", "mender"];

const ABILITY_NAMES: Record<Role, string[]> = {
  striker: ["Cinder Arc", "Ruinous Cut", "Starfall Blade", "Ash Volley", "Kingsbane"],
  warden: ["Gate Aegis", "Stone Psalm", "Bulwark Hour", "Iron Benediction", "Shield of Holt"],
  marshal: ["Banner Cry", "The Unbroken Line", "Oath of the Yard", "Rally at Dusk", "Crown's Measure"],
  siege: ["Sunder the Lintel", "Ram of Dawn", "Breach Hymn", "Keystone Break", "Fall of the Gate"],
  mender: ["Ember Mercy", "Field Canticle", "Mend the Line", "Saint's Interval", "Warmth of the Keep"],
};

const ROLE_TYPE: Record<Role, AbilityType> = {
  striker: "strike",
  warden: "shield",
  marshal: "rally",
  siege: "sunder",
  mender: "heal",
};

const ROLE_LINE: Record<Role, string> = {
  striker: "They strike where the line is thinnest.",
  warden: "They stand in the gate and make it heavier.",
  marshal: "Their voice is a weapon the whole yard can hold.",
  siege: "They were born looking at a locked door.",
  mender: "They keep a company standing one breath longer.",
};

function pick<T>(rng: () => number, list: T[]): T {
  return list[Math.floor(rng() * list.length)]!;
}

export function draftFatedHero(rarity: Rarity, seed: number): HeroDraft {
  const rng = mulberry32(seed || 1);
  const role = pick(rng, ROLES);
  const name = `${pick(rng, FIRST)}${pick(rng, SECOND)}`;
  const title = pick(rng, TITLES);
  const abilityName = pick(rng, ABILITY_NAMES[role]);
  const bias = rarity === "epic" ? 0.7 : 0.45;
  return {
    name,
    title,
    story: `${name} ${title} answered the shrine without being asked. ${ROLE_LINE[role]}`,
    role,
    atk: Math.round(20 + rng() * 70 * bias),
    def: Math.round(16 + rng() * 60 * bias),
    hp: Math.round(100 + rng() * 400 * bias),
    armyBoost: Math.round(4 + rng() * 24 * bias),
    ability: {
      name: abilityName,
      type: ROLE_TYPE[role],
      description: ROLE_LINE[role],
      damage: Math.round(20 + rng() * 150 * bias),
      cooldownSec: Math.round(8 + rng() * 10),
      durationSec: role === "striker" || role === "siege" ? 0 : Math.round(3 + rng() * 5),
      bonus: role === "striker" || role === "siege" ? 0 : Math.round(6 + rng() * 28),
    },
  };
}

const KEYWORDS: { role: Role; words: string[] }[] = [
  { role: "warden", words: ["shield", "guard", "protect", "wall", "bastion", "defend", "aegis", "bulwark"] },
  { role: "marshal", words: ["banner", "lead", "inspire", "king", "queen", "command", "rally", "general"] },
  { role: "siege", words: ["siege", "ram", "gate", "catapult", "breach", "crush", "wallbreaker"] },
  { role: "mender", words: ["heal", "saint", "light", "mercy", "mend", "bless", "medic", "prayer"] },
  { role: "striker", words: ["fire", "dragon", "blade", "assassin", "storm", "wrath", "sword", "flame"] },
];

export function validDisplayName(input: string): string | null {
  const clean = input.replace(/\s+/g, " ").trim();
  if (!/^[A-Za-z][A-Za-z0-9' -]{2,17}$/.test(clean)) return null;
  return clean;
}

export function draftFromDescription(description: string, seed: number): HeroDraft {
  const rng = mulberry32(seed || 1);
  const text = description.toLowerCase();
  let role: Role = "striker";
  let best = 0;
  for (const entry of KEYWORDS) {
    const score = entry.words.reduce((sum, word) => sum + (text.includes(word) ? 1 : 0), 0);
    if (score > best) {
      best = score;
      role = entry.role;
    }
  }
  const named = description.match(/named\s+([A][a-zA-Z'\-]{1,24}|[B-Z][a-zA-Z'\-]{1,24})/);
  const name = named?.[1] ?? `${pick(rng, FIRST)}${pick(rng, SECOND)}`;
  const title = pick(rng, TITLES);
  const abilityName = pick(rng, ABILITY_NAMES[role]);
  const clipped = description.replace(/\s+/g, " ").trim().slice(0, 140);
  const story = clipped
    ? `${name} ${title} was forged from a wish: "${clipped}". ${ROLE_LINE[role]}`
    : `${name} ${title} walked out of the shrine when no one could name them. ${ROLE_LINE[role]}`;
  return {
    name,
    title,
    story,
    role,
    atk: 70,
    def: 50,
    hp: 320,
    armyBoost: 16,
    ability: {
      name: abilityName,
      type: ROLE_TYPE[role],
      description: ROLE_LINE[role],
      damage: 110,
      cooldownSec: 12,
      durationSec: role === "striker" || role === "siege" ? 0 : 5,
      bonus: role === "striker" || role === "siege" ? 0 : 18,
    },
  };
}
