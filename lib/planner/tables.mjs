// Roll tables for the Artian / Gogma weapon planner. This is the one file to change when the game adds skills
// or changes weights, or when the upstream algorithm is corrected (then run `npm test`: the golden results in
// tests/fixtures/planner-golden.json are expected to change with the rules and must be regenerated).
//
// Source: the user's own planner (MHWS_Gogma_Planner_V11_2_CompactCounter.html, 2026-11-03), whose RNG is a
// port of Gogma Seed Finder (https://github.com/apeshinzo78/GogmaSeedFinder, MIT, (c) 2026 apeshinzo78), itself
// following WiseHorror's Gogma Artian Roll Planner v0.9.3 (notices: lib/planner/README.md, in the public repo THIRD_PARTY_NOTICES.md).
// Checked against upstream's docs/RNG_SPEC.md, crates/rng-core and its live-game fixtures at the commit below
// (tests/planner-upstream.test.mjs). The orders of POOLS, GOGMA_BONUSES, SERIES_LIST and GROUP_LIST are part of the
// algorithm: do not sort them. WEAPONS and ATTRIBUTES are in the order of the menus.

export const TABLES_SOURCE = { planner: 'MHWS_Gogma_Planner V11.2 (2026-11-03)', upstream: 'apeshinzo78/GogmaSeedFinder',
  checkedAgainstUpstream: { commit: '123b7675ad61eb13e70826329609e64299cb8836', committed: '2026-12-30', checked: '2026-12-31' } };

// effective seed = (base seed + weapon id * 1000 + salt) XOR SEED_MASK; salt is the rarity for forging and the
// attribute id for reinforcement and skills. Consecutive rolls are ROLL_STEP generator steps apart.
export const SEED_MASK = 0x00ac9365;
export const ROLL_STEP = 10;
export const FORGE_SALT = 7; // rarity 8 in the game's UI

// id: the game's (upstream's zero-based order), not the order here, which is the one of the game's weapon menu. kind: what it can have (POOLS).
export const WEAPONS = {
  gs: { id: 0, zh: '大劍', kind: 'melee' },
  ls: { id: 3, zh: '太刀', kind: 'melee' },
  sns: { id: 1, zh: '單手劍', kind: 'melee' },
  db: { id: 2, zh: '雙劍', kind: 'melee' },
  hammer: { id: 4, zh: '大錘', kind: 'melee' },
  hh: { id: 5, zh: '狩獵笛', kind: 'melee' },
  lance: { id: 6, zh: '長槍', kind: 'melee' },
  gl: { id: 7, zh: '銃槍', kind: 'melee' },
  sa: { id: 8, zh: '斬擊斧', kind: 'melee' },
  cb: { id: 9, zh: '充能斧', kind: 'melee' },
  ig: { id: 10, zh: '操蟲棍', kind: 'melee' },
  lbg: { id: 13, zh: '輕弩槍', kind: 'bowgun' },
  hbg: { id: 12, zh: '重弩槍', kind: 'bowgun' },
  bow: { id: 11, zh: '弓', kind: 'bow' },
};
// Attribute ids are the game's, not the menu order: thunder is 4 and ice is 3. 'none' is a weapon without an element or status.
export const ATTRIBUTES = {
  fire: { id: 1, zh: '火' },
  water: { id: 2, zh: '水' },
  thunder: { id: 4, zh: '雷' },
  ice: { id: 3, zh: '冰' },
  dragon: { id: 5, zh: '龍' },
  poison: { id: 6, zh: '毒' },
  paralysis: { id: 7, zh: '麻痺' },
  sleep: { id: 8, zh: '睡眠' },
  blast: { id: 9, zh: '爆破' },
  none: { id: 0, zh: '無屬性' },
};
// Charge blades with these attributes only come with the impact phial (paralysis and blast: the user's old planner; the others alike).
// The phial is a label: no roll depends on it.
export const IMPACT_ONLY = ['poison', 'paralysis', 'sleep', 'blast', 'none'];

// The four bonus categories. forgeCap: most slots of that category a forged weapon can have (also the limit
// for a target's five slots); gogmaCap: most slots of that category in one reinforcement roll.
// forgeId: the game's id of the forged (機械生產加成) bonus of that category. ammo: what it is called on a bowgun.
export const CATEGORIES = {
  attack: { zh: '攻', name: '攻擊', forgeId: 4, forgeCap: 5, gogmaCap: 5 },
  element: { zh: '屬', name: '屬性', forgeId: 6, forgeCap: 4, gogmaCap: 5 },
  affinity: { zh: '會', name: '會心', forgeId: 8, forgeCap: 3, gogmaCap: 5 },
  sharpness: { zh: '銳', name: '銳利度', forgeId: 7, forgeCap: 2, gogmaCap: 2, ammo: { zh: '裝', name: '裝填' } },
};
export const CATEGORY_KEYS = Object.keys(CATEGORIES);
// The categories a weapon can have at all, with an element or status and without (raw). Forging draws from them in this order (ids 4, 6, 7, 8);
// reinforcement leaves the bonuses of the others out of GOGMA_BONUSES.
export const POOLS = {
  melee: { element: ['attack', 'element', 'sharpness', 'affinity'], raw: ['attack', 'sharpness', 'affinity'] },
  bow: { element: ['attack', 'element', 'affinity'], raw: ['attack', 'affinity'] },
  bowgun: { element: ['attack', 'sharpness', 'affinity'], raw: ['attack', 'sharpness', 'affinity'] },
};
// weapon / attr: a key of WEAPONS / ATTRIBUTES, or the game's numeric id (for checks against upstream's vectors).
const entry = (table, key) => typeof key === 'number' ? Object.values(table).find(x => x.id === key) : table[key];
export const weaponId = weapon => entry(WEAPONS, weapon).id;
export const attrId = attr => entry(ATTRIBUTES, attr).id;
export const poolKind = attr => attrId(attr) === 0 ? 'raw' : 'element';
export const poolOf = (weapon, attr) => POOLS[entry(WEAPONS, weapon).kind][poolKind(attr)];

