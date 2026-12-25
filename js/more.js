// Favorites, sharing the book, backups, the PDF cookbook, groups and settings.
import { bookTitle, recipeRow } from './book.js';
import { timersSheet } from './cook.js';
import { emblemFor } from './emblems.js';
import { applyLook, clothVars } from './look.js';
import { addPhoto, forgetUrls, picture } from './photos.js';
import { flipbook, miniBook, openNewBook } from './scenes.js';
import { addChosen, bookFile, bookRecipes, compare, describe, readFile, replaceAll } from './share.js';
import { COLORS, KEEP_DELETED, emptyTrash, favorites, load, markBackedUp, putBack, sampleRecipe, saveBook, saveRecipe, state } from './store.js';
import { ask, autoGrow, back, backButton, bottomBar, button, explain, filePicker, go, iconButton, land, prepareFile, refresh, sayError, sheet, stars, toast } from './ui.js';
import { APP, fill, h, icon, isInstalled, isIOS, isoDate, plural, sayBytes, sayDate, uid } from './util.js';

const NOSYNC = 'The two phones don’t sync. Each one keeps its own book, and recipes only move when one of you sends a file.';
const isoOf = (ms) => isoDate(new Date(ms));

// ---------- favorites ----------
let favTab = 'loved';
export function favoritesScreen() {
  const fav = favorites();
  const latest = [...state.cooks].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.created - a.created)).slice(0, 40);
  const seg = (id, label) => h('button', { type: 'button', 'aria-pressed': String(favTab === id), onclick: () => { favTab = id; refresh(); } }, label);
  const people = (c) => c.ratings.map((x) => h('span', { class: 'who' }, x.name, stars(x.stars, { small: true })));
  let list;
  if (!state.cooks.length) list = h('p', { class: 'empty' }, 'Nothing here yet. When you finish cooking something, save how it turned out and everyone’s stars. The favorites rise to the top.');
  else if (favTab === 'loved') list = fav.loved.length ? h('ol', { class: 'rows ranked' }, fav.loved.map((x, i) => recipeRow(x.r, h('span', { class: 'quiet' }, `${(Math.round(x.avg * 10) / 10).toFixed(1)} from ${plural(x.votes, 'rating')}`), !i))) : h('p', { class: 'empty' }, 'No stars yet. Add some after you cook.');
  else if (favTab === 'cooked') list = h('ol', { class: 'rows ranked' }, fav.cooked.map((x, i) => recipeRow(x.r, h('span', { class: 'quiet' }, `Made ${plural(x.times, 'time')}, last on ${sayDate(x.last)}`), !i)));
  else {
    list = h('ul', { class: 'cooks diary' }, latest.map((c) => {
      const r = state.recipes.get(c.recipeId);
      return r && h('li', null, h('button', { type: 'button', class: `cook-pic ${c.photo ? '' : 'cloth'}`.trim(), 'aria-label': r.name, onclick: () => go(`recipe/${r.id}`) }, c.photo ? picture(c.photo, { small: true }) : emblemFor(r.name, 'stamped')),
        h('div', null, h('b', null, r.name), h('span', { class: 'quiet' }, sayDate(c.date)), people(c), c.note ? h('p', null, c.note) : null));
    }));
  }
  return { tab: 'favorites', cls: 'favorites', main: [h('h1', null, 'Family favorites'), state.cooks.length ? h('div', { class: 'seg' }, seg('loved', 'Most loved'), seg('cooked', 'Most cooked'), seg('latest', 'Latest')) : null, list] };
}

