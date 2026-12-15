// Fart Wars © 2026 kenlising. All rights reserved. No copying or reuse without permission (see LICENSE).
// The service worker: lets the game install as an app and play offline (js/core/app.js registers it).
//
// Online, every file comes fresh from the website (so all players run the same version, which
// multiplayer needs) and a copy is kept. Offline, or if the website takes too long, the kept copy
// is used. Only the game's own files are kept: nothing from other websites (the matchmaking
// service) is ever stored.
//
// Kept straight away: the page, its scripts and style, the icons and the sound recordings that
// aren't lazy (js/config.js SOUND_FILES). The 3D library and lazy sounds are big, so they are
// kept once used, or all at once when the game runs as an installed app ('cache-all' from app.js).
const CACHE = 'fartwars-v1';
const SLOW_MS = 4000; // (a website slower than this, with a kept copy: use the copy)
const BIG = ['js/vendor/three/three.module.min.js', 'js/vendor/three/three.core.min.js'];

// The files the page needs, read from index.html and config.js so the list never goes stale.
async function coreFiles() {
  const html = await (await fetch('index.html', { cache: 'no-cache' })).text();
  const config = await (await fetch('js/config.js', { cache: 'no-cache' })).text();
  const fromPage = [...html.matchAll(/(?:src|href)="([^":]+)"/g)].map(m => m[1]);
  const sounds = config.split('\n').filter(l => !l.includes('lazy: true')).flatMap(l => [...l.matchAll(/'(sounds\/[^']+)'/g)].map(m => m[1]));
  return ['./', 'index.html', 'js/vendor/peerjs.min.js', ...new Set([...fromPage, ...sounds])];
}
async function lazyFiles() {
  const config = await (await fetch('js/config.js')).text();
  return [...BIG, ...config.split('\n').filter(l => l.includes('lazy: true')).flatMap(l => [...l.matchAll(/'(sounds\/[^']+)'/g)].map(m => m[1]))];
}
const keep = async list => { const c = await caches.open(CACHE); await Promise.all(list.map(f => c.add(f).catch(() => {}))); };

self.addEventListener('install', e => {
  e.waitUntil(coreFiles().then(keep).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('fartwars-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// (only messages from the game's own pages)
self.addEventListener('message', e => {
  if (e.data === 'cache-all' && e.source && new URL(e.source.url).origin === location.origin) e.waitUntil(lazyFiles().then(keep).catch(() => {}));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // (other websites: left alone)
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(req, { ignoreSearch: true });
    const fresh = fetch(req).then(r => {
      if (r.ok && r.type === 'basic' && !req.headers.has('range')) cache.put(req, r.clone()).catch(() => {});
      return r;
    });
    if (!kept) return fresh; // (nothing kept: wait for the website)
    fresh.catch(() => {});
    const slow = new Promise(res => setTimeout(() => res(kept), SLOW_MS));
    return Promise.race([fresh.catch(() => kept), slow]);
  })());
});
