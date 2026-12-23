/**
 * sw.js — offline-first service worker.
 *
 * Every file the game needs is precached on install, so after the first
 * visit the game runs with no network at all. Bump VERSION whenever any
 * precached file changes; the old cache is removed on activate.
 */

const VERSION = 'v1.4.2';
const CACHE_NAME = `flappy-sky-${VERSION}`;

const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './css/landing.css',
  './js/boot.js',
  './js/landing.js',
  './js/game.js',
  './js/config.js',
  './js/storage.js',
  './js/audio.js',
  './js/player.js',
  './js/obstacles.js',
  './js/background.js',
  './js/effects.js',
  './js/ui.js',
  './js/pwa.js',
  './js/platform.js',
  './js/intro.js',
  './js/skins.js',
  './js/updates.js',
  './assets/fonts/lilita-one-latin-400-normal.woff2',
  './assets/fonts/fredoka-latin-500-normal.woff2',
  './assets/fonts/fredoka-latin-700-normal.woff2',
  './assets/fonts/poppins-latin-300-normal.woff2',
  './assets/fonts/poppins-latin-800-normal.woff2',
  './assets/icons/favicon.svg',
  './assets/icons/favicon-32.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/images/preview.png',
  './assets/images/screenshot-mobile.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // `cache: 'reload'` bypasses the HTTP cache so a new version never
      // precaches stale files.
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('flappy-sky-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Page navigations: serve the cached app shell first, whatever the query string.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html', { ignoreSearch: true }).then(
        (cached) => cached || fetch(request).catch(() => caches.match('./')),
      ),
    );
    return;
  }

  // Everything else: cache first, then network (and cache what we fetched).
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => new Response('', { status: 504, statusText: 'Offline' }));
    }),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
