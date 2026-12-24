// The cutscenes. Every one is short, a tap skips it, and none of them play if she turned them off
// or the phone is set to reduce motion.
import { emblemFor, mark } from './emblems.js';
import { clothVars, scenesOn, titleSize } from './look.js';
import { colorOf } from './store.js';
import { sparks } from './ui.js';
import { h } from './util.js';

const EASE = 'cubic-bezier(.22, .8, .24, 1)';
const SWING = 'cubic-bezier(.62, .04, .24, 1)';
const root = document.documentElement;
const run = (el, frames, opts) => { const a = el.animate(frames, { fill: 'both', easing: EASE, ...opts }); return a.finished.catch(() => {}); };
const pause = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const tilt = 'rotateX(4deg) rotateY(-20deg)';
const between = (a, b) => a + Math.random() * (b - a);

// ---------- the book ----------
/** A little hardback standing at an angle, in any color, with any title. */
export function miniBook(title, colorId) {
  return h('div', { class: 'mini-book', vars: { ...clothVars(colorOf(colorId)), '--title-size': titleSize(title) }, 'aria-hidden': 'true' },
    h('i', { class: 'back' }), h('i', { class: 'pages' }), h('i', { class: 'ribbon-end' }), h('div', { class: 'front cloth' }, h('i', { class: 'rule' }), mark(), h('span', { class: 'foil' }, title), h('i')));
}

