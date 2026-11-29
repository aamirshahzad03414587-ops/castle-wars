import type { ResourceBag } from "./types.js";

/** How many castles a kingdom holds before the next one opens. Override in directory/config. */
export const DEFAULT_CASTLE_CAP = 1000;

export interface WarWindowConfig {
  /** 0 = Sunday … 5 = Friday. */
  startWeekday: number;
  startHourUtc: number;
  durationHours: number;
}

/** Friday 18:00 UTC through Sunday 18:00 UTC. */
export const DEFAULT_WAR_WINDOW: WarWindowConfig = {
  startWeekday: 5,
  startHourUtc: 18,
  durationHours: 48,
};

export interface StateSlot {
  id: string;
  sequence: number;
  castleCount: number;
  cap: number;
  status: "open" | "full";
}

export interface Assignment {
  stateId: string;
  sequence: number;
  openedNew: boolean;
  states: StateSlot[];
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export function stateIdFor(sequence: number): string {
  return `state-${String(sequence).padStart(3, "0")}`;
}

const STATE_NAMES = [
  "Ember March",
  "River Crown",
  "Ashen Holt",
  "Goldwater",
  "High Cairn",
  "Mourne Reach",
  "Lantern Vale",
  "Iron Orchard",
];

export function stateName(sequence: number): string {
  const base = STATE_NAMES[(sequence - 1) % STATE_NAMES.length] ?? "Kingdom";
  const cycle = Math.floor((sequence - 1) / STATE_NAMES.length);
  return cycle > 0 ? `${base} ${cycle + 1}` : base;
}

/**
 * Put the next castle in the newest kingdom that still has room.
 * When every kingdom is full, open the next one and take its first seat.
 */
export function assignCastle(states: StateSlot[], cap: number): Assignment {
  const limit = Math.max(1, Math.floor(cap));
  const sorted = [...states].sort((a, b) => a.sequence - b.sequence);
  const open = [...sorted].reverse().find((slot) => slot.status === "open" && slot.castleCount < Math.min(slot.cap, limit));
  if (open) {
    const castleCount = open.castleCount + 1;
    const status = castleCount >= limit ? "full" : "open";
    return {
      stateId: open.id,
      sequence: open.sequence,
      openedNew: false,
      states: sorted.map((slot) => (slot.id === open.id ? { ...slot, castleCount, cap: limit, status } : slot)),
    };
  }
  const sequence = (sorted.at(-1)?.sequence ?? 0) + 1;
  const created: StateSlot = {
    id: stateIdFor(sequence),
    sequence,
    castleCount: 1,
    cap: limit,
    status: limit <= 1 ? "full" : "open",
  };
  return { stateId: created.id, sequence, openedNew: true, states: [...sorted, created] };
}

export interface WarWindow {
  open: boolean;
  startsAt: number;
  endsAt: number;
  key: string;
}

function weekdayStart(now: number, weekday: number, hour: number): number {
  const date = new Date(now);
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, 0, 0, 0);
  const day = new Date(midnight).getUTCDay();
  const delta = (day - weekday + 7) % 7;
  let start = midnight - delta * DAY;
  if (start > now) start -= 7 * DAY;
  return start;
}

/** The weekend war is decided only from the server clock and the published config. */
export function warWindow(now: number, config: WarWindowConfig = DEFAULT_WAR_WINDOW): WarWindow {
  const duration = Math.min(7 * 24, Math.max(1, config.durationHours)) * HOUR;
  const start = weekdayStart(now, config.startWeekday, config.startHourUtc);
  const end = start + duration;
  if (now >= start && now < end) {
    return { open: true, startsAt: start, endsAt: end, key: String(start) };
  }
  const next = start + 7 * DAY;
  return { open: false, startsAt: next, endsAt: next + duration, key: String(next) };
}

export function crossStateAttack(input: {
  attackerStateId: string;
  defenderStateId: string;
  now: number;
  config?: WarWindowConfig;
}): { allowed: boolean; windowOpen: boolean; reason: string } {
  const window = warWindow(input.now, input.config ?? DEFAULT_WAR_WINDOW);
  if (input.attackerStateId === input.defenderStateId) {
    return { allowed: true, windowOpen: window.open, reason: "same-state" };
  }
  if (!window.open) {
    return {
      allowed: false,
      windowOpen: false,
      reason: "The kingdoms are at peace. Cross-state marches open with the weekend war.",
    };
  }
  return { allowed: true, windowOpen: true, reason: "war-window" };
}

export function plunderPoints(loot: Pick<ResourceBag, "gold" | "food" | "wood" | "stone">): number {
  return Math.max(1, Math.round((loot.gold + loot.food + loot.wood + loot.stone) / 80));
}
