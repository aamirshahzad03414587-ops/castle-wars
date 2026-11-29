import { createUserWithEmailAndPassword, signInAnonymously, signInWithEmailAndPassword } from "firebase/auth";
import { useState } from "react";
import { CastleArt } from "../art";
import { auth, callGame, explain } from "../firebase";
import { play, unlockAudio } from "../sound";

export function Gate() {
  const [mode, setMode] = useState<"choose" | "create" | "enter">("choose");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<void>) {
    unlockAudio();
    setBusy(true);
    setError("");
    try {
      await task();
      play("legendary");
    } catch (reason) {
      setError(explain(reason));
      play("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gate">
      <div className="gate-card stack">
        <CastleArt level={3} />
        <div className="panel stack">
          <p className="kicker">Daily Trend Co</p>
          <h1>Castle Wars</h1>
          <p className="muted">Raise the keep. Spend every resource with intent. Time the moment a hero breaks a gate.</p>
          {busy && import.meta.env.VITE_USE_EMULATORS !== "true" ? <p className="panel">Waking the realm…</p> : null}
          {error ? <div className="error" role="alert">{error}</div> : null}
          {mode === "choose" ? (
            <div className="stack">
              <button className="btn" type="button" disabled={busy} onClick={() => void run(async () => { await signInAnonymously(auth); await callGame("ensurePlayer"); })}>
                Enter as a guest
              </button>
              <button className="btn-ghost" type="button" onClick={() => setMode("create")}>Found a named castle</button>
              <button className="btn-ghost" type="button" onClick={() => setMode("enter")}>I already hold a keep</button>
            </div>
          ) : null}
          {mode !== "choose" ? (
            <form className="stack" onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                if (mode === "create") {
                  await createUserWithEmailAndPassword(auth, email.trim(), password);
                  await callGame("ensurePlayer", { username: name });
                } else {
                  await signInWithEmailAndPassword(auth, email.trim(), password);
                  await callGame("ensurePlayer");
                }
              });
            }}>
              {mode === "create" ? (
                <label className="field">Banner name
                  <input value={name} onChange={(event) => setName(event.target.value)} minLength={3} maxLength={18} required />
                </label>
              ) : null}
              <label className="field">Email
                <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="username" required />
              </label>
              <label className="field">Password
                <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete={mode === "create" ? "new-password" : "current-password"} minLength={6} required />
              </label>
              <button className="btn" type="submit" disabled={busy}>{mode === "create" ? "Raise the keep" : "Open the gate"}</button>
              <button className="btn-ghost" type="button" onClick={() => setMode("choose")}>Back</button>
            </form>
          ) : null}
          <p className="muted">Tickets, gold, and shards are earned in the realm. Nothing here is for sale.</p>
        </div>
      </div>
    </div>
  );
}
