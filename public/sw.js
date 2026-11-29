/* Service worker do app web (PWA, spec §14). Escopo = pasta do sw.js (ex.: /gymapp/). */
const BUILD = '__BUILD__'; // o workflow troca pelo SHA do commit a cada deploy
const CACHE = `treinos-${BUILD}`;
const NEVER = new Set(['sw.js', 'precache.json']);

/** 'ignore' (rede normal), 'shell' (a página do app) ou 'asset' (arquivo estático do próprio site). */
function classify(request, scope) {
  if (request.method !== 'GET') return 'ignore';
  if (!request.url.startsWith(scope)) return 'ignore';
  if (request.mode === 'navigate') return 'shell';
  const path = request.url.slice(scope.length).split(/[?#]/)[0];
  return NEVER.has(path) ? 'ignore' : 'asset';
}

if (typeof module !== 'undefined') {
  module.exports = { classify };
} else {
  const scope = () => self.registration.scope;

  self.addEventListener('install', (event) => {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE);
        await cache.add(scope());
        try {
          const res = await fetch(new URL('precache.json', scope()), { cache: 'no-store' });
          if (res.ok) {
            const files = await res.json();
            await cache.addAll(files.map((f) => new URL(f, scope()).toString()));
          }
        } catch {
          // Sem a lista: os arquivos são guardados no primeiro uso.
        }
        await self.skipWaiting();
      })(),
    );
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      (async () => {
        for (const key of await caches.keys()) {
          if (key.startsWith('treinos-') && key !== CACHE) await caches.delete(key);
        }
        await self.clients.claim();
      })(),
    );
  });

  self.addEventListener('fetch', (event) => {
    const kind = classify(event.request, scope());
    if (kind === 'shell') event.respondWith(shell(event.request));
    else if (kind === 'asset') event.respondWith(asset(event.request));
  });

  async function shell(request) {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(request);
      // No GitHub Pages, rotas diretas voltam 404 com o próprio app (404.html): também é a página do app.
      if (res.ok || res.status === 404) await cache.put(scope(), res.clone());
      return res;
    } catch {
      return (await cache.match(scope())) || Response.error();
    }
  }

  async function asset(request) {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(request);
    if (res.ok) await cache.put(request, res.clone());
    return res;
  }
}
