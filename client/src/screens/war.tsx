import {
  CHAPTERS,
  stagePower,
  stageUnlocked,
  STAGES,
  TROOP_IDS,
  TROOPS,
  type PublicPlayer,
  type TroopId,
} from "@castle-wars/shared";
import { collection, getDocs, limit, orderBy, query, startAfter, type QueryDocumentSnapshot } from "firebase/firestore";
import { useState } from "react";
import { db } from "../firebase";
import { useGame } from "../game";
import { navigate } from "../shell";
import { play } from "../sound";
import { Modal } from "../ui";

export function WarScreen() {
  const game = useGame();
  const view = game.view;
  const [tab, setTab] = useState<"campaign" | "raids">("campaign");
  const [targets, setTargets] = useState<PublicPlayer[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [march, setMarch] = useState<{ mode: "pvp" | "pve"; id: string; title: string } | null>(null);
  const [counts, setCounts] = useState<Record<TroopId, number>>({ swordsman: 0, archer: 0, knight: 0, ram: 0 });
  if (!view) return null;

  async function loadTargets(reset: boolean) {
    if (!view) return;
    const base = query(collection(db, "publicPlayers"), orderBy("power", "asc"), limit(12));
    const page = reset || !cursor ? base : query(base, startAfter(cursor));
    const snap = await getDocs(page);
    const rows = snap.docs.map((item) => item.data() as PublicPlayer).filter((row) => row.uid !== view.uid);
    setTargets(reset ? rows : [...targets, ...rows]);
    setCursor(snap.docs.at(-1) ?? null);
  }

  return (
    <div className="stack">
      <div>
        <p className="kicker">War</p>
        <h2 style={{ margin: "4px 0" }}>Choose a gate</h2>
        <p className="muted">Campaign battles teach the yard. Raids take stores and trophies from other castles, including the seeded houses.</p>
      </div>
      <div className="tabs">
        <button className={tab === "campaign" ? "btn" : "btn-ghost"} type="button" onClick={() => setTab("campaign")}>Campaign</button>
        <button className={tab === "raids" ? "btn" : "btn-ghost"} type="button" onClick={() => { setTab("raids"); if (targets.length === 0) void loadTargets(true).catch(() => undefined); }}>Raids</button>
      </div>
      {tab === "campaign" ? CHAPTERS.map((chapter) => (
        <section key={chapter.id} className="stack">
          <div>
            <h3 style={{ marginBottom: 0 }}>{chapter.name}</h3>
            <p className="muted">{chapter.summary}</p>
          </div>
          {STAGES.filter((stage) => stage.chapterId === chapter.id).map((stage) => {
            const open = stageUnlocked(view.campaignCleared, stage.id);
            const cleared = view.campaignCleared.includes(stage.id);
            return (
              <article key={stage.id} className="panel stack">
                <div className="section-title">
                  <h3 style={{ margin: 0 }}>{stage.name}</h3>
                  <b>{cleared ? "Cleared" : `Power ${stagePower(stage)}`}</b>
                </div>
                <p className="muted">{stage.story}</p>
                <p>Walls {stage.wall} · {stage.troops.map((stack) => `${stack.count} ${stack.troopId}`).join(", ")}</p>
                <button className="btn" type="button" disabled={!open || Boolean(view.attackLock)} onClick={() => openMarch("pve", stage.id, stage.name)}>
                  {open ? "March" : "Clear the previous road"}
                </button>
              </article>
            );
          })}
        </section>
      )) : null}
      {tab === "raids" ? (
        <div className="stack">
          {targets.length === 0 ? <p className="panel">No banners on the horizon yet.</p> : null}
          {targets.map((target) => (
            <article key={target.uid} className="panel stack">
              <div className="section-title">
                <h3 style={{ margin: 0 }}>{target.displayName}{target.isBot ? " · house" : ""}</h3>
                <b>{target.trophies} trophies</b>
              </div>
              <p>Power {target.power} · walls {target.wallLevel} · keep {target.keepLevel} · spoils {target.lootBand}</p>
              <button className="btn-blood" type="button" disabled={Boolean(view.attackLock) || target.uid === view.uid} onClick={() => openMarch("pvp", target.uid, target.displayName)}>
                Raid this keep
              </button>
            </article>
          ))}
          <button className="btn-ghost" type="button" onClick={() => void loadTargets(false)}>More keeps</button>
        </div>
      ) : null}
      {march ? (
        <Modal title={`March on ${march.title}`} onClose={() => setMarch(null)}>
          <p className="muted">Leave a garrison if you want the yard defended. Food is spent when the march begins.</p>
          {TROOP_IDS.map((id) => (
            <label key={id} className="field">
              {TROOPS[id].name}s at home: {view.troops[id].count}
              <input
                type="number"
                min={0}
                max={view.troops[id].count}
                value={counts[id]}
                onChange={(event) => setCounts({ ...counts, [id]: Math.max(0, Math.min(view.troops[id].count, Number(event.target.value) || 0)) })}
              />
            </label>
          ))}
          <button className="btn-blood" type="button" disabled={game.busy} onClick={() => void launch()}>Sound the march</button>
        </Modal>
      ) : null}
    </div>
  );

  function openMarch(mode: "pvp" | "pve", id: string, title: string) {
    const next = { swordsman: 0, archer: 0, knight: 0, ram: 0 };
    for (const troop of TROOP_IDS) next[troop] = view!.troops[troop].count;
    setCounts(next);
    setMarch({ mode, id, title });
  }

  async function launch() {
    if (!march) return;
    play("build");
    const payload = march.mode === "pve" ? { mode: "pve", stageId: march.id, counts } : { mode: "pvp", targetId: march.id, counts };
    const result = await game.act<{ battleId: string; serverNow: number; stateId: string; cross: boolean }>("startBattle", payload);
      const path = result.cross ? `warBattles/${result.battleId}` : `states/${result.stateId}/battles/${result.battleId}`;
      sessionStorage.setItem("cw-battle-path", path);
      sessionStorage.setItem("cw-clock", JSON.stringify({ battleId: result.battleId, serverNow: result.serverNow, clientNow: Date.now() }));
    setMarch(null);
    navigate(`/siege?battle=${result.battleId}`);
  }
}

