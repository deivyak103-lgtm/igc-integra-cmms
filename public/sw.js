const CACHE_VERSION = 'v3';
const CACHE_NAME = `igc-integra-pwa-${CACHE_VERSION}`;
const CACHE_PREFIX = 'igc-integra-pwa-';

const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logo-igc.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      );
      await self.clients.claim();
    })()
  );
});

async function handleNavigationNetworkFirst(request) {
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.status === 200) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put('/index.html', networkResponse.clone());
      return networkResponse;
    }
    return networkResponse;
  } catch {
    const cachedIndex =
      (await caches.match('/index.html')) || (await caches.match('/'));
    return cachedIndex || Response.error();
  }
}

async function handleImmutableAssetCacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const networkResponse = await fetch(request);
  if (networkResponse && networkResponse.ok) {
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, networkResponse.clone());
  }
  return networkResponse;
}

async function handleStaticStaleWhileRevalidate(request, event) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request);

  const revalidatePromise = fetch(request)
    .then((networkResponse) => {
      if (networkResponse && networkResponse.ok) {
        return cache.put(request, networkResponse.clone()).then(() => networkResponse);
      }
      return networkResponse;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(revalidatePromise);
    return cached;
  }

  const fresh = await revalidatePromise;
  return fresh || Response.error();
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin) return;
  if (requestUrl.pathname === '/sw.js') return;

  if (
    event.request.mode === 'navigate' ||
    requestUrl.pathname === '/index.html'
  ) {
    event.respondWith(handleNavigationNetworkFirst(event.request));
    return;
  }

  if (requestUrl.pathname.startsWith('/assets/')) {
    event.respondWith(handleImmutableAssetCacheFirst(event.request));
    return;
  }

  event.respondWith(handleStaticStaleWhileRevalidate(event.request, event));
});
