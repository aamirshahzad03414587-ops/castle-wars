import { RARITY_LABEL, ROLE_LABEL, type HeroRecord } from "@castle-wars/shared";

export function SummonReveal({ hero, onDone }: { hero: HeroRecord; onDone: () => void }) {
  return (
    <button className="summon-screen" type="button" onClick={onDone}>
      <div className="summon-altar" />
      <div className={`summon-card rarity-${hero.rarity}`}>
        <img src={`/art/portrait-${hero.rarity}.webp`} alt="" />
        <p className="kicker">{RARITY_LABEL[hero.rarity]} · {ROLE_LABEL[hero.role]}</p>
        <h2>{hero.name}</h2>
        <p>{hero.title}</p>
        <p>Power {hero.power}</p>
        <p>{hero.ability.name}</p>
        <p className="muted">Tap to continue</p>
      </div>
    </button>
  );
}
