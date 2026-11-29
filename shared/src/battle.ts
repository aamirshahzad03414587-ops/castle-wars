import { MATCHUP, TROOPS, tierMultiplier } from "./catalog.js";
import { carryCap } from "./economy.js";
import { nextMulberry } from "./rng.js";
import type { CombatAbility, ResourceBag, TroopId } from "./types.js";
import { emptyResources } from "./types.js";

export const TICK_MS = 100;
export const MAX_TICKS = 200;
export const ABILITY_TOLERANCE_TICKS = 40;
export const BATTLE_WALL_X = 76;

export interface CombatHero {
  name: string;
  atk: number;
  def: number;
  hp: number;
  armyBoost: number;
  ability: CombatAbility;
}

export interface StackInput {
  troopId: TroopId;
  count: number;
  tier: number;
  /** "own" or a garrison stack id. */
  origin?: string;
}

export interface BattleSide {
  name: string;
  troops: StackInput[];
  hero: CombatHero | null;
  wallLevel: number;
  /** Cosmetic. The sim ignores it. Absent means the default painted legion. */
  legionSkinId?: string | null;
}

export interface BattleSetup {
  attacker: BattleSide;
  defender: BattleSide;
}

export type Side = "attacker" | "defender";

export interface Squad {
  id: string;
  side: Side;
  troopId: TroopId;
  count: number;
  initialCount: number;
  tier: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  x: number;
  y: number;
  lane: number;
  range: number;
  speed: number;
  cooldown: number;
  cooldownLeft: number;
  wallPressure: number;
  alive: boolean;
  origin: string;
}

export interface SimEvent {
  tick: number;
  kind: "hit" | "wall" | "ability" | "breach" | "heal" | "end";
  side: Side;
  x: number;
  y: number;
  amount: number;
  text: string;
}

interface Effect {
  side: Side;
  type: "rally" | "shield";
  until: number;
  bonus: number;
}

export interface BattleState {
  setup: BattleSetup;
  rng: number;
  tick: number;
  squads: Squad[];
  wallHp: number;
  wallMax: number;
  effects: Effect[];
  attackerUses: number;
  defenderUses: number;
  attackerLast: number;
  defenderLast: number;
  log: string[];
  events: SimEvent[];
  finished: boolean;
  winner: Side | null;
  moment: number;
}

export interface BattleSummary {
  winner: Side;
  ticks: number;
  squads: Squad[];
  wallHp: number;
  wallMax: number;
  log: string[];
  attackerHp: number;
  defenderHp: number;
}

export function wallHitPoints(level: number): number {
  if (level <= 0) return 0;
  return Math.round(80 + level * 70 + Math.pow(level, 1.35) * 16);
}

function opposite(side: Side): Side {
  return side === "attacker" ? "defender" : "attacker";
}

function living(state: BattleState, side: Side): Squad[] {
  return state.squads.filter((squad) => squad.alive && squad.side === side);
}

function sumHp(squads: Squad[]): number {
  return squads.reduce((sum, squad) => sum + Math.max(0, squad.hp), 0);
}

function pushLog(state: BattleState, line: string): void {
  if (state.log[state.log.length - 1] === line) return;
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
}

function roll(state: BattleState): number {
  const next = nextMulberry(state.rng);
  state.rng = next.state;
  return next.value;
}

export function momentScore(state: BattleState, side: Side): number {
  const hero = side === "attacker" ? state.setup.attacker.hero : state.setup.defender.hero;
  if (!hero) return 1;
  const foes = living(state, opposite(side));
  const friends = living(state, side);
  const max = friends.reduce((sum, squad) => sum + squad.maxHp, 0);
  const pct = max > 0 ? sumHp(friends) / max : 1;
  switch (hero.ability.type) {
    case "sunder":
      if (state.wallMax <= 0 || state.wallHp <= 0) return 1;
      return state.wallHp / state.wallMax > 0.4 ? 1.55 : 1.12;
    case "strike":
      return foes.length >= 3 ? 1.5 : foes.length === 2 ? 1.25 : 1;
    case "rally":
      return friends.some((squad) => (side === "attacker" ? squad.x >= 58 : squad.x <= 82)) ? 1.5 : 1.05;
    case "shield":
      return pct < 0.75 ? 1.5 : 1;
    case "heal":
      return pct < 0.62 ? 1.55 : 1;
    default:
      return 1;
  }
}

