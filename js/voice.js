// The story behind a recipe: written down, and told out loud.
import * as db from './db.js';
import { signature } from './photos.js';
import { saveRecipe, state } from './store.js';
import { autoGrow, back, backButton, bottomBar, button, filePicker, iconButton, sayError, sheet, toast } from './ui.js';
import { fill, h, icon, sayBytes, uid } from './util.js';

export const SOUNDS = { 'audio/mp4': 'm4a', 'audio/webm': 'webm', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/aac': 'aac', 'audio/ogg': 'ogg' };
export const MAX_SOUND = 25e6;
const LONGEST = 600; // seconds
const SAME = { 'audio/x-m4a': 'audio/mp4', 'audio/m4a': 'audio/mp4', 'audio/x-wav': 'audio/wav', 'audio/wave': 'audio/wav', 'audio/vnd.wave': 'audio/wav', 'audio/mp3': 'audio/mpeg', 'video/mp4': 'audio/mp4', 'audio/aacp': 'audio/aac', 'audio/x-aac': 'audio/aac', 'video/webm': 'audio/webm' };
export function soundType(type, name = '') {
  const t = String(type || '').split(';')[0].trim().toLowerCase();
  if (SOUNDS[SAME[t] || t]) return SAME[t] || t;
  const ext = (name.match(/\.(\w+)$/) || [])[1];
  return Object.keys(SOUNDS).find((k) => SOUNDS[k] === String(ext).toLowerCase()) || null;
}
export const sayLength = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** Save one recording on this phone. */
export async function addSound(blob, { type, secs, who }) {
  const buf = await blob.arrayBuffer();
  const rec = { id: uid(), buf, type, sound: true, secs, sig: signature(buf) };
  await db.put('photos', rec);
  return { id: rec.id, type, secs, who, sig: rec.sig };
}

const urls = new Map();
export function player(v) {
  const audio = h('audio', { controls: true, preload: 'metadata', 'aria-label': `${v.who || 'Someone'} telling the story` });
  const missing = h('p', { class: 'quiet', hidden: true }, 'This recording can’t be played on this phone.');
  audio.addEventListener('error', () => { audio.hidden = true; missing.hidden = false; });
  if (urls.has(v.id)) audio.src = urls.get(v.id);
  else db.get('photos', v.id).then((rec) => {
    if (!rec) { audio.hidden = true; missing.hidden = false; return; }
    urls.set(v.id, URL.createObjectURL(new Blob([rec.buf], { type: v.type })));
    audio.src = urls.get(v.id);
  }).catch(() => { audio.hidden = true; missing.hidden = false; });
  return h('div', { class: 'voice' }, h('p', null, icon('mic'), h('b', null, v.who ? `${v.who} tells it` : 'Hear it told'), v.secs ? h('span', { class: 'quiet' }, sayLength(v.secs)) : null), audio, missing);
}

const lengthOf = (blob) => new Promise((ok) => {
  const a = new Audio();
  const url = URL.createObjectURL(blob);
  const done = (v) => { URL.revokeObjectURL(url); ok(v); };
  a.preload = 'metadata';
  a.onloadedmetadata = () => done(isFinite(a.duration) ? Math.round(a.duration) : 0);
  a.onerror = () => done(-1);
  a.src = url;
});

function recordSheet(recipe, onkeep) {
  let rec = null;
  let stream = null;
  let tick = null;
  let wrong = false;
  const area = h('div', { class: 'stack recorder' });
  const who = h('input', { class: 'field', 'aria-label': 'Who is telling it', placeholder: 'Who’s telling it?', maxlength: '40', autocapitalize: 'words', value: state.profile ? state.profile.name : '' });
  const pick = filePicker({ accept: 'audio/*,.m4a,.mp3,.wav', id: 'pick-sound', onpick: async ([f]) => {
    const type = soundType(f.type, f.name);
    if (!type || f.size > MAX_SOUND) { sayError(new Error(type ? `It’s ${sayBytes(f.size)}. Recordings can be up to ${sayBytes(MAX_SOUND)}.` : 'Choose a sound recording, like one from Voice Memos.'), 'That recording wasn’t added'); return; }
    const secs = await lengthOf(new Blob([await f.arrayBuffer()], { type }));
    if (secs < 0) { sayError(new Error('This phone can’t play that kind of recording.'), 'That recording wasn’t added'); return; }
    review(f, type, secs);
  } });
  const letGo = () => { clearInterval(tick); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { /* older phones */ } };
  const files = () => button('Use a recording I already have', () => pick.click(), { cls: 'wide', ic: 'file' });

  const start = async () => {
    try {
      // An alarm that rang earlier leaves the phone set to play sound only, which blocks the microphone.
      if (navigator.audioSession) navigator.audioSession.type = 'play-and-record';
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find((m) => MediaRecorder.isTypeSupported(m));
      rec = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 64000 });
    } catch (e) {
      console.warn(e);
      wrong = true;
      letGo();
      idle();
      return;
    }
    const bits = [];
    const began = Date.now();
    const mine = rec;
    mine.ondataavailable = (e) => { if (e.data && e.data.size) bits.push(e.data); };
    mine.onstop = () => {
      const secs = Math.max(1, Math.round((Date.now() - began) / 1000));
      const type = soundType(mine.mimeType || (bits[0] && bits[0].type)) || 'audio/mp4';
      letGo();
      if (!s.el.open) return;
      if (!bits.length) { wrong = true; idle(); return; }
      review(new Blob(bits, { type }), type, secs);
    };
    mine.start(1000);
    const time = h('b', { class: 'rec-time', role: 'timer' }, '0:00');
    fill(area, h('p', { class: 'rec-on' }, h('i'), 'Recording'), time, button('Stop', () => { if (mine.state !== 'inactive') mine.stop(); }, { cls: 'primary wide tall-btn' }));
    tick = setInterval(() => { const secs = Math.round((Date.now() - began) / 1000); time.textContent = sayLength(secs); if (secs >= LONGEST && mine.state !== 'inactive') mine.stop(); }, 300);
  };
  function idle() {
    const can = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
    fill(area, wrong || !can ? h('p', { class: 'warn' }, 'The microphone didn’t start. Record it in your phone’s Voice Memos app instead, choose Share, then Save to Files, and pick that file here.') : h('p', null, 'Who first made it? When do you have it? What’s the trick to it?'),
      can ? button(wrong ? 'Try the microphone again' : 'Start recording', start, { cls: `${wrong ? '' : 'primary '}wide tall-btn`, ic: 'mic' }) : null, files());
  }
  function review(blob, type, secs) {
    const url = URL.createObjectURL(blob);
    const keep = button('Keep it', async () => {
      keep.disabled = true;
      try { await onkeep(await addSound(blob, { type, secs, who: who.value.trim() })); s.close(); toast('Recording saved'); } catch (e) { keep.disabled = false; sayError(e, 'The recording wasn’t saved'); }
    }, { cls: 'primary wide' });
    fill(area, h('audio', { controls: true, src: url, 'aria-label': 'Listen to it' }), who, keep, button('Do it over', () => { URL.revokeObjectURL(url); wrong = false; idle(); }, { cls: 'wide' }));
  }
  const s = sheet(`Tell the story of ${recipe.name}`, [area, pick], { closeLabel: 'Cancel', onclose: () => { if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); } letGo(); } });
  idle();
}

