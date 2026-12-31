// The planner's roll sequences against Gogma Seed Finder's own vectors (tests/fixtures/planner-upstream.json):
// live-game reinforcement and forge observations, and the skill vectors of Gogma Artian Roll Planner v0.9.3.
// tests/planner.test.mjs shows the engine equals the user's old planner; this shows that planner's algorithm is
// upstream's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CATEGORIES, GROUPS, SERIES_ORDER, GROUP_COUNT, WEAPONS, ATTRIBUTES, POOLS, poolOf } from '../lib/planner/tables.mjs';
import { rngInit, effectiveSeed, forgeStream, gogmaStream, openSequence, skillStream } from '../lib/planner/rng.mjs';

const upstream = JSON.parse(readFileSync(new URL('./fixtures/planner-upstream.json', import.meta.url), 'utf8'));

test('reinforcement (reset): six consecutive live-game rolls of a switch axe, a bow and a heavy bowgun', () => {
  for (const c of upstream.gogmaReset) {
    assert.equal(effectiveSeed(c.baseSeed, c.weaponType, c.attributeForce), c.effectiveSeed, c.name);
    assert.deepEqual(rngInit(c.effectiveSeed), c.initializedState, c.name);
    assert.deepEqual(gogmaStream(c.baseSeed, c.weaponType, c.attributeForce, c.gogmaCounter, c.rolls.length).map(r => r.ids), c.rolls, c.name);
  }
});

test('series + group skill: table indexes and the names at those indexes', () => {
  for (const c of upstream.skill) {
    assert.equal(effectiveSeed(c.baseSeed, c.weaponType, c.attributeForce), c.effectiveSeed, c.name);
    assert.deepEqual(rngInit(c.effectiveSeed), c.initializedState, c.name);
    const rolls = skillStream(c.baseSeed, c.weaponType, c.attributeForce, c.skillCounter, c.rolls.length);
    assert.deepEqual(rolls.map(r => [r.series * GROUP_COUNT + r.group, SERIES_ORDER[r.series], GROUPS[r.group]]), c.rolls, c.name);
  }
});

test('forging: 28 live-game rarity 8 weapons across five weapon types', () => {
  const { baseSeed, pools, observations } = upstream.forge;
  assert.deepEqual([POOLS.melee.element, POOLS.melee.raw, POOLS.bow.element, POOLS.bow.raw, POOLS.bowgun.element, POOLS.bowgun.raw], ['element_melee', 'raw_melee', 'element_bow', 'raw_bow', 'bowgun', 'bowgun'].map(k => pools[k]));
  for (const [weaponType, pool, createCounter, bonusIds] of observations) {
    const attr = pool.startsWith('raw') ? 0 : 1, [roll] = forgeStream(baseSeed, weaponType, attr, createCounter, 1);
    assert.deepEqual(poolOf(weaponType, attr), pools[pool]);
    assert.deepEqual(roll.cats.map(c => CATEGORIES[c].forgeId), bonusIds, `weapon ${weaponType} ${pool} @${createCounter}`);
  }
});

test('the planner\'s weapon and attribute ids are upstream\'s', () => {
  // docs/RNG_SPEC.md, "User-facing input mappings"
  assert.deepEqual(Object.entries(WEAPONS).sort((a, b) => a[1].id - b[1].id).map(([, w]) => w.zh), ['大劍', '單手劍', '雙劍', '太刀', '大錘', '狩獵笛', '長槍', '銃槍', '斬擊斧', '充能斧', '操蟲棍', '弓', '重弩槍', '輕弩槍']);
  assert.deepEqual(Object.fromEntries(Object.entries(ATTRIBUTES).map(([k, a]) => [k, a.id])), { none: 0, fire: 1, water: 2, thunder: 4, ice: 3, dragon: 5, poison: 6, paralysis: 7, sleep: 8, blast: 9 });
});

test('every type of weapon with every attribute: the rolls upstream\'s own page predicts', () => {
  const { cases, count, digests } = JSON.parse(readFileSync(new URL('./fixtures/planner-upstream-all.json', import.meta.url), 'utf8'));
  const digest = lines => createHash('sha256').update(lines).digest('hex').slice(0, 12), all = Array.from({ length: 10 }, (_, attr) => attr);
  const ids = rolls => { assert.equal(rolls.length, count); return digest(rolls.map(x => x.ids.join(',')).join(';')); };
  for (const [n, c] of cases.entries()) for (let weapon = 0; weapon < 14; weapon++) {
    // keep: a layout of all the weapon can have
    const layout = attr => { const pool = ['attack', 'affinity', 'element', 'sharpness'].filter(k => poolOf(weapon, attr).includes(k)); return [0, 1, 2, 3, 4].map(i => pool[i % pool.length]); };
    const got = [all.map(attr => ids(gogmaStream(c.seed, weapon, attr, c.reset, count))), all.map(attr => ids(gogmaStream(c.seed, weapon, attr, c.reset, count, layout(attr)))),
      all.map(attr => digest(skillStream(c.seed, weapon, attr, c.skill, count).map(x => x.series * GROUP_COUNT + x.group).join(','))),
      [0, 1].map(attr => digest(forgeStream(c.seed, weapon, attr, c.forge, count).map(x => x.cats.map(k => CATEGORIES[k].forgeId).join(',')).join(';')))];
    assert.equal(got.map(x => x.join('')).join('|'), digests[`${n}|${weapon}`], `case ${n}, weapon ${weapon}`);
  }
});

test('a sequence that goes on with its counter gives what one opened there gives', () => {
  for (const [stage, layout] of [['forge'], ['reset'], ['reset', ['attack', 'affinity', 'element', 'attack', 'sharpness']], ['skill']]) {
    const going = openSequence(stage, 77, 'gs', 'poison', layout);
    // on by a few, back a little, far on, far back, and with more or fewer rolls asked for
    for (const [counter, count] of [[100, 50], [103, 50], [101, 50], [149, 50], [260, 50], [259, 80], [40, 50], [41, 5], [44, 200], [0, 10], [700, 50]])
      assert.deepEqual(going(counter, count), openSequence(stage, 77, 'gs', 'poison', layout)(counter, count), `${stage} ${counter} ${count}`);
  }
});
