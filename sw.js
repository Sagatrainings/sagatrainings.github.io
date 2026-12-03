/* Saga Trainings — service worker : garde l'interface en cache, les données passent toujours par le réseau. */
var CACHE = 'saga-v2';
var SHELL = ['/', '/index.html', '/css/style.css?v=2', '/js/config.js?v=2', '/js/core.js?v=2', '/js/app.js?v=2', '/img/icon-192.png', '/img/apple-touch-icon.png', '/coach/', '/js/coach.js?v=2'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Réseau d'abord (mises à jour immédiates), cache si hors ligne.
  e.respondWith(fetch(e.request).then(function (r) {
    var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); return r;
  }).catch(function () { return caches.match(e.request, { ignoreSearch: url.pathname === '/' }); }));
});
