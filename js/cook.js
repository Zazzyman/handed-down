// Cook mode, timers on screen, and saving how it turned out.
import { isHeading, lineText, mentionsAmount, scaleLine } from './amounts.js';
import { canSpeak, hushVoice, speak } from './aloud.js';
import { factorOf, ingredientItems, setFactor } from './book.js';
import { canMove } from './look.js';
import { addPhoto, picture } from './photos.js';
import { finishScene } from './scenes.js';
import { findTimes, matchSteps, sayDuration } from './steps.js';
import { halfCook, keepHalfCook, saveCook, saveRecipe, state } from './store.js';
import * as T from './timers.js';
import { autoGrow, back, backButton, bottomBar, button, explain, filePicker, go, iconButton, land, sayError, sheet, starPicker, toast, viewPicture } from './ui.js';
import { fill, fold, h, icon, today, uid } from './util.js';

// ---------- remembering where she was ----------
const KEY = 'handed-down:cooking';
export function cookSession() {
  try { const c = JSON.parse(localStorage.getItem(KEY)); return c && Date.now() - c.at < 12 * 36e5 ? c : null; } catch { return null; }
}
const remember = (c) => { try { localStorage.setItem(KEY, JSON.stringify({ ...c, at: Date.now() })); } catch { /* storage full: she keeps cooking */ } };
export const forgetCooking = () => { try { localStorage.removeItem(KEY); } catch { /* fine */ } };

export const LOCKED = 'This alarm can’t sound while your phone is locked or you’re in another app. iPhones don’t let web apps do that.';
const LOCKED_MORE = 'The timer itself stays right, and it will tell you as soon as you come back. For something you can’t miss, keep this app open on the counter, or also set the timer in your phone’s Clock app.';