// ---------- the More screen ----------
export function moreScreen() {
  const last = state.backup.last;
  const pick = fileInput();
  const row = (label, ic, note, act) => h('button', { type: 'button', class: 'menu-row', onclick: act }, icon(ic), h('span', null, h('b', null, label), note && h('small', null, note)));
  // One line each, with what it's set to on the right.
  const setting = (label, ic, value, act) => h('button', { type: 'button', class: 'menu-row set', onclick: act }, icon(ic), h('span', null, h('b', null, label), value && h('small', null, value)));
  const { settings } = state;
  const section = (title, ...rows) => h('section', null, h('h2', null, title), h('div', { class: 'menu' }, rows));
  return {
    tab: 'more', cls: 'more',
    main: [h('h1', null, 'More'), pick,
      section('My book',
        row('Name and cover', 'pencil', bookTitle(), () => go('more/cover')),
        row('Groups', 'card', state.groups.map((g) => g.name).join(', ') || 'None yet', () => go('more/groups')),
        row('Make a PDF cookbook', 'book', 'To print or keep', () => go('more/pdf')),
        state.trash.length ? row('Deleted recipes', 'trash', `${plural(state.trash.length, 'recipe')} you can still get back`, () => go('more/deleted')) : null),
      section('Share and back up',
        row('Back up my book', 'down', last ? `Last backup ${sayDate(isoOf(last))}${state.backup.changes ? `, ${plural(state.backup.changes, 'change')} since` : ''}` : 'No backup yet', backupSheet),
        row('Restore from a backup', 'restore', 'Bring back recipes and photos', () => pick.click()),
        row('Send my whole book', 'share', 'A copy for someone else’s phone', shareBook),
        row('Open a recipe file', 'file', 'One that somebody sent you', () => pick.click()),
        row('Give this app as a present', 'gift', 'A link that opens like a gift', () => go('more/gift'))),
      section('Kitchen',
        row('Kitchen cheat sheet', 'list', 'Measures, swaps and safe temperatures', () => go('more/kitchen')),
        row('Timers', 'timer', 'Set one without a recipe', timersSheet)),
      section('App settings',
        setting('Text size', 'text', { normal: 'Normal', large: 'Large', xl: 'Extra large' }[settings.text], textSize),
        setting('Light or dark', settings.look === 'dark' ? 'moon' : 'sun', { auto: 'Same as phone', light: 'Light', dark: 'Dark' }[settings.look], () => choose('Light or dark', 'look', [['auto', 'Same as the phone'], ['light', 'Always light'], ['dark', 'Always dark']])),
        setting('Which hand', 'hand', settings.hand === 'left' ? 'Left' : 'Right', () => { set('hand', state.settings.hand === 'left' ? 'right' : 'left'); toast(state.settings.hand === 'left' ? 'Set for the left hand' : 'Set for the right hand'); }),
        setting('Animations', 'play', settings.scenes === 'off' ? 'Off' : 'On', () => { set('scenes', state.settings.scenes === 'off' ? 'on' : 'off'); toast(state.settings.scenes === 'off' ? 'Animations are off' : 'Animations are on'); }),
        !isInstalled() ? setting('Put it on my home screen', 'phone', '', () => go('install')) : null,
        setting('About this app', 'info', '', aboutSheet))],
  };
}
function aboutSheet() {
  const offline = h('dd', null, 'Checking…');
  const space = h('dd', null, 'Checking…');
  const shrunk = 'Photos are shrunk to save room.';
  checkOffline().then((ok) => { offline.textContent = ok ? 'Ready. It works with no signal.' : 'Not ready yet. Leave the app open for a minute with internet.'; });
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then((e) => { space.textContent = `${sayBytes(e.usage || 0)} used. ${shrunk}`; }).catch(() => { space.textContent = shrunk; });
  else space.textContent = shrunk;
  sheet('About this app', h('dl', { class: 'about' }, h('dt', null, 'Without internet'), offline, h('dt', null, 'Space on this phone'), space,
    h('dt', null, 'Private'), h('dd', null, 'Everything stays on this phone. There’s no account, and nothing you type is sent anywhere unless you share it.')));
}
export async function checkOffline() {
  try { return !!(await caches.match(new URL('index.html', document.baseURI).href)) && !!(await navigator.serviceWorker.getRegistration()); } catch { return false; }
}

