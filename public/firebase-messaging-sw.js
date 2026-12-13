// Show only the game's fixed daily alert. Never display a user-supplied URL or message.
self.addEventListener('push', event => {
  let data
  try { data = event.data?.json()?.data } catch { return }
  if (data?.kind !== 'daily' || data.day !== new Date().toISOString().slice(0, 10)) return
  event.waitUntil(self.registration.showNotification('Angry Words', {
    body: 'Norm has a new five-letter word. Can you catch him lying?',
    tag: 'daily-' + data.day,
    icon: '/icon.svg',
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(self.clients.openWindow('/'))
})
