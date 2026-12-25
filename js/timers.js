// Timers remember the clock time they end, not a countdown, so closing the app can't throw them off.
import { uid } from './util.js';

const KEY = 'handed-down:timers';
let timers = [];
const subs = new Set();
let ticker = null;
let audio = null;
let ringing = null;

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(timers)); } catch { /* full or blocked: they still run while the app is open */ } };
const tell = () => subs.forEach((fn) => fn(timers));
const find = (id) => timers.find((t) => t.id === id);
export const list = () => timers;
export const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const running = () => timers.filter((t) => t.state === 'running');
export const done = () => timers.filter((t) => t.state === 'done');

export function left(t, now = Date.now()) {
  if (t.state === 'paused') return t.left;
  if (t.state === 'done') return 0;
  return Math.max(0, t.endAt - now);
}
export function clock(ms) {
  const s = Math.ceil(ms / 1000);
  const hr = Math.floor(s / 3600);
  const min = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return hr ? `${hr}:${String(min).padStart(2, '0')}:${sec}` : `${min}:${sec}`;
}

export function start(name, seconds, recipeId = null) {
  unlockSound();
  const base = name.trim() || 'Timer';
  let label = base;
  for (let i = 2; timers.some((t) => t.name === label); i++) label = `${base} ${i}`;
  const t = { id: uid(), name: label, total: seconds * 1000, endAt: Date.now() + seconds * 1000, state: 'running', recipeId };
  timers.push(t);
  save();
  tick();
  run();
  return t;
}
export function pause(id) { const t = find(id); if (t && t.state === 'running') { t.left = left(t); t.state = 'paused'; save(); tell(); } }
export function resume(id) { const t = find(id); if (t && t.state === 'paused') { t.endAt = Date.now() + t.left; t.state = 'running'; save(); tell(); run(); } }
export function addTime(id, seconds) {
  const t = find(id);
  if (!t) return;
  if (t.state === 'done') Object.assign(t, { endAt: Date.now() + seconds * 1000, total: seconds * 1000, state: 'running' });
  else if (t.state === 'paused') t.left += seconds * 1000;
  else t.endAt += seconds * 1000;
  save(); hush(); tell(); run();
}
export function remove(id) { timers = timers.filter((t) => t.id !== id); save(); hush(); tell(); }

/** Undo a Remove. It ends when it always would have. */
export function putBack(t) { if (find(t.id)) return; timers.push(t); save(); tick(); run(); }

function tick() {
  const now = Date.now();
  let rang = false;
  for (const t of timers) if (t.state === 'running' && t.endAt <= now) { t.state = 'done'; rang = true; }
  if (rang) { save(); ring(); }
  tell();
  if (!running().length && !done().length) { clearInterval(ticker); ticker = null; }
}
function run() { if (!ticker) ticker = setInterval(tick, 250); }
const back = () => { tick(); if (done().length) ring(); };

/** Called when the app opens: pick up every timer exactly where the clock says it is. */
export function wake() {
  try { timers = JSON.parse(localStorage.getItem(KEY)) || []; } catch { timers = []; }
  back();
  if (timers.length) run();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') back(); });
window.addEventListener('pageshow', back);
document.addEventListener('resume', back);

// ---------- the alarm ----------
/** Phones only allow sound after a tap, so this runs whenever she starts a timer. */
export function unlockSound() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audio) {
      audio = new AC();
      const b = audio.createBufferSource();
      b.buffer = audio.createBuffer(1, 1, 22050);
      b.connect(audio.destination);
      b.start();
    }
    if (audio.state === 'running') rest(); else audio.resume().then(rest).catch(() => {});
  } catch { audio = null; }
}
// Let go of the speaker when nothing is ringing, so her music isn't interrupted.
function rest() { setTimeout(() => { if (!ringing && audio && audio.state === 'running') audio.suspend().catch(() => {}); }, 300); }

function chime(at) {
  [[784, 0], [988, 0.16], [1175, 0.32]].forEach(([freq, dt]) => {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = 'triangle';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at + dt);
    g.gain.exponentialRampToValueAtTime(0.9, at + dt + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dt + 0.5);
    o.connect(g);
    g.connect(audio.destination);
    o.start(at + dt);
    o.stop(at + dt + 0.55);
  });
}
function beep() {
  if (audio && audio.state === 'running') chime(audio.currentTime + 0.02);
  if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) try { navigator.vibrate([300, 150, 300]); } catch { /* not allowed yet */ }
}
async function openSpeaker() {
  // "playback" lets the alarm through even with the ring switch on silent (iPhone, iOS 16.4 and later).
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older phones */ }
  try { if (audio && audio.state !== 'running') await audio.resume(); } catch { /* silent until she taps */ }
}
async function ring() {
  if (ringing) return;
  ringing = setInterval(() => { if (done().length) beep(); else hush(); }, 1400);
  await openSpeaker();
  if (ringing) beep();
}
/** Stop the sound, unless another timer is still waiting to be answered. */
export function hush() {
  if (done().length) return;
  clearInterval(ringing);
  ringing = null;
  if (navigator.vibrate) try { navigator.vibrate(0); } catch { /* fine */ }
  try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { /* older phones */ }
  rest();
}
export async function testSound() {
  unlockSound();
  await openSpeaker();
  if (!audio || audio.state !== 'running') return false;
  beep();
  setTimeout(hush, 1400);
  return true;
}
/** If the app was reopened after a timer ended, the first tap anywhere lets the alarm be heard. */
document.addEventListener('pointerup', () => { if (ringing) { unlockSound(); openSpeaker(); } }, true);
export const soundState = () => ({ ringing: !!ringing, audio: audio ? audio.state : 'none' });

// ---------- keep the screen awake ----------
let lock = null;
let wanted = false;
let asking = null;
export async function keepAwake(on) {
  wanted = on;
  if (!on) { if (lock) { const l = lock; lock = null; await l.release().catch(() => {}); } return false; }
  if (lock) return true;
  if (!navigator.wakeLock || document.visibilityState !== 'visible') return false;
  asking = asking || navigator.wakeLock.request('screen').then((l) => {
    if (!wanted) { l.release().catch(() => {}); return false; }
    lock = l;
    l.addEventListener('release', () => { if (lock === l) lock = null; });
    return true;
  }).catch(() => false).finally(() => { asking = null; });
  return asking;
}
export const isAwake = () => !!lock;
document.addEventListener('visibilitychange', () => { if (wanted && document.visibilityState === 'visible') keepAwake(true); });
// If the phone said no on its own, a tap is allowed to ask again.
document.addEventListener('pointerup', () => { if (wanted && !lock) keepAwake(true); }, true);
