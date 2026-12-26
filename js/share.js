// Files that travel: one recipe, the whole book, or a full backup.
// One recipe is a small web page anyone can read. A book or backup is an ordinary zip.
import * as db from './db.js';
import { isHeading, lineText, scaleLine } from './amounts.js';
import { rebuildPhoto, signature } from './photos.js';
import { ZipWriter, crc32, openZip } from './zip.js';
import { MARK } from './emblems.js';
import { bookRecord, colorOf, fingerprint, load, state } from './store.js';
import { MAX_SOUND, SOUNDS } from './voice.js';
import { APP, fold, plural, safeFileName, sayMinutes, today, uid } from './util.js';

const FORMAT = 1;

// ---------- packing ----------
const groupName = (id) => (state.groups.find((g) => g.id === id) || {}).name;
const outPhoto = ({ id, w, h, sig }) => ({ id, w, h, sig });
const outVoice = ({ id, type, secs, who, sig }) => ({ id, type, secs, who, sig });
function outRecipe(r) {
  return {
    id: r.id, originId: r.originId || null, name: r.name, groups: r.groups.map(groupName).filter(Boolean), servings: r.servings, yieldUnit: r.yieldUnit,
    prepMin: r.prepMin, cookMin: r.cookMin, ingredients: r.ingredients, steps: r.steps, notes: r.notes, from: r.from || '', stepUses: r.stepUses || {},
    story: r.story || '', voices: (r.voices || []).map(outVoice),
    photos: r.photos.map(outPhoto), cards: r.cards.map(outPhoto), created: r.created, updated: r.updated, ...(r.sample ? { sample: true } : {}),
  };
}
const outCook = (c) => ({ id: c.id, recipeId: c.recipeId, date: c.date, note: c.note, ratings: c.ratings, photo: c.photo ? outPhoto(c.photo) : null, created: c.created });

export const factsOf = (r) => [
  r.servings ? (r.yieldUnit ? `Makes ${r.servings} ${r.yieldUnit}` : `Serves ${r.servings}`) : '',
  r.prepMin ? `Prep ${sayMinutes(r.prepMin)}` : '', r.cookMin ? `Cook ${sayMinutes(r.cookMin)}` : '',
].filter(Boolean);

function recipeText(r) {
  const lines = [r.name.toUpperCase(), factsOf(r).join(', '), r.notes].filter(Boolean);
  return [...lines, '', 'Ingredients', ...r.ingredients.map((i) => `  - ${lineText(scaleLine(i, 1))}`), '', 'Steps', ...r.steps.map((s, i) => `  ${i + 1}. ${s}`), ...(r.story ? ['', 'The story', r.story] : [])].join('\r\n');
}

