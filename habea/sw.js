self.__PD_FILES__ = ["./","app-1.js","app-2.js","fonts/fira-sans-condensed-cyrillic-500-normal.woff2","fonts/fira-sans-condensed-cyrillic-600-normal.woff2","fonts/fira-sans-condensed-cyrillic-700-normal.woff2","fonts/fira-sans-condensed-cyrillic-ext-500-normal.woff2","fonts/fira-sans-condensed-cyrillic-ext-600-normal.woff2","fonts/fira-sans-condensed-cyrillic-ext-700-normal.woff2","fonts/fira-sans-condensed-latin-500-normal.woff2","fonts/fira-sans-condensed-latin-600-normal.woff2","fonts/fira-sans-condensed-latin-700-normal.woff2","fonts/fira-sans-condensed-latin-ext-500-normal.woff2","fonts/fira-sans-condensed-latin-ext-600-normal.woff2","fonts/fira-sans-condensed-latin-ext-700-normal.woff2","fonts/fira-sans-cyrillic-400-normal.woff2","fonts/fira-sans-cyrillic-500-normal.woff2","fonts/fira-sans-cyrillic-600-normal.woff2","fonts/fira-sans-cyrillic-ext-400-normal.woff2","fonts/fira-sans-cyrillic-ext-500-normal.woff2","fonts/fira-sans-cyrillic-ext-600-normal.woff2","fonts/fira-sans-latin-400-normal.woff2","fonts/fira-sans-latin-500-normal.woff2","fonts/fira-sans-latin-600-normal.woff2","fonts/fira-sans-latin-ext-400-normal.woff2","fonts/fira-sans-latin-ext-500-normal.woff2","fonts/fira-sans-latin-ext-600-normal.woff2","fonts/fonts.css","index.html","pd-runtime.js","manifest.webmanifest","icon-192.png","icon-512.png"];
/* PD ХАБЭА — the app's files are kept on the phone so it also opens without a network.
   Network first: when online the newest version is always used; offline the saved copy. */
const CACHE = 'pdh-shell-v1';
const FILES = self.__PD_FILES__ || [];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new URL(f, self.registration.scope).href))).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pdh-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(r);
      if (res.ok && res.type === 'basic') {
        const c = await caches.open(CACHE);
        c.put(r, res.clone()).catch(() => {});
      }
      return res;
    } catch (err) {
      const hit = await caches.match(r, { ignoreSearch: true });
      if (hit) return hit;
      if (r.mode === 'navigate') {
        const page = await caches.match(new URL('index.html', u).href) || await caches.match(new URL('./', u).href);
        if (page) return page;
      }
      throw err;
    }
  })());
});
