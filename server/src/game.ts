import "./admin.js";
import { FieldValue, getFirestore, type Transaction } from "firebase-admin/firestore";
import { GameError } from "./errors.js";
import {
  ABILITY_TOLERANCE_TICKS,
  BOT_IDS,
  COUNTER_SHARDS,
  TICK_MS,
  TROOP_IDS,
  applyBattleReturn,
  armyPower,
  assertPace,
  assignCommander,
  ascendHero,
  levelUpHero,
  balanceHero,
  beginMarch,
  canCommitAbility,
  claimAchievement,
  claimQuest,
  computeCasualties,
  dispatchReinforcement,
  houseStack,
  lossesByOrigin,
  recallReinforcement,
  counterShard,
  createPlayer,
  draftFatedHero,
  effectiveHero,
  emptyResources,
  forgeLegendarySpec,
  hashString,
  isBuildingId,
  isTroopId,
  materializeBots,
  performSummon,
  pvpLoot,
  recordPower,
  settled,
  signatureOf,
  simulateBattle,
  stageById,
  stagePayout,
  stageSide,
  stageUnlocked,
  startBuildingUpgrade,
  startTierUpgrade,
  startTraining,
  assignCastle,
  crossStateAttack,
  DEFAULT_CASTLE_CAP,
  DEFAULT_WAR_WINDOW,
  plunderPoints,
  stateName,
  summonSeed,
  toPublicPlayer,
  trophyDelta,
  validDisplayName,
  warWindow,
  type StateSlot,
  type AbilitySig,
  type BattleSetup,
  type BattleSide,
  type HeroRecord,
  type PrivateState,
  type TroopId,
} from "../../shared/src/index.js";
import { askGemini } from "./gemini.js";

const db = getFirestore();

type Payload = Record<string, unknown>;

export interface Caller {
  uid: string;
  signInProvider: string;
}

function text(data: Payload, key: string): string {
  return typeof data[key] === "string" ? data[key] : "";
}

function countsOf(data: Payload): Partial<Record<TroopId, number>> {
  const raw = data.counts;
  const counts: Partial<Record<TroopId, number>> = {};
  if (!raw || typeof raw !== "object") return counts;
  for (const id of TROOP_IDS) {
    const value = (raw as Record<string, unknown>)[id];
    if (typeof value === "number" && Number.isInteger(value)) counts[id] = value;
  }
  return counts;
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

async function claimName(uid: string, raw: string): Promise<string> {
  const name = validDisplayName(raw);
  if (!name) throw new GameError("invalid-argument", "Use 3–18 letters, numbers, spaces, or hyphens.");
  const id = slug(name);
  await db.runTransaction(async (tx) => {
    const ref = db.doc(`usernames/${id}`);
    const snap = await tx.get(ref);
    if (snap.exists && snap.get("uid") !== uid) {
      throw new GameError("already-exists", "Another castle already flies that name.");
    }
    tx.set(ref, { uid, name });
  });
  return name;
}

function castleRef(stateId: string, uid: string) {
  return db.doc(`states/${stateId}/castles/${uid}`);
}

function publicRef(stateId: string, uid: string) {
  return db.doc(`states/${stateId}/public/${uid}`);
}

function heroCol(stateId: string, uid: string) {
  return db.collection(`states/${stateId}/castles/${uid}/heroes`);
}

async function heroesOf(stateId: string, uid: string): Promise<HeroRecord[]> {
  const snap = await heroCol(stateId, uid).get();
  return snap.docs.map((doc) => doc.data() as HeroRecord);
}

async function heroesIn(tx: Transaction, stateId: string, uid: string): Promise<HeroRecord[]> {
  const snap = await tx.get(heroCol(stateId, uid));
  return snap.docs.map((doc) => doc.data() as HeroRecord);
}

function writePair(tx: Transaction, state: PrivateState, heroes: HeroRecord[], now: number) {
  tx.set(castleRef(state.stateId, state.uid), state);
  tx.set(publicRef(state.stateId, state.uid), toPublicPlayer(state, heroes, now));
}

async function claimKingdom(uid: string, now: number): Promise<string> {
  return db.runTransaction(async (tx) => {
    const existing = await tx.get(db.doc(`playerDirectory/${uid}`));
    if (existing.exists && existing.get("stateId")) return String(existing.get("stateId"));
    const configSnap = await tx.get(db.doc("realmConfig/live"));
    const cap = Number(configSnap.get("castleCap") ?? DEFAULT_CASTLE_CAP);
    const listed = await tx.get(db.collection("realmDirectory").orderBy("sequence"));
    const slots: StateSlot[] = listed.docs.map((doc) => ({
      id: doc.id,
      sequence: Number(doc.get("sequence")),
      castleCount: Number(doc.get("castleCount")),
      cap: Number(doc.get("cap") ?? cap),
      status: doc.get("status") === "full" ? "full" : "open",
    }));
    const assigned = assignCastle(slots, cap);
    if (!configSnap.exists) {
      tx.set(db.doc("realmConfig/live"), { castleCap: DEFAULT_CASTLE_CAP, war: DEFAULT_WAR_WINDOW, seeded: true, seededAt: now });
    }
    for (const slot of assigned.states) {
      tx.set(db.doc(`realmDirectory/${slot.id}`), { ...slot, name: stateName(slot.sequence), updatedAt: now }, { merge: true });
    }
    tx.set(db.doc(`playerDirectory/${uid}`), { stateId: assigned.stateId, updatedAt: now });
    return assigned.stateId;
  });
}

async function bumpCounter(kind: "summons" | "battles", amount = 1) {
  const shard = counterShard(kind, Math.floor(Math.random() * COUNTER_SHARDS));
  await db.doc(`counters/${shard}`).set({ n: FieldValue.increment(amount) }, { merge: true });
}

async function ensureWorld(now: number) {
  const ref = db.doc("realmConfig/live");
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.get("seeded") === true) return;
    const bots = materializeBots(now);
    tx.set(ref, { seeded: true, seededAt: now, castleCap: DEFAULT_CASTLE_CAP, war: DEFAULT_WAR_WINDOW });
    tx.set(db.doc("realmDirectory/state-001"), {
      id: "state-001",
      sequence: 1,
      name: stateName(1),
      castleCount: bots.length,
      cap: DEFAULT_CASTLE_CAP,
      status: "open",
      updatedAt: now,
    });
    for (const bot of bots) {
      const state = { ...bot.state, stateId: "state-001" };
      tx.set(castleRef("state-001", state.uid), state);
      tx.set(publicRef("state-001", state.uid), toPublicPlayer(state, bot.hero ? [bot.hero] : [], now));
      if (bot.hero) tx.set(heroCol("state-001", state.uid).doc(bot.hero.id), bot.hero);
      tx.set(db.doc(`playerDirectory/${state.uid}`), { stateId: "state-001", displayName: state.displayName, updatedAt: now });
      tx.set(db.doc(`usernames/${slug(state.displayName)}`), { uid: state.uid, name: state.displayName });
    }
  });
}

