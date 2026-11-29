import { balanceHero, type BalancedHero, type HeroDraft } from "./balancer.js";
import { draftFromDescription } from "./names.js";
import type { AbilitySig } from "./types.js";
import { RARITY_BUDGET, RARITY_CAPS } from "./balancer.js";

export interface ForgedHero extends BalancedHero {
  source: "gemini" | "rules";
}

export function buildLegendaryPrompt(description: string, existing: AbilitySig[]): string {
  const budget = RARITY_BUDGET.legendary;
  const caps = RARITY_CAPS.legendary;
  const taken = existing
    .slice(0, 40)
    .map((sig) => `${sig.name} (${sig.type}, ${sig.damage} dmg / ${sig.cooldownSec}s)`)
    .join("; ");
  return [
    "You design a unique legendary hero for the medieval strategy game Castle Wars.",
    "Return JSON only, no markdown.",
    `The player's wish: ${description}`,
    `Power budget at level 1, 1 star: between ${budget.min} and ${budget.max}.`,
    `Caps: atk ${caps.atk.join("-")}, def ${caps.def.join("-")}, hp ${caps.hp.join("-")}, armyBoost ${caps.armyBoost.join("-")},`,
    `ability damage ${caps.damage.join("-")}, cooldownSec ${caps.cooldownSec.join("-")}, durationSec ${caps.durationSec.join("-")}, bonus ${caps.bonus.join("-")}.`,
    "role is one of striker, warden, marshal, siege, mender.",
    "ability.type is one of strike, rally, shield, sunder, heal.",
    "strike and sunder deal damage. rally and shield use bonus and durationSec. heal uses damage as healing.",
    "Do not copy these existing abilities: " + (taken || "none yet"),
    "JSON shape: {\"name\",\"title\",\"story\",\"role\",\"atk\",\"def\",\"hp\",\"armyBoost\",\"ability\":{\"name\",\"type\",\"description\",\"damage\",\"cooldownSec\",\"durationSec\",\"bonus\"}}",
  ].join("\n");
}

export function parseHeroDraft(raw: unknown): HeroDraft | null {
  const data = typeof raw === "string" ? safeJson(raw) : raw;
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  const ability = record.ability;
  if (!ability || typeof ability !== "object") return null;
  const act = ability as Record<string, unknown>;
  if (typeof record.name !== "string" || typeof act.type !== "string") return null;
  return {
    name: String(record.name),
    title: String(record.title ?? ""),
    story: String(record.story ?? ""),
    role: record.role as HeroDraft["role"],
    atk: Number(record.atk),
    def: Number(record.def),
    hp: Number(record.hp),
    armyBoost: Number(record.armyBoost),
    ability: {
      name: String(act.name ?? ""),
      type: act.type as HeroDraft["ability"]["type"],
      description: String(act.description ?? ""),
      damage: Number(act.damage),
      cooldownSec: Number(act.cooldownSec),
      durationSec: Number(act.durationSec),
      bonus: Number(act.bonus),
    },
  };
}

function safeJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

export async function forgeLegendarySpec(options: {
  description: string;
  seed: number;
  existing: AbilitySig[];
  gemini?: (prompt: string) => Promise<unknown>;
}): Promise<ForgedHero> {
  const description = options.description.slice(0, 400);
  let draft: HeroDraft | null = null;
  let source: ForgedHero["source"] = "rules";
  if (options.gemini && description.trim()) {
    try {
      const raw = await options.gemini(buildLegendaryPrompt(description, options.existing));
      draft = parseHeroDraft(raw);
      if (draft) source = "gemini";
    } catch {
      draft = null;
    }
  }
  if (!draft) draft = draftFromDescription(description, options.seed);
  const balanced = balanceHero(draft, options.existing, "legendary");
  return { ...balanced, source };
}
