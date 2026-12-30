// node tests/memory.js [port]   A phone held sideways has little memory: pictures on the graphics card leave no copy behind, the club makes room for a race and comes back, everything is there again after the card has lost it, and a page the browser had to close opens with the simple menu. Needs Playwright and a web server on the port that serves the game.
const { chromium } = require('playwright'), port = process.argv[2] || 8123; let bad = 0; const ok = (c, ...a) => { if (!c) { bad++; console.log('FAIL', ...a); } };
(async () => {
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), size = { width: 667, height: 375 },
    open = async () => { const c = await b.newContext({ viewport: size, screen: size, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }), p = await c.newPage(); p.on('pageerror', e => ok(false, 'error on the page:', e.message)); await p.addInitScript(() => { if (!localStorage.getItem('catspaw')) localStorage.setItem('catspaw', '{"met":"old"}'); }); return p; },
    up = p => p.waitForFunction(() => window.game?.home && !document.getElementById('load'), null, { timeout: 90000 }), until = (p, f, what) => p.waitForFunction(f, null, { timeout: 60000, polling: 200 }).catch(() => ok(false, what));

  const race = async () => {
    const p = await open(); await p.goto(`http://127.0.0.1:${port}/index.html`); await up(p); await until(p, () => window.Ashore?.on, 'the club does not open');
    /** How much is unpacked and on the card at the same time, in MB, and how many pictures of the club are on the card. */
    await p.evaluate(() => {
      window.look = () => { const seen = new Set(); let twice = 0, club = 0; const P = game.renderer.properties, at = t => { if (!t?.isTexture || seen.has(t)) return; seen.add(t); const d = t.source.data; if (P.get(t).__webglTexture && d && (d.close || d.getContext) && d.width * d.height > 512 * 512) twice += d.width * d.height * 4 / 1e6; };
        for (const s of [game.scene, Marina.S.scene]) s.traverse(o => { for (const m of [o.material].flat()) if (m) { for (const k in m) at(m[k]); for (const k in m.uniforms) at(m.uniforms[k].value); } }); for (const t of Object.values(Marina.S.tex)) if (P.get(t).__webglTexture) club++; return { twice: Math.round(twice), club, all: Object.keys(Marina.S.tex).length }; };
      /** Average brightness and variety of the picture. */
      window.sight = () => { Ashore.on ? Marina.draw(.01) : game.draw(.01, .01); const s = game.renderer.domElement, c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(s, 0, 0, 64, 36); return [...g.getImageData(0, 0, 64, 36).data].filter((v, i) => i % 4 < 3); };
      window.apart = (A, B) => A.reduce((s, v, i) => s + Math.abs(v - B[i]), 0) / A.length; });
    const club = await p.evaluate(() => { window.A0 = sight(); return look(); }); ok(club.twice < 5, 'pictures of the club are in memory twice, MB:', club.twice); ok(club.club > 20, 'the club has no pictures', club);
    await p.evaluate(() => { game.openRaces(); game.openBrief('club'); }); await until(p, () => !Marina.awake(), 'the club does not make room while the race is prepared'); await until(p, () => game.rv2?.ripe, 'the other boats are not made ready');
    let q = await p.evaluate(() => look()); ok(q.club === 0, 'behind the race page pictures of the club are still on the card:', q.club); await p.evaluate(() => document.getElementById('bgo').click()); await until(p, () => game.race && game.hot && (game.fc || 0) > 5, 'the race does not start'); await p.waitForTimeout(1500);
    q = await p.evaluate(() => look()); ok(q.club === 0, 'in the race pictures of the club are still on the card:', q.club); ok(q.twice < 5, 'pictures of the race are in memory twice, MB:', q.twice);
    /* a phone takes the graphics card away from a page in the background */
    await p.evaluate(async () => { game.setPause(true); window.C0 = sight(); const x = game.renderer.getContext().getExtension('WEBGL_lose_context'); x.loseContext(); await new Promise(r => setTimeout(r, 300)); x.restoreContext(); }); await p.waitForTimeout(300); await until(p, () => !game.blank && !game.renderer.getContext().isContextLost(), 'the pictures do not come back'); const d = await p.evaluate(() => apart(C0, sight())); ok(d < 9, 'after the card was lost the water looks different by', d);
    await p.evaluate(() => game.goHome()); await until(p, () => Ashore.on && Marina.awake(), 'the club does not come back'); q = await p.evaluate(() => [look(), apart(A0, sight())]); ok(q[0].club >= club.club, 'pictures of the club are missing:', q[0].club, club.club); ok(q[1] < 9, 'the club looks different by', q[1]);
    /* the page about a race is closed again */
    await p.evaluate(() => { game.openRaces(); game.openBrief('club'); }); await until(p, () => !Marina.awake(), 'the second time the club does not make room'); await p.evaluate(() => { document.getElementById('regattas').hidden = true; }); await until(p, () => Marina.awake() && !Ashore.waiting, 'the club does not come back when the race page closes'); await p.context().close();
  };

  const crash = async () => {
    const p = await open(); await p.goto(`http://127.0.0.1:${port}/index.html`); const see = () => p.evaluate(() => [Files.light, Ashore.wanted(game), !document.getElementById('lighter').hidden]); await up(p); ok((await see()).join() === 'false,true,false', 'the first visit is a light one', await see());
    await p.evaluate(() => { const r = Storage.prototype.removeItem; Storage.prototype.removeItem = function (k) { if (k !== 'catspaw-alive') r.call(this, k); }; }); await p.reload(); await up(p); ok((await see()).join() === 'true,false,true', 'after the browser closed the page the club opens again', await see()); ok(await p.evaluate(() => game.ui.club === undefined || game.ui.club === null), 'the choice of the player was changed', await p.evaluate(() => game.ui.club));
    await p.evaluate(() => document.querySelector('#setmenu [data-k=club][data-v="1"]').click()); await until(p, () => window.Ashore.on, 'Settings do not bring the club back'); ok((await see()).join() === 'false,true,false', 'chosen in Settings the club stays away', await see()); await p.reload(); await up(p); ok((await see()).join() === 'false,true,false', 'an ordinary visit is a light one', await see()); await p.context().close();
  };
  await Promise.all([race(), crash()]); await b.close(); console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
