// A small seeded random source, so one seed always grows the same hollow:
// the same trees, rocks and bushes for every player, and the same staged
// screenshot every time the screenshot scenes are rendered.
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max) from the seeded source. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** An integer in [min, max] from the seeded source. */
export function rangeInt(rng, min, max) {
  return Math.floor(range(rng, min, max + 1));
}

/** One element of an array, picked by the seeded source. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** Clamp a value into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** Linear interpolation between two values. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