function set(key, value) {
  state.settings = { ...state.settings, [key]: value };
  applyLook();
  refresh();
  saveBook().catch((e) => sayError(e));
}
function choose(title, key, options, cls = () => '') {
  const s = sheet(title, h('div', { class: 'menu' }, options.map(([id, label]) =>
    h('button', { type: 'button', class: `menu-row ${cls(id)}`.trim(), 'aria-pressed': String(state.settings[key] === id), onclick: () => { s.close(); set(key, id); } }, state.settings[key] === id ? icon('check') : h('i', { class: 'ic' }), h('span', null, h('b', null, label))))));
}
const textSize = () => choose('Text size', 'text', [['normal', 'Normal'], ['large', 'Large'], ['xl', 'Extra large']], (id) => `size-${id}`);

// ---------- deleted recipes ----------
export function deletedScreen() {
  return {
    main: [h('h1', null, 'Deleted recipes'), h('p', { class: 'quiet' }, 'They wait here for 30 days, then they’re gone for good.'),
      state.trash.length ? h('ul', { class: 'rows' }, state.trash.map((t) => { const days = Math.max(1, Math.ceil((t.at + KEEP_DELETED - Date.now()) / 864e5)); return h('li', { class: 'row' }, h('span', { class: 'row-text' }, h('b', null, t.recipe.name), h('span', { class: 'quiet' }, `${plural(days, 'day')} left`)),
        button('Put back', async () => { try { await putBack(t); refresh(); toast(`${t.recipe.name} is back in your book`); } catch (e) { sayError(e); } })); })) : h('p', { class: 'empty' }, 'Nothing here.'),
      state.trash.length ? button('Delete them for good', async () => { if (await ask('Delete them for good?', `${plural(state.trash.length, 'recipe')} can’t be brought back after this.`, 'Delete for good', { danger: true })) { await emptyTrash(); refresh(); } }, { cls: 'danger wide' }) : null],
    dock: bottomBar(backButton('more')),
  };
}

// ---------- groups ----------
export function groupsScreen() {
  let dirty = false;
  const save = () => { dirty = false; saveBook().catch((e) => sayError(e)); };
  const box = h('div', { class: 'group-list' });
  const draw = () => fill(box, state.groups.map((g, i) => {
    let was = g.name;
    const input = h('input', { class: 'field', value: g.name, maxlength: '40', oninput: () => { g.name = input.value.trim() || was; dirty = true; }, 'aria-label': `Rename ${g.name}`, enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter') input.blur(); }, onchange: () => { input.value = g.name; save(); if (g.name !== was) toast('Renamed'); was = g.name; } });
    return h('div', { class: 'group-row' }, input,
      i ? iconButton(`Move ${g.name} up`, 'up', () => { state.groups.splice(i - 1, 0, state.groups.splice(i, 1)[0]); save(); draw(); }) : h('span', { class: 'gap' }),
      iconButton(`Remove ${g.name}`, 'trash', async () => {
        const n = [...state.recipes.values()].filter((r) => r.groups.includes(g.id)).length;
        if (!(await ask(`Remove the group ${g.name}?`, n ? `The ${plural(n, 'recipe')} in it stay in your book.` : 'It’s empty.', 'Remove group', { danger: true }))) return;
        state.groups = state.groups.filter((x) => x.id !== g.id);
        save(); draw();
      }));
  }), button('Add a group', () => {
    state.groups.push({ id: uid(), name: 'New group' });
    save(); draw();
    const last = [...box.querySelectorAll('input')].pop();
    last.focus(); last.select();
  }, { cls: 'wide', ic: 'plus' }));
  draw();
  return { main: [h('h1', null, 'Groups'), h('p', { class: 'quiet' }, 'Tap a name to change it. Recipes can be in more than one.'), box], dock: bottomBar(backButton('more')), leave: () => { if (dirty) save(); } };
}

// ---------- name and cover ----------
const coverPreview = (name, color, title) => miniBook((title || '').trim() || (name.trim() ? `${name.trim()}’s Cookbook` : 'Your Cookbook'), color);
function colorPicker(value, onpick) {
  const box = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Cover color' });
  const draw = () => fill(box, COLORS.map((c) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(c.id === value), vars: clothVars(c), onclick: () => { value = c.id; onpick(c.id); draw(); } }, h('i', { class: 'cloth' }, c.id === value ? icon('check') : null), c.name)));
  draw();
  return box;
}