// ---------- cook mode ----------
export function cookScreen(id) {
  const r = state.recipes.get(id);
  if (!r) return { main: [h('p', { class: 'empty' }, 'That recipe isn’t in your book any more.')], dock: bottomBar(backButton()) };
  const steps = [];
  let part = '';
  for (const s of r.steps) { if (isHeading(s)) part = s.replace(/:\s*$/, ''); else steps.push({ text: s, part }); }
  const uses = matchSteps(steps.map((s) => s.text), r.ingredients, r.stepUses || {});
  const saved = cookSession();
  const mine = saved && saved.id === id ? saved : null;
  if (mine && mine.factor) setFactor(id, mine.factor);
  const f = factorOf(id);
  const out = new Set(mine ? mine.out : []);
  let aloud = false; // off every time, in case the baby is asleep
  let at = Math.min(mine ? mine.step : 0, steps.length);
  const total = steps.length;

  const screen = h('section', { class: 'cook' });
  const awake = h('button', { type: 'button', class: 'awake', onclick: () => explain('Keeping the screen on', T.isAwake() ? 'The screen will stay on while you’re in cook mode.' : 'Your phone didn’t let this app keep the screen on. That can happen in Low Power Mode, or on an iPhone older than iOS 18.4.', T.isAwake() ? 'It goes back to normal when you leave.' : 'You can turn off Low Power Mode, update the iPhone, or go to Settings, Display & Brightness, Auto-Lock and choose a longer time while you cook.') });
  const showAwake = () => { const on = T.isAwake(); fill(awake, icon(on ? 'sun' : 'moon'), on ? 'Screen stays on' : 'Screen may turn off'); awake.classList.toggle('off', !on); };
  const keep = async () => { await T.keepAwake(true); showAwake(); };

  const body = h('div', { class: 'cook-body', tabindex: '-1' });
  const where = h('p', { class: 'cook-where', role: 'status' });
  const bar = h('div', { class: `cook-progress ${total > 16 ? 'many' : ''}`.trim(), 'aria-hidden': 'true' }, Array.from({ length: Math.max(1, total) }, () => h('i')));
  const timers = h('div', { class: 'cook-timers' });
  const prev = bigButton('Back', 'back', () => move(-1), 'cook-prev');
  const next = bigButton('Next', 'next', () => move(1), 'cook-next');

  const talk = () => {
    if (!aloud) return;
    if (at === 0) { speak(`${r.name}. Get everything out, then press Start.`); return; }
    const now = uses[at - 1].map((i) => lineText(scaleLine(r.ingredients[i], f)));
    speak(`Step ${at}. ${steps[at - 1].text}${now.length ? ` You need: ${now.join('. ')}.` : ''}`);
  };
  const save = () => remember({ id, step: at, factor: f, out: [...out] });
  const move = (d) => {
    if (d > 0 && at === total) { finish(); return; }
    at = Math.max(0, at + d);
    save();
    draw();
    talk();
    body.scrollTop = 0;
    if (canMove()) [...body.children].forEach((el, i) => el.animate([{ opacity: 0, transform: `translateX(${d * 36}px)` }, { opacity: 1, transform: 'none' }], { duration: 260 + i * 40, delay: i * 25, easing: 'cubic-bezier(.22, .8, .24, 1)', fill: 'backwards' }));
  };
  const finish = () => { forgetCooking(); finishScene(r, () => go(`cooked/${id}`, { replace: true })); };

  function draw() {
    where.textContent = at === 0 ? 'Before you start' : `Step ${at} of ${total}`;
    [...bar.children].forEach((el, i) => el.classList.toggle('on', i < at || !total));
    prev.disabled = at === 0;
    next.querySelector('span').textContent = at === total ? 'All done' : at === 0 ? 'Start' : 'Next';
    if (at === 0) {
      fill(body, h('h1', null, r.name), f !== 1 ? h('p', { class: 'cook-scale' }, scaleWords(r, f)) : null, h('h2', null, 'Get everything out'),
        r.ingredients.length ? h('ul', { class: 'ings big' }, ingredientItems(r.ingredients, f, { checked: out, onToggle: (i) => { if (out.has(i)) out.delete(i); else out.add(i); save(); } })) : null,
        r.cards.length ? h('button', { type: 'button', class: 'card-peek', 'aria-label': 'Look closer at the card', onclick: () => viewPicture(r.cards[0], 'Recipe card') }, picture(r.cards[0], { alt: 'Recipe card' })) : null);
      return;
    }
    const s = steps[at - 1];
    const now = uses[at - 1];
    const times = findTimes(s.text, `Step ${at}`);
    const n = s.text.length;
    fill(body, s.part ? h('p', { class: 'cook-part' }, s.part) : null,
      h('p', { class: `cook-step ${n < 80 ? 'xl' : n < 170 ? 'lg' : n < 300 ? 'md' : 'sm'}` }, s.text),
      times.length ? h('div', { class: 'start-timers' }, times.map((t) => button(`Start ${sayDuration(t.seconds)} timer`, () => { T.start(t.name, t.seconds, id); firstTimerNote(); }, { ic: 'timer', cls: 'timer-btn' }))) : null,
      now.length ? h('div', { class: 'cook-ings' }, h('h2', null, 'For this step'), h('ul', { class: 'ings big' }, ingredientItems(now.map((i) => r.ingredients[i]), f))) : null,
      f !== 1 && mentionsAmount(s.text) ? h('p', { class: 'warn' }, `Amounts written in the step itself are still for ${r.servings ? `${r.servings} ${r.yieldUnit || 'servings'}` : 'the original recipe'}.${now.length ? ' Use the list above.' : ''}`) : null,
      aloud ? button('Say it again', talk, { cls: 'wide', ic: 'sound' }) : null,
      r.ingredients.length ? h('div', { class: 'pair' }, h('button', { type: 'button', class: 'text-btn', onclick: () => sheet('All ingredients', h('ul', { class: 'ings big' }, ingredientItems(r.ingredients, f))) }, 'All ingredients'), h('button', { type: 'button', class: 'text-btn', onclick: () => chooseUses(s.text) }, now.length ? 'Change this list' : 'Pick for this step')) : null);
  }

  function chooseUses(stepText) {
    const picked = new Set(uses[at - 1]);
    const s = sheet('Ingredients for this step', [
      h('ul', { class: 'ings pick' }, ingredientItems(r.ingredients, f, { checked: picked, onToggle: (i) => { if (picked.has(i)) picked.delete(i); else picked.add(i); } })),
      button('Use these', async () => {
        uses[at - 1] = [...picked].sort((a, b) => a - b);
        r.stepUses = { ...(r.stepUses || {}), [stepText]: uses[at - 1].map((i) => r.ingredients[i]) };
        s.close(); draw();
        try { await saveRecipe(r, { quiet: true }); } catch (e) { sayError(e); }
      }, { cls: 'primary wide' })], { closeLabel: 'Cancel' });
  }

  let shape = null;
  const drawTimers = () => {
    const l = T.list();
    const now = l.map((t) => t.id + t.state).join();
    if (now !== shape) {
      // Rebuild only when a timer comes or goes, so a tap is never lost to a redraw.
      shape = now;
      fill(timers, l.map((t) => h('button', { type: 'button', class: `chip-timer ${t.state}`, onclick: timersSheet }, ring(), h('span', null, t.name), h('b'))),
        h('button', { type: 'button', class: 'chip-timer add', onclick: () => newTimerSheet(id) }, icon('timer'), l.length ? 'Add' : 'Set a timer'),
        canSpeak() ? h('button', { type: 'button', class: 'chip-timer add talk', 'aria-pressed': String(aloud), onclick: (e) => { aloud = !aloud; e.currentTarget.setAttribute('aria-pressed', String(aloud)); if (aloud) talk(); else hushVoice(); draw(); } }, icon('sound'), 'Read aloud') : null);
    }
    timers.querySelectorAll('.chip-timer:not(.add)').forEach((el, i) => { el.lastChild.textContent = l[i].state === 'done' ? 'Done' : T.clock(T.left(l[i])); turnRing(el.firstChild, l[i]); });
  };
  const off = T.subscribe(drawTimers);

  screen.append(h('header', { class: 'cook-top' }, iconButton('Leave cook mode', 'close', () => leaveCooking()), h('div', { class: 'cook-mid' }, where, bar), awake), timers, body, h('footer', { class: 'cook-nav' }, prev, next));
  function leaveCooking() {
    if (at === 0) { forgetCooking(); back(`recipe/${id}`); return; }
    const s = sheet('Leave cook mode?', [
      button('Keep my place', () => { s.close(); land(''); }, { cls: 'primary wide' }),
      button('Stop cooking this', () => { s.close(); forgetCooking(); back(`recipe/${id}`); }, { cls: 'wide' }),
      T.list().length ? h('p', { class: 'quiet' }, 'Your timers keep going either way.') : null], { closeLabel: 'Keep cooking' });
  }
  save();
  draw();
  drawTimers();
  keep();
  const tick = setInterval(showAwake, 1500);
  return { bare: true, bar: 'card', main: [screen], leave: () => { off(); clearInterval(tick); T.keepAwake(T.running().length > 0); } };
}

