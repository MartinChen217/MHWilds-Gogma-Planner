// 獵裝筆記 · 抽選規劃 (roll planner for Artian / Gogma weapons). The settings live on the server (state.planner);
// every change is saved there and the routes come back recomputed (lib/planner). This file only draws them.

import { counterOf, forgeLanes, nextSteps, recordRoll, setCounter, takeBack, waySteps } from './planner/next.mjs';
import { MAX_SEED, correctSeed, readSeed, recordOf, switchSeed } from './planner/seeds.mjs';

let app;            // helpers from app.js: api, esc, toast, zhOf, render, openDialog, closeDialog, error, store
                    // and site, only on the public page (site/main.js): {head, start, foot, newWeapon}, what that one has in place of ours
let data = null;    // {planner, stamp, plan, tables} from /api/planner; stamp: which version of the settings this is
let pendingImport = null;
// editing: weapons whose settings are open on a phone, where opening a weapon shows its results first; rules: the schedule and filters there
const ui = { open: new Set(), editing: new Set(), rules: false, keepOpen: new Set(), sort: 'priority', dir: 'asc', hideDone: false, forgeWeapon: 'cb' };
const STAGES = ['forge', 'reset', 'skill'];
const STAGE_NAME = { forge: '製作', reset: '復原強化', skill: '技能重抽' };
const STAGE_SHORT = { forge: '製作', reset: '強化', skill: '技能' }; // where there is little room
const CATS = ['attack', 'element', 'affinity', 'sharpness'];

export function initPlanner(helpers) {
  app = helpers;
  ui.hideDone = app.store.get('mhws-pl-hide-done', '') === '1';
  ui.forgeWeapon = app.store.get('mhws-pl-forge-weapon', 'cb');
}
export async function openPlanner() { data = await app.api('/api/planner'); if (!data.tables.weapons[ui.forgeWeapon]) ui.forgeWeapon = 'cb'; }
// What another tab changed meanwhile; says whether there is something new to draw.
export const refreshPlanner = () => queued(async () => { const old = data?.stamp; await openPlanner(); return old !== data.stamp; });

// ---------------------------------------------------------------- helpers
const esc = v => app.esc(v);
const T = () => data.tables;
const num = n => Number(n).toLocaleString('en-US');
const zh = en => app.zhOf(en) || en;
const option = (value, label, current) => `<option value="${esc(value)}" ${String(value) === String(current ?? '') ? 'selected' : ''}>${esc(label)}</option>`;
// What a weapon can have depends on its kind and on whether it has an element: a bow has no sharpness, a bowgun no element. On a bowgun sharpness is 裝填.
const byKind = (table, t) => table[T().kinds[t.weapon]][t.attr === 'none' ? 'raw' : 'element'];
const catsOf = t => CATS.filter(k => byKind(T().pools, t).includes(k));
const catName = (k, t) => T().kinds[t.weapon] === 'bowgun' && T().categories[k].ammo || T().categories[k]; // {zh: one character, name}
// The five slots a weapon starts with, as the server gives them to one without any.
const usualCounts = t => ({ ...(t.phial === 'impact' ? byKind(T().presets, t).find(c => !c.element) : byKind(T().presets, t)[0]) });
const shapeKey = c => CATS.map(k => c[k]).join(''); // each at most 5: one digit
const countsOf = key => Object.fromEntries(CATS.map((k, i) => [k, Number(key[i])]));
const shapeText = (c, t) => CATS.filter(k => c[k] > 0).map(k => `${c[k]}${catName(k, t).zh}`).join('') || '未設定';
// A target's counts are the least of each category; the slots left over are "不指定".
const freeSlots = c => 5 - CATS.reduce((sum, k) => sum + c[k], 0);
const layoutText = (t, c = t.counts) => { const free = freeSlots(c), shape = shapeText(c, t); return free >= 5 ? '五格不指定' : free > 0 ? `${shape}＋${free}不指定` : shape; };
// One slot more or less of a bonus (by: 1 or -1), as far as the weapon can have it and there is one left.
function addSlot(t, k, by) {
  if (by < 0 ? t.counts[k] > 0 : freeSlots(t.counts) > 0 && catsOf(t).includes(k) && t.counts[k] < T().categories[k].cap) t.counts[k] += by;
}
// 常用: what the user has added for this type of weapon (planner.usual), as far as this one can have it. There are none before that.
const usualChoices = (planner, t) => { const can = catsOf(t); return (planner.usual[t.weapon] ?? []).filter(c => CATS.every(k => !c[k] || can.includes(k))); };
const bonusOf = id => T().bonuses.find(b => b.id === id);
const bonusShort = (id, t) => { const b = bonusOf(id); return `${catName(b.category, t).zh}${b.tier}`; };
const bonusFull = (id, t) => { const b = bonusOf(id); return `${catName(b.category, t).name}${b.tier}`; };
const targetName = t => `${T().attributes[t.attr]}・${T().weapons[t.weapon]}`;
const laneName = (stage, t) => stage === 'forge' ? `${T().weapons[t.weapon]}製作` : STAGE_NAME[stage];
const phialName = t => t.weapon !== 'cb' ? null : t.phial === 'impact' ? '榴彈瓶' : '強屬性瓶';
// A weapon is told at a glance in layers: the background is its group (five of them, planner.css), one character on a tile its type; the edge,
// the glow beside it and the chip are its phial. The word of its element has its own colour as well.
const MARK = { gs: '大', ls: '太', sns: '單', db: '雙', hammer: '錘', hh: '笛', lance: '長', gl: '銃', sa: '斬', cb: '充', ig: '棍', lbg: '輕', hbg: '重', bow: '弓' };
export const markHtml = t => `<span class="pl-mark" aria-hidden="true">${MARK[t.weapon]}</span>`; // the name is said beside it, or by the button it is on
const look = t => `w-${t.weapon}${phialName(t) ? ` phial-${t.phial}` : ''} el-${t.attr}`;
const nameHtml = t => `<span class="pl-el">${esc(T().attributes[t.attr])}</span>・${esc(T().weapons[t.weapon])}`;
const phialChip = t => phialName(t) ? `<span class="chip pl-phial">${phialName(t)}</span>` : '';
const EITHER = '巨戟龍或黑蝕龍';
const seriesText = t => t.series === 'any' ? '系列技能不限' : t.series === 'either' ? EITHER : zh(T().series[t.series]);
const groupZh = key => zh(T().groups[T().groupKeys.indexOf(key)]);
// After another type of weapon or attribute was chosen: what this one cannot have goes.
function fit(t) {
  const can = catsOf(t);
  if (CATS.some(k => t.counts[k] && !can.includes(k))) t.counts = usualCounts(t);
  t.source = t.source.map(c => can.includes(c) ? c : null);
  t.keep = t.keep.map(id => id !== null && can.includes(bonusOf(id).category) ? id : null);
}
// All types of weapon, those in the list first: each has a counter of forging.
const forgeOrder = () => [...new Set([...forgeLanes(data.planner), ...Object.keys(T().weapons)])];
const allDone = t => STAGES.every(s => t.done[s]);
const unit = stage => stage === 'forge' ? '把' : '次';
// The weapons picked to be planned, by id; none: all of them. The others are put away.
const picks = planner => planner.only ?? []; // settings stored before there was such a list have none

