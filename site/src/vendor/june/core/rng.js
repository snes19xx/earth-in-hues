// Ported from reference/cassini-film/src/clock.js.

// FNV-1a
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const seed = (key, step) => (hash(key) ^ Math.imul(step + 1, 0x9e3779b1)) >>> 0;

function mix(s) {
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// mulberry32, seeded by a mark's key and a boil step; one key per mark
export function rng(key, step = 0) {
  let s = seed(key, step);
  const next = () => mix((s = (s + 0x6d2b79f5) | 0));
  next.range = (a, b) => a + (b - a) * next();
  return next;
}

// The draw rng(key, step) gives on its call number i, from 0, with none of the draws before it. The
// generator's state is a counter, so a noise grid of millions of draws need not be kept.
export function rngAt(key, step = 0) {
  const s = seed(key, step);
  return (i) => mix((s + Math.imul(i + 1, 0x6d2b79f5)) | 0);
}
