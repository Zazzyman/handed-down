// Giving the app as a present. The note travels inside the link, after the #.
// Browsers never send that part to a website, so it isn't stored in the app's files or anywhere online.
import { foilFill } from './emblems.js';
import { clothVars } from './look.js';
import { miniBook, settleNote, snow, unwrap } from './scenes.js';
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

const BOW = `<svg xmlns="http://www.w3.org/2000/svg" class="bow" viewBox="0 0 120 92" aria-hidden="true"><path d="M56 48C48 63 37 73 23 81l13 2 5 9c11-12 18-26 22-41Z"/><path d="M64 48c8 15 19 25 33 33l-13 2-5 9C68 80 61 66 57 51Z"/>
<g class="loop-l"><path d="M60 46C46 13 9 5 6 27 3 51 40 57 60 46Z"/><path class="fold" d="M55 44C44 32 27 23 16 27c7 11 24 18 39 17Z"/></g><g class="loop-r"><path d="M60 46C74 13 111 5 114 27c3 24-34 30-54 19Z"/><path class="fold" d="M65 44c11-12 28-21 39-17-7 11-24 18-39 17Z"/></g>
<path d="M51 38c5-3 13-3 18 0 2.500 5.500 2.500 11.500 0 17-5 3-13 3-18 0-2.500-5.500-2.500-11.500 0-17Z"/></svg>`;
const bow = () => foilFill(document.importNode(new DOMParser().parseFromString(BOW, 'image/svg+xml').documentElement, true));

function parcel(g, onopen) {
  const c = colorOf(g.c);
  const box = h('button', { type: 'button', class: 'parcel', vars: clothVars(c), onclick: () => { if (onopen) onopen(box); } },
    h('i', { class: 'wrap l' }), h('i', { class: 'wrap r' }), ['t', 'b', 'w', 'e'].map((x) => h('i', { class: `ribbon ${x}` })), bow(),
    h('span', { class: 'gift-tag' }, h('b', null, g.t ? `To ${g.t}` : 'For you'), g.f ? h('small', null, `From ${g.f}`) : null));
  return box;
}

export function giftScreen(code) {
  const g = decode(code);
  if (!g) return { bare: true, cls: 'gift', main: [h('h1', null, 'This link is missing a piece'), h('p', null, 'Ask for it to be sent again, or go straight to the app.'), button('Go to the app', () => go('', { replace: true }), { cls: 'primary wide' })] };
  const stage = h('div', { class: 'stage', vars: clothVars(colorOf(g.c)) });
  let opened = false;
  const open = async (box) => {
    if (opened) return;
    opened = true;
    const book = miniBook(g.t ? `${g.t}’s Cookbook` : 'Your Cookbook', g.c);
    stage.querySelector('.gift-hint').classList.add('gone');
    const from = await unwrap(stage, box, book);
    if (!stage.isConnected) return;
    const note = h('div', { class: 'gift-note' }, h('h1', { tabindex: '-1' }, g.t ? `${g.t}, this is for you` : 'This is for you'), g.m ? h('p', { class: 'story' }, g.m) : null, g.f ? h('p', { class: 'gift-from' }, g.f) : null,
      h('p', { class: 'plain-line' }, 'It’s a cookbook for your phone. Fill it with your own recipes.'));
    const next = button('Open my cookbook', () => go(state.profile ? '' : 'install', { replace: true }), { cls: 'primary wide' });
    stage.classList.add('opened');
    fill(stage, snow(), book, note, next);
    settleNote(from, book, note, next);
    note.firstChild.focus({ preventScroll: true });
  };
  fill(stage, snow(), parcel(g, open), h('p', { class: 'gift-hint' }, 'Tap to open'));
  return { bare: true, cls: 'gift', bar: colorOf(g.c).cloth, main: [stage] };
}

let wrapping = null; // kept while the app is open, so Try it and Back still have the note
export function wrapScreen() {
  const g = wrapping = wrapping || { t: '', f: state.profile ? state.profile.name : '', m: '', c: 'tomato' };
  const preview = h('div', { class: 'preview small-parcel' });
  const draw = () => fill(preview, parcel(g));
  draw();
  const input = (id, k, placeholder) => { const el = h('input', { class: 'field', id, value: g[k], maxlength: String(MAX[k]), placeholder, autocapitalize: 'words', autocomplete: 'off', oninput: () => { g[k] = el.value.trim(); draw(); } }); return el; };
  const note = autoGrow(h('textarea', { class: 'field', id: 'gift-note', rows: '3', maxlength: String(MAX.m), placeholder: 'Merry Christmas! For all the recipes we never want to lose.', value: g.m, oninput: () => { g.m = note.value.trim(); } }));
  const colors = h('div', { class: 'wrap-colors' });
  const drawColors = () => fill(colors, COLORS.map((c) => h('button', { type: 'button', class: 'dot', 'aria-label': `${c.name} wrapping`, 'aria-pressed': String(c.id === g.c), vars: { '--c': c.hex }, onclick: () => { g.c = c.id; draw(); drawColors(); } })));
  drawColors();
  const local = /^(?:localhost|127\.|\[::1\])/.test(location.hostname);
  return {
    main: [h('h1', null, 'Give it as a present'), h('p', { class: 'quiet' }, 'Makes a link that opens as a wrapped present with your note inside. Then it shows how to put the app on the home screen.'), preview,
      h('label', { class: 'label', for: 'gift-to' }, 'To'), input('gift-to', 't', 'Their name'), h('label', { class: 'label', for: 'gift-from' }, 'From'), input('gift-from', 'f', 'Your name'),
      h('label', { class: 'label', for: 'gift-note' }, 'Your note'), note,
      colors,
      h('p', { class: 'quiet' }, 'Your note is part of the link itself. It never goes on the website, but anyone who has the link can read it.'),
      local ? h('p', { class: 'warn' }, 'The app isn’t online yet, so this link only works on this computer. Make the real one after it’s online.') : null],
    dock: bottomBar(backButton('more'), button('Send the link', async () => {
      const url = giftLink(g);
      if (navigator.share) { try { await navigator.share({ url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it into a message.'); } catch { toast('This browser can’t share or copy the link.'); }
    }, { cls: 'primary grow', ic: 'gift' }), h('button', { type: 'button', class: 'bar-btn', onclick: () => go(`gift/${encode(g)}`) }, icon('play'), h('span', null, 'Try it'))),
  };
}
