// The book itself: recipes, groups, family ratings and settings, kept in memory and saved on this phone.
import * as db from './db.js';
import { stem } from './steps.js';
import { fold, uid } from './util.js';

// hex: buttons. dark: words on white. cloth: the woven cover. foil: what's stamped on it (light, middle, deep). lit: words on black, for dark mode.
export const COLORS = [
  { id: 'tomato', name: 'Tomato', hex: '#a8281f', rgb: '168 40 31', dark: '#7f1c15', cloth: '#8e1f19', foil: ['#fdf1d6', '#eccf9c', '#c39a5c'], lit: '#f39a8d' },
  { id: 'pumpkin', name: 'Pumpkin', hex: '#a94d0c', rgb: '169 77 12', dark: '#823a07', cloth: '#97430a', foil: ['#fff6e2', '#f6dfb6', '#d3ab71'], lit: '#f2a768' },
  { id: 'basil', name: 'Basil', hex: '#2f6248', rgb: '47 98 72', dark: '#224935', cloth: '#234a37', foil: ['#fbf3d3', '#e4cf97', '#b2985a'], lit: '#93cdae' },
  { id: 'enamel', name: 'Enamel', hex: '#1b6673', rgb: '27 102 115', dark: '#124c56', cloth: '#134c56', foil: ['#ffffff', '#d9e2e0', '#9fb0ae'], lit: '#7fcad6' },
  { id: 'blueberry', name: 'Blueberry', hex: '#2f4c8c', rgb: '47 76 140', dark: '#23396b', cloth: '#213868', foil: ['#ffffff', '#d7dfec', '#9aa9c2'], lit: '#a3bbf0' },
  { id: 'plum', name: 'Plum', hex: '#77365d', rgb: '119 54 93', dark: '#582643', cloth: '#562642', foil: ['#fff0ea', '#efcdc0', '#c4917f'], lit: '#e3a3c4' },
  { id: 'cocoa', name: 'Cocoa', hex: '#70442f', rgb: '112 68 47', dark: '#523122', cloth: '#4a2b20', foil: ['#fdeadd', '#e9c5a9', '#bb8d6c'], lit: '#e0b295' },
  { id: 'iron', name: 'Cast iron', hex: '#3b3b40', rgb: '59 59 64', dark: '#2a2a2e', cloth: '#232326', foil: ['#fbd9c0', '#dfa680', '#a96f4a'], lit: '#d9d5d1' },
];
export const colorOf = (id) => COLORS.find((c) => c.id === id) || COLORS[0];

const DEFAULTS = () => ({
  profile: null, // { name, color, title, dedication, cover }
  groups: [{ id: 'dinners', name: 'Dinners' }, { id: 'baking', name: 'Baking' }, { id: 'holidays', name: 'Holidays' }],
  people: [],
  settings: { text: 'normal', hand: 'right', look: 'auto', scenes: 'on', list: '' }, // list: '' picks pictures or rows from the text size
  shopping: [], // { id, key, name, lines, recipes, done }
  week: [], // { id, date, recipeId, factor, text }
  backup: { last: 0, snooze: 0, changes: 0 },
  started: 0,
});

export const state = { ...DEFAULTS(), recipes: new Map(), cooks: [], draft: null, trash: [] };

export const bookRecord = () => ({ profile: state.profile, groups: state.groups, people: state.people, settings: state.settings, shopping: state.shopping, week: state.week, backup: state.backup, started: state.started });
export const saveBook = () => db.put('meta', bookRecord(), 'book');

export async function load() {
  const [recipes, cooks, book, draft, trash] = await Promise.all([db.all('recipes'), db.all('cooks'), db.get('meta', 'book'), db.get('meta', 'draft'), db.get('meta', 'trash')]);
  const base = DEFAULTS();
  Object.assign(state, base, book || {}, { settings: { ...base.settings, ...((book || {}).settings || {}) } });
  state.recipes = new Map(recipes.map((r) => [r.id, r]));
  state.cooks = cooks;
  state.draft = draft || null;
  // Anything already back in the book, from a backup say, isn't waiting any more.
  state.trash = (trash || []).filter((t) => Date.now() - t.at < KEEP_DELETED && !state.recipes.has(t.recipe.id));
}

