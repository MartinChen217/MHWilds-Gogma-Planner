// What only the public page of the roll planner has: the first steps, settings in the browser, and what it says about itself (site/); and the file it saves
// the settings to (public/settings-file.js). The files are put together as
// for the page itself (scripts/build-planner-site.mjs), with as much of a document as they need.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { bundle } from '../scripts/build-planner-site.mjs';
import { createLocal, memory } from '../site/local.js';
import { counterError, fromCode, putFirst, putWeapons, readCounter, readFirst, readForge } from '../site/first.js';
import { emptyPlanner, normalizePlanner } from '../lib/planner/index.mjs';

const root = fileURLToPath(new URL('../', import.meta.url)).replaceAll('\\', '/'), plain = value => JSON.parse(JSON.stringify(value)), words = html => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const { code } = bundle('entry', { entry: `import { initPlanner, openPlanner, plannerView, plannerAction } from '${root}public/planner.js';
import { isEmpty } from '${root}public/planner.js';
import { forgetStart, startActions, startInput, startView } from '${root}site/start.js';
import { fileActions, settingsText, readSettings, today } from '${root}public/settings-file.js';
import { footView, headView, licence } from '${root}site/notice.js';
export const all = { initPlanner, openPlanner, plannerView, plannerAction, startActions, startInput, startView, forgetStart, fileActions, settingsText, isEmpty, readSettings, today, footView, headView, licence };\n` });
const last = code.match(/^const (m\d+) = /gm).length;

// The page with a browser that keeps `kept`. type(): what is entered in a field; act(): a click on a button; html(): what is drawn then.
async function page(settings, kept = memory()) {
  if (settings) kept.setItem('mhws-pl-settings', JSON.stringify(settings));
  const seen = { toasts: [], files: [], fields: {}, dialog: null }, el = id => seen.fields[id] ??= { id, value: '', textContent: '', focus() { seen.focus = id; }, scrollIntoView() {}, removeAttribute() {} };
  const document = { activeElement: null, getElementById: id => /^st-/.test(id) && !/^st-find/.test(id) ? el(id) : id === 'settings-file' ? seen.picker ?? null : null, querySelectorAll: () => [], body: { append() {} },
    createElement: () => ({ click() { if (this.download) seen.files.push(this); }, remove() {}, addEventListener(type, run) { seen.picker = this; this.picked = run; } }) };
  const made = new Function('document', 'URL', 'localStorage', 'setTimeout', 'Blob', 'scrollTo', `${code}\nreturn m${last}.all;`)(document, { createObjectURL: blob => blob, revokeObjectURL() {} }, kept, () => {}, class { constructor(parts, { type }) { Object.assign(this, { text: parts.join(''), type }); } }, () => {});
  const frame = { toast: (...a) => seen.toasts.push(a), openDialog: (...a) => { seen.dialog = a; }, closeDialog: () => { seen.dialog = null; } }, own = { ...made.startActions(frame), ...made.fileActions({ ...frame, error: e => { seen.error = e.message; }, after: made.forgetStart }) };
  made.initPlanner({ ...frame, api: createLocal(kept), esc: String, zhOf: en => en, render() {}, error: e => { seen.error = e.message; }, store: { get: (k, d) => kept.getItem(k) ?? d, set: (k, v) => kept.setItem(k, v) }, site: { head: made.headView, start: made.startView, foot: made.footView, newWeapon: p => p.targets.at(-1)?.weapon } });
  await made.openPlanner();
  return { ...made, seen, kept, html: made.plannerView, now: () => JSON.parse(kept.getItem('mhws-pl-settings') ?? 'null'), said: () => seen.toasts.at(-1)?.[0], undo: () => seen.toasts.at(-1)[2](),
    act: (name, dataset = {}) => own[name] ? own[name]({ dataset }) : made.plannerAction(name, { dataset }), type: (id, value, more = {}) => { el(id).value = value; made.startInput({ type: 'input', target: el(id), ...more }); },
    read: async (name, text) => { seen.error = null; seen.picker.files = [{ name, size: text.length, text: async () => text }]; seen.picker.picked(); await new Promise(setImmediate); } };
}
const step = html => words(html.match(/<form class="st-step on"[^]*?<\/h3>/)?.[0] ?? '');
const some = (more = {}) => normalizePlanner({ seed: 12345678, counters: { forge: { cb: 24 }, reset: 86, skill: 142 }, targets: [{ id: 'a', weapon: 'cb', attr: 'fire' }, { id: 'b', weapon: 'bow', attr: 'ice', group: 'soul' }], only: ['b'], parked: [{ seed: 5, counters: { reset: 1 } }], ...more });