// The type of weapon whose counter of forging is shown.
export function showForge(weapon) { ui.forgeWeapon = weapon; app.store.set('mhws-pl-forge-weapon', weapon); }
export const settings = () => data.planner;
export function redraw() {
  const focus = document.activeElement?.id;
  app.render();
  if (focus) document.getElementById(focus)?.focus({ preventScroll: true });
}
// One request after the other: each change is made to the settings as the one before left them. The page is drawn again only after the last
// of them: earlier, a counter that has gone on meanwhile (an arrow key held down) would be put back, and the next step would count from there.
let last = Promise.resolve(), waiting = 0;
const queued = run => { const turn = last.then(run); last = turn.catch(() => {}); return turn; };
// Save a change to the settings; the server answers with the settings as stored and the new routes. It refuses one made to settings
// that were changed in another tab meanwhile: the page then shows those, and nothing of this change is stored. wanted: asked when its turn
// comes, whether it is still to be stored.
export const save = (change, wanted = () => true) => { waiting++; return queued(async () => {
  try {
    if (!wanted()) return;
    const next = structuredClone(data.planner);
    change(next);
    data = { ...data, ...await app.api('/api/planner', 'PUT', { planner: next, stamp: data.stamp }) };
  } catch (error) { if (error.stale) { await openPlanner(); app.closeDialog(); } throw error; } // a dialog would show what is no longer so
  finally { if (!--waiting) redraw(); }
}); };
const find = (planner, id) => planner.targets.find(t => t.id === id);
// 復原 of what belongs to one seed. Not once another one is in use (changed to in another tab): it would change that one's numbers.
const undoIn = (seed, change) => () => save(p => { if (p.seed !== seed) throw new Error('基準種子後來換過了，不能直接復原。'); change(p); });
// Puts a weapon at another place of the list (0: the first; place: the place it has -> the one it gets); the others keep their order.
// Gives both places, null when it is gone.
function moveTarget(planner, id, place) {
  const from = planner.targets.findIndex(t => t.id === id); if (from < 0) return null;
  const to = Math.max(0, Math.min(place(from), planner.targets.length - 1)), [t] = planner.targets.splice(from, 1);
  planner.targets.splice(to, 0, t);
  return {from, to};
}
// 復原 of what left nothing picked: the picks from before are there again, and what was picked or added since stays in. known: the ids there were then.
const pickAgain = (planner, before, known) => { planner.only = [...before, ...(picks(planner).length ? planner.only : planner.targets.map(t => t.id).filter(id => !known.includes(id)))]; };
// A weapon by its name, with the phial when another one in the list is called the same.
const ownName = (planner, t) => `${targetName(t)}${phialName(t) && planner.targets.some(x => x.id !== t.id && targetName(x) === targetName(t)) ? ` ${phialName(t)}` : ''}`;

// ---------------------------------------------------------------- page
export function plannerView() {
  if (!data) return '<div class="loading">正在讀取抽選規劃…</div>';
  const { planner, plan } = data, n = planner.targets.length;
  const head = app.site ? app.site.head(planner) : `<header class="page-head"><div><h1>抽選規劃</h1><p class="page-meta">${n ? `${n} 把目標 · ` : ''}往後預測 ${num(T().horizon)} 次</p></div>
    <div class="page-actions"><button class="ghost" data-action="pl-import">匯入舊版設定</button>${n ? `<button class="ghost" data-action="pl-export"${picks(planner).length ? ` title="只匯出選的 ${picks(planner).length} 把"` : ''}>匯出路線</button>` : ''}</div></header>`;
  if (app.site && !n) return head + app.site.start(planner) + about();
  // what is used while scrolling the list stays on screen, in one block: counters, add, schedule and filters
  const strip = `<div class="pl-strip${ui.rules ? ' rules' : ''}">${counters(planner)}${n ? toolbar(planner) : ''}</div>`;
  if (!n) return head + strip + `<section class="panel"><p class="plan-summary">還沒有武器目標</p><p class="hint">先在上方填入基準種子和目前的三個計數，再按「新增武器」。用過舊的單檔規劃器的話，按「匯入舊版設定」選它存下來的 JSON，目標、計數和完成狀態會一起帶進來。</p></section>` + about();
  return head + strip + pickBar(planner) + (plan.ready ? nextCards(planner, plan) + summary(planner, plan) : '<div class="notebar warn">還沒有基準種子，無法預測。請按上方的「基準種子」，填入這個存檔的種子。</div>') + table(planner, plan) + about();
}

function counters(planner) {
  const w = ui.forgeWeapon, c = planner.counters, max = T().maxCounter;
  const box = (id, label, value, attrs) => `<label class="pl-counter" for="${id}">${label}<input id="${id}" class="pl-num" type="number" inputmode="numeric" min="0" max="${max}" step="1" value="${value ?? ''}" placeholder="未填" ${attrs}></label>`;
  return `<section class="pl-counters" aria-label="目前計數">
    <div class="pl-counters-title"><strong>目前計數</strong><span class="hint">填入遊戲內目前的次數，下方路線會立刻重排。</span></div>
    <div class="pl-counter"><label for="pl-c-forge">製作</label><div class="pl-forge"><select id="pl-forge-weapon" data-pl="forge-weapon" aria-label="製作計數的武器種類">${forgeOrder().map(k => option(k, T().weapons[k], w)).join('')}</select>
      <input id="pl-c-forge" class="pl-num" type="number" inputmode="numeric" min="0" max="${max}" step="1" value="${c.forge[w] ?? ''}" placeholder="未填" data-pl="counter" data-type="forge"></div></div>
    ${box('pl-c-reset', '復原強化', c.reset, 'data-pl="counter" data-type="reset"')}
    ${box('pl-c-skill', '技能重抽', c.skill, 'data-pl="counter" data-type="skill"')}
    <div class="pl-counter pl-seed">基準種子<button id="pl-seed" data-action="pl-seed" aria-haspopup="dialog" aria-label="${planner.seed === null ? '填入基準種子' : `基準種子 ${planner.seed}，更換`}">${planner.seed ?? '未填'}</button></div>
    <button class="primary pl-add" data-action="pl-add">＋ 新增武器</button>
  </section>`;
}

// Which weapons are planned: one small button each, in the colours of the list. The others stay in this row only: they are not listed, take no
// roll, and keep their settings. 全部都排 has its place also while there is nothing to go back from, so no number moves when one is picked.
const pickName = (t, i) => `<span class="pl-pick-no">${i + 1}</span>${markHtml(t)}<span class="pl-el">${esc(T().attributes[t.attr])}</span>`;
function pickBar(planner) {
  const only = picks(planner), button = (t, i) => {
    const on = only.includes(t.id), name = `第 ${i + 1} 把 ${targetName(t)}${phialName(t) ? ` ${phialName(t)}` : ''}${allDone(t) ? '，已完成' : ''}`;
    return `<button class="pl-pick ${look(t)}${allDone(t) ? ' done' : ''}" id="pl-pick-${esc(t.id)}" data-action="pl-pick" data-id="${esc(t.id)}" aria-pressed="${on}" aria-label="${esc(name)}" title="${esc(name)}&#10;${on ? '正在排，再點一次就先收著' : only.length ? '先收著，點一下就一起排' : '點一下就只排這一把，可以再加其他的'}">${pickName(t, i)}</button>`;
  };
  return planner.targets.length < 2 ? '' : `<section class="panel pl-picks${only.length ? ' few' : ''}" aria-label="選武器"><strong>${only.length ? `只排 ${only.length} 把` : '選武器'}</strong>
    <div class="pl-picks-list">${planner.targets.map(button).join('')}</div><button class="small pl-picks-all" id="pl-pick-all" data-action="pl-pick-all">全部都排</button></section>`;
}

