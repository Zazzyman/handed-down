// The recipe list, search, and one recipe's page.
import { isHeading, scaleLine } from './amounts.js';
import { emblemFor, mark } from './emblems.js';
import { coverTitle, titleSize } from './look.js';
import { picture, sharpPicture } from './photos.js';
import { factsOf, messageText, recipeFile, sendText } from './share.js';
import { backupDue, cooksOf, deleteCook, deleteRecipe, halfCook, keepHalfCook, lovedBy, recipesSorted, saveBook, saveDraft, search, shortlist, snoozeBackup, state } from './store.js';
import { back, backButton, bottomBar, button, go, menu, prepareFile, sheet, refresh, sayError, ask, stars, toast, viewPicture } from './ui.js';
import { cookSession, forgetCooking } from './cook.js';
import { forgetPaste, openCopy, openEditor } from './edit.js';
import { listSheet, planRecipe, tonight } from './plan.js';
import { storyPart } from './voice.js';
import { fill, h, icon, isInstalled, isIOS, isoDate, plural, sayBytes, sayDate, sayMinutes } from './util.js';

let group = null;
let query = '';
const scales = new Map(); // recipe id -> how much bigger or smaller she is making it
export const factorOf = (id) => scales.get(id) || 1;
export const setFactor = (id, f) => { if (f === 1) scales.delete(id); else scales.set(id, f); };

export const bookTitle = coverTitle;

// ---------- the list ----------
/** Her photo, or a drawing stamped on book cloth. */
export function thumb(r, big = false) {
  const p = r.photos[0] || r.cards[0];
  return h('span', { class: `thumb ${p ? '' : 'cloth'}`.trim() }, p ? (big ? sharpPicture : picture)(p, { small: true }) : emblemFor(r.name, 'stamped'));
}
export function recipeRow(r, note = null, big = false) {
  const love = lovedBy(r.id);
  const time = (r.prepMin || 0) + (r.cookMin || 0);
  const typeUp = r.cards.length && !r.ingredients.length;
  const bits = [typeUp ? 'Card to type up' : '', time ? sayMinutes(time) : '', r.servings ? factsOf({ servings: r.servings, yieldUnit: r.yieldUnit })[0] : ''].filter(Boolean).join(' · ');
  return h('li', null, h('a', { class: 'row', href: `#/recipe/${r.id}`, onclick: (e) => { e.preventDefault(); go(`recipe/${r.id}`); } },
    thumb(r, big),
    h('span', { class: 'row-text' },
      h('b', null, r.name),
      note || (bits && h('span', { class: 'quiet' }, bits)),
      love.votes ? h('span', { class: 'row-love' }, stars(love.avg, { small: true })) : null)));
}

/** How to keep it on the home screen. It's offered here the first time only. After that it lives on More. */
const TIP = 'handed-down:home-tip';
let tip = null;
function homeTip() {
  if (isInstalled()) return null;
  if (tip === null) { try { tip = !localStorage.getItem(TIP); localStorage.setItem(TIP, '1'); } catch { tip = true; } }
  if (!tip) return null;
  const typed = [...state.recipes.values()].some((r) => !r.sample);
  return h('div', { class: 'notice' }, h('p', null, !isIOS() ? 'It opens like an app, even without internet.' : typed ? 'The home screen app starts out empty. Back up your book first, under More, then restore it there.' : 'Put this on your home screen before you type any recipes. Ones typed in the browser stay in the browser.'),
    button('Put it on my home screen', () => { tip = false; go('install'); }, { cls: 'primary' }),
    h('button', { type: 'button', class: 'text-btn', onclick: () => { tip = false; refresh(); toast('You can find it later under More'); } }, 'Not now'));
}

