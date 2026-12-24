// The keepsake: builds a real PDF cookbook on the phone, with a cover, contents and photos.
import * as db from './db.js';
import { isHeading, scaleLine } from './amounts.js';
import { MARK } from './emblems.js';
import { bookRecipes, factsOf } from './share.js';
import { byName, colorOf, cooksOf, lovedBy, state } from './store.js';
import { plural, safeFileName, sayDate } from './util.js';

// ---------- fonts: Times, which every PDF reader already has ----------
const nums = (s) => s.split(' ').map(Number);
const WIDTH = {
  R: nums('250 333 408 500 500 833 778 180 333 333 500 564 250 333 250 278 500 500 500 500 500 500 500 500 500 500 278 278 564 564 564 444 921 722 667 667 722 611 556 722 722 333 389 722 611 889 722 722 556 722 667 556 611 722 722 944 722 722 611 333 278 333 469 500 333 444 500 444 500 444 333 500 500 278 278 500 278 778 500 500 500 500 333 389 278 500 500 722 500 500 444 480 200 480 541 0 500 0 333 500 444 1000 500 500 333 1000 556 333 889 0 611 0 0 333 333 444 444 350 500 1000 333 980 389 333 722 0 444 722 250 333 500 500 500 500 200 500 333 760 276 500 564 0 760 500 400 549 300 300 333 576 453 333 333 300 310 500 750 750 750 444 722 722 722 722 722 722 889 667 611 611 611 611 333 333 333 333 722 722 722 722 722 722 722 564 722 722 722 722 722 722 556 500 444 444 444 444 444 444 667 444 444 444 444 444 278 278 278 278 500 500 500 500 500 500 500 549 500 500 500 500 500 500 500 500'),
  B: nums('250 333 555 500 500 1000 833 278 333 333 500 570 250 333 250 278 500 500 500 500 500 500 500 500 500 500 333 333 570 570 570 500 930 722 667 722 722 667 611 778 778 389 500 778 667 944 722 778 611 778 722 556 667 722 722 1000 722 722 667 333 278 333 581 500 333 500 556 444 556 444 333 500 556 278 333 556 278 833 556 500 556 556 444 389 333 556 500 722 500 500 444 394 220 394 520 0 500 0 333 500 500 1000 500 500 333 1000 556 333 1000 0 667 0 0 333 333 500 500 350 500 1000 333 1000 389 333 722 0 444 722 250 333 500 500 500 500 220 500 333 747 300 500 570 0 747 500 400 549 300 300 333 576 540 333 333 300 330 500 750 750 750 500 722 722 722 722 722 722 1000 722 667 667 667 667 389 389 389 389 722 722 778 778 778 778 778 570 778 722 722 722 722 722 611 556 500 500 500 500 500 500 722 444 444 444 444 444 278 278 278 278 500 556 500 500 500 500 500 549 500 556 556 556 556 500 556 500'),
  I: nums('250 333 420 500 500 833 778 214 333 333 500 675 250 333 250 278 500 500 500 500 500 500 500 500 500 500 333 333 675 675 675 500 920 611 611 667 722 611 611 722 722 333 444 667 556 833 667 722 611 722 611 500 556 722 611 833 611 556 556 389 278 389 422 500 333 500 500 444 500 444 278 500 500 278 278 444 278 722 500 500 500 500 389 389 278 500 444 667 444 444 389 400 275 400 541 0 500 0 333 500 556 889 500 500 333 1000 500 333 944 0 556 0 0 333 333 556 556 350 500 889 333 980 389 333 667 0 389 556 250 389 500 500 500 500 275 500 333 760 276 500 675 0 760 500 400 549 300 300 333 576 523 250 333 300 310 500 750 750 750 500 611 611 611 611 611 611 889 667 611 611 611 611 333 333 333 333 722 667 722 722 722 722 722 675 722 722 722 722 722 556 611 500 500 500 500 500 500 500 667 444 444 444 444 444 278 278 278 278 500 500 500 500 500 500 500 549 500 500 500 500 500 444 500 444'),
};
const HIGH = [0x20ac, 0, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152, 0, 0x17d, 0, 0, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122, 0x161, 0x203a, 0x153, 0, 0x17e, 0x178];
const toByte = new Map(HIGH.map((u, i) => [u, i + 128]).filter(([u]) => u));