// What to do next in the game: the roll marked 下一個 of each sequence, together above the table. 抽到了 records it as done.
function nextCards(planner, plan) {
  const steps = nextSteps(planner, plan);
  if (!steps.length) return '';
  const card = ({ stage, index, target: t, roll }) => `<article class="pl-next-card ${look(t)}">
      <div class="pl-next-seq">${laneName(stage, t)}<span class="hint">第 ${index + 1} 把${stage !== 'forge' && !t.done.forge ? ' · 製作未完成' : ''}</span></div>
      <div class="pl-next-title">${markHtml(t)}<button class="pl-next-name" data-action="pl-goto" data-id="${esc(t.id)}" title="在下面的表格找到這一把">${nameHtml(t)}</button>${phialChip(t)}</div>
      <div class="pl-next-line"><div class="pl-go"><b>+${num(roll.n)} ${unit(stage)}</b><span>→ 計數</span><b>${num(roll.after)}</b></div>
        <button class="small" id="pl-got-${stage}-${stage === 'forge' ? t.weapon : 'all'}" data-action="pl-got" data-id="${esc(t.id)}" data-stage="${stage}" aria-label="抽到了：${esc(targetName(t))}的${STAGE_NAME[stage]}">抽到了</button></div>
      <div class="pl-result">${rollResult(planner, stage, roll, t)}</div>
    </article>`;
  return `<section class="panel pl-next" aria-label="下一步"><div class="pl-next-head"><h2>下一步</h2><span class="hint">抽到後按「抽到了」：自動勾完成，上面的計數也跟著改。</span></div>
    <div class="pl-next-cards">${steps.map(card).join('')}</div>${wayLines(planner, plan)}</section>`;
}
// Before these come rolls that a weapon put away could take: which, how far, and 抽到了 for each (the weapon is in no list where it could be ticked).
// The place in the line is in the id: the one after it takes its place, as in the cards.
function wayLines(planner, plan) {
  return waySteps(planner, plan).map(({ stage, next, steps }) => {
    const one = ({ index, target: t, roll }, k) => `<span class="pl-way-one" title="會抽到：${esc(rollText(stage, roll, t))}"><span class="pl-pick ${look(t)}">${pickName(t, index)}<span>・${esc(T().weapons[t.weapon])}</span></span>
      <span>+${num(roll.n)} ${unit(stage)} → <b>${num(roll.after)}</b></span>${howText(planner, stage, roll)}
      <button class="small" id="pl-way-${stage}-${stage === 'forge' ? t.weapon : 'all'}-${k}" data-action="pl-got" data-id="${esc(t.id)}" data-stage="${stage}" aria-label="抽到了：${esc(targetName(t))}的${STAGE_NAME[stage]}">抽到了</button></span>`;
    return `<div class="pl-way"><span><b>順路</b> ${laneName(stage, steps[0].target)}抽到第 ${next + 1} 把之前，會先經過收著的武器要的結果：</span>${steps.map(one).join('')}</div>`;
  }).join('');
}

function summary(planner, plan) {
  const s = plan.summary, few = picks(planner).length, parts = [`<span class="attn">已完成 ${s.finished} / ${s.visible} 把</span>`];
  if (few) parts.unshift(`<span class="attn">只排 ${few} 把</span><span class="pl-sum">其他 ${planner.targets.length - few} 把先收著，設定都留著</span>`);
  const lanes = [...forgeOrder().map(w => [`${T().weapons[w]}製作`, s.forge[w], '做完', 'forge', w]), ['復原強化', s.reset, '做完', 'reset'], ['技能', s.skill, '抽完', 'skill']];
  const blank = lanes.filter(([, lane, , stage, weapon]) => lane.pending && counterOf(planner, stage, { weapon }) === null).map(([name]) => name);
  if (blank.length) parts.push(`<span class="attn muted">還沒填計數：${blank.join('、')}</span>`);
  for (const [name, lane, verb, stage] of lanes) {
    if (!lane.pending || blank.includes(name)) continue;
    if (lane.unsolved.length) parts.push(`<button class="attn attn-button bad" data-action="pl-goto" data-id="${esc(lane.unsolved[0])}">${name} ${lane.unsolved.length} 把無解</button>`);
    else parts.push(`<span class="pl-sum">${name}全部${verb}：計數 ${num(lane.last)}</span>`);
    if (lane.savedOverStrict > 0) parts.push(`<span class="attn muted">${STAGE_NAME[stage]}比嚴格順序省 ${num(lane.savedOverStrict)} 次</span>`);
  }
  if (s.visible && s.finished === s.visible) parts.push('<span class="attn muted">全部完成</span>');
  return `<section class="attention pl-summary" aria-label="進度摘要">${parts.join('')}</section>`;
}

// On a phone the schedule and the filters are one line that says what is chosen, and opens them.
const MODES = [['flexible', '智慧省次數'], ['strict', '嚴格順序']], KEEPS = [['off', '只用重置加成'], ['mixed', '重置＋保留'], ['only', '只看保留加成']];
function toolbar(planner) {
  const chosen = [[MODES, planner.mode], [KEEPS, planner.keep]].map(([items, now]) => items.find(([v]) => v === now)[1]).concat(ui.hideDone ? '隱藏已完成' : []).join('・');
  const seg = (action, current, items) => `<div class="segmented">${items.map(([v, label]) => `<button data-action="${action}" data-value="${v}" aria-pressed="${v === current}">${label}</button>`).join('')}</div>`;
  return `<button class="pl-rules" id="pl-rules" data-action="pl-rules" aria-expanded="${ui.rules}"><span>排法：${chosen}</span><i aria-hidden="true">${ui.rules ? '⌃' : '⌄'}</i></button><div class="toolbar pl-toolbar">
    <span class="inline-label"><span class="hint">排程</span>${seg('pl-mode', planner.mode, MODES)}</span>
    <span class="inline-label"><span class="hint">復原來源</span>${seg('pl-keep', planner.keep, KEEPS)}</span>
    <label class="check-label pl-right"><input type="checkbox" id="pl-hide-done" data-pl="hide-done" ${ui.hideDone ? 'checked' : ''}>隱藏已完成的武器</label>
  </div>`;
}

const HIDDEN_REASON = { 'forge-pending': '製作未完成', 'reset-done': '復原強化已完成', 'source-missing': '沒填現有五格', 'source-incomplete': '現有五格沒填滿', 'source-mismatch': '現有五格和加成配置不符' };
function table(planner, plan) {
  let list = planner.targets.map((t, i) => ({ t, i, row: plan.rows[i] }));
  const hidden = list.filter(x => x.row.hidden && x.row.hidden !== 'put-away');
  list = list.filter(x => !x.row.hidden && !(ui.hideDone && allDone(x.t)));
  const dir = ui.dir === 'desc' ? -1 : 1;
  if (ui.sort === 'priority') list.sort((a, b) => dir * (a.i - b.i));
  else {
    // rolls still to do first (by distance), then finished stages, then the ones without a roll
    const rank = x => x.row[ui.sort]?.status === 'planned' ? 0 : x.t.done[ui.sort] ? 1 : 2;
    list.sort((a, b) => rank(a) - rank(b) || (rank(a) ? 0 : dir * (a.row[ui.sort].n - b.row[ui.sort].n)) || a.i - b.i);
  }
  const th = (key, label, short, sub = '') => `<button class="pl-th ${ui.sort === key ? 'on' : ''}" data-action="pl-sort" data-key="${key}" aria-label="依${label}排序"><span class="pl-full">${label}</span><span class="pl-short">${short}</span>${sub ? `<span class="pl-sub">${sub}</span>` : ''}<i aria-hidden="true">${ui.sort === key ? (ui.dir === 'asc' ? '↑' : '↓') : ''}</i></button>`;
  const notice = hidden.length ? `<div class="notebar pl-hidden">只看保留加成：有 ${hidden.length} 把武器現在不能用保留加成，沒有列出（${Object.entries(HIDDEN_REASON).map(([k, text]) => [text, hidden.filter(x => x.row.hidden === k).length]).filter(x => x[1]).map(([text, count]) => `${text} ${count} 把`).join('、')}）。</div>` : '';
  const rows = list.map(x => rowHtml(planner, x.t, x.i, x.row)).join('') || `<p class="quiet">${hidden.length ? `${picks(planner).length ? '選的武器裡' : ''}沒有可以用保留加成的武器。要用保留加成，武器的製作要勾選完成，並填上現有五格。` : '已完成的武器都收起來了。'}</p>`;
  return `${notice}<section class="panel pl-table" aria-label="武器目標與抽選路線"><div class="pl-inner">
    <div class="pl-line pl-head"><span class="pl-sortby">排序</span>${th('priority', '優先／武器', '優先')}${th('forge', '製作', STAGE_SHORT.forge, '機械生產加成')}${th('reset', '復原強化', STAGE_SHORT.reset, '復原加成')}${th('skill', '系列／團體技能', STAGE_SHORT.skill)}</div>
    ${rows}</div></section>`;
}

