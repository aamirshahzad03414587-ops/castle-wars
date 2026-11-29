import { ACHIEVEMENTS, QUESTS } from "@castle-wars/shared";
import { EmailAuthProvider, linkWithCredential } from "firebase/auth";
import { useState } from "react";
import { explain } from "../firebase";
import { useGame } from "../game";
import { Costs } from "../ui";

export function OathsScreen() {
  const game = useGame();
  const view = game.view;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  if (!view || !game.user) return null;
  return (
    <div className="stack">
      <div>
        <p className="kicker">Oaths</p>
        <h2 style={{ margin: "4px 0" }}>Today and the long road</h2>
        <p className="muted">Daily oaths reset at midnight UTC. Achievements stay carved.</p>
      </div>
      <div className="cards">
        {QUESTS.map((quest) => {
          const state = view.quests[quest.id];
          return (
            <article key={quest.id} className="panel stack">
              <h3 style={{ margin: 0 }}>{quest.name}</h3>
              <p className="muted">{quest.detail}</p>
              <div className="meter"><i style={{ width: `${Math.min(100, ((state?.progress ?? 0) / quest.goal) * 100)}%` }} /></div>
              <p>{state?.progress ?? 0}/{quest.goal}</p>
              <Costs cost={quest.rewards} reward />
              <button className="btn" type="button" disabled={game.busy || !state || state.claimed || state.progress < quest.goal} onClick={() => void game.act("claimQuest", { id: quest.id })}>
                {state?.claimed ? "Claimed" : "Claim"}
              </button>
            </article>
          );
        })}
      </div>
      <h2>Achievements</h2>
      <div className="cards">
        {ACHIEVEMENTS.map((item) => {
          const state = view.achievements[item.id];
          return (
            <article key={item.id} className="panel stack">
              <h3 style={{ margin: 0 }}>{item.name}</h3>
              <p className="muted">{item.detail}</p>
              <p>{state?.progress ?? 0}/{item.goal}</p>
              <Costs cost={item.rewards} reward />
              <button className="btn-ghost" type="button" disabled={game.busy || !state || state.claimed || state.progress < item.goal} onClick={() => void game.act("claimAchievement", { id: item.id })}>
                {state?.claimed ? "Claimed" : "Claim"}
              </button>
            </article>
          );
        })}
      </div>
      {game.user.isAnonymous ? (
        <form className="panel stack" onSubmit={(event) => {
          event.preventDefault();
          void (async () => {
            try {
              const credential = EmailAuthProvider.credential(email.trim(), password);
              await linkWithCredential(game.user!, credential);
              await game.act("rename", { username: name });
              setNote("This castle is bound to your email.");
            } catch (reason) {
              setNote(explain(reason));
            }
          })();
        }}>
          <h3 style={{ margin: 0 }}>Save this castle</h3>
          <p className="muted">Guests vanish if the browser forgets them. Bind an email and a banner name.</p>
          <label className="field">Banner name<input value={name} onChange={(event) => setName(event.target.value)} required minLength={3} maxLength={18} /></label>
          <label className="field">Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label className="field">Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={6} /></label>
          <button className="btn" type="submit">Bind the keep</button>
          {note ? <p>{note}</p> : null}
        </form>
      ) : (
        <p className="muted">Signed in. You can leave and the keep will be here.</p>
      )}
      <button className="btn-ghost" type="button" onClick={() => void game.signOut()}>Leave the keep</button>
    </div>
  );
}
