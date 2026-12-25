// Shared pieces of the interface: sheets, messages, stars, pickers and getting around.
import { canMove } from './look.js';
import { fill, h, icon, put } from './util.js';
import { picture } from './photos.js';

// ---------- getting around ----------
let renderNow = () => {};
export const setRenderer = (fn) => { renderNow = fn; };
export const refresh = () => renderNow({ keepScroll: true });
// Each step forward is numbered, so Back always knows whether there is somewhere to go back to.
const depth = () => (history.state && history.state.i) || 0;
export function go(path, { replace = false } = {}) {
  closeSheets();
  const url = `#/${path}`;
  if (replace) history.replaceState({ i: depth() }, '', url);
  else if (location.hash !== url) history.pushState({ i: depth() + 1 }, '', url);
  renderNow({});
}
/** Finish something: go to a screen so that Back from there leads to the book, not back through the form. */
let landing = null;
export function land(path) {
  if (!depth()) { go(path, { replace: true }); return; }
  closeSheets();
  landing = path;
  history.go(-depth());
}
export function settle() {
  if (landing === null) return;
  history.replaceState({ i: 0 }, '', '#/');
  if (landing) history.pushState({ i: 1 }, '', `#/${landing}`);
  landing = null;
}
export function back(fallback = '') {
  if (depth() > 0) history.back(); else go(fallback, { replace: true });
}

// ---------- buttons and bars ----------
export const button = (label, onclick, { cls = '', ic = null, ...rest } = {}) => h('button', { type: 'button', class: `btn ${cls}`.trim(), onclick, ...rest }, ic && icon(ic), h('span', null, label));
export const iconButton = (label, ic, onclick, cls = '') => h('button', { type: 'button', class: `icon-btn ${cls}`.trim(), 'aria-label': label, onclick }, icon(ic));

/** The bar at the bottom of every inner screen, where a thumb can reach it. */
export const bottomBar = (...kids) => h('div', { class: 'bar' }, kids);
export const backButton = (fallback = '', onclick = null) => h('button', { type: 'button', class: 'bar-btn', onclick: onclick || (() => back(fallback)) }, icon('back'), h('span', null, 'Back'));

// ---------- sheets ----------
/** Close it now, and let it slide away behind whatever comes next. */
function dismiss(el) {
  if (!el.open) return;
  if (canMove()) { el.classList.add('leaving'); setTimeout(() => el.remove(), 260); }
  el.close();
}
export function closeSheets() { for (const d of document.querySelectorAll('dialog.sheet[open]')) dismiss(d); }

/** The little handle at the top can be pulled down to close. */
function pullable(el, grab) {
  let from = null;
  let y = 0;
  const move = (e) => { if (from === null) return; y = Math.max(0, e.clientY - from); el.style.setProperty('--drag', `${y}px`); el.style.setProperty('transform', `translateY(${y}px)`); };
  const drop = () => {
    if (from === null) return;
    from = null;
    if (y > 80) { el.style.removeProperty('transform'); dismiss(el); return; }
    el.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.3, 1.35, .5, 1)' });
    el.style.removeProperty('transform');
    el.style.removeProperty('--drag');
  };
  grab.addEventListener('pointerdown', (e) => { from = e.clientY; y = 0; try { grab.setPointerCapture(e.pointerId); } catch { /* fine */ } });
  grab.addEventListener('pointermove', move);
  grab.addEventListener('pointerup', drop);
  grab.addEventListener('pointercancel', drop);
}

/** A panel that slides up from the bottom. Resolves when it closes. */
export function sheet(title, content, { cls = '', closeLabel = 'Close', onclose = () => {} } = {}) {
  const head = title ? h('h2', { class: 'sheet-title', tabindex: '-1' }, h('span', null, title)) : null;
  const body = h('div', { class: 'sheet-body' }, head, content);
  const grab = closeLabel ? h('div', { class: 'grab', 'aria-hidden': 'true' }) : null;
  const el = h('dialog', { class: `sheet ${cls}`.trim(), 'aria-label': title || 'Panel' }, grab, body);
  const close = () => dismiss(el);
  if (grab) { pullable(el, grab); el.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); }
  if (closeLabel) put(el, h('div', { class: 'sheet-foot' }, button(closeLabel, close, { cls: 'plain' })));
  el.addEventListener('close', () => { if (!el.classList.contains('leaving')) el.remove(); onclose(); });
  el.addEventListener('click', (e) => { if (e.target === el) close(); });
  document.body.append(el);
  el.showModal();
  if (head) head.focus({ preventScroll: true });
  return { el, body, close };
}

/** Ask before doing something. Resolves true or false. */
export function ask(title, text, yes, { danger = false, no = 'Cancel' } = {}) {
  return new Promise((ok) => {
    let answer = false;
    const s = sheet(title, [
      text && h('p', null, text),
      button(yes, () => { answer = true; s.close(); }, { cls: danger ? 'danger wide' : 'primary wide' }),
    ], { closeLabel: no, onclose: () => ok(answer) });
  });
}
export const explain = (title, ...text) => sheet(title, text.map((t) => (typeof t === 'string' ? h('p', null, t) : t)), { closeLabel: 'OK' });

