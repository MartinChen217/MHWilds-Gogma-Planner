// Ported from Gogma Seed Finder (https://github.com/apeshinzo78/GogmaSeedFinder, MIT, (c) 2026 apeshinzo78): see THIRD_PARTY_NOTICES.md
// (in 獵裝筆記 under site/repo/).
// The three roll sequences of an Artian / Gogma weapon: forging (機械生產加成), reinforcement (復原加成, reset
// or keep) and series + group skill. Each gives the rolls after a counter: roll n is the result of the
// operation that moves the in-game counter from counter + n - 1 to counter + n. All arithmetic is unsigned 32-bit.
import { SEED_MASK, ROLL_STEP, FORGE_SALT, CATEGORIES, CATEGORY_KEYS, GOGMA_BONUSES, REPEAT_PENALTY, SERIES_COUNT, GROUP_COUNT, weaponId, attrId, poolOf } from './tables.mjs';

export function rngInit(seed) {
  let s = seed >>> 0;
  const w = [0x159a55e5, 0x1f123bb5, 0x05491333, 0x05491333];
  for (let i = 1; i <= 100; i++) {
    const m = ((0x65ac9365 >>> (s & 3)) ^ s) >>> 0;
    s = ((m << 4) ^ (m << 3) ^ (m >>> 3) ^ (m >>> 4) ^ m) >>> 0;
    const t = (s ^ (s << 15)) >>> 0;
    w[3] = (w[2] ^ (w[2] >>> 21) ^ t ^ (t >>> 4)) >>> 0;
    if (i < 100) { w[0] = w[1]; w[1] = w[2]; w[2] = w[3]; }
  }
  return w;
}
export function nextWord(w) {
  const t = (w[0] ^ (w[0] << 15)) >>> 0, n = (w[3] ^ (w[3] >>> 21) ^ t ^ (t >>> 4)) >>> 0;
  w[0] = w[1]; w[1] = w[2]; w[2] = w[3]; w[3] = n;
  return n;
}
function advance(w, steps) { for (let i = 0; i < steps; i++) nextWord(w); }
// weapon / attr: a key of WEAPONS / ATTRIBUTES, or the game's numeric id.
export const effectiveSeed = (seed, weapon, salt) => (((seed + weaponId(weapon) * 1000 + salt) >>> 0) ^ SEED_MASK) >>> 0;

// How one roll is read from the state its counter stands for: small numbers into `out` from `at` on. `local` is a copy that may be used up.
const indexOf = category => CATEGORY_KEYS.indexOf(category), capsOf = cap => CATEGORY_KEYS.map(k => CATEGORIES[k][cap]);
// Forging: five categories (their places in CATEGORY_KEYS) drawn from the pool, a category leaving the pool once its cap is used up.
function forgeReader(weapon, attr) {
  const pool = poolOf(weapon, attr).map(indexOf), caps = capsOf('forgeCap');
  return (local, out, at) => {
    const open = pool.slice(), left = caps.slice();
    for (let slot = 0; slot < 5; slot++) {
      const k = nextWord(local) % open.length, c = open[k];
      out[at + slot] = c;
      if (!--left[c]) open.splice(k, 1);
    }
  };
}
// Reinforcement: five weighted picks, by bonus id. With a layout (keep), slot j only draws within layout[j]. A roll that cannot fill five
// slots is all 0.
function gogmaReader(weapon, attr, layout) {
  const pool = poolOf(weapon, attr), bonuses = GOGMA_BONUSES.filter(b => pool.includes(b.category)), caps = capsOf('gogmaCap'), kept = layout?.map(indexOf);
  const kind = bonuses.map(b => indexOf(b.category)), penalty = bonuses.map(b => b.ex ? REPEAT_PENALTY.ex : REPEAT_PENALTY.normal), weight = bonuses.map(() => 0);
  return (local, out, at) => {
    const left = caps.slice(); weight.fill(100);
    for (let slot = 0; slot < 5; slot++) {
      const open = k => !kept || kind[k] === kept[slot];
      let total = 0, k = 0;
      for (let j = 0; j < weight.length; j++) if (open(j)) total += weight[j];
      if (!total) { out.fill(0, at, at + 5); return; }
      for (let value = nextWord(local) % total; ; k++) { if (!open(k)) continue; if (value < weight[k]) break; value -= weight[k]; }
      out[at + slot] = bonuses[k].id;
      weight[k] = Math.max(0, weight[k] - penalty[k]);
      if (!--left[kind[k]]) for (let j = 0; j < weight.length; j++) if (kind[j] === kind[k]) weight[j] = 0;
    }
  };
}
// Series + group skill: an index into the series x group table, as the two table indexes.
const skillReader = () => (local, out, at) => {
  const index = nextWord(local) % (SERIES_COUNT * GROUP_COUNT);
  out[at] = Math.floor(index / GROUP_COUNT); out[at + 1] = index % GROUP_COUNT;
};