export function welcomeScreen() {
  let color = 'tomato';
  const preview = h('div', { class: 'preview' });
  const pick = fileInput();
  const name = h('input', { class: 'field big', id: 'my-name', 'aria-label': 'Your name', placeholder: 'Your name', maxlength: '40', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', oninput: () => draw(), onkeydown: (e) => { if (e.key === 'Enter') name.blur(); } });
  const draw = () => { fill(preview, coverPreview(name.value, color)); };
  draw();
  const sizes = h('div', { class: 'seg', role: 'group', 'aria-label': 'Text size' });
  const drawSizes = () => fill(sizes, [['normal', 'Normal'], ['large', 'Bigger'], ['xl', 'Biggest']].map(([id, label]) => h('button', { type: 'button', class: `size-${id}`, 'aria-pressed': String(state.settings.text === id), onclick: () => { state.settings = { ...state.settings, text: id }; applyLook(); drawSizes(); } }, h('b', null, label))));
  drawSizes();
  const start = async () => {
    const n = name.value.trim();
    if (!n) { toast('Type your name first'); name.focus(); return; }
    try {
      state.profile = { name: n, color, title: '', dedication: '', cover: null };
      state.started = Date.now();
      if (!state.recipes.size) await saveRecipe(sampleRecipe(), { quiet: true });
      await saveBook();
      applyLook();
      openNewBook(bookTitle());
      go('', { replace: true });
    } catch (e) { state.profile = null; sayError(e, 'It couldn’t get started'); }
  };
  return {
    bare: true, cls: 'welcome',
    main: [preview, h('div', { class: 'welcome-form' }, h('h1', null, 'Welcome to your cookbook'), name,
      h('span', { class: 'label' }, 'Pick a cover'), colorPicker(color, (c) => { color = c; draw(); }), h('span', { class: 'label' }, 'Size of the words'), sizes,
      button('Open my cookbook', start, { cls: 'primary wide' }), pick,
      h('button', { type: 'button', class: 'text-btn', onclick: () => pick.click() }, 'I have a backup to restore'))],
  };
}

export function coverScreen() {
  const p = state.profile;
  const draft = { ...p };
  const preview = h('div', { class: 'preview' });
  const draw = () => fill(preview, coverPreview(draft.name, draft.color, draft.title));
  // Leaving the page keeps the changes too. An empty name goes back to the old one.
  const keep = async () => {
    const was = state.profile, next = { ...was, name: draft.name.trim() || was.name, color: draft.color, title: (draft.title || '').trim() };
    if (next.name === was.name && next.color === was.color && next.title === (was.title || '')) return false;
    state.profile = next; applyLook();
    try { await saveBook(); } catch (e) { state.profile = was; applyLook(); throw e; }
    return true;
  };
  const name = h('input', { class: 'field', id: 'cover-name', value: p.name, maxlength: '40', oninput: () => { draft.name = name.value; draw(); } });
  const title = h('input', { class: 'field', id: 'cover-title', value: p.title || '', maxlength: '80', placeholder: `${p.name}’s Cookbook`, oninput: () => { draft.title = title.value; draw(); } });
  draw();
  return {
    main: [h('h1', null, 'Name and cover'), preview, h('label', { class: 'label', for: 'cover-name' }, 'Your name'), name,
      h('label', { class: 'label', for: 'cover-title' }, 'Book title', h('small', null, 'leave empty to use your name')), title, h('span', { class: 'label' }, 'Cover color'), colorPicker(p.color, (c) => { draft.color = c; draw(); })],
    dock: bottomBar(backButton('more'), button('Save', async () => {
      if (!draft.name.trim()) { toast('Type a name first'); return; }
      try { await keep(); back('more'); toast('Saved'); } catch (e) { sayError(e); }
    }, { cls: 'primary grow' })),
    leave: () => {
      const was = state.profile;
      keep().then((changed) => changed && toast('Saved', { action: 'Undo', ms: 7000, onclick: async () => { state.profile = was; applyLook(); refresh(); try { await saveBook(); } catch (e) { sayError(e); } } })).catch(sayError);
    },
  };
}

// ---------- home screen steps ----------
let offerInstall = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offerInstall = e; });
export const SKIP = 'handed-down:browser-ok';
export function installScreen() {
  const ios = isIOS();
  const typed = [...state.recipes.values()].some((r) => !r.sample);
  const steps = ios ? [
    [icon('share'), h('span', null, 'Tap the ', h('b', null, 'Share'), ' button in Safari. On newer iPhones, tap ', h('b', null, '•••'), ' first.')],
    [icon('plus'), h('span', null, 'Scroll down and tap ', h('b', null, 'Add to Home Screen'), '. If you see “Open as Web App”, leave it on. Then tap ', h('b', null, 'Add'), '.')],
    [icon('book'), h('span', null, 'Close Safari and open ', h('b', null, APP), ' from your home screen, once, while you have internet.')],
  ] : [
    [icon('dots'), h('span', null, 'Open your browser’s menu.')],
    [icon('plus'), h('span', null, 'Tap ', h('b', null, 'Add to Home screen'), ' or ', h('b', null, 'Install app'), '.')],
    [icon('book'), h('span', null, 'Open ', h('b', null, APP), ' from your home screen from now on.')],
  ];
  return {
    bare: true, cls: 'install',
    main: [h('img', { class: 'app-icon', src: 'icons/icon-192.png', alt: '', width: '96', height: '96' }), h('h1', null, state.profile ? 'Put it on your home screen' : 'First, put it on your home screen'),
      h('p', null, !ios ? 'That way it opens like an app and works without internet.' : typed ? 'Safari and the home screen app save separately. Back up your book first, under More. Then restore it in the home screen app.' : 'Do this before you type any recipes. Safari and the home screen app save separately, so recipes typed here won’t show up there.'),
      h('ol', { class: 'how' }, steps.map(([ic, t]) => h('li', null, ic, t))),
      ios ? h('p', { class: 'quiet' }, 'Can’t find the Share button? You may have opened this inside another app. Copy the link and open it in Safari.') : null,
      offerInstall ? button('Add it now', async () => { offerInstall.prompt(); offerInstall = null; }, { cls: 'primary wide' }) : null,
      h('button', { type: 'button', class: 'text-btn', onclick: () => { try { localStorage.setItem(SKIP, '1'); } catch { /* fine */ } if (state.profile) back(); else go('', { replace: true }); } }, state.profile ? 'Back to my book' : ios ? 'Just look around in Safari' : 'Keep going in the browser')],
  };
}

