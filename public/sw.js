// MHUTU — Service Worker Batch 6 (ADR-029): PWA offline penuh.
// Strategi: navigasi = network-first + fallback offline.html; aset statis
// (/_next/static, /icons, font) = cache-first; POST/API tidak pernah di-cache.
const VERSI = "mhutu-sw-v6.0.0";
const CACHE_STATIS = `${VERSI}-statis`;
const CACHE_HALAMAN = `${VERSI}-halaman`;

const PRECACHE = [
  "/",
  "/portal",
  "/offline.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_HALAMAN).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => !k.startsWith(VERSI)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

function adalahAsetStatis(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/fonts/") ||
    url.pathname === "/manifest.webmanifest" ||
    url.pathname === "/robots.txt"
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return; // mutasi (form action) selalu ke jaringan
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // API tidak di-cache

  // Navigasi halaman: network-first → cache → offline.html
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const salin = res.clone();
          caches.open(CACHE_HALAMAN).then((c) => c.put(req, salin));
          return res;
        })
        .catch(async () => (await caches.match(req)) ?? (await caches.match("/offline.html")))
    );
    return;
  }

  // Aset statis: cache-first (berubah antar versi build → cache di-invalidasi per VERSI)
  if (adalahAsetStatis(url)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ??
          fetch(req).then((res) => {
            const salin = res.clone();
            caches.open(CACHE_STATIS).then((c) => c.put(req, salin));
            return res;
          })
      )
    );
  }
});