// One sequence, worked out once and kept as small numbers: (counter, count) -> a Uint8Array with `width` numbers to a roll, roll n from
// (n - 1) * width on. When the counter goes on, only what is new at the end is worked out. All weapons of one type share the
// sequence of forging, apart from those without an element: they draw from another pool.
export const WIDTH = { forge: 5, reset: 5, skill: 2 };
export function openSequence(stage, seed, weapon, attr, layout = null) {
  const read = stage === 'forge' ? forgeReader(weapon, attr) : stage === 'reset' ? gogmaReader(weapon, attr, layout) : skillReader();
  const width = WIDTH[stage], first = effectiveSeed(seed, weapon, stage === 'forge' ? FORGE_SALT : attrId(attr)), local = [0, 0, 0, 0];
  let state = null, start = 0, have = 0, rolls; // have: rolls worked out from `start` on; state: where the next one begins
  return (counter, count) => {
    if (!state || counter < start || counter > start + have) { state = rngInit(first); advance(state, counter * ROLL_STEP); start = counter; have = 0; rolls = new Uint8Array(0); }
    if ((counter - start + count) * width > rolls.length) { // no room left: a new place, which begins at this counter
      const kept = rolls.subarray((counter - start) * width, have * width);
      rolls = new Uint8Array(2 * count * width); rolls.set(kept); have -= counter - start; start = counter;
    }
    const skip = counter - start;
    for (; have < skip + count; have++) {
      for (let i = 0; i < 4; i++) local[i] = state[i];
      read(local, rolls, have * width);
      advance(state, ROLL_STEP);
    }
    return rolls.subarray(skip * width, (skip + count) * width);
  };
}

// The same as lists, for the tests and for a look at the numbers.
const listOf = (stage, rolls, make) => Array.from({ length: rolls.length / WIDTH[stage] }, (_, i) => make(i + 1, Array.from(rolls.subarray(i * WIDTH[stage], (i + 1) * WIDTH[stage]))));
// -> [{n, cats: [category x5]}]
export const forgeStream = (seed, weapon, attr, counter, count) => listOf('forge', openSequence('forge', seed, weapon, attr)(counter, count), (n, cats) => ({ n, cats: cats.map(c => CATEGORY_KEYS[c]) }));
// Reset and keep use the same counter; keep fixes each slot's category (layout: [category x5]) and rerolls only the tier. A roll that cannot
// fill five slots is left out. -> [{n, ids: [bonus id x5]}]
export const gogmaStream = (seed, weapon, attr, counter, count, layout = null) => listOf('reset', openSequence('reset', seed, weapon, attr, layout)(counter, count), (n, ids) => ({ n, ids })).filter(x => x.ids[0]);
// -> [{n, series, group}] (table indexes)
export const skillStream = (seed, weapon, attr, counter, count) => listOf('skill', openSequence('skill', seed, weapon, attr)(counter, count), (n, [series, group]) => ({ n, series, group }));
