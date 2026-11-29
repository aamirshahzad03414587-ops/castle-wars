import {
  BUILDINGS,
  buildingBusy,
  buildingLevelCap,
  buildingUpgradeCost,
  type BuildingId,
} from "@castle-wars/shared";
import { useEffect, useState } from "react";
import { formatDuration } from "../format";
import { useGame } from "../game";
import { CityStage } from "../pixi/city";
import { tierPortrait } from "../pixi/tiers";
import { play } from "../sound";
import { canPay, Costs } from "../ui";
import { TierLadder } from "./ladder";

export function CityScreen() {
  const game = useGame();
  const view = game.view;
  const [pick, setPick] = useState<BuildingId | null>(null);
  const [sheetReady, setSheetReady] = useState(false);
  useEffect(() => {
    setSheetReady(false);
    if (!pick) return;
    const timer = window.setTimeout(() => setSheetReady(true), 400);
    return () => window.clearTimeout(timer);
  }, [pick]);
  useEffect(() => {
    const onBack = (event: Event) => {
      if (!pick) return;
      setPick(null);
      event.preventDefault();
    };
    window.addEventListener("cw-back", onBack);
    return () => window.removeEventListener("cw-back", onBack);
  }, [pick]);
  if (!view) return null;
  const mason = buildingBusy(view, game.now);
  const building = pick ? view.buildings[pick] : null;
  const info = pick ? BUILDINGS[pick] : null;
  const next = building ? building.level + 1 : 1;
  const cap = pick ? buildingLevelCap(pick, view.buildings.keep.level) : 1;
  const quote = building && building.level < cap ? buildingUpgradeCost(pick as BuildingId, next) : null;
  const finishing = building?.upgradeFinishAt && building.upgradeFinishAt > game.now ? building.upgradeFinishAt - game.now : 0;
  const blocked = Boolean(pick && pick !== "keep" && next > view.buildings.keep.level);
  return (
    <>
      <CityStage player={view} now={game.now} selected={pick} onPick={(id) => { play("click"); setPick(id); }} />
      {pick == null && localStorage.getItem("cw-guide") === "done" ? <p className="coach">Tap a building to raise it.</p> : null}
      {pick && info && building ? (
        <section className="sheet" role="dialog" aria-label={info.name}>
          <div className="sheet-head">
            <div>
              <p className="kicker">Level {building.level}</p>
              <h2>{info.name}</h2>
            </div>
            <button className="text-btn" type="button" onClick={() => setPick(null)}>Close</button>
          </div>
          {tierPortrait(pick, building.level) ? <img className="tier-shot" src={tierPortrait(pick, building.level) ?? ""} alt="" /> : null}
          <p>{info.blurb}</p>
          {finishing ? <p>Scaffolding stands. Masons finish in {formatDuration(finishing)}.</p> : null}
          {quote && !finishing ? (
            <>
              <Costs cost={quote.cost} have={view.resources} />
              <button
                className="btn chunk block"
                type="button"
                disabled={game.busy || blocked || Boolean(mason) || !canPay(view.resources, quote.cost)}
                onClick={() => {
                  play("build");
                  void game.act("upgrade", { buildingId: pick });
                }}
              >
                {blocked ? "Raise the keep first" : mason ? "The mason is already out" : `Upgrade · ${formatDuration(quote.seconds * 1000)}`}
              </button>
            </>
          ) : null}
          <TierLadder
            buildingId={pick}
            view={view}
            now={game.now}
            busy={game.busy || !sheetReady}
            onTrain={(troopId, count) => {
              play("train");
              void game.act("train", { troopId, count });
            }}
            onTier={(troopId) => {
              play("build");
              void game.act("tier", { troopId });
            }}
          />
        </section>
      ) : null}
    </>
  );
}
