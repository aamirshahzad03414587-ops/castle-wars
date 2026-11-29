import {
  attackerAbilityReady,
  fastForward,
  initBattle,
  stepBattle,
  TICK_MS,
  type BattleSetup,
  type BattleState,
  type ResourceBag,
  type Side,
  type TroopId,
} from "@castle-wars/shared";
import { doc, onSnapshot, type DocumentReference } from "firebase/firestore";
import { useEffect, useRef, useState } from "react";
import { db } from "../firebase";
import { costKeys, costLabel, formatNumber } from "../format";
import { useGame } from "../game";
import { BattleStage, type BattleHandle } from "../pixi/battle";
import { navigate } from "../hud";
import { play, setMusic } from "../sound";

interface BattleDoc {
  setup: BattleSetup;
  seed: number;
  startedAt: number;
  actions?: { tick: number }[];
  status: string;
  result?: BattleResult;
}

interface BattleResult {
  winner: Side;
  log: string[];
  loot: ResourceBag;
  trophies: number;
  losses: Record<TroopId, number>;
  wallHp: number;
  wallMax: number;
}

export function SiegeScreen() {
  const game = useGame();
  const battleId = new URLSearchParams(window.location.search).get("battle") ?? "";
  const battleRef = useRef<BattleHandle>(null);
  const stateRef = useRef<BattleState | null>(null);
  const actionsRef = useRef<{ tick: number }[]>([]);
  const pending = useRef(false);
  const actRef = useRef(game.act);
  actRef.current = game.act;
  const [hud, setHud] = useState<{ tick: number; moment: number; ready: boolean; log: string; attacker: string; defender: string; atkPct: number; defPct: number; wallPct: number; wallMax: number; ability: string } | null>(null);
  const [result, setResult] = useState<BattleResult | null>(null);
  const [phase, setPhase] = useState("The scouts are marking the field…");

  useEffect(() => {
    if (!battleId) return;
    let raf = 0;
    let stopped = false;
    let booted = false;
    const stored = sessionStorage.getItem("cw-battle-path") ?? "";
    const parts = stored.split("/").filter(Boolean);
    const battleDoc = (parts.length >= 2 ? doc(db, parts[0] ?? "warBattles", ...parts.slice(1)) : doc(db, "warBattles", battleId)) as DocumentReference;
    const unsub = onSnapshot(battleDoc, (snap) => {
      if (!snap.exists() || booted || stopped) return;
      booted = true;
      const data = snap.data() as BattleDoc;
      if (data.status === "resolved" && data.result) {
        setResult(data.result);
        setPhase("The herald already closed this siege.");
        return;
      }
      const raw = sessionStorage.getItem("cw-clock");
      const clock = raw ? JSON.parse(raw) as { battleId: string; serverNow: number; clientNow: number } : null;
      const offset = clock && clock.battleId === battleId ? clock.serverNow - clock.clientNow : 0;
      const state = initBattle(data.setup, data.seed);
      actionsRef.current = [...(data.actions ?? [])];
      const target = Math.max(0, Math.floor((Date.now() + offset - data.startedAt) / TICK_MS));
      fastForward(state, actionsRef.current, target);
      stateRef.current = state;
      setPhase("");
      let lastHit = 0;
      let resolved = false;
      const loop = (time: number) => {
        if (stopped) return;
        const live = stateRef.current;
        if (!live) {
          raf = requestAnimationFrame(loop);
          return;
        }
        const serverNow = Date.now() + offset;
        const goal = Math.floor((serverNow - data.startedAt) / TICK_MS);
        const behind = goal - live.tick;
        const steps = behind > 25 ? behind : Math.max(0, Math.min(behind, 2));
        for (let i = 0; i < steps && !live.finished; i++) {
          const cast = pending.current && attackerAbilityReady(live);
          if (cast) {
            const tick = live.tick;
            actionsRef.current.push({ tick });
            pending.current = false;
            play("ability");
            void actRef.current("ability", { battleId, tick }, true).catch(() => {
              live.log.push("The herald did not record that cast.");
            });
          } else if (pending.current && !attackerAbilityReady(live)) {
            pending.current = false;
          }
          const before = live.events.length;
          stepBattle(live, cast);
          if (live.events.length > before && time - lastHit > 140) {
            lastHit = time;
            const burst = live.events.at(-1);
            if (burst?.kind === "wall" || burst?.kind === "breach") play("wall");
            else if (burst?.kind === "ability") play("ability");
            else if (burst?.text === "archer") play("arrow");
            else if (burst?.text === "knight") play("charge");
            else play("sword");
          }
        }
        battleRef.current?.sync(live, time);
        const atk = hpOf(live, "attacker");
        const def = hpOf(live, "defender");
        setHud({
          tick: live.tick,
          moment: live.moment,
          ready: attackerAbilityReady(live),
          log: live.log.at(-1) ?? "",
          attacker: live.setup.attacker.name,
          defender: live.setup.defender.name,
          atkPct: atk.pct,
          defPct: def.pct,
          wallPct: live.wallMax > 0 ? Math.max(0, live.wallHp / live.wallMax) : 0,
          wallMax: live.wallMax,
          ability: live.setup.attacker.hero?.ability.name ?? "",
        });
        if (live.finished && !resolved) {
          resolved = true;
          play(live.winner === "attacker" ? "victory" : "defeat");
          void actRef.current<BattleResult>("resolve", { battleId }).then(setResult).catch(() => undefined);
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    });
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      unsub();
    };
  }, [battleId]);

  useEffect(() => {
    setMusic(game.soundOn ? "battle" : "none");
    return () => setMusic("city");
  }, [game.soundOn]);

  const moment = (hud?.moment ?? 1) >= 1.35 && hud?.ready;
  return (
    <section className="siege">
      <BattleStage ref={battleRef} />
      <div className="siege-hud stack">
        {phase ? <p>{phase}</p> : null}
        {hud ? (
          <>
            <div className="hp"><span>{hud.attacker} {Math.round(hud.atkPct * 100)}%</span><span>{hud.defender} {Math.round(hud.defPct * 100)}%</span></div>
            <div className="meter"><i style={{ width: `${hud.atkPct * 100}%` }} /></div>
            {hud.wallMax <= 0 ? <p className="muted">Open ground. No wall.</p> : hud.wallPct > 0 ? <p className="muted">Wall {Math.round(hud.wallPct * 100)}%</p> : <p className="muted">The wall is down.</p>}
            <p className="log">{hud.log}</p>
            {hud.ability ? (
              <button className={moment ? "ability moment" : "ability"} type="button" disabled={!hud.ready || Boolean(result)} onClick={() => { pending.current = true; }}>
                {moment ? `THE MOMENT — ${hud.ability}` : hud.ready ? `Unleash ${hud.ability}` : `${hud.ability} is charging`}
              </button>
            ) : <p>No commander on this march. The companies fight alone.</p>}
          </>
        ) : null}
        {result ? (
          <div className="panel stack result-banner">
            <h2 style={{ margin: 0 }}>{result.winner === "attacker" ? "The yard is yours" : "The castle holds"}</h2>
            <p>{result.trophies >= 0 ? `+${result.trophies}` : result.trophies} trophies</p>
            <p className="costs">
              {costKeys(result.loot).map((key) => <span key={key}>{costLabel(key)} {formatNumber(result.loot[key])}</span>)}
            </p>
            <p className="muted">Fallen: {Object.entries(result.losses).filter(([, count]) => count > 0).map(([id, count]) => `${count} ${id}`).join(", ") || "none"}</p>
            <button className="btn chunk" type="button" onClick={() => navigate("/map")}>Return to the map</button>
          </div>
        ) : null}
        {!battleId ? <button className="btn chunk" type="button" onClick={() => navigate("/map")}>Back to the realm</button> : null}
      </div>
    </section>
  );
}

function hpOf(state: BattleState, side: Side): { pct: number } {
  const squads = state.squads.filter((squad) => squad.side === side);
  const max = squads.reduce((sum, squad) => sum + squad.maxHp, 0);
  const hp = squads.reduce((sum, squad) => sum + squad.hp, 0);
  return { pct: max > 0 ? Math.max(0, hp / max) : 0 };
}

