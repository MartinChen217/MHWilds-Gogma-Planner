// The planner's saved settings (state.planner) and their validation. Also part of the public page (site/), so nothing of Node is used here.
import { WEAPONS, ATTRIBUTES, IMPACT_ONLY, CATEGORIES, CATEGORY_KEYS, BONUS_BY_ID, SERIES_KEYS, GROUP_KEYS, poolOf, presetsOf } from './tables.mjs';
import { MAX_SEED, MAX_PARKED, begun, isBlank } from './seeds.mjs';

export const MAX_TARGETS = 100;
export const MAX_COUNTER = 1000000;
export const MAX_USUAL = 12; // of the user's own, for one type of weapon
export const emptyPlanner = () => ({ seed: null, counters: { forge: Object.fromEntries(Object.keys(WEAPONS).map(w => [w, null])), reset: null, skill: null }, mode: 'flexible', keep: 'off', targets: [], only: [], usual: {}, parked: [] });

// A target's bonus counts are the least slots of each category it needs, out of five; slots left over are
// "不指定" (anything). Each category at most its forge cap, and none of a category that is not in the weapon's pool (tables.mjs, poolOf).
export const countsValid = (c, pool = CATEGORY_KEYS) => CATEGORY_KEYS.every(k => Number.isInteger(c[k]) && c[k] >= 0 && c[k] <= (pool.includes(k) ? CATEGORIES[k].forgeCap : 0)) && CATEGORY_KEYS.reduce((sum, k) => sum + c[k], 0) <= 5;
// Whether a weapon's actual counts (all five slots) meet a target's least counts.
export const countsMeet = (actual, least) => CATEGORY_KEYS.every(k => actual[k] >= least[k]);
export const defaultCounts = (weapon, attr, phial) => ({ ...(phial === 'impact' ? presetsOf(weapon, attr).find(c => !c.element) : presetsOf(weapon, attr)[0]) });

function counter(value, label) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0 || n > MAX_COUNTER) throw new Error(`${label}必須是 0 到 ${MAX_COUNTER.toLocaleString('en-US')} 的整數`);
  return n;
}
const countersOf = c => ({ forge: Object.fromEntries(Object.keys(WEAPONS).map(w => [w, counter(c?.forge?.[w], `${WEAPONS[w].zh}的製作計數`)])), reset: counter(c?.reset, '復原強化計數'), skill: counter(c?.skill, '技能重抽計數') });
function seedOf(value) {
  if (value === null || value === undefined || value === '') return null;
  const seed = Number(value);
  if (!Number.isInteger(seed) || seed < 0 || seed > MAX_SEED) throw new Error(`基準種子必須是 0 到 ${MAX_SEED} 的整數`);
  return seed;
}
function five(list, valid) { return Array.from({ length: 5 }, (_, i) => valid(list?.[i]) ? list[i] : null); }
const validId = id => typeof id === 'string' && /^[\w-]{1,64}$/.test(id);
const doneOf = d => ({ forge: d?.forge === true, reset: d?.reset === true, skill: d?.skill === true });
const sourceOf = s => five(s, c => CATEGORIES[c] !== undefined);

// The weapons to plan, the others are put away: their ids in the order of the list. None: all of them; picking every one is the same.
function onlyOf(list, targets) {
  const ids = targets.map(t => t.id).filter(id => Array.isArray(list) && list.includes(id));
  return ids.length < targets.length ? ids : [];
}

