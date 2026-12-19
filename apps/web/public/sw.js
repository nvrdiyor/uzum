/*
 * SavdoIQ service worker — faqat push bildirishnomalar uchun (api services/web-push.ts).
 * Sahifalarni keshlamaydi: sayt har doim serverdan yangi ochiladi.
 *
 * Telefonda (Android ilova ham — u shu saytni ochadi) xabar ekranning
 * tepasidan, telefonning bildirishnoma ovozi va tebranishi bilan chiqadi.
 */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'SavdoIQ';
  const options = {
    body: data.body || '',
    // Rangli logotip — xabar ichida; oq siluet — status satrida
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    tag: data.tag || undefined,
    // Xabar yangilansa ham ovoz qayta chalinsin
    renotify: Boolean(data.tag),
    vibrate: [200, 100, 200],
    timestamp: data.ts || Date.now(),
    lang: 'uz',
    data: { url: data.url || '/dashboard' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/dashboard', self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // Ilova/sayt ochiq bo'lsa — o'sha oynaning o'zida kerakli sahifa ochiladi
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        try {
          await client.focus();
          if (target.origin === self.location.origin && 'navigate' in client) await client.navigate(target.href);
          return;
        } catch {
          // keyingisiga yoki yangi oynaga
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});

/*
 * Brauzer obunani o'zi yangilasa — yangisi serverga yuboriladi. Sessiya
 * cookie'si bo'lmasa so'rov o'tmaydi; unda sahifa keyingi ochilishida
 * obunani o'zi tiklaydi (src/lib/push.ts — syncPush).
 */
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const old = event.oldSubscription;
      const options = old && old.options ? old.options : null;
      if (!options || !options.applicationServerKey) return;
      const sub = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: options.applicationServerKey,
      });
      await fetch('/api/v1/push/subscribe', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sub.toJSON()),
      }).catch(() => undefined);
    })(),
  );
});