function notices() {
  const out = [];
  const c = cookSession();
  if (c && state.recipes.has(c.id)) {
    out.push(h('div', { class: 'notice strong' }, h('p', null, h('b', null, 'Still cooking '), state.recipes.get(c.id).name),
      h('div', { class: 'pair' }, button('Back to it', () => go(`cook/${c.id}`), { cls: 'primary' }), button('I’m done', () => { forgetCooking(); refresh(); }))));
  }
  if (state.draft) {
    const n = state.draft.recipe.name;
    out.push(h('div', { class: 'notice' }, h('p', null, h('b', null, 'Unfinished recipe'), n ? `: ${n}` : ''),
      h('div', { class: 'pair' }, button('Keep going', () => go('edit'), { cls: 'primary' }), button('Throw away', async () => {
        if (await ask('Throw away what you typed?', 'This can’t be undone.', 'Throw it away', { danger: true, no: 'Keep it' })) { await saveDraft(null); forgetPaste(); refresh(); }
      }))));
  }
  const half = halfCook();
  if (half && state.recipes.has(half.c.recipeId)) {
    out.push(h('div', { class: 'notice' }, h('p', null, h('b', null, 'Not saved yet'), `: how ${state.recipes.get(half.c.recipeId).name} turned out`),
      h('div', { class: 'pair' }, button('Finish it', () => go(`cooked/${half.c.recipeId}${half.cookId ? `/${half.cookId}` : ''}`), { cls: 'primary' }), button('Throw away', () => { keepHalfCook(null); refresh(); toast('Thrown away', { action: 'Undo', ms: 7000, onclick: () => { keepHalfCook(half); refresh(); } }); }))));
  }
  if (backupDue()) {
    const last = state.backup.last;
    out.push(h('div', { class: 'notice' }, h('p', null, h('b', null, 'Time for a backup? '), last ? `The last one was ${sayDate(isoDate(new Date(last)))}. ` : '', 'Phones can erase saved website data, so keep a copy somewhere safe.'),
      h('div', { class: 'pair' }, button('Back up now', () => go('more/backup'), { cls: 'primary' }), button('Later', async () => { await snoozeBackup(); refresh(); }))));
  }
  return out;
}

/** Pictures or rows. Until she picks one, big words get rows, because long names need the width. */
const asShelf = () => (state.settings.list || (state.settings.text === 'normal' ? 'shelf' : 'rows')) === 'shelf';
function switchView() {
  state.settings = { ...state.settings, list: asShelf() ? 'rows' : 'shelf' };
  refresh();
  saveBook().catch((e) => sayError(e));
}