// The number of a row is a list too (it lies over the number, unseen until it is opened): every place, and what stands there now.
const placeList = (planner, t, i, where = '') => planner.targets.length < 2 ? '' : `<select class="pl-move" id="pl-pos${where}-${esc(t.id)}" data-pl="move" data-id="${esc(t.id)}" aria-label="${esc(ownName(planner, t))}：第 ${i + 1} 位，改成第幾位" title="改成第幾位">${planner.targets.map((x, k) =>
  option(k, `第 ${k + 1} 位（${k === i ? '目前的位置' : `現在是 ${ownName(planner, x)}${allDone(x) ? '，已完成' : ''}`}）`, i)).join('')}</select>`;
function rowHtml(planner, t, i, row) {
  const done = allDone(t), open = ui.open.has(t.id);
  const brief = [row.countsValid ? layoutText(t) : '加成配置不成立', seriesText(t), t.group === 'any' ? null : `需${groupZh(t.group)}`].filter(Boolean).join(' · ');
  const stages = done ? `<div class="pl-alldone"><span aria-hidden="true">✓</span>三個階段都已完成</div>` : STAGES.map(s => stageCell(planner, t, s, row[s])).join('');
  return `<div class="pl-row ${look(t)} ${done ? 'done' : ''} ${open ? 'open' : ''}${open && ui.editing.has(t.id) ? ' editing' : ''}" id="pl-row-${esc(t.id)}">
    <div class="pl-line">
      <div class="pl-first">${placeList(planner, t, i)}<button class="pl-weapon" data-action="pl-toggle" data-id="${esc(t.id)}" aria-expanded="${open}"><span class="pl-no">${i + 1}</span>${markHtml(t)}<span class="pl-name"><b>${nameHtml(t)}${phialChip(t)}</b><span>${esc(brief)}</span>${done ? '<span class="pl-fin">✓ 已完成</span>' : ''}</span></button></div>
      ${stages}
      <button class="icon-button pl-chevron" data-action="pl-toggle" data-id="${esc(t.id)}" aria-expanded="${open}" aria-label="${open ? '收合' : '展開'}：${esc(ownName(planner, t))}">${open ? '⌃' : '⌄'}</button>
    </div>${open ? moreBar(planner, t, i) + editor(planner, t, i) : ''}</div>`;
}
// On a phone a weapon is opened in two steps: what it will get and these buttons, then its settings. Wider, the settings are there right away.
const moreBar = (planner, t, i) => `<div class="pl-more"><button class="small" id="pl-edit-${esc(t.id)}" data-action="pl-edit" data-id="${esc(t.id)}" aria-expanded="${ui.editing.has(t.id)}">${ui.editing.has(t.id) ? '收起設定' : '改設定'}</button>${planner.targets.length < 2 ? '' : `<span class="pl-more-move">移動順序${placeList(planner, t, i, '-more')}</span>`}</div>`;

// Where 霸主之魂 comes up next with either series, whatever this weapon is to get. Only to be looked at: nothing is planned by it. The roll
// planned is left out, it says so itself. Only the first 霸主之魂 of all weapons (they share the counter) has a frame: the whole note, or the chip of the roll planned.
const seriesShort = key => zh(T().series[key]).split(/[的之]/)[0]; // 巨戟龍的啟示錄 -> 巨戟龍
const firstSoul = () => Math.min(...data.plan.rows.flatMap(r => (r.skill?.souls ?? []).map(x => x.n)));
function soulNote(planner, s) {
  const shown = s.souls.filter(x => x.n !== s.n), list = shown.map(x => {
    const other = planner.targets.findIndex(t => t.id === x.taken);
    return `<li>${esc(seriesShort(x.series))} +${num(x.n)} → <b>${num(x.after)}</b>${other < 0 ? '' : ` <span title="${esc(ownName(planner, planner.targets[other]))}">已排給第 ${other + 1} 把</span>`}</li>`;
  });
  return list.length ? `<div class="pl-souls${shown[0].n === firstSoul() ? ' near' : ''}" title="從目前的計數往後，最近一次抽到霸主之魂的位置。只供參考，不影響排程。"><span>${esc(zh(T().groups[T().lordsSoul]))}</span><ul>${list.join('')}</ul></div>` : '';
}
const NONE_REASON = { 'counts-invalid': '加成配置不成立', 'source-missing': '要先填現有五格，才能預測保留加成', 'source-incomplete': '現有五格要填滿五格', 'source-mismatch': '現有五格和加成配置不符', 'keep-incompatible': '想要的五格和現有五格不符' };
// How a reinforcement is to be done, when both ways are looked at.
const howText = (planner, stage, s) => stage === 'reset' && planner.keep !== 'off' ? `<span class="pl-how">${s.mode === 'keep' ? '保留加成' : '重置加成'}</span>` : '';
// What a roll gives: the five categories forged, the five bonuses with their tiers, or the two skills. rollText: in one line without colours.
const rollText = (stage, s, t) => stage === 'forge' ? s.cats.map(c => catName(c, t).zh).join(' ') : stage === 'reset' ? s.ids.map(id => bonusShort(id, t)).join(' ') : `${zh(T().series[s.series])}／${zh(T().groups[s.group])}`;
function rollResult(planner, stage, s, t) {
  if (stage === 'forge') return s.cats.map(c => `<span class="chip">${catName(c, t).zh}</span>`).join('');
  if (stage === 'reset') return s.ids.map(id => `<span class="chip ${bonusOf(id).ex ? 'pl-ex' : ''}">${bonusShort(id, t)}</span>`).join('') + howText(planner, stage, s);
  return `<span>${esc(zh(T().series[s.series]))}</span>${s.soul ? `<span class="chip teal${s.n === firstSoul() ? ' near' : ''}">${esc(zh(T().groups[s.group]))}</span>` : `<span class="muted">／ ${esc(zh(T().groups[s.group]))}</span>`}`;
}
function stageCell(planner, t, stage, s) {
  const cell = (kind, html) => `<div class="pl-cell${kind}"><span class="pl-lab">${STAGE_SHORT[stage]}</span>${html}</div>`; // the label is seen where the columns have no head
  if (!s) return cell('', '');
  if (s.status === 'done') return cell(' pl-done', '<span>已完成</span>');
  if (s.status === 'none') {
    const horizon = stage === 'forge' ? data.plan.horizon.forge[t.weapon] : data.plan.horizon[stage];
    const why = !data.plan.ready ? '尚未填基準種子' : s.reason === 'counter-missing' ? `尚未填${stage === 'forge' ? T().weapons[t.weapon] + '的製作' : STAGE_NAME[stage]}計數` : NONE_REASON[s.reason];
    if (why) return cell(' pl-wait', `<span>${why}</span>`);
    return cell(' pl-none', `<b>${num(horizon)} ${unit(stage)}內無解</b>${stage === 'reset' && planner.keep === 'off' ? '<span class="pl-hint">可改用保留加成，或放寬加成配置</span>' : ''}`);
  }
  return cell(s.rank === 1 ? ' next' : '', `<div class="pl-go"><b>+${num(s.n)} ${unit(stage)}</b><span>→ 計數</span><b>${num(s.after)}</b>${s.rank === 1 ? '<span class="pl-tag">下一個</span>' : ''}</div><div class="pl-result">${rollResult(planner, stage, s, t)}</div>${stage === 'skill' ? soulNote(planner, s) : ''}`);
}

