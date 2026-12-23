// Starts the app and decides which screen to show.
import { homeScreen, recipeScreen, searchScreen } from './book.js';
import { cookScreen, cookSession, cookedScreen, timerStrip, watchAlarms } from './cook.js';
import { addScreen, checkScreen, editScreen, pasteScreen } from './edit.js';
import { SKIP, applyLook, backupScreen, coverScreen, favoritesScreen, deletedScreen, groupsScreen, installScreen, moreScreen, openScreen, pdfScreen, welcomeScreen } from './more.js';
import { giftScreen, wrapScreen } from './gift.js';
import { kitchenScreen } from './help.js';
import { planScreen } from './plan.js';
import { storyScreen } from './voice.js';
import { hushVoice } from './aloud.js';
import { load, state, tidyPhotos } from './store.js';
import * as T from './timers.js';
import { closeSheets, go, setRenderer, settle, toast } from './ui.js';
import { fill, h, icon, isInstalled } from './util.js';

const ROUTES = {
  '': homeScreen, search: searchScreen, add: addScreen, paste: pasteScreen, check: checkScreen, edit: editScreen, favorites: favoritesScreen, open: openScreen, install: installScreen, plan: planScreen, story: storyScreen, gift: giftScreen,
  recipe: recipeScreen, cook: cookScreen, cooked: cookedScreen,
  more: (sub) => ({ groups: groupsScreen, cover: coverScreen, pdf: pdfScreen, backup: backupScreen, kitchen: kitchenScreen, gift: wrapScreen, deleted: deletedScreen }[sub] || moreScreen)(),
};
const main = document.getElementById('screen');
const dock = document.getElementById('dock');
let current = null;
const scrolls = new Map();

const TABS = [['', 'Recipes', 'book'], ['plan', 'Plan', 'day'], ['add', 'Add', 'plus'], ['favorites', 'Favorites', 'heart'], ['more', 'More', 'dots']];
const tabs = (on) => h('nav', { class: 'tabs', 'aria-label': 'Main' }, TABS.map(([path, label, ic]) => h('button', { type: 'button', class: path === 'add' ? 'add' : null, 'aria-current': on === path ? 'page' : null, onclick: () => go(path) }, h('i', null, icon(ic)), h('span', null, label))));

function render({ keepScroll = false } = {}) {
  const path = location.hash.replace(/^#\/?/, '');
  let [name, ...args] = path.split('/').map(decodeURIComponent);
  if (!state.profile && !['open', 'install', 'gift'].includes(name)) name = 'welcome';
  const y = window.scrollY;
  if (current) { scrolls.set(current.path, y); if (current.view.leave) current.view.leave(); }
  let view;
  try { view = name === 'welcome' ? welcomeScreen() : (ROUTES[name] || homeScreen)(...args); } catch (e) {
    console.error(e);
    view = { main: [h('p', { class: 'empty' }, 'Something went wrong on this screen. Your recipes are safe.'), h('button', { type: 'button', class: 'btn primary', onclick: () => go('') }, 'Back to my book')] };
  }
  const back = current && !keepScroll && scrolls.has(path) && render.popping;
  current = { path, view };
  main.className = `screen ${view.cls || ''} ${view.bare ? 'bare' : ''}`.trim();
  fill(main, view.main);
  fill(dock, view.bare ? null : [view.dock || null, 'tab' in view ? tabs(view.tab) : null]);
  document.body.classList.toggle('cooking', name === 'cook');
  if (name !== 'cook') hushVoice();
  window.scrollTo(0, keepScroll ? y : back ? scrolls.get(path) : 0);
  if (!keepScroll && !view.after) main.focus({ preventScroll: true });
  if (view.after) view.after();
}
window.addEventListener('popstate', () => { closeSheets(); settle(); render.popping = true; render(); render.popping = false; });

async function start() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  try { await load(); } catch (e) {
    console.error(e);
    fill(main, h('div', { class: 'empty' }, h('h1', null, 'Your book didn’t open'), h('p', null, 'The phone’s storage isn’t answering. Close the app completely and open it again. If you’re in a private tab, open it in a normal one.'), h('button', { type: 'button', class: 'btn primary', onclick: () => location.reload() }, 'Try again')));
    return;
  }
  applyLook();
  setRenderer(render);
  document.getElementById('timers').append(timerStrip());
  watchAlarms();
  let awakeFor = 0;
  T.subscribe(() => { const n = T.running().length; if (n !== awakeFor) { awakeFor = n; if (!document.body.classList.contains('cooking')) T.keepAwake(n > 0); } });

  let skip = false;
  try { skip = localStorage.getItem(SKIP) === '1'; } catch { /* fine */ }
  const phone = matchMedia('(pointer: coarse)').matches;
  const c = cookSession();
  if (phone && !isInstalled() && !skip && !state.profile && !location.hash.startsWith('#/gift/')) history.replaceState(null, '', '#/install');
  else if (!location.hash.replace(/^#\/?/, '') && state.profile && c && state.recipes.has(c.id) && Date.now() - c.at < 4 * 36e5) {
    history.replaceState(null, '', `#/cook/${c.id}`); // she was cooking: go straight back to the same step
  }
  render();
  T.wake();
  document.documentElement.classList.add('ready');
  setTimeout(() => { tidyPhotos().catch(() => {}); }, 3000);
}

// ---------- working without internet ----------
if ('serviceWorker' in navigator) {
  const hadOne = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadOne && reloading) location.reload(); });
  navigator.serviceWorker.register('sw.js').then((reg) => {
    const offer = (w) => toast('A newer version is ready.', { action: 'Update', ms: 12000, onclick: () => { reloading = true; w.postMessage('update'); } });
    if (reg.waiting && hadOne) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && hadOne) offer(w); }); });
  }).catch((e) => console.warn('offline setup', e));
}
start();
