// Intermountain web app: keeps the app working offline and serves installed games from this computer.
const BUILD = "f8ceb3d012";
const SHELL = ["./","app.webmanifest","art/icon.png","art/lexington.png","art/redeye.png","art/studio.png","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","launcher.js","mods-example/MODDING.md","mods-example/rush-hour/mod.js","mods-example/rush-hour/mod.json","web/boot.js","web/config.js","web/game-bridge.js","web/shim.js","web/web.css"];          // the app's own files (list made by build-web.js)
const OFFICIAL = ["red-eye","lexington-concord","red-eye-playtest","intermountain-studio"];    // Intermountain Games' own games; everything else is walled off
const SHELL_CACHE = 'iml-shell-' + BUILD, GAMES = 'iml-games-v1';
const SCOPE = () => new URL(self.registration.scope);
// Store games from other devs: no internet, no Launcher, no account, own opaque origin
const WALLED = "sandbox allow-scripts allow-pointer-lock; default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' data: blob:; style-src 'unsafe-inline' data: blob:; img-src data: blob:; media-src data: blob:; font-src data: blob:; connect-src data: blob:; worker-src blob: data:; frame-src 'none'; form-action 'none'; base-uri 'none'";

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(SHELL_CACHE);
  await c.addAll(SHELL.map(u => new Request(new URL(u, SCOPE()).href, { cache: 'reload' })));
  if (!self.registration.active) await self.skipWaiting();   // very first install: start right away
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('iml-shell-') && k !== SHELL_CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), scope = SCOPE();
  if (u.origin !== scope.origin || e.request.method !== 'GET' || !u.pathname.startsWith(scope.pathname)) return;
  const rel = u.pathname.slice(scope.pathname.length);
  const m = /^play\/([a-z0-9-]{2,40})\/([a-z0-9._-]+)$/.exec(rel);
  if (m) { e.respondWith(playFile(m[1], m[2])); return; }
  if (/^(games|sealed)\//.test(rel) || rel === 'version.json' || rel === 'three.min.js') return;   // always from the internet
  const key = rel === '' || rel === 'index.html' ? scope.href : u.origin + u.pathname;
  e.respondWith((async () => {
    const hit = await caches.match(key, { cacheName: SHELL_CACHE });
    if (hit) return hit;
    try { return await fetch(e.request); } catch { return new Response('Offline', { status: 503 }); }
  })());
});

async function playFile(id, file) {
  const c = await caches.open(GAMES);
  const official = OFFICIAL.includes(id);
  if (!official && file !== 'index.html') return new Response('', { status: 404 });
  const r = await c.match(new URL(`play/${id}/${file}`, SCOPE()).href);
  if (!r) return new Response('<!doctype html><meta charset="utf-8"><body style="background:#000;color:#ccc;font:16px system-ui;display:grid;place-items:center;height:100vh;margin:0">This game isn\'t installed. Install it in the Intermountain Launcher.', { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  if (official) return r;
  const h = new Headers(r.headers); h.set('Content-Security-Policy', WALLED); h.set('Cache-Control', 'no-store');
  return new Response(r.body, { status: 200, headers: h });
}
