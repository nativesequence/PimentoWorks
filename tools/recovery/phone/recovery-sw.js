self.addEventListener('push', (event) =>
  event.waitUntil(
    self.registration.showNotification('Pimento Works Recovery', {
      body: 'Your recovery desk has an update. Open the queue or check your weekly report.',
      tag: 'pimento-recovery',
      icon: '../brand/mark.svg'
    })
  )
);
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL('./?mode=recovery', self.registration.scope).href));
});
// Only static application files. Never store responses from the location API.
const shell = 'pw-shell-12.1';
const files = [
  './',
  'start.js',
  'recovery.js',
  'recovery.css',
  'assist.js',
  'insights.js',
  'view.js',
  'desk.js',
  'owner.js',
  'files.js',
  'recovery-core.js',
  'recovery-tools.js',
  'recovery-audit.js',
  'audit-view.js',
  'recovery.webmanifest',
  '../brand/mark.svg',
  ...['cabinet-grotesk-800', 'satoshi-400', 'satoshi-500', 'satoshi-700'].map(
    (x) => '../fonts/' + x + '.woff2'
  )
].map((x) => new URL(x, self.registration.scope).href);
self.addEventListener('install', (ev) =>
  ev.waitUntil(
    (async () => {
      const store = await caches.open(shell);
      await Promise.all(
        files.map(async (url) => {
          const r = await fetch(url, { redirect: 'error', cache: 'no-store' });
          if (!r.ok || (url.endsWith('.js') && !r.headers.get('Content-Type')?.includes('javascript')))
            throw Error('Offline cache incomplete.');
          await store.put(url, r);
        })
      );
      await self.skipWaiting();
    })()
  )
);
self.addEventListener('activate', (ev) =>
  ev.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('pw-shell-') && k !== shell) await caches.delete(k);
      await self.clients.claim();
    })()
  )
);
self.addEventListener('fetch', (ev) => {
  if (ev.request.method !== 'GET') return;
  const u = new URL(ev.request.url);
  if (u.searchParams.get('mode') === 'recovery') u.search = '';
  if (!files.includes(u.href)) return;
  ev.respondWith(
    fetch(ev.request).catch(async () => (await (await caches.open(shell)).match(u.href)) || Response.error())
  );
});
