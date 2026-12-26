const CACHE_NAME = "creamlife-cache-v5";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./apple-touch-icon.png",
];

// インストール時にアプリ本体を端末にキャッシュ
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

// 古いキャッシュを自動削除
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
  );
  self.clients.claim();
});

// 通信制限・オフライン時はキャッシュから一瞬で表示し、裏で最新版を更新
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Firebaseなどの外部通信はキャッシュせずそのまま通す
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            cache.put(req, res.clone());
          }
          return res;
        })
        .catch(() => null);

      // キャッシュがあれば即座に返し（爆速起動）、なければネットワークを待つ
      return (
        cached || (await networkFetch) || (await cache.match("./index.html"))
      );
    })
  );
});
