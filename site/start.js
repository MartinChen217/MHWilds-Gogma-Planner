// What the public page shows as long as there is no weapon: three cards, one step each. The seed and its counters are stored with step 1, the
// weapons and their counters of forging with step 3; until then what was picked is kept beside the settings, so it is there on another day.
import { store, esc } from '../public/frame.js';
import { markHtml, openWeapon, redraw, save, settings, showForge } from '../public/planner.js';
import { WEAPONS } from '../lib/planner/tables.mjs';
import { CODE_ERROR, fromCode, putFirst, putWeapons, readFirst, readForge } from './first.js';

const KEY = 'mhws-pl-start', TYPES = Object.keys(WEAPONS), names = Object.fromEntries(TYPES.map(w => [w, WEAPONS[w].zh]));
const FINDER = 'https://apeshinzo78.github.io/GogmaSeedFinder/';
export const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;

const blank = () => ({ weapons: [], forge: {}, counted: false }); // counted: step 2 is done
let picked = blank();
let typed = null;   // the fields of step 1 as they are being filled in, {code, seed, reset, skill}
let again = false;  // 修改: step 1 once more
let problem = null; // {field, error}
try { const kept = JSON.parse(store.get(KEY, '{}')); picked = { weapons: TYPES.filter(w => kept.weapons?.includes?.(w)), forge: Object.fromEntries(TYPES.filter(w => typeof kept.forge?.[w] === 'string').map(w => [w, kept.forge[w]])), counted: kept.counted === true }; } catch {}
const keep = () => store.set(KEY, JSON.stringify(picked));
export function forgetStart() { picked = blank(); typed = problem = null; again = false; keep(); }

const text = n => n === null || n === undefined ? '' : String(n), shown = n => n === null ? '未填' : n.toLocaleString('en-US');
const fields = p => typed ??= { code: '', seed: text(p.seed), reset: text(p.counters.reset), skill: text(p.counters.skill) };
const stepOf = p => p.seed === null || again ? 1 : picked.counted && picked.weapons.length ? 3 : 2;
const isOpen = id => globalThis.document?.getElementById(id)?.open ? ' open' : ''; // stays open when the page is drawn again

const field = (key, label, value, more = '') => `<label>${label}<input id="st-${key}" type="text" autocomplete="off" value="${esc(value)}" ${more}${problem?.field === key ? ' aria-invalid="true" aria-describedby="st-error"' : ''}></label>`;
const NUMBER = 'inputmode="numeric" placeholder="可先空著"';
const said = () => `<p class="dialog-error" id="st-error" role="alert">${esc(problem?.error ?? '')}</p>`;
const card = (step, now, title, body) => `<form class="st-step ${step === now ? 'on' : step < now ? 'ok' : 'wait'}" id="st-${step}" tabindex="-1" ${step === now ? 'aria-current="step"' : ''}><h3 class="st-h"><span class="st-n">${step < now ? '<span aria-label="完成">✓</span>' : step}</span>${title}</h3>${body}</form>`;

const findSeed = () => `<details class="st-find" id="st-find-seed"${isOpen('st-find-seed')}><summary>還不知道種子？怎麼找</summary><ol>
  <li>在遊戲裡存檔。用同一把巨戟武器連續做 6 次「重置加成並再次復原強化」，記下每次的五格。</li>
  <li><b>不要存檔</b>，關掉遊戲。把記下的結果填進 ${link(FINDER, 'Gogma Seed Finder')} 的「seed與復原計數器搜尋」，它會找出種子和復原強化計數。</li>
  <li>讀回同一個存檔，連續做 2 次以上「重新附加技能」，記下系列和團體技能。一樣不存檔就關掉遊戲，填進「確定技能計數器」。</li>
  <li>複製它給的「存檔狀態代碼」（<code>GSF2-</code> 開頭），貼到上面。</li></ol></details>`;
const findForge = () => `<details class="st-find" id="st-find-forge"${isOpen('st-find-forge')}><summary>製作計數怎麼找</summary><ol>
  <li>在遊戲裡存檔。連續製作幾把同一種、稀有度 8 的機械武器（都有屬性，或都沒有），記下每把的五格。</li>
  <li><b>不要存檔</b>，關掉遊戲。把記下的結果填進 ${link(FINDER, 'Gogma Seed Finder')} 的「確定一般機械武器計數器」，它會找出這種武器的計數。</li>
  <li>每種武器各找一次。</li></ol></details>`;

