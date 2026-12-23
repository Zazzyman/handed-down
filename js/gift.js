// Giving the app as a present. The note travels inside the link, after the #.
// Browsers never send that part to a website, so it isn't stored in the app's files or anywhere online.
import { COLORS, colorOf, state } from './store.js';
import { autoGrow, backButton, bottomBar, button, go, toast } from './ui.js';
import { fill, h, icon } from './util.js';

const MAX = { t: 40, f: 40, m: 600 };
function encode(o) {
  const bytes = new TextEncoder().encode(JSON.stringify(o));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decode(s) {
  try {
    const bin = atob(String(s).replace(/-/g, '+').replace(/_/g, '/'));
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    const str = (k) => (typeof o[k] === 'string' ? o[k].slice(0, MAX[k]) : '');
    return { t: str('t'), f: str('f'), m: str('m'), c: COLORS.some((c) => c.id === o.c) ? o.c : 'tomato' };
  } catch { return null; }
}
export const giftLink = (o) => `${new URL('./', document.baseURI).href}#/gift/${encode(o)}`;

const paper = (c) => ({ '--cover': c.hex, '--cover-rgb': c.rgb, '--cover-dark': c.dark });
function parcel(g, onopen) {
  const c = colorOf(g.c);
  const box = h('button', { type: 'button', class: 'parcel', vars: paper(c), onclick: () => { if (onopen) onopen(box); } },
    h('i', { class: 'ribbon up' }), h('i', { class: 'ribbon over' }), icon('bow', 'bow'),
    h('span', { class: 'gift-tag' }, h('b', null, g.t ? `To ${g.t}` : 'For you'), g.f ? h('small', null, `From ${g.f}`) : null));
  return box;
}

export function giftScreen(code) {
  const g = decode(code);
  if (!g) return { bare: true, cls: 'gift', main: [h('h1', null, 'This link is missing a piece'), h('p', null, 'Ask for it to be sent again, or go straight to the app.'), button('Go to the app', () => go('', { replace: true }), { cls: 'primary wide' })] };
  const area = h('div', { class: 'gift-area', vars: paper(colorOf(g.c)) });
  const open = (box) => {
    box.classList.add('opening');
    setTimeout(() => {
      fill(area, h('div', { class: 'gift-note' }, h('h1', null, g.t ? `${g.t}, this is for you` : 'This is for you'), g.m ? h('p', { class: 'story' }, g.m) : null, g.f ? h('p', { class: 'gift-from' }, g.f) : null,
        h('p', null, 'It’s a cookbook for your phone. Fill it with your own recipes.')),
      button('Open my cookbook', () => go(state.profile ? '' : 'install', { replace: true }), { cls: 'primary wide' }));
      const head = area.querySelector('h1');
      head.tabIndex = -1;
      head.focus({ preventScroll: true });
    }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 650);
  };
  fill(area, parcel(g, open), h('p', { class: 'gift-hint' }, 'Tap to open'));
  return { bare: true, cls: 'gift', main: [area] };
}

export function wrapScreen() {
  const g = { t: '', f: state.profile ? state.profile.name : '', m: '', c: 'tomato' };
  const preview = h('div', { class: 'preview small-parcel' });
  const draw = () => fill(preview, parcel(g));
  draw();
  const input = (id, k, placeholder) => { const el = h('input', { class: 'field', id, value: g[k], maxlength: String(MAX[k]), placeholder, autocapitalize: 'words', autocomplete: 'off', oninput: () => { g[k] = el.value.trim(); draw(); } }); return el; };
  const note = autoGrow(h('textarea', { class: 'field', id: 'gift-note', rows: '3', maxlength: String(MAX.m), placeholder: 'Merry Christmas! For all the recipes we never want to lose.', oninput: () => { g.m = note.value.trim(); } }));
  const local = /^(?:localhost|127\.|\[::1\])/.test(location.hostname);
  return {
    main: [h('h1', null, 'Give it as a present'), h('p', { class: 'quiet' }, 'Makes a link that opens as a wrapped present with your note inside. Then it shows how to put the app on the home screen.'), preview,
      h('label', { class: 'label', for: 'gift-to' }, 'To'), input('gift-to', 't', 'Their name'), h('label', { class: 'label', for: 'gift-from' }, 'From'), input('gift-from', 'f', 'Your name'),
      h('label', { class: 'label', for: 'gift-note' }, 'Your note'), note,
      h('div', { class: 'chips' }, COLORS.map((c) => h('button', { type: 'button', class: 'dot', 'aria-label': `${c.name} wrapping`, vars: { '--c': c.hex }, onclick: () => { g.c = c.id; draw(); } }))),
      h('p', { class: 'quiet' }, 'Your note is part of the link itself. It never goes on the website, but anyone who has the link can read it.'),
      local ? h('p', { class: 'warn' }, 'The app isn’t online yet, so this link only works on this computer. Make the real one after it’s online.') : null],
    dock: bottomBar(backButton('more'), button('Send the link', async () => {
      const url = giftLink(g);
      if (navigator.share) { try { await navigator.share({ url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it into a message.'); } catch { toast('This browser can’t share or copy the link.'); }
    }, { cls: 'primary grow', ic: 'gift' }), h('button', { type: 'button', class: 'bar-btn', onclick: () => go(`gift/${encode(g)}`) }, icon('play'), h('span', null, 'Try it'))),
  };
}
