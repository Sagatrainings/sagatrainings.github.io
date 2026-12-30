/* Saga Trainings — service worker : garde l'interface en cache, les données passent toujours par le réseau. */
var CACHE = 'saga-v63';
var SHELL = ['/app/', '/css/style.css?v=63', '/js/config.js?v=63', '/js/core.js?v=63', '/js/videos.js?v=63', '/js/app.js?v=63', '/img/coach-tete.png', '/img/coach-gene.png', '/img/v2/icon-192.png', '/img/v2/apple-touch-icon.png', '/coach/', '/js/coach.js?v=63'];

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
  }).catch(function () { return caches.match(e.request, { ignoreSearch: url.pathname === '/app/' }); }));
});
