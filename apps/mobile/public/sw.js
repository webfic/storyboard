const shellCacheName = 'storyboard-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(shellCacheName).then((cache) => cache.addAll(['./', './index.html'])));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== shellCacheName).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const isOwnAsset = request.method === 'GET' && new URL(request.url).origin === self.location.origin;
  if (!isOwnAsset) {
    return;
  }
  event.respondWith(
    caches.open(shellCacheName).then(async (cache) => {
      try {
        const fresh = await fetch(request);
        if (fresh.ok) {
          await cache.put(request, fresh.clone());
        }
        return fresh;
      } catch {
        const cached = await cache.match(request);
        return cached ?? Response.error();
      }
    }),
  );
});