/** Swing the cover open. The page underneath is already there and can be tapped straight away. */
async function swing(el, ms) {
  const cover = el.querySelector('.hardcover');
  const page = el.querySelector('.leaf-turn');
  const shadow = h('i', { class: 'shadow' });
  cover.append(shadow);
  el.classList.add('going');
  el.style.setProperty('pointer-events', 'none');
  document.body.classList.add('arrive');
  setTimeout(() => document.body.classList.remove('arrive'), ms + 900);
  run(shadow, [{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease-in' });
  run(cover, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-97deg)' }], { duration: ms, easing: SWING });
  await run(page, [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-97deg)' }], { duration: ms, delay: ms * 0.13, easing: SWING });
  el.remove();
}

async function play(el, full) {
  let skip = false;
  const hurry = new Promise((ok) => { el.addEventListener('pointerdown', () => { skip = true; ok(); }, { once: true }); });
  const name = el.querySelector('.cover-name').getAnimations()[0];
  const stamped = full && name ? name.finished.catch(() => {}).then(() => pause(300)) : pause(240);
  // Never keep her waiting: if the phone is too busy to animate, go on without it.
  await Promise.race([stamped, hurry, pause(2600)]);
  if (!skip) await Promise.race([swing(el, full ? 980 : 640), hurry, pause(2000)]);
  if (skip) await Promise.race([run(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 180 }), pause(300)]);
  el.remove();
}

/** The cover is already on screen, drawn by index.html before anything else loaded. */
export function playOpening() {
  const el = document.getElementById('opening');
  if (!el) return;
  const kind = root.dataset.opening;
  if (kind === 'none' || !el.getAnimations) { el.remove(); return; }
  if (kind === 'full') try { localStorage.setItem('handed-down:opened', String(Date.now())); } catch { /* it just plays again next time */ }
  play(el, kind === 'full');
}

/** The first time a book becomes hers: her name goes on the cover, and it opens. */
export function openNewBook(title) {
  if (!scenesOn()) return;
  root.style.setProperty('--book-title', JSON.stringify(title));
  root.style.setProperty('--title-size', String(titleSize(title)));
  root.dataset.opening = 'full';
  const el = h('div', { id: 'opening', class: 'scene opening' }, h('div', { class: 'leaf-turn' }),
    h('div', { class: 'hardcover', 'aria-hidden': 'true' }, h('div', { class: 'board cloth' }, h('div', { class: 'frame' }), h('div', { class: 'stamp' }, mark(), h('p', { class: 'cover-name' })), h('i', { class: 'glint' }))));
  document.body.append(el);
  try { localStorage.setItem('handed-down:opened', String(Date.now())); } catch { /* fine */ }
  play(el, true);
}

// ---------- dinner's done ----------
/** Covers the screen, puts the next one in place behind it, then lifts away. */
export async function finishScene(r, then) {
  if (!scenesOn()) { then(); return; }
  const el = h('div', { class: 'scene finish endpaper', 'aria-hidden': 'true' }, h('div', { class: 'in' }, sparks(26, 120, 260), emblemFor(r.name, 'stamped'), h('p', { class: 'big foil' }, 'Nicely done'), h('p', { class: 'what' }, r.name)));
  document.body.append(el);
  const at = root.dataset.hand === 'left' ? '30% 88%' : '70% 88%';
  await Promise.race([run(el, [{ clipPath: `circle(0% at ${at})` }, { clipPath: `circle(125% at ${at})` }], { duration: 480, easing: 'cubic-bezier(.5, 0, .2, 1)' }), pause(700)]);
  then();
  await Promise.race([pause(1450), new Promise((ok) => { el.addEventListener('pointerdown', ok, { once: true }); })]);
  el.style.setProperty('pointer-events', 'none');
  await Promise.race([run(el, [{ transform: 'none' }, { transform: 'translateY(-100%)' }], { duration: 420, easing: 'cubic-bezier(.6, 0, .2, 1)' }), pause(700)]);
  el.remove();
}

// ---------- the present ----------
export const snow = () => h('div', { class: 'snow', 'aria-hidden': 'true' }, Array.from({ length: 26 }, () => h('i', { vars: { '--l': `${between(0, 100)}%`, '--w': `${between(1.5, 4.5)}px`, '--o': between(0.25, 0.8), '--t': `${between(9, 19)}s`, '--d': `${-between(0, 19)}s`, '--drift': `${between(-50, 50)}px` } })));

/** Bow, ribbon, paper, and then the book with her name on it. Resolves with where the book ended up, when it's all off or as soon as she taps again. */
export async function unwrap(stage, box, book) {
  if (!scenesOn()) return null;
  const q = (s) => box.querySelector(s);
  const all = [];
  const go = (el, frames, opts) => { const a = el.animate(frames, { fill: 'both', easing: EASE, ...opts }); all.push(a); return a.finished.catch(() => {}); };
  let skip;
  const skipped = new Promise((ok) => { skip = ok; });
  setTimeout(() => stage.addEventListener('pointerdown', skip, { once: true }), 350);
  box.getAnimations().forEach((a) => a.cancel());
  const middle = box.offsetTop + box.offsetHeight / 2;
  const burst = h('div', { class: 'burst' });
  stage.append(burst, book);
  const place = (el) => { el.style.setProperty('position', 'absolute'); el.style.setProperty('top', `${middle - el.offsetHeight / 2}px`); el.style.setProperty('left', `calc(50% - ${el.offsetWidth / 2}px)`); };
  place(burst);
  place(book);
  const show = async () => {
    go(book, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 });
    go(box, [{ transform: 'scale(1)' }, { transform: 'scale(.955)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
    go(q('.gift-tag'), [{ transform: 'translateX(-50%) rotate(-4deg)', opacity: 1 }, { transform: 'translate(-30%, 70vh) rotate(38deg)', opacity: 0.6 }], { duration: 760, delay: 180, easing: 'cubic-bezier(.5, 0, .9, .6)' });
    const bow = q('.bow');
    go(bow.querySelector('.loop-l'), [{ transform: 'none' }, { transform: 'scale(.12, .3)' }], { duration: 420, delay: 260 });
    go(bow.querySelector('.loop-r'), [{ transform: 'none' }, { transform: 'scale(.12, .3)' }], { duration: 420, delay: 260 });
    go(bow, [{ opacity: 1, transform: 'translate(-50%, -56%)' }, { opacity: 0, transform: 'translate(-50%, -20%) scale(.6)' }], { duration: 300, delay: 600 });
    go(q('.ribbon.t'), [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 100% 0)' }], { duration: 420, delay: 640 });
    go(q('.ribbon.b'), [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(100% 0 0 0)' }], { duration: 420, delay: 640 });
    go(q('.ribbon.w'), [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 100% 0 0)' }], { duration: 420, delay: 760 });
    await go(q('.ribbon.e'), [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 0 0 100%)' }], { duration: 420, delay: 760 });
    // The paper folds back.
    burst.append(...sparks(26, 130, 300));
    go(book, [{ opacity: 0, transform: `translateZ(-120px) scale(.72) ${tilt}` }, { opacity: 1, transform: `translateZ(0) scale(.84) ${tilt}`, offset: 0.35 }, { opacity: 1, transform: `scale(1) ${tilt}` }], { duration: 1150, delay: 60 });
    go(q('.wrap.l'), [{ transform: 'rotateY(0)', opacity: 1 }, { transform: 'rotateY(-128deg)', opacity: 1, offset: 0.7 }, { transform: 'rotateY(-150deg) translateX(-30vw)', opacity: 0 }], { duration: 950 });
    await go(q('.wrap.r'), [{ transform: 'rotateY(0)', opacity: 1 }, { transform: 'rotateY(128deg)', opacity: 1, offset: 0.7 }, { transform: 'rotateY(150deg) translateX(30vw)', opacity: 0 }], { duration: 950 });
    const glint = h('i', { class: 'glint' });
    book.querySelector('.front').append(glint);
    await go(glint, [{ transform: 'translateX(-70%)' }, { transform: 'translateX(70%)' }], { duration: 750 });
  };
  await Promise.race([show(), skipped, pause(5200)]);
  const q0 = book.getBoundingClientRect();
  all.forEach((a) => a.cancel());
  for (const k of ['position', 'top', 'left']) book.style.removeProperty(k);
  const g = book.querySelector('.glint');
  if (g) g.remove();
  return { x: q0.left + q0.width / 2, y: q0.top + q0.height / 2 };
}
/** The book moves up from where it was, and the note comes in under it. */
export function settleNote(from, book, note, extra) {
  if (!from || !scenesOn()) return;
  const to = book.getBoundingClientRect();
  run(book, [{ transform: `translate(${from.x - to.left - to.width / 2}px, ${from.y - to.top - to.height / 2}px) scale(1.6) ${tilt}` }, { transform: tilt }], { duration: 800, fill: 'none' });
  [...note.children, extra].forEach((el, i) => run(el, [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], { duration: 620, delay: 260 + i * 110, fill: 'backwards' }));
}

export const flipbook = () => h('div', { class: 'flipbook', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'), h('i'));

