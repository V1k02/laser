// node tests/reel.js [port]   A race is kept in the browser, stands in the profile, is watched again and becomes a picture without names. Needs Playwright and a web server on the port that serves the game.
const { chromium } = require('playwright'), port = process.argv[2] || 8123; let bad = 0; const ok = (what, v, ...x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what, ...(v ? [] : x)); };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); p.on('pageerror', e => ok('no error on the page', false, e.message));
  await p.addInitScript(() => { if (localStorage.getItem('catspaw')) return; localStorage.setItem('catspaw-lang', 'en'); localStorage.setItem('catspaw', JSON.stringify({ met: 'old', ui: { club: false, gfx: 'low', sharp: 50, shadow: false, mirror: false } })); });
  const ready = () => p.waitForFunction(() => window.game && game.home && !document.getElementById('load'), null, { timeout: 45000 });
  await p.goto(`http://127.0.0.1:${port}/index.html`); await ready();
  const race = await p.evaluate(async () => {
    window.requestAnimationFrame = () => 0; game.startRace(COURSES.club); const R = game.race; for (let n = 1; !R.rec?.over && n < 60000; n++) { game.advance(1 / 30); if (n % 600 === 0) await new Promise(f => setTimeout(f, 0)); }
    await new Promise(f => setTimeout(f, 800)); return { over: R.rec.over, twice: R.reel, n: R.rec.t.length, names: R.rec.boats.slice(1).map(q => q.name) };
  });
  ok('the race came to its end', race.over); ok('kept with the last boats in', race.twice === 2);
  const list = await p.evaluate(() => Reel.list()); ok('one race is kept', list.length === 1, list.length); ok('with its wind, boat and number of boats', list[0].r === 'club' && list[0].b === 4 && list[0].n === race.n && list[0].kn > 3, JSON.stringify(list[0]).slice(0, 200));
  const words = await p.evaluate(async () => {
    const said = [], real = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { said.push(String(t)); return real.call(this, t, ...a); };
    await Reel.now(game); CanvasRenderingContext2D.prototype.fillText = real; const i = document.getElementById('sharepic'); for (let k = 0; k < 40 && !i.naturalWidth; k++) await new Promise(f => setTimeout(f, 50)); return { said, w: i.naturalWidth, h: i.naturalHeight, open: !document.getElementById('share').hidden, file: document.getElementById('sharesave').download };
  });
  ok('the picture is there to be saved', words.open && words.w === 1200 && words.h === 630 && /^catspaw-.+\.png$/.test(words.file), JSON.stringify(words)); ok('no name of a rival is on it', !words.said.some(t => race.names.some(n => t.includes(n))), words.said.join('|')); ok('the race is', words.said.includes('Club race'), words.said.join('|'));
  await p.keyboard.press('Escape'); ok('Esc closes the picture', await p.evaluate(() => document.getElementById('share').hidden));
  await p.evaluate(async () => { for (let i = 0; i < 12; i++) { game.race.day = Date.now() + 1000 * i; game.race.kept = 0; await Reel.keep(game); } }); ok('never more than ten', (await p.evaluate(() => Reel.list())).length === 10);
  await p.reload(); await ready(); await p.evaluate(() => Clubhouse.open(game, 'results')); await p.waitForSelector('[data-do=watch]'); ok('ten races to watch in the profile', await p.locator('[data-do=watch]').count() === 10);
  await p.locator('[data-do=watch]').first().click(); await p.waitForFunction(() => !document.getElementById('replay').hidden && document.querySelectorAll('#rnow li').length === 4); ok('watched again with all four boats', true);
  ok('and the way back says Close', await p.evaluate(() => document.getElementById('rclose').textContent) === 'Close'); await p.click('#rplay'); const a = await p.textContent('#rclock'); await p.waitForTimeout(1500); ok('it plays', await p.textContent('#rclock') !== a, a);
  await p.keyboard.press('Escape'); ok('back in the profile', await p.evaluate(() => document.getElementById('replay').hidden && !document.getElementById('site').hidden));
  await p.evaluate(async () => { game.adopt({ profile: {}, log: [], stars: {}, bests: {}, gain: {}, have: {} }); await new Promise(f => setTimeout(f, 400)); }); ok('gone when somebody logs out', (await p.evaluate(() => Reel.list())).length === 0);
  console.log(bad ? `${bad} wrong` : 'all ok'); await b.close(); process.exit(bad ? 1 : 0);
})();
