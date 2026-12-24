// Pictures: shrink them before saving, and hand them out for display.
import * as db from './db.js';
import { crc32 } from './zip.js';
import { h, uid } from './util.js';

const FULL = 1400; // plenty for a phone screen and a half-page print
const CARD = 1900; // handwriting needs more detail
const THUMB = 320;

function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  return new Promise((ok, no) => {
    img.onload = () => ok({ img, done: () => URL.revokeObjectURL(url) });
    img.onerror = () => { URL.revokeObjectURL(url); no(new Error('That picture could not be opened.')); };
    img.src = url;
  });
}

async function shrink(img, max, quality) {
  const w0 = img.naturalWidth;
  const h0 = img.naturalHeight;
  if (!w0 || !h0) throw new Error('That picture could not be opened.');
  const k = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * k));
  c.height = Math.max(1, Math.round(h0 * k));
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', quality));
  const size = { w: c.width, h: c.height };
  c.width = c.height = 0; // iPhones are slow to give canvas memory back
  if (!blob) throw new Error('That picture could not be saved.');
  return { ...size, buf: await blob.arrayBuffer() };
}

/** Shrink and save one picture. Location and other hidden details are dropped along the way. */
export async function addPhoto(file, kind = 'photo') {
  const { img, done } = await loadImage(file);
  try {
    const full = await shrink(img, kind === 'card' ? CARD : FULL, kind === 'card' ? 0.82 : 0.8);
    const small = await shrink(img, THUMB, 0.74);
    const rec = { id: uid(), w: full.w, h: full.h, buf: full.buf, thumb: small.buf, sig: signature(full.buf) };
    await db.put('photos', rec);
    return { id: rec.id, w: rec.w, h: rec.h, sig: rec.sig };
  } finally { done(); }
}

export const signature = (buf) => `${buf.byteLength.toString(36)}-${crc32(new Uint8Array(buf)).toString(36)}`;
export const isJpeg = (buf) => { const b = new Uint8Array(buf, 0, Math.min(3, buf.byteLength)); return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff; };

/** A picture that arrived in a file: check it really is one, and make its thumbnail. */
export async function rebuildPhoto(id, buf) {
  const { img, done } = await loadImage(new Blob([buf], { type: 'image/jpeg' }));
  try {
    let full = { w: img.naturalWidth, h: img.naturalHeight, buf };
    if (!isJpeg(buf) || Math.max(full.w, full.h) > CARD + 100) full = await shrink(img, CARD, 0.82);
    const small = await shrink(img, THUMB, 0.74);
    return { id, w: full.w, h: full.h, buf: full.buf, thumb: small.buf, sig: signature(full.buf) };
  } finally { done(); }
}

const cache = new Map();
async function urlFor(id, small) {
  const key = `${id}${small ? ':s' : ''}`;
  if (cache.has(key)) { const v = cache.get(key); cache.delete(key); cache.set(key, v); return v; }
  const rec = await db.get('photos', id);
  if (!rec) return null;
  const url = URL.createObjectURL(new Blob([small && rec.thumb ? rec.thumb : rec.buf], { type: 'image/jpeg' }));
  cache.set(key, url);
  if (cache.size > 160) { const [k, v] = cache.entries().next().value; cache.delete(k); URL.revokeObjectURL(v); }
  return url;
}

export function picture(photo, { small = false, alt = '', cls = '' } = {}) {
  const img = h('img', { class: cls, alt, decoding: 'async', width: photo.w, height: photo.h, draggable: 'false' });
  urlFor(photo.id, small).then((u) => { if (u) img.src = u; else img.classList.add('gone'); }).catch(() => img.classList.add('gone'));
  return img;
}

/** For the big tiles: starts with the little copy and swaps in the full photo only while it's on screen, so a long book stays quick. */
const watched = new WeakMap();
const seen = 'IntersectionObserver' in window ? new IntersectionObserver((all) => {
  for (const { target, isIntersecting } of all) {
    const photo = watched.get(target);
    if (!target.isConnected) { seen.unobserve(target); continue; }
    urlFor(photo.id, !isIntersecting).then((u) => { if (u && target.src !== u) target.src = u; }).catch(() => {});
  }
}, { rootMargin: '160px' }) : null;
export function sharpPicture(photo, opts = {}) {
  const img = picture(photo, { ...opts, small: true });
  if (seen) { watched.set(img, photo); requestAnimationFrame(() => seen.observe(img)); }
  return img;
}
export const forgetUrls = () => { for (const u of cache.values()) URL.revokeObjectURL(u); cache.clear(); };