function abilityReady(state: BattleState, side: Side): boolean {
  const hero = side === "attacker" ? state.setup.attacker.hero : state.setup.defender.hero;
  const uses = side === "attacker" ? state.attackerUses : state.defenderUses;
  const last = side === "attacker" ? state.attackerLast : state.defenderLast;
  if (!hero || state.finished) return false;
  if (uses >= 2 || state.tick < 25) return false;
  if (uses > 0 && state.tick - last < hero.ability.cooldownSec * 10) return false;
  return true;
}

export function attackerAbilityReady(state: BattleState): boolean {
  return abilityReady(state, "attacker");
}

function rallyBonus(state: BattleState, side: Side): number {
  return state.effects
    .filter((effect) => effect.side === side && effect.type === "rally" && effect.until > state.tick)
    .reduce((sum, effect) => sum + effect.bonus, 0);
}

function shieldBonus(state: BattleState, side: Side): number {
  return state.effects
    .filter((effect) => effect.side === side && effect.type === "shield" && effect.until > state.tick)
    .reduce((sum, effect) => sum + effect.bonus, 0);
}

function castAbility(state: BattleState, side: Side): void {
  const hero = side === "attacker" ? state.setup.attacker.hero : state.setup.defender.hero;
  if (!hero) return;
  const moment = momentScore(state, side);
  const ability = hero.ability;
  const foes = living(state, opposite(side));
  const friends = living(state, side);
  if (ability.type === "strike") {
    const each = (ability.damage * moment) / Math.max(1, foes.length);
    for (const foe of foes) foe.hp -= each;
    pushLog(state, `${hero.name} unleashes ${ability.name}.`);
  } else if (ability.type === "sunder") {
    const amount = ability.damage * 1.35 * moment;
    state.wallHp -= amount;
    pushLog(state, `${hero.name} calls ${ability.name} against the wall.`);
  } else if (ability.type === "heal") {
    const each = (ability.damage * moment) / Math.max(1, friends.length);
    for (const friend of friends) friend.hp = Math.min(friend.maxHp, friend.hp + each);
    pushLog(state, `${hero.name} mends the line with ${ability.name}.`);
  } else if (ability.type === "rally" || ability.type === "shield") {
    state.effects.push({
      side,
      type: ability.type,
      until: state.tick + Math.max(1, ability.durationSec) * 10,
      bonus: ability.bonus * moment,
    });
    pushLog(state, `${hero.name} raises ${ability.name}.`);
  }
  state.events.push({
    tick: state.tick,
    kind: ability.type === "heal" ? "heal" : "ability",
    side,
    x: side === "attacker" ? 18 : 84,
    y: 18,
    amount: Math.round(ability.damage * moment),
    text: ability.name,
  });
  if (side === "attacker") {
    state.attackerUses += 1;
    state.attackerLast = state.tick;
  } else {
    state.defenderUses += 1;
    state.defenderLast = state.tick;
  }
}

function makeSquad(side: Side, input: StackInput, index: number, hero: CombatHero | null): Squad {
  const stats = TROOPS[input.troopId];
  const mult = tierMultiplier(input.tier);
  const lane = index % 3;
  return {
    id: `${side}_${input.troopId}_${index}`,
    side,
    troopId: input.troopId,
    count: input.count,
    initialCount: input.count,
    tier: input.tier,
    hp: stats.hp * input.count * mult,
    maxHp: stats.hp * input.count * mult,
    atk: stats.atk * mult,
    def: stats.def * mult + (hero ? hero.def * 0.04 : 0),
    x: side === "attacker" ? 8 + index * 5 : 72 - index * 3,
    y: [26, 50, 74][lane] ?? 50,
    lane,
    range: stats.range,
    speed: stats.speed,
    cooldown: stats.cooldown,
    cooldownLeft: index * 2,
    wallPressure: stats.wallPressure,
    alive: input.count > 0,
    origin: input.origin ?? "own",
  };
}