function editor(planner, t, i) {
  const id = esc(t.id), cb = t.weapon === 'cb', forced = cb && T().impactOnly.includes(t.attr);
  const options = (items, current) => items.map(([v, text]) => option(v, text, current)).join('');
  const sel = (field, label, inner, attrs = '') => `<label>${label}<select id="pl-f-${id}-${field}" data-pl="field" data-field="${field}" data-id="${id}" ${attrs}>${inner}</select></label>`;
  // the two series skills the planner began with, and one of either, stand first; in a long list the others are together below
  const nameOf = k => [k, zh(T().series[k])], series = `${option('any', '不限', t.series)}<optgroup label="常用">${options([...T().either.map(nameOf), ['either', EITHER]], t.series)}</optgroup><optgroup label="其他系列技能">${options(Object.keys(T().series).filter(k => !T().either.includes(k)).map(nameOf), t.series)}</optgroup>`;
  const groups = options([['any', '不限'], ...['soul', ...T().groupKeys.filter(k => k !== 'soul')].map(k => [k, `必須${groupZh(k)}`])], t.group);
  return `<div class="pl-editor">
    <div class="pl-fields">
      ${sel('weapon', '武器種類', options(Object.entries(T().weapons), t.weapon))}
      ${sel('attr', '屬性／異常', options(Object.entries(T().attributes), t.attr))}
      ${cb ? sel('phial', '瓶種', options([['element', '強屬性瓶'], ['impact', '榴彈瓶']], t.phial), forced ? 'disabled title="這個屬性的充能斧只有榴彈瓶"' : '') : ''}
      ${sel('series', '系列技能', series)}
      ${sel('group', '團體技能', groups)}
    </div>
    ${countsBox(planner, t, data.plan.rows[i].countsValid)}
    <div class="pl-doneline"><span class="hint">已完成的階段</span>${STAGES.map(s => `<label class="check-label"><input type="checkbox" id="pl-f-${id}-done-${s}" data-pl="done" data-stage="${s}" data-id="${id}" ${t.done[s] ? 'checked' : ''}>${STAGE_NAME[s].replace('重抽', '')}</label>`).join('')}
      <span class="pl-right pl-buttons"><button class="small" data-action="pl-up" data-id="${id}" ${i === 0 ? 'disabled' : ''}>上移</button><button class="small" data-action="pl-down" data-id="${id}" ${i === planner.targets.length - 1 ? 'disabled' : ''}>下移</button><button class="small danger ghost" data-action="pl-delete" data-id="${id}">刪除</button></span></div>
    ${keepBox(planner, t)}</div>`;
}

// 加成配置: how many slots of each bonus at least, the others are 不指定. A button that has nothing to do is only said to be so (aria-disabled):
// a disabled one would lose the focus.
function countsBox(planner, t, valid) {
  const id = esc(t.id), can = catsOf(t), free = freeSlots(t.counts), now = shapeKey(t.counts), choices = usualChoices(planner, t), nameOf = k => catName(k, t).name;
  const problems = [...(free < 0 ? [`目前共 ${5 - free} 格，最多 5 格`] : []), ...CATS.filter(k => t.counts[k] && !can.includes(k)).map(k => `${targetName(t)}沒有${nameOf(k)}加成`), ...can.filter(k => t.counts[k] > T().categories[k].cap).map(k => `${nameOf(k)}最多 ${T().categories[k].cap} 格（目前 ${t.counts[k]} 格）`)];
  const note = !valid ? `<p class="dialog-error">${esc(problems.join('；') || '加成配置不成立')}。</p>` : `<p class="hint">${free >= 5 ? '五格都不指定：抽到什麼都算符合。' : '不分順序、不管強化階級，每種都達到這個數量就算符合。'}</p>`;
  const button = (action, key, more, text) => `<button id="pl-f-${id}-${action}-${key}" data-action="pl-${action}" data-id="${id}" ${more}>${text}</button>`;
  const choice = counts => {
    const key = shapeKey(counts), text = esc(shapeText(counts, t));
    return `<span class="pl-own">${button('usual', key, `data-counts="${key}" aria-pressed="${key === now}" title="${esc(layoutText(t, counts))}"`, text)}${button('usual-drop', key, `data-counts="${key}" aria-label="從${esc(T().weapons[t.weapon])}的常用移除 ${text}" title="從常用移除"`, '×')}</span>`;
  };
  const add = valid && free < 5 && !choices.some(c => shapeKey(c) === now) ? button('usual-add', 'now', `class="pl-usual-add" data-counts="${now}" title="以後每把${esc(T().weapons[t.weapon])}都能一按就填好"`, `＋ 加入 ${esc(shapeText(t.counts, t))}`) : '';
  const step = k => {
    const n = t.counts[k], name = nameOf(k), { cap } = T().categories[k], full = !can.includes(k) ? `${targetName(t)}沒有${name}加成` : n >= cap ? `${name}最多 ${cap} 格` : free <= 0 ? '五格都填滿了，要先減一格' : '';
    const by = (way, sign, label, why) => button('count', `${k}-${way}`, `data-cat="${k}" data-by="${sign === '−' ? -1 : 1}" aria-label="${name}${label}" aria-disabled="${!!why}"${why ? ` title="${esc(why)}"` : ''}`, sign);
    return `<div class="pl-step${n ? ' on' : ''}" role="group" aria-label="${name} ${n} 格">${name.slice(0, 2)}<span>${by('less', '−', '少一格', n ? '' : `${name}已經是 0 格`)}<b>${n}</b>${by('more', '＋', '多一格', full)}</span></div>`;
  };
  return `<div class="pl-counts" role="group" aria-label="加成配置"><div class="pl-counts-head">加成配置<b>${esc(layoutText(t))}</b></div>
      <div class="pl-usual">常用${choices.map(choice).join('') + add || '<span class="hint">還沒有。填好格數就能加入。</span>'}</div>
      <div class="pl-steps">${CATS.filter(k => can.includes(k) || t.counts[k]).map(step).join('')}</div>${note}</div>`;
}

// Keep (保留加成): the weapon's current five categories in order, and optionally the tiers wanted.
function keepBox(planner, t) {
  const id = esc(t.id), open = ui.keepOpen.has(t.id), filled = t.source.filter(Boolean).length, wanted = t.keep.filter(x => x !== null), can = catsOf(t);
  const status = filled === 5 ? `現有五格：${t.source.map(c => catName(c, t).zh).join(' ')}` : filled ? `現有五格只填了 ${filled} 格` : t.done.forge ? '還沒填現有五格' : '還沒填現有五格（製作未完成時，會先用排到的那把的五格）';
  const want = wanted.length ? `想要：${wanted.map(b => bonusShort(b, t)).join(' ')}` : '想要的階級不限';
  const off = planner.keep === 'off' ? '「復原來源」選了只用重置加成，目前不會用到。' : '';
  const body = !open ? '' : `<div class="pl-keep-body">
    <p class="hint">現有五格：照武器上復原加成由上到下的順序，只選種類，不用管 Ⅱ／Ⅲ／EX。保留加成會留住每一格的種類，只重抽階級。</p>
    <div class="pl-five">${t.source.map((c, slot) => `<label>第 ${slot + 1} 格<select id="pl-f-${id}-source-${slot}" data-pl="source" data-slot="${slot}" data-id="${id}">${option('', '未設定', c)}${CATS.filter(k => k === c || can.includes(k)).map(k => option(k, catName(k, t).name, c)).join('')}</select></label>`).join('')}</div>
    <p class="hint">想要的五格：不分順序，可以重複；「不限」表示那一格什麼階級都可以。</p>
    <div class="pl-five">${t.keep.map((b, slot) => `<label>條件 ${slot + 1}<select id="pl-f-${id}-keep-${slot}" data-pl="keep" data-slot="${slot}" data-id="${id}">${option('', '不限', b)}${T().bonuses.filter(x => x.id === b || can.includes(x.category)).map(x => option(x.id, bonusFull(x.id, t), b)).join('')}</select></label>`).join('')}</div></div>`;
  return `<div class="pl-keep"><div class="pl-keep-head"><strong>保留加成</strong><span class="hint">${esc(status)} · ${esc(want)}${off ? ` · ${off}` : ''}</span><button class="small pl-right" data-action="pl-keep-toggle" data-id="${id}" aria-expanded="${open}">${open ? '收合' : '設定五格'}</button></div>${body}</div>`;
}

