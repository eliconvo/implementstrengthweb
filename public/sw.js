const version = "implement-v4";
const assets = [
  "/",
  "/index.html",
  "/app.js",
  "/story.js",
  "/account.js",
  "/vendor/supabase-2.121.0.js",
  "/style.css",
  "/logo.png",
  "/manifest.webmanifest",
  "/icon192.png",
  "/icon512.png",
  "/inter.ttf",
  "/barlow_condensed.ttf",
  "/jetbrains_mono.ttf",
];
self.oninstall = (e) =>
  e.waitUntil(caches.open(version).then((c) => c.addAll(assets)));
self.onactivate = (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("implement-") && k !== version)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => clients.claim()),
  );
self.onfetch = (e) => {
  const url = new URL(e.request.url);
  if (url.origin === location.origin && assets.includes(url.pathname))
    e.respondWith(
      caches.match(url.pathname).then((hit) => hit || fetch(e.request)),
    );
};
