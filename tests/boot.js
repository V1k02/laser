// node tests/boot.js [port]   The game that cannot start says why, in both languages, and starts when it is tried again. Needs Playwright and a web server on the port that serves the game.
const { chromium } = require('playwright'), port = process.argv[2] || 8123; let bad = 0; const ok = (what, v, ...x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what, ...(v ? [] : x)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (lang, before, route) => {
    const c = await b.newContext({ viewport: { width: 390, height: 780 }, serviceWorkers: 'block' }), p = await c.newPage(); await p.addInitScript(l => { localStorage.setItem('catspaw-lang', l); if (!localStorage.getItem('catspaw')) localStorage.setItem('catspaw', JSON.stringify({ met: 'old', ui: { club: false, gfx: 'low', sharp: 50, shadow: false, mirror: false } })); }, lang);
    if (before) await p.addInitScript(before); if (route) await p.route(route, r => r.abort()); await p.goto(`http://127.0.0.1:${port}/index.html`); return p;
  }, says = p => p.waitForFunction(() => [...document.querySelectorAll('#load [data-why]')].find(e => !e.hidden)?.textContent, null, { timeout: 40000 }).then(h => h.jsonValue()).catch(() => ''), button = p => p.evaluate(() => { const b = document.getElementById('retry'); return !b.hidden && document.activeElement === b ? b.textContent : ''; });
  const runs = p => p.waitForFunction(() => window.game && !document.getElementById('load'), null, { timeout: 45000 }).then(() => true, () => false);

  let p = await open('en', null, '**/three.module*.js'); ok('without a part of the program: the connection', /did not arrive/.test(await says(p))); ok('with a button', await button(p) === 'Try again'); await p.screenshot({ path: process.env.PIC || '/dev/null', type: 'png' }).catch(() => {});
  await p.unroute('**/three.module*.js'); await p.click('#retry'); ok('and it starts when the connection is back', await runs(p)); ok('and forgets that it failed', await p.evaluate(() => sessionStorage.getItem('catspaw-retry')) === null); await p.context().close();
  p = await open('sk', null, '**/js/school.js'); ok('without one of its own scripts, in Slovak', /nestiahla/.test(await says(p))); ok('the button too', await button(p) === 'Skúsiť znova'); await p.context().close();
  p = await open('en', () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : g.call(this, k, ...a); }; }); ok('without 3D: the settings of the browser', /hardware acceleration/.test(await says(p))); await p.context().close();
  p = await open('en', () => { addEventListener('DOMContentLoaded', () => { window.Game = class { constructor() { throw new Error('made to fail'); } }; }); }); ok('anything else: what happened stands below', /could not start/.test(await says(p)) && /made to fail/.test(await p.textContent('#fault')));
  await p.evaluate(() => caches.open('catspaw-files').then(c => c.put('/x', new Response('x')))); await p.click('#retry'); await says(p); ok('the first try keeps the files', await p.evaluate(() => caches.has('catspaw-files'))); await p.click('#retry'); await p.waitForTimeout(400); await says(p); ok('the second throws them away', !await p.evaluate(async () => (await caches.open('catspaw-files')).match('/x'))); await p.context().close();
  console.log(bad ? `${bad} wrong` : 'all ok'); await b.close(); process.exit(bad ? 1 : 0);
})();
