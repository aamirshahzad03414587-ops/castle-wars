import { useState } from "react";

const STEPS = [
  { id: "yard", path: "/", text: "This yard is yours. Gold numbers are hall levels. Tap the keep." },
  { id: "cost", path: "/", text: "An upgrade spends gold, food, wood, and stone, then takes time. No hall can stand taller than the keep." },
  { id: "realm", path: "/map", text: "Tap a castle to march. The numbered row along the bottom is the campaign." },
  { id: "shrine", path: "/heroes", text: "Tickets are earned in the realm. Spend them here to call a hero. Nothing is sold for real coin." },
] as const;

const KEY = "cw-guide";

function go(path: string): void {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function Guide({ path }: { path: string }) {
  const [step, setStep] = useState(() => localStorage.getItem(KEY) ?? "yard");
  const current = STEPS.find((item) => item.id === step);
  if (!current) return null;
  const here = current.path === path;
  return (
    <div className="guide">
      <p>{current.text}</p>
      {here ? (
        <button
          type="button"
          onClick={() => {
            const index = STEPS.findIndex((item) => item.id === step);
            const next = STEPS[index + 1]?.id ?? "done";
            localStorage.setItem(KEY, next);
            setStep(next);
          }}
        >
          {step === "shrine" ? "I have it" : "Next"}
        </button>
      ) : (
        <button type="button" onClick={() => go(current.path)}>
          Show me
        </button>
      )}
    </div>
  );
}
