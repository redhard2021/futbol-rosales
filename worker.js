self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      // Never activate a partial build or mix the HTML of two deployments.
      const html = await fetch("/index.html", { cache: "no-store" });
      if (
        !html.ok ||
        !(await html.clone().text()).includes('data-build="' + version + '"')
      )
        throw Error("Version changed during installation");
      await cache.put("/index.html", html);
      await cache.addAll(
        files
          .filter((path) => path !== "/index.html")
          .map((path) => new Request(path, { cache: "reload" })),
      );
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener("message", (event) => {
  if (event.data === "rosales:version")
    event.source?.postMessage({ type: "rosales:version", version });
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim();
      for (const name of await caches.keys())
        if (/^rosales-(app-)?[0-9a-f]{16}$/.test(name) && name !== version)
          await caches.delete(name);
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== location.origin) return;
  const path = url.pathname === "/" ? "/index.html" : url.pathname;
  if (files.includes(path))
    event.respondWith(
      caches
        .open(version)
        .then(
          async (cache) => (await cache.match(path)) || fetch(event.request),
        ),
    );
});
