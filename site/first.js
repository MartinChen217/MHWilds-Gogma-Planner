// The first steps of the public page (start.js), without the page: what is typed there, and what it does to the settings.
import { MAX_SEED, correctSeed, readCode, readSeed, switchSeed } from '../lib/planner/seeds.mjs';
import { MAX_COUNTER } from '../lib/planner/settings.mjs';

// A counter as typed -> the number; null: not filled in; NaN: no counter.
export function readCounter(typed) {
  const text = String(typed ?? '').normalize('NFKC').replace(/[\s,]/g, '');
  if (!text) return null;
  return /^\d+$/.test(text) && Number(text) <= MAX_COUNTER ? Number(text) : NaN;
}
export const counterError = name => `${name}要填 0 到 ${MAX_COUNTER.toLocaleString('en-US')} 的整數，不知道就先空著。`;

// The fields a code of Gogma Seed Finder fills in; null: it is no such code. One of the old kind has no counter of skills: that field stays.
export function fromCode(text) {
  const code = readCode(text);
  return code && { seed: String(code.seed), reset: String(code.reset), ...(code.skill === null ? {} : { skill: String(code.skill) }) };
}

export const CODE_ERROR = '看不懂這個代碼。要貼的是「存檔狀態代碼」，GSF2- 開頭。';

// Step 1. typed: {code, seed, reset, skill} -> the numbers, or {field, error}. The counters can come later, the seed cannot.
export function readFirst(planner, typed) {
  const { what, seed } = readSeed(planner, typed.seed), reset = readCounter(typed.reset), skill = readCounter(typed.skill);
  if (what === 'none' && String(typed.code ?? '').trim()) return { field: 'code', error: CODE_ERROR }; // one that is read fills in the seed
  if (what === 'none') return { field: 'seed', error: '先貼上代碼，或填種子。' };
  if (what === 'bad') return { field: 'seed', error: `種子是 0 到 ${MAX_SEED} 的整數。` };
  if (Number.isNaN(reset)) return { field: 'reset', error: counterError('復原強化計數') };
  if (Number.isNaN(skill)) return { field: 'skill', error: counterError('技能重抽計數') };
  return { seed, reset, skill };
}
// There are no weapons yet: another number is the first one put right, unless there are counters of forging as well. Those stay with their seed.
export function putFirst(planner, { seed, reset, skill }) {
  if (seed !== planner.seed) {
    const stored = planner.parked.some(r => r.seed === seed), more = planner.seed !== null && Object.values(planner.counters.forge).some(n => n !== null);
    if (stored || more) switchSeed(planner, seed); else correctSeed(planner, seed);
  }
  Object.assign(planner.counters, { reset, skill });
}

// Steps 2 and 3. weapons: the types picked, forge: {type: counter as typed} -> {counters}, or {field, error}. names: {type: name}
export function readForge(weapons, forge, names) {
  const counters = Object.fromEntries(weapons.map(w => [w, readCounter(forge[w])])), bad = weapons.find(w => Number.isNaN(counters[w]));
  return bad ? { field: `forge-${bad}`, error: counterError(`${names[bad]}的製作計數`) } : { counters };
}
// One weapon of each type; the rest of it is as usual (normalizeTarget). Gives their ids.
export function putWeapons(planner, weapons, counters) {
  const added = weapons.map(weapon => ({ id: crypto.randomUUID(), weapon }));
  planner.targets.push(...added);
  Object.assign(planner.counters.forge, counters);
  return added.map(t => t.id);
}