/** One recipe as a message. Pasting it into the app puts everything back in its place. */
export function messageText(r) {
  const part = (title, rows) => (rows.length ? ['', title, ...rows] : []);
  return [r.name, factsOf(r).join('\n'),
    ...part('Ingredients', r.ingredients.map((i) => (isHeading(i) ? i : `• ${lineText(scaleLine(i, 1))}`))),
    ...part('Steps', r.steps.map((s, i) => `${i + 1}. ${s}`)),
    ...part('Notes', r.notes ? [r.notes] : []), ...part('The story', r.story ? [r.story] : [])].filter((l, i) => i !== 1 || l).join('\n');
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** One recipe as a page that can be read as it is, and added to the other person's book. */
export async function recipeFile(r, { withCooks = false } = {}) {
  const cooks = withCooks ? state.cooks.filter((c) => c.recipeId === r.id).map(outCook) : [];
  const cookPics = cooks.map((c) => c.photo).filter(Boolean);
  const from = state.profile ? state.profile.name : '';
  const photos = [];
  const tags = new Map();
  for (const p of [...r.photos, ...r.cards, ...cookPics]) {
    const rec = await db.get('photos', p.id);
    if (!rec) continue;
    const el = `photo-${photos.length + 1}`;
    photos.push({ id: p.id, el, crc: crc32(new Uint8Array(rec.buf)) });
    tags.set(p.id, `<img id="${el}" alt="" src="data:image/jpeg;base64,${toBase64(rec.buf)}">`);
  }
  const voices = [];
  const heard = [];
  for (const v of r.voices || []) {
    const rec = await db.get('photos', v.id);
    if (!rec) continue;
    const el = `voice-${voices.length + 1}`;
    voices.push({ id: v.id, el, crc: crc32(new Uint8Array(rec.buf)) });
    heard.push(`<p>${v.who ? `${esc(v.who)} tells it` : 'Hear it told'}</p><audio controls id="${el}" src="data:${v.type};base64,${toBase64(rec.buf)}"></audio>`);
  }
  const data = { app: 'handed-down', format: FORMAT, kind: 'recipe', from, made: new Date().toISOString(), groups: outRecipe(r).groups, recipes: [outRecipe(r)], cooks, photos, voices };
  const pick = (list) => list.map((p) => tags.get(p.id) || '').join('');
  const facts = factsOf(r).map(esc).join(' &middot; ');
  const look = colorOf(state.profile && state.profile.color);
  const parts = [`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(r.name)}</title>
<style>:root{color-scheme:light dark;--ink:#1d1d1f;--soft:#6a6a70;--page:#fff;--line:#e4e4e8;--tint:${look.hex}}
@media (prefers-color-scheme:dark){:root{--ink:#f3f3f5;--soft:#a5a5ad;--page:#121215;--line:#303036;--tint:${look.lit}}}
*{box-sizing:border-box}body{margin:0 auto;max-width:640px;padding:0 0 40px;font:18px/1.5 -apple-system,system-ui,sans-serif;color:var(--ink);background:var(--page)}
header{padding:34px 24px 30px;text-align:center;color:${look.foil[0]};background:${look.cloth};background-image:linear-gradient(135deg,rgba(255,255,255,.14),transparent 45%,rgba(0,0,0,.24))}
header svg{display:block;height:64px;margin:0 auto 14px;fill:${look.foil[1]}}h1{font:600 32px/1.15 ui-serif,"New York",Georgia,serif;margin:0;letter-spacing:-.01em;overflow-wrap:break-word}header p{margin:10px 0 0;color:${look.foil[1]}}
main{padding:0 22px}h2{font:600 23px/1.2 ui-serif,"New York",Georgia,serif;margin:32px 0 8px}img{display:block;width:100%;height:auto;border-radius:18px;margin:18px 0}audio{width:100%}
ul,ol{margin:0;padding:0;list-style:none}li{padding:11px 0;border-bottom:1px solid var(--line)}li:last-child{border:0}ol{counter-reset:s}ol li{position:relative;padding-left:38px}ol li::before{counter-increment:s;content:counter(s);position:absolute;left:0;font:600 21px/1.3 ui-serif,"New York",Georgia,serif;color:var(--tint)}
.n{margin:22px 0 0;padding-left:16px;border-left:3px solid var(--tint);font-style:italic;white-space:pre-line}.how{margin:22px 0 0;padding:16px 18px;border:1px solid var(--line);border-radius:16px;font-size:16px;color:var(--soft)}.how b{color:var(--ink)}</style></head><body>
<header><svg viewBox="0 0 96 192" aria-hidden="true"><path fill-rule="evenodd" d="${MARK.spoon}${MARK.heart}"/></svg><h1>${esc(r.name)}</h1>${facts ? `<p>${facts}</p>` : ''}</header><main>
<p class="how"><b>${from ? `A recipe from ${esc(from)}.` : 'A recipe for you.'}</b> To keep it in your own book: tap the share button, choose <b>Save to Files</b>, then open ${APP}, tap <b>Add</b>, then <b>Open a recipe file</b>.</p>
${r.notes ? `<p class="n">${esc(r.notes)}</p>` : ''}`,
  pick(r.photos),
  `<h2>Ingredients</h2><ul>${r.ingredients.map((i) => `<li>${esc(lineText(scaleLine(i, 1)))}</li>`).join('')}</ul><h2>Steps</h2><ol>${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>${r.story || heard.length ? `<h2>The story</h2>${r.story ? `<p class="n">${esc(r.story)}</p>` : ''}` : ''}`,
  ...heard,
  pick(r.cards), pick(cookPics),
  `</main><script type="application/json" id="handed-down">${JSON.stringify(data).replace(/</g, '\\u003c')}</script></body></html>`];
  return new File(parts, `${safeFileName(r.name)}.html`, { type: 'text/html' });
}

/** The recipes that belong in a shared or printed book: everything but the untouched sample. */
export function bookRecipes() {
  const all = [...state.recipes.values()];
  return all.some((r) => !r.sample) ? all.filter((r) => !r.sample) : all;
}

/** The whole book. 'book' goes to someone else; 'backup' is everything, to restore later. */
export async function bookFile(kind, { withCooks = kind === 'backup', onProgress = () => {} } = {}) {
  const recipes = kind === 'backup' ? [...state.recipes.values()] : bookRecipes();
  const inFile = new Set(recipes.map((r) => r.id));
  const cooks = withCooks ? state.cooks.filter((c) => inFile.has(c.recipeId)).map(outCook) : [];
  const cover = kind === 'backup' && state.profile ? state.profile.cover : null;
  const wanted = [...recipes.flatMap((r) => [...r.photos, ...r.cards]), ...cooks.map((c) => c.photo).filter(Boolean), ...(cover ? [cover] : [])];
  const ids = [...new Set(wanted.map((p) => p.id))];
  const zip = new ZipWriter();
  const photos = [];
  for (const [i, id] of ids.entries()) {
    const rec = await db.get('photos', id);
    if (rec) { zip.add(`photos/${id}.jpg`, rec.buf); photos.push({ id }); }
    onProgress((i + 1) / ids.length);
  }
  const voices = [];
  const told = recipes.flatMap((r) => r.voices || []);
  for (const v of told) {
    const rec = await db.get('photos', v.id);
    if (!rec || !SOUNDS[v.type]) continue;
    const name = `recordings/${v.id}.${SOUNDS[v.type]}`;
    zip.add(name, rec.buf);
    voices.push({ id: v.id, name });
  }
  const used = new Set(recipes.flatMap((r) => r.groups));
  const data = {
    app: 'handed-down', format: FORMAT, kind, from: state.profile ? state.profile.name : '', made: new Date().toISOString(),
    groups: state.groups.filter((g) => kind === 'backup' || used.has(g.id)).map((g) => g.name),
    recipes: recipes.map(outRecipe), cooks, photos, voices,
    ...(kind === 'backup' ? { profile: state.profile, people: state.people, settings: state.settings, shopping: state.shopping, week: state.week } : {}),
  };
  zip.add('recipes.json', JSON.stringify(data));
  zip.add('All recipes.txt', `\ufeff${recipes.map(recipeText).join('\r\n\r\n\r\n')}\r\n`);
  zip.add('Read me.txt', `\ufeffThis is ${kind === 'backup' ? 'a backup of a recipe book' : 'a recipe book'} made with ${APP}.\r\n\r\nTo put it ${kind === 'backup' ? 'back' : 'in your book'}: open ${APP}, tap More, then "${kind === 'backup' ? 'Restore from a backup' : 'Open a recipe file'}", and choose this zip file. You don't need to unzip it.\r\n\r\nEven without the app you can read everything: the words are in "All recipes.txt" and the pictures are in the photos folder. Any recordings are in the recordings folder.\r\n`);
  const blob = zip.finish();
  // Read it back before promising it is safe.
  const check = await openZip(blob);
  const back = JSON.parse(new TextDecoder().decode(await check.read('recipes.json')));
  if (back.recipes.length !== recipes.length || back.photos.some((p) => !check.has(`photos/${p.id}.jpg`)) || back.voices.some((v) => !check.has(v.name))) throw new Error('The file did not save properly. Please try again.');
  const who = state.profile ? `${state.profile.name}'s recipes` : 'Our recipes';
  const name = `${safeFileName(kind === 'backup' ? `${APP} backup` : who)} ${today()}.zip`;
  return { file: new File([blob], name, { type: 'application/zip' }), recipes: recipes.length, photos: photos.length, voices: voices.length, missing: ids.length - photos.length + told.length - voices.length };
}

// ---------- unpacking: treat every file as if a stranger made it ----------
const str = (v, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v, max) => (typeof v === 'number' && isFinite(v) && v > 0 && v <= max ? v : null);
const list = (v, max = 400) => (Array.isArray(v) ? v.slice(0, max) : []);
const okId = (v) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : null);
const lines = (v) => list(v).map((s) => str(s).trim()).filter(Boolean);
const cleanPhoto = (p) => (p && okId(p.id) ? { id: p.id, w: num(p.w, 20000) || 4, h: num(p.h, 20000) || 3, sig: str(p.sig, 40) } : null);
const cleanVoice = (v) => (v && okId(v.id) && SOUNDS[v.type] ? { id: v.id, type: v.type, secs: num(v.secs, 36000) || 0, who: str(v.who, 60).trim(), sig: str(v.sig, 40) } : null);
const cleanShop = (i) => (i && okId(i.id) && str(i.name, 200).trim() ? { id: i.id, key: str(i.key, 200), name: str(i.name, 200).trim(), lines: lines(i.lines).slice(0, 20), recipes: lines(i.recipes).slice(0, 40), done: i.done === true } : null);
const cleanWeek = (w) => (w && okId(w.id) && /^\d{4}-\d\d-\d\d$/.test(w.date) && (okId(w.recipeId) || str(w.text)) ? { id: w.id, date: w.date, recipeId: okId(w.recipeId), factor: num(w.factor, 20) || 1, text: str(w.text, 80) } : null);
const cleanPhotos = (v) => list(v, 60).map(cleanPhoto).filter(Boolean);

