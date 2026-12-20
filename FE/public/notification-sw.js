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
