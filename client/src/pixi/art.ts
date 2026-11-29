import { Texture } from "pixi.js";
import type { BuildingId, TroopId } from "@castle-wars/shared";

const cache = new Map<string, Texture>();

function canvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) throw new Error("canvas");
  return { c, g };
}

function texOf(key: string, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number): Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const { c, g } = canvas(w, h);
  draw(g, w, h);
  const texture = Texture.from(c);
  cache.set(key, texture);
  return texture;
}

/** Isometric prism. (cx, groundY) is the front corner where the two walls meet the grass. */
function prism(
  g: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  hw: number,
  hd: number,
  ht: number,
  top: string,
  left: string,
  right: string,
) {
  const cy = groundY - hd - ht;
  g.fillStyle = top;
  g.beginPath();
  g.moveTo(cx, cy - hd);
  g.lineTo(cx + hw, cy);
  g.lineTo(cx, cy + hd);
  g.lineTo(cx - hw, cy);
  g.closePath();
  g.fill();
  g.fillStyle = left;
  g.beginPath();
  g.moveTo(cx - hw, cy);
  g.lineTo(cx, cy + hd);
  g.lineTo(cx, cy + hd + ht);
  g.lineTo(cx - hw, cy + ht);
  g.closePath();
  g.fill();
  g.fillStyle = right;
  g.beginPath();
  g.moveTo(cx + hw, cy);
  g.lineTo(cx, cy + hd);
  g.lineTo(cx, cy + hd + ht);
  g.lineTo(cx + hw, cy + ht);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(30,18,10,0.35)";
  g.lineWidth = 1;
  g.stroke();
}

function windows(g: CanvasRenderingContext2D, cx: number, groundY: number, hw: number, hd: number, ht: number, n: number) {
  const cy = groundY - hd - ht;
  g.fillStyle = "#f2d48a";
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / (n + 1);
    const x = cx + hw * 0.25;
    const y = cy + hd * 0.35 + ht * t * 0.7;
    g.fillRect(x, y, 5, 7);
  }
}

function flag(g: CanvasRenderingContext2D, x: number, y: number, color: string) {
  g.strokeStyle = "#3a2a1c";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - 28);
  g.stroke();
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - 28);
  g.lineTo(x + 16, y - 22);
  g.lineTo(x, y - 16);
  g.closePath();
  g.fill();
}

export function levelBand(level: number): number {
  if (level >= 12) return 4;
  if (level >= 8) return 3;
  if (level >= 5) return 2;
  if (level >= 3) return 1;
  return 0;
}

