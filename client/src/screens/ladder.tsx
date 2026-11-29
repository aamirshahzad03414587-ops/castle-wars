import {
  BUILDINGS,
  MAX_TROOP_TIER,
  TROOPS,
  tierGate,
  tierUpgradeCost,
  trainCost,
  trainSeconds,
  trainingHall,
  type BuildingId,
  type PrivateState,
  type TroopId,
} from "@castle-wars/shared";
import { formatDuration } from "../format";
import { canPay, Costs } from "../ui";

const TROOPS_FOR: Partial<Record<BuildingId, TroopId[]>> = {
  barracks: ["swordsman"],
  archeryRange: ["archer"],
  stables: ["knight"],
  walls: ["ram"],
};

export function TierLadder({
  buildingId,
  view,
  now,
  busy,
  onTrain,
  onTier,
}: {
  buildingId: BuildingId;
  view: PrivateState;
  now: number;
  busy: boolean;
  onTrain: (troopId: TroopId, count: number) => void;
  onTier: (troopId: TroopId) => void;
}) {
  const troops = TROOPS_FOR[buildingId] ?? [];
  if (troops.length === 0) return null;
  return (
    <div className="ladder">
      {troops.map((troopId) => {
        const info = TROOPS[troopId];
        const troop = view.troops[troopId];
        const hall = trainingHall(troopId);
        const drilling = troop.tierUpgradeFinishAt != null && troop.tierUpgradeFinishAt > now;
        return (
          <section key={troopId} className="ladder-troop">
            <h3>{info.name}</h3>
            <p className="muted">{info.blurb}</p>
            <ol>
              {Array.from({ length: MAX_TROOP_TIER }, (_, index) => {
                const tier = index + 1;
                const gate = tierGate(view.buildings, troopId, tier);
                const current = troop.tier === tier;
                const owned = troop.tier > tier;
                const next = troop.tier + 1 === tier;
                const quote = next ? tierUpgradeCost(troopId, tier) : null;
                const requirement = `Keep Lv ${gate.keepNeed} + ${BUILDINGS[hall].name} Lv ${gate.hallNeed}`;
                return (
                  <li key={tier} className={current ? "now" : owned ? "owned" : gate.open ? "open" : "locked"}>
                    <div className="ladder-row">
                      <strong>T{tier}</strong>
                      <span>{owned || current ? "In the yard" : gate.open ? "Unlocked" : requirement}</span>
                    </div>
                    {current ? (
                      <div className="row">
                        {([1, 5, 10] as const).map((count) => {
                          const cost = trainCost(troopId, count, tier);
                          return (
                            <button key={count} className="btn chunk" type="button" disabled={busy || !canPay(view.resources, cost)} onClick={() => onTrain(troopId, count)}>
                              Train {count}
                              <small>{formatDuration(trainSeconds(troopId, count, view.buildings[hall].level) * 1000)}</small>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                    {next && quote ? (
                      drilling ? <p>Drilling. They finish in {formatDuration((troop.tierUpgradeFinishAt ?? now) - now)}.</p> : (
                        <>
                          <p>{gate.open ? "Raise the company to this tier." : requirement}</p>
                          <Costs cost={quote.cost} have={view.resources} />
                          <button className="btn chunk block" type="button" disabled={busy || !gate.open || !canPay(view.resources, quote.cost)} onClick={() => onTier(troopId)}>
                            {gate.open ? `Drill to T${tier} · ${formatDuration(quote.seconds * 1000)}` : `Locked · ${requirement}`}
                          </button>
                        </>
                      )
                    ) : null}
                    {!owned && !current && !next ? <p className="muted">{requirement}</p> : null}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