// ---------- sending the book, and backups ----------
function shareBook() {
  const n = bookRecipes().length;
  if (!n) { explain('Nothing to send yet', 'Add a recipe first.'); return; }
  let withCooks = false;
  const box = h('input', { type: 'checkbox', id: 'with-cooks', onchange: () => { withCooks = box.checked; } });
  const s = sheet('Send my whole book', [h('p', null, `This sends a copy of ${describe(n)}, with photos. When it’s opened, the app asks which ones to add, and never replaces a recipe that’s already there.`), h('p', { class: 'warn' }, NOSYNC),
    state.cooks.length ? h('label', { class: 'check-row' }, box, h('span', null, 'Include our ratings and cooking notes')) : null,
    button('Get it ready', () => {
      s.close();
      prepareFile({
        title: 'Send my whole book', busy: 'Packing your recipes…', make: (onProgress) => bookFile('book', { withCooks, onProgress }), buttonLabel: 'Send it',
        ready: (m) => `Ready: ${describe(m.recipes, m.photos, m.voices)} (${sayBytes(m.file.size)}). Tell them to save it to Files, then open ${APP} and tap Add, Open a recipe file.`,
        onsent: (how) => toast(how === 'saved' ? 'Saved to your downloads' : 'Sent'),
      });
    }, { cls: 'primary wide' })], { closeLabel: 'Cancel' });
}
export function backupSheet() {
  prepareFile({
    title: 'Back up my book', intro: h('p', null, 'A backup is one file with every recipe, photo, recording, rating and note.'),
    busy: 'Packing everything…', make: (onProgress) => bookFile('backup', { onProgress }), buttonLabel: 'Save the backup',
    ready: (m) => `Ready and checked: ${describe(m.recipes, m.photos, m.voices)} (${sayBytes(m.file.size)}). Choose Save to Files and pick iCloud Drive, or send it to yourself, so it isn’t only on this phone.${m.missing ? ` ${plural(m.missing, 'photo or recording', 'photos or recordings')} couldn’t be read and isn’t in it.` : ''}`,
    onsent: async (how) => { await markBackedUp(); refresh(); toast(how === 'saved' ? 'Saved to your downloads' : 'Backed up. Keep that file somewhere safe.', { ms: 6000 }); },
  });
}
export function backupScreen() { const s = moreScreen(); s.after = () => { history.replaceState(history.state, '', '#/more'); backupSheet(); }; return s; }