// How something turned out, while she's still filling it in. Kept for a day, so a closed app or a wrong tap doesn't lose it.
const HALF = 'handed-down:turned-out';
export function halfCook() {
  try { const x = JSON.parse(localStorage.getItem(HALF)); return x && x.c && Date.now() - x.at < 864e5 ? x : null; } catch { return null; }
}
export function keepHalfCook(x) {
  try { if (x) localStorage.setItem(HALF, JSON.stringify({ ...x, at: Date.now() })); else localStorage.removeItem(HALF); } catch { /* storage full: it's still on the screen */ }
}

/** Throw away pictures that nothing uses any more. Runs once when the app opens. */
export async function tidyPhotos() {
  const used = new Set();
  const see = (r) => { for (const p of [...(r.photos || []), ...(r.cards || []), ...(r.voices || [])]) used.add(p.id); };
  state.recipes.forEach(see);
  if (state.draft) see(state.draft.recipe);
  state.trash.forEach((t) => see(t.recipe));
  for (const c of [...state.cooks, ...state.trash.flatMap((t) => t.cooks)]) if (c.photo) used.add(c.photo.id);
  if (state.profile && state.profile.cover) used.add(state.profile.cover.id);
  const half = halfCook();
  if (half && half.c.photo) used.add(half.c.photo.id);
  const gone = (await db.keys('photos')).filter((k) => !used.has(k));
  if (gone.length) await db.del('photos', gone);
}

export function sampleRecipe() {
  return {
    id: uid(), sample: true, name: 'Cinnamon Sugar Toast', groups: ['baking'], servings: 2, yieldUnit: '', prepMin: 5, cookMin: 2,
    ingredients: ['2 slices bread', '1 tbsp butter, softened', '1 tbsp sugar', '1/2 tsp cinnamon', 'a pinch of salt'],
    steps: [
      'Stir the sugar, cinnamon and salt together in a small bowl.',
      'Toast the bread for 2 minutes, until golden.',
      'Spread the butter on the hot toast, right to the edges.',
      'Sprinkle the cinnamon sugar on top and let it rest 1 minute, so it melts in.',
    ],
    notes: 'A sample to try things out with. Delete it whenever you like.',
    story: '', photos: [], cards: [], voices: [], stepUses: {}, created: Date.now(), updated: Date.now(),
  };
}

export const blankRecipe = () => ({
  id: uid(), name: '', groups: [], servings: null, yieldUnit: '', prepMin: null, cookMin: null,
  ingredients: [], steps: [], notes: '', story: '', photos: [], cards: [], voices: [], stepUses: {}, created: 0, updated: 0,
});

const countChange = () => { state.backup.changes = (state.backup.changes || 0) + 1; };

let asked = false;
function askToKeep() {
  if (asked || !navigator.storage || !navigator.storage.persist) return;
  asked = true;
  navigator.storage.persist().catch(() => {});
}

export async function saveRecipe(r, { quiet = false } = {}) {
  r.updated = Date.now();
  if (!r.created) r.created = r.updated;
  if (!quiet) { delete r.sample; countChange(); }
  await db.tx(['recipes', 'meta'], 'readwrite', (t) => { t.objectStore('recipes').put(r); t.objectStore('meta').put(bookRecord(), 'book'); });
  state.recipes.set(r.id, r);
  askToKeep();
  return r;
}

