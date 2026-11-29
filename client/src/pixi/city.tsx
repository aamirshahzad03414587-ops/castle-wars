import { BUILDINGS, type BuildingId, type PrivateState } from "@castle-wars/shared";
import { Application, Container, Graphics, Rectangle, Sprite, Text, type Texture } from "pixi.js";
import { useEffect, useRef } from "react";
import { artTexture, clampPlate, coverScale } from "./plate";
import { cityPlate } from "./cosmetics";
import { stageArt } from "./tiers";

interface Zone {
  id: BuildingId;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Hit boxes in the approved town painting, as fractions of the image. */
const ZONES: Zone[] = [
  { id: "quarry", x: 0.0, y: 0.02, w: 0.16, h: 0.16 },
  { id: "archeryRange", x: 0.16, y: 0.22, w: 0.14, h: 0.14 },
  { id: "keep", x: 0.31, y: 0.03, w: 0.38, h: 0.34 },
  { id: "lumberMill", x: 0.78, y: 0.24, w: 0.2, h: 0.22 },
  { id: "farm", x: 0.05, y: 0.4, w: 0.26, h: 0.22 },
  { id: "goldMine", x: 0.62, y: 0.4, w: 0.18, h: 0.2 },
  { id: "stables", x: 0.18, y: 0.68, w: 0.16, h: 0.14 },
  { id: "shrine", x: 0.56, y: 0.6, w: 0.16, h: 0.18 },
  { id: "barracks", x: 0.76, y: 0.64, w: 0.2, h: 0.18 },
  { id: "walls", x: 0.44, y: 0.3, w: 0.13, h: 0.1 },
];

function clock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function CityStage({
  player,
  now,
  selected,
  onPick,
}: {
  player: PrivateState;
  now: number;
  selected: BuildingId | null;
  onPick: (id: BuildingId) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const dataRef = useRef({ player, now, selected, onPick });
  dataRef.current = { player, now, selected, onPick };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let dead = false;
    const app = new Application();
    let cleanup = () => {};
    let started = false;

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
        const texture = await artTexture(cityPlate(dataRef.current.player.cosmetics?.castleSkinId));
        if (dead) {
          app.destroy(true, { children: true });
          return;
        }
        started = true;
        host.appendChild(app.canvas);
        app.canvas.style.touchAction = "none";

        const texW = texture.width;
        const texH = texture.height;
        const world = new Container();
        app.stage.addChild(world);
        const plate = new Sprite(texture);
        world.addChild(plate);

        let zoom = 1;
        let dragged = 0;
        const layout = () => {
          const scale = coverScale(texW, texH, app.screen.width, app.screen.height) * zoom;
          world.scale.set(scale);
          const next = clampPlate(world.x, world.y, scale, texW, texH, app.screen.width, app.screen.height);
          world.position.set(next.x, next.y);
        };
        const center = () => {
          const scale = coverScale(texW, texH, app.screen.width, app.screen.height) * zoom;
          world.scale.set(scale);
          world.position.set((app.screen.width - texW * scale) / 2, (app.screen.height - texH * scale) / 2);
          layout();
        };

        const marks = ZONES.map((zone) => {
          const node = new Container();
          node.position.set(zone.x * texW, zone.y * texH);
          node.eventMode = "static";
          node.cursor = "pointer";
          node.hitArea = new Rectangle(0, 0, zone.w * texW, zone.h * texH);
          node.on("pointertap", () => {
            if (dragged > 12) return;
            dataRef.current.onPick(zone.id);
          });
          const ring = new Graphics();
          const foot = new Graphics();
          const pip = new Container();
          pip.position.set((zone.w * texW) / 2, (zone.h * texH) / 2);
          const badge = new Graphics();
          const number = new Text({
            text: "1",
            resolution: Math.min(window.devicePixelRatio || 1, 2),
            style: { fill: "#2a1c12", fontSize: 16, fontFamily: "Outfit, sans-serif", fontWeight: "700" },
          });
          number.anchor.set(0.5, 0.5);
          const name = new Text({
            text: BUILDINGS[zone.id].name,
            resolution: Math.min(window.devicePixelRatio || 1, 2),
            style: { fill: "#2a1c12", fontSize: 18, fontFamily: "Cinzel, Georgia, serif", fontWeight: "700" },
          });
          name.anchor.set(0.5, 1);
          const nameBack = new Graphics();
          pip.addChild(nameBack, name, badge, number);
          node.zIndex = 40;
          node.addChild(ring, foot, pip);
          world.addChild(node);
          return { zone, ring, foot, pip, badge, number, name, nameBack };
        });

        const grown = new Map<BuildingId, Sprite>();
        const grownTex = new Map<string, Texture>();
        const wanted = new Set<string>();
        for (const zone of ZONES) {
          for (const level of [1, 5, 9, 10, 15, 17, 20, 25]) {
            const url = stageArt(zone.id, level);
            if (url) wanted.add(url);
          }
          const sprite = new Sprite();
          sprite.anchor.set(0.5, 0.72);
          sprite.eventMode = "none";
          sprite.visible = false;
          sprite.zIndex = 30;
          sprite.position.set((zone.x + zone.w / 2) * texW, (zone.y + zone.h * 0.55) * texH);
          world.addChild(sprite);
          grown.set(zone.id, sprite);
        }
        world.sortableChildren = true;
        const loaded: string[] = [];
        const failed: string[] = [];
        await Promise.all(
          [...wanted].map(async (url) => {
            try {
              grownTex.set(url, await artTexture(url));
              loaded.push(url);
            } catch (error) {
              failed.push(`${url} ${error instanceof Error ? error.message : "fail"}`);
            }
          }),
        );
        host.dataset.grown = `${loaded.length}`;

        const birds = [0, 1, 2].map((i) => {
          const g = new Graphics();
          g.poly([0, 2, 14, 0, 0, 8, 5, 5]).fill({ color: 0x1c140e, alpha: 0.8 });
          world.addChild(g);
          return { g, x: i * texW * 0.3, y: texH * (0.08 + i * 0.04), speed: 40 + i * 18 };
        });
        const smoke = [0, 1, 2, 3].map(() => {
          const g = new Graphics();
          world.addChild(g);
          return { g, life: 0, x: 0, y: 0 };
        });

        const observer = new ResizeObserver(() => {
          app.renderer.resize(Math.max(1, host.clientWidth), Math.max(1, host.clientHeight));
          center();
        });
        observer.observe(host);
        center();

        let dragging = false;
        let lastX = 0;
        let lastY = 0;
        const pointers = new Map<number, { x: number; y: number }>();
        const zoomAt = (sx: number, sy: number, next: number) => {
          const old = world.scale.x;
          const wx = (sx - world.x) / old;
          const wy = (sy - world.y) / old;
          zoom = Math.max(1, Math.min(2.6, next));
          const scale = coverScale(texW, texH, app.screen.width, app.screen.height) * zoom;
          world.scale.set(scale);
          const placed = clampPlate(sx - wx * scale, sy - wy * scale, scale, texW, texH, app.screen.width, app.screen.height);
          world.position.set(placed.x, placed.y);
        };
        const local = (event: PointerEvent) => {
          const rect = app.canvas.getBoundingClientRect();
          return { x: event.clientX - rect.left, y: event.clientY - rect.top };
        };
        const down = (event: PointerEvent) => {
          pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
          dragging = true;
          dragged = 0;
          lastX = event.clientX;
          lastY = event.clientY;
        };
        const move = (event: PointerEvent) => {
          if (!pointers.has(event.pointerId)) return;
          pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
          const pts = [...pointers.values()];
          if (pts.length >= 2 && pts[0] && pts[1]) {
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            const prev = Number(app.canvas.dataset.pinch || dist);
            const mid = local({ clientX: (pts[0].x + pts[1].x) / 2, clientY: (pts[0].y + pts[1].y) / 2 } as PointerEvent);
            if (prev > 0) zoomAt(mid.x, mid.y, zoom * (dist / prev));
            app.canvas.dataset.pinch = String(dist);
            dragged = 40;
            return;
          }
          if (!dragging) return;
          const dx = event.clientX - lastX;
          const dy = event.clientY - lastY;
          dragged += Math.abs(dx) + Math.abs(dy);
          const scale = world.scale.x;
          const placed = clampPlate(world.x + dx, world.y + dy, scale, texW, texH, app.screen.width, app.screen.height);
          world.position.set(placed.x, placed.y);
          lastX = event.clientX;
          lastY = event.clientY;
        };
        const up = (event: PointerEvent) => {
          pointers.delete(event.pointerId);
          if (pointers.size < 2) delete app.canvas.dataset.pinch;
          if (pointers.size === 0) dragging = false;
        };
        const wheel = (event: WheelEvent) => {
          event.preventDefault();
          const point = local(event as unknown as PointerEvent);
          zoomAt(point.x, point.y, zoom * (event.deltaY > 0 ? 0.92 : 1.08));
        };
        app.canvas.addEventListener("pointerdown", down);
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        app.canvas.addEventListener("wheel", wheel, { passive: false });

        app.ticker.add((ticker) => {
          const { player: live, now: clockNow, selected: pick } = dataRef.current;
          const t = ticker.lastTime;
          for (const mark of marks) {
            const { zone } = mark;
            const level = live.buildings[zone.id].level;
            const model = grown.get(zone.id);
            const art = stageArt(zone.id, level);
            const tex = art ? grownTex.get(art) : undefined;
            if (model) {
              if (tex) {
                model.texture = tex;
                const span = zone.w * texW * (zone.id === "keep" ? 1.05 : 1.15);
                model.scale.set(span / tex.width);
                model.visible = true;
              } else model.visible = false;
            }
            const finish = live.buildings[zone.id].upgradeFinishAt;
            const busy = finish != null && finish > clockNow;
            const raised = level >= 8 ? 0xffc14d : level >= 2 ? 0xd5dde8 : 0xe6c15a;
            const w = zone.w * texW;
            const h = zone.h * texH;
            const hot = pick === zone.id;
            mark.ring.clear();
            if (hot) {
              mark.ring.roundRect(4, 4, w - 8, h - 8, 18);
              mark.ring.stroke({ width: 6, color: 0xf0d7a4, alpha: 0.95 });
            }
            const pulse = zone.id === "keep" && !pick ? 1 + Math.sin(t / 280) * 0.06 : 1;
            const inv = 1 / Math.max(0.2, world.scale.x);
            mark.pip.scale.set(inv * pulse);
            mark.badge.clear();
            if (busy && finish) {
              mark.badge.roundRect(-32, -16, 64, 32, 12);
              mark.badge.fill({ color: 0xf6e6c8 });
              mark.badge.roundRect(-32, -16, 64, 32, 12);
              mark.badge.stroke({ width: 2, color: 0x2a1c12 });
              mark.number.text = clock(finish - clockNow);
              mark.number.style.fontSize = 14;
            } else {
              const badgeR = hot ? 20 : 16;
              mark.badge.circle(0, 0, badgeR);
              mark.badge.fill({ color: raised });
              mark.badge.circle(0, 0, badgeR);
              mark.badge.stroke({ width: 2, color: 0x2a1c12 });
              mark.number.text = String(level);
              mark.number.style.fontSize = 16;
            }
            mark.name.visible = hot;
            mark.nameBack.visible = hot;
            if (hot) {
              mark.name.position.set(0, -22);
              const pad = 8;
              mark.nameBack.clear();
              mark.nameBack.roundRect(-mark.name.width / 2 - pad, -22 - mark.name.height - 4, mark.name.width + pad * 2, mark.name.height + 8, 8);
              mark.nameBack.fill({ color: 0xf6e6c8 });
            }
          }
          for (const bird of birds) {
            bird.x += (bird.speed * ticker.deltaMS) / 1000;
            if (bird.x > texW + 40) bird.x = -40;
            bird.g.position.set(bird.x, bird.y + Math.sin(t / 400 + bird.speed) * 12);
          }
          const idle = smoke.find((puff) => puff.life <= 0);
          if (idle && Math.random() < 0.03) {
            idle.life = 1;
            idle.x = texW * 0.9;
            idle.y = texH * 0.32;
          }
          for (const puff of smoke) {
            if (puff.life <= 0) {
              puff.g.visible = false;
              continue;
            }
            puff.life -= 0.008;
            puff.y -= 0.7;
            puff.g.visible = true;
            puff.g.clear();
            puff.g.circle(puff.x, puff.y, 10 + (1 - puff.life) * 16);
            puff.g.fill({ color: 0xf4efe6, alpha: Math.max(0, puff.life) * 0.35 });
          }
        });

        cleanup = () => {
          observer.disconnect();
          app.canvas.removeEventListener("pointerdown", down);
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          app.canvas.removeEventListener("wheel", wheel);
        };
      });

    return () => {
      dead = true;
      cleanup();
      if (started) app.destroy(true, { children: true });
    };
  }, []);

  return <div className="stage-host" ref={hostRef} />;
}
