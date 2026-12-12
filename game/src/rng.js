// Seeded randomness. Every maze, ember placement and particle in Lumen Maze comes from a
// mulberry32 stream seeded by the run's seed, so the same seed always builds the same maze
// and the screenshot scenes are reproducible frame for frame.

/**
 * A mulberry32 generator: tiny, fast, and good enough for maze carving.
 * Returns a function giving floats in [0, 1).
 */
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [0, bound) from the stream. */
export function randInt(rng, bound) {
  return Math.floor(rng() * bound);
}

/** Fisher-Yates shuffle of a copy of `list`, driven by the stream. */
export function shuffled(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = randInt(rng, i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
