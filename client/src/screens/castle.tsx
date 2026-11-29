import { BUILDING_IDS, BUILDINGS, buildingBusy, buildingUpgradeCost, MAX_BUILDING_LEVEL } from "@castle-wars/shared";
import { CastleArt } from "../art";
import { formatDuration } from "../format";
import { useGame } from "../game";
import { play } from "../sound";
import { canPay, Costs } from "../ui";

export function CastleScreen() {
  const game = useGame();
  const view = game.view;
  if (!view) return null;
  const mason = buildingBusy(view, game.now);
  return (
    <div className="stack">
      <CastleArt level={view.buildings.keep.level} />
      <div className="section-title">
        <div>
          <p className="kicker">The yard</p>
          <h2 style={{ margin: 0 }}>Halls and stores</h2>
        </div>
        <p className="muted">{view.trophies} trophies</p>
      </div>
      <div className="cards dense">
        {BUILDING_IDS.map((id) => {
          const info = BUILDINGS[id];
          const building = view.buildings[id];
          const next = building.level + 1;
          const blockedByKeep = id !== "keep" && next > view.buildings.keep.level + 1;
          const quote = building.level < MAX_BUILDING_LEVEL ? buildingUpgradeCost(id, next) : null;
          const finishing = building.upgradeFinishAt && building.upgradeFinishAt > game.now ? building.upgradeFinishAt - game.now : 0;
          const afford = quote ? canPay(view.resources, quote.cost) : false;
          return (
            <article key={id} className="panel stack">
              <div className="section-title">
                <h3 style={{ margin: 0 }}>{info.name}</h3>
                <b>Lv {building.level}</b>
              </div>
              <p className="muted">{info.blurb}</p>
              {finishing ? <p>Masons finish in {formatDuration(finishing)}.</p> : null}
              {quote && !finishing ? (
                <>
                  <Costs cost={quote.cost} have={view.resources} />
                  <p className="muted">Time {formatDuration(quote.seconds * 1000)}. One mason serves the whole castle.</p>
                  <button
                    className="btn"
                    type="button"
                    disabled={game.busy || !afford || Boolean(mason) || blockedByKeep}
                    onClick={() => {
                      play("build");
                      void game.act("upgrade", { buildingId: id });
                    }}
                  >
                    {blockedByKeep ? "Raise the keep first" : mason ? "Mason is busy" : `Upgrade to ${next}`}
                  </button>
                </>
              ) : null}
              {!quote ? <p>This hall has reached its height.</p> : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
