const SHELL_CACHE = "tltl-shell-v1";
const ASSET_CACHE = "tltl-public-assets-v1";
const SHELL = ["/", "/index.html"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key.startsWith("tltl-") && ![SHELL_CACHE, ASSET_CACHE].includes(key)).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || request.headers.has("authorization")) return;
  if (url.pathname.startsWith("/api/") || /\/(auth|payment|account|profile|private|users?)(\/|$)/i.test(url.pathname)) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () => (await caches.match("/index.html")) || Response.error()));
    return;
  }

  const isPublicAsset = /\/(assets|images|audio|fonts|content)\//.test(url.pathname) || /\.(?:js|css|svg|png|jpe?g|webp|avif|woff2?|mp3|json)$/i.test(url.pathname);
  if (!isPublicAsset) return;
  event.respondWith((async () => {
    const cache = await caches.open(ASSET_CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok && response.type === "basic") await cache.put(request, response.clone());
      return response;
    } catch { return Response.error(); }
  })());
});

self.addEventListener("push", (event) => {
  // Keep the lock screen independent of personal data and the current account.
  let tag;
  try {
    const candidate = event.data?.json()?.tag;
    if (typeof candidate === "string" && /^tltl-[a-f0-9]{32}$/.test(candidate)) tag = candidate;
  } catch { /* Use a generic notice even for empty or invalid payloads. */ }
  event.waitUntil(self.registration.showNotification("Tin Lắm Tâm Linh", {
    body: "Bạn có lời nhắc mới. Mở ứng dụng để xem chi tiết.",
    tag,
    data: { url: "/notifications" }
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const path = "/notifications";
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      const url = new URL(client.url);
      if (url.origin !== self.location.origin || url.pathname !== path) continue;
      try { await client.focus(); return; } catch { /* Try another window. */ }
    }
    await self.clients.openWindow(path);
  })());
});
