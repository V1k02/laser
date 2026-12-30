// node tests/start.js [port] [en|sk|de]   A newcomer's first visit in a browser: the question, the first lesson with the sail set for them, and the way back to their own settings afterwards;
// a race that nobody finishes ends by itself, leaving one asks first; a guest is told where the progress is kept, and the privacy page can be reached. Needs Playwright.
const { chromium } = require('playwright'), port = process.argv[2] || 8123, lang = process.argv[3] || 'en'; let bad = 0;
const ok = (c, ...m) => { if (!c) { bad++; console.log('FAIL', ...m); } };
(async () => {
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const visit = async saved => {
    const c = await b.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }), p = await c.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => ok(false, 'error on the page:', e.message));
    await p.addInitScript(([l, s]) => { localStorage.setItem('catspaw-lang', l); if (s && !localStorage.getItem('catspaw')) localStorage.setItem('catspaw', s); }, [lang, saved]);
    await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForFunction(() => window.game && window.Hello && !document.getElementById('load'));
    await p.evaluate(() => { window.$ = id => document.getElementById(id); game.frame = () => {}; window.run = s => { for (let i = 0; i < s * 30; i++) game.advance(1 / 30); game.hud(.1); }; window.race = () => { game.goHome(); game.setSail({ C: COURSES.club }); }; });
    return p;
  };
  const simple = { ui: { club: false, gfx: 'low' } }, AUTO = ['autoSheet', 'autoVang', 'autoCunningham', 'autoOuthaul'];

  /* a newcomer */
  let p = await visit(JSON.stringify({ ...simple, met: '' })), r;
  ok(await p.isVisible('#hello'), 'the first visit asks'); await p.keyboard.press('w'); await p.click('#hnew');
  r = await p.evaluate(A => [game.met, game.level?.L.n, A.every(k => game.me.ctl[k]), $('hello').hidden], AUTO); ok(r[0] === 'new' && r[1] === 1 && r[2] && r[3], 'a newcomer starts in the first lesson with the sail set', r);
  r = await p.evaluate(A => { game.openLevel(1); game.tryLevel(); game.goHome(); game.settings(true); const v = [A.every(k => game.me.ctl[k]), ['sheet', 'vang', 'cunningham', 'outhaul'].every(i => $('a-' + i).checked)]; game.settings(false); return v; }, AUTO); ok(r[0] && r[1], 'a lesson leaves the settings, and what they show, as they were', r);
  ok(await p.isVisible('#hnext'), 'the menu offers the next lesson'); await p.reload(); await p.waitForFunction(() => window.Hello); ok(!(await p.isVisible('#hello')), 'it asks only once'); await p.context().close();

  /* a sailor, and somebody who has played before */
  p = await visit(JSON.stringify({ ...simple, met: '' })); await p.click('#hold'); r = await p.evaluate(A => [game.met, game.home && !game.level, A.some(k => game.me.ctl[k])], AUTO); ok(r[0] === 'old' && r[1] && !r[2], 'a sailor keeps every rope', r); await p.context().close();
  p = await visit(JSON.stringify(simple)); ok(!(await p.isVisible('#hello')), 'a saved game is not asked');

  /* a race nobody sails, and the way out of one */
  r = await p.evaluate(() => { race(); $('gohome').click(); return [!!game.home, game.log.length]; }); ok(r[0] && !r[1], 'before the gun you may just go', r);
  r = await p.evaluate(() => { race(); game.race.t = 5; run(.1); $('gohome').click(); const a = [!$('quit').hidden, game.paused]; $('qstay').click(); const c = [!!game.race, game.paused, $('quit').hidden]; $('race').click(); $('qgo').click(); return [a, c, !game.race, game.log.map(L => L.q)]; });
  ok(r[0][0] && r[0][1] && r[1][0] && !r[1][1] && r[1][2] && r[2] && r[3].join() === '3', 'leaving a race asks first and is noted as retired', JSON.stringify(r));
  r = await p.evaluate(() => { race(); game.race.t = 300; game.rivals[0].done = 300; game.race.order.push(game.rivals[0].name); run(.2); const end = game.race.end, words = $('clock').textContent; game.race.t = end - .05; run(4); for (let i = 0; i < 30; i++) game.hud(.1); return [end, words, game.race.dnf, game.log.at(-1).q, !$('over').hidden, $('over').innerText, Shop.earned(game), game.race.rec.over]; });
  ok(r[0] === 480 && /3:0|2:59/.test(r[1]) && r[2] && r[3] === 2 && r[4] && /3:00/.test(r[5]) && r[6] === 0 && r[7], 'the race closes some time after the first boat', JSON.stringify(r));

  /* where the progress is kept */
  r = await p.evaluate(() => { const none = Hello.guest(game); game.goHome(); game.openLevel(0); game.tryLevel(); game.level.run.result = () => [3, '']; game.levelDone(); return [none, Hello.guest(game), $('resultk').hidden]; }); ok(!r[0] && r[1] && !r[2], 'a guest with something to lose is told', r);
  await p.click('#resultk'); await p.click('#kjoin'); ok(await p.isVisible('#a-age') && await p.evaluate(() => $('a-age').required && !Hello.guest(game) && $('result').hidden), 'it leads to a new account, which asks for the age'); await p.click('#accform .lnk[data-page=privacy]');
  ok(await p.evaluate(() => $('smain').querySelectorAll('h4').length > 7 && !!$('smain').querySelector('a[href*="issues"]')), 'the privacy page opens');
  await p.evaluate(() => { Clubhouse.close(); game.openRaces(); Rooms.open(); }); await p.click('#rpriv'); ok(await p.isVisible('#smain'), 'and from the online races too');
  await b.close(); console.log(bad ? `${bad} FAILED` : `all ok (${lang})`); process.exit(bad ? 1 : 0);
})();