const scaleWords = (r, f) => (r.servings ? `Making ${Math.round(r.servings * f * 10) / 10} ${r.yieldUnit || 'servings'}` : f === 0.5 ? 'Making half' : f === 2 ? 'Making double' : f === 3 ? 'Making triple' : `Making ${Math.round(f * 100) / 100} times the recipe`);

/** A button that forgives a sliding knuckle: anything that starts and ends on it counts, once. */
function bigButton(label, ic, act, cls) {
  const b = h('button', { type: 'button', class: cls }, ic === 'back' ? icon(ic) : null, h('span', null, label), ic === 'next' ? icon(ic) : null);
  let down = null;
  let last = 0;
  const fire = () => { const now = Date.now(); if (now - last < 350 || b.disabled) return; last = now; act(); };
  b.addEventListener('pointerdown', (e) => { down = e.pointerId; b.classList.add('down'); });
  const up = (e) => { b.classList.remove('down'); if (down !== e.pointerId) return; down = null; const q = b.getBoundingClientRect(); if (e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top - 12 && e.clientY <= q.bottom + 12) fire(); };
  b.addEventListener('pointerup', up);
  // The same touch must not also press whatever the next screen puts under her finger.
  b.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  b.addEventListener('pointercancel', () => { down = null; b.classList.remove('down'); });
  b.addEventListener('click', (e) => { if (e.detail === 0) fire(); }); // keyboards and VoiceOver
  return b;
}