export function homeScreen() {
  if (group && !state.groups.some((g) => g.id === group)) group = null;
  const list = recipesSorted(group);
  const all = state.recipes.size;
  const chip = (id, name) => h('button', { type: 'button', class: 'tab', 'aria-pressed': String(group === id), onclick: () => { group = id; refresh(); } }, name);
  const groups = h('div', { class: 'groups', role: 'group', 'aria-label': 'Groups' }, chip(null, 'All'), state.groups.map((g) => chip(g.id, g.name)),
    h('button', { type: 'button', class: 'tab edit', 'aria-label': 'Rename or add groups', onclick: () => go('more/groups') }, icon('pencil')));
  const on = groups.querySelector('[aria-pressed="true"]');
  requestAnimationFrame(() => { if (on.offsetLeft + on.offsetWidth > groups.clientWidth) groups.scrollLeft = on.offsetLeft - (groups.clientWidth - on.offsetWidth) / 2; });
  const extras = group ? [] : [homeTip(), tonight(), ...notices()].filter(Boolean);
  const empty = group
    ? h('p', { class: 'empty' }, `Nothing in ${state.groups.find((g) => g.id === group).name} yet. Edit a recipe to put it here.`)
    : h('div', { class: 'empty' }, h('p', null, 'Your book is empty. The first recipe goes here.'), button('Add a recipe', () => go('add'), { cls: 'primary', ic: 'plus' }));
  return {
    tab: '', cls: 'home', bar: 'cloth',
    main: [
      h('header', { class: 'cover endpaper', vars: { '--title-size': titleSize(bookTitle()) } }, mark(), h('h1', { class: 'foil' }, bookTitle())),
      h('div', { class: 'leaf' },
        all ? h('div', { class: 'finder' },
          h('div', { class: 'finder-top' }, h('button', { type: 'button', class: 'find', onclick: () => go('search') }, icon('search'), h('span', null, all > 1 ? `Search ${all} recipes` : 'Search recipes')),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': asShelf() ? 'Show as a list' : 'Show as pictures', onclick: switchView }, icon(asShelf() ? 'list' : 'tiles'))),
          groups) : null,
        extras,
        list.length ? h('h2', { class: extras.length ? '' : 'unseen' }, group ? state.groups.find((g) => g.id === group).name : 'Recipes') : null,
        list.length ? h('ul', { class: `rows ${asShelf() ? 'shelf' : ''}`.trim() }, list.map((r) => recipeRow(r, null, asShelf()))) : empty,
        // Until there's one of her own, say plainly what to do next.
        list.length && !group && !state.draft && list.every((r) => r.sample) ? h('div', { class: 'empty' }, h('p', null, 'This one is here to try out. Add your own whenever you like.'), button('Add my first recipe', () => go('add'), { cls: 'primary', ic: 'plus' })) : null),
    ],
  };
}

let quick = null;
const QUICK = [['quick', '30 minutes or less'], ['while', 'Not made lately'], ['never', 'Never made yet'], ['new', 'Newest']];
const NONE = { quick: 'No recipes with a time of 30 minutes or less. Add the prep and cook time to a recipe and it shows up here.', while: 'Nothing here yet. This shows recipes you last made three weeks ago or more, so save how it turned out each time you cook.', never: 'You’ve made everything in your book.', new: 'Your book is empty.' };

/** For the nights when deciding is the hard part. */
function pickForMe(last = null) {
  const all = [...state.recipes.values()].filter((r) => r.steps.length && r.id !== last);
  const own = all.filter((r) => !r.sample);
  const pool = own.length ? own : all;
  if (!pool.length) { toast(last ? 'That’s the only one so far' : 'Add a few recipes first'); return; }
  // Leave out what was made in the last ten days, if there's anything else.
  const fresh = pool.filter((r) => { const d = lovedBy(r.id).last; return !d || Date.now() - new Date(`${d}T12:00`).getTime() > 10 * 864e5; });
  const from = fresh.length ? fresh : pool;
  const r = from[Math.floor(Math.random() * from.length)];
  const facts = factsOf(r).join(' · ');
  const s = sheet('How about…', [r.photos[0] ? h('div', { class: 'open-pic' }, picture(r.photos[0], { alt: '' })) : null, h('h2', null, r.name), facts ? h('p', { class: 'quiet' }, facts) : null,
    button('Yes, that one', () => { s.close(); go(`recipe/${r.id}`); }, { cls: 'primary wide' }), button('Something else', () => { s.close(); pickForMe(r.id); }, { cls: 'wide' })]);
}

export function searchScreen() {
  const results = h('div', { 'aria-live': 'polite' });
  const show = () => {
    const { rows: found, note } = search(query);
    if (!query.trim()) {
      const rows = quick ? shortlist(quick) : [];
      fill(results, h('div', { class: 'chips' }, QUICK.map(([id, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(quick === id), onclick: () => { quick = quick === id ? null : id; show(); } }, label)),
        ), button('Pick one for me', () => pickForMe(), { cls: 'wide', ic: 'pot' }),
      quick ? (rows.length ? h('ul', { class: 'rows' }, rows.map((x) => recipeRow(x.r, quick === 'while' ? h('span', { class: 'quiet' }, `Last made ${sayDate(x.last)}`) : null))) : h('p', { class: 'empty' }, NONE[quick]))
        : h('p', { class: 'empty' }, 'Type part of a name, or things you have, like “chicken, rice”.'));
    }
    else if (!found.length) fill(results, h('p', { class: 'empty' }, `No recipes with “${query.trim()}”.`));
    else fill(results, note ? h('p', { class: 'quiet found' }, note) : null, h('ul', { class: 'rows' }, found.map(({ r, why }) => recipeRow(r, why ? h('span', { class: 'quiet' }, why) : null))));
  };
  const input = h('input', { type: 'search', class: 'field', id: 'q', placeholder: 'Name or ingredient', 'aria-label': 'Search by name or ingredient', value: query, autocomplete: 'off', autocapitalize: 'off', enterkeyhint: 'search', oninput: () => { query = input.value; show(); }, onkeydown: (e) => { if (e.key === 'Enter') input.blur(); } });
  show();
  return { tab: '', cls: 'search', main: [h('div', { class: 'search-top' }, icon('search'), input), results], after: () => { if (!query && !quick) input.focus(); } };
}

// ---------- one recipe ----------
function scaleBox(r, redraw) {
  const f = factorOf(r.id);
  const set = (v) => { setFactor(r.id, Math.min(20, Math.max(0.1, v))); redraw(); };
  const is = (v) => Math.abs(f - v) < 1e-6;
  const quick = [['Half', 0.5], ['As written', 1], ['Double', 2], ['Triple', 3]];
  const shown = r.servings ? String(Math.round(r.servings * f * 10) / 10) : '';
  return h('section', { class: 'scale', 'aria-label': 'Make more or less' },
    h('div', { class: 'seg' }, quick.map(([label, v]) => h('button', { type: 'button', 'aria-pressed': String(is(v)), onclick: () => set(v) }, label))),
    r.servings ? h('div', { class: 'makes' }, h('span', { role: 'status' }, `For ${shown} ${r.yieldUnit || (shown === '1' ? 'serving' : 'servings')}`),
      h('button', { type: 'button', onclick: () => amountSheet(r, set) }, 'Other amount')) : null,
    f !== 1 ? h('p', { class: 'warn', role: 'status' }, h('b', null, 'Cooking times and pan sizes don’t scale the same way. '),
      f > 1 ? 'Use a bigger pan or two pans, and check that it’s done by looking, not by the clock.' : 'Use a smaller pan and start checking early, because a small batch cooks faster.') : null);
}

/** Any number she likes, for when half or double isn't it. */
function amountSheet(r, set) {
  let n = Math.round(r.servings * factorOf(r.id) * 10) / 10;
  const box = h('input', { class: 'field', inputmode: 'decimal', maxlength: '5', 'aria-label': 'How many', autocomplete: 'off', enterkeyhint: 'done', value: String(n), oninput: () => { n = parseFloat(box.value.replace(',', '.')) || 0; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); use(); } } });
  const step = (d) => { n = Math.max(1, d > 0 ? Math.floor(n + 1e-6) + 1 : Math.ceil(n - 1e-6) - 1); box.value = String(n); };
  const use = () => { if (!(n > 0)) { box.focus(); return; } s.close(); set(n / r.servings); };
  const s = sheet('How much are you making?', [
    h('div', { class: 'stepper big' }, h('button', { type: 'button', 'aria-label': 'Make less', onclick: () => step(-1) }, icon('minus')), h('label', null, box, h('span', null, r.yieldUnit || 'servings')), h('button', { type: 'button', 'aria-label': 'Make more', onclick: () => step(1) }, icon('plus'))),
    button('Use this amount', use, { cls: 'primary wide' })], { closeLabel: 'Cancel' });
}

