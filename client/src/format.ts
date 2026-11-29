import type { ResourceBag, ResourceKey } from "@castle-wars/shared";
import { RESOURCE_KEYS, RESOURCE_LABELS } from "@castle-wars/shared";

export function formatNumber(value: number): string {
  const whole = Math.floor(value);
  if (Math.abs(whole) >= 10000) return `${(whole / 1000).toFixed(1)}k`;
  return String(whole);
}

export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours > 0) return `${hours}h ${minutes.toString().padStart(2, "0")}m`;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
}

export function formatRate(value: number): string {
  const sign = value < 0 ? "−" : "+";
  const abs = Math.abs(value);
  const digits = abs >= 10 ? abs.toFixed(0) : abs.toFixed(1);
  return `${sign}${digits}/h`;
}

export function costKeys(cost: ResourceBag): ResourceKey[] {
  return RESOURCE_KEYS.filter((key) => cost[key] > 0);
}

export function costLabel(key: ResourceKey): string {
  return RESOURCE_LABELS[key];
}
