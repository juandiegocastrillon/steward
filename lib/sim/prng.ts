// Deterministic randomness. Every draw is keyed by a string such as
// "1:onboarding-checklist:7:solo:treatment", so any day can be generated alone,
// in any order, and always gives the same numbers.

// FNV-1a, 32-bit.
function hash(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export type Rng = {
  next(): number; // uniform in [0, 1)
  gauss(): number; // standard normal
  poisson(mean: number): number;
  pick<T>(items: readonly T[]): T;
};

export function rng(key: string): Rng {
  let a = hash(key);
  // mulberry32
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    gauss() {
      const u = 1 - next(); // (0, 1]
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next());
    },
    poisson(mean) {
      // Knuth; means here are small (under ~50).
      const limit = Math.exp(-mean);
      let k = 0;
      let p = next();
      while (p > limit) {
        k++;
        p *= next();
      }
      return k;
    },
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
  };
}