// The user's own usual slots (常用), by type of weapon: buttons on the page, none before the user adds one. One that no weapon of the type can have,
// one that asks for nothing and a second of the same are left out. Too many are refused, not dropped.
function usualOf(given) {
  const usual = {};
  for (const [weapon, { zh }] of Object.entries(WEAPONS)) {
    const pool = poolOf(weapon, 'fire'), own = new Map(); // with an element: all that the type can have
    for (const c of Array.isArray(given?.[weapon]) ? given[weapon] : []) {
      const counts = Object.fromEntries(CATEGORY_KEYS.map(k => [k, c?.[k]])), key = Object.values(counts).join();
      if (countsValid(counts, pool) && Object.values(counts).some(Boolean) && !own.has(key)) own.set(key, counts);
    }
    if (own.size > MAX_USUAL) throw new Error(`${zh}的常用組合最多 ${MAX_USUAL} 個，請先移除用不到的`);
    if (own.size) usual[weapon] = [...own.values()];
  }
  return usual;
}

// What the other seeds have (seeds.mjs). A second record of a seed is refused, not dropped: it would be somebody's counters.
function parkedOf(list, seed) {
  if (!Array.isArray(list ?? [])) throw new Error('其他種子的紀錄格式不正確');
  const records = (list ?? []).map(r => ({ seed: seedOf(r?.seed), counters: countersOf(r?.counters),
    weapons: (Array.isArray(r?.weapons) ? r.weapons : []).filter(w => validId(w?.id)).map(w => ({ id: w.id, done: doneOf(w.done), source: sourceOf(w.source) })).filter(begun) })).filter(r => !isBlank(r));
  const seen = new Set([null, seed]);
  for (const r of records) { if (seen.has(r.seed)) throw new Error(`種子 ${r.seed ?? '（未填）'} 的紀錄重複了，沒有存。請重新整理頁面再試一次。`); seen.add(r.seed); }
  if (records.length > MAX_PARKED) throw new Error(`最多另外記 ${MAX_PARKED} 個種子，請先刪掉用不到的`);
  return records;
}

// One weapon target. Lenient like the old page: an unknown value falls back to a default instead of failing, and
// bonus counts over five slots or over a category's cap are kept (the page marks them; they get no candidates).
export function normalizeTarget(t = {}) {
  const weapon = WEAPONS[t.weapon] ? t.weapon : 'cb';
  const attr = ATTRIBUTES[t.attr] ? t.attr : 'fire';
  const phial = weapon === 'cb' && IMPACT_ONLY.includes(attr) ? 'impact' : t.phial === 'impact' ? 'impact' : 'element';
  const given = t.counts && typeof t.counts === 'object' ? t.counts : null;
  const counts = given ? Object.fromEntries(CATEGORY_KEYS.map(k => [k, Number.isInteger(given[k]) && given[k] >= 0 && given[k] <= 5 ? given[k] : 0])) : defaultCounts(weapon, attr, phial);
  return {
    id: validId(t.id) ? t.id : crypto.randomUUID(),
    weapon, attr, phial, counts,
    series: t.series === 'any' || SERIES_KEYS.includes(t.series) ? t.series : 'either',
    group: GROUP_KEYS.includes(t.group) ? t.group : 'any',
    keep: five(t.keep, id => BONUS_BY_ID[id] !== undefined),
    source: sourceOf(t.source),
    done: doneOf(t.done),
  };
}

export function normalizePlanner(input = {}) {
  const seed = seedOf(input.seed);
  if (input.targets !== undefined && !Array.isArray(input.targets)) throw new Error('武器目標格式不正確');
  if ((input.targets || []).length > MAX_TARGETS) throw new Error(`武器目標最多 ${MAX_TARGETS} 把`);
  const targets = (input.targets || []).map(normalizeTarget), seen = new Set();
  for (const t of targets) { if (seen.has(t.id)) t.id = crypto.randomUUID(); seen.add(t.id); }
  return {
    seed,
    counters: countersOf(input.counters),
    mode: input.mode === 'strict' ? 'strict' : 'flexible',
    keep: input.keep === 'only' ? 'only' : 'off', // until 2026-12-31 there was 'mixed', too
    targets,
    only: onlyOf(input.only, targets),
    usual: usualOf(input.usual),
    parked: parkedOf(input.parked, seed),
  };
}