/** Deleted recipes wait here for 30 days, in case it was a mistake. */
export const KEEP_DELETED = 30 * 864e5;
/** Deletes a recipe and its cooking notes, and returns a function that puts them all back. */
export async function deleteRecipe(id) {
  const r = state.recipes.get(id);
  const cooks = state.cooks.filter((c) => c.recipeId === id);
  if (!r) return async () => {};
  if (!r.sample) countChange();
  const trash = r.sample ? state.trash : [{ recipe: r, cooks, at: Date.now() }, ...state.trash.filter((x) => x.recipe.id !== id)];
  const week = state.week;
  state.week = week.filter((w) => w.recipeId !== id);
  await db.tx(['recipes', 'cooks', 'meta'], 'readwrite', (t) => {
    t.objectStore('recipes').delete(id);
    for (const c of cooks) t.objectStore('cooks').delete(c.id);
    t.objectStore('meta').put(trash, 'trash');
    t.objectStore('meta').put(bookRecord(), 'book');
  });
  state.trash = trash;
  state.recipes.delete(id);
  state.cooks = state.cooks.filter((c) => c.recipeId !== id);
  return async () => {
    state.week = week;
    await putBack({ recipe: r, cooks });
  };
}
export async function putBack({ recipe, cooks }) {
  const trash = state.trash.filter((x) => x.recipe.id !== recipe.id);
  await db.tx(['recipes', 'cooks', 'meta'], 'readwrite', (t) => {
    t.objectStore('recipes').put(recipe);
    for (const c of cooks) t.objectStore('cooks').put(c);
    t.objectStore('meta').put(trash, 'trash');
    t.objectStore('meta').put(bookRecord(), 'book');
  });
  state.trash = trash;
  state.recipes.set(recipe.id, recipe);
  state.cooks = state.cooks.filter((c) => c.recipeId !== recipe.id).concat(cooks);
}
export async function emptyTrash(id = null) {
  state.trash = id ? state.trash.filter((x) => x.recipe.id !== id) : [];
  await db.put('meta', state.trash, 'trash');
}

export async function saveCook(c) {
  countChange();
  for (const { name } of c.ratings) if (!state.people.some((p) => fold(p) === fold(name))) state.people.push(name);
  await db.tx(['cooks', 'meta'], 'readwrite', (t) => { t.objectStore('cooks').put(c); t.objectStore('meta').put(bookRecord(), 'book'); });
  state.cooks = state.cooks.filter((x) => x.id !== c.id).concat(c);
  askToKeep();
}
export async function deleteCook(id) {
  const c = state.cooks.find((x) => x.id === id);
  await db.del('cooks', id);
  state.cooks = state.cooks.filter((x) => x.id !== id);
  return async () => saveCook(c);
}

/** What she was in the middle of typing: { recipe, isNew }. */
export async function saveDraft(d) { state.draft = d; if (d) await db.put('meta', d, 'draft'); else await db.del('meta', 'draft'); }

// ---------- looking things up ----------
export const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
export const recipesSorted = (groupId) => [...state.recipes.values()].filter((r) => !groupId || r.groups.includes(groupId)).sort(byName);
export const cooksOf = (id) => state.cooks.filter((c) => c.recipeId === id).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.created - a.created));

export function lovedBy(id) {
  const cooks = cooksOf(id);
  const stars = cooks.flatMap((c) => c.ratings.map((r) => r.stars));
  return { times: cooks.length, votes: stars.length, avg: stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : 0, last: cooks[0] ? cooks[0].date : null };
}
export function favorites() {
  const rows = [...state.recipes.values()].map((r) => ({ r, ...lovedBy(r.id) })).filter((x) => x.times);
  return {
    loved: rows.filter((x) => x.votes).sort((a, b) => b.avg - a.avg || b.votes - a.votes || byName(a.r, b.r)),
    cooked: [...rows].sort((a, b) => b.times - a.times || b.avg - a.avg || byName(a.r, b.r)),
  };
}

