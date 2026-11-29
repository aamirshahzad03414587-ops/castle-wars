import { netRates, RESOURCE_KEYS, RESOURCE_LABELS, storageCaps } from "@castle-wars/shared";
import type { ReactNode } from "react";
import { formatNumber, formatRate } from "./format";
import { useGame } from "./game";
import { play } from "./sound";

const TABS = [
  { href: "/", label: "Castle", icon: "🏰" },
  { href: "/army", label: "Army", icon: "⚔" },
  { href: "/heroes", label: "Heroes", icon: "✦" },
  { href: "/war", label: "War", icon: "⚑" },
  { href: "/ranks", label: "Ranks", icon: "♛" },
];

export function navigate(path: string): void {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  play("click");
}

export function Shell({ path, children }: { path: string; children: ReactNode }) {
  const game = useGame();
  const view = game.view;
  if (!view) {
    return <main className="content"><p className="panel">The portcullis is rising…</p></main>;
  }
  const rates = netRates(view);
  const caps = storageCaps(view.buildings);
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="crest">CW</div>
          <div>
            <strong>Castle Wars</strong>
            <span>{view.displayName}</span>
          </div>
        </div>
        {TABS.map((tab) => (
          <button key={tab.href} className="nav-btn" type="button" aria-current={path === tab.href ? "page" : undefined} onClick={() => navigate(tab.href)}>
            <span aria-hidden="true">{tab.icon}</span> {tab.label}
          </button>
        ))}
        <button className="nav-btn" type="button" aria-current={path === "/oaths" ? "page" : undefined} onClick={() => navigate("/oaths")}>
          Oaths
        </button>
        <div className="grow">
          <button className="btn-ghost" type="button" onClick={game.toggleSound}>{game.soundOn ? "Sound on" : "Sound off"}</button>
          <button className="btn-ghost" type="button" onClick={() => void game.signOut()}>Leave the keep</button>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="top-row">
            <div className="who">{view.displayName}</div>
            <div className="row" style={{ flex: "0 0 auto" }}>
              <button className="icon-btn" type="button" aria-label="Oaths and achievements" onClick={() => navigate("/oaths")}>✦</button>
              <button className="icon-btn" type="button" aria-label={game.soundOn ? "Mute sound" : "Enable sound"} onClick={game.toggleSound}>{game.soundOn ? "♪" : "✕"}</button>
            </div>
          </div>
          <div className="resources">
            {RESOURCE_KEYS.map((key) => {
              const full = view.resources[key] >= caps[key] - 0.01;
              return (
                <div key={key} className={full ? "chip full" : "chip"}>
                  <small>{RESOURCE_LABELS[key]}{full ? " · full" : ""}</small>
                  <b>{formatNumber(view.resources[key])}</b>
                  <small>{formatRate(rates[key])}</small>
                </div>
              );
            })}
          </div>
        </header>
        <div className="content">
          {game.error ? <div className="error" role="alert">{game.error}</div> : null}
          {game.notice ? (
            <div className="notice">
              {game.notice}
              <button className="btn-ghost" type="button" onClick={game.clearNotice} style={{ marginLeft: 8 }}>Dismiss</button>
            </div>
          ) : null}
          {children}
        </div>
      </div>
      <nav className="tabbar" aria-label="Castle">
        {TABS.map((tab) => (
          <button key={tab.href} className="tab-btn" type="button" aria-current={path === tab.href ? "page" : undefined} onClick={() => navigate(tab.href)}>
            <span aria-hidden="true">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