/** Letters the standard fonts have, as bytes. Null when the text needs something they lack. */
function encode(s) {
  const out = [];
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) out.push(c);
    else if (toByte.has(c)) out.push(toByte.get(c));
    else return null;
  }
  return out;
}
const canvas = () => document.createElement('canvas');
const cssFont = (font, px) => `${font === 'I' ? 'italic ' : ''}${font === 'B' ? 'bold ' : ''}${px}px "Times New Roman", Times, serif`;
let ruler = null;
export function measure(s, font, size) {
  const b = encode(s);
  if (b) return (b.reduce((t, c) => t + WIDTH[font][c - 32], 0) * size) / 1000;
  ruler = ruler || canvas().getContext('2d');
  ruler.font = cssFont(font, 100);
  return (ruler.measureText(s).width * size) / 100;
}
const tidy = (s) => String(s).normalize('NFC').replace(/[\t\u2028\u2029]/g, ' ').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\ufeff]/g, '');

/** Wrap mixed bold and plain text. Returns lines of placed pieces. */
function wrap(runs, size, width) {
  const lines = [[]];
  let x = 0;
  const newLine = () => { lines.push([]); x = 0; };
  for (const { t, f } of runs) {
    for (const [i, para] of tidy(t).split('\n').entries()) {
      if (i) newLine();
      for (const word of para.match(/\s+|[^\s]+/g) || []) {
        const blank = !word.trim();
        if (blank && !lines[lines.length - 1].length) continue;
        let w = measure(word, f, size);
        if (!blank && x + w > width && lines[lines.length - 1].length) newLine();
        if (!blank && w > width) {
          let bit = '';
          for (const ch of word) {
            if (measure(bit + ch, f, size) > width && bit) { lines[lines.length - 1].push({ t: bit, f, x }); newLine(); bit = ''; }
            bit += ch;
          }
          w = measure(bit, f, size);
          lines[lines.length - 1].push({ t: bit, f, x });
          x += w;
          continue;
        }
        const line = lines[lines.length - 1];
        const last = line[line.length - 1];
        if (last && last.f === f) last.t += word; else line.push({ t: word, f, x });
        x += w;
      }
    }
  }
  for (const line of lines) if (line.length) line[line.length - 1].t = line[line.length - 1].t.replace(/\s+$/, '');
  while (lines.length > 1 && !lines[lines.length - 1].length) lines.pop();
  return lines;
}
const lineWidth = (line, size) => (line.length ? line[line.length - 1].x + measure(line[line.length - 1].t, line[line.length - 1].f, size) : 0);

// ---------- pages ----------
const us = () => { try { return /-(US|CA|MX|PH|CL|CO|VE)\b/i.test(navigator.language) || !/-/.test(navigator.language); } catch { return true; } };
let W = 612;
let H = 792;
const M = 54;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const mix = (c, k) => c.map((v) => v + (1 - v) * k);
const n = (v) => String(Math.round(v * 100) / 100);
const INK = rgb('#2b211b');
const SOFT = rgb('#6b5d52');

class Page {
  constructor() { this.ops = []; this.images = new Set(); this.links = []; }
  fill(c) { this.ops.push(`${c.map(n).join(' ')} rg`); return this; }
  rect(x, y, w, h, c) { this.fill(c); this.ops.push(`${n(x)} ${n(H - y - h)} ${n(w)} ${n(h)} re f`); }
  frame(x, y, w, h, c, t = 1) { this.ops.push(`${c.map(n).join(' ')} RG ${n(t)} w ${n(x)} ${n(H - y - h)} ${n(w)} ${n(h)} re S`); }
  line(x1, y, x2, c, t = 0.7) { this.ops.push(`${c.map(n).join(' ')} RG ${n(t)} w ${n(x1)} ${n(H - y)} m ${n(x2)} ${n(H - y)} l S`); }
  star(cx, cy, r, c, on) {
    const pts = [...Array(10)].map((_, i) => { const a = (Math.PI / 5) * i - Math.PI / 2; const q = i % 2 ? r * 0.42 : r; return `${n(cx + q * Math.cos(a))} ${n(H - (cy + q * Math.sin(a)))} ${i ? 'l' : 'm'}`; });
    this.ops.push(`${c.map(n).join(' ')} ${on ? 'rg' : 'RG'} 0.6 w ${pts.join(' ')} h ${on ? 'f' : 'S'}`);
  }
  /** The band of cover color along the top of every page. */
  band(color, dark) { this.rect(0, 0, W, 8, color); this.rect(0, 8, W, 1.2, mix(dark, 0.55)); }
}

