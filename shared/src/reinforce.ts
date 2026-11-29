import { TROOPS } from "./catalog.js";
import { fail, ok, type Result } from "./result.js";
import {
  TROOP_IDS,
  canAfford,
  emptyResources,
  spend,
  type GarrisonStack,
  type PrivateState,
  type ResourceBag,
  type TroopId,
} from "./types.js";

export function reinforcementCap(keepLevel: number): number {
  return Math.max(15, keepLevel * 20);
}

export function garrisonHeadcount(stacks: GarrisonStack[]): number {
  let total = 0;
  for (const stack of stacks) {
    for (const id of TROOP_IDS) total += stack.troops[id] ?? 0;
  }
  return total;
}

function emptyCounts(): Record<TroopId, number> {
  return { swordsman: 0, archer: 0, knight: 0, ram: 0 };
}

export function dispatchReinforcement(
  sender: PrivateState,
  target: PrivateState,
  counts: Partial<Record<TroopId, number>>,
  now: number,
): Result<{ sender: PrivateState; stack: GarrisonStack }> {
  if (sender.uid === target.uid) return fail("You already hold this castle.");
  if (sender.stateId !== target.stateId) return fail("Reinforcements stay inside the kingdom.");
  if (sender.attackLock && sender.attackLock.expiresAt > now) return fail("Your army is already in the field.");
  const troops = { ...sender.troops };
  const sent = emptyCounts();
  const tiers = emptyCounts();
  let total = 0;
  for (const id of TROOP_IDS) {
    const asked = counts[id] ?? 0;
    if (!Number.isInteger(asked) || asked < 0) return fail("Send a whole number of soldiers.");
    if (asked > troops[id].count) return fail(`You don't have ${asked} ${TROOPS[id].name.toLowerCase()}s at home.`);
    sent[id] = asked;
    tiers[id] = troops[id].tier;
    total += asked;
    troops[id] = { ...troops[id], count: troops[id].count - asked };
  }
  if (total <= 0) return fail("Send at least one soldier.");
  const room = reinforcementCap(target.buildings.keep.level) - garrisonHeadcount(target.garrison ?? []);
  if (total > room) return fail(`That keep can house ${Math.max(0, room)} more soldiers.`);
  const food: ResourceBag = { ...emptyResources(), food: 6 + Math.floor(total / 10) };
  if (!canAfford(sender.resources, food)) return fail("The march needs more food than the stores hold.");
  const stack: GarrisonStack = {
    id: `g_${now.toString(36)}_${sender.uid.slice(0, 6)}`,
    fromUid: sender.uid,
    fromName: sender.displayName,
    troops: sent,
    tiers,
    arrivedAt: now,
  };
  return ok({
    sender: { ...sender, troops, resources: spend(sender.resources, food), lastActionAt: now },
    stack,
  });
}

export function recallReinforcement(
  host: PrivateState,
  owner: PrivateState,
  stackId: string,
  now: number,
): Result<{ host: PrivateState; owner: PrivateState }> {
  const stack = (host.garrison ?? []).find((item) => item.id === stackId);
  if (!stack) return fail("Those soldiers are not at this castle.");
  if (stack.fromUid !== owner.uid) return fail("Those soldiers belong to another lord.");
  const troops = { ...owner.troops };
  for (const id of TROOP_IDS) {
    troops[id] = { ...troops[id], count: troops[id].count + (stack.troops[id] ?? 0) };
  }
  return ok({
    host: { ...host, garrison: host.garrison.filter((item) => item.id !== stackId), lastActionAt: now },
    owner: { ...owner, troops, lastActionAt: now },
  });
}

export function houseStack(host: PrivateState, stack: GarrisonStack, now: number): PrivateState {
  return { ...host, garrison: [...(host.garrison ?? []), stack], lastActionAt: now };
}
