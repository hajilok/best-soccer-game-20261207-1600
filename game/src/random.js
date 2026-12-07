// Deterministic Mulberry32 PRNG for reproducible physics, AI decisions, crowd layout, and shots.

export function createSeededRng(seed = 2026) {
  let state = (seed >>> 0) || 1;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function range(min, max) {
    return min + (max - min) * next();
  }

  function int(min, max) {
    return Math.floor(range(min, max + 1));
  }

  function pick(items) {
    return items[Math.floor(next() * items.length)];
  }

  return { next, range, int, pick };
}
