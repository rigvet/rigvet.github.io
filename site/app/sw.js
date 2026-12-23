/* Rigvet web app service worker.
   Makes the app installable and usable offline. Same-origin GET requests go to the network first (so a deploy shows
   up on the next load) and fall back to the cache. Cross-origin requests (the speed test, DNS over HTTPS, HTTP ping)
   are never touched or cached. Bump VERSION when the file list changes. */
'use strict';

const VERSION = 'rigvet-app-2';
const SHELL = [
  './',
  'index.html',
  'app.css',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'js/app.js',
  'js/i18n.js',
  'js/locales/de.js',
  'js/locales/ru.js',
  'js/ui.js',
  'js/routes.js',
  'js/install.js',
  'js/probes.js',
  'js/report.js',
  'js/sha256.js',
  'js/pages/home.js',
  'js/pages/diagnostics.js',
  'js/pages/network.js',
  'js/pages/storage.js',
  'js/pages/os.js',
  'js/pages/toolbox.js',
  'js/pages/tests.js',
  'js/workers/cpu-worker.js',
  'js/workers/bench-worker.js',
  'js/workers/hash-worker.js',
  '../styles.css',
  '../favicon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(SHELL.map((p) => new Request(p, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('rigvet-app-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // network tools talk to other hosts: leave them alone

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await cache.match('index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
