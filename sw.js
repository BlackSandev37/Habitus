// Service Worker para soporte offline y apertura de notificaciones.

const CACHE_NAME = 'habitus-v5';
const ASSETS = [
  'index.html',
  'inventario.js',
  'notificaciones.js',
  'respaldo.js',
  'manifest.webmanifest',
  'icon.svg'
];

// Instalar y cachear archivos para que funcione offline
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(ASSETS);
    }).then(() => {
      // Fuerza al Service Worker a activarse de inmediato sin esperar
      return self.skipWaiting();
    })
  );
});

// Activar y reclamar clientes inmediatamente
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(c => c !== CACHE_NAME).map(c => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

// Primero la red (así llegan las actualizaciones); sin internet, la copia guardada.
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.hostname === 'api.github.com') return;
  event.respondWith(
    fetch(event.request).then(res => {
      if (res.ok || res.type === 'opaque') {
        const copia = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(event.request, copia));
      }
      return res;
    }).catch(() => caches.match(event.request))
  );
});

// Manejo inteligente de enfoque al cliquear el Widget superior
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(windowClients => {
      for (let i = 0; i < windowClients.length; i++) {
        let client = windowClients[i];
        if (client.url && 'focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('./');
      }
    })
  );
});