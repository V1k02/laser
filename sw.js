/* Lets the game open without a connection. It keeps the page, its scripts, Three.js and the fonts; the big files (boats, club, map) are kept by js/files.js.
 * With a connection everything comes from the host as usual, so an update is there at once. Only when the page itself cannot be fetched, or takes too long,
 * the copy is used, and then for the whole visit, so that an old page never runs new scripts. The game registers it from js/device.js. */
'use strict';
const NAME = 'catspaw-page', PAGE = new URL('./', self.registration.scope).href, WAIT = 4000;
const BIG = /\/(club|atlas)\/|\.bin($|\?)|\/tests\/|\/blender\/|\/tools\//;
const visits = new Map();                                           // for each open page: does it live from the copy?

const mine = u => u.startsWith(PAGE) && !BIG.test(u);
const plain = u => u.replace(/[?#].*$/, '').replace(/index\.html$/, '');      // a link into a room has its code behind the #, and is the same page

async function keep(url, r) { if (!r || !r.ok || r.type === 'opaque') return; try { await (await caches.open(NAME)).put(url, r); } catch (e) { /* the device is full: then not */ } }
const kept = async url => (await caches.open(NAME)).match(url);

async function page(e) {
  const url = plain(e.request.url), copy = await kept(url), id = e.resultingClientId, from = old => { if (id) { visits.set(id, old); if (visits.size > 20) visits.delete(visits.keys().next().value); } };
  const net = fetch(e.request); if (!copy) { from(false); return net; }
  const r = await Promise.race([net.catch(() => null), new Promise(ok => setTimeout(ok, WAIT, null))]);
  if (r && r.ok) { from(false); e.waitUntil(keep(url, r.clone())); return r; }
  from(true); return copy;
}
async function part(e) {
  const url = plain(e.request.url), old = visits.get(e.clientId); if (old) { const c = await kept(url); if (c) return c; }
  try { const r = await fetch(e.request); if (r.ok) e.waitUntil(keep(url, r.clone())); return r; } catch (x) { const c = await kept(url); if (c) return c; throw x; }
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || !mine(q.url) || q.headers.has('range')) return;
  if (q.mode === 'navigate') { if (plain(q.url) === PAGE) e.respondWith(page(e)); return; }
  e.respondWith(part(e));
});
/* The page tells which files it is made of: those of the first visit came before there was anybody to keep them, and those of an older version can go. */
self.addEventListener('message', e => {
  const m = e.data || {}, from = e.source; if (m.k !== 'files' || !Array.isArray(m.list)) return;
  e.waitUntil((async () => {
    const want = [...new Set([PAGE, ...m.list.filter(u => typeof u === 'string' && mine(u)).map(plain)])], c = await caches.open(NAME); let all = true;
    if (visits.get(from?.id) !== true) {
      for (const u of want) if (!await c.match(u)) { try { const r = await fetch(u); r.ok ? await c.put(u, r) : all = false; } catch (x) { all = false; } }
      if (all) { const now = new Set(want); for (const r of await c.keys()) if (!now.has(r.url)) await c.delete(r); }
    }
    from?.postMessage({ k: 'files', all });
  })());
});
