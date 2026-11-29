import { type PublicPlayer } from "@castle-wars/shared";
import { collection, getCountFromServer, getDocs, limit, orderBy, query, startAfter, where, type QueryDocumentSnapshot } from "firebase/firestore";
import { useEffect, useState } from "react";
import { db } from "../firebase";
import { useGame } from "../game";

export function RanksScreen() {
  const game = useGame();
  const [rows, setRows] = useState<PublicPlayer[]>([]);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot | null>(null);
  const [rank, setRank] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function load(reset: boolean) {
    const stateId = game.stateId;
    if (!stateId) return;
    const base = query(collection(db, "states", stateId, "public"), orderBy("trophies", "desc"), limit(20));
    const page = reset || !cursor ? base : query(base, startAfter(cursor));
    const snap = await getDocs(page);
    const next = snap.docs.map((item) => item.data() as PublicPlayer);
    setRows(reset ? next : [...rows, ...next]);
    setCursor(snap.docs.at(-1) ?? null);
  }

  useEffect(() => {
    let gone = false;
    void load(true).catch((reason: unknown) => {
      if (!gone) setError(reason instanceof Error ? reason.message : "The board is dark.");
    });
    if (game.view) {
      void getCountFromServer(query(collection(db, "states", game.stateId ?? "state-001", "public"), where("trophies", ">", game.view.trophies)))
        .then((snap) => setRank(snap.data().count + 1))
        .catch(() => setRank(null));
    }
    return () => {
      gone = true;
    };
    // The first page is enough until the player asks for more.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.view?.trophies]);

  return (
    <div className="stack">
      <div>
        <p className="kicker">Leaderboard</p>
        <h2 style={{ margin: "4px 0" }}>Banners by trophy</h2>
        {rank ? <p className="muted">Your place: {rank}</p> : <p className="muted">Standings update as sieges close.</p>}
      </div>
      {error ? <div className="error">{error}</div> : null}
      {rows.length === 0 ? <p className="panel">The board is still being cut.</p> : null}
      {rows.map((row, index) => (
        <article key={row.uid} className="panel" style={row.uid === game.view?.uid ? { outline: "1px solid #e6c27a" } : undefined}>
          <div className="section-title">
            <h3 style={{ margin: 0 }}>{index + 1}. {row.displayName}</h3>
            <b>{row.trophies}</b>
          </div>
          <p className="muted">Power {row.power} · keep {row.keepLevel} · walls {row.wallLevel}{row.isBot ? " · house banner" : ""}</p>
        </article>
      ))}
      <button className="btn-ghost" type="button" onClick={() => void load(false).catch(() => setError("Could not turn the page."))}>Next page</button>
    </div>
  );
}