function battleRef(stateId: string, battleId: string, cross: boolean) {
  return cross ? db.doc(`warBattles/${battleId}`) : db.doc(`states/${stateId}/battles/${battleId}`);
}

function sideFrom(state: PrivateState, heroes: HeroRecord[], counts: Partial<Record<TroopId, number>> | null): BattleSide {
  const hero = heroes.find((item) => item.id === state.armyHeroId) ?? null;
  const troops: { troopId: (typeof TROOP_IDS)[number]; count: number; tier: number; origin: string }[] = [];
  if (counts) {
    for (const id of TROOP_IDS) {
      const count = counts[id] ?? 0;
      if (count > 0) troops.push({ troopId: id, count, tier: state.troops[id].tier, origin: "own" });
    }
  } else {
    for (const id of TROOP_IDS) {
      if (state.troops[id].count > 0) troops.push({ troopId: id, count: state.troops[id].count, tier: state.troops[id].tier, origin: "own" });
    }
    for (const stack of state.garrison ?? []) {
      for (const id of TROOP_IDS) {
        const count = stack.troops?.[id] ?? 0;
        if (count > 0) troops.push({ troopId: id, count, tier: stack.tiers?.[id] || 1, origin: stack.id });
      }
    }
  }
  return {
    name: state.displayName,
    troops,
    hero: hero ? effectiveHero(hero) : null,
    wallLevel: counts ? 0 : state.buildings.walls.level,
    legionSkinId: state.cosmetics?.legionSkinId ?? null,
  };
}

function sidePower(side: BattleSide): number {
  const troops = {
    swordsman: { count: 0, tier: 1 },
    archer: { count: 0, tier: 1 },
    knight: { count: 0, tier: 1 },
    ram: { count: 0, tier: 1 },
  };
  for (const stack of side.troops) {
    const prev = troops[stack.troopId];
    troops[stack.troopId] = { count: prev.count + stack.count, tier: Math.max(prev.tier, stack.tier) };
  }
  return armyPower(troops, side.hero, side.wallLevel);
}

