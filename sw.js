// Offline-Speicher für Salam Marokko.
// Nach jeder Änderung an den Dateien VERSION hochzählen, damit alle Geräte die neue Fassung laden.
const VERSION = 'salam-marokko-v1';
const FILES = [
  './', 'index.html', 'app.js', 'phrases.js', 'manifest.webmanifest',
  'fonts/fonts.css',
  'fonts/figtree-latin.woff2', 'fonts/figtree-latin-ext.woff2',
  'fonts/reem-kufi-arabic.woff2', 'fonts/reem-kufi-latin.woff2', 'fonts/reem-kufi-latin-ext.woff2',
  'fonts/noto-naskh-arabic-arabic.woff2', 'fonts/noto-naskh-arabic-latin.woff2', 'fonts/noto-naskh-arabic-latin-ext.woff2',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Aus dem Speicher antworten (schnell und offline), im Hintergrund aus dem Netz auffrischen.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const key = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(key, { ignoreSearch: true });
    const net = fetch(req).then(res => { if (res.ok) cache.put(key, res.clone()); return res; }).catch(() => null);
    return hit || (await net) || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }));
});
