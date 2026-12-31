// The public 抽選規劃: the planner page of 獵裝筆記 (public/planner.js) on its own, without the service. scripts/build-planner-site.mjs makes one
// HTML file of it. What it has of its own: the first steps (start.js), settings kept in the browser (local.js), and what it says about itself (notice.js).
import { initPlanner, openPlanner, refreshPlanner, plannerView, plannerAction, plannerChange, plannerAfterRender } from '../public/planner.js';
import { fileActions } from '../public/settings-file.js';
import { createFrame, esc, store } from '../public/frame.js';
import { createLocal, memory, putAside } from './local.js';
import { forgetStart, startActions, startInput, startView } from './start.js';
import { footView, headView, licence } from './notice.js';
import { SKILL_NAMES } from './skill-names.js';

const root = document.querySelector('#app'), modal = document.querySelector('#modal');
let storage = memory(), keeps = false;
try { localStorage.setItem('mhws-pl-test', '1'); localStorage.removeItem('mhws-pl-test'); storage = localStorage; keeps = true; } catch {}

const failed = error => { const place = modal.open && modal.querySelector('#dialog-error'); if (place) place.textContent = error.message; else frame.toast(error.message); };
const frame = createFrame(modal, { failed, action: button => { const name = button.dataset.action; return own[name] ? own[name](button) : plannerAction(name, button); } });
// The buttons only this page has; the others are the planner's.
const own = { ...startActions(frame), ...fileActions({ ...frame, error: failed, after: forgetStart }), close: async () => frame.closeDialog(), 'site-licence': async () => frame.openDialog('授權全文', licence, '<button class="primary" data-action="close">關閉</button>') };
function render() {
  root.innerHTML = `<main class="main"><div class="main-inner">${plannerView()}</div></main>`;
  plannerAfterRender();
}

document.addEventListener('change', plannerChange);
for (const type of ['input', 'change']) document.addEventListener(type, startInput);
document.addEventListener('submit', e => e.preventDefault());
// What another tab stored meanwhile is shown, but not while something is being typed or a dialog is open.
const typing = () => { const el = document.activeElement; return !!el && ['text', 'number'].includes(el.type) && el.value !== el.defaultValue; };
const lookAgain = async () => { if (!document.hidden && !modal.open && !typing() && await refreshPlanner()) render(); };
window.addEventListener('storage', () => lookAgain().catch(failed));
document.addEventListener('visibilitychange', () => lookAgain().catch(failed));

// A new weapon is of the type added last: a visitor may have any.
const site = { head: headView, start: startView, foot: footView, newWeapon: p => p.targets.at(-1)?.weapon };
initPlanner({ site, api: createLocal(storage), esc, store, render, failed, error: failed, zhOf: en => SKILL_NAMES[en] ?? null, toast: frame.toast, openDialog: frame.openDialog, closeDialog: frame.closeDialog });
const lost = putAside(storage);
openPlanner().then(() => { render(); if (lost) frame.toast('之前存的設定讀不出來，先從空白開始。原本的內容還留在瀏覽器裡，沒有刪掉。'); else if (!keeps) frame.toast('這個瀏覽器不讓網頁存資料：關掉這一頁，設定就會不見。'); }).catch(failed);