function cleanRecipe(r) {
  if (!r || typeof r !== 'object' || !str(r.name).trim()) return null;
  const steps = lines(r.steps);
  const stepUses = {};
  if (r.stepUses && typeof r.stepUses === 'object') for (const s of steps) if (Object.hasOwn(r.stepUses, s) && Array.isArray(r.stepUses[s])) stepUses[s] = lines(r.stepUses[s]);
  return {
    id: okId(r.id) || uid(), originId: okId(r.originId), name: str(r.name, 200).trim(), groups: list(r.groups, 30).map((g) => str(g, 60).trim()).filter(Boolean),
    servings: num(r.servings, 9999), yieldUnit: str(r.yieldUnit, 40), prepMin: num(r.prepMin, 99999), cookMin: num(r.cookMin, 99999),
    ingredients: lines(r.ingredients), steps, notes: str(r.notes, 20000), story: str(r.story, 40000), voices: list(r.voices, 40).map(cleanVoice).filter(Boolean), from: str(r.from, 80), stepUses, photos: cleanPhotos(r.photos), cards: cleanPhotos(r.cards),
    created: num(r.created, 9e15) || Date.now(), updated: num(r.updated, 9e15) || Date.now(), ...(r.sample === true ? { sample: true } : {}),
  };
}
function cleanCook(c) {
  if (!c || !okId(c.id) || !okId(c.recipeId) || !/^\d{4}-\d\d-\d\d$/.test(c.date)) return null;
  const ratings = list(c.ratings, 40).filter((x) => x && str(x.name, 60).trim() && x.stars >= 1 && x.stars <= 5).map((x) => ({ name: str(x.name, 60).trim(), stars: Math.round(x.stars) }));
  return { id: c.id, recipeId: c.recipeId, date: c.date, note: str(c.note, 8000), ratings, photo: cleanPhoto(c.photo), created: num(c.created, 9e15) || Date.now() };
}

