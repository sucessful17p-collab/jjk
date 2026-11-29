const SHELL_CACHE = 'mindvault-shell-v1';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    try {
      const response = await fetch('/precache-manifest.json', { cache: 'no-store' });
      if (!response.ok) throw new Error('Offline shell manifest is not available.');
      const files = await response.json();
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(files);
    } catch (error) {
      console.warn('MindVault offline shell could not be fully cached.', error);
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('mindvault-shell-') && key !== SHELL_CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) (await caches.open(SHELL_CACHE)).put('/index.html', response.clone());
        return response;
      } catch {
        return (await caches.match('/index.html')) || Response.error();
      }
    })());
    return;
  }

  const isShellAsset = ['script', 'style', 'font', 'image', 'worker'].includes(request.destination) || url.pathname.startsWith('/assets/');
  if (!isShellAsset) return;
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) (await caches.open(SHELL_CACHE)).put(request, response.clone());
    return response;
  })());
});
