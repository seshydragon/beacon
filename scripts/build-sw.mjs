/**
 * Builds a self-contained offline service worker after `vite build`.
 * Every emitted asset is precached, navigation falls back to the app shell,
 * and stale caches are purged on activation. No runtime CDN is ever required.
 */
import { readdir, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;

async function walk(dir) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await walk(full)));
    else found.push(full);
  }
  return found;
}

const files = await walk(DIST);
const assets = [];
for (const file of files) {
  const rel = '/' + relative(DIST, file).split(sep).join('/');
  if (rel === '/sw.js' || rel === '/asset-manifest.json') continue;
  const info = await stat(file);
  assets.push({ path: rel, size: info.size });
}
assets.sort((a, b) => a.path.localeCompare(b.path));

const version = createHash('sha256')
  .update(assets.map((a) => `${a.path}:${a.size}`).join('|'))
  .digest('hex')
  .slice(0, 12);

await writeFile(
  join(DIST, 'asset-manifest.json'),
  JSON.stringify({ version, generated: new Date().toISOString(), assets: assets.map((a) => a.path) }, null, 2),
);

const sw = `/* Beacon service worker — generated ${new Date().toISOString()} */
const CACHE = 'beacon-${version}';
const ASSETS = ${JSON.stringify(assets.map((a) => a.path), null, 0)};
const SHELL = '/index.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Connector state is live and must never come from a cache. Let the network
  // handle it so a stale containment status cannot appear offline.
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(SHELL, { ignoreVary: true }).then((hit) => hit || caches.match('/', { ignoreVary: true }))
      )
    );
    return;
  }

  // Vite serves assets with a Vary: Origin header, while the precache request and the
  // crossorigin module request carry different Origin headers. ignoreVary keeps
  // the app bootable offline. Never answer an asset miss with the HTML shell —
  // that produces a MIME error and a blank screen.
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((hit) => {
      if (hit) return hit;
      return fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() =>
          new Response('This asset is not available offline.', {
            status: 504,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          })
        );
    })
  );
});
`;

await writeFile(join(DIST, 'sw.js'), sw);
console.log(`Service worker generated: ${assets.length} assets, cache beacon-${version}`);