// ---------- timers on every screen ----------
/** A ring that empties as the time runs down. */
const ring = () => h('i', { class: 'ring', 'aria-hidden': 'true' });
const turnRing = (el, t) => el.style.setProperty('--p', String(t.total ? Math.round(Math.min(1, T.left(t) / t.total) * 1000) / 1000 : 0));
let told = false;
function firstTimerNote() {
  if (told) { toast('Timer started'); return; }
  told = true;
  toast('Started. Keep this app open to hear it. It can’t ring while the phone is locked.', { ms: 7000 });
}

export function timersSheet() {
  const box = h('div', { class: 'timer-list' });
  let gone = null; // the one she just removed
  const draw = () => {
    const l = T.list();
    fill(box, l.length ? l.map((t) => h('div', { class: `timer-row ${t.state}` },
      h('div', { class: 'timer-name' }, h('b', null, t.name), h('span', { class: 'timer-left' }, t.state === 'done' ? 'Done' : T.clock(T.left(t)))),
      h('div', { class: 'timer-tools' },
        t.state === 'running' ? button('Pause', () => { T.pause(t.id); draw(); }, { ic: 'pause' }) : t.state === 'paused' ? button('Go on', () => { T.resume(t.id); draw(); }, { ic: 'play' }) : null,
        button('+1 min', () => { T.addTime(t.id, 60); draw(); }), button('Remove', () => { gone = t.state === 'done' ? null : { ...t }; T.remove(t.id); draw(); })))) : gone ? null : h('p', { class: 'quiet' }, 'No timers running.'),
      gone ? h('p', { class: 'timer-gone', role: 'status' }, h('span', null, `${gone.name} timer removed`), h('button', { type: 'button', onclick: () => { const t = gone; gone = null; T.putBack(t); draw(); } }, 'Undo')) : null);
  };
  let shape = '';
  const live = () => {
    const now = T.list().map((t) => t.id + t.state).join();
    if (now !== shape) { shape = now; draw(); return; }
    [...box.querySelectorAll('.timer-left')].forEach((el, i) => { const t = T.list()[i]; if (t && t.state !== 'done') el.textContent = T.clock(T.left(t)); });
  };
  const off = T.subscribe(live);
  live();
  if (!T.list().length) draw();
  const heard = h('p', { class: 'quiet', role: 'status' });
  const test = async () => { const ok = await T.testSound(); fill(heard, ok ? 'Did you hear three notes? If not, turn the volume up.' : 'This phone didn’t let the sound play. Tap once more.'); };
  const s = sheet('Timers', [box, button('Add a timer', () => { s.close(); newTimerSheet(); }, { cls: 'primary wide', ic: 'plus' }), button('Test the alarm', test, { cls: 'wide', ic: 'sound' }), heard, h('p', { class: 'warn' }, h('b', null, LOCKED), ` ${LOCKED_MORE}`)], { onclose: off });
}

export function newTimerSheet(recipeId = null) {
  let min = 10;
  const name = h('input', { class: 'field', 'aria-label': 'Timer name', placeholder: 'What’s it for? Oven, pasta…', maxlength: '30', autocapitalize: 'words' });
  const show = h('output', { class: 'timer-pick' });
  const quick = h('div', { class: 'chips' });
  const draw = () => {
    fill(show, h('b', null, sayDuration(min * 60)));
    fill(quick, [1, 3, 5, 8, 10, 12, 15, 20, 30, 45, 60, 90].map((m) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(m === min), onclick: () => { min = m; draw(); } }, m < 60 ? `${m} min` : sayDuration(m * 60))));
  };
  draw();
  const s = sheet('New timer', [
    h('div', { class: 'stepper big' }, h('button', { type: 'button', 'aria-label': 'One minute less', onclick: () => { min = Math.max(1, min - 1); draw(); } }, icon('minus')), show, h('button', { type: 'button', 'aria-label': 'One minute more', onclick: () => { min = Math.min(1440, min + 1); draw(); } }, icon('plus'))),
    quick, name, h('div', { class: 'chips' }, ['Oven', 'Stove', 'Pasta', 'Rice', 'Rest', 'Rise'].map((x) => h('button', { type: 'button', class: 'chip', onclick: () => { name.value = x; } }, x))),
    button('Start', () => { T.start(name.value, min * 60, recipeId); s.close(); firstTimerNote(); }, { cls: 'primary wide', ic: 'timer' }),
    h('p', { class: 'quiet' }, LOCKED)], { closeLabel: 'Cancel' });
}

