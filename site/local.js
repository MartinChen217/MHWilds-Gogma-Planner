// The settings of the public page. They are in the visitor's browser, in place of the service of 獵裝筆記 (server.mjs): public/planner.js asks in
// the same way and gets the same answers, worked out here.
import { planRoutes, normalizePlanner, emptyPlanner, plannerTables, CHANGED_ELSEWHERE } from '../lib/planner/index.mjs';

export const KEY = 'mhws-pl-settings', ASIDE = `${KEY}-unreadable`;

// A place that keeps nothing when the page is closed, for a browser that does not let the page keep anything.
export function memory() { const kept = new Map(); return { getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); } }; }

// storage: localStorage or memory(). -> api(url, method, data), as createApi of public/service.js makes it for the service.
export function createLocal(storage) {
  const read = () => { const text = storage.getItem(KEY); return text === null ? emptyPlanner() : normalizePlanner(JSON.parse(text)); };
  const stampOf = planner => JSON.stringify(planner);
  // through text, as from the service: nothing the page holds is shared with what is worked out next
  const answer = (planner, more = {}) => JSON.parse(JSON.stringify({ planner, stamp: stampOf(planner), plan: planRoutes(planner), ...more }));
  return async function api(url, method = 'GET', data) {
    if (url !== '/api/planner') throw new Error('操作失敗');
    if (method === 'GET') return answer(read(), { tables: plannerTables });
    const planner = normalizePlanner(data.planner);
    if (data.stamp !== stampOf(read())) throw Object.assign(new Error(CHANGED_ELSEWHERE), { stale: true });
    try { storage.setItem(KEY, JSON.stringify(planner)); } catch { throw new Error('瀏覽器沒有存下這次的修改（空間可能滿了）。請先按「匯出」存一份。'); }
    return answer(planner);
  };
}

// Settings that cannot be read are put aside, so the page opens and nothing is thrown away. Says whether there were any.
export function putAside(storage) {
  const text = storage.getItem(KEY);
  try { if (text !== null) normalizePlanner(JSON.parse(text)); return false; } catch { storage.setItem(ASIDE, text); storage.setItem(KEY, JSON.stringify(emptyPlanner())); return true; }
}
