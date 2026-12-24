// Turns the chosen cover color into every color on the screen, light or dark.
import { colorOf, state } from './store.js';
import { APP } from './util.js';

const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => { const [x, y] = [parts(a), parts(b)]; return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };

/** What a book looks like from the outside. The same by day and by night. */
export const clothVars = (c) => ({ '--cloth': c.cloth, '--cloth-deep': mix(c.cloth, '#000000', 0.42), '--cloth-high': mix(c.cloth, '#ffffff', 0.13), '--foil-1': c.foil[0], '--foil-2': c.foil[1], '--foil-3': c.foil[2], '--cover-rgb': c.rgb });
/** What the pages inside look like. */
export function pageVars(c, dark) {
  if (!dark) {
    return { '--cover': c.hex, '--cover-dark': c.dark, '--press': mix(c.hex, '#000000', 0.18), '--tint': mix('#ffffff', c.hex, 0.075), '--wash': mix('#ffffff', c.hex, 0.14), '--page': mix('#f8f8f9', c.hex, 0.012) };
  }
  return { '--cover': mix(c.hex, '#ffffff', c.id === 'iron' ? 0.3 : 0.1), '--cover-dark': c.lit, '--press': mix(c.hex, '#000000', 0.12), '--tint': mix('#1d1d20', c.hex, 0.24), '--wash': mix('#26262a', c.hex, 0.36), '--page': mix('#101012', c.hex, 0.035) };
}

/** Small movements stay on unless the phone asks for less. The bigger scenes can be turned off too. */
export const canMove = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
export const scenesOn = () => state.settings.scenes !== 'off' && canMove();

const night = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => state.settings.look === 'dark' || (state.settings.look !== 'light' && night.matches);
export const coverTitle = () => { const p = state.profile; return p ? (p.title || '').trim() || `${p.name}’s Cookbook` : APP; };
/** Long names need smaller letters to stay on the cover. */
export function titleSize(t) {
  const word = Math.max(...t.split(/\s+/).map((w) => w.length));
  return Math.min(1, 9.5 / word, 34 / Math.max(34, t.length * 1.15));
}

/** The strip behind the clock matches whatever is at the top of the screen: 'page', 'card', 'cloth' or a color. */
let top = 'page';
export function barColor(where = top) {
  top = where;
  const s = getComputedStyle(document.documentElement);
  const v = where.startsWith('#') ? where : s.getPropertyValue(`--${where}`).trim();
  const m = document.querySelector('meta[name="theme-color"]');
  if (v && m.content !== v) m.content = v;
}

const LOOK = 'handed-down:look';
export function applyLook() {
  const c = colorOf(state.profile && state.profile.color);
  const root = document.documentElement;
  const dark = isDark();
  for (const [k, v] of Object.entries({ ...clothVars(c), ...pageVars(c, dark) })) root.style.setProperty(k, v);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.text = state.settings.text;
  root.dataset.hand = state.settings.hand;
  root.style.setProperty('--book-title', JSON.stringify(coverTitle()));
  root.style.setProperty('--title-size', String(titleSize(coverTitle())));
  barColor();
  // Kept where first.js can read it at once, so the right cover is there from the very first moment.
  try {
    if (state.profile) localStorage.setItem(LOOK, JSON.stringify({ cloth: clothVars(c), light: pageVars(c, false), dark: pageVars(c, true), look: state.settings.look, text: state.settings.text, scenes: state.settings.scenes, title: coverTitle(), size: titleSize(coverTitle()) }));
  } catch { /* fine: the cover just starts out red */ }
}
night.addEventListener('change', () => { if (state.settings.look === 'auto') applyLook(); });