export function ingredientItems(lines, f, { checked = null, onToggle = null } = {}) {
  return lines.map((line, i) => {
    const s = scaleLine(line, f);
    if (s.heading) return h('li', { class: 'sub' }, line.replace(/:\s*$/, ''));
    const text = [s.parts.map((p) => (p.amt ? h('b', null, p.t) : p.t)), f !== 1 && !s.scaled ? h('em', null, 'not scaled') : null, s.hint ? h('small', null, s.hint) : null];
    if (!onToggle) return h('li', null, h('span', null, text));
    const btn = h('button', { type: 'button', class: 'tick', 'aria-pressed': String(checked.has(i)), onclick: () => { onToggle(i); btn.setAttribute('aria-pressed', String(checked.has(i))); } }, h('i', { 'aria-hidden': 'true' }, icon('check')), h('span', null, text));
    return h('li', null, btn);
  });
}

const crossed = new Map();
export function recipeScreen(id) {
  const r = state.recipes.get(id);
  if (!r) return { main: [h('p', { class: 'empty' }, 'That recipe isn’t in your book any more.')], dock: bottomBar(backButton()) };
  if (!crossed.has(id)) crossed.set(id, new Set());
  const marks = crossed.get(id);
  const live = h('div');
  const draw = () => fill(live,
    r.ingredients.length ? [
      h('h2', null, 'Ingredients'),
      scaleBox(r, draw),
      h('ul', { class: 'ings' }, ingredientItems(r.ingredients, factorOf(id), { checked: marks, onToggle: (i) => { if (marks.has(i)) marks.delete(i); else marks.add(i); } })),
      button('Add to shopping list', () => listSheet([{ r, f: factorOf(id) }]), { cls: 'wide', ic: 'cart' }),
    ] : null);
  draw();
  let n = 0;
  const love = lovedBy(id);
  const cooks = cooksOf(id);
  const names = r.groups.map((g) => (state.groups.find((x) => x.id === g) || {}).name).filter(Boolean);
  const stats = [['Prep', sayMinutes(r.prepMin)], ['Cook', sayMinutes(r.cookMin)], r.servings ? (r.yieldUnit ? ['Makes', `${r.servings} ${r.yieldUnit}`] : ['Serves', String(r.servings)]) : null].filter((x) => x && x[1]);
  const about = [r.from ? `From ${r.from}` : '', names.join(', ')].filter(Boolean).join(' · ');
  const dots = r.photos.length > 1 ? h('div', { class: 'dots', 'aria-hidden': 'true' }, r.photos.map((_, i) => h('i', { class: i ? '' : 'on' }))) : null;
  const flip = (e) => { const i = Math.round(e.target.scrollLeft / e.target.clientWidth); [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i)); };
  return {
    cls: 'recipe', bar: r.photos.length ? 'page' : 'cloth',
    main: [
      r.photos.length ? h('div', { class: `photos ${dots ? 'many' : ''}`.trim(), onscroll: dots && flip }, r.photos.map((p, i) => h('button', { type: 'button', 'aria-label': `Photo ${i + 1} of ${r.name}`, onclick: () => viewPicture(p, r.name) }, picture(p, { alt: r.name })))) : h('div', { class: 'photos none cloth', 'aria-hidden': 'true' }, emblemFor(r.name, 'stamped')),
      h('div', { class: 'leaf' }, dots, h('article', { class: 'card' },
        h('h1', null, r.name),
        about ? h('p', { class: 'facts' }, about) : null,
        love.times ? h('p', { class: 'love' }, love.votes ? stars(love.avg) : null, h('span', null, `Made ${love.times === 1 ? 'once' : love.times === 2 ? 'twice' : `${love.times} times`}`)) : null,
        stats.length ? h('dl', { class: 'stats' }, stats.map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b)))) : null,
        r.notes ? h('p', { class: 'note' }, r.notes) : null,
        live,
        r.steps.length ? [h('h2', null, 'Steps'), h('ol', { class: 'steps' }, r.steps.map((s) => (isHeading(s) ? h('li', { class: 'sub' }, s.replace(/:\s*$/, '')) : h('li', null, h('b', { 'aria-hidden': 'true' }, String(++n)), h('span', null, s)))))] : null,
        r.cards.length ? [h('h2', null, 'The original card'), h('div', { class: 'cards' }, r.cards.map((p) => h('button', { type: 'button', 'aria-label': 'Look closer at the card', onclick: () => viewPicture(p, 'Recipe card') }, picture(p, { alt: 'Handwritten recipe card' }))))] : null,
        !r.ingredients.length && r.cards.length ? button('Type it in beside the picture', () => openEditor(r), { cls: 'primary wide', ic: 'pencil' }) : null,
        storyPart(r),
        button(r.story || (r.voices || []).length ? 'Change the story' : 'Add the story behind it', () => go(`story/${id}`), { cls: 'wide', ic: 'mic' }),
        h('h2', null, 'How it turned out'),
        cooks.length ? h('ul', { class: 'cooks' }, cooks.map((c) => cookEntry(c, r))) : h('p', { class: 'quiet' }, 'Nothing saved yet. After you make it, keep the date, a photo and everyone’s stars here.'),
        button('Save how it turned out', () => go(`cooked/${id}`), { cls: 'wide', ic: 'heart' }))),
    ],
    dock: bottomBar(backButton(),
      button(r.steps.length || r.ingredients.length ? 'Cook' : 'Type it in', () => (r.steps.length || r.ingredients.length ? go(`cook/${id}`) : openEditor(r)), { cls: 'primary grow', ic: r.steps.length || r.ingredients.length ? 'pot' : 'pencil' }),
      h('button', { type: 'button', class: 'bar-btn extra', onclick: () => shareRecipe(r) }, icon('share'), h('span', null, 'Share')),
      h('button', { type: 'button', class: 'bar-btn', onclick: () => recipeMenu(r) }, icon('dots'), h('span', null, 'More'))),
  };
}