export function buildingTexture(id: BuildingId, level: number): Texture {
  const band = levelBand(Math.max(1, level));
  return texOf(`b-${id}-${band}`, (g, w, h) => {
    const cx = w / 2;
    const ground = h - 18;
    const lift = band * 10;
    if (id === "keep") {
      prism(g, cx, ground, 46, 24, 54 + lift, "#d9d0c2", "#8a8174", "#5e574e");
      prism(g, cx, ground - 40 - lift, 28, 14, 36 + lift, "#efe6d4", "#a39a8c", "#6e675e");
      windows(g, cx, ground, 46, 24, 54 + lift, 2 + band);
      flag(g, cx, ground - 78 - lift * 2, "#9c2e2a");
      if (band >= 2) {
        prism(g, cx - 34, ground, 16, 10, 40 + band * 4, "#cfc6b6", "#7d7568", "#524c45");
        flag(g, cx - 34, ground - 52, "#e6c15a");
      }
      if (band >= 3) {
        prism(g, cx + 36, ground, 16, 10, 48, "#cfc6b6", "#7d7568", "#524c45");
      }
    } else if (id === "walls") {
      prism(g, cx, ground, 58, 18, 28 + band * 6, "#c8bfb0", "#7b7368", "#4e4942");
      g.fillStyle = "#efe6d6";
      for (let i = -2; i <= 2; i++) g.fillRect(cx + i * 16 - 4, ground - 46 - band * 6, 8, 10);
      g.fillStyle = "#2a2118";
      g.fillRect(cx - 8, ground - 22, 16, 20);
      if (band >= 2) prism(g, cx, ground - 20, 40, 12, 16, "#b7c0a4", "#6d7560", "#454a3c");
    } else if (id === "barracks") {
      prism(g, cx, ground, 52, 22, 26 + band * 4, "#a33b32", "#6a3a28", "#4a2818");
      prism(g, cx, ground - 8, 40, 16, 18, "#c4a15a", "#7a5a32", "#543c22");
      windows(g, cx, ground, 52, 22, 26, 3);
      g.fillStyle = "#d7dde6";
      g.beginPath();
      g.moveTo(cx - 20, ground - 20);
      g.lineTo(cx - 8, ground - 36);
      g.lineTo(cx + 4, ground - 20);
      g.fill();
    } else if (id === "goldMine") {
      prism(g, cx - 8, ground, 40, 20, 18, "#8d8478", "#5c564e", "#3e3934");
      g.fillStyle = "#1c1814";
      g.beginPath();
      g.moveTo(cx - 18, ground - 16);
      g.lineTo(cx, ground - 36);
      g.lineTo(cx + 18, ground - 16);
      g.fill();
      g.fillStyle = "#e6c15a";
      g.beginPath();
      g.arc(cx + 22, ground - 10, 8 + band, 0, Math.PI * 2);
      g.fill();
      if (band >= 2) prism(g, cx + 24, ground, 14, 8, 16, "#6b5340", "#4a3828", "#2e2218");
    } else if (id === "farm") {
      prism(g, cx + 16, ground, 22, 14, 20 + band * 3, "#c4553a", "#f0e2b8", "#d8c898");
      g.fillStyle = band >= 2 ? "#e6c15a" : "#7dba45";
      g.beginPath();
      g.ellipse(cx - 18, ground - 8, 26, 12, -0.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#6b4226";
      g.fillRect(cx - 30, ground - 16, 4, 14);
    } else if (id === "lumberMill") {
      prism(g, cx, ground, 36, 18, 24 + band * 3, "#8d4e2c", "#c4a15a", "#6b4226");
      g.strokeStyle = "#4a3018";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(cx + 28, ground - 16, 12 + band, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.moveTo(cx + 16, ground - 16);
      g.lineTo(cx + 40, ground - 16);
      g.moveTo(cx + 28, ground - 28);
      g.lineTo(cx + 28, ground - 4);
      g.stroke();
    } else if (id === "quarry") {
      g.fillStyle = "#9aa3ad";
      g.beginPath();
      g.moveTo(cx, ground - 40 - band * 4);
      g.lineTo(cx + 36, ground - 8);
      g.lineTo(cx, ground + 6);
      g.lineTo(cx - 36, ground - 8);
      g.closePath();
      g.fill();
      g.fillStyle = "#6e7782";
      g.beginPath();
      g.moveTo(cx - 10, ground - 18);
      g.lineTo(cx + 8, ground - 30);
      g.lineTo(cx + 14, ground - 12);
      g.fill();
      prism(g, cx + 20, ground, 12, 8, 10, "#d7dde4", "#8b949e", "#5c656e");
    } else if (id === "shrine") {
      prism(g, cx, ground, 28, 16, 22 + band * 4, "#f4efe4", "#b7c4d6", "#7e8da3");
      prism(g, cx, ground - 18 - band * 2, 16, 10, 18, "#e7eef8", "#9eb0c8", "#667892");
      g.fillStyle = "#7ec8ff";
      g.globalAlpha = 0.9;
      g.beginPath();
      g.ellipse(cx, ground - 46 - band * 4, 8, 14, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    } else {
      prism(g, cx, ground, 40, 20, 28 + band * 5, "#6d3f86", "#c4a15a", "#4a2860");
      prism(g, cx, ground - 16, 22, 12, 16, "#f0e2b8", "#8d6a3a", "#5c4020");
      flag(g, cx - 10, ground - 40 - band * 4, "#e6c15a");
      flag(g, cx + 12, ground - 36 - band * 3, "#9c2e2a");
      windows(g, cx, ground, 40, 20, 28, 2);
    }
  }, 220, 200);
}

export function scaffoldTexture(): Texture {
  return texOf("scaffold", (g, w, h) => {
    g.strokeStyle = "#8a5a32";
    g.lineWidth = 4;
    g.strokeRect(28, 36, w - 56, h - 56);
    g.beginPath();
    for (let y = 48; y < h - 30; y += 22) {
      g.moveTo(28, y);
      g.lineTo(w - 28, y);
    }
    g.moveTo(40, 36);
    g.lineTo(40, h - 20);
    g.moveTo(w - 40, 36);
    g.lineTo(w - 40, h - 20);
    g.stroke();
  }, 220, 200);
}

export function terrainTexture(kind: "grass" | "forest" | "water" | "hill" | "road"): Texture {
  return texOf(`tile-${kind}`, (g, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const hw = w / 2 - 1;
    const hd = h / 2 - 1;
    const fill =
      kind === "water" ? "#2f7ea8" : kind === "hill" ? "#6d8a4e" : kind === "forest" ? "#2f6b34" : kind === "road" ? "#c4a574" : "#3f8f46";
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(cx, cy - hd);
    g.lineTo(cx + hw, cy);
    g.lineTo(cx, cy + hd);
    g.lineTo(cx - hw, cy);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(20,40,18,0.25)";
    g.stroke();
    if (kind === "grass" || kind === "forest") {
      g.fillStyle = "rgba(255,255,255,0.08)";
      g.fillRect(cx - 8, cy - 4, 10, 3);
    }
    if (kind === "water") {
      g.strokeStyle = "rgba(255,255,255,0.35)";
      g.beginPath();
      g.moveTo(cx - 16, cy);
      g.quadraticCurveTo(cx, cy - 4, cx + 16, cy);
      g.stroke();
    }
  }, 128, 64);
}

export function treeTexture(): Texture {
  return texOf("tree", (g) => {
    g.fillStyle = "#6b4226";
    g.fillRect(14, 28, 6, 16);
    g.fillStyle = "#1f6b32";
    g.beginPath();
    g.arc(17, 22, 14, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#2f8a40";
    g.beginPath();
    g.arc(12, 18, 8, 0, Math.PI * 2);
    g.fill();
  }, 36, 48);
}

export function workerTexture(): Texture {
  return texOf("worker", (g) => {
    g.fillStyle = "#e6c15a";
    g.fillRect(6, 10, 8, 10);
    g.fillStyle = "#f0d8b0";
    g.beginPath();
    g.arc(10, 7, 4, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#3a2414";
    g.beginPath();
    g.moveTo(7, 20);
    g.lineTo(4, 28);
    g.moveTo(13, 20);
    g.lineTo(16, 28);
    g.stroke();
  }, 22, 32);
}

export type UnitFrame = "walk" | "attack" | "die";

export function troopTexture(id: TroopId, frame: UnitFrame, side: "att" | "def"): Texture {
  return texOf(`u-${id}-${frame}-${side}`, (g, w, h) => {
    const skin = "#f0d2b0";
    const cloth = side === "att" ? "#e6c15a" : "#9c2e2a";
    const metal = id === "knight" ? "#d5dbe3" : "#8d8070";
    const lean = frame === "attack" ? 6 : frame === "die" ? 10 : 0;
    g.save();
    g.translate(w / 2, h - 6);
    if (frame === "die") g.rotate(1.1);
    g.translate(lean, 0);
    g.fillStyle = "rgba(0,0,0,0.25)";
    g.beginPath();
    g.ellipse(0, 2, 10, 3, 0, 0, Math.PI * 2);
    g.fill();
    if (id === "ram") {
      g.fillStyle = "#6b4226";
      g.fillRect(-16, -16, 32, 14);
      g.fillStyle = "#3d2a18";
      g.beginPath();
      g.moveTo(-18, -16);
      g.lineTo(0, -30);
      g.lineTo(18, -16);
      g.fill();
      g.restore();
      return;
    }
    const step = frame === "walk" ? 4 : 0;
    g.strokeStyle = "#3a2414";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-3, -8);
    g.lineTo(-6 - step, 2);
    g.moveTo(3, -8);
    g.lineTo(6 + step, 2);
    g.stroke();
    g.fillStyle = cloth;
    g.fillRect(-7, -22, 14, 16);
    g.fillStyle = skin;
    g.beginPath();
    g.arc(0, -28, 6, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = metal;
    g.lineWidth = 3;
    g.beginPath();
    if (id === "archer") {
      g.arc(8, -16, 8, 0.4, 2.4);
    } else {
      g.moveTo(6, -24);
      g.lineTo(16, frame === "attack" ? -4 : 0);
    }
    g.stroke();
    if (id === "knight") {
      g.strokeStyle = "#e6c15a";
      g.strokeRect(-8, -22, 16, 16);
    }
    g.restore();
  }, 64, 64);
}

export function castleMarkerTexture(mine: boolean): Texture {
  return texOf(mine ? "marker-me" : "marker-them", (g, w, h) => {
    prism(g, w / 2, h - 16, 28, 14, mine ? 40 : 30, mine ? "#e6c15a" : "#c8bfb0", mine ? "#a33b32" : "#7b7368", "#4e4942");
    flag(g, w / 2, h - 70, mine ? "#e6c15a" : "#9c2e2a");
  }, 120, 120);
}

export function smokeTexture(): Texture {
  return texOf("smoke", (g) => {
    g.fillStyle = "rgba(230,230,230,0.85)";
    g.beginPath();
    g.arc(10, 10, 8, 0, Math.PI * 2);
    g.fill();
  }, 20, 20);
}

export function bannerTexture(): Texture {
  return texOf("banner", (g, w, h) => {
    g.fillStyle = "#6b2a28";
    g.fillRect(w / 2 - 3, 8, 6, h - 10);
    g.fillStyle = "#e6c15a";
    g.beginPath();
    g.moveTo(w / 2, 10);
    g.lineTo(w - 6, 22);
    g.lineTo(w / 2, 34);
    g.fill();
  }, 36, 64);
}