export function initBattle(setup: BattleSetup, seed: number): BattleState {
  const squads: Squad[] = [];
  setup.attacker.troops.forEach((stack, index) => {
    if (stack.count > 0) squads.push(makeSquad("attacker", stack, index, setup.attacker.hero));
  });
  setup.defender.troops.forEach((stack, index) => {
    if (stack.count > 0) squads.push(makeSquad("defender", stack, index, setup.defender.hero));
  });
  const wallMax = wallHitPoints(setup.defender.wallLevel);
  const state: BattleState = {
    setup,
    rng: seed | 0,
    tick: 0,
    squads,
    wallHp: wallMax,
    wallMax,
    effects: [],
    attackerUses: 0,
    defenderUses: 0,
    attackerLast: -999,
    defenderLast: -999,
    log: [`${setup.attacker.name} marches on ${setup.defender.name}.`],
    events: [],
    finished: false,
    winner: null,
    moment: 1,
  };
  if (living(state, "attacker").length === 0) {
    state.finished = true;
    state.winner = "defender";
    pushLog(state, "No soldiers marched. The keep never opened its gate.");
  } else if (living(state, "defender").length === 0 && wallMax <= 0) {
    state.finished = true;
    state.winner = "attacker";
    pushLog(state, "The castle stands empty.");
  }
  state.moment = momentScore(state, "attacker");
  return state;
}

function nearest(state: BattleState, squad: Squad): Squad | null {
  let best: Squad | null = null;
  let bestDist = Infinity;
  for (const other of state.squads) {
    if (!other.alive || other.side === squad.side) continue;
    const dist = Math.abs(other.x - squad.x) + Math.abs(other.lane - squad.lane) * 10;
    if (dist < bestDist) {
      best = other;
      bestDist = dist;
    }
  }
  return best;
}

function inRange(a: Squad, b: Squad): boolean {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.lane - b.lane) * 12;
  return Math.hypot(dx, dy) <= a.range + 1.5;
}

function moveSquads(state: BattleState): void {
  for (const squad of state.squads) {
    if (!squad.alive) continue;
    const target = nearest(state, squad);
    if (squad.troopId === "archer") {
      const aim = target ? target.x : BATTLE_WALL_X;
      const stop = Math.min(BATTLE_WALL_X - 4, aim - Math.min(squad.range, 24));
      if (squad.side === "attacker" && squad.x < stop) squad.x = Math.min(stop, squad.x + squad.speed);
      if (squad.side === "defender" && state.wallHp <= 0 && target && squad.x > target.x + squad.range * 0.7) {
        squad.x -= squad.speed * 0.65;
      }
      continue;
    }
    if (squad.side === "attacker") {
      const stop = state.wallHp > 0 ? BATTLE_WALL_X - 2.2 : target ? Math.max(squad.x, target.x - 4.5) : BATTLE_WALL_X;
      if (squad.x < stop) squad.x += squad.speed;
    } else {
      const hold = state.wallHp > 0 ? BATTLE_WALL_X - 8 : target ? target.x + 5 : 36;
      if (squad.x > hold) squad.x = Math.max(hold, squad.x - squad.speed * 0.85);
    }
  }
}

function outgoing(state: BattleState, side: Side): number {
  const hero = side === "attacker" ? state.setup.attacker.hero : state.setup.defender.hero;
  const boost = hero ? 1 + hero.armyBoost / 100 : 1;
  const atk = hero ? 1 + hero.atk / 380 : 1;
  return boost * atk * (1 + rallyBonus(state, side) / 100);
}

function mitigate(amount: number, def: number, shield: number): number {
  const reduced = amount * (80 / (80 + Math.max(0, def)));
  const factor = 1 - Math.min(0.55, Math.max(0, shield) / 100);
  return Math.max(0.3, reduced * factor);
}