// ---------- opening files ----------
const fileInput = () => filePicker({ accept: '.html,.htm,.zip,text/html,application/zip', id: 'pick-file', onpick: ([f]) => openFile(f) });
export function pickRecipeFile() { const i = fileInput(); document.getElementById('screen').append(i); i.click(); }

let incoming = null;
export async function openFile(file) {
  toast('Opening…', { ms: 20000 });
  try {
    const pkg = await readFile(file);
    incoming = { pkg, items: compare(pkg) };
    toast('', { ms: 1 });
    go('open');
  } catch (e) { toast('', { ms: 1 }); sayError(e, 'That file didn’t open'); }
}

const lostNote = (n) => (n ? ` ${plural(n, 'photo or recording', 'photos or recordings')} in the file ${n === 1 ? 'was' : 'were'} damaged and left out.` : '');
export function openScreen() {
  if (!incoming) return { main: [h('p', { class: 'empty' }, 'No file is open.')], dock: bottomBar(backButton()) };
  const { pkg, items } = incoming;
  const fresh = !state.profile;
  const onlySample = ![...state.recipes.values()].some((r) => !r.sample) && !state.cooks.length;
  const from = pkg.from || 'a friend';
  const busy = async (text, work) => {
    const bar = h('div', { class: 'progress' }, h('i'));
    const s = sheet(text, [bar, h('p', { class: 'quiet' }, 'Keep the app open.')], { closeLabel: null });
    s.el.addEventListener('cancel', (e) => e.preventDefault());
    try { return await work((v) => bar.firstChild.style.setProperty('width', `${Math.round(v * 100)}%`)); } finally { s.close(); }
  };
  const restoreAll = async () => {
    if (!onlySample && !fresh && !(await ask('Replace this whole book?', `Everything in this app now (${plural(state.recipes.size, 'recipe')}) will be removed and replaced by the backup from ${sayDate(pkg.made.slice(0, 10))}. This can’t be undone.`, 'Replace everything', { danger: true }))) return;
    try {
      const r = await busy('Restoring your book…', (p) => replaceAll(pkg, p));
      incoming = null;
      forgetUrls();
      applyLook();
      land('');
      await new Promise((ok) => setTimeout(ok, 150));
      explain('Your book is back', `Restored ${describe(r.added.length)} and ${plural(r.cooks, 'cooking note')}.${lostNote(r.lost)}`);
    } catch (e) { await load().catch(() => {}); sayError(e, 'It wasn’t restored'); }
  };
  const add = async () => {
    try {
      const r = await busy('Adding…', (p) => addChosen(pkg, items, p));
      incoming = null;
      land(r.added.length === 1 && pkg.kind === 'recipe' ? `recipe/${r.added[0].id}` : '');
      toast(`Added ${plural(r.added.length, 'recipe')}.${lostNote(r.lost)}`, { ms: 5000 });
    } catch (e) { await load().catch(() => {}); sayError(e, 'Nothing was added'); }
  };

  if (pkg.kind === 'backup' && (fresh || onlySample)) {
    return {
      bare: fresh, main: [h('h1', null, 'Restore this backup?'), h('p', null, `${pkg.from ? `${pkg.from}’s book` : 'A book'} from ${sayDate(pkg.made.slice(0, 10))}: ${describe(pkg.recipes.length, pkg.photoCount)}, and ${plural(pkg.cooks.length, 'cooking note')}.`), button('Restore my book', restoreAll, { cls: 'primary wide' }), button('Not now', () => { incoming = null; back(); }, { cls: 'wide' })],
    };
  }
  if (fresh) return { bare: true, main: [h('h1', null, 'Set up your book first'), h('p', null, 'Type your name and pick a cover, then open this file again from Add.'), button('OK', () => { incoming = null; go('', { replace: true }); }, { cls: 'primary wide' })] };

  if (pkg.kind === 'recipe' && items.length === 1) {
    const it = items[0];
    const { r } = it;
    const cover = h('div', { class: 'open-pic' });
    if (r.photos[0] || r.cards[0]) pkg.photo((r.photos[0] || r.cards[0]).id).then((b) => { if (b) { const u = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })); fill(cover, h('img', { alt: '', src: u, onload: () => URL.revokeObjectURL(u) })); } }).catch(() => {});
    const say = { new: 'It isn’t in your book yet.', yours: `You already have your own ${it.mine ? `“${it.mine.name}”` : 'version'}. Yours will stay exactly as it is. If you add this one, it goes in beside it as a second recipe.`, same: 'You already have this one, so there’s nothing to add.' }[it.status];
    return {
      main: [h('h1', null, `A recipe from ${from}`), h('div', { class: 'card open-card' }, cover, h('h2', null, r.name), h('p', { class: 'quiet' }, `${plural(r.ingredients.length, 'ingredient')}, ${plural(r.steps.length, 'step')}${pkg.cooks.length ? ', with ratings and notes' : ''}${r.voices.length ? ', with a recording' : ''}`), r.notes ? h('p', { class: 'note' }, r.notes) : null), h('p', { class: it.status === 'yours' ? 'warn' : '' }, say)],
      dock: bottomBar(backButton(), it.status === 'same' ? button('Show me mine', () => { incoming = null; land(`recipe/${it.mine.id}`); }, { cls: 'primary grow' }) : button(it.status === 'yours' ? 'Add as a second recipe' : 'Add to my book', () => { it.pick = true; add(); }, { cls: 'primary grow' })),
    };
  }

  const go_ = button('', add, { cls: 'primary grow' });
  const count = () => { const n = items.filter((i) => i.pick).length; go_.querySelector('span').textContent = n ? `Add ${plural(n, 'recipe')}` : 'Nothing chosen'; go_.disabled = !n && !(pkg.kind === 'backup' && pkg.cooks.length); };
  const group = (status, title, note, canPick) => {
    const l = items.filter((i) => i.status === status);
    if (!l.length) return null;
    return h('section', { class: 'open-group' }, h('h2', null, title, h('span', { class: 'count' }, String(l.length))), note && h('p', { class: 'quiet' }, note),
      h('ul', null, l.map((it) => { const b = canPick ? h('input', { type: 'checkbox', checked: it.pick, onchange: () => { it.pick = b.checked; count(); } }) : icon('check'); return h('li', null, h('label', { class: 'check-row' }, b, h('span', null, it.r.name))); })));
  };
  count();
  const backup = pkg.kind === 'backup';
  return {
    main: [h('h1', null, backup ? 'Restore from this backup' : `Recipes from ${from}`), h('p', null, backup ? `Made ${sayDate(pkg.made.slice(0, 10))}. Nothing in your book is changed or replaced. This only adds what you tick.` : 'Nothing in your book will be changed or replaced. This only adds what you tick.'),
      group('new', backup ? 'Missing from your book' : 'New to you', null, true),
      group('yours', 'You have your own version', `Yours stays as it is. Tick one to add ${backup ? 'the backup’s' : `${from}’s`} version beside it.`, true),
      group('same', 'Already in your book', null, false),
      backup ? h('section', { class: 'open-group' }, h('h2', null, 'Start over from the backup'), h('p', { class: 'quiet' }, 'Removes everything in this app now and puts back exactly what’s in the backup.'), button('Replace everything', restoreAll, { cls: 'danger wide' })) : null],
    dock: bottomBar(backButton(), go_),
  };
}

