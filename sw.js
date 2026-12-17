const CACHE_VERSION = "mp-navigation-v13";
const PRECACHE = [
  "./index.html", "./article.html", "./category.html", "./favorites.html",
  "./premium.html", "./login.html", "./account.html", "./slovar.html",
  "./ms.js?v=20261218-date-format-1", "./ms.css", "./ms-language.js", "./ms-nav.js",
  "./favicon.png", "./logo-light.png", "./logo-dark.png"
];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_VERSION).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_VERSION).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || request.headers.has("authorization") || url.pathname.includes("/functions/")) return;
  const navigation = request.mode === "navigate";
  const staticAsset = /\.(?:js|css|png|jpe?g|webp|svg|woff2?)$/i.test(url.pathname);
  if (!navigation && !staticAsset) return;
  const key = navigation ? new Request(url.origin + url.pathname) : request;
  const refresh = caches.open(CACHE_VERSION).then(cache => fetch(request).then(response => {
    if (response && response.ok && response.type === "basic") cache.put(key, response.clone()).catch(() => {});
    return response;
  }));
  event.waitUntil(refresh.then(() => {}).catch(() => {}));
  event.respondWith(caches.open(CACHE_VERSION).then(cache => cache.match(key)).then(cached => cached || refresh).catch(() => refresh));
});
