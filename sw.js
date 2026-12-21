// Приложение открывается без интернета. Файлы сначала берём из сети, чтобы обновления приходили сразу.
const CACHE = 'duhi-v1';
const FILES = ['./', 'index.html', 'styles.css', 'config.js', 'demo.js', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png',
  'fonts/tenor-sans-cyrillic-400-normal.woff2', 'fonts/tenor-sans-latin-400-normal.woff2',
  'fonts/golos-text-cyrillic-wght-normal.woff2', 'fonts/golos-text-cyrillic-ext-wght-normal.woff2', 'fonts/golos-text-latin-wght-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('duhi-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  // Запросы к таблице не кэшируем
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error())));
});