function about() {
  const src = T().source.checkedAgainstUpstream;
  const source = app.site ? '' : `
    <p class="hint">抽選演算法來自 Gogma Seed Finder（MIT 授權，apeshinzo78），其依據為 WiseHorror 的 Gogma Artian Roll Planner。${src ? `已對照上游 ${esc(src.committed)} 的版本。` : ''}所有計算都在這台電腦上完成。</p>`;
  return `<section class="panel pl-about"><details><summary>計算規則與限制</summary>
    <p class="hint">同一個計數位置只能給一把武器。智慧省次數會讓排在後面的目標先取得，以所有目標最早完成為準；多種排法一樣早時，清單上面的武器先拿到較早的位置。製作、復原強化、技能三條序列是各自排的，沒有一起最佳化。預測只往後算 ${num(T().horizon)} 次，算的是計數位置，不是素材成本。</p>
    <p class="hint">「選武器」點了哪幾把，就只排那幾把；其他的先收著，不列出，也不佔抽選結果，設定都留著。「順路」是抽到選的那幾把的下一個結果之前，會先經過的、收著的武器要的結果，只列現在就能抽的（復原強化和技能重抽要製作已完成）。順便拿了就按「抽到了」；不拿也不會影響選的那幾把。</p>
    <p class="hint">製作的計數每種武器各一個；復原強化（重置加成與保留加成共用）和技能重抽各一個，所有武器共用。保留加成尚未有實機驗證。製作有實機資料核對過的是大劍、長槍、弓、輕弩槍和重弩槍，其他武器用同一套算法。</p>
    <p class="hint">技能欄下面的「霸主之魂」，是從目前的計數往後，巨戟龍和黑蝕龍各自最近一次抽到它的位置，所有武器裡最近的那一次會框起來。只供參考，不影響排程。想要那一次，就把武器的系列技能和團體技能設成那個組合，路線會重排；排程用「嚴格順序」時，還要把它移到清單最前面。同一個位置只能給一把武器，寫著「已排給第 N 把」的，重排後不一定輪得到。</p></details>${source}</section>${app.site ? app.site.foot(src) : ''}`;
}

// The table's header row sticks right under the counter strip, however tall that is at this width.
export function plannerAfterRender() {
  const strip = document.querySelector('.pl-strip');
  if (strip) document.documentElement.style.setProperty('--pl-strip', `${strip.offsetHeight}px`);
}

// ---------------------------------------------------------------- events
let gotAt = 0; // when 抽到了 was last done
function flash(id) { const el = document.getElementById(`pl-row-${id}`); el?.classList.add('flash'); setTimeout(() => el?.classList.remove('flash'), 1600); return el; }
// Puts a weapon at another place. The page stays where it is, so the next one can be moved right away; the message says where it went.
async function moveTo(id, place) {
  let moved = null;
  await save(p => { moved = moveTarget(p, id, place); });
  if (!moved || moved.from === moved.to) return;
  flash(id);
  app.toast(`「${ownName(data.planner, find(data.planner, id))}」已從第 ${moved.from + 1} 位移到第 ${moved.to + 1} 位`, '復原', async () => { await save(p => { moveTarget(p, id, () => moved.from); }); flash(id); });
}
// A counter typed in, or moved by 1 with the arrow keys: saved right away, and the message says from what to what, with 復原. Several steps
// right after one another are one change. weapon: the type that is forged; the other sequences have one counter for all.
const shown = n => n === null ? '未填' : num(n), counterName = (stage, weapon) => `${laneName(stage, { weapon })}計數`;
let stepped = null; // the last change: {counter, from, to, at}
const newest = {};  // by counter: the number entered last. Of several that wait only this one is stored.
async function changeCounter(stage, weapon, to) {
  const t = { weapon }, name = counterName(stage, weapon); let was = to;
  newest[name] = to;
  await save(p => { was = counterOf(p, stage, t); setCounter(p, stage, t, to); }, () => newest[name] === to);
  if (was === to) return;
  const seed = data.planner.seed, counter = `${seed} ${name}`, now = Date.now();
  const from = stepped?.counter === counter && stepped.to === was && now - stepped.at < 3000 ? stepped.from : was;
  stepped = { counter, from, to, at: now };
  if (from === to) return app.toast(`${name}回到 ${shown(to)}`);
  app.toast(`${name} ${shown(from)} → ${shown(to)}`, '復原', undoIn(seed, p => {
    if (counterOf(p, stage, t) !== to) throw new Error(`${name}後來又改過，不能直接復原。`);
    setCounter(p, stage, t, from);
  }));
}

