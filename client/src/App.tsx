import { useEffect, useState } from "react";
import { useGame } from "./game";
import { GameFrame } from "./hud";
import { Gate } from "./screens/gate";
import { CityScreen } from "./screens/city";
import { HeroesScreen } from "./screens/heroes";
import { OathsScreen } from "./screens/oaths";
import { RanksScreen } from "./screens/ranks";
import { RealmScreen } from "./screens/realm";
import { SettingsScreen } from "./screens/settings";
import { SiegeScreen } from "./screens/siege";

function usePath(): string {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  return path;
}

export function App() {
  const path = usePath();
  const game = useGame();
  if (!game.ready) return <main className="content"><p className="panel">Opening the gate…</p></main>;
  if (!game.user) return <Gate />;
  if (!game.player && !path.startsWith("/siege")) {
    const cold = import.meta.env.VITE_USE_EMULATORS !== "true" || game.waking;
    return (
      <main className="content stack">
        <p className="panel">{cold ? "Waking the realm…" : "The portcullis is rising…"}</p>
        {cold ? <p className="muted">A quiet free host takes a moment to answer. Stay on this screen.</p> : null}
        {game.error ? <div className="error" role="alert">{game.error}</div> : null}
        {game.error ? (
          <button className="btn" type="button" onClick={() => game.retryRealm()}>
            Try again
          </button>
        ) : null}
      </main>
    );
  }
  let screen = <CityScreen />;
  if (path.startsWith("/map")) screen = <RealmScreen />;
  if (path.startsWith("/heroes")) screen = <HeroesScreen />;
  if (path.startsWith("/ranks")) screen = <RanksScreen />;
  if (path.startsWith("/oaths")) screen = <OathsScreen />;
  if (path.startsWith("/settings")) screen = <SettingsScreen />;
  if (path.startsWith("/siege")) return <SiegeScreen />;
  return <GameFrame path={path}>{screen}</GameFrame>;
}
