import { describe, expect, it } from "vitest";
import {
  DEFAULT_CASTLE_CAP,
  DEFAULT_WAR_WINDOW,
  assignCastle,
  crossStateAttack,
  plunderPoints,
  stateIdFor,
  warWindow,
  type StateSlot,
} from "../shared/src/index.js";

function slot(sequence: number, count: number, cap: number): StateSlot {
  return {
    id: stateIdFor(sequence),
    sequence,
    castleCount: count,
    cap,
    status: count >= cap ? "full" : "open",
  };
}

describe("state assignment", () => {
  it("opens the first kingdom for the first castle", () => {
    const assigned = assignCastle([], 1000);
    expect(assigned.openedNew).toBe(true);
    expect(assigned.stateId).toBe("state-001");
    expect(assigned.states[0]?.castleCount).toBe(1);
    expect(assigned.states[0]?.status).toBe("open");
  });

  it("fills the newest kingdom that still has space", () => {
    const assigned = assignCastle([slot(1, 2, 3), slot(2, 1, 3)], 3);
    expect(assigned.openedNew).toBe(false);
    expect(assigned.stateId).toBe("state-002");
    expect(assigned.states.find((item) => item.id === "state-002")?.castleCount).toBe(2);
  });

  it("opens a new kingdom when the newest one is full, and honors a custom cap", () => {
    const cap = 2;
    let states: StateSlot[] = [];
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const next = assignCastle(states, cap);
      states = next.states;
      ids.push(next.stateId);
    }
    expect(ids).toEqual(["state-001", "state-001", "state-002", "state-002", "state-003"]);
    expect(states.find((item) => item.id === "state-001")?.status).toBe("full");
    expect(states.find((item) => item.id === "state-001")?.castleCount).toBe(cap);
    expect(states.find((item) => item.id === "state-003")?.castleCount).toBe(1);
    expect(DEFAULT_CASTLE_CAP).toBe(1000);
  });

  it("joins an older kingdom only when it is the newest one with room", () => {
    const assigned = assignCastle([slot(1, 1, 3), slot(2, 3, 3)], 3);
    expect(assigned.stateId).toBe("state-001");
    expect(assigned.openedNew).toBe(false);
  });
});

describe("cross-state war window", () => {
  const fridayEvening = Date.UTC(2026, 10, 27, 18, 0, 0);
  const justBefore = fridayEvening - 60_000;
  const saturday = Date.UTC(2026, 10, 28, 12, 0, 0);
  const closing = Date.UTC(2026, 10, 29, 18, 0, 0);

  it("is closed before Friday 18:00 UTC and open across the weekend", () => {
    expect(warWindow(justBefore, DEFAULT_WAR_WINDOW).open).toBe(false);
    const open = warWindow(fridayEvening, DEFAULT_WAR_WINDOW);
    expect(open.open).toBe(true);
    expect(open.startsAt).toBe(fridayEvening);
    expect(open.endsAt).toBe(closing);
    expect(warWindow(saturday).open).toBe(true);
    expect(warWindow(closing - 1).open).toBe(true);
    expect(warWindow(closing).open).toBe(false);
  });

  it("lets neighbors fight at home any day, and foreigners only while the war is open", () => {
    const home = crossStateAttack({
      attackerStateId: "state-001",
      defenderStateId: "state-001",
      now: justBefore,
    });
    expect(home.allowed).toBe(true);
    expect(home.reason).toBe("same-state");

    const peace = crossStateAttack({
      attackerStateId: "state-001",
      defenderStateId: "state-002",
      now: justBefore,
    });
    expect(peace.allowed).toBe(false);
    expect(peace.windowOpen).toBe(false);

    const war = crossStateAttack({
      attackerStateId: "state-001",
      defenderStateId: "state-002",
      now: saturday,
    });
    expect(war.allowed).toBe(true);
    expect(war.reason).toBe("war-window");

    const after = crossStateAttack({
      attackerStateId: "state-002",
      defenderStateId: "state-001",
      now: closing,
    });
    expect(after.allowed).toBe(false);
  });

  it("scores a plunder even when the sack is small", () => {
    expect(plunderPoints({ gold: 10, food: 0, wood: 0, stone: 0 })).toBe(1);
    expect(plunderPoints({ gold: 400, food: 200, wood: 100, stone: 100 })).toBe(10);
  });
});
