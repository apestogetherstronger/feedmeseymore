// Every game resource, including Three.js and sound, is embedded in the HTML.
// Cache one language-neutral document. The page reads the actual query string.
const game = new URL('fantasygame.html', self.location.href).href;
const prefix = 'recess-quest:' + game + ':';
const version = prefix + '1';
const assets = ['recess-quest.webmanifest','recess-quest-192.png','recess-quest-512.png']
  .map(path => new URL(path, game).href);

async function download() {
  const response = await fetch(game, {cache:'no-cache', redirect:'error'});
  if (!response.ok || !response.headers.get('Content-Type')?.includes('text/html'))
    throw new Error('Game unavailable');
  // Keep the known-good copy on an interrupted transfer or an HTML error page.
  const text = await response.clone().text();
  if (!text.includes('recess.quest.v1') || !text.trimEnd().endsWith('</html>'))
    throw new Error('Invalid game document');
  return response;
}

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(version);
  const page = await download();
  await cache.addAll(assets.map(url => new Request(url, {cache:'reload'})));
  await cache.put(game, page);
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  const old = (await caches.keys()).filter(k => k.startsWith(prefix) && k !== version);
  await Promise.all(old.map(k => caches.delete(k)));
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (assets.includes(req.url)) {
    event.respondWith(caches.match(req,{cacheName:version}).then(hit => hit || fetch(req)));
    return;
  }
  const url = new URL(req.url);
  if (req.mode !== 'navigate' || url.origin + url.pathname !== game) return;
  // Prefer the latest release. On a slow connection allow play after 2 seconds,
  // finishing the update in the background without interrupting the session.
  const saved = caches.match(game,{cacheName:version}).catch(() => null);
  const fresh = download();
  const copy = fresh.then(r => r.clone());
  event.waitUntil(copy.then(async r => (await caches.open(version)).put(game,r)).catch(() => {}));
  event.respondWith((async () => {
    const fallback = saved.then(r => r || Response.error());
    const delay = new Promise(resolve => setTimeout(resolve, 2000));
    const quick = delay.then(async () => (await saved) || fresh);
    return Promise.race([fresh,quick]).catch(() => fallback);
  })());
});
