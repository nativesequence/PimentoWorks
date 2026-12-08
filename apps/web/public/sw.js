/* Growth Room service worker: offline shell and decision alerts.
   Pushes carry no payload, so nothing about the account travels through the push service. */
const CACHE = 'growth-room-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest', './icons/icon-192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (req.mode === 'navigate') {
    // Network first so the numbers are fresh; the cached shell only when offline.
    event.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); return res; }).catch(() => caches.match('./')));
    return;
  }
  if (/\/assets\/|\/icons\//.test(url.pathname)) {
    // Hashed build files never change, so cache first.
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })));
  }
});

self.addEventListener('push', (event) => {
  let title = 'A decision is waiting';
  let body = 'Open your Growth Room to approve or reject. Nothing goes live without you.';
  try {
    const data = event.data ? event.data.json() : null;
    if (data && typeof data.title === 'string') title = data.title.slice(0, 80);
    if (data && typeof data.body === 'string') body = data.body.slice(0, 160);
  } catch { /* payload-less push */ }
  event.waitUntil(self.registration.showNotification(title, { body, tag: 'decision', renotify: true, icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', data: { url: './#decide' } }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './#decide', self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) { c.navigate(target); return c.focus(); }
    return self.clients.openWindow(target);
  }));
});
