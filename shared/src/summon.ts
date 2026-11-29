import { mulberry32 } from "./rng.js";
import type { Rarity } from "./types.js";
import { DROP_RATES, PITY_AT } from "./types.js";

export function rollBaseRarity(rng: () => number): Rarity {
  const roll = rng();
  if (roll < DROP_RATES.legendary) return "legendary";
  if (roll < DROP_RATES.legendary + DROP_RATES.epic) return "epic";
  return "rare";
}

/** Pity guarantees a Legendary on pull 30 if none has appeared. A Legendary resets the counter. */
export function rollRarity(pity: number, rng: () => number): { rarity: Rarity; pity: number } {
  const next = pity + 1;
  if (next >= PITY_AT) return { rarity: "legendary", pity: 0 };
  const rarity = rollBaseRarity(rng);
  if (rarity === "legendary") return { rarity, pity: 0 };
  return { rarity, pity: next };
}

export function summonSeed(uid: string, summons: number, index: number, salt: number): number {
  const rng = mulberry32((salt ^ summons ^ index) >>> 0);
  let acc = 0;
  for (let i = 0; i < uid.length; i++) acc = (acc + uid.charCodeAt(i) * (i + 1)) >>> 0;
  return (acc ^ Math.floor(rng() * 0xffffffff)) >>> 0;
}
