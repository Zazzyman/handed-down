// This week's dinners, and the shopping list that comes out of them.
import { isHeading, lineText, scaleLine } from './amounts.js';
import { AISLES, aisleOf, howMuch, listText, mergeLine, usuallyHome } from './aisles.js';
import { factorOf, ingredientItems, setFactor, thumb } from './book.js';
import { recipesSorted, saveBook, state } from './store.js';
import { ask, button, go, iconButton, menu, refresh, sayError, sheet, toast } from './ui.js';
import { fill, fold, h, icon, isoDate, plural, today, uid } from './util.js';

let tab = 'week';
export const showPlan = (t) => { tab = t; };
const save = () => saveBook().catch((e) => sayError(e, 'That wasn’t saved'));

// ---------- days ----------
const isoPlus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return isoDate(d); };
const dayName = (iso, n) => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : new Date(`${iso}T12:00`).toLocaleDateString(undefined, { weekday: 'long' }));
const shortDate = (iso) => new Date(`${iso}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
export const nextDays = () => Array.from({ length: 7 }, (_, i) => { const iso = isoPlus(i); return { iso, name: dayName(iso, i) }; });
export const plannedFor = (iso) => state.week.filter((w) => w.date === iso && (w.text || state.recipes.has(w.recipeId)));
const times = (f) => (f && f !== 1 ? ` ×${Math.round(f * 100) / 100}` : '');
const titleOf = (w) => (w.recipeId ? state.recipes.get(w.recipeId).name + times(w.factor) : w.text);

function put(entry) {
  const old = isoPlus(-7);
  state.week = [...state.week.filter((w) => w.date >= old && w.id !== entry.id), entry];
  save();
}
const openPlanned = (w, where = 'recipe') => { setFactor(w.recipeId, w.factor || 1); go(`${where}/${w.recipeId}`); };

function pickDay(title, onpick) {
  menu(title, nextDays().map((d) => {
    const has = plannedFor(d.iso).map(titleOf).join(', ');
    return [d.name, 'day', () => onpick(d), has || shortDate(d.iso)];
  }));
}
export function planRecipe(r) {
  pickDay(`Which day for ${r.name}?`, (d) => {
    put({ id: uid(), date: d.iso, recipeId: r.id, factor: factorOf(r.id), text: '' });
    toast(`${d.name}: ${r.name}`, { action: 'See the week', onclick: () => { tab = 'week'; go('plan'); } });
  });
}

function pickFor(d) {
  const list = h('ul', { class: 'rows' });
  const own = h('div');
  const input = h('input', { class: 'field', type: 'search', 'aria-label': 'Find a recipe, or type anything', placeholder: 'Find a recipe, or type anything', autocomplete: 'off', enterkeyhint: 'done', oninput: () => draw() });
  const add = (entry) => { put({ id: uid(), date: d.iso, recipeId: null, factor: 1, text: '', ...entry }); s.close(); refresh(); };
  const draw = () => {
    const q = fold(input.value.trim());
    const typed = input.value.trim();
    fill(own, typed ? button(`Add “${typed}”`, () => add({ text: typed.slice(0, 80) }), { cls: 'wide' }) : h('div', { class: 'chips' }, ['Leftovers', 'Something easy', 'Working', 'Eating out'].map((t) => h('button', { type: 'button', class: 'chip', onclick: () => add({ text: t }) }, t))));
    fill(list, recipesSorted().filter((r) => !q || fold(r.name).includes(q)).slice(0, 60).map((r) => h('li', null, h('button', { type: 'button', class: 'row', onclick: () => add({ recipeId: r.id }) }, thumb(r), h('span', { class: 'row-text' }, h('b', null, r.name))))));
  };
  draw();
  const s = sheet(d.name, [input, own, list], { closeLabel: 'Cancel' });
}

function weekView() {
  const days = nextDays();
  const planned = days.flatMap((d) => plannedFor(d.iso)).filter((w) => w.recipeId);
  return [
    planned.length || days.some((d) => plannedFor(d.iso).length) ? null : h('p', { class: 'quiet' }, 'Tap + to plan a recipe or write a note.'),
    h('div', { class: 'week' }, days.map((d, i) => h('section', { class: `day ${i ? '' : 'now'} ${plannedFor(d.iso).length ? 'has' : ''}`.trim() },
      h('div', { class: 'day-name', 'aria-hidden': 'true' }, h('b', null, String(+d.iso.slice(8))), h('span', { class: 'quiet' }, new Date(`${d.iso}T12:00`).toLocaleDateString(undefined, { month: 'short' }))),
      h('div', { class: 'day-items' }, h('h2', null, d.name), plannedFor(d.iso).map((w) => h('div', { class: 'planned' },
        w.recipeId ? h('button', { type: 'button', class: 'planned-name', onclick: () => openPlanned(w) }, titleOf(w)) : h('span', { class: 'planned-name' }, w.text),
        iconButton(`Change ${titleOf(w)}`, 'dots', () => menu(titleOf(w), [
          w.recipeId && ['Cook it now', 'pot', () => openPlanned(w, 'cook')],
          w.recipeId && ['Add to my shopping list', 'cart', () => listSheet([{ r: state.recipes.get(w.recipeId), f: w.factor || 1 }])],
          ['Move to another day', 'day', () => pickDay('Move it to…', (to) => { put({ ...w, date: to.iso }); refresh(); })],
          ['Take it off', 'trash', () => { state.week = state.week.filter((x) => x.id !== w.id); save(); refresh(); toast('Taken off', { action: 'Undo', onclick: () => { put(w); refresh(); } }); }],
        ]))))),
      iconButton(`Add to ${d.name}`, 'plus', () => pickFor(d))))),
    planned.length ? button('Make the shopping list', () => listSheet(planned.map((w) => ({ r: state.recipes.get(w.recipeId), f: w.factor || 1 }))), { cls: 'primary wide', ic: 'cart' }) : null,
  ];
}

// ---------- shopping list ----------
/** Choose what to buy from one recipe or several. Things she surely has start unticked. */
export function listSheet(from) {
  const parts = from.map(({ r, f }) => ({ r, f, on: new Set(r.ingredients.map((l, i) => (isHeading(l) || usuallyHome(l) ? -1 : i)).filter((i) => i >= 0)) }));
  const go_ = button('', async () => {
    let n = 0;
    for (const p of parts) for (const i of [...p.on].sort((a, b) => a - b)) { mergeLine(state.shopping, lineText(scaleLine(p.r.ingredients[i], p.f)), p.r.name); n++; }
    s.close();
    await save();
    if (location.hash === '#/plan') { tab = 'shop'; refresh(); }
    toast(`Added ${plural(n, 'thing')}`, location.hash === '#/plan' ? {} : { action: 'See the list', onclick: () => { tab = 'shop'; go('plan'); } });
  }, { cls: 'primary wide', ic: 'cart' });
  const count = () => { const n = parts.reduce((a, p) => a + p.on.size, 0); go_.querySelector('span').textContent = n ? `Add ${plural(n, 'thing')}` : 'Nothing ticked'; go_.disabled = !n; };
  count();
  const s = sheet('What do you need?', [h('p', { class: 'quiet' }, 'Untick anything you already have.'),
    parts.map((p) => h('section', null, parts.length > 1 || p.f !== 1 ? h('h3', null, p.r.name + times(p.f)) : null, h('ul', { class: 'ings pick' }, ingredientItems(p.r.ingredients, p.f, { checked: p.on, onToggle: (i) => { if (p.on.has(i)) p.on.delete(i); else p.on.add(i); count(); } })))),
    h('div', { class: 'sticky' }, go_)], { closeLabel: 'Cancel' });
}

async function sendList() {
  const text = listText(state.shopping);
  if (!text) { toast('Nothing left to buy'); return; }
  if (navigator.share) {
    try { await navigator.share({ text: `Shopping list\n\n${text}` }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into a message.'); } catch { toast('This browser can’t share or copy the list.'); }
}

let typing = ''; // what she's adding, so ticking something off doesn't wipe it
function shopView() {
  const open = state.shopping.filter((i) => !i.done);
  const done = state.shopping.filter((i) => i.done);
  const input = h('input', { class: 'field', id: 'buy', 'aria-label': 'Add something to buy', placeholder: 'Add something: 2 lemons', autocomplete: 'off', enterkeyhint: 'done', value: typing, oninput: () => { typing = input.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } } });
  const add = () => { const t = input.value.trim(); if (!t) return; typing = ''; mergeLine(state.shopping, t.slice(0, 120)); save(); refresh(); const again = document.getElementById('buy'); if (again) again.focus(); };
  const row = (it) => h('li', null, h('button', { type: 'button', class: 'tick', 'aria-pressed': String(it.done), onclick: () => { it.done = !it.done; save(); refresh(); } }, h('i', { 'aria-hidden': 'true' }, icon('check')),
    h('span', null, h('b', null, it.name), howMuch(it) ? ` ${howMuch(it)}` : '', it.recipes.length ? h('small', null, it.recipes.join(', ')) : null)));
  return [
    h('div', { class: 'add-person' }, input, iconButton('Add it', 'plus', add)),
    !state.shopping.length ? h('p', { class: 'empty' }, 'Nothing to buy. Open a recipe and tap “Add to shopping list”, or type something above.') : null,
    AISLES.map((name, n) => { const here = open.filter((i) => aisleOf(i.name, i.lines) === n); return here.length ? h('section', { class: 'aisle' }, h('h2', null, name), h('ul', { class: 'ings' }, here.map(row))) : null; }),
    done.length ? h('section', { class: 'aisle in-cart' }, h('h2', null, 'In the cart'), h('ul', { class: 'ings' }, done.map(row)), button('Clear what’s in the cart', () => { const was = state.shopping; state.shopping = open; save(); refresh(); toast('Cleared', { action: 'Undo', onclick: () => { state.shopping = was; save(); refresh(); } }); }, { cls: 'wide' })) : null,
    open.length ? h('div', { class: 'pair' }, button('Send the list', sendList, { ic: 'share' }), button('Empty it', async () => { if (await ask('Empty the whole list?', `${plural(state.shopping.length, 'thing')} will be taken off.`, 'Empty it', { danger: true })) { const was = state.shopping; state.shopping = []; save(); refresh(); toast('Emptied', { action: 'Undo', ms: 7000, onclick: () => { state.shopping = [...was, ...state.shopping]; save(); refresh(); } }); } })) : null,
  ];
}

export function planScreen() {
  const n = state.shopping.filter((i) => !i.done).length;
  const seg = (id, label) => h('button', { type: 'button', 'aria-pressed': String(tab === id), onclick: () => { tab = id; refresh(); window.scrollTo(0, 0); } }, label);
  return { tab: 'plan', cls: 'plan', main: [h('h1', null, 'Plan'), h('div', { class: 'seg' }, seg('week', 'This week'), seg('shop', n ? `Shopping list (${n})` : 'Shopping list')), tab === 'week' ? weekView() : shopView()] };
}

/** Tonight's dinner, one tap away on the front page. */
export function tonight() {
  const now = plannedFor(today());
  if (!now.length) return null;
  return h('div', { class: 'tonight' }, h('b', null, 'Today'), h('div', null, now.map((w) => (w.recipeId
    ? h('button', { type: 'button', onclick: () => openPlanned(w) }, thumb(state.recipes.get(w.recipeId)), h('span', null, titleOf(w)), icon('next')) : h('span', { class: 'planned-name' }, w.text)))));
}