// ---- the seed. All routes hang on it, so it is changed in a dialog only and not in passing. The dialog lists the seeds that have numbers of
// their own, says what a typed one would do, and asks whether that is another save or the right number of this one.
const recordText = ({ counters: c, weapons }) => {
  const numbers = [...forgeOrder().map(w => [laneName('forge', { weapon: w }), c.forge[w] ?? null]), ['復原強化', c.reset], ['技能重抽', c.skill]].filter(([, n]) => n !== null).map(([name, n]) => `${name} ${num(n)}`);
  const done = weapons.reduce((sum, w) => sum + STAGES.filter(s => w.done[s]).length, 0);
  return [...numbers, ...(done ? [`已完成 ${done} 個階段`] : [])].join(' · ') || '還沒填計數';
};
function seedDialog() {
  const p = data.planner, first = p.seed === null, row = (r, buttons = '') => `<div class="pl-seed-row"><b>${r.seed}</b><span class="hint">${esc(recordText(r))}</span>${buttons}</div>`;
  app.openDialog(first ? '填入基準種子' : '更換基準種子', `<p class="hint dialog-sub">計數、已完成的階段和現有五格，每個種子各記一份；武器目標和順序共用。</p>
    ${first ? '' : `<div class="pl-seeds"><strong>目前的種子</strong>${row(recordOf(p))}</div>`}
    ${p.parked?.length ? `<div class="pl-seeds"><strong>記著的其他種子</strong>${p.parked.map(r => row(r, `<span class="pl-buttons"><button class="small" data-action="pl-seed-use" data-seed="${r.seed}" aria-label="切換到 ${r.seed}">切換</button><button class="small ghost danger" data-action="pl-seed-delete" data-seed="${r.seed}" aria-label="刪除 ${r.seed} 的紀錄">刪除</button></span>`)).join('')}</div>` : ''}
    <form id="pl-seed-form"><label>${first ? '這個存檔的種子' : '換成別的種子'}<input id="pl-seed-new" type="text" inputmode="numeric" autocomplete="off" placeholder="0 到 ${MAX_SEED}"></label><div id="pl-seed-what" aria-live="polite"></div></form>`,
    `<button class="ghost" data-action="close">取消</button><button class="primary" id="pl-seed-set" data-action="pl-seed-set" disabled>${first ? '儲存' : '更換'}</button>`);
  const form = document.getElementById('pl-seed-form');
  form.addEventListener('input', e => seedPreview(e.target.id === 'pl-seed-new'));
  form.addEventListener('submit', () => document.getElementById('pl-seed-set').click()); // Enter; does nothing as long as the button is off
  document.getElementById('pl-seed-new').focus();
}
// How the typed seed is to be taken: 'switch' or 'correct'; null as long as that is open.
function seedChoice() {
  const { what, seed } = readSeed(data.planner, document.getElementById('pl-seed-new').value);
  return { what, seed, how: { stored: 'switch', free: 'correct', new: document.querySelector('[name=pl-seed-how]:checked')?.value }[what] ?? null };
}
function seedPreview(typed) {
  const { what, seed } = seedChoice(), now = data.planner.seed, change = now === null ? '' : `<b>${now}</b> → <b>${seed}</b>：路線會全部重算。`;
  const choice = (how, title, text) => `<label class="radio"><input type="radio" name="pl-seed-how" value="${how}"><span><b>${title}</b><span class="hint">${text}</span></span></label>`;
  if (typed) document.getElementById('pl-seed-what').innerHTML = { none: '', bad: `<p class="dialog-error">種子是 0 到 ${MAX_SEED} 的整數。</p>`, same: '<p class="hint">這就是目前的種子。</p>', free: change && `<p class="notebar">${change}</p>`,
    stored: `<p class="notebar">${change}計數、已完成的階段和現有五格會換回這個種子記著的。</p>`,
    new: `<p class="notebar">${change}請選是哪一種：</p><div class="radios pl-seed-how">${choice('switch', '換成另一個存檔', `計數、已完成的階段和現有五格從空白開始。${now} 的會留著，換回來就在。`)}${choice('correct', `${now} 打錯了，改正數字`, '計數、已完成的階段和現有五格照舊。')}</div>` }[what];
  document.getElementById('pl-seed-set').disabled = !seedChoice().how;
}
// 復原 goes the same way back; what was entered for the new seed meanwhile is kept with that one.
async function changeSeed(how, seed) {
  const change = how === 'switch' ? switchSeed : correctSeed, from = data.planner.seed, mine = from === null ? recordOf(data.planner) : undefined;
  await save(p => change(p, seed));
  app.closeDialog();
  document.getElementById('pl-seed').focus({ preventScroll: true }); // drawn anew: the browser does not find it by itself
  app.toast(from === null ? `基準種子 ${seed} 已存好` : `基準種子 ${from} → ${seed}，計數和已完成的階段${how === 'switch' ? '也換成這個種子的' : '照舊'}`, '復原', undoIn(seed, p => change(p, from, mine)));
}
async function deleteSeed(seed) {
  let at = -1, gone = null;
  await save(p => { at = p.parked.findIndex(r => r.seed === seed); [gone] = at < 0 ? [] : p.parked.splice(at, 1); });
  seedDialog();
  if (gone) app.toast(`已刪除種子 ${seed} 的計數和勾選`, '復原', async () => {
    await save(p => { if (p.seed === seed || p.parked.some(r => r.seed === seed)) throw new Error(`種子 ${seed} 後來又有新的紀錄，不能直接復原。`); p.parked.splice(at, 0, gone); });
    if (document.getElementById('pl-seed-form')?.closest('dialog[open]')) seedDialog(); // the list with it again
  });
}

// The user's own usual slots, for all weapons of the type. The button pressed is gone afterwards: the focus goes to the one in its place.
const focusOn = (...ids) => ids.map(id => document.getElementById(id)).find(Boolean)?.focus({ preventScroll: true });
async function addUsual(id, key) {
  const t = find(data.planner, id), { weapon } = t;
  await save(p => { p.usual[weapon] = [...(p.usual[weapon] ?? []), countsOf(key)]; });
  focusOn(`pl-f-${id}-usual-${key}`);
  app.toast(`${T().weapons[weapon]}的常用已加入「${shapeText(countsOf(key), t)}」`);
}
async function dropUsual(id, key) {
  const t = find(data.planner, id), { weapon } = t, same = c => shapeKey(c) === key;
  let at = -1;
  await save(p => { const own = p.usual[weapon] ?? []; at = own.findIndex(same); p.usual[weapon] = own.filter(c => !same(c)); });
  focusOn(`pl-f-${id}-usual-add-now`, `pl-f-${id}-count-attack-less`);
  if (at >= 0) app.toast(`${T().weapons[weapon]}的常用已移除「${shapeText(countsOf(key), t)}」`, '復原', () => save(p => { const own = p.usual[weapon] ??= []; if (!own.some(same)) own.splice(at, 0, countsOf(key)); }));
}
export function openWeapon(id) { ui.open.add(id); ui.editing.add(id); }

export async function plannerAction(a, button) {
  const id = button.dataset.id, planner = data?.planner;
  if (!planner) return;
  switch (a) {
    case 'pl-toggle': ui.editing.delete(id); ui.open.has(id) ? ui.open.delete(id) : ui.open.add(id); return redraw();
    case 'pl-edit': ui.editing.has(id) ? ui.editing.delete(id) : ui.editing.add(id); return redraw();
    case 'pl-rules': ui.rules = !ui.rules; return redraw();
    case 'pl-keep-toggle': ui.keepOpen.has(id) ? ui.keepOpen.delete(id) : ui.keepOpen.add(id); return redraw();
    case 'pl-sort': { const key = button.dataset.key; if (ui.sort === key) ui.dir = ui.dir === 'asc' ? 'desc' : 'asc'; else { ui.sort = key; ui.dir = 'asc'; } return redraw(); }
    case 'pl-mode': return save(p => { p.mode = button.dataset.value; });
    case 'pl-keep': return save(p => { p.keep = button.dataset.value; });
    case 'pl-add': {
      if (planner.targets.length >= T().maxTargets) throw new Error(`武器目標最多 ${T().maxTargets} 把`);
      const weapon = app.site?.newWeapon(planner) ?? 'cb', attr = Object.keys(T().attributes).find(k => !planner.targets.some(t => t.weapon === weapon && t.attr === k)) || 'fire';
      const newId = crypto.randomUUID();
      openWeapon(newId);
      await save(p => { p.targets.push({ id: newId, weapon, attr }); if (picks(p).length) p.only.push(newId); }); // put away it would not be seen
      return document.getElementById(`pl-row-${newId}`)?.scrollIntoView({ block: 'nearest' });
    }
    case 'pl-pick': return save(p => { p.only = picks(p).includes(id) ? p.only.filter(x => x !== id) : [...picks(p), id]; });
    case 'pl-pick-all': {
      const before = picks(planner), known = planner.targets.map(t => t.id);
      await save(p => { p.only = []; });
      return app.toast('已改回全部都排', '復原', () => save(p => pickAgain(p, before, known)));
    }
    case 'pl-got': {
      if (Date.now() - gotAt < 800) return; // a double click: the next roll has taken the place of this one already
      const step = [...nextSteps(planner, data.plan), ...waySteps(planner, data.plan).flatMap(x => x.steps)].find(s => s.target.id === id && s.stage === button.dataset.stage);
      if (!step) return;
      let was = null;
      await save(p => { was = recordRoll(p, step, x => bonusOf(x).category); });
      gotAt = Date.now();
      return was && app.toast(`${targetName(step.target)}的${STAGE_NAME[step.stage]}已完成，${laneName(step.stage, step.target)}計數 ${num(was.counter)} → ${num(was.after)}`, '復原', undoIn(data.planner.seed, p => takeBack(p, was)));
    }
    case 'pl-count': return button.getAttribute('aria-disabled') === 'true' ? undefined : save(p => addSlot(find(p, id), button.dataset.cat, Number(button.dataset.by)));
    case 'pl-usual': return save(p => { find(p, id).counts = countsOf(button.dataset.counts); });
    case 'pl-usual-add': return addUsual(id, button.dataset.counts);
    case 'pl-usual-drop': return dropUsual(id, button.dataset.counts);
    case 'pl-up': case 'pl-down': return moveTo(id, i => a === 'pl-up' ? i - 1 : i + 1);
    case 'pl-delete': {
      const at = planner.targets.findIndex(t => t.id === id), gone = structuredClone(planner.targets[at]), before = picks(planner), known = planner.targets.map(t => t.id);
      await save(p => { p.targets = p.targets.filter(t => t.id !== id); });
      const lastOne = before.length > 0 && !picks(data.planner).length; // of those picked: all are planned now
      return app.toast(`已刪除「${targetName(gone)}」`, '復原', undoIn(data.planner.seed, p => {
        if (find(p, id)) return;
        p.targets.splice(at, 0, gone);
        if (lastOne) pickAgain(p, before, known); else if (picks(p).length) p.only.push(id);
      }));
    }
    case 'pl-seed': return seedDialog();
    case 'pl-seed-set': { const { seed, how } = seedChoice(); return how && changeSeed(how, seed); }
    case 'pl-seed-use': return changeSeed('switch', Number(button.dataset.seed));
    case 'pl-seed-delete': return deleteSeed(Number(button.dataset.seed));
    case 'pl-goto': return flash(id)?.scrollIntoView({ block: 'center' });
    case 'pl-export': return exportCsv();
    case 'pl-import': return pickImport();
    case 'pl-import-confirm': return runImport();
  }
}

