import type { BattleState, TroopId } from "@castle-wars/shared";
import { Application, Container, Graphics, Sprite, type Texture } from "pixi.js";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { unitFrameUrl } from "./cosmetics";
import { artTexture, coverScale } from "./plate";

export interface BattleHandle {
  sync: (state: BattleState, time: number) => void;
}

const FRAMES = ["idle", "walk", "attack", "die"] as const;
const KINDS = ["swordsman", "archer", "knight"] as const;

interface Unit {
  sprite: Sprite;
  id: string;
  frame: string;
  dying: number;
}

function kindOf(id: TroopId): (typeof KINDS)[number] {
  if (id === "archer" || id === "knight" || id === "swordsman") return id;
  return "knight";
}

export const BattleStage = forwardRef<BattleHandle>(function BattleStage(_, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const unitsRef = useRef<Unit[]>([]);
  const appRef = useRef<Application | null>(null);
  const fieldRef = useRef<Container | null>(null);
  const backdropRef = useRef<Sprite | null>(null);
  const fxRef = useRef<Graphics | null>(null);
  const dustRef = useRef<Graphics | null>(null);
  const cracksRef = useRef<Graphics | null>(null);
  const wallArtRef = useRef<Sprite | null>(null);
  const texturesRef = useRef<Record<string, Texture>>({});

  useImperativeHandle(ref, () => ({
    sync(state: BattleState, time: number) {
      const app = appRef.current;
      const field = fieldRef.current;
      const fx = fxRef.current;
      const dust = dustRef.current;
      const cracks = cracksRef.current;
      const backdrop = backdropRef.current;
      const wallArt = wallArtRef.current;
      if (!app || !field || !fx || !dust || !cracks || !backdrop) return;
      const width = app.screen.width;
      const height = app.screen.height;
      const scale = coverScale(backdrop.texture.width, backdrop.texture.height, width, height) * 1.06;
      backdrop.scale.set(scale);
      backdrop.position.set(width / 2, height / 2);
      const ground = height * 0.72;
      const target = Math.max(150, Math.min(240, height * 0.34));
      const damage = state.wallMax > 0 ? 1 - Math.max(0, state.wallHp) / state.wallMax : 0;
      cracks.clear();
      if (damage > 0.04) {
        cracks.rect(width * 0.62, height * 0.18, width * 0.4, height * 0.7);
        cracks.fill({ color: 0x1a100c, alpha: Math.min(0.55, damage * 0.5) });
        cracks.moveTo(width * 0.78, height * 0.28);
        cracks.lineTo(width * 0.74, height * 0.48);
        cracks.lineTo(width * 0.82, height * 0.7);
        cracks.stroke({ width: 3, color: 0x3a2a22, alpha: damage });
      }

      const living = new Set<string>();
      dust.clear();
      for (const squad of state.squads) {
        const count = squad.alive ? Math.max(1, Math.min(4, Math.ceil(squad.initialCount / 8))) : 1;
        for (let i = 0; i < count; i++) {
          const key = `${squad.id}-${i}`;
          living.add(key);
          let unit = unitsRef.current.find((item) => item.id === key);
          if (!unit) {
            const sprite = new Sprite(texturesRef.current[`${kindOf(squad.troopId)}-t1-walk`]);
            sprite.anchor.set(0.5, 1);
            field.addChild(sprite);
            unit = { sprite, id: key, frame: "", dying: 0 };
            unitsRef.current.push(unit);
          }
          const step = Math.floor(time / 170) % 2;
          const frame = !squad.alive || unit.dying > 0 ? "die" : squad.cooldownLeft === 0 ? "attack" : step ? "walk" : "idle";
          const kind = kindOf(squad.troopId);
          const tier = Math.min(5, Math.max(1, squad.tier));
          let tex = texturesRef.current[`${kind}-t${tier}-${frame}`];
          for (let lower = tier - 1; !tex && lower >= 1; lower--) tex = texturesRef.current[`${kind}-t${lower}-${frame}`];
          const pose = `${tier}-${frame}`;
          if (tex && unit.frame !== pose) {
            unit.sprite.texture = tex;
            unit.frame = pose;
          }
          unit.sprite.tint = squad.side === "defender" ? 0xf0a090 : squad.troopId === "ram" ? 0xb08968 : 0xffffff;
          const s = target / Math.max(1, unit.sprite.texture.height);
          unit.sprite.scale.set(squad.side === "defender" ? -s : s, s);
          const along = squad.side === "attacker" ? 0.1 + (squad.x / 100) * 0.4 : 0.62 + Math.max(0, squad.x - 70) / 80 * 0.2;
          const x = width * along + (squad.side === "attacker" ? i : -i) * target * 0.48;
          const y = ground + (squad.lane - 1) * target * 0.16 + (squad.alive ? Math.sin(time / 140 + i) * 3 : 0);
          unit.sprite.position.set(x, y);
          if (!squad.alive) {
            unit.dying += 1;
            unit.sprite.alpha = Math.max(0, 1 - unit.dying / 36);
            unit.sprite.rotation = Math.min(0.8, unit.dying * 0.04);
          } else {
            unit.sprite.alpha = 1;
            unit.sprite.rotation = 0;
          }
          if (frame === "attack") {
            dust.circle(x, y - 4, 8 + (time % 180) / 30);
            dust.fill({ color: 0xd9c7a2, alpha: 0.35 });
            if (squad.troopId === "archer") {
              const dir = squad.side === "attacker" ? 1 : -1;
              dust.moveTo(x, y - target * 0.62);
              dust.lineTo(x + dir * target * 0.9, y - target * 0.78);
              dust.stroke({ width: 2, color: 0xf6e6c8, alpha: 0.9 });
            }
          }
        }
      }
      for (const unit of unitsRef.current) {
        if (!living.has(unit.id)) unit.sprite.visible = false;
      }

      if (wallArt) {
        const standing = state.wallMax > 0 && state.wallHp > 0;
        wallArt.visible = standing;
        if (standing) {
          const h = height * 0.62;
          const s = h / Math.max(1, wallArt.texture.height);
          wallArt.scale.set(s);
          wallArt.position.set(width * 0.84, height * 0.86);
          wallArt.alpha = Math.max(0.2, 1 - damage * 0.8);
          wallArt.rotation = damage * 0.22;
          wallArt.scale.y = s * (1 - damage * 0.35);
        }
      }
      const burst = state.events.at(-1);
      const shaking = burst && (burst.kind === "ability" || burst.kind === "breach") && time % 520 < 260;
      field.position.x = shaking ? Math.sin(time / 18) * 7 : 0;
      fx.clear();
      if (shaking) {
        fx.circle(width * 0.55, ground - target, 28 + (time % 220) / 4);
        fx.stroke({ width: 4, color: burst?.kind === "breach" ? 0xffd27a : 0xf0d7a4, alpha: 0.7 });
      }
    },
  }));

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let dead = false;
    const app = new Application();
    let started = false;
    let observer: ResizeObserver | undefined;
    void app
      .init({
        width: Math.max(320, host.clientWidth),
        height: Math.max(480, host.clientHeight),
        background: "#1a3320",
        antialias: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
        preference: "webgl",
      })
      .then(async () => {
        if (dead) {
          app.destroy(true, { children: true });
          return;
        }
        const backdropTex = await artTexture("/art/battle-backdrop.webp");
        const table: Record<string, Texture> = {};
        await Promise.all(
          KINDS.flatMap((kind) =>
            FRAMES.flatMap((frame) =>
              [1, 2, 3, 4, 5].map(async (tier) => {
                const url = unitFrameUrl(null, kind, tier, frame);
                try {
                  table[`${kind}-t${tier}-${frame}`] = await artTexture(url);
                } catch {
                  /* fall back to a lower tier */
                }
              }),
            ),
          ),
        );
        let wallTex: Texture | null = null;
        try {
          wallTex = await artTexture("/art/buildings/walls-t2.webp");
        } catch {
          wallTex = null;
        }
        if (dead) {
          app.destroy(true, { children: true });
          return;
        }
        started = true;
        host.appendChild(app.canvas);
        app.canvas.style.touchAction = "none";
        const field = new Container();
        const backdrop = new Sprite(backdropTex);
        backdrop.anchor.set(0.5);
        const dust = new Graphics();
        const cracks = new Graphics();
        const fx = new Graphics();
        const wallArt = wallTex ? new Sprite(wallTex) : null;
        if (wallArt) {
          wallArt.anchor.set(0.5, 1);
          wallArt.eventMode = "none";
        }
        field.addChild(backdrop, cracks, dust, fx);
        if (wallArt) field.addChild(wallArt);
        wallArtRef.current = wallArt;
        app.stage.addChild(field);
        texturesRef.current = table;
        fieldRef.current = field;
        backdropRef.current = backdrop;
        dustRef.current = dust;
        cracksRef.current = cracks;
        fxRef.current = fx;
        appRef.current = app;
        observer = new ResizeObserver(() => {
          app.renderer.resize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));
        });
        observer.observe(host);
      });
    return () => {
      dead = true;
      observer?.disconnect();
      unitsRef.current = [];
      appRef.current = null;
      fieldRef.current = null;
      backdropRef.current = null;
      fxRef.current = null;
      dustRef.current = null;
      cracksRef.current = null;
      wallArtRef.current = null;
      if (started) app.destroy(true, { children: true });
    };
  }, []);

  return <div className="stage-host" ref={hostRef} />;
});