async function loadSigs(): Promise<AbilitySig[]> {
  const snap = await db.collection("abilityIndex").get();
  const sigs: AbilitySig[] = [];
  for (const doc of snap.docs) {
    const entries = doc.get("entries");
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (entry && typeof entry.name === "string" && typeof entry.type === "string") {
        sigs.push({
          name: entry.name,
          type: entry.type,
          damage: Number(entry.damage) || 0,
          cooldownSec: Number(entry.cooldownSec) || 0,
        });
      }
    }
  }
  return sigs;
}

async function rememberAbility(sig: AbilitySig) {
  const ref = db.doc(`abilityIndex/${sig.type}_${hashString(sig.name) % 10}`);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const entries = Array.isArray(snap.get("entries")) ? [...snap.get("entries")] : [];
    const trimmed = entries.length >= 120 ? entries.slice(-119) : entries;
    trimmed.push(sig);
    tx.set(ref, { entries: trimmed });
  });
}

async function resolveBattle(battleId: string, uid: string, stateId: string, now: number) {
  const localRef = battleRef(stateId, battleId, false);
  const warRef = battleRef(stateId, battleId, true);
  const probe = await localRef.get();
  const located = probe.exists ? localRef : warRef;
  const result = await db.runTransaction(async (tx) => {
    const battleSnap = await tx.get(located);
    if (!battleSnap.exists) throw new GameError("not-found", "That march is not on the rolls.");
    const battle = battleSnap.data() as {
      attackerId: string;
      defenderId: string | null;
      mode: "pvp" | "pve";
      stageId: string | null;
      seed: number;
      setup: BattleSetup;
      actions: { tick: number }[];
      status: string;
      attackerStateId?: string;
      defenderStateId?: string;
      cross?: boolean;
      result?: Record<string, unknown>;
    };
    if (battle.attackerId !== uid) throw new GameError("permission-denied", "This is not your march.");
    if (battle.status === "resolved") return battle.result;
    const attackerRef = castleRef(stateId, uid);
    const attackerSnap = await tx.get(attackerRef);
    if (!attackerSnap.exists) throw new GameError("not-found", "Your castle is missing.");
    const attackerHeroes = await heroesIn(tx, stateId, uid);
    let defender: PrivateState | null = null;
    let defenderHeroes: HeroRecord[] = [];
    const defenderStateId = battle.defenderStateId || stateId;
    if (battle.mode === "pvp" && battle.defenderId) {
      const defenderSnap = await tx.get(castleRef(defenderStateId, battle.defenderId));
      if (!defenderSnap.exists) throw new GameError("not-found", "That castle is gone.");
      defender = settled(defenderSnap.data() as PrivateState, now);
      defenderHeroes = await heroesIn(tx, defenderStateId, battle.defenderId);
    }
    const summary = simulateBattle(battle.setup, battle.seed, battle.actions ?? []);
    const won = summary.winner === "attacker";
    const losses = computeCasualties(summary.squads, "attacker", won, battle.mode);
    let gain = emptyResources();
    let trophies = 0;
    if (battle.mode === "pve") {
      const stage = stageById(battle.stageId ?? "");
      if (!stage) throw new GameError("failed-precondition", "The road has no such battle.");
      const first = !(attackerSnap.data() as PrivateState).campaignCleared?.includes(stage.id);
      gain = stagePayout(stage, first, won);
      trophies = won ? (first ? 6 : 2) : 0;
    } else if (defender) {
      const underdog = sidePower(battle.setup.defender) > sidePower(battle.setup.attacker) * 1.15;
      trophies = trophyDelta(won, underdog);
      if (won) {
        const loot = pvpLoot(defender.resources, (attackerSnap.data() as PrivateState).buildings.keep.level, true);
        gain = { ...loot, tickets: 1, heroXp: 18, shards: battle.cross ? 4 : 2 };
        defender = {
          ...defender,
          resources: {
            ...defender.resources,
            gold: Math.max(0, defender.resources.gold - loot.gold),
            food: Math.max(0, defender.resources.food - loot.food),
            wood: Math.max(0, defender.resources.wood - loot.wood),
            stone: Math.max(0, defender.resources.stone - loot.stone),
          },
          trophies: Math.max(0, defender.trophies - (underdog ? 6 : 8)),
        };
      } else {
        gain = { ...emptyResources(), heroXp: 6 };
        defender = { ...defender, trophies: defender.trophies + 4 };
      }
      const defenderWon = summary.winner === "defender";
      const grouped = lossesByOrigin(summary.squads, "defender", defenderWon, "pvp");
      const own = grouped.own ?? { swordsman: 0, archer: 0, knight: 0, ram: 0 };
      const troops = { ...defender.troops };
      if (!defender.isBot) {
        for (const id of TROOP_IDS) troops[id] = { ...troops[id], count: Math.max(0, troops[id].count - (own[id] ?? 0)) };
      }
      const garrison = (defender.garrison ?? [])
        .map((stack) => {
          const loss = grouped[stack.id];
          if (!loss) return stack;
          const next = { ...stack.troops };
          for (const id of TROOP_IDS) next[id] = Math.max(0, (next[id] ?? 0) - (loss[id] ?? 0));
          return { ...stack, troops: next };
        })
        .filter((stack) => TROOP_IDS.some((id) => (stack.troops[id] ?? 0) > 0));
      defender = { ...defender, troops, garrison };
    }
    let attacker = settled(attackerSnap.data() as PrivateState, now);
    attacker = applyBattleReturn(attacker, {
      losses,
      loot: gain,
      trophies,
      won,
      mode: battle.mode,
      stageId: battle.stageId ?? undefined,
      now,
    });
    const payload = {
      winner: summary.winner,
      log: summary.log.slice(-12),
      loot: gain,
      trophies,
      losses,
      wallHp: summary.wallHp,
      wallMax: summary.wallMax,
      attackerHp: summary.attackerHp,
      defenderHp: summary.defenderHp,
      ticks: summary.ticks,
    };
    writePair(tx, attacker, attackerHeroes, now);
    if (defender && battle.defenderId) writePair(tx, defender, defenderHeroes, now);
    if (battle.cross && won) {
      const key = warWindow(now).key;
      const shard = Math.floor(Math.random() * COUNTER_SHARDS);
      tx.set(
        db.doc(`warWeeks/${key}/shards/${stateId}_${shard}`),
        { stateId, points: FieldValue.increment(plunderPoints(gain)) },
        { merge: true },
      );
    }
    tx.set(located, { ...battle, status: "resolved", result: payload, resolvedAt: now }, { merge: true });
    return payload;
  });
  await bumpCounter("battles");
  return result;
}