function cookEntry(c, r) {
  return h('li', null,
    c.photo ? h('button', { type: 'button', class: 'cook-pic', 'aria-label': 'Look closer', onclick: () => viewPicture(c.photo, r.name) }, picture(c.photo, { small: true, alt: `${r.name}, ${sayDate(c.date)}` })) : null,
    h('div', null, h('b', null, sayDate(c.date)), c.ratings.map((x) => h('span', { class: 'who' }, x.name, stars(x.stars, { small: true }))), c.note ? h('p', null, c.note) : null,
      h('div', { class: 'links' }, h('button', { type: 'button', onclick: () => go(`cooked/${r.id}/${c.id}`) }, 'Change'),
        h('button', { type: 'button', onclick: async () => { const undo = await deleteCook(c.id); refresh(); toast('Removed', { action: 'Undo', onclick: async () => { await undo(); refresh(); }, ms: 7000 }); } }, 'Remove'))));
}

function recipeMenu(r) {
  menu(r.name, [
    ['Edit', 'pencil', () => openEditor(r)],
    ['Plan it for a day', 'day', () => planRecipe(r)],
    r.ingredients.length && ['Add to shopping list', 'cart', () => listSheet([{ r, f: factorOf(r.id) }])],
    ['Make my own version', 'copy', () => openCopy(r), 'A copy to change. This one stays as it is.'],
    ['Save how it turned out', 'heart', () => go(`cooked/${r.id}`)],
    ['Share', 'share', () => shareRecipe(r)],
    ['Delete', 'trash', async () => {
      const n = cooksOf(r.id).length;
      if (!(await ask(`Delete ${r.name}?`, `${n ? `Its photos, notes and ${plural(n, 'cooking note')} go too.` : 'Its photos and notes go too.'}${r.sample ? '' : ' You can get it back for 30 days, under More.'}`, 'Delete', { danger: true }))) return;
      try {
        const undo = await deleteRecipe(r.id);
        back();
        toast(`Deleted ${r.name}`, { action: 'Undo', onclick: async () => { await undo(); refresh(); }, ms: 8000 });
      } catch (e) { sayError(e); }
    }, null, 'danger-row'],
  ]);
}