class Book {
  constructor() { this.images = new Map(); this.drawn = 0; }

  text(page, s, x, y, font, size, color = INK, paper = [1, 1, 1]) {
    s = tidy(s);
    if (!s) return;
    const b = encode(s);
    if (b) {
      const hex = b.map((c) => c.toString(16).padStart(2, '0')).join('');
      page.ops.push(`BT ${color.map(n).join(' ')} rg /${font} ${n(size)} Tf ${n(x)} ${n(H - y)} Td <${hex}> Tj ET`);
      return;
    }
    // Letters outside the standard fonts are drawn as a sharp little picture instead of being lost.
    const k = 5;
    const c = canvas();
    const w = measure(s, font, size) + size * 0.3;
    c.width = Math.ceil(w * k);
    c.height = Math.ceil(size * 1.5 * k);
    const g = c.getContext('2d');
    const css = (v) => `rgb(${v.map((q) => Math.round(q * 255)).join(',')})`;
    g.fillStyle = css(paper);
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = css(color);
    g.font = cssFont(font, size * k);
    g.fillText(s, 0, size * 1.1 * k);
    const bin = atob(c.toDataURL('image/jpeg', 0.92).split(',')[1]);
    const id = `drawn${++this.drawn}`;
    this.images.set(id, { w: c.width, h: c.height, data: Uint8Array.from(bin, (q) => q.charCodeAt(0)), gray: false });
    this.place(page, id, x, y - size * 1.1, c.width / k, c.height / k);
  }
  centered(page, s, y, font, size, color, paper) { this.text(page, s, (W - measure(tidy(s), font, size)) / 2, y, font, size, color, paper); }
  lineOf(page, line, x, y, size, color) { for (const p of line) this.text(page, p.t, x + p.x, y, p.f, size, color); }

  async image(photo) {
    if (this.images.has(photo.id)) return this.images.get(photo.id);
    const rec = await db.get('photos', photo.id);
    if (!rec) return null;
    const b = new Uint8Array(rec.buf);
    let info = null;
    for (let i = 2; i + 9 < b.length;) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) { info = { h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8], gray: b[i + 9] === 1, ok: b[i + 9] === 1 || b[i + 9] === 3 }; break; }
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
    if (!info || !info.ok) return null;
    const img = { ...info, data: new Blob([b]), size: b.length };
    this.images.set(photo.id, img);
    return img;
  }
  place(page, id, x, y, w, h) { page.images.add(id); page.ops.push(`q ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(H - y - h)} cm /${safe(id)} Do Q`); }
  /** Fill the box, trimming the edges evenly. */
  cover(page, id, img, x, y, w, h) {
    const k = Math.max(w / img.w, h / img.h);
    const dw = img.w * k;
    const dh = img.h * k;
    page.images.add(id);
    page.ops.push(`q ${n(x)} ${n(H - y - h)} ${n(w)} ${n(h)} re W n ${n(dw)} 0 0 ${n(dh)} ${n(x - (dw - w) / 2)} ${n(H - y - h - (dh - h) / 2)} cm /${safe(id)} Do Q`);
  }
}
const safe = (id) => `Im${id.replace(/[^\w]/g, '')}`;

