import type { PrivateState, PublicPlayer } from "@castle-wars/shared";
import { Application, Container, Graphics, Rectangle, Sprite, Text } from "pixi.js";
import { useEffect, useRef } from "react";
import { artTexture, clampPlate, coverScale } from "./plate";

const SPOTS = [
  { x: 0.5, y: 0.42 },
  { x: 0.28, y: 0.26 },
  { x: 0.49, y: 0.16 },
  { x: 0.71, y: 0.31 },
  { x: 0.74, y: 0.56 },
  { x: 0.6, y: 0.74 },
];

export function RealmStage({
  me,
  castles,
  focusId,
  marching,
  onCastle,
}: {
  me: PrivateState;
  castles: PublicPlayer[];
  focusId: string | null;
  marching: { from: string; to: string } | null;
  onCastle: (castle: PublicPlayer) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const dataRef = useRef({ me, castles, focusId, marching, onCastle });
  dataRef.current = { me, castles, focusId, marching, onCastle };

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
        background: "#1a3324",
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
        const [mapTex, walkTex, idleTex] = await Promise.all([
          artTexture("/art/realm-map.webp"),
          artTexture("/art/units/swordsman-walk.webp"),
          artTexture("/art/units/swordsman-idle.webp"),
        ]);
        if (dead) {
          app.destroy(true, { children: true });
          return;
        }
        started = true;
        host.appendChild(app.canvas);
        app.canvas.style.touchAction = "none";
        const texW = mapTex.width;
        const texH = mapTex.height;
        const world = new Container();
        app.stage.addChild(world);
        world.addChild(new Sprite(mapTex));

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

        interface Node {
          id: string;
          root: Container;
          ring: Graphics;
          shield: Graphics;
          label: Text;
        }
        const nodes: Node[] = [];
        const spotOf = new Map<string, { x: number; y: number }>();
        const asPublic = (self: PrivateState): PublicPlayer => ({
          uid: self.uid,
          stateId: self.stateId,
          displayName: self.displayName,
          isBot: false,
          trophies: self.trophies,
          power: 0,
          keepLevel: self.buildings.keep.level,
          wallLevel: self.buildings.walls.level,
          lootBand: "meager",
          castleSkinId: self.cosmetics?.castleSkinId ?? null,
          updatedAt: self.lastActionAt,
        });
        const ensure = () => {
          const { me: self, castles: list, focusId: focus } = dataRef.current;
          const mine = list.find((item) => item.uid === self.uid) ?? asPublic(self);
          const others = list.filter((item) => item.uid !== self.uid);
          const shown = [mine, ...others].slice(0, SPOTS.length);
          const ids = new Set(shown.map((item) => item.uid));
          for (const node of nodes) node.root.visible = ids.has(node.id);
          shown.forEach((castle, index) => {
            const spot = SPOTS[index % SPOTS.length] ?? SPOTS[0]!;
            spotOf.set(castle.uid, spot);
            let node = nodes.find((item) => item.id === castle.uid);
            if (!node) {
              const root = new Container();
              root.eventMode = "static";
              root.cursor = "pointer";
              const hit = Math.max(120, texW * 0.08);
              root.hitArea = new Rectangle(-hit, -hit * 1.3, hit * 2, hit * 1.6);
              const bound = castle.uid;
              root.on("pointertap", () => {
                if (dragged > 12) return;
                const found = dataRef.current.castles.find((item) => item.uid === bound);
                if (found) dataRef.current.onCastle(found);
                else if (bound === dataRef.current.me.uid) dataRef.current.onCastle(asPublic(dataRef.current.me));
              });
              const ring = new Graphics();
              const shield = new Graphics();
              const label = new Text({
                text: "",
                resolution: Math.min(window.devicePixelRatio || 1, 2),
                style: {
                  fill: "#f6e6c8",
                  fontSize: 22,
                  fontFamily: "Cinzel, Georgia, serif",
                  fontWeight: "700",
                  stroke: { color: "#1a120c", width: 5 },
                },
              });
              label.anchor.set(0.5, 1);
              root.addChild(ring, shield, label);
              world.addChild(root);
              node = { id: castle.uid, root, ring, shield, label };
              nodes.push(node);
            }
            node.root.position.set(spot.x * texW, spot.y * texH);
            const inv = 1 / Math.max(0.2, world.scale.x);
            const mineHere = castle.uid === self.uid;
            const hot = castle.uid === focus || mineHere;
            node.ring.clear();
            node.ring.circle(0, 0, (mineHere ? 11 : 8) * inv);
            node.ring.fill({ color: mineHere ? 0xf6e6c8 : 0xe6c15a });
            node.ring.circle(0, 0, (mineHere ? 11 : 8) * inv);
            node.ring.stroke({ width: 2 * inv, color: 0x2a1c12 });
            node.shield.clear();
            node.label.scale.set(inv);
            node.label.text = mineHere ? "You" : hot && !mineHere ? castle.displayName : "";
            node.label.visible = node.label.text.length > 0;
            node.label.position.set(0, -40 * inv);
          });
        };

        const army = new Container();
        for (let i = 0; i < 3; i++) {
          const man = new Sprite(walkTex);
          man.anchor.set(0.5, 1);
          const s = (texH * 0.055) / walkTex.height;
          man.scale.set(s);
          man.position.set(i * texW * 0.02, 0);
          army.addChild(man);
        }
        army.visible = false;
        world.addChild(army);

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
          zoom = Math.max(1, Math.min(2.4, next));
          const scale = coverScale(texW, texH, app.screen.width, app.screen.height) * zoom;
          world.scale.set(scale);
          const placed = clampPlate(sx - wx * scale, sy - wy * scale, scale, texW, texH, app.screen.width, app.screen.height);
          world.position.set(placed.x, placed.y);
        };
        const point = (clientX: number, clientY: number) => {
          const rect = app.canvas.getBoundingClientRect();
          return { x: clientX - rect.left, y: clientY - rect.top };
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
            const mid = point((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
            if (prev > 0) zoomAt(mid.x, mid.y, zoom * (dist / prev));
            app.canvas.dataset.pinch = String(dist);
            dragged = 40;
            return;
          }
          if (!dragging) return;
          const dx = event.clientX - lastX;
          const dy = event.clientY - lastY;
          dragged += Math.abs(dx) + Math.abs(dy);
          const placed = clampPlate(world.x + dx, world.y + dy, world.scale.x, texW, texH, app.screen.width, app.screen.height);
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
          const at = point(event.clientX, event.clientY);
          zoomAt(at.x, at.y, zoom * (event.deltaY > 0 ? 0.92 : 1.08));
        };
        app.canvas.addEventListener("pointerdown", down);
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
        app.canvas.addEventListener("wheel", wheel, { passive: false });

        let marchT = 0;
        app.ticker.add((ticker) => {
          ensure();
          const march = dataRef.current.marching;
          if (!march) {
            army.visible = false;
            marchT = 0;
            return;
          }
          const from = spotOf.get(march.from) ?? SPOTS[0]!;
          const to = spotOf.get(march.to) ?? SPOTS[1]!;
          army.visible = true;
          marchT = Math.min(1, marchT + ticker.deltaMS / 2200);
          army.position.set(
            (from.x + (to.x - from.x) * marchT) * texW,
            (from.y + (to.y - from.y) * marchT) * texH,
          );
          const stepping = Math.floor(ticker.lastTime / 160) % 2 === 0 ? walkTex : idleTex;
          army.children.forEach((child, i) => {
            if (child instanceof Sprite) child.texture = stepping;
            child.y = Math.sin(ticker.lastTime / 120 + i) * 6;
          });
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