/** Shown on the recipe page. */
export function storyPart(r) {
  if (!r.story && !(r.voices || []).length) return null;
  return [h('h2', null, 'The story'), r.story ? h('p', { class: 'story' }, r.story) : null, (r.voices || []).map(player)];
}

export function storyScreen(id) {
  const r = state.recipes.get(id);
  if (!r) return { main: [h('p', { class: 'empty' }, 'That recipe isn’t in your book any more.')], dock: bottomBar(backButton()) };
  let text = r.story || '';
  let saved = text;
  const box = autoGrow(h('textarea', { class: 'field story-box', rows: '6', id: 'story', 'aria-label': 'The story', placeholder: 'My mother made this every Sunday…', value: text, oninput: () => { text = box.value; } }));
  const keep = async () => { if (text.trim() !== saved.trim()) { r.story = text.trim(); saved = text; await saveRecipe(r); } };
  // Phones can close the app without warning once it's out of sight.
  const hide = () => { if (document.visibilityState === 'hidden') keep().catch(() => {}); };
  document.addEventListener('visibilitychange', hide);
  const list = h('div', { class: 'stack' });
  const draw = () => fill(list, (r.voices || []).map((v) => h('div', { class: 'voice-row' }, player(v), iconButton('Remove this recording', 'trash', async () => {
    r.voices = r.voices.filter((x) => x.id !== v.id);
    try { await saveRecipe(r); draw(); toast('Recording removed', { action: 'Undo', ms: 7000, onclick: async () => { r.voices.push(v); await saveRecipe(r); draw(); } }); } catch (e) { sayError(e); }
  }))), button((r.voices || []).length ? 'Add another recording' : 'Record someone telling it', () => recordSheet(r, async (v) => { r.voices = [...(r.voices || []), v]; await saveRecipe(r); draw(); }), { cls: 'wide', ic: 'mic' }));
  draw();
  return {
    cls: 'form-screen',
    main: [h('h1', null, 'The story behind it'), h('p', { class: 'quiet' }, r.name), box, list, h('p', { class: 'quiet' }, 'The words are printed in the PDF cookbook. Recordings stay in the app, in backups, and in recipes you share.')],
    dock: bottomBar(backButton(`recipe/${id}`), button('Save', async () => { try { await keep(); back(`recipe/${id}`); toast('Saved'); } catch (e) { sayError(e, 'It wasn’t saved'); } }, { cls: 'primary grow' })),
    leave: () => { document.removeEventListener('visibilitychange', hide); keep().catch(() => {}); },
  };
}
