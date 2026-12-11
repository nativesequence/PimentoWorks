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
