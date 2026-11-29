export * from "./types.js";
export * from "./rng.js";
export * from "./result.js";
export * from "./catalog.js";
export * from "./economy.js";
export * from "./progress.js";
export * from "./heroes.js";
export * from "./power.js";
export * from "./summon.js";
export * from "./names.js";
export * from "./balancer.js";
export * from "./forge.js";
export * from "./battle.js";
export * from "./campaign.js";
export * from "./actions.js";
export * from "./bots.js";
export * from "./states.js";
export * from "./reinforce.js";

export const COUNTER_SHARDS = 20;
export const GAME_VERSION = "0.10.0";

export function counterShard(kind: "summons" | "battles", bucket: number): string {
  const safe = ((bucket % COUNTER_SHARDS) + COUNTER_SHARDS) % COUNTER_SHARDS;
  return `${kind}_${safe}`;
}
