import { STAGES, TROOPS, stagePower, stageUnlocked, TROOP_IDS, type PublicPlayer, type TroopId } from "@castle-wars/shared";
import { collection, getDocs, orderBy, query } from "firebase/firestore";
import { useEffect, useState } from "react";
import { callGame, db } from "../firebase";
import { useGame } from "../game";
import { navigate } from "../hud";
import { RealmStage } from "../pixi/realm";
import { play } from "../sound";

export function RealmScreen() {
  const game = useGame();
  const view = game.view;
  const [castles, setCastles] = useState<PublicPlayer[]>([]);
  const [foreign, setForeign] = useState<PublicPlayer[]>([]);
  const [states, setStates] = useState<{ id: string; name: string; score: number; castleCount: number; cap: number }[]>([]);
  const [watch, setWatch] = useState<string | null>(null);
  const [castle, setCastle] = useState<PublicPlayer | null>(null);
  const [stageId, setStageId] = useState<string | null>(null);
  const [marching, setMarching] = useState<{ from: string; to: string } | null>(null);
  const [note, setNote] = useState("");
  const [more, setMore] = useState(false);
  const [aid, setAid] = useState<Partial<Record<TroopId, number>>>({});

  useEffect(() => {
    const onBack = (event: Event) => {
      if (castle) setCastle(null);
      else if (stageId) setStageId(null);
      else if (more) setMore(false);
      else return;
      event.preventDefault();
    };
    window.addEventListener("cw-back", onBack);
    return () => window.removeEventListener("cw-back", onBack);
  }, [castle, stageId, more]);

  useEffect(() => {
    if (!game.stateId) return;
    void getDocs(query(collection(db, "states", game.stateId, "public"), orderBy("power", "asc"))).then((snap) => {
      setCastles(snap.docs.map((item) => item.data() as PublicPlayer));
    });
    void callGame<{ states: { id: string; name: string; score: number; castleCount: number; cap: number }[] }>("warBoard")
      .then((board) => setStates(board.states))
      .catch(() => undefined);
  }, [game.stateId]);

  useEffect(() => {
    if (!watch) {
      setForeign([]);
      return;
    }
    void getDocs(query(collection(db, "states", watch, "public"), orderBy("power", "asc"))).then((snap) => {
      setForeign(snap.docs.map((item) => item.data() as PublicPlayer));
    });
  }, [watch]);

  if (!view) return null;
  const shown = watch ? foreign : castles;
  const ordered = [...shown.filter((item) => item.uid === view.uid), ...shown.filter((item) => item.uid !== view.uid)];
  const extras = ordered.slice(6);
  const stage = STAGES.find((item) => item.id === stageId) ?? null;

  async function reinforce(target: PublicPlayer) {
    const counts = TROOP_IDS.reduce((bag, id) => {
      const asked = Math.max(0, Math.floor(aid[id] ?? 0));
      if (asked > 0) bag[id] = asked;
      return bag;
    }, {} as Partial<Record<TroopId, number>>);
    setMarching({ from: view!.uid, to: target.uid });
    play("march");
    await new Promise((resolve) => window.setTimeout(resolve, 2200));
    try {
      await game.act("reinforce", { targetId: target.uid, counts });
      setAid({});
      setCastle(null);
    } catch (reason) {
      setNote(reason instanceof Error ? reason.message : "The column turned back.");
    } finally {
      setMarching(null);
    }
  }

  async function sendHome(stackId: string) {
    setMarching({ from: view!.uid, to: view!.uid });
    play("march");
    await new Promise((resolve) => window.setTimeout(resolve, 1600));
    try {
      await game.act("recall", { targetId: view!.uid, stackId });
    } catch (reason) {
      setNote(reason instanceof Error ? reason.message : "They could not leave.");
    } finally {
      setMarching(null);
    }
  }

  async function march(mode: "pvp" | "pve", id: string, defenderStateId?: string) {
    setMarching({ from: view!.uid, to: id });
    play("march");
    await new Promise((resolve) => window.setTimeout(resolve, 2200));
    const counts = { swordsman: 0, archer: 0, knight: 0, ram: 0 };
    for (const troop of TROOP_IDS) counts[troop] = view!.troops[troop].count;
    try {
      const payload = mode === "pve"
        ? { mode, stageId: id, counts }
        : { mode, targetId: id, defenderStateId, counts };
      const result = await game.act<{ battleId: string; serverNow: number; stateId: string; cross: boolean }>("startBattle", payload);
      const path = result.cross ? `warBattles/${result.battleId}` : `states/${result.stateId}/battles/${result.battleId}`;
      sessionStorage.setItem("cw-battle-path", path);
      sessionStorage.setItem("cw-clock", JSON.stringify({ battleId: result.battleId, serverNow: result.serverNow, clientNow: Date.now() }));
      navigate(`/siege?battle=${result.battleId}`);
    } catch (reason) {
      setNote(reason instanceof Error ? reason.message : "The march turned back.");
      setMarching(null);
    }
  }

  return (
    <>
      <RealmStage
        me={view}
        castles={shown}
        focusId={castle?.uid ?? null}
        marching={marching}
        onCastle={setCastle}
      />
      {states.filter((item) => item.id !== game.stateId).length > 0 ? (
        <label className="kingdom-pick">
          <span>Kingdom</span>
          <select
            value={watch ?? game.stateId ?? ""}
            onChange={(event) => setWatch(event.target.value === game.stateId ? null : event.target.value)}
          >
            <option value={game.stateId ?? ""}>Our kingdom</option>
            {states.filter((item) => item.id !== game.stateId).map((item) => (
              <option key={item.id} value={item.id} disabled={!game.warOpen}>
                {item.name} · {item.score}{game.warOpen ? "" : " · war closed"}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {!castle && !stage && !more ? <p className="coach realm-coach">Tap a castle to march.</p> : null}
      {extras.length > 0 && !castle && !stage ? (
        <button className="more-houses" type="button" onClick={() => setMore(true)}>{extras.length} more houses</button>
      ) : null}
      {!castle && !stage ? <div className="campaign-rail" aria-label="Campaign">
        <span>Campaign</span>
        {STAGES.map((item, index) => {
          const open = stageUnlocked(view.campaignCleared, item.id);
          return (
            <button
              key={item.id}
              type="button"
              className={stageId === item.id ? "on" : undefined}
              disabled={!open}
              aria-label={`${item.name}${open ? "" : ", locked"}`}
              onClick={() => setStageId(item.id)}
            >
              {index + 1}
            </button>
          );
        })}
      </div> : null}
      {more && !castle ? (
        <section className="sheet" role="dialog" aria-label="More houses">
          <div className="sheet-head">
            <h2>More houses</h2>
            <button className="text-btn" type="button" onClick={() => setMore(false)}>Close</button>
          </div>
          <div className="stack">
            {extras.map((item) => (
              <button key={item.uid} className="btn chunk block" type="button" onClick={() => { setMore(false); setCastle(item); }}>
                {item.displayName}
              </button>
            ))}
          </div>
        </section>
      ) : null}
      {note ? <p className="toast bad">{note}</p> : null}
      {castle ? (
        <section className="sheet" role="dialog" aria-label={castle.displayName}>
          <div className="sheet-head">
            <div>
              <p className="kicker">{castle.uid === view.uid ? "Your castle" : castle.isBot ? "House castle" : "Castle"}</p>
              <h2>{castle.displayName}</h2>
            </div>
            <button className="text-btn" type="button" onClick={() => setCastle(null)}>Close</button>
          </div>
          <p>Power {castle.power} · walls {castle.wallLevel} · keep {castle.keepLevel} · {castle.trophies} trophies</p>
          {castle.uid === view.uid && view.garrison.length > 0 ? (
            <div className="stack">
              <p>Companies holding your yard.</p>
              {view.garrison.map((stack) => (
                <button key={stack.id} className="btn chunk block" type="button" disabled={game.busy || Boolean(marching)} onClick={() => void sendHome(stack.id)}>
                  Send {stack.fromName} home · {TROOP_IDS.reduce((sum, id) => sum + (stack.troops[id] ?? 0), 0)}
                </button>
              ))}
            </div>
          ) : null}
          {castle.uid !== view.uid && castle.stateId === view.stateId ? (
            <div className="stack">
              <p>March a company to reinforce them. Their keep sets how many can stay.</p>
              {TROOP_IDS.filter((id) => view.troops[id].count > 0).map((id) => (
                <label key={id} className="aid-row">
                  {TROOPS[id].name} · {view.troops[id].count} at home
                  <input
                    type="number"
                    min={0}
                    max={view.troops[id].count}
                    value={aid[id] ?? 0}
                    onChange={(event) => setAid({ ...aid, [id]: Number(event.target.value) })}
                  />
                </label>
              ))}
              <button className="btn chunk block" type="button" disabled={game.busy || Boolean(marching)} onClick={() => void reinforce(castle)}>
                March to reinforce
              </button>
            </div>
          ) : null}
          {castle.uid === view.uid ? (
            <button className="btn chunk block" type="button" onClick={() => navigate("/")}>Open your city</button>
          ) : (
            <button
              className="btn chunk block"
              type="button"
              disabled={game.busy || Boolean(marching) || (castle.stateId !== view.stateId && !game.warOpen)}
              onClick={() => void march("pvp", castle.uid, castle.stateId)}
            >
              {castle.stateId === view.stateId ? "March to their gate" : game.warOpen ? "Plunder this kingdom" : "Peace holds until the weekend war."}
            </button>
          )}
        </section>
      ) : null}
      {stage ? (
        <section className="sheet" role="dialog" aria-label={stage.name}>
          <div className="sheet-head">
            <div>
              <p className="kicker">Campaign · power {stagePower(stage)}</p>
              <h2>{stage.name}</h2>
            </div>
            <button className="text-btn" type="button" onClick={() => setStageId(null)}>Close</button>
          </div>
          <p>{stage.story}</p>
          <button
            className="btn chunk block"
            type="button"
            disabled={!stageUnlocked(view.campaignCleared, stage.id) || Boolean(marching)}
            onClick={() => void march("pve", stage.id)}
          >
            {stageUnlocked(view.campaignCleared, stage.id) ? "Send the army" : "The road is still shut"}
          </button>
        </section>
      ) : null}
    </>
  );
}