// ---------- laying out the book ----------
export async function makeCookbook({ withCooks = true, onProgress = () => {} } = {}) {
  [W, H] = us() ? [612, 792] : [595, 842];
  const book = new Book();
  const me = state.profile || {};
  const color = rgb(colorOf(me.color).hex);
  const dark = rgb(colorOf(me.color).dark);
  const title = (me.title || '').trim() || `${me.name || 'Our'}${me.name ? '’s' : ''} Cookbook`;

  // Each recipe appears once, under the first of its groups.
  const recipes = bookRecipes();
  const sections = [];
  const placed = new Set();
  for (const g of state.groups) {
    const inIt = recipes.filter((r) => !placed.has(r.id) && r.groups.includes(g.id)).sort(byName);
    inIt.forEach((r) => placed.add(r.id));
    if (inIt.length) sections.push({ name: g.name, recipes: inIt });
  }
  const rest = recipes.filter((r) => !placed.has(r.id)).sort(byName);
  if (rest.length) sections.push({ name: sections.length ? 'More recipes' : 'Recipes', recipes: rest });

  const cover = new Page();
  await drawCover(book, cover, { title, me, count: recipes.length });

  const body = [];
  const marks = [];
  let doneCount = 0;
  for (const s of sections) {
    for (const r of s.recipes) {
      marks.push({ r, section: s.name, at: body.length });
      const pages = await drawRecipe(book, r, s.name, { color, dark, withCooks });
      body.push(...pages);
      onProgress(++doneCount / recipes.length);
      await new Promise((ok) => { setTimeout(ok); }); // let the screen breathe
    }
  }

  const contents = drawContents(book, sections, marks, { color, dark });
  const first = 1 + contents.pages.length;
  for (const link of contents.links) {
    const num = String(first + link.mark.at + 1);
    const wNum = measure(num, 'R', 12.5);
    const x2 = W - M;
    book.text(link.page, num, x2 - wNum, link.y, 'R', 12.5);
    let dots = '';
    const room = x2 - wNum - 8 - link.x2 - 6;
    while (measure(`${dots} .`, 'R', 12.5) < room) dots += ' .';
    book.text(link.page, dots, x2 - wNum - 8 - measure(dots, 'R', 12.5), link.y, 'R', 12.5, mix(SOFT, 0.45));
    link.page.links.push({ x: M, y: link.y - 13, w: x2 - M, h: 18, to: first + link.mark.at });
  }
  const pages = [cover, ...contents.pages, ...body];
  pages.forEach((p, i) => {
    if (!i) return;
    book.text(p, String(i + 1), W / 2 - measure(String(i + 1), 'R', 10.5) / 2, H - 28, 'R', 10.5, SOFT);
  });
  const blob = write(book, pages, { title, marks: marks.map((m) => ({ title: m.r.name, section: m.section, page: first + m.at })) });
  return { file: new File([blob], `${safeFileName(title)}.pdf`, { type: 'application/pdf' }), pages: pages.length, recipes: recipes.length };
}