export function plannerChange(e) {
  const el = e.target, kind = el.dataset?.pl;
  if (!kind || !data) return;
  const id = el.dataset.id;
  const run = () => {
    switch (kind) {
      case 'hide-done': ui.hideDone = el.checked; app.store.set('mhws-pl-hide-done', ui.hideDone ? '1' : ''); return redraw();
      case 'forge-weapon': ui.forgeWeapon = el.value; app.store.set('mhws-pl-forge-weapon', el.value); return redraw();
      case 'counter': {
        const stage = el.dataset.type, weapon = stage === 'forge' ? ui.forgeWeapon : undefined;
        if (el.validity.badInput) { redraw(); throw new Error(`${counterName(stage, weapon)}要填整數`); } // e.g. 「-」: the browser gives it as empty
        return changeCounter(stage, weapon, el.value.trim() === '' ? null : Number(el.value));
      }
      case 'field': return save(p => {
        const t = find(p, id), { field } = el.dataset; t[field] = el.value;
        if (field === 'phial') t.counts = usualCounts(t); // a phial comes with its usual five slots, as the old planner did
        if (field === 'weapon' || field === 'attr') fit(t);
      });
      case 'move': return moveTo(id, () => Number(el.value));
      case 'done': return save(p => { find(p, id).done[el.dataset.stage] = el.checked; });
      case 'source': return save(p => { find(p, id).source[Number(el.dataset.slot)] = el.value || null; });
      case 'keep': return save(p => { find(p, id).keep[Number(el.dataset.slot)] = el.value === '' ? null : Number(el.value); });
    }
  };
  Promise.resolve().then(run).catch(app.error);
}

// ---------------------------------------------------------------- import / export
// The old standalone planner's saved JSON. Asks first when it would replace settings that are already here.
const pickImport = () => pickFile('pl-import-file', readImport);
// Asks for a JSON file and hands it to read(file). id: that of the field, made the first time.
export function pickFile(id, read) {
  let input = document.getElementById(id);
  if (!input) {
    input = document.createElement('input');
    input.type = 'file'; input.id = id; input.accept = 'application/json,.json'; input.hidden = true;
    input.addEventListener('change', () => { const file = input.files[0]; input.value = ''; if (file) read(file).catch(app.error); });
    document.body.append(input);
  }
  input.click();
}
async function readImport(file) {
  if (file.size > 2000000) throw new Error('檔案太大，不像是規劃器的設定檔');
  try { pendingImport = JSON.parse(await file.text()); } catch { throw new Error('這個檔案不是 JSON'); }
  const rows = pendingImport?.priorities ?? pendingImport?.rows;
  if (!Array.isArray(rows)) throw new Error('這個檔案不是抽選規劃器的設定檔');
  if (await refreshPlanner()) redraw(); // what it would replace, also when that came from another tab
  const p = data.planner;
  if (!p.targets.length && p.seed === null) return runImport();
  const kept = [...(p.seed === null || Number(pendingImport.seed) === p.seed ? [] : [`${p.seed} `]), ...(p.parked?.length ? ['其他種子'] : [])].join('和'); // whose counters stay
  app.openDialog('匯入舊版設定', `<p>「${esc(file.name)}」有 ${rows.length} 把武器${pendingImport.seed !== undefined ? `，基準種子 ${esc(pendingImport.seed)}` : ''}。</p><p class="notebar warn">匯入會取代目前的 ${p.targets.length} 把武器目標、基準種子和三個計數。${kept && `${kept}的計數會留著，已完成的階段和現有五格會跟著原本的武器目標一起拿掉。`}</p>`, '<button class="ghost" data-action="close">取消</button><button class="primary" data-action="pl-import-confirm">取代並匯入</button>');
}
async function runImport() {
  const before = structuredClone(data.planner);
  data = { ...data, ...await app.api('/api/planner/import', 'POST', pendingImport) };
  pendingImport = null; forget();
  app.closeDialog(); redraw();
  app.toast(`已匯入 ${data.planner.targets.length} 把武器`, '復原', () => save(p => { Object.assign(p, { parked: [] }, before); }));
}
// What was open or half done belongs to weapons that are gone.
const forget = () => { for (const kept of [ui.open, ui.editing, ui.keepOpen]) kept.clear(); };
// Other settings take the place of all there are, those of a backup (site/backup.js); 復原 brings these back.
const become = (planner, other) => { for (const key of Object.keys(planner)) delete planner[key]; Object.assign(planner, structuredClone(other)); };
export async function replaceAll(planner, message) {
  let before = null;
  await save(p => { before = structuredClone(p); become(p, planner); forget(); });
  if (planner.targets.length && !planner.targets.some(t => t.weapon === ui.forgeWeapon)) showForge(planner.targets[0].weapon);
  app.closeDialog(); redraw();
  app.toast(message, '復原', () => save(p => { become(p, before); forget(); }));
}
// Today where the user is (toISOString gives the day in Greenwich: in Taiwan yesterday's until 8 in the morning).
export const today = (now = new Date()) => [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
export function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function exportCsv() {
  const { planner, plan } = data, cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const head = ['優先', '武器', '屬性', '瓶種', '加成配置', '系列技能條件', '團體技能條件', '製作距離', '製作後計數', '製作五格', '復原距離', '復原後計數', '復原方式', '復原五格', '技能距離', '技能後計數', '系列技能', '團體技能', '製作完成', '復原完成', '技能完成'];
  const few = picks(planner).length, lines = planner.targets.flatMap((t, i) => {
    const r = plan.rows[i]; if (r.hidden === 'put-away') return [];
    const f = r.forge?.status === 'planned' ? r.forge : null, z = r.reset?.status === 'planned' ? r.reset : null, s = r.skill?.status === 'planned' ? r.skill : null;
    return [[i + 1, T().weapons[t.weapon], T().attributes[t.attr], phialName(t) || '', layoutText(t), seriesText(t), t.group === 'any' ? '不限' : `必須${groupZh(t.group)}`,
      f ? f.n : '', f ? f.after : '', f ? f.cats.map(c => catName(c, t).zh).join('') : '', z ? z.n : '', z ? z.after : '', z ? (z.mode === 'keep' ? '保留加成' : '重置加成') : '', z ? z.ids.map(x => bonusShort(x, t)).join(' ') : '',
      s ? s.n : '', s ? s.after : '', s ? zh(T().series[s.series]) : '', s ? zh(T().groups[s.group]) : '', ...STAGES.map(k => t.done[k] ? '已完成' : '未完成')]];
  });
  download(`抽選路線_${today()}.csv`, 'text/csv;charset=utf-8', '\ufeff' + [head, ...lines].map(l => l.map(cell).join(',')).join('\r\n'));
  app.toast(few ? `已下載選的 ${few} 把的路線（CSV），收著的 ${planner.targets.length - few} 把不在裡面` : '已下載目前的路線（CSV）');
}