test('what is typed in the first steps', () => {
  assert.deepEqual(['', ' ', null, undefined, '86', '１,０２３ ', '0', '1000000'].map(readCounter), [null, null, null, null, 86, 1023, 0, 1000000]); for (const bad of ['-1', '1.5', '12x', '1000001']) assert.ok(Number.isNaN(readCounter(bad)), bad);
  assert.deepEqual([fromCode('GSF2-B12345678-G86-S142'), fromCode('gsf1-5-7'), fromCode('12345678')], [{ seed: '12345678', reset: '86', skill: '142' }, { seed: '5', reset: '7' }, null]);
  const p = emptyPlanner(), first = (seed, reset = '', skill = '') => readFirst(p, { seed, reset, skill });
  assert.deepEqual(first('12,345,678', '86', ''), { seed: 12345678, reset: 86, skill: null }); assert.deepEqual([first('').field, first('x').field, first('99999999999').field, first('5', '-1').field, first('5', '1', 'a').field], ['seed', 'seed', 'seed', 'reset', 'skill']); assert.equal(first('5', '-1').error, counterError('復原強化計數'));
  assert.deepEqual(readForge(['cb', 'bow'], { cb: '24' }, {}), { counters: { cb: 24, bow: null } }); assert.deepEqual(readForge(['cb', 'bow'], { bow: '?' }, { bow: '弓' }), { field: 'forge-bow', error: counterError('弓的製作計數') });
});

test('step 1 put right leaves nothing behind; the counters of forging of a seed stay with it', () => {
  const p = emptyPlanner(); putFirst(p, { seed: 5, reset: 1, skill: null }); assert.deepEqual([p.seed, p.counters.reset, p.counters.skill, p.parked], [5, 1, null, []]);
  putFirst(p, { seed: 6, reset: 2, skill: 3 }); assert.deepEqual([p.seed, p.counters.reset, p.counters.skill, p.parked], [6, 2, 3, []]);
  p.counters.forge.cb = 24; putFirst(p, { seed: 7, reset: 4, skill: 5 }); assert.deepEqual([p.seed, p.counters.forge.cb, p.parked.map(r => [r.seed, r.counters.forge.cb, r.counters.reset])], [7, null, [[6, 24, 2]]]);
  putFirst(p, { seed: 6, reset: 8, skill: 9 }); assert.deepEqual([p.seed, p.counters.forge.cb, p.counters.reset, p.parked.map(r => r.seed)], [6, 24, 8, [7]], 'one that has numbers gets them back');
  putFirst(p, { seed: 6, reset: null, skill: 9 }); assert.equal(p.counters.reset, null); const ids = putWeapons(p, ['gs', 'bow'], { gs: 3, bow: null }), made = normalizePlanner(plain(p)); assert.deepEqual([made.targets.map(t => t.id), made.targets.map(t => t.weapon), made.counters.forge.gs, made.counters.forge.bow, made.counters.forge.cb], [ids, ['gs', 'bow'], 3, null, 24]);
});

test('the page begins with three steps, and has the routes after them', async () => {
  const p = await page(); assert.equal(step(p.html()), '1 填種子和計數'); assert.doesNotMatch(p.html(), /pl-strip|匯入舊版設定|匯出<|style="/); assert.match(p.html(), />匯入</); assert.equal([...p.html().matchAll(/class="st-tile [^>]*aria-pressed="false" disabled/g)].length, 14);
  await p.act('start-first'); assert.match(p.html(), /id="st-seed"[^>]*aria-invalid="true"/); assert.match(p.html(), /role="alert">先貼上代碼，或填種子。</); assert.equal(p.seen.focus, 'st-seed'); assert.equal(p.now(), null, 'nothing stored');
  p.type('st-code', 'abc'); assert.equal(p.seen.fields['st-said'].textContent, '', 'still typing'); p.type('st-code', 'abc', { inputType: 'insertFromPaste' }); assert.match(p.seen.fields['st-said'].textContent, /看不懂這個代碼/); await p.act('start-first'); assert.deepEqual([p.seen.focus, p.html().match(/role="alert">(.*?)</)[1]], ['st-code', p.seen.fields['st-said'].textContent]); p.type('st-code', 'abcd'); assert.doesNotMatch(p.html(), /aria-invalid/);
  p.type('st-code', 'GSF1-5-7'); assert.equal(p.seen.fields['st-said'].textContent, '已帶入：種子 5、復原強化 7。這個代碼沒有技能重抽計數，要自己填。'); p.type('st-seed', 'GSF2-B12345678-G86-S142'); assert.deepEqual(['seed', 'reset', 'skill'].map(k => p.seen.fields[`st-${k}`].value), ['12345678', '86', '142'], 'also in the field of the seed');
  await p.act('start-first'); assert.deepEqual([p.now().seed, p.now().counters.reset, p.now().counters.skill, step(p.html())], [12345678, 86, 142, '2 選要排的武器']); assert.match(p.html(), /id="st-weapons"[^>]*disabled/); assert.match(p.html(), />匯出</);
  for (const weapon of ['bow', 'gs', 'cb', 'cb', 'hbg']) await p.act('start-pick', { weapon }); await p.act('start-weapons'); assert.equal(step(p.html()), '3 填製作計數'); assert.deepEqual([...p.html().matchAll(/id="st-forge-(\w+)"/g)].map(m => m[1]), ['gs', 'hbg', 'bow'], 'cb was picked and taken back');
  const later = await page(null, p.kept); assert.deepEqual([step(later.html()), later.html().match(/aria-pressed="true"/g).length], ['3 填製作計數', 3], 'on another day');
  p.type('st-forge-gs', '7x'); await p.act('start-done'); assert.match(p.html(), /大劍的製作計數要填/); assert.equal(p.now().targets.length, 0); p.type('st-forge-gs', '7'); await p.act('start-done');
  assert.deepEqual([p.now().targets.map(t => t.weapon), p.now().counters.forge.gs, p.now().counters.forge.bow], [['gs', 'hbg', 'bow'], 7, null]); assert.match(p.said(), /^路線排好了/); const html = p.html(); assert.doesNotMatch(html, /class="panel st"|匯入舊版設定|匯出路線/); assert.match(html, /pl-strip/); assert.match(html, /<option value="gs" selected>/); assert.equal(html.match(/class="pl-editor"/g).length, 1, 'the first is open');
  await p.act('pl-add'); assert.deepEqual([p.now().targets.at(-1).weapon, p.now().targets.at(-1).attr], ['bow', 'water'], 'of the type added last'); assert.equal((await page(null, p.kept)).html().match(/class="pl-row /g).length, 4);
});