// ---------- the PDF cookbook ----------
export function pdfScreen() {
  const p = state.profile;
  let withCooks = state.cooks.length > 0;
  const save = () => saveBook().catch((e) => sayError(e));
  const keepWords = () => {
    const t = title.value.trim();
    const d = words.value.trim();
    if (t === (state.profile.title || '') && d === (state.profile.dedication || '')) return;
    state.profile = { ...state.profile, title: t, dedication: d };
    save();
  };
  const title = h('input', { class: 'field', id: 'pdf-title', value: p.title || '', maxlength: '80', placeholder: `${p.name}’s Cookbook`, onchange: keepWords });
  const words = autoGrow(h('textarea', { class: 'field', id: 'pdf-words', rows: '2', maxlength: '300', placeholder: 'For the kids, with love', value: p.dedication || '', onchange: keepWords }));
  const pic = h('div', { class: 'pics' });
  const pick = filePicker({ accept: 'image/*', id: 'pick-cover', onpick: async ([f]) => { try { state.profile = { ...state.profile, cover: await addPhoto(f) }; save(); draw(); } catch (e) { sayError(e, 'That photo wasn’t added'); } } });
  const draw = () => fill(pic, state.profile.cover ? h('div', { class: 'pic' }, picture(state.profile.cover, { small: true, alt: 'Cover photo' }), iconButton('Remove cover photo', 'close', () => { state.profile = { ...state.profile, cover: null }; save(); draw(); })) : h('button', { type: 'button', class: 'add-pic', onclick: () => pick.click() }, icon('camera'), 'Add a cover photo'));
  draw();
  const box = h('input', { type: 'checkbox', checked: withCooks, onchange: () => { withCooks = box.checked; } });
  const make = () => {
    keepWords();
    prepareFile({
      title: 'Your cookbook', busy: 'Setting the pages…', art: flipbook(), buttonLabel: 'Print, save or share',
      make: async (onProgress) => (await import('./pdf.js')).makeCookbook({ withCooks, onProgress }),
      ready: (m) => `${plural(m.pages, 'page')}, ${plural(m.recipes, 'recipe')} (${sayBytes(m.file.size)}). In the share sheet, choose Print, Save to Files, or Books.`,
      onsent: (how) => toast(how === 'saved' ? 'Saved to your downloads. Open it there to print.' : 'Your cookbook is on its way'),
    });
  };
  return {
    main: [h('h1', null, 'Make a PDF cookbook'), h('p', { class: 'quiet' }, 'A real book to print or keep: a cover, contents, and a page for every recipe with its photos.'), pic, pick,
      h('label', { class: 'label', for: 'pdf-title' }, 'Title'), title, h('label', { class: 'label', for: 'pdf-words' }, 'A few words for the cover', h('small', null, 'if you like')), words,
      state.cooks.length ? h('label', { class: 'check-row' }, box, h('span', null, 'Include everyone’s stars and cooking notes')) : null],
    dock: bottomBar(backButton('more'), button('Make my cookbook', make, { cls: 'primary grow', ic: 'book' })), leave: keepWords,
  };
}