/** The cover as one picture: book cloth, the spine, a foil frame and the spoon. */
async function clothCover(color, markAt) {
  const k = 2;
  const c = canvas();
  c.width = W * k;
  c.height = H * k;
  const g = c.getContext('2d');
  g.scale(k, k);
  g.fillStyle = color.cloth;
  g.fillRect(0, 0, W, H);
  try {
    const weave = new Image();
    weave.src = 'css/cloth.png';
    await weave.decode();
    const tile = 168;
    for (let x = 0; x < W; x += tile) for (let y = 0; y < H; y += tile) g.drawImage(weave, x, y, tile, tile);
  } catch { /* a plain cover is fine too */ }
  const wash = (x0, y0, x1, y1, stops, x, w) => {
    const l = g.createLinearGradient(x0, y0, x1, y1);
    for (const [at, v] of stops) l.addColorStop(at, v);
    g.fillStyle = l;
    g.fillRect(x, 0, w, H);
  };
  wash(0, 0, W, H, [[0, 'rgba(255,255,255,.13)'], [0.45, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.22)']], 0, W);
  wash(0, 0, 44, 0, [[0, 'rgba(0,0,0,.3)'], [0.3, 'rgba(255,255,255,.09)'], [0.62, 'rgba(0,0,0,.08)'], [0.8, 'rgba(0,0,0,.4)'], [0.9, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']], 0, 44);
  const [light, mid, deep] = color.foil;
  const foil = (x0, y0, x1, y1) => {
    const l = g.createLinearGradient(x0, y0, x1, y1);
    for (const [at, v] of [[0, mid], [0.32, light], [0.55, mid], [0.82, deep], [1, mid]]) l.addColorStop(at, v);
    return l;
  };
  g.strokeStyle = foil(60, 28, W - 28, H - 28);
  g.lineWidth = 1.8;
  g.strokeRect(68, 32, W - 100, H - 64);
  g.lineWidth = 0.7;
  g.strokeRect(74, 38, W - 112, H - 76);
  if (markAt) {
    const [x, y, h] = markAt;
    const z = h / 192;
    g.translate(x - 48 * z, y);
    g.scale(z, z);
    g.fillStyle = foil(0, 0, 96, 192);
    g.fill(new Path2D(`${MARK.spoon}${MARK.heart}`), 'evenodd');
  }
  const bin = atob(c.toDataURL('image/jpeg', 0.86).split(',')[1]);
  return { w: c.width, h: c.height, data: Uint8Array.from(bin, (q) => q.charCodeAt(0)), gray: false };
}

async function drawCover(book, page, { title, me, count }) {
  const color = colorOf(me.color);
  const foil = rgb(color.foil[0]);
  const pale = rgb(color.foil[1]);
  const cloth = rgb(color.cloth);
  const mid = (W + 36) / 2;
  const room = W - 190;
  const at = (s, y, f, size, c) => book.text(page, s, mid - measure(tidy(s), f, size) / 2, y, f, size, c, cloth);
  const img = me.cover ? await book.image(me.cover) : null;
  let size = 46;
  let lines = wrap([{ t: title, f: 'B' }], size, room);
  while (lines.length > 3 && size > 24) { size -= 3; lines = wrap([{ t: title, f: 'B' }], size, room); }
  const words = me.dedication ? wrap([{ t: me.dedication, f: 'I' }], 15.5, room - 30).slice(0, 5) : [];
  const wordsH = lines.length * size * 1.16 + (me.title && me.name ? 28 : 0) + (words.length ? 26 + words.length * 21 : 0);
  // The picture or the spoon, then the words, sit together a little above the middle.
  const box = 270;
  const k = img ? Math.min(room / img.w, box / img.h) : 0;
  const artH = img ? img.h * k + 16 : 150;
  const gap = img ? 26 : 34;
  const top = Math.max(66, (H - 60 - artH - gap - wordsH) * 0.44);
  book.images.set('cover-cloth', await clothCover(color, img ? null : [mid, top, artH]));
  book.place(page, 'cover-cloth', 0, 0, W, H);
  if (img) {
    const w = img.w * k;
    const h = img.h * k;
    page.rect(mid - w / 2 - 8, top, w + 16, h + 16, [1, 1, 1]);
    book.place(page, me.cover.id, mid - w / 2, top + 8, w, h);
    page.frame(mid - w / 2 - 12, top - 4, w + 24, h + 24, pale, 0.8);
  }
  let y = top + artH + gap + size * 0.8;
  for (const l of lines) { at(l.map((p) => p.t).join(''), y, 'B', size, foil); y += size * 1.16; }
  if (me.title && me.name) { at(`Recipes kept by ${me.name}`, y - 6, 'I', 16, pale); y += 28; }
  if (words.length) {
    page.line(mid - 22, y - 8, mid + 22, pale, 0.8);
    y += 18;
    for (const l of words) { at(l.map((p) => p.t).join(''), y, 'I', 15.5, foil); y += 21; }
  }
  at(`${plural(count, 'recipe')}, ${new Date().getFullYear()}`, H - 60, 'I', 14, pale);
}

function drawContents(book, sections, marks, { color, dark }) {
  const pages = [];
  const links = [];
  let page;
  let y;
  const fresh = () => { page = new Page(); page.band(color, dark); pages.push(page); y = 78; };
  fresh();
  book.text(page, 'Contents', M, y, 'B', 30, dark);
  y += 40;
  for (const s of sections) {
    if (y > H - 130) fresh();
    book.text(page, s.name, M, y, 'I', 17, dark);
    page.line(M, y + 7, W - M, mix(color, 0.5));
    y += 28;
    for (const r of s.recipes) {
      if (y > H - 70) fresh();
      const lines = wrap([{ t: r.name, f: 'R' }], 12.5, W - 2 * M - 70);
      lines.forEach((l, i) => { book.lineOf(page, l, M + 8, y, 12.5); if (i < lines.length - 1) y += 16; });
      links.push({ page, y, x2: M + 8 + lineWidth(lines[lines.length - 1], 12.5), mark: marks.find((m) => m.r === r) });
      y += 20;
    }
    y += 14;
  }
  return { pages, links };
}

async function drawRecipe(book, r, section, { color, dark, withCooks }) {
  const pages = [];
  const pageAt = (i) => {
    while (pages.length <= i) {
      const p = new Page();
      p.band(color, dark);
      if (pages.length) book.text(p, `${r.name}, continued`.slice(0, 90), M, 46, 'I', 11, SOFT);
      pages.push(p);
    }
    return pages[i];
  };
  const TOP2 = 72;
  const END = H - 58;
  const p0 = pageAt(0);
  book.text(p0, section, M, 48, 'I', 13, SOFT);
  let y = 48;
  const heads = wrap([{ t: r.name, f: 'B' }], 28, W - 2 * M);
  for (const l of heads) { y += 32; book.lineOf(p0, l, M, y, 28, dark); }
  y += 10;
  p0.line(M, y, W - M, color, 1.4);
  p0.line(M, y + 3, W - M, color, 0.5);
  y += 22;
  const facts = [...factsOf(r), r.from ? `From ${r.from}` : ''].filter(Boolean).join('   ·   ');
  if (facts) { book.text(p0, facts, M, y, 'R', 12.5, SOFT); y += 20; }

  const note = r.notes ? wrap([{ t: r.notes, f: 'I' }], 12.5, W - 2 * M - 20) : [];
  let pi = 0;
  const room = (need) => { if (y + need > END) { pi += 1; pageAt(pi); y = TOP2; } };
  if (note.length) { y += 2; for (const l of note) { room(17); book.lineOf(pageAt(pi), l, M + 10, y, 12.5); y += 17; } y += 4; }

  const pics = [];
  for (const ph of r.photos) { const img = await book.image(ph); if (img) pics.push({ id: ph.id, img }); }
  const full = W - 2 * M;
  if (pics.length === 1) {
    const { id, img } = pics[0];
    const wide = img.w / img.h >= 1.15;
    const h = wide ? Math.min(full / (img.w / img.h), 262) : 262;
    room(h + 14);
    if (wide) book.cover(pageAt(pi), id, img, M, y, full, h);
    else { const w = Math.min(full, h * (img.w / img.h)); book.place(pageAt(pi), id, M + (full - w) / 2, y, w, h); }
    y += h + 14;
  } else if (pics.length > 1) {
    const w = (full - 12) / 2;
    room(204);
    book.cover(pageAt(pi), pics[0].id, pics[0].img, M, y, w, 190);
    book.cover(pageAt(pi), pics[1].id, pics[1].img, M + w + 12, y, w, 190);
    y += 204;
  }

  // Ingredients on the left, steps on the right, each running on to the next page if it needs to.
  if (y > H - 200) { pi += 1; pageAt(pi); y = TOP2; }
  const leftW = 178;
  const rightX = M + leftW + 26;
  const rightW = W - M - rightX;
  const column = (x, blocks) => {
    let at = pi;
    let cy = y + 14;
    for (const b of blocks) {
      if (cy + (b.keep || 0) > END) { at += 1; pageAt(at); cy = TOP2 + 4; if (b.gapOnly) continue; }
      if (b.draw) b.draw(pageAt(at), x, cy);
      cy += b.h;
    }
    return { at, y: cy };
  };
  const heading = (t) => ({ h: 22, keep: 40, draw: (p, x, cy) => book.text(p, t, x, cy, 'B', 15, dark) });
  const left = [heading('Ingredients')];
  for (const line of r.ingredients) {
    if (isHeading(line)) { left.push({ h: 5, gapOnly: true }, { h: 18, keep: 34, draw: (p, x, cy) => book.text(p, line.replace(/:\s*$/, ''), x, cy, 'I', 12.5, dark) }); continue; }
    const runs = scaleLine(line, 1).parts.map((q) => ({ t: q.t, f: q.amt ? 'B' : 'R' }));
    const ls = wrap(runs, 12, leftW - 10);
    ls.forEach((l, i) => left.push({ h: i === ls.length - 1 ? 19 : 14.5, keep: 14, draw: (p, x, cy) => book.lineOf(p, l, x + (i ? 10 : 0), cy, 12) }));
  }
  const right = [heading('Steps')];
  let num = 0;
  for (const s of r.steps) {
    if (isHeading(s)) { right.push({ h: 5, gapOnly: true }, { h: 20, keep: 36, draw: (p, x, cy) => book.text(p, s.replace(/:\s*$/, ''), x, cy, 'I', 13, dark) }); continue; }
    num += 1;
    const label = String(num);
    const ls = wrap([{ t: s, f: 'R' }], 12.5, rightW - 24);
    ls.forEach((l, i) => right.push({
      h: i === ls.length - 1 ? 24 : 16, keep: i === 0 && ls.length > 1 ? 32 : 14,
      draw: (p, x, cy) => { if (!i) book.text(p, label, x, cy, 'B', 13, color); book.lineOf(p, l, x + 24, cy, 12.5); },
    }));
  }
  const a = r.ingredients.length ? column(M, left) : { at: pi, y };
  const b = r.steps.length ? column(rightX, right) : { at: pi, y };
  if (a.at === b.at) { pi = a.at; y = Math.max(a.y, b.y); } else if (a.at > b.at) { pi = a.at; y = a.y; } else { pi = b.at; y = b.y; }
  y += 6;

  for (let i = 2; i < pics.length; i += 2) {
    const w = (full - 12) / 2;
    room(180);
    book.cover(pageAt(pi), pics[i].id, pics[i].img, M, y, w, 168);
    if (pics[i + 1]) book.cover(pageAt(pi), pics[i + 1].id, pics[i + 1].img, M + w + 12, y, w, 168);
    y += 180;
  }
  for (const ph of r.cards) {
    const img = await book.image(ph);
    if (!img) continue;
    const max = 400;
    const k = Math.min(full / img.w, max / img.h);
    room(img.h * k + 34);
    y += 14;
    book.text(pageAt(pi), 'The original card', M, y, 'I', 13, dark);
    y += 8;
    const w = img.w * k;
    book.place(pageAt(pi), ph.id, M + (full - w) / 2, y, w, img.h * k);
    pageAt(pi).frame(M + (full - w) / 2, y, w, img.h * k, mix(SOFT, 0.6), 0.6);
    y += img.h * k + 12;
  }

  if (r.story) {
    room(60);
    y += 16;
    book.text(pageAt(pi), 'The story', M, y, 'B', 15, dark);
    y += 20;
    for (const l of wrap([{ t: r.story, f: 'I' }], 13, full)) { room(18); book.lineOf(pageAt(pi), l, M, y, 13); y += 18; }
    y += 4;
  }

  const cooks = withCooks ? cooksOf(r.id) : [];
  if (cooks.length) {
    const love = lovedBy(r.id);
    // Keep the heading on the same page as the first entry.
    room(38 + (cooks[0].photo ? 96 : 60));
    y += 18;
    const head = `Made ${love.times === 1 ? 'once' : love.times === 2 ? 'twice' : `${love.times} times`}`;
    pageAt(pi).line(M, y - 16, W - M, mix(color, 0.5));
    book.text(pageAt(pi), head, M, y, 'B', 15, dark);
    y += 20;
    for (const c of cooks) {
      const img = c.photo ? await book.image(c.photo) : null;
      const picW = 118;
      const picH = 88;
      const textW = full - (img ? picW + 14 : 0);
      const words = c.note ? wrap([{ t: c.note, f: 'I' }], 12, textW) : [];
      const rows = [];
      let rx = 0;
      let row = [];
      for (const q of c.ratings) {
        const w = measure(tidy(q.name), 'R', 12) + 6 + 5 * 12 + 18;
        if (rx + w > textW && row.length) { rows.push(row); row = []; rx = 0; }
        row.push({ ...q, x: rx });
        rx += w;
      }
      if (row.length) rows.push(row);
      room(Math.max(img ? picH + 8 : 0, 18 + Math.min(words.length, 4) * 15 + rows.length * 18));
      const startPage = pi;
      const startY = y;
      if (img) book.cover(pageAt(pi), c.photo.id, img, W - M - picW, y - 11, picW, picH);
      book.text(pageAt(pi), sayDate(c.date, { month: 'long', day: 'numeric', year: 'numeric' }), M, y, 'B', 12);
      y += 17;
      for (const rw of rows) {
        for (const q of rw) {
          book.text(pageAt(pi), q.name, M + q.x, y, 'R', 12);
          const sx = M + q.x + measure(tidy(q.name), 'R', 12) + 11;
          for (let i = 0; i < 5; i++) pageAt(pi).star(sx + i * 12, y - 4, 5, color, i < q.stars);
        }
        y += 18;
      }
      for (const l of words) { room(15); book.lineOf(pageAt(pi), l, M, y, 12); y += 15; }
      if (img && pi === startPage) y = Math.max(y, startY - 11 + picH + 14);
      y += 8;
    }
  }
  return pages;
}

// ---------- writing the file ----------
function write(book, pages, { title, marks }) {
  const parts = [];
  const offsets = [];
  let at = 0;
  const enc = new TextEncoder();
  const push = (x) => { const v = typeof x === 'string' ? enc.encode(x) : x; parts.push(v); at += v.size !== undefined ? v.size : v.length; };
  const obj = (id, head, stream) => {
    offsets[id] = at;
    if (stream === undefined) { push(`${id} 0 obj\n${head}\nendobj\n`); return; }
    push(`${id} 0 obj\n${head}\nstream\n`);
    push(stream);
    push('\nendstream\nendobj\n');
  };
  const hexText = (s) => `<FEFF${[...Array(s.length)].map((_, i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;
  let next = 6;
  const imageId = new Map();
  for (const id of book.images.keys()) imageId.set(id, next++);
  const pageId = pages.map(() => { const v = next; next += 2; return v; });
  const root = next++;
  const bySection = [];
  for (const m of marks) { let s = bySection.find((x) => x.name === m.section); if (!s) { s = { name: m.section, id: next++, items: [] }; bySection.push(s); } s.items.push({ ...m, id: next++ }); }

  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, `<< /Type /Catalog /Pages 2 0 R /Outlines ${root} 0 R /ViewerPreferences << /DisplayDocTitle true >> >>`);
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pageId.map((p) => `${p} 0 R`).join(' ')}] >>`);
  obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>');
  obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>');
  obj(5, '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>');
  for (const [id, img] of book.images) {
    const len = img.data.size !== undefined ? img.data.size : img.data.length;
    obj(imageId.get(id), `<< /Type /XObject /Subtype /Image /Width ${img.w} /Height ${img.h} /ColorSpace /${img.gray ? 'DeviceGray' : 'DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${len} >>`, img.data);
  }
  pages.forEach((p, i) => {
    const id = pageId[i];
    const imgs = [...p.images].map((k) => `/${safe(k)} ${imageId.get(k)} 0 R`).join(' ');
    const links = p.links.map((l) => `<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${n(l.x)} ${n(H - l.y - l.h)} ${n(l.x + l.w)} ${n(H - l.y)}] /Dest [${pageId[l.to]} 0 R /Fit] >>`).join(' ');
    obj(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /R 3 0 R /B 4 0 R /I 5 0 R >>${imgs ? ` /XObject << ${imgs} >>` : ''} >>${links ? ` /Annots [${links}]` : ''} /Contents ${id + 1} 0 R >>`);
    const body = enc.encode(p.ops.join('\n'));
    obj(id + 1, `<< /Length ${body.length} >>`, body);
  });
  const chain = (list, i) => `${i ? ` /Prev ${list[i - 1].id} 0 R` : ''}${i < list.length - 1 ? ` /Next ${list[i + 1].id} 0 R` : ''}`;
  obj(root, `<< /Type /Outlines${bySection.length ? ` /First ${bySection[0].id} 0 R /Last ${bySection[bySection.length - 1].id} 0 R /Count ${bySection.length}` : ''} >>`);
  bySection.forEach((s, i) => {
    obj(s.id, `<< /Title ${hexText(s.name)} /Parent ${root} 0 R${chain(bySection, i)} /First ${s.items[0].id} 0 R /Last ${s.items[s.items.length - 1].id} 0 R /Count -${s.items.length} /Dest [${pageId[s.items[0].page]} 0 R /Fit] >>`);
    s.items.forEach((m, j) => obj(m.id, `<< /Title ${hexText(m.title)} /Parent ${s.id} 0 R${chain(s.items, j)} /Dest [${pageId[m.page]} 0 R /Fit] >>`));
  });
  const info = next++;
  obj(info, `<< /Title ${hexText(title)} >>`);
  const xref = at;
  push(`xref\n0 ${next}\n0000000000 65535 f \n${[...Array(next - 1)].map((_, i) => `${String(offsets[i + 1]).padStart(10, '0')} 00000 n \n`).join('')}`);
  push(`trailer\n<< /Size ${next} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