// The five slots offered for a target, by what the weapon can have. The first is the one a new target starts with, but one with the impact phial
// starts with the first that asks for no element.
const slots = (attack, element, affinity, sharpness) => ({ attack, element, affinity, sharpness });
export const PRESETS = {
  melee: { element: [slots(0, 4, 0, 1), slots(4, 0, 0, 1), slots(3, 0, 0, 2)], raw: [slots(4, 0, 0, 1), slots(3, 0, 0, 2)] },
  bow: { element: [slots(1, 4, 0, 0), slots(5, 0, 0, 0), slots(4, 0, 1, 0)], raw: [slots(5, 0, 0, 0), slots(4, 0, 1, 0)] },
  bowgun: { element: [slots(4, 0, 0, 1), slots(3, 0, 0, 2), slots(5, 0, 0, 0)], raw: [slots(4, 0, 0, 1), slots(3, 0, 0, 2), slots(5, 0, 0, 0)] },
};
export const presetsOf = (weapon, attr) => PRESETS[entry(WEAPONS, weapon).kind][poolKind(attr)];

// Reinforcement (復原加成) bonuses, in the order their weights are walked. A repeat of the same bonus weighs
// 100 - repeats * (80 for EX, 50 otherwise), never below 0.
export const GOGMA_BONUSES = [
  { id: 8, category: 'attack', tier: 'Ⅱ', ex: false },
  { id: 12, category: 'attack', tier: 'Ⅲ', ex: false },
  { id: 15, category: 'attack', tier: 'EX', ex: true },
  { id: 9, category: 'affinity', tier: 'Ⅱ', ex: false },
  { id: 13, category: 'affinity', tier: 'Ⅲ', ex: false },
  { id: 16, category: 'affinity', tier: 'EX', ex: true },
  { id: 11, category: 'element', tier: 'Ⅱ', ex: false },
  { id: 14, category: 'element', tier: 'EX', ex: true },
  { id: 6, category: 'sharpness', tier: '', ex: false },
  { id: 10, category: 'sharpness', tier: 'EX', ex: true },
];
export const BONUS_BY_ID = Object.fromEntries(GOGMA_BONUSES.map(b => [b.id, b]));
export const REPEAT_PENALTY = { ex: 80, normal: 50 };

// Series + group skill: one roll is an index into a SERIES_COUNT x GROUP_COUNT table; series = floor(index /
// GROUP_COUNT), group = index % GROUP_COUNT. Names are MHDB's English names (the page shows their Chinese).
// The keys are what the settings store.
export const SERIES_LIST = [
  ['doshaguma', "Doshaguma's Might"], ['rathalos', "Rathalos's Flare"], ['xuwu', "Xu Wu's Vigor"], ['gravios', "Gravios's Protection"],
  ['blangonga', "Blangonga's Spirit"], ['odogaron', "Ebony Odogaron's Power"], ['anjanath', "Fulgur Anjanath's Will"], ['uthduna', "Uth Duna's Cover"],
  ['reydau', "Rey Dau's Voltage"], ['nuudra', "Nu Udra's Mutiny"], ['jindahaad', "Jin Dahaad's Revolt"], ['gore', "Gore Magala's Tyranny"],
  ['arkveld', "Arkveld's Hunger"], ['guardian', "Guardian Arkveld's Vitality"], ['mizutsune', "Mizutsune's Prowess"], ['zohshia', "Zoh Shia's Pulse"],
  ['leviathan', "Leviathan's Fury"], ['seregios', "Seregios's Tenacity"], ['gogma', 'Gogmapocalypse'], ['darkknight', 'Soul of the Dark Knight'],
  ['omega', 'Omega Resonance'],
];
export const GROUP_LIST = [
  ['alert', 'Neopteron Alert'], ['camouflage', 'Neopteron Camouflage'], ['flexible', 'Flexible Leathercraft'], ['buttery', 'Buttery Leathercraft'],
  ['scaling', 'Scaling Prowess'], ['layering', 'Scale Layering'], ['fortifying', 'Fortifying Pelt'], ['alluring', 'Alluring Pelt'],
  ['favor', "Lord's Favor"], ['fury', "Lord's Fury"], ['pulse', "Guardian's Pulse"], ['protection', "Guardian's Protection"],
  ['wisdom', 'Imparted Wisdom'], ['soul', "Lord's Soul"],
];
export const SERIES_ORDER = SERIES_LIST.map(([, en]) => en);
export const SERIES_KEYS = SERIES_LIST.map(([key]) => key);
export const SERIES_COUNT = SERIES_LIST.length;
export const GROUPS = GROUP_LIST.map(([, en]) => en);
export const GROUP_KEYS = GROUP_LIST.map(([key]) => key);
export const GROUP_COUNT = GROUP_LIST.length;
// What a target that asks for 'either' takes; the nearest 霸主之魂 is also looked for with these two.
export const EITHER = ['gore', 'gogma'];
export const LORDS_SOUL = GROUP_KEYS.indexOf('soul');