const NOT_OURS = `That file isn’t from ${APP}. Look for a recipe page (.html), or a book or backup (.zip), made with this app.`;
const DAMAGED = 'This file looks damaged or incomplete. Ask for it to be sent again.';

export async function readFile(file) {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  let raw;
  let photo;
  let sound;
  if (head[0] === 0x50 && head[1] === 0x4b) {
    const zip = await openZip(file);
    if (!zip.has('recipes.json')) throw new Error(NOT_OURS);
    const text = new TextDecoder().decode(await zip.read('recipes.json'));
    try { raw = JSON.parse(text); } catch { throw new Error(DAMAGED); }
    photo = (id) => zip.read(`photos/${id}.jpg`);
    const names = new Map(list(raw.voices, 20000).filter((v) => v && okId(v.id)).map((v) => [v.id, str(v.name, 200)]));
    sound = (id) => zip.read(names.get(id));
  } else {
    if (file.size > 200e6 || /^(?:image|video|audio)\//.test(file.type)) throw new Error(NOT_OURS);
    const text = await file.text();
    // DOMParser never runs scripts or loads pictures, so this is safe with a file from anywhere.
    const doc = new DOMParser().parseFromString(text, 'text/html');
    const tag = doc.getElementById('handed-down');
    if (!tag) throw new Error(/^<!doctype html>/i.test(text) && text.includes('To keep it in your own book') ? DAMAGED : NOT_OURS);
    try { raw = JSON.parse(tag.textContent); } catch { throw new Error(DAMAGED); }
    const where = new Map([...list(raw.photos, 500), ...list(raw.voices, 40)].filter(Boolean).map((p) => [p.id, p]));
    const inside = (kinds) => async (id) => {
      const p = where.get(id);
      const el = p && doc.getElementById(p.el);
      const src = el ? el.getAttribute('src') || '' : '';
      const m = src.slice(0, 40).match(/^data:([\w/-]+);base64,/);
      if (!m || !kinds.includes(m[1])) return null;
      const bin = atob(src.slice(m[0].length));
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return crc32(bytes) === p.crc ? bytes.buffer : null;
    };
    photo = inside(['image/jpeg']);
    sound = inside(Object.keys(SOUNDS));
  }
  if (!raw || raw.app !== 'handed-down') throw new Error(NOT_OURS);
  if (raw.format > FORMAT) throw new Error(`This file came from a newer version of ${APP}. Open the app once with internet so it can update, then try again.`);
  const recipes = list(raw.recipes, 20000).map(cleanRecipe).filter(Boolean);
  if (!recipes.length) throw new Error('There are no recipes in this file.');
  const p = raw.profile && typeof raw.profile === 'object' ? raw.profile : null;
  return {
    kind: ['recipe', 'book', 'backup'].includes(raw.kind) ? raw.kind : 'recipe', from: str(raw.from, 60).trim(), made: str(raw.made, 40),
    groups: list(raw.groups, 200).map((g) => str(g, 60).trim()).filter(Boolean), recipes, cooks: list(raw.cooks, 100000).map(cleanCook).filter(Boolean), photo, sound,
    photoCount: list(raw.photos, 100000).length,
    profile: p ? { name: str(p.name, 60), color: str(p.color, 20), title: str(p.title, 120), dedication: str(p.dedication, 400), cover: cleanPhoto(p.cover) } : null,
    people: list(raw.people, 200).map((x) => str(x, 60).trim()).filter(Boolean),
    settings: raw.settings && ['normal', 'large', 'xl'].includes(raw.settings.text) ? {
      text: raw.settings.text, hand: raw.settings.hand === 'left' ? 'left' : 'right', look: ['light', 'dark'].includes(raw.settings.look) ? raw.settings.look : 'auto',
      scenes: raw.settings.scenes === 'off' ? 'off' : 'on', list: ['shelf', 'rows'].includes(raw.settings.list) ? raw.settings.list : '',
    } : null,
    shopping: list(raw.shopping, 1000).map(cleanShop).filter(Boolean), week: list(raw.week, 500).map(cleanWeek).filter(Boolean),
  };
}

/** Compare what arrived with what is already here. Nothing is changed. */
export function compare(pkg) {
  const mine = [...state.recipes.values()];
  return pkg.recipes.map((r) => {
    const print = fingerprint(r);
    // A copy she has changed since it arrived counts as her own version, not as this one.
    const twin = mine.find((m) => fingerprint(m) === print) || mine.find((m) => m.importedPrint === print && fingerprint({ ...m, name: r.name }) === print);
    if (twin) return { r, status: 'same', mine: twin, pick: false };
    const ids = [r.id, r.originId].filter(Boolean);
    const own = mine.find((m) => ids.includes(m.id) || (m.originId && ids.includes(m.originId))) || mine.find((m) => fold(m.name) === fold(r.name));
    if (own) return { r, status: 'yours', mine: own, pick: false };
    return { r, status: 'new', mine: null, pick: true };
  });
}

function freeName(name, tag, taken) {
  if (!taken.has(fold(name))) return name;
  let n = `${name} (from ${tag})`;
  for (let i = 2; taken.has(fold(n)); i++) n = `${name} (from ${tag} ${i})`;
  return n;
}

/** Copies pictures out of the file one at a time. Pictures nothing points to yet are harmless if this stops halfway. */
async function bringPhotos(pkg, wanted, keepIds, have) {
  const out = [];
  let lost = 0;
  for (const p of wanted) {
    if (keepIds && have.has(p.id)) { out.push(p); continue; }
    let rec = null;
    try {
      const buf = await pkg.photo(p.id);
      if (buf && buf.byteLength) rec = await rebuildPhoto(keepIds ? p.id : uid(), buf);
    } catch { rec = null; }
    if (!rec) { lost++; continue; }
    await db.put('photos', rec);
    if (keepIds) have.add(rec.id);
    out.push({ id: rec.id, w: rec.w, h: rec.h, sig: rec.sig });
  }
  return { out, lost };
}

async function bringVoices(pkg, wanted, keepIds, have) {
  const out = [];
  let lost = 0;
  for (const v of wanted) {
    if (keepIds && have.has(v.id)) { out.push(v); continue; }
    let buf = null;
    try { buf = await pkg.sound(v.id); } catch { buf = null; }
    if (!buf || !buf.byteLength || buf.byteLength > MAX_SOUND) { lost++; continue; }
    const id = keepIds ? v.id : uid();
    await db.put('photos', { id, buf, type: v.type, sound: true, secs: v.secs, sig: signature(buf) });
    if (keepIds) have.add(id);
    out.push({ ...v, id, sig: signature(buf) });
  }
  return { out, lost };
}

/** Add the chosen recipes. Only ever adds: her own versions are never touched. */
export async function addChosen(pkg, items, onProgress = () => {}) {
  const chosen = items.filter((i) => i.pick);
  const backup = pkg.kind === 'backup';
  const tag = backup ? 'backup' : pkg.from || 'a friend';
  const taken = new Set([...state.recipes.values()].map((r) => fold(r.name)));
  const have = new Set(await db.keys('photos'));
  const groups = state.groups.map((g) => ({ ...g }));
  const groupId = (name) => {
    let g = groups.find((x) => fold(x.name) === fold(name));
    if (!g && pkg.kind !== 'recipe') { g = { id: uid(), name }; groups.push(g); }
    return g && g.id;
  };
  // Cooking notes in a backup also belong to recipes that never left this phone.
  const idMap = new Map();
  if (backup) for (const it of items) if (!it.pick && it.mine && (it.status === 'same' || it.mine.id === it.r.id)) idMap.set(it.r.id, it.mine.id);
  const recipes = [];
  let lost = 0;
  for (const [i, it] of chosen.entries()) {
    const keep = backup && !state.recipes.has(it.r.id);
    const a = await bringPhotos(pkg, it.r.photos, keep, have);
    const b = await bringPhotos(pkg, it.r.cards, keep, have);
    const v = await bringVoices(pkg, it.r.voices, keep, have);
    lost += a.lost + b.lost + v.lost;
    const name = freeName(it.r.name, tag, taken);
    taken.add(fold(name));
    const r = {
      ...it.r, id: keep ? it.r.id : uid(), originId: keep ? it.r.originId : it.r.originId || it.r.id, name,
      from: backup ? it.r.from : pkg.from || it.r.from, groups: [...new Set(it.r.groups.map(groupId).filter(Boolean))], photos: a.out, cards: b.out, voices: v.out,
      importedPrint: fingerprint(it.r), updated: Date.now(),
    };
    if (!backup) { r.created = Date.now(); delete r.sample; }
    idMap.set(it.r.id, r.id);
    recipes.push(r);
    onProgress((i + 1) / chosen.length);
  }
  const cooks = [];
  const known = new Set(state.cooks.map((c) => c.id));
  for (const c of pkg.cooks) {
    const to = idMap.get(c.recipeId);
    if (!to || (backup && known.has(c.id))) continue;
    const ph = c.photo ? await bringPhotos(pkg, [c.photo], backup, have) : { out: [], lost: 0 };
    lost += ph.lost;
    cooks.push({ ...c, id: backup ? c.id : uid(), recipeId: to, photo: ph.out[0] || null });
  }
  const people = backup ? [...state.people, ...pkg.people.filter((p) => !state.people.some((x) => fold(x) === fold(p)))] : state.people;
  const info = { ...state.backup, changes: (state.backup.changes || 0) + recipes.length + cooks.length };
  const book = { ...bookRecord(), groups, people, backup: info };
  await db.tx(['recipes', 'cooks', 'meta'], 'readwrite', (t) => {
    for (const r of recipes) t.objectStore('recipes').add(r); // "add" refuses to replace anything already there
    for (const c of cooks) t.objectStore('cooks').add(c);
    t.objectStore('meta').put(book, 'book');
  });
  await load();
  return { added: recipes, cooks: cooks.length, lost };
}

/** Swap this phone's whole book for the backup. It all changes at once, or nothing does. */
export async function replaceAll(pkg, onProgress = () => {}) {
  const have = new Set(await db.keys('photos'));
  const groups = pkg.groups.map((name) => ({ id: uid(), name }));
  const gid = (name) => (groups.find((g) => fold(g.name) === fold(name)) || {}).id;
  let lost = 0;
  const bring = async (wanted) => { const r = await bringPhotos(pkg, wanted, true, have); lost += r.lost; return r.out; };
  const bringSaid = async (wanted) => { const r = await bringVoices(pkg, wanted, true, have); lost += r.lost; return r.out; };
  const recipes = [];
  for (const [i, r] of pkg.recipes.entries()) {
    recipes.push({ ...r, groups: r.groups.map(gid).filter(Boolean), photos: await bring(r.photos), cards: await bring(r.cards), voices: await bringSaid(r.voices) });
    onProgress((i + 1) / pkg.recipes.length);
  }
  const cooks = [];
  for (const c of pkg.cooks) cooks.push({ ...c, photo: c.photo ? (await bring([c.photo]))[0] || null : null });
  let profile = pkg.profile && pkg.profile.name ? pkg.profile : state.profile;
  if (profile && profile === pkg.profile && profile.cover) profile = { ...profile, cover: (await bring([profile.cover]))[0] || null };
  const book = { ...bookRecord(), profile, groups, people: pkg.people, settings: pkg.settings || state.settings, shopping: pkg.shopping, week: pkg.week, backup: { last: Date.parse(pkg.made) || Date.now(), snooze: 0, changes: 0 }, started: state.started };
  await db.tx(['recipes', 'cooks', 'meta'], 'readwrite', (t) => {
    t.objectStore('recipes').clear();
    t.objectStore('cooks').clear();
    t.objectStore('meta').delete('draft');
    for (const r of recipes) t.objectStore('recipes').put(r);
    for (const c of cooks) t.objectStore('cooks').put(c);
    t.objectStore('meta').put(book, 'book');
  });
  await load();
  return { added: recipes, cooks: cooks.length, lost };
}

// ---------- the phone's share button ----------
/** Returns 'shared', 'cancelled', or 'saved' when this browser can't share files and downloads instead. */
/** Words only, to a message or an email. If the phone has no share sheet, they're copied instead. */
export async function sendText(text) {
  if (navigator.share) {
    try { await navigator.share({ text }); return 'shared'; } catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { throw new Error('This browser can’t share or copy it.'); }
}

export async function send(file) {
  let can = false;
  try { can = !!navigator.canShare && navigator.canShare({ files: [file] }); } catch { can = false; }
  if (can) {
    try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) {
      if (e.name === 'AbortError') return 'cancelled';
      if (e.name === 'NotAllowedError') throw new Error('Your phone stopped the share sheet from opening. Tap the button once more.');
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'saved';
}
export const describe = (n, p, v) => { const bits = [plural(n, 'recipe'), p ? plural(p, 'photo') : '', v ? plural(v, 'recording') : ''].filter(Boolean); return bits.length > 1 ? `${bits.slice(0, -1).join(', ')} and ${bits[bits.length - 1]}` : bits[0]; };