async function maybeFinishMarch(uid: string, stateId: string, now: number) {
  const snap = await castleRef(stateId, uid).get();
  if (!snap.exists) return;
  const state = snap.data() as PrivateState;
  if (!state.attackLock) return;
  const battleSnap = await battleRef(stateId, state.attackLock.battleId, Boolean(state.attackLock.crossState)).get();
  const started = Number(battleSnap.get("startedAt") ?? 0);
  const status = battleSnap.get("status");
  if (status === "active" && now > started + 60_000) {
    await resolveBattle(state.attackLock.battleId, uid, stateId, now);
  }
}

export async function handleGame(caller: Caller, data: Payload): Promise<unknown> {
    try {
      if (!caller.uid) throw new GameError("unauthenticated", "Sign in required.");
      const uid = caller.uid;
      const action = text(data, "action");
      const now = Date.now();
      if (action === "ensurePlayer") {
        await ensureWorld(now);
        const stateId = await claimKingdom(uid, now);
        const ref = castleRef(stateId, uid);
        const snap = await ref.get();
        if (!snap.exists) {
          const requested = text(data, "username");
          const provider = caller.signInProvider;
          const fallback = provider === "anonymous" ? `Wanderer ${uid.slice(0, 4).toUpperCase()}` : `Lord ${uid.slice(0, 4).toUpperCase()}`;
          let displayName = fallback;
          try {
            displayName = await claimName(uid, requested || fallback);
          } catch (error) {
            if (requested) throw error;
            displayName = await claimName(uid, `${fallback.slice(0, 12)} ${uid.slice(0, 3).toUpperCase()}`);
          }
          const created = createPlayer({
            uid,
            displayName,
            isGuest: provider === "anonymous",
            now,
            stateId,
          });
          await db.runTransaction(async (tx) => {
            const fresh = await tx.get(ref);
            if (fresh.exists) return;
            writePair(tx, created, [], now);
          });
        } else if (text(data, "username")) {
          const displayName = await claimName(uid, text(data, "username"));
          await db.runTransaction(async (tx) => {
            const current = await tx.get(ref);
            if (!current.exists) return;
            const heroes = await heroesIn(tx, stateId, uid);
            const next = settled({ ...(current.data() as PrivateState), displayName, isGuest: false }, now);
            writePair(tx, next, heroes, now);
          });
        }
        await maybeFinishMarch(uid, stateId, now);
        const [player, heroes] = await Promise.all([ref.get(), heroesOf(stateId, uid)]);
        if (player.exists) {
          const next = settled(player.data() as PrivateState, now);
          await db.runTransaction(async (tx) => {
            const latest = await tx.get(ref);
            if (!latest.exists) return;
            const merged = settled(latest.data() as PrivateState, now);
            writePair(tx, merged, heroes, now);
          });
          return { uid, stateId, displayName: next.displayName, bots: BOT_IDS.length, war: warWindow(now) };
        }
        return { uid };
      }

      const directory = await db.doc(`playerDirectory/${uid}`).get();
      const stateId = String(directory.get("stateId") ?? "");
      if (!stateId) throw new GameError("not-found", "Raise a castle first.");
      await maybeFinishMarch(uid, stateId, now);
      const playerRef = castleRef(stateId, uid);

      if (action === "sync") {
        await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          const heroes = await heroesIn(tx, stateId, uid);
          writePair(tx, settled(snap.data() as PrivateState, now), heroes, now);
        });
        return { ok: true };
      }

      if (action === "upgrade") {
        const buildingId = data.buildingId;
        if (!isBuildingId(buildingId)) throw new GameError("invalid-argument", "Unknown hall.");
        const outcome = await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          let state = settled(snap.data() as PrivateState, now);
          const pace = assertPace(state, now);
          if (!pace.ok) throw new GameError("resource-exhausted", pace.error);
          const started = startBuildingUpgrade(state, buildingId, now);
          if (!started.ok) throw new GameError("failed-precondition", started.error);
          state = started.value.state;
          const heroes = await heroesIn(tx, stateId, uid);
          writePair(tx, state, heroes, now);
          return started.value;
        });
        return { finishAt: outcome.finishAt, seconds: outcome.seconds, cost: outcome.cost };
      }

      if (action === "train") {
        const troopId = data.troopId;
        const count = data.count;
        if (!isTroopId(troopId) || typeof count !== "number") throw new GameError("invalid-argument", "Unknown company.");
        const outcome = await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          let state = settled(snap.data() as PrivateState, now);
          const pace = assertPace(state, now);
          if (!pace.ok) throw new GameError("resource-exhausted", pace.error);
          const started = startTraining(state, troopId, count, now);
          if (!started.ok) throw new GameError("failed-precondition", started.error);
          const heroes = await heroesIn(tx, stateId, uid);
          writePair(tx, started.value.state, heroes, now);
          return started.value;
        });
        return { finishAt: outcome.finishAt, seconds: outcome.seconds, cost: outcome.cost };
      }

      if (action === "tier") {
        const troopId = data.troopId;
        if (!isTroopId(troopId)) throw new GameError("invalid-argument", "Unknown company.");
        const outcome = await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          const state = settled(snap.data() as PrivateState, now);
          const pace = assertPace(state, now);
          if (!pace.ok) throw new GameError("resource-exhausted", pace.error);
          const started = startTierUpgrade(state, troopId, now);
          if (!started.ok) throw new GameError("failed-precondition", started.error);
          const heroes = await heroesIn(tx, stateId, uid);
          writePair(tx, started.value.state, heroes, now);
          return started.value;
        });
        return { finishAt: outcome.finishAt, seconds: outcome.seconds, cost: outcome.cost };
      }

      if (action === "summon") {
        const count = data.count === 10 ? 10 : data.count === 1 ? 1 : 0;
        if (!count) throw new GameError("invalid-argument", "Summon once, or summon ten.");
        const created = await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          const state = settled(snap.data() as PrivateState, now);
          const pace = assertPace(state, now);
          if (!pace.ok) throw new GameError("resource-exhausted", pace.error);
          const pulled = performSummon(state, count, Math.random, now);
          if (!pulled.ok) throw new GameError("failed-precondition", pulled.error);
          const existing = await heroesIn(tx, stateId, uid);
          const heroes: HeroRecord[] = [];
          pulled.value.rolls.forEach((rarity, index) => {
            if (rarity === "legendary") return;
            const seed = summonSeed(uid, pulled.value.state.summons, index, now);
            const balanced = balanceHero(draftFatedHero(rarity, seed), [], rarity);
            const hero: HeroRecord = {
              id: `h_${now.toString(36)}_${index}_${seed.toString(36)}`,
              name: balanced.name,
              title: balanced.title,
              story: balanced.story,
              rarity,
              role: balanced.role,
              origin: "fated",
              level: 1,
              stars: 1,
              atk: balanced.atk,
              def: balanced.def,
              hp: balanced.hp,
              armyBoost: balanced.armyBoost,
              ability: balanced.ability,
              power: 0,
              prompt: "",
              createdAt: now,
            };
            hero.power = recordPower(hero);
            heroes.push(hero);
            tx.set(heroCol(stateId, uid).doc(hero.id), hero);
          });
          if (!pulled.value.state.armyHeroId && heroes[0]) pulled.value.state.armyHeroId = heroes[0].id;
          writePair(tx, pulled.value.state, [...existing, ...heroes], now);
          return { heroes, rolls: pulled.value.rolls, pity: pulled.value.state.pity, pendingLegendaries: pulled.value.state.pendingLegendaries };
        });
        await bumpCounter("summons", count);
        return created;
      }

      if (action === "forge") {
        const description = text(data, "description").slice(0, 400);
        const owned = await heroesOf(stateId, uid);
        const existing = [
          ...(await loadSigs()),
          ...owned.map((hero) => ({
            name: hero.ability.name,
            type: hero.ability.type,
            damage: hero.ability.damage,
            cooldownSec: hero.ability.cooldownSec,
          })),
        ];
        const forged = await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          const state = settled(snap.data() as PrivateState, now);
          const pace = assertPace(state, now);
          if (!pace.ok) throw new GameError("resource-exhausted", pace.error);
          if (state.pendingLegendaries < 1) throw new GameError("failed-precondition", "The shrine is not holding a Legendary.");
          return { state };
        });
        const seed = summonSeed(uid, forged.state.summons, forged.state.pendingLegendaries, now);
        const spec = await forgeLegendarySpec({
          description,
          seed,
          existing,
          gemini: process.env.GEMINI_API_KEY ? askGemini : undefined,
        });
        const hero: HeroRecord = {
          id: `legend_${now.toString(36)}_${seed.toString(36)}`,
          name: spec.name,
          title: spec.title,
          story: spec.story,
          rarity: "legendary",
          role: spec.role,
          origin: spec.source === "gemini" ? "forged" : description.trim() ? "described" : "fated",
          level: 1,
          stars: 1,
          atk: spec.atk,
          def: spec.def,
          hp: spec.hp,
          armyBoost: spec.armyBoost,
          ability: spec.ability,
          power: 0,
          prompt: description,
          createdAt: now,
        };
        hero.power = recordPower(hero);
        await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          const state = settled(snap.data() as PrivateState, now);
          if (state.pendingLegendaries < 1) throw new GameError("failed-precondition", "That Legendary was already forged.");
          const next = settled({ ...state, pendingLegendaries: state.pendingLegendaries - 1, lastActionAt: now }, now);
          const heroes = await heroesIn(tx, stateId, uid);
          tx.set(heroCol(stateId, uid).doc(hero.id), hero);
          writePair(tx, next, [...heroes, hero], now);
        });
        await rememberAbility(signatureOf(spec));
        return { hero, source: spec.source, adjustments: spec.adjustments, power: hero.power };
      }

      if (action === "levelHero" || action === "ascendHero" || action === "assign") {
        const heroId = text(data, "heroId");
        const outcome = await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          const state = settled(snap.data() as PrivateState, now);
          const pace = assertPace(state, now);
          if (!pace.ok) throw new GameError("resource-exhausted", pace.error);
          const heroes = await heroesIn(tx, stateId, uid);
          if (action === "assign") {
            const chosen = heroId ? heroes.find((hero) => hero.id === heroId) : null;
            if (heroId && !chosen) throw new GameError("not-found", "That hero is not in your hall.");
            const next = assignCommander(state, chosen?.id ?? null, now);
            writePair(tx, next, heroes, now);
            return { message: chosen ? `${chosen.name} takes command.` : "The army marches without a commander." };
          }
          const hero = heroes.find((item) => item.id === heroId);
          if (!hero) throw new GameError("not-found", "That hero is not in your hall.");
          const changed = action === "levelHero" ? levelUpHero(state, hero, now) : ascendHero(state, hero, now);
          if (!changed.ok) throw new GameError("failed-precondition", changed.error);
          tx.set(heroCol(stateId, uid).doc(hero.id), changed.value.hero);
          const roster = heroes.map((item) => (item.id === hero.id ? changed.value.hero : item));
          writePair(tx, changed.value.state, roster, now);
          return {
            message: action === "levelHero" ? `${hero.name} reaches level ${changed.value.hero.level}.` : `${hero.name} ascends to ${changed.value.hero.stars} stars.`,
            hero: changed.value.hero,
          };
        });
        return outcome;
      }

      if (action === "rename") {
        const displayName = await claimName(uid, text(data, "username"));
        await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          const heroes = await heroesIn(tx, stateId, uid);
          const next = settled({ ...(snap.data() as PrivateState), displayName, isGuest: false }, now);
          writePair(tx, next, heroes, now);
        });
        return { displayName };
      }

      if (action === "claimQuest" || action === "claimAchievement") {
        const id = text(data, "id");
        const outcome = await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          const state = settled(snap.data() as PrivateState, now);
          const pace = assertPace(state, now);
          if (!pace.ok) throw new GameError("resource-exhausted", pace.error);
          const claimed = action === "claimQuest" ? claimQuest(state, id) : claimAchievement(state, id);
          if (!claimed.ok) throw new GameError("failed-precondition", claimed.error);
          const heroes = await heroesIn(tx, stateId, uid);
          writePair(tx, claimed.value.state, heroes, now);
          return { reward: claimed.value.reward };
        });
        return outcome;
      }

      if (action === "reinforce") {
        const targetId = text(data, "targetId");
        if (!targetId || targetId === uid) throw new GameError("invalid-argument", "Choose another castle.");
        const counts = countsOf(data);
        const outcome = await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          const targetRef = castleRef(stateId, targetId);
          const targetSnap = await tx.get(targetRef);
          if (!snap.exists || !targetSnap.exists) throw new GameError("not-found", "That castle is not on the map.");
          const sender = settled(snap.data() as PrivateState, now);
          const target = settled(targetSnap.data() as PrivateState, now);
          const pace = assertPace(sender, now);
          if (!pace.ok) throw new GameError("resource-exhausted", pace.error);
          const sent = dispatchReinforcement(sender, target, counts, now);
          if (!sent.ok) throw new GameError("failed-precondition", sent.error);
          const heroes = await heroesIn(tx, stateId, uid);
          const targetHeroes = await heroesIn(tx, stateId, targetId);
          writePair(tx, sent.value.sender, heroes, now);
          writePair(tx, houseStack(target, sent.value.stack, now), targetHeroes, now);
          return { stackId: sent.value.stack.id };
        });
        return outcome;
      }

      if (action === "recall") {
        const targetId = text(data, "targetId");
        const stackId = text(data, "stackId");
        if (!targetId || !stackId) throw new GameError("invalid-argument", "Name the castle and the company.");
        const outcome = await db.runTransaction(async (tx) => {
          const hostRef = castleRef(stateId, targetId);
          const hostSnap = await tx.get(hostRef);
          if (!hostSnap.exists) throw new GameError("not-found", "That castle is not on the map.");
          const host = settled(hostSnap.data() as PrivateState, now);
          const stack = (host.garrison ?? []).find((item) => item.id === stackId);
          if (!stack) throw new GameError("not-found", "Those soldiers have already left.");
          if (stack.fromUid !== uid && host.uid !== uid) throw new GameError("permission-denied", "You cannot dismiss another lord's company.");
          const ownerRef = castleRef(stateId, stack.fromUid);
          const ownerSnap = await tx.get(ownerRef);
          if (!ownerSnap.exists) throw new GameError("not-found", "The sending castle is gone.");
          const owner = settled(ownerSnap.data() as PrivateState, now);
          const pace = assertPace(uid === owner.uid ? owner : host, now);
          if (!pace.ok) throw new GameError("resource-exhausted", pace.error);
          const back = recallReinforcement(host, owner, stackId, now);
          if (!back.ok) throw new GameError("failed-precondition", back.error);
          writePair(tx, back.value.host, await heroesIn(tx, stateId, host.uid), now);
          writePair(tx, back.value.owner, await heroesIn(tx, stateId, owner.uid), now);
          return { ok: true };
        });
        return outcome;
      }

      if (action === "startBattle") {
        const mode = data.mode === "pve" ? "pve" : data.mode === "pvp" ? "pvp" : "";
        if (!mode) throw new GameError("invalid-argument", "Choose a campaign stage or a castle.");
        const counts = countsOf(data);
        const battleId = db.collection("states").doc().id;
        const started = await db.runTransaction(async (tx) => {
          const snap = await tx.get(playerRef);
          if (!snap.exists) throw new GameError("not-found", "Raise a castle first.");
          const state = settled(snap.data() as PrivateState, now);
          const pace = assertPace(state, now);
          if (!pace.ok) throw new GameError("resource-exhausted", pace.error);
          const heroes = await heroesIn(tx, stateId, uid);
          let defenderSide: BattleSide;
          let defenderId: string | null = null;
          let stageId: string | null = null;
          let targetKey = "";
          let defenderStateId = state.stateId;
          let cross = false;
          if (mode === "pve") {
            stageId = text(data, "stageId");
            const stage = stageById(stageId);
            if (!stage || !stageUnlocked(state.campaignCleared, stage.id)) {
              throw new GameError("failed-precondition", "That road is still closed.");
            }
            defenderSide = stageSide(stage);
            targetKey = `pve:${stage.id}`;
          } else {
            defenderId = text(data, "targetId");
            defenderStateId = text(data, "defenderStateId") || state.stateId;
            if (!defenderId || defenderId === uid) throw new GameError("invalid-argument", "Choose another castle.");
            const permission = crossStateAttack({ attackerStateId: state.stateId, defenderStateId, now });
            if (!permission.allowed) throw new GameError("failed-precondition", permission.reason);
            cross = defenderStateId !== state.stateId;
            const defenderSnap = await tx.get(castleRef(defenderStateId, defenderId));
            if (!defenderSnap.exists) throw new GameError("not-found", "That castle is not on the map.");
            const defender = settled(defenderSnap.data() as PrivateState, now);
            const defenderHeroes = await heroesIn(tx, defenderStateId, defenderId);
            defenderSide = sideFrom(defender, defenderHeroes, null);
            targetKey = defenderId;
          }
          const record = battleRef(state.stateId, battleId, cross);
          const march = beginMarch(state, { counts, now, targetKey, mode, battleId });
          if (!march.ok) throw new GameError("failed-precondition", march.error);
          if (march.value.state.attackLock) march.value.state.attackLock.crossState = cross;
          const setup: BattleSetup = {
            attacker: sideFrom(state, heroes, march.value.escrow),
            defender: defenderSide,
          };
          const seed = Math.floor(Math.random() * 2_000_000_000) + 1;
          tx.set(record, {
            attackerId: uid,
            defenderId,
            attackerStateId: state.stateId,
            defenderStateId,
            cross,
            mode,
            stageId,
            seed,
            setup,
            actions: [],
            status: "active",
            startedAt: now,
            createdAt: now,
          });
          writePair(tx, march.value.state, heroes, now);
          return { battleId, seed, setup, startedAt: now, serverNow: now, stateId: state.stateId, cross };
        });
        return started;
      }

      if (action === "ability") {
        const battleId = text(data, "battleId");
        const claimed = data.tick;
        if (!battleId || typeof claimed !== "number" || !Number.isInteger(claimed)) {
          throw new GameError("invalid-argument", "The ability had no moment attached.");
        }
        await db.runTransaction(async (tx) => {
          let ref = battleRef(stateId, battleId, false);
          let snap = await tx.get(ref);
          if (!snap.exists) {
            ref = battleRef(stateId, battleId, true);
            snap = await tx.get(ref);
          }
          if (!snap.exists) throw new GameError("not-found", "That march is not on the rolls.");
          const battle = snap.data() as {
            attackerId: string;
            status: string;
            startedAt: number;
            seed: number;
            setup: BattleSetup;
            actions: { tick: number }[];
          };
          if (battle.attackerId !== uid) throw new GameError("permission-denied", "This is not your march.");
          if (battle.status !== "active") throw new GameError("failed-precondition", "The battle is already decided.");
          const serverTick = Math.floor((now - battle.startedAt) / TICK_MS);
          if (Math.abs(claimed - serverTick) > ABILITY_TOLERANCE_TICKS) {
            throw new GameError("failed-precondition", "That moment has passed.");
          }
          const actions = battle.actions ?? [];
          if (actions.some((entry) => entry.tick === claimed)) return;
          if (!canCommitAbility(battle.setup, battle.seed, actions, claimed)) {
            throw new GameError("failed-precondition", "The ability is not ready.");
          }
          tx.update(ref, { actions: [...actions, { tick: claimed }] });
        });
        return { ok: true };
      }

      if (action === "resolve") {
        const battleId = text(data, "battleId");
        if (!battleId) throw new GameError("invalid-argument", "Missing battle.");
        return resolveBattle(battleId, uid, stateId, now);
      }

      if (action === "warBoard") {
        const window = warWindow(now);
        const states = await db.collection("realmDirectory").orderBy("sequence").get();
        const shards = await db.collection(`warWeeks/${window.key}/shards`).get();
        const scores: Record<string, number> = {};
        for (const item of shards.docs) {
          const id = String(item.get("stateId") ?? "");
          scores[id] = (scores[id] ?? 0) + Number(item.get("points") ?? 0);
        }
        return {
          window,
          you: stateId,
          states: states.docs.map((item) => ({
            id: item.id,
            name: item.get("name"),
            sequence: item.get("sequence"),
            castleCount: item.get("castleCount"),
            cap: item.get("cap"),
            status: item.get("status"),
            score: scores[item.id] ?? 0,
          })),
        };
      }

      throw new GameError("invalid-argument", "Unknown order.");
    } catch (error) {
      if (error instanceof GameError) throw error;
      console.error(error);
      throw new GameError("internal", "The castle scribes failed. Try again.");
    }
  }
