// Adding recipes: type it in, paste it, or save a picture of a handwritten card.
import { parseRecipe, splitSaid } from './parse.js';
import { addPhoto, picture } from './photos.js';
import { blankRecipe, saveBook, saveDraft, saveRecipe, state } from './store.js';
import { autoGrow, back, backButton, bottomBar, button, filePicker, go, iconButton, land, sayError, sheet, toast } from './ui.js';
import { pickRecipeFile } from './more.js';
import { debounce, fill, h, icon, uid } from './util.js';

const copy = (o) => JSON.parse(JSON.stringify(o));

// ---------- the Add screen ----------
export function addScreen() {
  const card = filePicker({ accept: 'image/*', id: 'pick-card', onpick: (f) => startFromCard(f[0]) });
  const row = (label, ic, note, act) => h('button', { type: 'button', class: 'menu-row', onclick: act }, icon(ic), h('span', null, h('b', null, label), h('small', null, note)));
  return {
    tab: 'add', cls: 'low',
    main: [h('h1', null, 'Add a recipe'), h('div', { class: 'menu' },
      row('Paste a recipe', 'paste', 'From a text, email or website, or say it out loud. The app sorts it out.', async () => { if (await clearWay()) go('paste'); }),
      row('Photo of a recipe card', 'camera', 'Keep the handwriting, and type it in beside the picture now or later.', async () => { if (await clearWay()) card.click(); }),
      row('Type it in', 'pencil', 'One line at a time.', async () => { if (await clearWay()) startNew(blankRecipe()); }),
      row('Open a recipe file', 'file', 'One that somebody sent you.', () => pickRecipeFile())), card],
  };
}

/** Never lose an unfinished recipe by starting another one. */
async function clearWay(id = null) {
  const d = state.draft;
  if (!d || (id && d.recipe.id === id)) return true;
  const name = d.recipe.name ? `“${d.recipe.name}”` : 'a recipe';
  const drop = await new Promise((ok) => {
    let a = null;
    const s = sheet(`You haven’t finished ${name}`, [
      button('Go back and finish it', () => { a = false; s.close(); go('edit'); }, { cls: 'primary wide' }),
      button('Throw it away and start fresh', () => { a = true; s.close(); }, { cls: 'wide' }),
    ], { closeLabel: 'Cancel', onclose: () => ok(a) });
  });
  if (drop) { await saveDraft(null); forgetPaste(); }
  return !!drop;
}

async function startNew(recipe, replace = false) { await saveDraft({ recipe, isNew: true }); go('edit', { replace }); }
/** Her own version of a recipe, leaving the first one as it is. */
export async function openCopy(r) {
  if (!(await clearWay())) return;
  const c = { ...copy(r), id: uid(), name: `${r.name} (my way)`, created: 0, updated: 0 };
  delete c.sample;
  delete c.importedPrint;
  delete c.originId;
  startNew(c);
}
export async function openEditor(r) {
  if (!(await clearWay(r.id))) return;
  if (!state.draft) await saveDraft({ recipe: copy(r), isNew: false });
  go('edit');
}

async function startFromCard(file) {
  toast('Saving the picture…', { ms: 20000 });
  try {
    const p = await addPhoto(file, 'card');
    const r = blankRecipe();
    r.cards.push(p);
    toast('Picture saved', { ms: 1500 });
    await startNew(r);
  } catch (e) { toast('', { ms: 1 }); sayError(e, 'The picture wasn’t saved'); }
}

