const CACHE_VERSION = "mp-navigation-v3";
const PRECACHE = [
  "./index.html", "./article.html", "./category.html", "./favorites.html",
  "./premium.html", "./login.html", "./account.html", "./slovar.html",
  "./ms.js", "./ms.css", "./ms-language.js", "./ms-nav.js",
  "./favicon.png", "./logo-light.png", "./logo-dark.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_VERSION).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key !== CACHE_VERSION).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      request.headers.has("authorization") || url.pathname.includes("/functions/")) return;

  const navigation = request.mode === "navigate";
  const staticAsset = /\\.(?:js|css|png|jpe?g|webp|svg|woff2?)$/i.test(url.pathname);
  if (!navigation && !staticAsset) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_VERSION);
    const key = navigation ? new Request(url.origin + url.pathname) : request;
    const cached = await cache.match(key);
    const update = fetch(request).then(response => {
      if (response && response.ok && response.type === "basic") {
        cache.put(key, response.clone()).catch(() => {});
      }
      return response;
    });
    if (cached) {
      event.waitUntil(update.then(() => {}).catch(() => {}));
      return cached;
    }
    try { return await update; }
    catch (_) {
      return new Response("Страница временно недоступна. Проверьте подключение к интернету.", {
        status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});
