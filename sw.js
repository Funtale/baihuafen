'use strict';

// Cache names are namespaced to this app. Never delete unrelated origin caches.
const CACHE_PREFIX = 'baihuafen-trainer-share-';
const CACHE_NAME = `${CACHE_PREFIX}v5.0.2`;
const APP_SCOPE_URL = new URL(self.registration.scope);
const PRECACHE_PATHS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png'
];
const PRECACHE_URLS = PRECACHE_PATHS.map(path => new URL(path, APP_SCOPE_URL).href);
const PRECACHE_PATH_SET = new Set(PRECACHE_URLS.map(url => new URL(url).pathname));
const INDEX_URL = new URL('index.html', APP_SCOPE_URL).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Pages may redirect index.html to the directory. A redirected response
    // cannot be used for an offline navigation in manual redirect mode.
    await cache.addAll(PRECACHE_URLS.filter(url => url !== INDEX_URL));
    const home = await cache.match(APP_SCOPE_URL.href);
    if (!home || home.redirected) throw new Error('Missing offline home');
    await cache.put(INDEX_URL, home);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    const oldAppCaches = cacheNames.filter(name =>
      name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME
    );
    await Promise.all(oldAppCaches.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const requestURL = new URL(request.url);
  const isSameOrigin = requestURL.origin === APP_SCOPE_URL.origin;
  const isInsideAppScope = requestURL.pathname.startsWith(APP_SCOPE_URL.pathname);
  if (!isSameOrigin || !isInsideAppScope) return;

  // Cache only this app's known static assets, not other applications' resources.
  if (PRECACHE_PATH_SET.has(requestURL.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response && response.ok) await cache.put(request, response.clone());
        return response;
      } catch (error) {
        if (request.mode === 'navigate') {
          return (await cache.match(INDEX_URL)) || (await cache.match(APP_SCOPE_URL.href)) || Response.error();
        }
        throw error;
      }
    })());
    return;
  }

  // Network-first for in-scope navigations, with an app-shell fallback while offline.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        return await fetch(request);
      } catch (error) {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(request)) || (await cache.match(INDEX_URL)) || (await cache.match(APP_SCOPE_URL.href)) || Response.error();
      }
    })());
  }
});