/** Choices as big rows: [label, icon, action, note, cls] */
export function menu(title, rows, opts) {
  const s = sheet(title, h('div', { class: 'menu' }, rows.filter(Boolean).map(([label, ic, act, note, cls]) =>
    h('button', { type: 'button', class: `menu-row ${cls || ''}`.trim(), onclick: () => { s.close(); act(); } }, icon(ic), h('span', null, h('b', null, label), note && h('small', null, note))))), { closeLabel: 'Cancel', ...opts });
  return s;
}

// ---------- short messages ----------
let toastTimer;
export function toast(text, { action = null, onclick = null, ms = 4000 } = {}) {
  const box = document.getElementById('toast');
  clearTimeout(toastTimer);
  fill(box, h('span', null, text), action && h('button', { type: 'button', onclick: () => { box.classList.remove('on'); onclick(); } }, action));
  box.classList.add('on');
  toastTimer = setTimeout(() => box.classList.remove('on'), ms);
}

export function sayError(e, doing = '') {
  console.warn(e);
  const full = e && (e.name === 'QuotaExceededError' || /quota/i.test(e.message || ''));
  if (full) return explain('Your phone is out of room', 'That could not be saved, but everything already in your book is still there.', 'Free up some space on the phone, or make a backup and remove a few pictures, then try again.');
  return explain(doing || 'That didn’t work', e && e.message ? e.message : 'Please try again.');
}

// ---------- stars ----------
export function stars(value, { small = false } = {}) {
  const label = `${(Math.round(value * 10) / 10).toString()} out of 5 stars`;
  const el = h('span', { class: `stars ${small ? 'small' : ''}`.trim(), role: 'img', 'aria-label': label });
  for (let i = 1; i <= 5; i++) el.append(icon('star', value >= i - 0.25 ? 'on' : value >= i - 0.75 ? 'half' : ''));
  return el;
}
export function starPicker(name, value, onpick) {
  const el = h('div', { class: 'star-pick', role: 'radiogroup', 'aria-label': `${name}'s rating` });
  const draw = (fresh = false) => fill(el, [1, 2, 3, 4, 5].map((i) => h('button', {
    type: 'button', role: 'radio', 'aria-checked': String(i === value), 'aria-label': `${name}: ${i} ${i === 1 ? 'star' : 'stars'}`,
    vars: { '--i': i }, onclick: () => { value = value === i ? 0 : i; onpick(value); draw(true); },
  }, icon('star', i <= value ? `on ${fresh ? 'pop' : ''}` : ''))), fresh && value === 5 && canMove() ? sparks(14, 34, 84) : null);
  draw();
  return el;
}

/** A burst of foil flecks. */
export const sparks = (n, near, far) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
  const d = near + Math.random() * (far - near);
  return h('i', { class: 'fleck', 'aria-hidden': 'true', vars: { '--x': `${Math.cos(a) * d}px`, '--y': `${Math.sin(a) * d}px`, '--r': `${Math.random() * 500 - 250}deg`, '--s': 0.5 + Math.random() } });
});

// ---------- pictures ----------
export function filePicker({ accept = null, multiple = false, id = null, onpick }) {
  const input = h('input', { type: 'file', class: 'hidden-file', tabindex: '-1', 'aria-hidden': 'true', multiple, id, ...(accept ? { accept } : {}) });
  input.addEventListener('change', () => { const f = [...input.files]; input.value = ''; if (f.length) onpick(f); });
  return input;
}
export function viewPicture(photo, alt) {
  let zoom = 1;
  const img = picture(photo, { alt, cls: 'zoom-img' });
  const box = h('div', { class: 'zoom-box' }, img);
  const set = (z) => { zoom = Math.min(4, Math.max(1, z)); img.style.setProperty('width', `${zoom * 100}%`); };
  sheet('', [box, h('div', { class: 'zoom-tools' }, iconButton('Smaller', 'minus', () => set(zoom - 0.5)), iconButton('Bigger', 'plus', () => set(zoom + 0.5)))], { cls: 'full', closeLabel: 'Close' });
}

/** Grow a text box to fit what is typed in it. */
export function autoGrow(el) {
  const fit = () => { el.style.setProperty('height', 'auto'); el.style.setProperty('height', `${el.scrollHeight + 2}px`); };
  el.addEventListener('input', fit);
  requestAnimationFrame(fit);
  el.fit = fit;
  return el;
}

/** Prepare a file first, then offer the button. Phones only open the share sheet straight from a tap. */
export function prepareFile({ title, intro, busy, make, ready, buttonLabel, onsent, art = null, also = null }) {
  const bar = h('div', { class: 'progress' }, h('i'));
  const status = h('p', { class: 'quiet', role: 'status' }, busy);
  const area = h('div', { class: 'stack' }, art, status, bar);
  const s = sheet(title, [intro, area]);
  const progress = (v) => bar.firstChild.style.setProperty('width', `${Math.round(v * 100)}%`);
  const run = async () => {
    try {
      const made = await make(progress);
      if (!s.el.open) return;
      const { send } = await import('./share.js');
      const b = button(buttonLabel, async () => {
        b.disabled = true;
        try {
          const how = await send(made.file);
          if (how !== 'cancelled') { s.close(); await onsent(how, made); }
        } catch (e) { fill(status, e.message); }
        b.disabled = false;
      }, { cls: 'primary wide', ic: 'share' });
      fill(area, h('p', { role: 'status' }, ready(made)), status, b, also && also(s));
      fill(status, '');
    } catch (e) { fill(area, h('p', { class: 'warn' }, e.message || 'That didn’t work. Please try again.')); console.warn(e); }
  };
  run();
  return s;
}