function first(p, now) {
  if (now > 1) return `<p class="st-lead">種子 <b>${p.seed}</b><br>復原強化 <b>${shown(p.counters.reset)}</b> · 技能重抽 <b>${shown(p.counters.skill)}</b></p><div><button type="button" class="small ghost" id="st-again" data-action="start-again">修改</button></div>`;
  const f = fields(p);
  return `${field('code', '貼上 Gogma Seed Finder 的代碼', f.code, 'class="st-code" placeholder="GSF2-B12345678-G86-S142" spellcheck="false" autocapitalize="off"')}<p class="hint" id="st-said" aria-live="polite"></p>
    <div class="st-or">或自己填</div>${field('seed', '種子', f.seed, 'inputmode="numeric" placeholder="例如 12345678"')}
    <div class="st-two">${field('reset', '復原強化計數', f.reset, NUMBER)}${field('skill', '技能重抽計數', f.skill, NUMBER)}</div>${findSeed()}${said()}
    <div class="st-foot"><button class="primary" data-action="start-first">下一步</button></div>`;
}
const second = now => `${now > 2 ? '' : '<p class="hint">可以點好幾種，屬性和想要的加成之後再改。</p>'}
  <div class="st-tiles">${TYPES.map(w => `<button type="button" class="st-tile w-${w}" id="st-w-${w}" data-action="start-pick" data-weapon="${w}" aria-pressed="${picked.weapons.includes(w)}" ${now < 2 ? 'disabled' : ''}>${markHtml({ weapon: w })}${names[w]}</button>`).join('')}</div>
  ${now === 2 ? `<div class="st-foot"><button class="primary" id="st-weapons" data-action="start-weapons" ${picked.weapons.length ? '' : 'disabled'}>下一步</button></div>` : ''}`;
const third = (p, now) => `<p class="hint">每種武器各一個，代碼裡沒有，要自己填。不知道可以先空著，復原強化和技能照樣會排。</p>
  ${now < 3 ? '' : `<div class="st-three">${picked.weapons.map(w => field(`forge-${w}`, names[w], picked.forge[w] ?? text(p.counters.forge[w]), NUMBER)).join('')}</div>${findForge()}${said()}<div class="st-foot"><button class="primary" data-action="start-done">看路線</button></div>`}`;

export function startView(p) {
  const now = stepOf(p);
  return `<section class="panel st"><div><h2>三步就能看到路線</h2>${now === 1 ? '<p class="st-lead">先填種子，再選武器。填過的會存在這個瀏覽器，下次打開還在。</p>' : ''}</div><div class="st-steps">
    ${card(1, now, now > 1 ? '種子和計數' : '填種子和計數', first(p, now))}${card(2, now, now > 2 ? '要排的武器' : '選要排的武器', second(now))}${card(3, now, '填製作計數', third(p, now))}</div></section>`;
}

const at = id => document.getElementById(`st-${id}`);
// The step to do now, in sight and with the focus. key: a field in it
function goTo(key = stepOf(settings())) { redraw(); at(key)?.focus({ preventScroll: true }); at(key)?.scrollIntoView({ block: 'nearest' }); }
function stop(wrong) { problem = wrong; goTo(wrong.field); }

export const startActions = ({ toast }) => ({
  async 'start-first'() {
    const read = readFirst(settings(), fields(settings())); if (read.error) return stop(read);
    await save(p => putFirst(p, read));
    typed = problem = null; again = false; goTo();
  },
  async 'start-again'() { again = true; typed = problem = null; goTo(); },
  async 'start-pick'(button) {
    const w = button.dataset.weapon, on = !picked.weapons.includes(w);
    picked.weapons = TYPES.filter(x => x === w ? on : picked.weapons.includes(x)); picked.counted &&= picked.weapons.length > 0; problem = null;
    keep(); redraw();
  },
  async 'start-weapons'() { picked.counted = true; keep(); goTo(); },
  async 'start-done'() {
    const { weapons } = picked, forge = Object.fromEntries(weapons.map(w => [w, picked.forge[w] ?? text(settings().counters.forge[w])])), read = readForge(weapons, forge, names); if (read.error) return stop(read);
    showForge(weapons[0]);
    await save(p => { const [id] = putWeapons(p, weapons, read.counters); openWeapon(id); });
    forgetStart(); redraw(); scrollTo(0, 0);
    toast('路線排好了。把每把武器的屬性、加成和技能改成你要的，路線會跟著重排。');
  },
});

// What is typed is kept at once: the page may be drawn again any time.
export function startInput(e) {
  const key = e.target.id?.match(/^st-(code|seed|reset|skill|forge-\w+)$/)?.[1]; if (!key) return;
  const value = e.target.value;
  if (key.startsWith('forge-')) { picked.forge[key.slice(6)] = value; keep(); }
  else {
    const f = fields(settings()), code = key === 'code' || key === 'seed' ? fromCode(value) : null;
    f[key] = value;
    if (code) { Object.assign(f, code); for (const [k, v] of Object.entries(code)) at(k).value = v; }
    const pasted = e.type === 'change' || e.inputType === 'insertFromPaste';
    if (code) at('said').textContent = `已帶入：種子 ${code.seed}、復原強化 ${code.reset}${code.skill === undefined ? '。這個代碼沒有技能重抽計數，要自己填。' : `、技能重抽 ${code.skill}。`}`;
    else if (key === 'code') at('said').textContent = value.trim() && pasted ? CODE_ERROR : '';
  }
  if (problem) { problem = null; at('error').textContent = ''; for (const el of document.querySelectorAll('.st [aria-invalid]')) el.removeAttribute('aria-invalid'); }
}
