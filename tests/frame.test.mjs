// What the pages share (public/frame.js): the message with its 復原, the dialog, clicks and the wheel. As much of a document as they need.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrame, esc} from '../public/frame.js';

function page({busy = () => false} = {}) {
  const seen = {actions: [], errors: [], forgot: []}, on = {}, inModal = {}, body = {append(el) { inModal['#toast'] = null; seen.onPage = el; }, appendChild(el) { el.parentElement = this; seen.onPage = el; }};
  const element = () => ({classList: {add() {}, remove() {}, toggle() {}}, setAttribute() {}});
  globalThis.document = {body, activeElement: null, createElement: element, querySelector: s => ({'#toast': null, '#toast-action': seen.undo ??= {}, '#toast-close': {}})[s], addEventListener: (type, run, options) => { on[type] = run; seen[type] = options; }};
  const modal = {open: false, on: {}, addEventListener(type, run) { (this.on[type] ??= []).push(run); }, fire(type, e = {}) { for (const run of this.on[type]) run(e); }, showModal() { this.open = true; }, close() { this.open = false; seen.closed = (seen.closed ?? 0) + 1; },
    querySelector: s => inModal[s], appendChild(el) { el.parentElement = this; inModal['#toast'] = el; }, getBoundingClientRect: () => ({left: 100, right: 200, top: 100, bottom: 200})};
  let done; const frame = createFrame(modal, {action: button => { seen.actions.push(button); return new Promise(ok => { done = ok; }); }, failed: e => seen.errors.push(e.message), busy, opening: () => seen.forgot.push('opening'), closing: () => seen.forgot.push('closing')});
  return {...frame, modal, seen, on, inModal, finish: () => { done(); return new Promise(setImmediate); }};
}
const quiet = run => async () => { const timers = [], real = globalThis.setTimeout; globalThis.setTimeout = (...a) => { const t = real(...a); timers.push(t); return t; }; try { await run(); } finally { globalThis.setTimeout = real; timers.forEach(clearTimeout); delete globalThis.document; } };

test('text is shown as text', () => assert.equal(esc(`<b title="x">&'`), '&lt;b title=&quot;x&quot;&gt;&amp;&#39;'));

test('a message with 復原 is still there when the dialog it was shown in is closed', quiet(() => {
  const p = page(), message = {};
  p.modal.fire('close'); assert.equal(p.seen.onPage, undefined, 'nothing to move');
  p.inModal['#toast'] = message; p.modal.open = true; p.modal.fire('close'); assert.equal(p.seen.onPage, undefined, 'another dialog is open by now');
  p.modal.open = false; p.modal.fire('close'); assert.equal(p.seen.onPage, message);
}));

test('a message is shown in the open dialog, else on the page; an error of its 復原 is said', quiet(async () => {
  const p = page(); p.toast('甲'); assert.match(p.seen.onPage.innerHTML, /^<span>甲<\/span>$/);
  p.modal.open = true; p.toast('<乙>', '復原', async () => { throw new Error('不能復原'); }); assert.match(p.inModal['#toast'].innerHTML, /^<span>&lt;乙&gt;<\/span><button [^>]*id="toast-action">復原</);
  p.seen.undo.onclick(); await new Promise(setImmediate); assert.deepEqual(p.seen.errors, ['不能復原']);
}));

test('a dialog is closed by a click beside it, not by letting go there; and not while something runs', quiet(() => {
  let busy = false; const p = page({busy: () => busy}), at = (x, y) => ({target: p.modal, clientX: x, clientY: y}), click = (down, up) => { p.modal.fire('pointerdown', at(...down)); p.modal.fire('click', at(...up)); };
  p.openDialog('標題 <1>', '<p>內容</p>', '<button>好</button>'); assert.ok(p.modal.open); assert.match(p.modal.innerHTML, /<h2>標題 &lt;1&gt;<\/h2>.*<p>內容<\/p>.*id="dialog-error".*<div class="dialog-foot"><button>好/); assert.deepEqual(p.seen.forgot, ['opening']);
  click([150, 150], [50, 50]); click([50, 50], [150, 150]); assert.ok(p.modal.open); busy = true; click([50, 50], [50, 50]); assert.ok(p.modal.open);
  busy = false; click([50, 50], [50, 50]); assert.ok(!p.modal.open); assert.deepEqual(p.seen.forgot, ['opening', 'closing']);
}));

test('a second click on a button whose action still runs does nothing', quiet(async () => {
  const p = page(), button = {}, click = () => p.on.click({target: {closest: s => { assert.equal(s, '[data-action]'); return button; }}});
  click(); click(); assert.equal(p.seen.actions.length, 1); await p.finish(); click(); assert.equal(p.seen.actions.length, 2); p.on.click({target: {closest: () => null}}); assert.equal(p.seen.actions.length, 2);
}));

test('the wheel over a number that is being edited scrolls the page and leaves the number', quiet(() => {
  const p = page(), left = [], field = type => ({type, blur() { left.push(type); }}), number = field('number'), text = field('text'); assert.deepEqual(p.seen.wheel, {passive: true});
  for (const [active, over] of [[number, number], [number, text], [text, text], [text, number]]) { document.activeElement = active; p.on.wheel({target: over}); }
  assert.deepEqual(left, ['number'], 'only the number field that is being edited');
}));
