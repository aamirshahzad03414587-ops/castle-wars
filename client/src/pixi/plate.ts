import { Assets, type Texture } from "pixi.js";

const cache = new Map<string, Promise<Texture>>();

export function artTexture(url: string): Promise<Texture> {
  const cached = cache.get(url);
  if (cached) return cached;
  const pending = Assets.load<Texture>(url).then((texture) => {
    try {
      texture.source.autoGenerateMipmaps = true;
    } catch {
      /* some cutouts still render without mipmaps */
    }
    return texture;
  });
  cache.set(url, pending);
  return pending;
}

export function coverScale(texW: number, texH: number, viewW: number, viewH: number): number {
  return Math.max(viewW / texW, viewH / texH);
}

export function clampPlate(
  x: number,
  y: number,
  scale: number,
  texW: number,
  texH: number,
  viewW: number,
  viewH: number,
): { x: number; y: number } {
  const minX = viewW - texW * scale;
  const minY = viewH - texH * scale;
  return {
    x: Math.min(0, Math.max(minX, x)),
    y: Math.min(0, Math.max(minY, y)),
  };
}
