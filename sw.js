const CACHE_NAME = "creamlife-cache-v6";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./apple-touch-icon.png",
];

// インストール時にアプリ本体を端末にキャッシュ（1つ失敗しても他は保存する）
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await Promise.allSettled(
        APP_SHELL.map((asset) => cache.add(asset).catch(() => null))
      );
    })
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

// アプリ内の「最新にアップデート」ボタンからの即時更新に対応
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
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
      const cached =
        (await cache.match(req)) ||
        (await cache.match(req, { ignoreSearch: true })) ||
        (req.mode === "navigate"
          ? await cache.match("./index.html", { ignoreSearch: true })
          : null);

      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            cache.put(req, res.clone()).catch(() => {});
            if (req.mode === "navigate") {
              cache.put("./index.html", res.clone()).catch(() => {});
            }
          }
          return res;
        })
        .catch(() => null);

      // キャッシュがあれば即座に返し（爆速起動）、裏で最新版を更新
      if (cached) {
        event.waitUntil(networkFetch);
        return cached;
      }

      const netRes = await networkFetch;
      return (
        netRes || (await cache.match("./index.html", { ignoreSearch: true }))
      );
    })
  );
});
