import { useState } from "react";
import { useGame } from "../game";
import { play } from "../sound";

export function SettingsScreen() {
  const game = useGame();
  const view = game.view;
  const [name, setName] = useState(view?.displayName ?? "");
  const [note, setNote] = useState("");
  if (!view) return null;
  return (
    <div className="stack">
      <div>
        <p className="kicker">Account</p>
        <h2 style={{ margin: "4px 0" }}>Your banner</h2>
        <p className="muted">
          {view.isGuest
            ? "You are a guest. Setting a banner name keeps this castle on this device's login."
            : "This name is how other lords see your castle."}
        </p>
      </div>
      <section className="panel stack">
        <label className="field">
          Banner name
          <input value={name} minLength={3} maxLength={18} onChange={(event) => setName(event.target.value)} />
        </label>
        <button
          className="btn chunk"
          type="button"
          disabled={game.busy || name.trim().length < 3}
          onClick={() => {
            play("click");
            void game.act<{ displayName: string }>("rename", { username: name.trim() })
              .then((result) => setNote(`The heralds will call you ${result.displayName}.`))
              .catch(() => undefined);
          }}
        >
          Save the name
        </button>
        {note ? <p>{note}</p> : null}
      </section>
      <section className="panel stack">
        <div className="section-title">
          <strong>Sound</strong>
          <span>{game.soundOn ? "On" : "Muted"}</span>
        </div>
        <button className="btn chunk" type="button" onClick={game.toggleSound}>
          {game.soundOn ? "Mute the yard" : "Restore the yard"}
        </button>
        <p className="muted">Music and battle cues stay off until you tap, so a phone can start quiet.</p>
      </section>
      <section className="panel stack">
        <p>Kingdom {view.stateId.replace("state-", "")}. Keep level {view.buildings.keep.level} of 25.</p>
        <button className="btn-ghost" type="button" onClick={() => void game.signOut()}>
          Leave this castle
        </button>
      </section>
    </div>
  );
}
