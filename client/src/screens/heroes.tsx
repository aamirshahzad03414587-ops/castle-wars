import {
  DROP_RATES,
  heroAscendCost,
  heroLevelCap,
  heroLevelCost,
  levelRequiredForStar,
  PITY_AT,
  RARITY_LABEL,
  ROLE_LABEL,
  type HeroRecord,
} from "@castle-wars/shared";
import { useState } from "react";
import { useGame } from "../game";
import { SummonReveal } from "../pixi/summon";
import { play, type Cue } from "../sound";
import { canPay, Costs, Modal } from "../ui";

function abilityText(name: string, description: string): string {
  let text = description.trim();
  for (const prefix of [`${name}:`, `${name}.`, name]) {
    while (text.toLowerCase().startsWith(prefix.toLowerCase())) {
      text = text.slice(prefix.length).replace(/^[:.\s-]+/, "").trim();
    }
  }
  return text || description;
}

export function HeroesScreen() {
  const game = useGame();
  const view = game.view;
  const [picked, setPicked] = useState<HeroRecord | null>(null);
  const [reveal, setReveal] = useState<HeroRecord[] | null>(null);
  const [wish, setWish] = useState("");
  const [forgedNote, setForgedNote] = useState("");
  if (!view) return null;
  const live = picked ? game.heroes.find((hero) => hero.id === picked.id) ?? picked : null;
  const cap = heroLevelCap(view.buildings.shrine.level);

  async function summon(count: 1 | 10) {
    play("summon");
    const result = await game.act<{ heroes: HeroRecord[]; pendingLegendaries: number; rolls: string[] }>("summon", { count });
    setReveal(result.heroes);
    const best = result.rolls.includes("legendary") ? "legendary" : result.rolls.includes("epic") ? "epic" : "rare";
    play(best as Cue);
  }

  async function forge() {
    const result = await game.act<{ hero: HeroRecord; source: string; adjustments: string[] }>("forge", { description: wish });
    setForgedNote(result.adjustments?.length ? result.adjustments.join(" ") : result.source === "gemini" ? "The scribes took your words and the charter kept them fair." : "Fate and the charter wrote this legend.");
    setWish("");
    setPicked(result.hero);
    play("legendary");
  }

  return (
    <div className="stack">
      <div>
        <p className="kicker">Ticket shrine</p>
        <h2 style={{ margin: "4px 0" }}>Call a hero</h2>
        <p className="muted">Published odds: Rare {Math.round(DROP_RATES.rare * 100)}% · Epic {Math.round(DROP_RATES.epic * 100)}% · Legendary {Math.round(DROP_RATES.legendary * 100)}%. A Legendary is sworn on pull {PITY_AT} if none has appeared.</p>
      </div>
      <section className="panel stack">
        <div className="section-title">
          <strong>Pity {view.pity}/{PITY_AT}</strong>
          <span>{Math.floor(view.resources.tickets)} tickets</span>
        </div>
        <div className="meter legendary"><i style={{ width: `${(view.pity / PITY_AT) * 100}%` }} /></div>
        {view.pendingLegendaries > 0 ? (
          <div className="stack">
            <p>The shrine is holding {view.pendingLegendaries} Legendary {view.pendingLegendaries === 1 ? "hero" : "heroes"}. Describe who you want, or leave it blank and let fate name them.</p>
            <label className="field">
              Who should the shrine forge? A sentence is enough, such as a fire-haired shieldmaiden who never yields the gate.
              <textarea value={wish} maxLength={400} onChange={(event) => setWish(event.target.value)} />
            </label>
            <button className="btn" type="button" disabled={game.busy} onClick={() => void forge()}>
              {game.busy ? "Tempering the charter…" : "Forge this legend"}
            </button>
            {forgedNote ? <p>{forgedNote}</p> : null}
          </div>
        ) : (
          <div className="row">
            <button className="btn" type="button" disabled={game.busy || view.resources.tickets < 1} onClick={() => void summon(1)}>Summon once · 1 ticket</button>
            <button className="btn-ghost" type="button" disabled={game.busy || view.resources.tickets < 10} onClick={() => void summon(10)}>Summon ten · 10 tickets</button>
          </div>
        )}
      </section>
      {game.heroes.length === 0 ? <p className="panel">The hall is quiet. Spend a ticket when you are ready to be answered.</p> : null}
      <div className="cards dense">
        {game.heroes.map((hero) => (
          <button key={hero.id} className={`panel hero-card rarity-${hero.rarity}`} type="button" onClick={() => setPicked(hero)}>
            <p className={`kicker rarity-${hero.rarity}`}>{RARITY_LABEL[hero.rarity]} · {ROLE_LABEL[hero.role]}</p>
            <h3 style={{ margin: "4px 0" }}>{hero.name}</h3>
            <p className="muted">{hero.title}</p>
            <p className="star">{"★".repeat(hero.stars)}{"☆".repeat(6 - hero.stars)}</p>
            <p>Lv {hero.level} · Power {hero.power}{view.armyHeroId === hero.id ? " · Commands" : ""}</p>
          </button>
        ))}
      </div>
      {live ? (
        <Modal title={live.name} onClose={() => setPicked(null)}>
          <p className={`kicker rarity-${live.rarity}`}>{RARITY_LABEL[live.rarity]} · {ROLE_LABEL[live.role]} · {live.origin}</p>
          <p>{live.story}</p>
          <p className="star">{"★".repeat(live.stars)}{"☆".repeat(6 - live.stars)} · Level {live.level}/{cap} · Power {live.power}</p>
          <p>Atk {live.atk} · Def {live.def} · Hp {live.hp} · Army {live.armyBoost}%</p>
          <p><strong>{live.ability.name}</strong> · {live.ability.type} · {abilityText(live.ability.name, live.ability.description)}</p>
          <p className="muted">Damage {live.ability.damage} · every {live.ability.cooldownSec}s{live.ability.bonus ? ` · bonus ${live.ability.bonus}` : ""}</p>
          {live.prompt ? <p className="muted">Your wish: {live.prompt}</p> : null}
          <div className="row">
            <button className="btn" type="button" disabled={game.busy || view.armyHeroId === live.id} onClick={() => void game.act("assign", { heroId: live.id })}>
              {view.armyHeroId === live.id ? "Commands the army" : "Give them command"}
            </button>
            {view.armyHeroId === live.id ? (
              <button className="btn-ghost" type="button" disabled={game.busy} onClick={() => void game.act("assign", { heroId: "" })}>Stand them down</button>
            ) : null}
          </div>
          {live.level < cap ? (
            <>
              <Costs cost={heroLevelCost(live.level, live.rarity)} have={view.resources} />
              <button className="btn" type="button" disabled={game.busy || !canPay(view.resources, heroLevelCost(live.level, live.rarity))} onClick={() => void game.act("levelHero", { heroId: live.id })}>
                Level up
              </button>
            </>
          ) : <p className="muted">The hero hall must grow before they can learn more.</p>}
          {live.stars < 6 ? (
            <>
              <p className="muted">Star {live.stars + 1} requires level {levelRequiredForStar(live.stars + 1)}.</p>
              <Costs cost={heroAscendCost(live.stars, live.rarity)} have={view.resources} />
              <button
                className="btn-ghost"
                type="button"
                disabled={game.busy || live.level < levelRequiredForStar(live.stars + 1) || !canPay(view.resources, heroAscendCost(live.stars, live.rarity))}
                onClick={() => void game.act("ascendHero", { heroId: live.id })}
              >
                Ascend a star
              </button>
            </>
          ) : null}
        </Modal>
      ) : null}
      {reveal && reveal[0] ? (
        <SummonReveal
          hero={reveal[0]}
          onDone={() => setReveal(reveal.slice(1).length ? reveal.slice(1) : null)}
        />
      ) : null}
    </div>
  );
}
