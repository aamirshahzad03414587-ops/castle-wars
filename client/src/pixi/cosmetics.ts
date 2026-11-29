/**
 * Cosmetic atlas lookup. Unknown or empty ids use the painted default.
 * Combat stats never call this module.
 */
const CASTLE_PLATES: Record<string, string> = {};
const LEGION_FRAMES: Record<string, string> = {};

export function cityPlate(castleSkinId: string | null | undefined): string {
  if (castleSkinId && CASTLE_PLATES[castleSkinId]) return CASTLE_PLATES[castleSkinId];
  return "/art/city-base.webp";
}

export function unitFrameUrl(legionSkinId: string | null | undefined, kind: string, tier: number, frame: string): string {
  const keyed = legionSkinId ? LEGION_FRAMES[`${legionSkinId}:${kind}:${tier}:${frame}`] : undefined;
  if (keyed) return keyed;
  if (tier <= 1) return `/art/units/${kind}-${frame}.webp`;
  return `/art/units/${kind}-t${tier}-${frame}.webp`;
}