test('修改 opens step 1 with what is stored, and the weapons picked stay', async () => {
  const p = await page({ ...emptyPlanner(), seed: 5, counters: { ...emptyPlanner().counters, reset: 1 } }); assert.match(words(p.html()), /種子 5 復原強化 1 · 技能重抽 未填 修改/); await p.act('start-pick', { weapon: 'ls' }); await p.act('start-again');
  assert.equal(step(p.html()), '1 填種子和計數'); assert.match(p.html(), /id="st-seed" type="text" autocomplete="off" value="5"/); assert.match(p.html(), /id="st-reset" type="text" autocomplete="off" value="1"/); assert.match(p.html(), /id="st-w-ls"[^>]*aria-pressed="true" disabled/);
  p.type('st-seed', '6'); await p.act('start-first'); assert.deepEqual([p.now().seed, p.now().counters.reset, p.now().parked, step(p.html())], [6, 1, [], '2 選要排的武器']);
});

test('a list that is emptied shows the steps again, and 復原 brings the weapon back', async () => {
  const p = await page(some({ targets: [{ id: 'a', weapon: 'cb' }], only: [], parked: [] })); await p.act('pl-delete', { id: 'a' }); assert.equal(step(p.html()), '2 選要排的武器'); await p.act('start-pick', { weapon: 'cb' }); await p.act('start-weapons'); assert.match(p.html(), /id="st-forge-cb" type="text" autocomplete="off" value="24"/, 'the counter is known already');
  await p.undo(); assert.equal(p.now().targets.length, 1); assert.match(p.html(), /pl-strip/);
});

test('the file has all settings, and brings them back checked', async () => {
  const p = await page(some()), before = p.now(); await p.act('file-export'); const [file] = p.seen.files; assert.match(file.download, /^抽選規劃設定_\d{4}-\d\d-\d\d\.json$/); assert.equal(file.href.type, 'application/json');
  const { saved, planner } = p.readSettings(JSON.parse(file.href.text)); assert.match(saved, /^\d{4}-\d\d-\d\d$/); assert.deepEqual(plain(planner), before);
  const back = await page(); await back.act('file-import'); await back.read('設定.json', '\ufeff' + file.href.text); assert.deepEqual([back.seen.dialog, back.now()], [null, before], 'nothing to lose: at once'); assert.match(back.said(), /^已匯入 2 把武器，基準種子 12345678，另外 1 個種子的計數$/); assert.match(back.html(), /pl-strip/);
  const other = await page(some({ seed: 9, targets: [{ id: 'x', weapon: 'ls' }], only: [], parked: [] })), mine = other.now(); await other.act('pl-toggle', { id: 'x' }); await other.act('file-import'); await other.read('<b>.json', file.href.text); const [title, html, buttons] = other.seen.dialog; assert.equal(title, '匯入設定'); assert.match(html, /「&lt;b&gt;\.json」是 \d{4}-\d\d-\d\d 匯出的，有 2 把武器，基準種子 12345678，另外 1 個種子的計數。/); assert.match(html, /取代現在的設定（1 把武器，基準種子 9），不會合併/); assert.match(buttons, /data-action="file-put"/); assert.deepEqual(other.now(), mine, 'only asked so far');
  await other.act('file-put'); assert.deepEqual([other.now(), other.seen.dialog], [before, null]); assert.match(other.html(), /<option value="cb" selected>/); await other.undo(); assert.deepEqual(other.now(), mine); await other.act('file-put'); assert.deepEqual(other.now(), mine, 'it is put back once');
});

