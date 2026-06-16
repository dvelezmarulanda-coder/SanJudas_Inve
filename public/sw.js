const CACHE_NAME = 'sanjudas-pos-v1.9';
const ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png'
];

// Instalar Service Worker y cachear recursos estáticos básicos
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

// Activar Service Worker y limpiar cachés antiguas para forzar actualización
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            console.log('Service Worker: Borrando caché antigua', key);
            return caches.delete(key);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// Interceptar peticiones y servir con estrategias mixtas (Network-First para HTML, Cache-First para el resto)
self.addEventListener('fetch', (e) => {
  if (e.request.url.startsWith(self.location.origin)) {
    const requestUrl = new URL(e.request.url);
    
    // Determinar si la petición es para el HTML principal (raíz o index.html)
    const isHtml = e.request.headers.get('accept')?.includes('text/html') || 
                   requestUrl.pathname === '/' || 
                   requestUrl.pathname === '/index.html';

    if (isHtml) {
      // ESTRATEGIA: Network-First (Red Primero, Fallback a Caché)
      // Garantiza que si hay internet, el usuario obtenga el index.html más nuevo (con los nombres de archivo JS/CSS actualizados).
      e.respondWith(
        fetch(e.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(e.request, responseToCache);
            });
          }
          return networkResponse;
        }).catch(() => {
          // Si está offline, sirve el index.html guardado en la caché
          return caches.match(e.request);
        })
      );
    } else {
      // ESTRATEGIA: Cache-First (Caché Primero, Fallback a Red con Auto-caching)
      // Para assets compilados, imágenes y manifiesto.
      e.respondWith(
        caches.match(e.request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }

          return fetch(e.request).then((networkResponse) => {
            // No cachear peticiones que no sean GET o respuestas no válidas
            if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic' || e.request.method !== 'GET') {
              return networkResponse;
            }

            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(e.request, responseToCache);
            });

            return networkResponse;
          }).catch(() => {
            // Dejar fallar silenciosamente si está offline y no estaba en caché
          });
        })
      );
    }
  }
});
