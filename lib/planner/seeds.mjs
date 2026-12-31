// One base seed stands for one save of the game, with its own counters, finished stages and 「現有五格」. Those of the seed in use are where
// they always were (planner.counters and the weapons); those of the other seeds wait in planner.parked, the last one used first. The
// weapons, their order and what is wanted of them are the same for every seed. Pure and without imports: the page uses it too
// (served as /planner/seeds.mjs).

export const MAX_SEED = 0xffffffff;
export const MAX_PARKED = 20;
const STAGES = ['forge', 'reset', 'skill'];

// Whether a weapon has anything of the seed's own.
export const begun = ({ done, source }) => STAGES.some(s => done[s]) || source.some(Boolean);
// What the seed in use has: {seed, counters, weapons: [{id, done, source}]}, the way the others are parked.
export const recordOf = planner => ({ seed: planner.seed, counters: planner.counters, weapons: planner.targets.filter(begun).map(({ id, done, source }) => ({ id, done, source })) });
export const isBlank = ({ counters: c, weapons }) => !weapons.length && [...Object.values(c.forge), c.reset, c.skill].every(n => n === null);
const parkedOf = planner => planner.parked ?? []; // settings stored before there was such a list have none

// What a typed number would do: 'none' (nothing typed), 'bad' (no seed), 'same' (the one in use), 'stored' (its own numbers come back), 'free' (nothing
// is lost: no seed yet, or nothing entered for it) or 'new': then only the user knows whether it is another save or the right number of this one.
export function readSeed(planner, typed) {
  const text = String(typed).normalize('NFKC').replace(/[\s,]/g, ''), seed = Number(text);
  if (!text) return { what: 'none', seed: null };
  if (!/^\d+$/.test(text) || seed > MAX_SEED) return { what: 'bad', seed: null };
  if (seed === planner.seed) return { what: 'same', seed };
  if (parkedOf(planner).some(r => r.seed === seed)) return { what: 'stored', seed };
  return { what: planner.seed === null || isBlank(recordOf(planner)) ? 'free' : 'new', seed };
}

// The code Gogma Seed Finder gives for a save: GSF2-B<seed>-G<counter of reinforcement>-S<counter of skills>, or GSF1-<seed>-<counter of
// reinforcement>. It counts as we do; the counters of forging are not in it. -> {seed, reset, skill}, skill null when it is not in it; null: no such code.
export function readCode(typed) {
  const text = String(typed).normalize('NFKC').replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s/g, '');
  const found = text.match(/^GSF2-B(\d{1,10})-G(\d{1,10})-S(\d{1,10})$/i) ?? text.match(/^GSF1-(\d{1,10})-(\d{1,10})$/i);
  return found && { seed: Number(found[1]), reset: Number(found[2]), skill: found[3] === undefined ? null : Number(found[3]) };
}

// Goes over to another seed: what the one in use has is parked, and what the other one had (there) comes back. Nothing yet: all blank.
// What was entered without a seed cannot be parked: to undo that, the page gives it back as `there`.
export function switchSeed(planner, seed, there = parkedOf(planner).find(r => r.seed === seed)) {
  if (seed === planner.seed) return;
  const mine = recordOf(planner), here = new Set(planner.targets.map(t => t.id));
  planner.parked = [...(mine.seed === null ? [] : [mine]), ...parkedOf(planner).filter(r => r !== there)]
    .map(r => ({ ...r, weapons: r.weapons.filter(w => here.has(w.id)) })).filter(r => !isBlank(r)); // weapons deleted meanwhile go for good
  planner.seed = seed;
  planner.counters = there?.counters ?? { forge: Object.fromEntries(Object.keys(mine.counters.forge).map(w => [w, null])), reset: null, skill: null };
  for (const t of planner.targets) {
    const was = there?.weapons.find(w => w.id === t.id);
    t.done = was?.done ?? { forge: false, reset: false, skill: false };
    t.source = was?.source ?? [null, null, null, null, null];
  }
}

// The seed in use had been typed wrong: only the number changes, and everything it has stays.
export function correctSeed(planner, seed) {
  if (parkedOf(planner).some(r => r.seed === seed)) throw new Error(`種子 ${seed} 已經有自己的計數，請用「切換」換過去`);
  planner.seed = seed;
}

// An import brings weapons of its own: of the other seeds, the one in use until now among them, only the counters still mean something.
export function parkForImport(planner, before) {
  planner.parked = [recordOf(before), ...parkedOf(before)].filter(r => r.seed !== null && r.seed !== planner.seed).map(r => ({ ...r, weapons: [] })).filter(r => !isBlank(r));
}