export function shareRecipe(r) {
  const has = cooksOf(r.id).length > 0;
  let withCooks = false;
  const start = () => prepareFile({
    title: `Share ${r.name}`,
    intro: h('p', null, 'This sends a copy. If you change the recipe later, share it again.'),
    busy: 'Getting it ready…', make: async () => ({ file: await recipeFile(r, { withCooks }) }), buttonLabel: 'Send it',
    ready: ({ file }) => `Ready to send (${sayBytes(file.size)}). They can read it, and add it to their own book.`,
    onsent: (how) => toast(how === 'saved' ? 'Saved to your downloads' : 'Sent'),
    also: withCooks ? null : (s) => button('Send as a text message', async () => {
      try {
        const how = await sendText(messageText(r));
        if (how === 'cancelled') return;
        s.close();
        toast(how === 'copied' ? 'Copied. Paste it into a message.' : 'Sent');
      } catch (e) { sayError(e); }
    }, { cls: 'wide' }),
  });
  if (!has) { start(); return; }
  menu(`Share ${r.name}`, [
    ['Just the recipe', 'book', start, 'Your ratings and cooking notes stay private'],
    ['Recipe with our ratings and notes', 'heart', () => { withCooks = true; start(); }, 'Includes names, stars, notes and photos from each time you made it'],
  ]);
}
