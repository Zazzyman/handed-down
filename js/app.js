// Starts the app and decides which screen to show.
import { homeScreen, recipeScreen, searchScreen } from './book.js';
import { cookScreen, cookSession, cookedScreen, timerStrip, watchAlarms } from './cook.js';
import { addScreen, checkScreen, editScreen, pasteScreen } from './edit.js';
import { SKIP, backupScreen, coverScreen, favoritesScreen, deletedScreen, groupsScreen, installScreen, moreScreen, openScreen, pdfScreen, welcomeScreen } from './more.js';
import { giftScreen, wrapScreen } from './gift.js';
import { applyLook, barColor, canMove } from './look.js';
import { playOpening } from './scenes.js';
import { kitchenScreen } from './help.js';
import { planScreen } from './plan.js';
import { storyScreen } from './voice.js';
import { hushVoice } from './aloud.js';
import { load, state, tidyPhotos } from './store.js';
import * as T from './timers.js';
import { closeSheets, go, refresh, setRenderer, settle, toast } from './ui.js';
import { fill, h, icon, isInstalled, today } from './util.js';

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

function show(path, { keepScroll, popping }) {
  let [name, ...args] = path.split('/').map(decodeURIComponent);
  if (!state.profile && !['open', 'install', 'gift'].includes(name)) name = 'welcome';
  const y = window.scrollY;
  if (current) { scrolls.set(current.path, y); if (current.view.leave) current.view.leave(); }
  let view;
  try { view = name === 'welcome' ? welcomeScreen() : (ROUTES[name] || homeScreen)(...args); } catch (e) {
    console.error(e);
    view = { main: [h('p', { class: 'empty' }, 'Something went wrong on this screen. Your recipes are safe.'), h('button', { type: 'button', class: 'btn primary', onclick: () => go('') }, 'Back to my book')] };
  }
  const back = current && !keepScroll && scrolls.has(path) && popping;
  current = { path, view };
  main.className = `screen ${view.cls || ''} ${view.bare ? 'bare' : ''}`.trim();
  fill(main, view.main);
  fill(dock, view.bare ? null : [view.dock || null, 'tab' in view ? tabs(view.tab) : null]);
  document.body.classList.toggle('cooking', name === 'cook');
  if (name !== 'cook') hushVoice();
  barColor(view.bar || 'page');
  window.scrollTo(0, keepScroll ? y : back ? scrolls.get(path) : 0);
  if (!keepScroll && !view.after) main.focus({ preventScroll: true });
  if (view.after) view.after();
}

// ---------- turning from one screen to the next ----------
const root = document.documentElement;
const STILL = /^(?:search|edit|paste|check|story|open|gift|more\/backup)(?:\/|$)/; // these open the keyboard or a sheet straight away
const onScreen = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.bottom > 40 && r.top < innerHeight - 120; };
/** The picture that both screens share: a small one in a list, a big one on the recipe. */
const plate = (path, id) => (path === `recipe/${id}` ? main.querySelector('.photos') : main.querySelector(`.row[href="#/recipe/${id}"] .thumb`));
const depth = () => (history.state && history.state.i) || 0;
let deep = 0;
let turn = 0;
let turning = null;

function render({ keepScroll = false, popping = false, native = false } = {}) {
  const path = location.hash.replace(/^#\/?/, '');
  const was = current;
  const how = { keepScroll, popping };
  const me = ++turn;
  const before = deep;
  deep = depth();
  const plain = !was || keepScroll || native || was.path === path || STILL.test(path) || !canMove() || document.visibilityState !== 'visible' || document.querySelector('.scene, dialog[open]');
  if (plain) { show(path, how); return; }
  if (!document.startViewTransition) {
    show(path, how);
    main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    return;
  }
  const cooking = [path, was.path].some((x) => x.startsWith('cook/'));
  const id = !cooking && (/^recipe\/([^/]+)$/.exec(path) || /^recipe\/([^/]+)$/.exec(was.path) || [])[1];
  const named = [];
  const name = (el, as) => { if (el) { el.style.setProperty('view-transition-name', as); named.push(el); } };
  const from = id && plate(was.path, id);
  const shared = onScreen(from);
  if (shared) { name(from, 'plate'); name(main.querySelector('.recipe .leaf'), 'leaf'); }
  root.dataset.turn = path.startsWith('cook/') ? 'cook' : was.path.startsWith('cook/') ? 'uncook' : 'tab' in was.view && !path.includes('/') && !popping && deep <= before + 1 && TABS.some(([t]) => t === path) ? 'tab' : popping && deep <= before ? 'back' : 'forward';
  const vt = document.startViewTransition(async () => {
    if (me !== turn) return; // she already went somewhere else
    show(path, how);
    const to = shared && plate(path, id);
    if (!onScreen(to)) return;
    name(to, 'plate');
    name(main.querySelector('.recipe .leaf'), 'leaf');
    // Give the picture a moment to load, so it grows instead of blinking.
    const img = to.querySelector('img');
    if (img && !img.complete) await Promise.race([new Promise((ok) => { img.onload = img.onerror = ok; }), new Promise((ok) => { setTimeout(ok, 140); })]);
  });
  turning = vt;
  vt.ready.catch(() => {});
  vt.updateCallbackDone.catch((e) => console.error(e));
  vt.finished.catch(() => {}).finally(() => { for (const el of named) el.style.removeProperty('view-transition-name'); if (turning === vt) delete root.dataset.turn; });
}
window.addEventListener('popstate', (e) => { closeSheets(); settle(); render({ popping: true, native: e.hasUAVisualTransition === true }); });

async function start() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  try { await load(); } catch (e) {
    console.error(e);
    document.getElementById('opening').remove();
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
  turnTheDay();
  T.wake();
  playOpening();
  setTimeout(() => { tidyPhotos().catch(() => {}); }, 3000);
}

/** Phones keep an app open for days. When the date changes, "Today" and the week move on, but never under her fingers. */
function turnTheDay() {
  let day = today();
  const look = () => {
    if (document.visibilityState !== 'visible' || today() === day) return;
    const screen = location.hash.replace(/^#\/?/, '');
    const typing = document.activeElement && document.activeElement.matches('input, textarea');
    if (document.querySelector('dialog[open]') || typing) return; // the next look is a minute away
    day = today();
    if (!screen || screen === 'plan') refresh();
    if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
  };
  document.addEventListener('visibilitychange', look);
  window.addEventListener('pageshow', look);
  setInterval(look, 60000);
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
