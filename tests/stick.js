// node tests/stick.js [port]   A game controller and tilting: a made-up controller goes through the menu, sails, trims and walks in the club. Needs Playwright and a web server on the port that serves the game.
const { chromium } = require('playwright'), port = process.argv[2] || 8123; let bad = 0; const ok = (what, v, ...x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what, ...(v ? [] : x)); };
(async () => {
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (touch, club) => {
    const c = await b.newContext(touch ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true } : { viewport: { width: 1200, height: 760 } }), p = await c.newPage(); p.on('pageerror', e => ok('no error on the page', false, e.message));
    await p.addInitScript(club => {
      localStorage.setItem('catspaw-lang', 'en'); localStorage.setItem('catspaw', JSON.stringify({ met: 'old', ui: { club, gfx: 'low' } }));
      window.PAD = { id: 'Test pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.PAD];
      window.hold = (i, v = 1) => { PAD.buttons[i] = { pressed: v > .1, value: v }; };
    }, club);
    await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForFunction(() => window.game && game.home && !document.getElementById('load'), null, { timeout: 45000 });
    await p.evaluate(() => { window.tick = (s = 1 / 30) => { for (let t = 0; t < s - 1e-6; t += 1 / 30) Stick.step(1 / 30); }; window.tap = i => { hold(i); tick(); hold(i, 0); tick(); }; window.at = () => document.activeElement.id; });
    return p;
  };
  const p = await open(false, false);
  await p.evaluate(() => { game.frame = () => {}; window.run = s => { for (let i = 0; i < s * 30; i++) { Stick.step(1 / 30); game.advance(1 / 30); } }; });
  const f = await p.evaluate(() => { const R = (l, t, w = 100, h = 40) => ({ left: l, top: t, right: l + w, bottom: t + h }), a = [R(0, 0), R(0, 50), R(0, 100), R(120, 50), R(300, 0)]; return [Stick.next(a[0], a, 0, 1), Stick.next(a[1], a, 0, 1), Stick.next(a[1], a, 1, 0), Stick.next(a[3], a, -1, 0), Stick.next(a[0], a, 0, -1), Stick.next(a[0], a, 1, 0)]; });
  ok('the cross goes to the nearest button that way', f.join() === '1,2,3,1,-1,3', f);
  const t = await p.evaluate(() => { const r = Stick.roll; return [r(0, 20, 0), r(60, 0, 0), r(0, -90, 90), r(20, -80, 90), r(-20, 80, 270), r(0, 80, 270)].map(Math.round); }); ok('a phone turned like a steering wheel, upright or on its side', t.join() === '20,0,0,20,20,0', t);
  ok('makes of controllers', await p.evaluate(() => Stick.kind('Wireless Controller (Vendor: 054c Product: 0ce6)') === 'sony' && Stick.kind('Pro Controller (Vendor: 057e)') === 'nintendo' && Stick.kind('Xbox 360 Controller') === 'xbox'));

  let r = await p.evaluate(() => { tap(13); const a = at(); tap(13); const b = at(); tap(12); return [a, b, at(), Stick.on]; }); ok('in the menu: first Set sail, then down and up', r[0] === 'sail' && r[1] === 'racing' && r[2] === 'sail' && r[3], r);
  r = await p.evaluate(() => { document.getElementById('set2').focus(); tap(0); const o = !document.getElementById('settings').hidden; const tab = () => document.querySelector('#settabs [aria-selected=true]').id; const a = tab(); tap(5); const b = tab(); tap(5); const c = tab(); tap(1); return [o, a, b, c, document.getElementById('settings').hidden]; }); ok('Settings: open, next tab, back', r[0] && r[1] === 't-sail' && r[2] === 't-gfx' && r[3] === 't-ctl' && r[4], r);
  r = await p.evaluate(() => { document.getElementById('sail').focus(); tap(0); return [game.home, Keys.of('in'), Keys.of('up'), document.getElementById('steerkeys').textContent]; }); ok('A sets sail, and the tips name the buttons', !r[0] && r[1] === 'RT' && r[2] === 'A' && /left stick/.test(r[3]), r);

  await p.evaluate(() => { window.deg = () => game.me.heading * 180 / Math.PI; window.sail = (a, kn = 10) => { game.setWind(kn); game.me.reset(0, 0, game.wind.from - a * Math.PI / 180); game.me.settle(game.wind.from); game.course = undefined; game.turn = undefined; }; });
  r = await p.evaluate(() => { sail(80); const a = deg(); PAD.axes[0] = .8; run(1.5); const b = deg(); PAD.axes[0] = 0; run(1); const g = game.pad; const c = deg(); run(1.5); return [b - a, g, Math.abs(deg() - c)]; }); ok('the stick steers, and let go she holds her course', r[0] > 8 && r[1] === undefined && r[2] < 3, r);
  r = await p.evaluate(() => { sail(80); const c = game.me.ctl; c.autoSheet = false; c.sheet = .5; hold(7, .5); run(.5); const half = c.sheet - .5; hold(7, 1); run(.5); const full = c.sheet - .5 - half; hold(7, 0); hold(6); run(.4); hold(6, 0); return [half, full, c.sheet]; }); ok('the triggers haul, half in at half the speed', r[0] > .05 && r[1] > 1.6 * r[0] && r[2] < .5 + r[0] + r[1], r);
  r = await p.evaluate(() => { tap(5); const id = game.line.id, v = game.me.ctl.vang; game.me.ctl.vang = .3; hold(7); run(.5); hold(7, 0); const w = game.me.ctl.vang; tap(1); return [id, w, game.inHand()]; }); ok('RB takes the vang, B the mainsheet again', r[0] === 'vang' && r[1] > .4 && r[2] === 'sheet', r);
  r = await p.evaluate(() => { game.me.ctl.autoHike = false; game.me.ctl.hike = .4; hold(0); run(.6); const h = game.me.ctl.hike; hold(0, 0); run(1.2); const a = game.cams.az; PAD.axes[2] = .9; run(.3); PAD.axes[2] = 0; const m = game.cams.mode; tap(3); return [h, game.me.ctl.hike, game.cams.az - a, m, game.cams.mode]; }); ok('A hikes, the right stick looks around, Y changes the view', r[0] > .8 && r[1] < r[0] && r[4] === r[3] + 1, r);
  r = await p.evaluate(() => { game.me.capsized = 0; tap(9); const a = game.paused; tap(9); const b = game.paused; tap(8); const m = Stick.menu(); tick(); hold(13); tick(); hold(13, 0); tick(); const e = !!document.activeElement.closest('#more'); tap(1); return [a, b, m, e, Stick.menu()]; }); ok('Menu pauses, View opens the menu of the water', r[0] && !r[1] && r[2] === 'more' && r[3] && r[4] === null, r);
  await p.mouse.move(300, 300); await p.mouse.move(340, 320); ok('after the mouse the keys are named again', await p.evaluate(() => !Stick.on && Keys.of('in') === 'W')); await p.close();

  const q = await open(true, false); await q.evaluate(() => { PAD.connected = false; game.frame = () => {}; window.run = s => { for (let i = 0; i < s * 30; i++) { Stick.step(1 / 30); game.advance(1 / 30); } }; });
  r = await q.evaluate(async () => {
    const say = (beta, gamma) => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta, gamma })), settle = (b, c) => { for (let i = 0; i < 30; i++) say(b, c); }; const seen = !document.getElementById('tiltbox').hidden; await Stick.tilt(true); game.setSail(false); game.setWind(10); const m = game.me, deg = () => m.heading * 180 / Math.PI;
    const s = screen.orientation.angle, tilt = d => s === 90 ? settle(d, -80) : s === 270 ? settle(-d, 80) : settle(0, d); m.reset(0, 0, game.wind.from - 1.4); m.settle(game.wind.from); tilt(0); run(1); const a = deg(); run(1); const b = deg(); tilt(16); run(1.5); const c = deg(); tilt(0); run(1); return [seen, s, b - a, c - b, game.pad, game.ui.tilt];
  }); ok('a tilted phone steers', r[0] && Math.abs(r[2]) < 3 && r[3] > 8 && r[4] === undefined && r[5], r); await q.close();

  const w = await open(false, true); await w.waitForFunction(() => window.Ashore && Ashore.on, null, { timeout: 60000 }).catch(() => {});
  r = await w.evaluate(async () => { const M = Ashore.me, wait = n => new Promise(f => setTimeout(f, n)), x = M.x, z = M.z, y = M.yaw; PAD.axes[1] = -1; await wait(1500); PAD.axes[1] = 0; const d = Math.hypot(M.x - x, M.z - z); PAD.axes[2] = .8; await wait(700); PAD.axes[2] = 0; await wait(300); const t = Math.abs(M.yaw - y); hold(9); await wait(300); hold(9, 0); await wait(200); return [Ashore.on, d, t, !document.getElementById('clist').hidden]; });
  ok('in the club: walk, look, menu', r[0] && r[1] > .3 && r[2] > .1 && r[3], r);
  await b.close(); console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
})();
