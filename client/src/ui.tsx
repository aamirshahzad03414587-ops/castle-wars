import { canAfford, type ResourceBag } from "@castle-wars/shared";
import type { ReactNode } from "react";
import { costKeys, costLabel } from "./format";

export function Costs({ cost, have, reward = false }: { cost: ResourceBag; have?: ResourceBag; reward?: boolean }) {
  const keys = costKeys(cost);
  if (keys.length === 0) return null;
  return (
    <p className="costs">
      {keys.map((key) => {
        const short = !reward && have != null && Math.floor(have[key]) < cost[key];
        return (
          <span key={key} className={reward ? "" : short ? "short" : "ok"}>
            {costLabel(key)} {cost[key]}
          </span>
        );
      })}
    </p>
  );
}

export function canPay(have: ResourceBag, cost: ResourceBag): boolean {
  return canAfford(have, cost);
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="modal-back" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <div className="section-title">
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="btn-ghost" type="button" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </div>
  );
}
