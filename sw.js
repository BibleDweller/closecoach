/* CloseCoach offline support: always try the network first, fall back to the last copy. */
const CACHE = 'closecoach-v2';
const CORE = ['./', 'index.html', 'styles.css', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png',
  'js/core.js', 'js/presets.js', 'js/comp.js', 'js/store.js', 'js/cloud.js', 'js/pwa.js', 'js/sample.js', 'js/gauge.js',
  'js/view-today.js', 'js/view-leads.js', 'js/view-sales.js', 'js/view-quotes.js', 'js/view-comp.js',
  'js/view-drills.js', 'js/view-notes.js', 'js/view-profile.js', 'js/app.js'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => { }));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