test('the usual slots a visitor has added are stored, saved to a file and brought back', async () => {
  const p = await page(some({ only: [] })), two = { attack: 2, element: 0, affinity: 0, sharpness: 2 }; await p.act('pl-usual-add', { id: 'a', counts: '2002' }); assert.deepEqual(p.now().usual, { cb: [two] }); assert.match(p.html(), />匯出</);
  const later = await page(null, p.kept); await later.act('pl-toggle', { id: 'a' }); assert.match(later.html(), /data-action="pl-usual" data-id="a" data-counts="2002"/, 'on another day'); await later.act('file-export');
  const back = await page(); await back.act('file-import'); await back.read('b.json', later.seen.files[0].href.text); assert.deepEqual(back.now(), p.now());
  const { usual, ...old } = JSON.parse(later.seen.files[0].href.text).planner; await back.act('file-import'); await back.read('old.json', JSON.stringify({ kind: 'mhws-gogma-planner', version: 1, planner: old })); await back.act('file-put'); assert.deepEqual(back.now().usual, {}, 'one from before there were any: all is replaced'); await back.undo(); assert.deepEqual(back.now().usual, usual);
  assert.equal(back.isEmpty(normalizePlanner({})), true); assert.equal(back.isEmpty(normalizePlanner({ usual })), false, 'something to lose');
});

test('the day in the name of the file is the day where the visitor is', async () => {
  const { today } = await page();
  assert.equal(today(new Date(2026, 11, 26, 0, 30)), '2026-12-26', 'half past midnight: in Greenwich it is still the day before'); assert.equal(today(new Date(2027, 0, 5, 23, 59)), '2027-01-05'); assert.match(today(), /^\d{4}-\d\d-\d\d$/);
});

test('a file with other things in it changes nothing and says why', async () => {
  const p = await page(some()), before = p.now(), as = more => JSON.stringify({ kind: 'mhws-gogma-planner', version: 1, planner: {}, ...more }); await p.act('file-import');
  for (const [text, why] of [['{', /不是抽選規劃的設定檔。要選的是按「匯出」存下來的檔案。$/], ['null', /不是抽選規劃的設定檔。要選的是按「匯出」存下來的檔案。$/], ['{"seed":7,"priorities":[]}', /不是抽選規劃的設定檔。要選的是按「匯出」存下來的檔案。$/], [as({ planner: null }), /不是抽選規劃的設定檔。要選的是按「匯出」存下來的檔案。$/], [as({ version: 2 }), /比較新/], [as({ version: undefined }), /比較新/], [as({ planner: { seed: -5 } }), /這個檔案讀不出來：基準種子必須是/]]) { await p.read('x.json', text); assert.match(p.seen.error ?? '', why, text); assert.deepEqual([p.seen.dialog, p.now()], [null, before]); }
  assert.equal(p.readSettings(JSON.parse(as({ saved: '<img>' }))).saved, null);
});

test('it says that it is not official, where the rules and names come from, and has the licence with it', async () => {
  const p = await page(some()), html = p.html(), links = [...html.matchAll(/<a href="([^"]*)" target="_blank" rel="noopener noreferrer">/g)].map(m => m[1]); assert.match(html, /<h1>巨戟武器抽選規劃<span class="site-tag">非官方工具</); assert.match(words(html), /和 CAPCOM 沒有關係.*抽選規則和技能的中文名稱來自 Gogma Seed Finder （© 2026 apeshinzo78，MIT 授權，已對照 \d{4}-\d\d-\d\d 的版本）.*WiseHorror 的 Gogma Artian Roll Planner.*原始碼.*不會傳出去/);
  assert.deepEqual(links, ['https://github.com/apeshinzo78/GogmaSeedFinder', 'https://www.nexusmods.com/monsterhunterwilds/mods/4705', 'https://github.com/MartinChen217/MHWilds-Gogma-Planner']); assert.equal(html.match(/<a /g).length, links.length); assert.match(p.licence, /Copyright \(c\) 2026 apeshinzo78/); assert.match(p.licence, /The above copyright notice and this permission notice shall be included/); assert.match(p.licence, /WITHOUT WARRANTY OF ANY KIND/); assert.doesNotMatch(html, /這台電腦/);
});