// ---------- search ----------
const SKIP = /^(?:and|or|with|the|an?|of|for|my|in|to|some|rec(?:ip|eip|iep|ep)[a-z]*)$/;
const SAME = [['bbq', 'barbecue', 'barbeque'], ['mac', 'macaroni'], ['xmas', 'christmas'], ['veggie', 'vegetable'], ['crockpot', 'crock pot', 'slow cooker'], ['instapot', 'instant pot', 'pressure cooker']];
/** Only the words, with a space on both sides, so " ham" finds ham before graham crackers. */
const spaced = (s) => ` ${fold(s).replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const term = (w) => ({ w, one: w.length > 3 ? stem(w) : w, also: (SAME.find((g) => g.includes(w) || g.includes(stem(w))) || []).filter((x) => x !== w) });
/** 0 not there, 1 inside a word, 2 starts a word, 3 starts the whole text. */
function where(text, { w, one, also }) {
  if (text.startsWith(` ${w}`)) return 3;
  if (text.includes(` ${w}`) || text.includes(` ${one}`) || also.some((x) => text.includes(` ${x} `) || text.includes(` ${x}s `))) return 2;
  return text.includes(w) || text.includes(one) ? 1 : 0;
}

/** How many letters are wrong, missing, extra or swapped. */
function slips(a, b) {
  const d = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    d[i] = [i];
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}
/** The word in her book that "choclate" was meant to be, if there is one. */
function nearest(w, known) {
  const one = stem(w);
  if (one.length < 5) return null;
  let best = null;
  for (const [k, times] of known) {
    if (k[0] !== w[0] || Math.abs(k.length - w.length) > 2) continue;
    const n = Math.min(slips(w, k), slips(one, stem(k)));
    // One other letter makes a short word a different food: grape, grate.
    if (n > (one.length > 7 ? 2 : 1) || (one.length === 5 && stem(k).length === 5 && [...one].sort().join() !== [...stem(k)].sort().join())) continue;
    if (!best || n < best.n || (n === best.n && times > best.times)) best = { k, n, times };
  }
  return best && best.k;
}

/**
 * "apples, flour" finds recipes with both, and "apples" also finds "1 apple".
 * If nothing fits, it looks in the steps, then for a word spelled nearly the same, then for recipes with some of the words.
 * Gives { rows: [{ r, why }], note }.
 */
export function search(q) {
  const all = spaced(q).replace(/ (?:crock pot|slow cooker) /g, ' crockpot ').replace(/ (?:instant pot|pressure cooker) /g, ' instapot ').split(' ').filter(Boolean);
  let terms = (all.some((w) => !SKIP.test(w)) ? all.filter((w) => !SKIP.test(w)) : all).map(term);
  if (!terms.length) return { rows: [], note: '' };
  const books = [...state.recipes.values()].map((r) => ({ r, name: spaced(r.name), ing: r.ingredients.map(spaced), steps: null,
    extra: spaced(`${r.notes} ${r.story || ''} ${r.from || ''} ${r.groups.map((g) => (state.groups.find((x) => x.id === g) || {}).name || '').join(' ')}`) }));
  const look = (b, t, deep) => {
    const n = where(b.name, t);
    if (n) return { score: [0, 2, 4, 5][n] };
    let at = -1; let best = 0;
    b.ing.forEach((x, i) => { const k = Math.min(2, where(x, t)); if (k > best) { best = k; at = i; } });
    if (at >= 0) return { score: best === 2 ? 3 : 1, why: `Uses ${b.r.ingredients[at]}` };
    if (where(b.extra, t)) return { score: 1 };
    if (deep) { if (!b.steps) b.steps = spaced(b.r.steps.join(' ')); if (where(b.steps, t) > 1) return { score: 0.5, why: 'Mentioned in the steps' }; }
    return null;
  };
  const sorted = (rows) => rows.sort((a, b) => b.score - a.score || byName(a.r, b.r));
  const withAll = (deep) => sorted(books.map((b) => {
    const hits = terms.map((t) => look(b, t, deep));
    return hits.every(Boolean) ? { r: b.r, score: hits.reduce((s, h) => s + h.score, 0), why: (hits.find((h) => h.why) || {}).why || '' } : null;
  }).filter(Boolean));

  let rows = withAll(false);
  if (!rows.length) rows = withAll(true);
  if (rows.length) return { rows, note: '' };

  const known = new Map();
  for (const b of books) for (const w of `${b.name}${b.ing.join('')}${b.extra}`.split(' ')) if (w.length > 3) known.set(w, (known.get(w) || 0) + 1);
  const fixed = [];
  terms = terms.map((t) => {
    if (books.some((b) => look(b, t, true))) return t;
    const near = nearest(t.w, known);
    if (near) fixed.push([t.w, near]);
    return near ? term(near) : t;
  });
  const note = fixed.length ? `Showing ${fixed.map(([, to]) => `“${to}”`).join(' and ')}. Nothing is spelled ${fixed.map(([from]) => `“${from}”`).join(' or ')}.` : '';
  if (fixed.length) { rows = withAll(true); if (rows.length) return { rows, note }; }

  if (terms.length > 1) {
    rows = sorted(books.map((b) => {
      const got = terms.filter((t) => look(b, t, false));
      return got.length && got.length * 2 >= terms.length ? { r: b.r, score: got.length * 100 + got.reduce((s, t) => s + look(b, t, false).score, 0), why: `Has ${got.map((t) => t.w).join(', ')}` } : null;
    }).filter(Boolean));
    if (rows.length) return { rows, note: `No recipe has ${terms.length === 2 ? 'both' : `all ${terms.length}`}. ${rows.length === 1 ? 'This is' : 'These are'} the closest.` };
  }
  return { rows: [], note: '' };
}

/** Quick ways to choose, for when she doesn't know what she wants. */
export function shortlist(kind) {
  const rows = [...state.recipes.values()].map((r) => ({ r, time: (r.prepMin || 0) + (r.cookMin || 0), ...lovedBy(r.id) }));
  if (kind === 'quick') return rows.filter((x) => x.time && x.time <= 30).sort((a, b) => a.time - b.time || byName(a.r, b.r));
  if (kind === 'never') return rows.filter((x) => !x.times && !x.r.sample).sort((a, b) => byName(a.r, b.r));
  if (kind === 'while') return rows.filter((x) => x.times && Date.now() - new Date(`${x.last}T12:00`).getTime() > 21 * DAY).sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : byName(a.r, b.r)));
  return rows.sort((a, b) => b.r.created - a.r.created);
}

const DAY = 864e5;
export function backupDue(now = Date.now()) {
  const own = [...state.recipes.values()].filter((r) => !r.sample).length;
  const b = state.backup;
  // Three recipes are worth a copy right away. One or two are too, once they've been here a week.
  const enough = own >= 3 || (own && state.started && now - state.started > 7 * DAY);
  if (!enough || !b.changes || b.snooze > now) return false;
  return !b.last || now - b.last > 14 * DAY || b.changes >= 15;
}
export async function markBackedUp() { state.backup = { last: Date.now(), snooze: 0, changes: 0 }; await saveBook(); }
export async function snoozeBackup() { state.backup.snooze = Date.now() + 7 * DAY; await saveBook(); }

/** What makes two recipes "the same": everything she can see, not hidden ids. */
export function fingerprint(r) {
  const t = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  return JSON.stringify([t(r.name), r.ingredients.map(t), r.steps.map(t), t(r.notes), t(r.story), r.servings || 0, t(r.yieldUnit), r.prepMin || 0, r.cookMin || 0,
    (r.photos || []).map((p) => p.sig).sort(), (r.cards || []).map((p) => p.sig).sort(), (r.voices || []).map((p) => p.sig).sort()]);
}
