/* 내 주차 위치 전용 오프라인 캐시 (Service Worker)
   — 운행기록부 앱(/car-log/)과 저장소·범위·캐시가 모두 다른 독립 앱입니다. */
const VERSION = 'parking-v1.2.1';
const CACHE = VERSION;
const CORE = ['./', './index.html', './manifest.json', './parking-icon-192.png', './parking-icon-512.png'];
const NET_TIMEOUT = 3500;

function withTimeout(promise, ms){
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(CORE))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k.startsWith('parking-') && k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/sw.js')) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);

    /* 화면(주소 열기)은 네트워크 우선 — 새 버전이 바로 반영된다 */
    if (req.mode === 'navigate') {
      try {
        const res = await withTimeout(fetch(req), NET_TIMEOUT);
        if (res && res.ok) {
          cache.put('./index.html', res.clone());
          return res;
        }
      } catch (e) {}
      for (const key of ['./index.html', './']) {
        const hit = await cache.match(key, { ignoreSearch: true });
        if (hit) return hit;
      }
      return new Response('오프라인 상태입니다. 신호가 잡히면 다시 열어 주세요.',
        { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }

    /* 나머지는 캐시 우선 */
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (e) {
      return new Response('', { status: 504 });
    }
  })());
});
