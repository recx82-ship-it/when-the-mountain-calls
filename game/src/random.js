// A small seeded random number generator (mulberry32) plus the few helpers the world
// generator uses: the same seed gives the same pass, which is what makes runs
// reproducible and the screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** Integer in [0, n). */
    int(n) { return Math.floor(next() * n); },
    /** Integer in [lo, hi]. */
    range(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
    /** One element of `arr`. */
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    /** True with probability `p`. */
    chance(p) { return next() < p; },
    /** Fisher-Yates shuffle, in place, driven by this generator. */
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    },
  };
}
