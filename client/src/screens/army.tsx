import { tierUpgradeCost, trainCost, trainSeconds, TROOP_IDS, TROOPS } from "@castle-wars/shared";
import { formatDuration } from "../format";
import { useGame } from "../game";
import { play } from "../sound";
import { canPay, Costs } from "../ui";

function troopPlural(name: string, count: number): string {
  if (count === 1) return name;
  if (name.endsWith("man")) return `${name.slice(0, -3)}men`;
  return `${name}s`;
}

export function ArmyScreen() {
  const game = useGame();
  const view = game.view;
  if (!view) return null;
  const busyTier = TROOP_IDS.find((id) => (view.troops[id].tierUpgradeFinishAt ?? 0) > game.now);
  return (
    <div className="stack">
      <div>
        <p className="kicker">Barracks</p>
        <h2 style={{ margin: "4px 0" }}>Companies</h2>
        <p className="muted">Swords hold the line, bows punish knights, knights break swords, rams eat walls. Tiers and training both spend the stores.</p>
      </div>
      <div className="cards">
        {TROOP_IDS.map((id) => {
          const info = TROOPS[id];
          const troop = view.troops[id];
          const locked = view.buildings.barracks.level < info.barracks;
          const quote = troop.tier < 5 ? tierUpgradeCost(id, troop.tier + 1) : null;
          const tierTime = troop.tierUpgradeFinishAt && troop.tierUpgradeFinishAt > game.now ? troop.tierUpgradeFinishAt - game.now : 0;
          const tierBlocked = quote ? troop.tier + 1 > view.buildings.barracks.level : false;
          return (
            <article key={id} className="panel stack">
              <div className="section-title">
                <h3 style={{ margin: 0 }}>{info.name}</h3>
                <b>{troop.count} · T{troop.tier}</b>
              </div>
              <p className="muted">{info.blurb}</p>
              <p>Atk {info.atk} · Def {info.def} · Hp {info.hp} · tier x{(1 + (troop.tier - 1) * 0.22).toFixed(2)}</p>
              {locked ? <p>Requires barracks level {info.barracks}.</p> : null}
              <div className="row">
                {[1, 5, 10].map((count) => {
                  const cost = trainCost(id, count);
                  const seconds = trainSeconds(id, count, view.buildings.barracks.level);
                      return (
                    <button
                      key={count}
                      className="btn"
                      type="button"
                      disabled={game.busy || locked || !canPay(view.resources, cost)}
                      onClick={() => {
                        play("train");
                        void game.act("train", { troopId: id, count });
                      }}
                    >
                      Train {count} · {cost.gold}g
                      <small style={{ display: "block", fontWeight: 500 }}>{formatDuration(seconds * 1000)}</small>
                    </button>
                  );
                })}
              </div>
              {!locked ? <Costs cost={trainCost(id, 1)} have={view.resources} /> : null}
              {tierTime ? <p>Drillmaster finishes tier {troop.tier + 1} in {formatDuration(tierTime)}.</p> : null}
              {quote && !tierTime ? (
                <>
                  <Costs cost={quote.cost} have={view.resources} />
                  <button
                    className="btn-ghost"
                    type="button"
                    disabled={game.busy || Boolean(busyTier) || tierBlocked || !canPay(view.resources, quote.cost)}
                    onClick={() => {
                      play("build");
                      void game.act("tier", { troopId: id });
                    }}
                  >
                    {tierBlocked ? `Barracks must reach ${troop.tier + 1}` : busyTier ? "Drillmaster is sworn" : `Raise to tier ${troop.tier + 1} · ${formatDuration(quote.seconds * 1000)}`}
                  </button>
                </>
              ) : null}
            </article>
          );
        })}
      </div>
      <section className="panel">
        <h3>Training yard</h3>
        {view.training.filter((order) => order.finishAt > game.now).length === 0 ? <p className="muted">The yard is quiet.</p> : null}
        {view.training.filter((order) => order.finishAt > game.now).map((order) => (
          <p key={order.id}>{order.count} {troopPlural(TROOPS[order.troopId].name, order.count)} arrive in {formatDuration(order.finishAt - game.now)}.</p>
        ))}
      </section>
    </div>
  );
}