function fight(state: BattleState): void {
  const hits: { squad: Squad; amount: number }[] = [];
  let wallDamage = 0;
  for (const squad of state.squads) {
    if (!squad.alive) continue;
    if (squad.cooldownLeft > 0) {
      squad.cooldownLeft -= 1;
      continue;
    }
    const target = nearest(state, squad);
    const variance = 0.9 + roll(state) * 0.2;
    const mult = outgoing(state, squad.side);
    const power = squad.atk * squad.count * 0.16 * variance * mult;
    const nearWall = squad.side === "attacker" && squad.x >= BATTLE_WALL_X - squad.range - 1;
    if (squad.troopId === "ram" && state.wallHp > 0 && nearWall) {
      wallDamage += power * squad.wallPressure * 3.1;
      squad.cooldownLeft = squad.cooldown;
      continue;
    }
    if (target && inRange(squad, target)) {
      const match = MATCHUP[squad.troopId][target.troopId];
      let amount = power * match;
      const blocked = state.wallHp > 0 && squad.side === "attacker" && target.x >= BATTLE_WALL_X - 1 && squad.range < 12;
      if (blocked) {
        amount *= 0.4;
        wallDamage += power * squad.wallPressure;
      }
      hits.push({ squad: target, amount: mitigate(amount, target.def + defenderHeroDef(state, target.side), shieldBonus(state, target.side)) });
      state.events.push({
        tick: state.tick,
        kind: "hit",
        side: squad.side,
        x: (squad.x + target.x) / 2,
        y: (squad.y + target.y) / 2,
        amount: Math.round(amount),
        text: squad.troopId,
      });
      squad.cooldownLeft = squad.cooldown;
      continue;
    }
    if (nearWall && state.wallHp > 0 && squad.wallPressure > 0) {
      wallDamage += power * squad.wallPressure;
      squad.cooldownLeft = squad.cooldown;
    }
  }
  for (const hit of hits) hit.squad.hp -= hit.amount;
  if (wallDamage > 0 && state.wallHp > 0) {
    state.wallHp -= wallDamage;
    state.events.push({
      tick: state.tick,
      kind: "wall",
      side: "attacker",
      x: BATTLE_WALL_X,
      y: 42,
      amount: Math.round(wallDamage),
      text: "",
    });
    if (state.wallHp <= 0) {
      state.wallHp = 0;
      pushLog(state, "The wall breaks. The yard is open.");
      state.events.push({ tick: state.tick, kind: "breach", side: "attacker", x: BATTLE_WALL_X, y: 40, amount: 0, text: "Breach" });
    }
  }
}

function defenderHeroDef(state: BattleState, side: Side): number {
  const hero = side === "attacker" ? state.setup.attacker.hero : state.setup.defender.hero;
  return hero ? hero.def * 0.08 : 0;
}

function reap(state: BattleState): void {
  for (const squad of state.squads) {
    if (squad.hp <= 0) {
      squad.hp = 0;
      squad.alive = false;
    }
  }
}

function finishIfNeeded(state: BattleState): void {
  const attackers = living(state, "attacker");
  const defenders = living(state, "defender");
  if (attackers.length === 0) {
    state.finished = true;
    state.winner = "defender";
    pushLog(state, `${state.setup.attacker.name} is thrown back.`);
    return;
  }
  if (defenders.length === 0) {
    state.finished = true;
    state.winner = "attacker";
    pushLog(state, `${state.setup.defender.name} yields the yard.`);
  }
}

export function stepBattle(state: BattleState, attackerUsesAbility: boolean): void {
  if (state.finished) return;
  if (attackerUsesAbility && abilityReady(state, "attacker")) castAbility(state, "attacker");
  const defenderMoment = momentScore(state, "defender");
  if (abilityReady(state, "defender") && (defenderMoment >= 1.35 || state.tick >= 165)) castAbility(state, "defender");
  moveSquads(state);
  fight(state);
  reap(state);
  finishIfNeeded(state);
  state.tick += 1;
  if (!state.finished && state.tick >= MAX_TICKS) {
    const atkMax = state.squads.filter((squad) => squad.side === "attacker").reduce((sum, squad) => sum + squad.maxHp, 0);
    const defMax = state.squads.filter((squad) => squad.side === "defender").reduce((sum, squad) => sum + squad.maxHp, 0);
    const atkPct = atkMax > 0 ? sumHp(living(state, "attacker")) / atkMax : 0;
    const defPct = defMax > 0 ? sumHp(living(state, "defender")) / defMax : 0;
    state.winner = atkPct > defPct ? "attacker" : "defender";
    state.finished = true;
    pushLog(state, state.winner === "attacker" ? "The horn sounds. The field is yours." : "Dusk falls. The castle holds.");
  }
  state.moment = momentScore(state, "attacker");
}