/** The strip above the tabs that shows the next timer on every other screen. */
export function timerStrip() {
  const el = h('button', { type: 'button', class: 'timer-strip', onclick: timersSheet, hidden: true });
  const name = h('span');
  const time = h('b');
  const more = h('small');
  const face = ring();
  el.append(face, name, time, more);
  T.subscribe((l) => {
    const live = l.filter((t) => t.state !== 'done').sort((a, b) => T.left(a) - T.left(b));
    el.hidden = !live.length;
    document.body.classList.toggle('has-timers', !!live.length);
    if (!live.length) return;
    turnRing(face, live[0]);
    name.textContent = live[0].name;
    time.textContent = live[0].state === 'paused' ? 'Paused' : T.clock(T.left(live[0]));
    more.textContent = live.length > 1 ? `+${live.length - 1} more` : '';
  });
  return el;
}

/** Full-screen alarm. It names every timer that has finished, even one that ended while she was away. */
let alarm = null;
export function watchAlarms() {
  T.subscribe(() => {
    const over = T.done();
    if (!over.length) { if (alarm) { const a = alarm; alarm = null; a.el.close(); a.el.remove(); } return; }
    const key = over.map((t) => t.id).join();
    if (!alarm) {
      const el = h('dialog', { class: 'alarm', 'aria-label': 'Timer finished' });
      el.addEventListener('cancel', (e) => e.preventDefault());
      document.body.append(el);
      // It may pop up under a tap meant for Next, so it ignores touches for a moment.
      el.classList.add('fresh');
      setTimeout(() => el.classList.remove('fresh'), 700);
      el.showModal();
      alarm = { el, key: '' };
    }
    if (alarm.key !== key) {
      hushVoice();
      alarm.key = key;
      fill(alarm.el, h('div', { class: 'alarm-list' }, over.map((t) => h('div', { class: 'alarm-row' }, h('p', { class: 'alarm-name', role: 'alert' }, t.name), h('p', { class: 'alarm-ago', data: { id: t.id } }),
        h('div', { class: 'pair' }, button('1 more min', () => T.addTime(t.id, 60)), button('5 more min', () => T.addTime(t.id, 300)))))),
      h('button', { type: 'button', class: 'alarm-stop', onclick: () => over.forEach((t) => T.remove(t.id)) }, over.length > 1 ? 'Stop them all' : 'Stop'));
    }
    for (const p of alarm.el.querySelectorAll('.alarm-ago')) {
      const t = over.find((x) => x.id === p.dataset.id);
      if (!t) continue;
      const ago = Date.now() - t.endAt;
      const words = ago < 60000 ? 'Time’s up' : `Finished ${sayDuration(Math.floor(ago / 60000) * 60)} ago`;
      if (p.textContent !== words) p.textContent = words;
    }
  });
}

