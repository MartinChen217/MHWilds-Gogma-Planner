// What the server and the public page (site/) use of the planner: settings in, plan out, and the tables the page needs to draw its controls.
import { WEAPONS, ATTRIBUTES, IMPACT_ONLY, CATEGORIES, POOLS, PRESETS, GOGMA_BONUSES, SERIES_LIST, EITHER, GROUPS, GROUP_KEYS, LORDS_SOUL, TABLES_SOURCE } from './tables.mjs';
import { MAX_TARGETS, MAX_COUNTER } from './settings.mjs';
import { HORIZON } from './plan.mjs';

export { planRoutes } from './plan.mjs';
export { normalizePlanner, emptyPlanner } from './settings.mjs';

// Said when settings are sent that were changed in another tab since the page read them: nothing of the change is stored.
export const CHANGED_ELSEWHERE = '抽選規劃剛在別的分頁改過，這次的修改沒有存。畫面已經換成最新的內容，請再改一次。';

export const plannerTables = {
  weapons: Object.fromEntries(Object.entries(WEAPONS).map(([key, w]) => [key, w.zh])),
  kinds: Object.fromEntries(Object.entries(WEAPONS).map(([key, w]) => [key, w.kind])),
  attributes: Object.fromEntries(Object.entries(ATTRIBUTES).map(([key, a]) => [key, a.zh])),
  impactOnly: IMPACT_ONLY,
  categories: Object.fromEntries(Object.entries(CATEGORIES).map(([key, c]) => [key, { zh: c.zh, name: c.name, cap: c.forgeCap, ...(c.ammo ? { ammo: c.ammo } : {}) }])),
  pools: POOLS, presets: PRESETS, // by kind of weapon, then with an element ('element') or without ('raw')
  bonuses: GOGMA_BONUSES.map(b => ({ id: b.id, category: b.category, tier: b.tier, ex: b.ex })),
  series: Object.fromEntries(SERIES_LIST), either: EITHER,
  groups: GROUPS, groupKeys: GROUP_KEYS, lordsSoul: LORDS_SOUL,
  horizon: HORIZON, maxTargets: MAX_TARGETS, maxCounter: MAX_COUNTER, source: TABLES_SOURCE,
};
