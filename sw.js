// Shows notifications when the site is closed. It does not cache pages, so students always get the current site.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const safe = u => { try { const x = new URL(u || './', self.registration.scope); return x.href.startsWith(self.registration.scope) ? x.href : self.registration.scope; } catch { return self.registration.scope; } };
self.addEventListener('push', e => {
  let m = {}; try { m = e.data.json(); } catch {}
  // kept on the phone, so the message page can show it at once, also without a personal code
  const keep = /^[0-9a-f]{12}$/.test(m.id || '') ? caches.open('ht-msg').then(c => c.put('messages/m-' + m.id, new Response(JSON.stringify(m)))).catch(() => {}) : null;
  e.waitUntil(Promise.all([keep, self.registration.showNotification(m.title || "היסטוריה ט'", {
    body: m.body || '', icon: 'push/icon-192.png', badge: 'push/badge.png', dir: 'rtl', lang: 'he', tag: m.id, data: { url: safe(m.id ? 'messages/?m=' + m.id : m.url) } })]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data?.url || self.registration.scope));
});
