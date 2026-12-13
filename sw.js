// Offline copy of the app. The address harisonbd.github.io is shared with other apps:
// this worker only touches caches whose names start with "then-now-".
importScripts('sw-files.js');
const CACHE = 'then-now-' + self.VERSION;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(self.FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('then-now-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const scope = new URL(self.registration.scope).pathname;
  if (!u.pathname.startsWith(scope)) return;
  // The page itself: ignore ?demo and other query text, so it opens offline too.
  const key = e.request.mode === 'navigate' ? scope : e.request;
  e.respondWith(caches.open(CACHE).then(c => c.match(key, { ignoreSearch: e.request.mode === 'navigate' }))
    .then(hit => hit || fetch(e.request)));
});
