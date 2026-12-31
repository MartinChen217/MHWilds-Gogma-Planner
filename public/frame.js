// What a page of ours has whichever it is, 獵裝筆記 (app.js) or the public 抽選規劃 (site/main.js): the message at the bottom with its 復原, the
// dialog, and what clicks and the wheel do. The page has a <dialog>, styles.css, and buttons with data-action.
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
// Small things of this browser only. One that keeps nothing is no reason to stop.
export const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};

const UNDO_SECONDS = 30;
// modal: the <dialog>. action(button): what a button with data-action does; failed(error): says what went wrong. busy: something runs that is not to
// be left; opening, closing: what the page has to forget when a dialog is drawn, or closed by a button.
export function createFrame(modal, { action, failed, busy = () => false, opening = () => {}, closing = () => {} }) {
  const $ = (s, root = document) => root.querySelector(s);

  // While a dialog is open the rest of the page cannot be clicked, so the toast (and its 復原 button) moves into the
  // dialog; with no dialog it sits on the page. Recreated when a dialog's content replaced it. One with a button stays for
  // UNDO_SECONDS, and as long as the pointer is on it; × closes it.
  let toastTimer;
  function toast(message, actionLabel, run) {
    let el = $('#toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); }
    const host = modal.open ? modal : document.body;
    if (el.parentElement !== host) host.appendChild(el);
    el.innerHTML = `<span>${esc(message)}</span>${actionLabel ? `<button class="small ghost" id="toast-action">${esc(actionLabel)}</button><button class="toast-close" id="toast-close" aria-label="關閉">×</button>` : ''}`;
    el.classList.add('show'); el.classList.toggle('has-action', !!actionLabel);
    const hide = () => el.classList.remove('show'), wait = () => { clearTimeout(toastTimer); toastTimer = setTimeout(hide, actionLabel ? UNDO_SECONDS * 1000 : Math.max(4000, message.length * 150)); };
    if (actionLabel) { $('#toast-action').onclick = () => { hide(); run().catch(failed); }; $('#toast-close').onclick = hide; }
    el.onpointerenter = () => clearTimeout(toastTimer); el.onpointerleave = wait;
    wait();
  }

  function openDialog(title, content, footer = '', wide = false) {
    opening();
    modal.className = wide ? 'wide' : '';
    modal.innerHTML = `<div class="dialog-head"><h2>${esc(title)}</h2><button class="icon-button" data-action="close" aria-label="關閉">×</button></div>${content}<div class="dialog-error" id="dialog-error" role="alert"></div>${footer ? `<div class="dialog-foot">${footer}</div>` : ''}`;
    if (!modal.open) modal.showModal();
  }
  function closeDialog() { if (busy()) return; modal.close(); closing(); }
  // The event comes a frame later: by then another dialog may be open.
  modal.addEventListener('close', () => { const message = modal.open ? null : $('#toast', modal); if (message) document.body.append(message); }); // its 復原 is still there after the dialog
  // A click on the page behind the dialog (its backdrop) closes it, like ×. Only when the press also started there,
  // so selecting text or dragging a region inside the dialog and letting go outside does not close it.
  const outsideDialog = e => { const r = modal.getBoundingClientRect(); return e.target === modal && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  let pressedOutside = false;
  modal.addEventListener('pointerdown', e => { pressedOutside = outsideDialog(e); });
  modal.addEventListener('click', e => { if (pressedOutside && outsideDialog(e) && !busy()) closeDialog(); pressedOutside = false; });

  // A second click on a button whose action still runs does nothing (it would add the same item twice).
  const running = new WeakSet();
  document.addEventListener('click', e => {
    const button = e.target.closest('[data-action]'); if (!button || running.has(button)) return;
    running.add(button);
    action(button).catch(failed).finally(() => running.delete(button));
  });
  // The wheel over a number that is being edited would change it instead of scrolling. It leaves the field first: the number stays, the page scrolls.
  document.addEventListener('wheel', e => { if (e.target.type === 'number' && e.target === document.activeElement) e.target.blur(); }, {passive: true});

  return { toast, openDialog, closeDialog };
}
