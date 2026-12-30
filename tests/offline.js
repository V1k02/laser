// node tests/offline.js   The game without a connection: it keeps itself on the device, opens from there when the host is gone, slow or broken, and takes an update at once. Serves the game itself, on a free port. Needs Playwright.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let bad = 0; const ok = (c, ...a) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', ...a); }, TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', json: 'application/json', webmanifest: 'application/manifest+json', bin: 'application/octet-stream', wasm: 'application/wasm' };
/** The host: on, gone (cuts every connection), or slow. stamp: which version of the game it has. */
const host = { mode: 'on', stamp: 'one', asked: [] }, server = http.createServer(async (q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u.endsWith('/') ? u + 'index.html' : u); host.asked.push(u); if (host.mode === 'gone') return q.socket.destroy(); if (host.mode === 'slow') await new Promise(ok => setTimeout(ok, 15000));
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(f); if (u === '/') b = Buffer.from(b.toString().replace('<body', `<body data-page="${host.stamp}"`)); if (u === '/js/i18n.js') b = Buffer.from(b + `\nwindow.STAMP = '${host.stamp}';`);
  r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'text/plain', 'cache-control': 'no-store' }); r.end(b);
});
(async () => {
  await new Promise(f => server.listen(0, '127.0.0.1', f)); const at = `http://127.0.0.1:${server.address().port}/?offline`;
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), c = await b.newContext({ viewport: { width: 700, height: 420 }, locale: 'en-GB' });
  await c.addInitScript(() => { if (!localStorage.getItem('catspaw')) localStorage.setItem('catspaw', JSON.stringify({ met: 'old', ui: { club: false, gfx: 'low', sharp: 50, shadow: false, mirror: false, v: 2 } })); });
  const visit = async (url = at) => { const p = await c.newPage(), E = []; p.on('pageerror', e => E.push(e.message)); const t0 = Date.now(); await p.goto(url, { waitUntil: 'commit', timeout: 40000 }).catch(e => E.push(e.message)); const up = await p.waitForFunction(() => window.game && !document.getElementById('load'), null, { timeout: 40000 }).then(() => true, () => false); return { p, E, up, s: (Date.now() - t0) / 1000, v: up ? await p.evaluate(() => [document.body.dataset.page, window.STAMP].join()) : '' }; };
  const kept = p => p.waitForFunction(() => Device.offline, null, { timeout: 40000 }).then(() => true, () => false);
  let q = await visit(); ok(q.up && !q.E.length, 'first visit', q.E); ok(await kept(q.p), 'the game keeps itself on the device');
  const has = await q.p.evaluate(async () => (await (await caches.open('catspaw-page')).keys()).map(r => new URL(r.url).pathname)); ok(has.includes('/') && has.includes('/js/game.js') && has.some(u => /three\.module/.test(u)) && has.filter(u => /woff2/.test(u)).length > 7, 'page, scripts, Three.js and fonts', has.length, 'files'); ok(!has.some(u => /\/(club|atlas)\/|\.bin$|\/tests\//.test(u)), 'the big files are kept only once, by js/files.js');
  await q.p.evaluate(() => { game.settings(true); game.showTab('show'); }); ok(await q.p.isVisible('#offnote'), 'the settings say so'); await q.p.close();
  host.mode = 'gone'; q = await visit(); ok(q.up && !q.E.length, 'the host is gone: the game opens', q.s.toFixed(1) + ' s', q.E);
  ok(q.up && await q.p.evaluate(async () => { game.setSail(false); await new Promise(r => setTimeout(r, 1500)); return !game.home; }), 'and sails'); await q.p.close();
  q = await visit(at + '#room=ABCD'); ok(q.up, 'also with something behind the #'); await q.p.close();
  host.mode = 'on'; host.stamp = 'two'; q = await visit(); ok(q.v === 'two,two', 'an update is there on the next visit', q.v); await kept(q.p); await q.p.waitForTimeout(500); await q.p.close();
  host.mode = 'slow'; host.stamp = 'three'; q = await visit(); ok(q.up && q.v === 'two,two' && q.s < 13, 'a slow host: after four seconds the copy opens, page and scripts of the same version', q.v, q.s.toFixed(1) + ' s'); await q.p.close();
  host.mode = 'gone'; q = await visit(); ok(q.v === 'two,two', 'the copy is still whole', q.v); await q.p.close();
  host.mode = 'on'; q = await visit(); ok(q.v === 'three,three', 'and the new version comes when the host answers again', q.v); await q.p.close();
  console.log(bad ? `${bad} FAILED` : 'all ok'); await b.close(); server.closeAllConnections(); server.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e.message.slice(0, 500)); process.exit(1); });
