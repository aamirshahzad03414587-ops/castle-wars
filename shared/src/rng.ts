/** Deterministic RNG. Same seed, same sequence, on the client and the server. */
export function nextMulberry(state: number): { state: number; value: number } {
  let a = state | 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { state: a | 0, value };
}

export function mulberry32(seed: number): () => number {
  let state = seed | 0;
  return () => {
    const next = nextMulberry(state);
    state = next.state;
    return next.value;
  };
}

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}
