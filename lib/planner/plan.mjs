// Route planning: which future roll each weapon target should take in each of the three sequences.
// One position of a sequence can serve one weapon only. Forging has a counter per weapon type; reinforcement
// (reset and keep) and skills each share one counter across all weapons.
//   smart ("flexible"): every unfinished target gets a position so that the last one comes as early as possible;
//     among such schedules, targets higher in the list get their earliest possible position first.
//   strict: targets take positions in list order, each after the previous one.
// The three sequences are planned one after another (forge, then reinforcement, then skill), not jointly.
import { WEAPONS, CATEGORY_KEYS, BONUS_BY_ID, SERIES_KEYS, GROUP_KEYS, EITHER, LORDS_SOUL, poolKind, poolOf } from './tables.mjs';
import { openSequence, WIDTH } from './rng.mjs';
import { countsValid, countsMeet } from './settings.mjs';
import { forgeLanes } from './next.mjs';

export const HORIZON = 10000;
const STAGES = ['forge', 'reset', 'skill'];
const KIND_OF_BONUS = Array.from({ length: 17 }, (_, id) => BONUS_BY_ID[id] && CATEGORY_KEYS.indexOf(BONUS_BY_ID[id].category)); // by bonus id; 0 is no bonus

const countsOf = cats => { const c = Object.fromEntries(CATEGORY_KEYS.map(k => [k, 0])); for (const cat of cats) if (cat in c) c[cat]++; return c; };

// Sequences are kept between requests: a counter that goes on only adds to them (openSequence). A list can have 100 weapons, all of them
// different, with two sequences each; one takes 100 KB at most.
const cache = new Map();
function cached(key, make) {
  const hit = cache.get(key) ?? make();
  cache.delete(key); cache.set(key, hit);
  if (cache.size > 300) cache.delete(cache.keys().next().value);
  return hit;
}

// The rolls that suit a weapon, nearest first, looked for only as far as somebody asks. at(n): what roll n offers it: nothing, one way to
// use it, or two (reset and keep).
function suitable(horizon, at) {
  const found = []; let n = 0, places = 0;
  return {
    // Those of the nearest `count` positions, or more. As many weapons as compete need no more each: one of these is always free.
    first(count) { while (places < count && n < horizon) { const here = at(++n); if (here.length) { found.push(...here); places++; } } return found; },
    after(position) { for (let k = position + 1; k <= horizon; k++) { const here = at(k); if (here.length) return here[0]; } return null; },
  };
}
const NOTHING = [], nothing = suitable(0);

// ---- bipartite matching: targets to positions, each position used once.
// lists[i]: target i's candidates, ascending by n. Uses only candidates with n <= limit.
function matchPositions(lists, limit) {
  const n = lists.length, owner = new Map(), assignment = Array(n).fill(null);
  const usable = lists.map(list => { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >>> 1; if (list[m].n <= limit) lo = m + 1; else hi = m; } return lo; });
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => usable[a] - usable[b] || a - b);
  function augment(i, seenPositions, seenTargets) {
    if (seenTargets.has(i)) return false;
    seenTargets.add(i);
    for (let j = 0; j < usable[i]; j++) {
      const candidate = lists[i][j], position = candidate.n;
      if (seenPositions.has(position)) continue;
      seenPositions.add(position);
      const displaced = owner.get(position);
      if (displaced === undefined || augment(displaced, seenPositions, seenTargets)) { owner.set(position, i); assignment[i] = candidate; return true; }
    }
    return false;
  }
  let count = 0;
  for (const i of order) if (augment(i, new Set(), new Set())) count++;
  return { count, assignment };
}
// The smart schedule for one sequence. options[i]: what suits target i (suitable). When not every target can be placed, the placed ones
// keep what the matching found (not optimized); that depends on how many rolls suit each target in all, so there it needs the whole lists.
function optimizeStream(options, max) {
  const n = options.length;
  if (!n) return [];
  const lists = options.map(o => o.first(n));
  if (matchPositions(lists, max).count !== n) return matchPositions(options.map(o => o.first(Infinity)), max).assignment;
  let lo = 1, hi = max;
  while (lo < hi) { const mid = Math.floor((lo + hi) / 2); if (matchPositions(lists, mid).count === n) hi = mid; else lo = mid + 1; }
  const limit = lo, chosen = Array(n).fill(null), reserved = new Set();
  for (let i = 0; i < n; i++) {
    for (const candidate of lists[i]) {
      if (candidate.n > limit) break;
      if (reserved.has(candidate.n)) continue;
      reserved.add(candidate.n);
      const rest = lists.slice(i + 1).map(list => list.filter(x => x.n <= limit && !reserved.has(x.n)));
      if (matchPositions(rest, limit).count === rest.length) { chosen[i] = candidate; break; }
      reserved.delete(candidate.n);
    }
  }
  return chosen;
}

