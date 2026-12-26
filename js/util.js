// Small helpers. All text goes in as text nodes, so a shared recipe can never run code.
export const APP = 'Kim’s Recipes'; // only the name people see: saved recipes stay under 'handed-down'

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'vars') for (const [n, val] of Object.entries(v)) el.style.setProperty(n, val);
    else if (k === 'data') Object.assign(el.dataset, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'multiple' || k === 'open') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  put(el, kids);
  return el;
}
export function put(el, ...kids) {
  for (const k of kids.flat(Infinity)) if (k != null && k !== false && k !== '') el.append(k.nodeType ? k : String(k));
  return el;
}
export const fill = (el, ...kids) => { el.textContent = ''; return put(el, kids); };

const PATHS = {
  book: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5V4.5Zm0 15A1.5 1.5 0 0 0 6.5 21H19v-3M9 7.5h6',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13Zm5-1.5L20.5 20.5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  heart: 'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z',
  dots: 'M5.4 12a.6.6 0 1 0 .01 0ZM11.9 12a.6.6 0 1 0 .01 0ZM18.4 12a.6.6 0 1 0 .01 0Z',
  back: 'M14.5 5 8 12l6.5 7',
  next: 'M9.5 5 16 12l-6.5 7',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5 10 17.5 19.5 7',
  timer: 'M12 21a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15Zm0-11v4l2.5 1.5M9.5 3h5',
  share: 'M12 15V3.5M8 7l4-4 4 4M7 10.5H5.5V20h13v-9.5H17',
  camera: 'M4 8h3.2l1.6-2.5h6.4L16.8 8H20v11H4V8Zm8 8.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z',
  pencil: 'M4.5 19.5l1-4L16 5l3 3L8.5 18.5l-4 1Z',
  paste: 'M8.5 5H6v15.5h12V5h-2.5M9 3.5h6v3H9v-3ZM9 11h6M9 14.5h6',
  card: 'M3.5 6h17v12.5h-17V6Zm0 3.5h17M7 13h6M7 15.7h9',
  file: 'M6.5 3h7l4 4v14h-11V3Zm7 0v4h4',
  trash: 'M5 7h14M9.5 7V4.5h5V7M7 7l.8 13h8.4L17 7M10.5 10.5v6M13.5 10.5v6',
  pot: 'M5 10h14v7a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 17v-7Zm-2.5 2H5m14 0h2.5M9 6.8c0-1.3 1.2-1.3 1.2-2.6M13.5 6.8c0-1.3 1.2-1.3 1.2-2.6',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z',
  down: 'M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14',
  pause: 'M8.5 5.5v13M15.5 5.5v13',
  play: 'M8 5.5v13l10.5-6.5L8 5.5Z',
  up: 'M6 14.5 12 8.5l6 6',
  restore: 'M5 12.2a7.3 7.3 0 1 0 2.3-5.5L4.8 9M4.8 4.6V9h4.4',
  dn: 'M6 9.5l6 6 6-6',
  swap: 'M7 4v15M3.5 15.5 7 19l3.5-3.5M17 20V5M13.5 8.5 17 5l3.5 3.5',
  phone: 'M7 2.8h10v18.4H7V2.8ZM10.8 18.4h2.4',
  day: 'M4.5 6h15v14h-15V6Zm0 4.2h15M8.5 3.5V8M15.5 3.5V8',
  cart: 'M3 5h2.6l2.2 10.5h9.6L19.6 8H6.4M9.3 19.6a.8.8 0 1 0 .01 0ZM16.3 19.6a.8.8 0 1 0 .01 0Z',
  mic: 'M12 14.5a3 3 0 0 0 3-3v-5a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3ZM6 11.5a6 6 0 0 0 12 0M12 17.5v3.5M9 21h6',
  sound: 'M4.5 9.5v5h3.2l4.8 4v-13l-4.8 4H4.5ZM15.8 9a4.2 4.2 0 0 1 0 6M18.2 6.5a7.8 7.8 0 0 1 0 11',
  gift: 'M4.5 11.5h15V20h-15v-8.5ZM3.5 7.5h17v4h-17v-4ZM12 7.5V20M12 7.5S10.8 3.5 8.3 3.7 6.5 7.5 12 7.5Zm0 0s1.2-4 3.7-3.8S17.5 7.5 12 7.5Z',
  hand: 'M8 12V6.2a1.4 1.4 0 0 1 2.8 0V11m0-5.8a1.4 1.4 0 0 1 2.8 0V11m0-4.3a1.4 1.4 0 0 1 2.8 0v5.8c0 5-1.8 8.5-5.6 8.5-3 0-4.2-1.6-5.4-4L4 13.6c-.6-1.4 1-2.3 2-1.2l2 2.2',
  tiles: 'M4.5 4.5h6v6h-6v-6ZM13.5 4.5h6v6h-6v-6ZM4.5 13.5h6v6h-6v-6ZM13.5 13.5h6v6h-6v-6Z',
  list: 'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  text: 'M3 18 7.5 6 12 18M4.6 14h5.8M20.5 11.5V18M20.5 14.8a2.9 2.9 0 1 0-5.8 0 2.9 2.9 0 0 0 5.8 0Z',
  info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17ZM12 11.2v5M12 7.9h.01',
  copy: 'M8.5 8.5h11V20h-11V8.5ZM15.5 8.5V4h-11v11.5h4',
  bow: 'M11.3 11 5.6 18.6 8.3 18 9.7 20.6 13 11.6Z|M12.7 11 18.4 18.6 15.7 18 14.3 20.6 11 11.6Z|M12 10.4C9.6 4.2 2.4 3.4 2 7.6 1.7 12.2 8.8 12.8 12 10.4Z|M12 10.4C14.4 4.2 21.6 3.4 22 7.6 22.3 12.2 15.2 12.8 12 10.4Z|M10.4 8.6 13.6 8.6 13.9 12 10.1 12Z',
  star: 'M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.8 1-5.9L3.5 9.8l5.9-.8L12 3.6Z',
};
export function icon(name, cls = '') {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', `ic ${cls}`.trim());
  s.setAttribute('aria-hidden', 'true');
  // Parts split by | are drawn on top of each other.
  for (const d of PATHS[name].split('|')) {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    s.append(p);
  }
  return s;
}

export const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => isoDate(new Date());
export function sayDate(iso, opts = { month: 'short', day: 'numeric', year: 'numeric' }) {
  const [y, m, d] = String(iso).split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export function sayMinutes(min) {
  if (!min) return '';
  const hr = Math.floor(min / 60);
  const m = min % 60;
  return [hr ? `${hr} hr` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
}
export const sayBytes = (b) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : `${(b / 1e6).toFixed(b < 1e7 ? 1 : 0)} MB`);
export const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const debounce = (fn, ms) => { let t; const run = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; run.now = (...a) => { clearTimeout(t); return fn(...a); }; run.cancel = () => clearTimeout(t); return run; };
export const safeFileName = (s) => (String(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Recipe');

export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isInstalled = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