export function fastForward(state: BattleState, actions: { tick: number }[], targetTick: number): void {
  const wanted = new Set(actions.map((action) => action.tick));
  while (!state.finished && state.tick < targetTick) stepBattle(state, wanted.has(state.tick));
}

export function simulateBattle(setup: BattleSetup, seed: number, actions: { tick: number }[]): BattleSummary {
  const state = initBattle(setup, seed);
  fastForward(state, actions, MAX_TICKS + 1);
  return summarize(state);
}

export function canCommitAbility(setup: BattleSetup, seed: number, prior: { tick: number }[], tick: number): boolean {
  if (!Number.isInteger(tick) || tick < 0 || tick >= MAX_TICKS) return false;
  const state = initBattle(setup, seed);
  fastForward(state, prior, tick);
  if (state.finished || state.tick !== tick) return false;
  return attackerAbilityReady(state);
}

function summarize(state: BattleState): BattleSummary {
  return {
    winner: state.winner ?? "defender",
    ticks: state.tick,
    squads: state.squads.map((squad) => ({ ...squad })),
    wallHp: Math.max(0, state.wallHp),
    wallMax: state.wallMax,
    log: [...state.log],
    attackerHp: sumHp(living(state, "attacker")),
    defenderHp: sumHp(living(state, "defender")),
  };
}

function lossFraction(lostFrac: number, won: boolean, mode: "pvp" | "pve"): number {
  if (mode === "pvp" && won) return Math.max(lostFrac, 0.08);
  if (mode === "pvp" && !won) return Math.min(0.92, Math.max(lostFrac, 0.42));
  if (mode === "pve" && won) return Math.max(lostFrac * 0.55, 0.03);
  return Math.min(0.62, Math.max(lostFrac, 0.2));
}

export function lossesByOrigin(
  squads: Squad[],
  side: Side,
  won: boolean,
  mode: "pvp" | "pve",
): Record<string, Record<TroopId, number>> {
  const grouped: Record<string, Record<TroopId, number>> = {};
  for (const squad of squads) {
    if (squad.side !== side) continue;
    const lostFrac = 1 - (squad.maxHp > 0 ? squad.hp / squad.maxHp : 1);
    const frac = lossFraction(lostFrac, won, mode);
    const origin = squad.origin || "own";
    const bucket = grouped[origin] ?? { swordsman: 0, archer: 0, knight: 0, ram: 0 };
    bucket[squad.troopId] += Math.min(squad.initialCount, Math.round(squad.initialCount * frac));
    grouped[origin] = bucket;
  }
  return grouped;
}

export function computeCasualties(
  squads: Squad[],
  side: Side,
  won: boolean,
  mode: "pvp" | "pve",
): Record<TroopId, number> {
  const losses = { swordsman: 0, archer: 0, knight: 0, ram: 0 } satisfies Record<TroopId, number>;
  for (const bucket of Object.values(lossesByOrigin(squads, side, won, mode))) {
    for (const id of Object.keys(losses) as TroopId[]) losses[id] += bucket[id] ?? 0;
  }
  return losses;
}

export function pvpLoot(resources: ResourceBag, keepLevel: number, won: boolean): ResourceBag {
  const loot = emptyResources();
  if (!won) return loot;
  const cap = carryCap(keepLevel);
  for (const key of ["gold", "food", "wood", "stone"] as const) {
    loot[key] = Math.min(cap, Math.floor(resources[key] * 0.12));
  }
  return loot;
}

export function trophyDelta(won: boolean, underdog: boolean): number {
  if (won) return underdog ? 18 : 12;
  return -8;
}