// ---------- how it turned out ----------
export function cookedScreen(id, cookId = null) {
  const r = state.recipes.get(id);
  if (!r) return { main: [h('p', { class: 'empty' }, 'That recipe isn’t in your book any more.')], dock: bottomBar(backButton()) };
  const old = cookId ? state.cooks.find((c) => c.id === cookId) : null;
  const half = halfCook();
  const mine = half && half.c.recipeId === id && half.cookId === cookId ? half : null;
  const c = mine ? mine.c : old ? JSON.parse(JSON.stringify(old)) : { id: uid(), recipeId: id, date: today(), note: '', ratings: [], photo: null, created: Date.now() };
  const people = [...new Set([...(state.profile ? [state.profile.name] : []), ...state.people, ...(mine ? mine.people : []), ...c.ratings.map((x) => x.name)])];
  const given = new Map(c.ratings.map((x) => [x.name, x.stars]));

  let touched = !!mine;
  const read = () => {
    c.note = note.value;
    c.date = /^\d{4}-\d\d-\d\d$/.test(date.value) ? date.value : today();
    c.ratings = people.filter((p) => given.get(p)).map((p) => ({ name: p, stars: given.get(p) }));
  };
  const keep = () => { touched = true; read(); keepHalfCook({ cookId, c, people }); };

  const list = h('div', { class: 'people' });
  const drawPeople = () => fill(list, people.map((p) => h('div', { class: 'person' }, h('b', null, p), starPicker(p, given.get(p) || 0, (v) => { if (v) given.set(p, v); else given.delete(p); keep(); }))));
  drawPeople();
  const who = h('input', { class: 'field', id: 'who', 'aria-label': 'Name of someone else who tried it', placeholder: 'Someone else who tried it', maxlength: '40', autocapitalize: 'words', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); addWho(); } } });
  const addWho = () => { const n = who.value.trim(); if (n && !people.some((p) => fold(p) === fold(n))) { people.push(n); drawPeople(); keep(); } who.value = ''; };

  const pic = h('div', { class: 'pics' });
  const pick = filePicker({ accept: 'image/*', id: 'pick-cooked', onpick: async ([f]) => { toast('Saving the photo…', { ms: 20000 }); try { c.photo = await addPhoto(f); drawPic(); keep(); toast('Photo added', { ms: 1200 }); } catch (e) { sayError(e, 'That photo wasn’t added'); } } });
  const drawPic = () => fill(pic, c.photo ? h('div', { class: 'pic' }, picture(c.photo, { small: true, alt: 'How it turned out' }), iconButton('Remove photo', 'close', () => { const was = c.photo; c.photo = null; drawPic(); keep(); toast('Photo removed', { action: 'Undo', ms: 7000, onclick: () => { if (!pic.isConnected) return; c.photo = was; drawPic(); keep(); } }); })) : h('button', { type: 'button', class: 'add-pic', onclick: () => pick.click() }, icon('camera'), 'Add a photo'));
  drawPic();
  const note = autoGrow(h('textarea', { class: 'field', rows: '2', id: 'cooked-note', 'aria-label': 'Note', placeholder: 'Used half the salt. Everyone had seconds.', value: c.note, oninput: () => keep() }));
  const date = h('input', { class: 'field', type: 'date', id: 'cooked-date', 'aria-label': 'Date', value: c.date, max: today(), onchange: () => keep() });

  const save = async () => {
    addWho();
    read();
    c.note = c.note.trim();
    try { await saveCook(c); keepHalfCook(null); back(`recipe/${id}`); toast('Saved'); } catch (e) { sayError(e, 'It wasn’t saved'); }
  };
  const leave = () => {
    back(`recipe/${id}`);
    if (touched) toast('That isn’t saved yet', { action: 'Finish it', ms: 7000, onclick: () => go(`cooked/${id}${cookId ? `/${cookId}` : ''}`) });
  };
  return {
    cls: 'form-screen',
    main: [h('h1', null, 'How did it turn out?'), h('p', { class: 'quiet' }, r.name), pic, pick,
      h('span', { class: 'label' }, 'Stars', h('small', null, 'from everyone who tried it')), list, h('div', { class: 'add-person' }, who, iconButton('Add this person', 'plus', addWho)),
      h('label', { class: 'label', for: 'cooked-note' }, 'Note'), note, h('label', { class: 'label', for: 'cooked-date' }, 'Date'), date],
    dock: bottomBar(old ? backButton('', leave) : h('button', { type: 'button', class: 'bar-btn', onclick: leave }, icon('close'), h('span', null, 'Skip')), button('Save', save, { cls: 'primary grow' })),
  };
}
