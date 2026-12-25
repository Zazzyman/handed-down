// Keeps a copy of the app on the phone so it opens with no internet.
// VERSION and FILES are filled in by tools/stamp.py. Run it after changing any file.
const VERSION = '53cd467c26df';
const FILES = ['index.html', 'manifest.webmanifest', 'css/cloth.png', 'css/scenes.css', 'css/style.css', 'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'js/aisles.js', 'js/aloud.js', 'js/amounts.js', 'js/app.js', 'js/book.js', 'js/cook.js', 'js/db.js', 'js/edit.js', 'js/emblems.js', 'js/first.js', 'js/gift.js', 'js/help.js', 'js/look.js', 'js/more.js', 'js/parse.js', 'js/pdf.js', 'js/photos.js', 'js/plan.js', 'js/scenes.js', 'js/share.js', 'js/steps.js', 'js/store.js', 'js/timers.js', 'js/ui.js', 'js/util.js', 'js/voice.js', 'js/zip.js'];

const CACHE = `handed-down-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  // Only this app's own old copies. Other sites on the same address are left alone.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('handed-down-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  const home = new URL('index.html', self.registration.scope).href;
  const isHome = url.pathname === new URL(self.registration.scope).pathname || url.pathname.endsWith('/index.html');
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(e.request.mode === 'navigate' && isHome ? home : e.request, { ignoreSearch: true }))
    .then((hit) => hit || fetch(e.request)));
});
