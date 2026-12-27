const CACHE = 'szala-checkin-shell-v1';
const SHELL = ['/checkin/', '/checkin/manifest.webmanifest', '/apple-touch-icon.png', '/favicon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  );
});

function isApiRequest(url) {
  return url.hostname === 'script.google.com' || url.hostname.endsWith('.google.com');
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (isApiRequest(url)) return;
  if (url.origin !== self.location.origin) return;

  const isHtml = request.mode === 'navigate' || request.destination === 'document';
  const isScript = request.destination === 'script' || url.pathname.endsWith('.js');
  const isShellAsset =
    url.pathname.startsWith('/checkin/') ||
    url.pathname.startsWith('/_astro/') ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname === '/favicon.png';

  if (!isHtml && !isScript && !isShellAsset) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('/checkin/'))),
  );
});