// ---------- paste ----------
let checking = null;
let pasted = ''; // kept, so Back from the next screen still has her text
export const forgetPaste = () => { pasted = ''; checking = null; };
/** A web address isn't a recipe, and the app never goes and reads websites. */
function linkSheet(link, clear) {
  const s = sheet('That’s a web link', [
    h('p', null, 'Open the page and copy the words of the recipe. Then come back and paste them here.'),
    h('p', { class: 'quiet' }, 'To copy: press and hold on a word, drag the ends over the whole recipe, then tap Copy.'),
    button('Open the page', () => { s.close(); clear(); window.open(link, '_blank', 'noopener'); }, { cls: 'primary wide' })]);
}
export function pasteScreen() {
  const box = h('textarea', { class: 'field tall', id: 'paste-box', 'aria-label': 'Recipe text', placeholder: 'Paste the whole recipe here. Don’t worry about how it looks.', value: pasted, oninput: () => { pasted = box.value; } });
  const next = async () => {
    // Back and forth with the same words keeps the lines she already fixed.
    if (checking && checking.from === box.value && state.draft && state.draft.recipe.id === checking.draftId) { go('check'); return; }
    const got = parseRecipe(box.value);
    if (!got.rows.length && !got.name) { toast('Paste or type a recipe first'); box.focus(); return; }
    const link = (box.value.match(/https?:\/\/[^\s<>"]+/i) || [''])[0];
    if (link && !got.rows.some((r) => r.type === 'ingredient' || r.type === 'step')) { linkSheet(link, () => { pasted = box.value = ''; }); return; }
    checking = { ...got, rows: got.rows.map((r) => ({ ...r, id: uid() })), draftId: uid(), from: box.value };
    go('check');
  };
  return {
    cls: 'paste',
    main: [h('h1', null, 'Paste a recipe'), box,
      navigator.clipboard && navigator.clipboard.readText ? button('Paste what I copied', async () => {
        try { pasted = box.value = await navigator.clipboard.readText(); if (!box.value.trim()) toast('Nothing copied yet'); } catch { toast('Press and hold in the box, then tap Paste'); box.focus(); }
      }, { cls: 'wide', ic: 'paste' }) : null,
      h('p', { class: 'quiet' }, 'Know it by heart? Tap the microphone on your keyboard and say it.'),
      h('p', { class: 'quiet' }, 'From a printed page or cookbook: open its photo in your phone’s Photos app, press and hold on the words, copy them, then paste here.')],
    dock: bottomBar(backButton('add'), button('Sort it out', next, { cls: 'primary grow' })),
  };
}

const KINDS = [['ingredient', 'Ingredients', 'Ingredient'], ['step', 'Steps', 'Step'], ['note', 'Notes', 'Note'], ['skip', 'Left out', 'Leave out']];
function recipeFromCheck(c) {
  const pick = (t) => c.rows.filter((r) => r.type === t).map((r) => r.text.trim()).filter(Boolean);
  return { ...blankRecipe(), id: c.draftId, name: c.name, servings: c.servings, yieldUnit: c.yieldUnit, prepMin: c.prepMin, cookMin: c.cookMin, ingredients: pick('ingredient'), steps: pick('step'), notes: pick('note').join('\n'), groups: c.groups || [] };
}

export function checkScreen() {
  const c = checking;
  if (!c) return { main: [h('p', { class: 'empty' }, 'Nothing to check. Paste a recipe first.')], dock: bottomBar(backButton('add')) };
  const keep = debounce(() => saveDraft({ recipe: recipeFromCheck(c), isNew: true }).catch(() => {}), 400);
  const lists = h('div');
  const draw = () => {
    fill(lists, KINDS.map(([type, title]) => {
      const rows = c.rows.filter((r) => r.type === type);
      if (!rows.length && (type === 'note' || type === 'skip')) return null;
      return h('section', { class: `check ${type}` }, h('h2', null, title, h('span', { class: 'count' }, String(rows.length))),
        rows.length ? h('ul', null, rows.map((r) => h('li', null,
          h('button', { type: 'button', class: 'check-text', 'aria-label': `Fix: ${r.text}`, onclick: () => fixRow(r) }, r.text),
          type === 'ingredient' || type === 'step' ? h('button', { type: 'button', class: 'move', 'aria-label': `Move to ${type === 'step' ? 'ingredients' : 'steps'}: ${r.text}`, onclick: () => { r.type = type === 'step' ? 'ingredient' : 'step'; draw(); } }, icon('swap')) : null)))
          : h('p', { class: 'warn' }, type === 'ingredient' ? 'No ingredients found. Tap a line below to move it here.' : 'No steps found. Tap a line above to move it here.'));
    }));
    keep();
  };
  const fixRow = (r) => {
    const text = autoGrow(h('textarea', { class: 'field', 'aria-label': 'Line', value: r.text }));
    const i = c.rows.indexOf(r);
    const above = c.rows.slice(0, i).filter((x) => x.type === r.type).pop();
    const save = (type) => { const t = text.value.trim(); if (t) { r.text = t; r.type = type; } else c.rows.splice(c.rows.indexOf(r), 1); s.close(); draw(); };
    const s = sheet('Fix this line', [text,
      h('p', { class: 'label' }, 'This is…'),
      h('div', { class: 'kinds' }, KINDS.map(([t, , one]) => h('button', { type: 'button', class: 'btn', 'aria-pressed': String(t === r.type), onclick: () => save(t) }, one))),
      above ? button('Join to the line above', () => { above.text = `${above.text} ${text.value.trim()}`; c.rows.splice(c.rows.indexOf(r), 1); s.close(); draw(); }, { cls: 'wide', ic: 'up' }) : null,
      button('Save this line', () => save(r.type), { cls: 'primary wide' })], { closeLabel: 'Cancel' });
  };
  draw();
  const name = h('input', { class: 'field big', id: 'check-name', 'aria-label': 'Recipe name', placeholder: 'What’s it called?', value: c.name, oninput: () => { c.name = name.value; keep(); } });
  const finish = async () => {
    if (!c.name.trim()) { toast('Give it a name first'); name.focus(); return; }
    try {
      keep.cancel();
      const r = recipeFromCheck(c);
      r.name = r.name.trim();
      await saveRecipe(r);
      await saveDraft(null);
      checking = null;
      pasted = '';
      land(`recipe/${r.id}`);
      toast('Saved to your book');
    } catch (e) { sayError(e, 'It wasn’t saved'); }
  };
  return {
    cls: 'check-screen',
    main: [h('h1', null, 'Does this look right?'), h('p', { class: 'quiet' }, 'Tap a line to fix it, or tap ', icon('swap'), ' to move it between ingredients and steps.'),
      name, facts(c, keep), groupPicker(c, keep), lists],
    dock: bottomBar(backButton('paste'), button('Save recipe', finish, { cls: 'primary grow' }),
      h('button', { type: 'button', class: 'bar-btn', onclick: async () => { keep.cancel(); await saveDraft({ recipe: recipeFromCheck(c), isNew: true }); checking = null; go('edit', { replace: true }); } }, icon('camera'), h('span', null, 'Add photo'))),
  };
}

// ---------- pieces both screens use ----------
const intOf = (v, max) => { const n = Math.round(parseFloat(v)); return n > 0 && n <= max ? n : null; };
function facts(r, changed) {
  const small = (label, value, oninput, mode = 'numeric', extra = {}) => { const el = h('input', { class: 'field', inputmode: mode, value: value ?? '', 'aria-label': label, autocomplete: 'off', oninput: () => { oninput(el.value); changed(); }, ...extra }); return el; };
  const time = (label, key) => {
    let hr = r[key] ? Math.floor(r[key] / 60) : 0;
    let mn = r[key] ? r[key] % 60 : 0;
    const set = () => { r[key] = hr * 60 + mn || null; };
    return h('div', { class: 'fact' }, h('span', { class: 'label' }, label), h('div', { class: 'time' },
      small(`${label}, hours`, hr || '', (v) => { hr = intOf(v, 99) || 0; set(); }), h('span', null, 'hr'),
      small(`${label}, minutes`, mn || '', (v) => { mn = intOf(v, 999) || 0; set(); }), h('span', null, 'min')));
  };
  return h('div', { class: 'facts-form' },
    h('div', { class: 'fact' }, h('span', { class: 'label' }, 'Makes'), h('div', { class: 'time' },
      small('How many', r.servings, (v) => { r.servings = intOf(v, 9999); }), small('Of what', r.yieldUnit, (v) => { r.yieldUnit = v.trim().slice(0, 40); }, 'text', { class: 'field unit', placeholder: 'servings', autocapitalize: 'off' }))),
    time('Prep time', 'prepMin'), time('Cook time', 'cookMin'));
}

function groupPicker(r, changed) {
  r.groups = r.groups || [];
  const box = h('div', { class: 'chips' });
  const draw = () => fill(box, state.groups.map((g) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(r.groups.includes(g.id)), onclick: () => { r.groups = r.groups.includes(g.id) ? r.groups.filter((x) => x !== g.id) : [...r.groups, g.id]; draw(); changed(); } }, g.name)),
    h('button', { type: 'button', class: 'chip new', onclick: newGroup }, icon('plus'), 'New group'));
  const newGroup = () => {
    const input = h('input', { class: 'field', 'aria-label': 'Group name', placeholder: 'Soups, Sunday lunch…', maxlength: '40' });
    const s = sheet('New group', [input, button('Add group', async () => {
      const name = input.value.trim();
      if (!name) return;
      const g = { id: uid(), name };
      state.groups.push(g);
      r.groups = [...r.groups, g.id];
      try { await saveBook(); } catch (e) { sayError(e); }
      s.close(); draw(); changed();
    }, { cls: 'primary wide' })], { closeLabel: 'Cancel' });
    input.focus();
  };
  draw();
  return h('div', { class: 'stack' }, h('span', { class: 'label' }, 'Groups'), box);
}

// ---------- the editor ----------
export function editScreen() {
  const d = state.draft;
  if (!d) return { main: [h('p', { class: 'empty' }, 'Nothing to edit.')], dock: bottomBar(backButton()) };
  const r = d.recipe;
  const before = d.isNew ? null : state.recipes.get(r.id);
  let touched = !!d.touched;
  const status = h('span', { class: 'quiet', role: 'status' });
  const store = debounce(() => saveDraft({ ...d, recipe: r, touched }).catch(() => { fill(status, 'Not saving as you type. Phone storage may be full.'); }), 350);
  const changed = () => { touched = true; store(); };
  const flush = () => { if (document.visibilityState === 'hidden' && state.draft) store.now(); };
  document.addEventListener('visibilitychange', flush);

  const name = h('input', { class: 'field big', id: 'name', 'aria-label': 'Recipe name', placeholder: 'What’s it called?', value: r.name, autocapitalize: 'words', enterkeyhint: 'next', oninput: () => { r.name = name.value; changed(); } });
  const linesBox = (id, key, placeholder, label) => {
    const el = autoGrow(h('textarea', { class: 'field', id, rows: '4', placeholder, 'aria-label': label, value: r[key].join('\n'), oninput: () => { r[key] = el.value.split('\n').map((s) => s.trim()).filter(Boolean); changed(); } }));
    return el;
  };
  const notes = autoGrow(h('textarea', { class: 'field', id: 'notes', rows: '2', 'aria-label': 'Notes', placeholder: 'Grandma’s version. Use less salt.', value: r.notes, oninput: () => { r.notes = notes.value; changed(); } }));

  const pics = h('div', { class: 'pics' });
  const drawPics = () => fill(pics, r.photos.map((p, i) => h('div', { class: 'pic' }, picture(p, { small: true, alt: `Photo ${i + 1}` }), iconButton(`Remove photo ${i + 1}`, 'close', () => { r.photos.splice(i, 1); drawPics(); changed(); toast('Photo removed', { action: 'Undo', ms: 7000, onclick: () => { if (!pics.isConnected) return; r.photos.splice(i, 0, p); drawPics(); changed(); } }); }))),
    h('button', { type: 'button', class: 'add-pic', onclick: () => pick.click() }, icon('camera'), r.photos.length ? 'Add another' : 'Add photos'));
  const pick = filePicker({ accept: 'image/*', multiple: true, id: 'pick-photos', onpick: async (files) => {
    for (const [i, f] of files.entries()) {
      toast(files.length > 1 ? `Saving photo ${i + 1} of ${files.length}…` : 'Saving the photo…', { ms: 20000 });
      try { r.photos.push(await addPhoto(f)); drawPics(); changed(); } catch (e) { sayError(e, 'That photo wasn’t added'); }
    }
    toast('Photos added', { ms: 1200 });
  } });
  drawPics();

  const isBlank = () => d.isNew && !r.name && !r.ingredients.length && !r.steps.length && !r.cards.length && !r.photos.length && !r.notes;
  // Runs however she leaves: Back, a swipe, or a tab. Anything typed is kept as an unfinished recipe.
  const leave = () => {
    document.removeEventListener('visibilitychange', flush);
    if (unsize) unsize();
    if (!state.draft || state.draft.recipe !== r) return;
    if (isBlank() || (before && !touched)) { store.cancel(); saveDraft(null); } else store.now();
  };
  const save = async () => {
    if (!r.name.trim()) { toast('Give it a name first'); name.focus(); return; }
    store.cancel();
    r.name = r.name.trim();
    // The story, recordings and step lists are changed on other screens, so take the newest ones.
    const now = before && state.recipes.get(r.id);
    if (now) Object.assign(r, { story: now.story || '', voices: now.voices || [], stepUses: now.stepUses || {} });
    try {
      await saveRecipe(r);
      await saveDraft(null);
      if (before) back(); else land(`recipe/${r.id}`);
      toast('Saved to your book');
    } catch (e) { sayError(e, 'It wasn’t saved'); }
  };
  const cancel = async () => {
    if (isBlank() || (before && !touched)) { back(); return; }
    const s = sheet(before ? 'Leave without saving?' : 'Not finished?', [
      button('Save it now', () => { s.close(); save(); }, { cls: 'primary wide' }),
      button('Keep it for later', async () => { s.close(); back(); toast('Kept. You’ll find it at the top of your book.'); }, { cls: 'wide' }),
      button(before ? 'Undo my changes' : 'Throw it away', async () => { s.close(); store.cancel(); await saveDraft(null); back(); }, { cls: 'danger wide' }),
    ], { closeLabel: 'Keep typing' });
  };

  const ings = linesBox('ings', 'ingredients', '2 cups flour\n1 tsp salt\na pinch of nutmeg', 'Ingredients, one on each line');
  const steps = linesBox('steps', 'steps', 'Heat the oven to 350.\nMix everything.\nBake 25 minutes.', 'Steps, one on each line');
  const asSaid = new Set();
  const put = (el, v) => { if (el.value !== v) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } };
  ings.addEventListener('change', () => {
    const got = splitSaid(ings.value.split('\n'), asSaid);
    if (!got) return;
    const was = [ings.value, steps.value, name.value];
    put(ings, got.items.join('\n'));
    if (got.steps.length) put(steps, [...r.steps, ...got.steps].join('\n'));
    if (got.name && !r.name) put(name, got.name);
    toast('Put each one on its own line', { action: 'Undo', ms: 7000, onclick: () => {
      if (!ings.isConnected) return;
      was[0].split('\n').forEach((x) => asSaid.add(x.trim()));
      put(ings, was[0]); put(steps, was[1]); put(name, was[2]);
    } });
  });

  const form = h('div', { class: 'form' },
    name,
    r.cards.length ? null : pics,
    h('label', { class: 'label', for: 'ings' }, 'Ingredients', h('small', null, 'one on each line')), ings,
    h('label', { class: 'label', for: 'steps' }, 'Steps', h('small', null, 'one on each line')), steps,
    facts(r, changed), groupPicker(r, changed),
    h('label', { class: 'label', for: 'notes' }, 'Notes'), notes,
    r.cards.length ? [h('span', { class: 'label' }, 'Photos'), pics] : null, status, pick);

  let unsize = null;
  const card = r.cards[0];
  if (card) {
    // The card stays in view while she types underneath it, even with the keyboard open.
    let zoom = 1;
    const img = picture(card, { alt: 'Recipe card', cls: 'zoom-img' });
    const view = h('div', { class: 'card-view' }, h('div', { class: 'zoom-box', id: 'card-box' }, img), h('div', { class: 'zoom-tools' },
      iconButton('Smaller', 'minus', () => { zoom = Math.max(1, zoom - 0.5); img.style.setProperty('width', `${zoom * 100}%`); }),
      iconButton('Bigger', 'plus', () => { zoom = Math.min(4, zoom + 0.5); img.style.setProperty('width', `${zoom * 100}%`); })));
    const split = h('div', { class: 'split' }, view, form);
    const vv = window.visualViewport;
    if (vv) {
      const size = () => {
        const typing = innerHeight - vv.height > 120;
        split.style.setProperty('--h', `${vv.height}px`);
        split.style.setProperty('--top', `${vv.offsetTop}px`);
        document.body.classList.toggle('typing', typing);
      };
      vv.addEventListener('resize', size);
      vv.addEventListener('scroll', size);
      size();
      unsize = () => { vv.removeEventListener('resize', size); vv.removeEventListener('scroll', size); document.body.classList.remove('typing'); };
    }
    return { cls: 'edit with-card', main: [split], leave, dock: bottomBar(backButton('', cancel), button(r.ingredients.length || touched ? 'Save recipe' : 'Save, type it later', save, { cls: 'primary grow' })) };
  }
  return {
    cls: 'edit', leave,
    main: [h('h1', null, before ? 'Edit recipe' : 'New recipe'), form],
    dock: bottomBar(backButton('', cancel), button('Save recipe', save, { cls: 'primary grow' })),
    after: () => { if (d.isNew && !r.name && !touched) name.focus(); },
  };
}