// settings: a normalized state.planner. options.horizon: how many rolls ahead to look, per sequence
// ({forge: {cb, db}, reset, skill}; default HORIZON each).
export function planRoutes(settings, options = {}) {
  const { seed, counters, keep, targets } = settings;
  const horizon = { forge: { ...Object.fromEntries(Object.keys(WEAPONS).map(w => [w, HORIZON])), ...options.horizon?.forge }, reset: options.horizon?.reset ?? HORIZON, skill: options.horizon?.skill ?? HORIZON };
  const ready = seed !== null;

  // ---- sequences, as small numbers (rng.mjs): null without a counter
  const rollsOf = (stage, weapon, attr, layout) => {
    const counter = stage === 'forge' ? counters.forge[weapon] : counters[stage];
    if (!ready || (counter ?? null) === null) return null;
    const key = [stage, seed, weapon, stage === 'forge' ? poolKind(attr) : attr, ...(layout ?? [])].join('|');
    return cached(key, () => openSequence(stage, seed, weapon, attr, layout))(counter, stage === 'forge' ? horizon.forge[weapon] : horizon[stage]);
  };
  const numbers = (stage, rolls, n) => Array.from(rolls.subarray((n - 1) * WIDTH[stage], n * WIDTH[stage]));

  // ---- which rolls suit a target
  // A target's counts are the least slots of each category, the rest free ("不指定"): a roll suits it when its
  // own five slots meet them. Bonus counts must be valid for the weapon.
  const eligible = t => countsValid(t.counts, poolOf(t.weapon, t.attr));
  // Whether the five slots of roll n, given as numbers whose category `kindOf` knows, meet least counts.
  const have = CATEGORY_KEYS.map(() => 0);
  const meets = (rolls, n, kindOf, least) => {
    have.fill(0);
    for (let i = (n - 1) * 5; i < n * 5; i++) { const kind = kindOf(rolls[i]); if (kind === undefined) return false; have[kind]++; }
    return least.every((k, i) => have[i] >= k);
  };
  const leastOf = t => CATEGORY_KEYS.map(k => t.counts[k]);
  // Keep needs the weapon's current five categories in order: the ones the user entered, else (weapon not forged
  // yet) the layout of the forge roll planned for it. Either must meet the target's counts.
  const keepSource = (t, forged) => {
    const filled = t.source.filter(Boolean).length;
    if (filled) {
      if (filled !== 5) return { layout: null, problem: 'source-incomplete' };
      if (!countsMeet(countsOf(t.source), t.counts)) return { layout: null, problem: 'source-mismatch' };
      return { layout: t.source };
    }
    if (!t.done.forge && forged && countsMeet(countsOf(forged.cats), t.counts)) return { layout: forged.cats };
    return { layout: null, problem: 'source-missing' };
  };
  // Keep fixes each slot's category, so the wanted tiers must fit the weapon's actual five categories.
  const keepFits = (t, layout) => {
    const need = countsOf(t.keep.filter(id => id !== null).map(id => BONUS_BY_ID[id].category)), have = countsOf(layout || []);
    return CATEGORY_KEYS.every(k => need[k] <= have[k]);
  };
  const keepMatches = (ids, wanted) => {
    const left = new Map();
    for (const id of ids) left.set(id, (left.get(id) || 0) + 1);
    for (const id of wanted) { if (id === null) continue; if (!left.get(id)) return false; left.set(id, left.get(id) - 1); }
    return true;
  };
  const forgeCandidates = t => {
    const rolls = eligible(t) && rollsOf('forge', t.weapon, t.attr); if (!rolls) return nothing;
    const least = leastOf(t);
    return suitable(horizon.forge[t.weapon], n => meets(rolls, n, c => c, least) ? [{ n, cats: numbers('forge', rolls, n).map(c => CATEGORY_KEYS[c]) }] : NOTHING);
  };
  const resetCandidates = (t, forged) => {
    if (!eligible(t)) return nothing;
    const least = leastOf(t), fits = (rolls, n) => rolls && meets(rolls, n, id => KIND_OF_BONUS[id], least), step = (rolls, n, keep) => ({ n, ids: numbers('reset', rolls, n), keep });
    const reset = keep === 'only' ? null : rollsOf('reset', t.weapon, t.attr);
    const layout = keep === 'off' ? null : keepSource(t, forged).layout, kept = layout && keepFits(t, layout) ? rollsOf('reset', t.weapon, t.attr, layout) : null;
    return suitable(horizon.reset, n => {
      const here = fits(reset, n) ? [step(reset, n, 0)] : [];
      if (fits(kept, n)) { const x = step(kept, n, 1); if (keepMatches(x.ids, t.keep)) here.push(x); }
      return here;
    });
  };
  const skillCandidates = t => {
    const rolls = rollsOf('skill', t.weapon, t.attr); if (!rolls) return nothing;
    const series = t.series === 'any' ? null : (t.series === 'either' ? EITHER : [t.series]).map(k => SERIES_KEYS.indexOf(k)), group = t.group === 'any' ? null : GROUP_KEYS.indexOf(t.group);
    return suitable(horizon.skill, n => {
      const at = (n - 1) * 2;
      return (!series || series.includes(rolls[at])) && (group === null || rolls[at + 1] === group) ? [{ n, series: SERIES_KEYS[rolls[at]], group: rolls[at + 1] }] : NOTHING;
    });
  };
  // Keep-only mode plans only weapons that can keep now: forged, reinforcement not finished, a usable source.
  const cannotKeep = t => {
    if (keep !== 'only') return null;
    if (t.done.reset) return 'reset-done';
    if (!t.done.forge) return 'forge-pending';
    return keepSource(t, null).problem || null;
  };
  // settings.only: the weapons to plan, by id; none: all of them. The others are put away: they take no roll and are not counted.
  const only = new Set(settings.only), putAway = t => only.size > 0 && !only.has(t.id);
  const hiddenReason = t => putAway(t) ? 'put-away' : cannotKeep(t);

  // ---- schedules
  function strict() {
    const at = { forge: Object.fromEntries(Object.keys(WEAPONS).map(w => [w, 0])), reset: 0, skill: 0 };
    const blocked = { forge: {}, reset: false, skill: false };
    return targets.map(t => {
      const hidden = hiddenReason(t);
      if (hidden) return { hidden, forge: null, reset: null, skill: null };
      let forge = null, reset = null, skill = null;
      if (!t.done.forge && !blocked.forge[t.weapon]) { forge = forgeCandidates(t).after(at.forge[t.weapon]); if (forge) at.forge[t.weapon] = forge.n; else blocked.forge[t.weapon] = true; }
      if (!t.done.reset && !blocked.reset) { reset = resetCandidates(t, forge).after(at.reset); if (reset) at.reset = reset.n; else blocked.reset = true; }
      if (!t.done.skill && !blocked.skill) { skill = skillCandidates(t).after(at.skill); if (skill) at.skill = skill.n; else blocked.skill = true; }
      return { hidden: null, forge, reset, skill };
    });
  }
  function smart() {
    const hidden = targets.map(hiddenReason);
    const pending = stage => targets.map((t, i) => ({ t, i })).filter(({ t, i }) => !t.done[stage] && !hidden[i]);
    const forge = Array(targets.length).fill(null), reset = Array(targets.length).fill(null), skill = Array(targets.length).fill(null);
    for (const weapon of forgeLanes(settings)) {
      const group = pending('forge').filter(x => x.t.weapon === weapon);
      optimizeStream(group.map(x => forgeCandidates(x.t)), horizon.forge[weapon]).forEach((c, j) => { forge[group[j].i] = c ?? null; });
    }
    const resets = pending('reset'), skills = pending('skill');
    optimizeStream(resets.map(x => resetCandidates(x.t, forge[x.i])), horizon.reset).forEach((c, j) => { reset[resets[j].i] = c ?? null; });
    optimizeStream(skills.map(x => skillCandidates(x.t)), horizon.skill).forEach((c, j) => { skill[skills[j].i] = c ?? null; });
    return targets.map((_, i) => ({ hidden: hidden[i], forge: forge[i], reset: reset[i], skill: skill[i] }));
  }

  // ---- report
  const base = (stage, t) => stage === 'forge' ? counters.forge[t.weapon] : counters[stage];
  // In the order they come up: forge per weapon type, the others across all weapons.
  function ranks(rows, stage) {
    const rank = Array(rows.length).fill(0), seen = {};
    rows.map((r, i) => ({ i, step: r[stage], lane: stage === 'forge' ? targets[i].weapon : '' })).filter(x => x.step).sort((a, b) => a.step.n - b.step.n)
      .forEach(x => { rank[x.i] = seen[x.lane] = (seen[x.lane] || 0) + 1; });
    return rank;
  }
  function lanes(rows) {
    const visible = rows.map((r, i) => ({ r, t: targets[i] })).filter(x => !x.r.hidden);
    const lane = (stage, list) => {
      const pending = list.filter(x => !x.t.done[stage]), planned = pending.filter(x => x.r[stage]);
      return { pending: pending.length, unsolved: pending.filter(x => !x.r[stage]).map(x => x.t.id),
        last: planned.length ? Math.max(...planned.map(x => base(stage, x.t) + x.r[stage].n)) : null };
    };
    return { forge: Object.fromEntries(Object.keys(WEAPONS).map(w => [w, lane('forge', visible.filter(x => x.t.weapon === w))])), reset: lane('reset', visible), skill: lane('skill', visible) };
  }
  const rows = settings.mode === 'strict' ? strict() : smart();
  const rank = Object.fromEntries(STAGES.map(stage => [stage, ranks(rows, stage)]));
  // The nearest roll with 霸主之魂 (Lord's Soul) of each series, nearest first, counted from the counter like every n: also one that comes before
  // the weapon's own roll. Only to be looked at, nothing is planned by it. taken: the other weapon that this roll is planned for.
  const nearestSouls = (t, i) => EITHER.map(series => skillCandidates({ ...t, series, group: 'soul' }).after(0)).filter(Boolean).sort((a, b) => a.n - b.n)
    .map(({ series, n }) => { const other = rows.findIndex((r, j) => j !== i && r.skill?.n === n); return { series, n, after: base('skill', t) + n, ...(other < 0 ? {} : { taken: targets[other].id }) }; });
  // A roll as the page gets it: how many from now, the counter after it, and what it gives.
  const rollOf = (stage, t, step) => ({ n: step.n, after: base(stage, t) + step.n, ...(stage === 'forge' ? { cats: step.cats }
    : stage === 'reset' ? { ids: step.ids, ex: step.ids.filter(id => BONUS_BY_ID[id].ex).length, mode: step.keep ? 'keep' : 'reset' }
    : { series: step.series, group: step.group, soul: step.group === LORDS_SOUL }) });
  const stageView = (row, t, i, stage) => {
    if (row.hidden) return null;
    if (t.done[stage]) return { status: 'done' };
    const step = row[stage];
    if (!step) {
      const none = { status: 'none' };
      if (stage === 'forge' && (counters.forge[t.weapon] ?? null) === null) none.reason = 'counter-missing';
      else if (stage !== 'forge' && counters[stage] === null) none.reason = 'counter-missing';
      else if (!eligible(t) && stage !== 'skill') none.reason = 'counts-invalid';
      else if (stage === 'reset' && keep !== 'off') { const source = keepSource(t, row.forge); none.reason = source.problem || (keep === 'only' && !keepFits(t, source.layout) ? 'keep-incompatible' : undefined); }
      return none;
    }
    const { n, after, ...gives } = rollOf(stage, t, step);
    return { status: 'planned', n, after, rank: rank[stage][i], ...gives, ...(stage === 'skill' ? { souls: nearestSouls(t, i) } : {}) };
  };
  // On the way: what comes by before the next roll of a sequence and suits a weapon that is put away and could take it now (forged, unless it
  // is the forging itself). No weapon that is planned uses these rolls. As many weapons as possible get one: those higher in the list when there
  // is not enough for all, and of these the higher ones the earliest.
  const onTheWay = () => [...forgeLanes(settings).map(weapon => ['forge', weapon]), ['reset'], ['skill']].flatMap(([stage, weapon]) => {
    const next = rows.findIndex((_, i) => rank[stage][i] === 1 && (!weapon || targets[i].weapon === weapon));
    if (next < 0) return [];
    const before = rows[next][stage].n - 1, suits = { forge: forgeCandidates, reset: t => resetCandidates(t, null), skill: skillCandidates }[stage];
    const able = targets.filter(t => putAway(t) && !cannotKeep(t) && !t.done[stage] && (weapon ? t.weapon === weapon : t.done.forge))
      .map((t, i, all) => { const options = suits(t); return { t, options, list: options.first(all.length) }; })
      .reduce((some, x) => matchPositions([...some, x].map(y => y.list), before).count > some.length ? [...some, x] : some, []);
    const rolls = optimizeStream(able.map(x => x.options), before).map((step, i) => ({ id: able[i].t.id, ...rollOf(stage, able[i].t, step) })).sort((a, b) => a.n - b.n);
    return rolls.length ? [{ stage, next: targets[next].id, rolls }] : [];
  });
  const summary = lanes(rows);
  // How much later the strict order would finish the shared sequences (only when both schedules place everything).
  if (settings.mode !== 'strict') {
    const other = lanes(strict());
    for (const stage of ['reset', 'skill']) {
      const mine = summary[stage], theirs = other[stage];
      if (mine.pending && !mine.unsolved.length && !theirs.unsolved.length && mine.last !== null && theirs.last !== null) mine.savedOverStrict = theirs.last - mine.last;
    }
  }
  return {
    ready, horizon,
    rows: targets.map((t, i) => ({ id: t.id, hidden: rows[i].hidden, countsValid: eligible(t), ...Object.fromEntries(STAGES.map(stage => [stage, stageView(rows[i], t, i, stage)])) })),
    way: onTheWay(),
    summary: { total: targets.length, visible: rows.filter(r => !r.hidden).length, finished: targets.filter((t, i) => !rows[i].hidden && STAGES.every(s => t.done[s])).length,
      routed: targets.filter((t, i) => !rows[i].hidden && !STAGES.every(s => t.done[s]) && STAGES.every(s => t.done[s] || rows[i][s])).length, ...summary },
  };
}
