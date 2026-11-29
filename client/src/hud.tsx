import { netRates, RESOURCE_LABELS, storageCaps, type ResourceKey } from "@castle-wars/shared";
import { useEffect, type ReactNode } from "react";
import { formatNumber } from "./format";
import { useGame } from "./game";
import { play, setMusic } from "./sound";
import { Guide } from "./tutorial";

const TABS = [
  { href: "/", label: "City" },
  { href: "/map", label: "Realm" },
  { href: "/heroes", label: "Shrine" },
  { href: "/ranks", label: "Ranks" },
  { href: "/oaths", label: "Oaths" },
] as const;

const PRIMARY: ResourceKey[] = ["gold", "food", "wood", "stone", "tickets"];
const EXTRA: ResourceKey[] = ["heroXp", "shards"];

export function navigate(path: string): void {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  play("click");
}

function ResourceIcon({ name }: { name: ResourceKey }) {
  const common = { width: 18, height: 18, viewBox: "0 0 18 18", "aria-hidden": true as const };
  if (name === "gold") {
    return (
      <svg {...common}>
        <circle cx="9" cy="9" r="7" fill="#e6c15a" stroke="#6a4a1e" strokeWidth="1.4" />
        <circle cx="9" cy="9" r="3.2" fill="none" stroke="#6a4a1e" strokeWidth="1.2" />
      </svg>
    );
  }
  if (name === "food") {
    return (
      <svg {...common}>
        <path d="M4 14c2-6 3-9 5-11 2 2 3 5 5 11" fill="#d6a24a" stroke="#6a3d16" strokeWidth="1.2" />
        <path d="M9 3v12" stroke="#6a3d16" strokeWidth="1.2" />
      </svg>
    );
  }
  if (name === "wood") {
    return (
      <svg {...common}>
        <rect x="2" y="7" width="14" height="5" rx="2.5" fill="#8d5a32" stroke="#3d2414" strokeWidth="1.2" />
        <path d="M5 7v5M9 7v5M13 7v5" stroke="#3d2414" strokeWidth="1" />
      </svg>
    );
  }
  if (name === "stone") {
    return (
      <svg {...common}>
        <path d="M4 13 7 4h5l3 9z" fill="#c8c2b8" stroke="#4d4944" strokeWidth="1.2" />
      </svg>
    );
  }
  if (name === "tickets") {
    return (
      <svg {...common}>
        <path d="M9 2c1 3 1 4 0 6 3-1 5 1 5 4a5 5 0 0 1-10 0c0-3 2-5 5-4-1-2-1-3 0-6z" fill="#7ec8ff" stroke="#1d4e78" strokeWidth="1" />
      </svg>
    );
  }
  if (name === "heroXp") {
    return (
      <svg {...common}>
        <path d="m9 2 1.8 4.2L15 7l-3.2 2.8.9 4.4L9 12.2 5.3 14.2l.9-4.4L3 7l4.2-.8z" fill="#c9f27a" stroke="#3d5a1e" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M9 2 15 9 9 16 3 9z" fill="#d9a6ff" stroke="#5a3478" strokeWidth="1.2" />
    </svg>
  );
}

function TabIcon({ href }: { href: (typeof TABS)[number]["href"] }) {
  const common = { width: 18, height: 18, viewBox: "0 0 18 18", "aria-hidden": true as const };
  if (href === "/") {
    return (
      <svg {...common}>
        <path d="M3 8 9 3l6 5v7H3z" fill="currentColor" />
      </svg>
    );
  }
  if (href === "/map") {
    return (
      <svg {...common}>
        <circle cx="9" cy="9" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M9 2.5v13M2.5 9h13" stroke="currentColor" strokeWidth="1.2" />
      </svg>
    );
  }
  if (href === "/heroes") {
    return (
      <svg {...common}>
        <path d="M9 2c1.2 3.2.8 4.4 0 6.2 3.2-.6 5.2 1 5.2 4A5.2 5.2 0 0 1 3.8 12.2c0-3 2-4.6 5.2-4C8.2 6.4 7.8 5.2 9 2z" fill="currentColor" />
      </svg>
    );
  }
  if (href === "/ranks") {
    return (
      <svg {...common}>
        <path d="M4 3h10v3a5 5 0 0 1-10 0z" fill="currentColor" />
        <path d="M9 11v4M6 15h6" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M5 2h8v14l-4-2-4 2z" fill="currentColor" />
    </svg>
  );
}

export function GameFrame({ path, children }: { path: string; children: ReactNode }) {
  const game = useGame();
  const view = game.view;
  if (!view) return <main className="boot">The portcullis is rising…</main>;
  const caps = storageCaps(view.buildings);
  const rates = netRates(view);
  const chips = path === "/heroes" ? [...PRIMARY, ...EXTRA] : PRIMARY;
  useEffect(() => {
    setMusic(game.soundOn ? "city" : "none");
  }, [game.soundOn]);
  return (
    <div className="realm">
      <header className="hud-top">
        <div className="hud-name">
          <strong>{view.displayName}</strong>
          <span>
            {view.stateId.replace("state-", "Kingdom ")}
            {game.warOpen ? " · War" : ""}
          </span>
        </div>
        <div className="hud-resources">
          {chips.map((key) => (
            <div
              key={key}
              className={view.resources[key] >= caps[key] - 0.01 ? "res full" : "res"}
              title={`${RESOURCE_LABELS[key]} · ${rates[key] >= 0 ? "+" : ""}${Math.round(rates[key])}/h`}
              aria-label={`${RESOURCE_LABELS[key]} ${formatNumber(view.resources[key])}`}
            >
              <ResourceIcon name={key} />
              <b>{formatNumber(view.resources[key])}</b>
            </div>
          ))}
        </div>
        <button className="icon-btn" type="button" aria-label="Account" onClick={() => navigate("/settings")}>⚙</button>
        <button className="icon-btn" type="button" aria-label={game.soundOn ? "Mute" : "Sound"} onClick={game.toggleSound}>
          {game.soundOn ? "♪" : "×"}
        </button>
      </header>
      {game.error ? <p className="toast bad" role="alert">{game.error}</p> : null}
      {game.notice ? <button className="toast" type="button" onClick={game.clearNotice}>{game.notice}</button> : null}
      <div className={path === "/" || path.startsWith("/map") ? "realm-stage" : "realm-page"}>{children}</div>
      <Guide path={path} />
      <nav className="hud-bottom" aria-label="Actions">
        {TABS.map((tab) => (
          <button key={tab.href} type="button" className="hud-tab" aria-current={path === tab.href ? "page" : undefined} onClick={() => navigate(tab.href)}>
            <TabIcon href={tab.href} />
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
