// node tests/steer.js [port] [en|sk|de]   Steering with a thumb: real touches on the dial of a phone and a tablet, tacking with it, rope and helm at once, the real-tiller setting, and that nothing lies on the dial on any screen. Needs Playwright and a web server on the port that serves the game.
const { chromium } = require('playwright'), port = process.argv[2] || 8123, lang = process.argv[3] || 'en'; let bad = 0; const ok = (c, ...a) => { if (!c) { bad++; console.log('FAIL', ...a); } };
const SCREENS = { 'phone': [390, 844], 'small phone': [360, 640], 'phone on its side': [844, 390], 'small phone on its side': [667, 375], 'tablet': [820, 1180], 'tablet on its side': [1180, 820], 'small tablet on its side': [1024, 768] };
(async () => {
  const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const open = async (size, touch) => {
    const c = await b.newContext({ viewport: { width: size[0], height: size[1] }, isMobile: touch, hasTouch: touch }), p = await c.newPage(); p.on('pageerror', e => ok(false, 'error on the page:', e.message));
    await p.addInitScript(l => { localStorage.setItem('catspaw-lang', l); if (!localStorage.getItem('catspaw')) localStorage.setItem('catspaw', JSON.stringify({ ui: { club: false, gfx: 'low' } })); }, lang); await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForFunction(() => window.game && !document.getElementById('load'), null, { timeout: 25000 });
    /* time runs only when the test says so, and nothing is drawn but the dial */
    await p.evaluate(() => { game.frame = () => {}; game.setSail(false); window.run = s => { for (let i = 0; i < s * 30; i++) { game.advance(1 / 30); if (window.TOUCH_UI) Helm.draw(game, 1 / 30); } }; window.sail = (a, kn = 10) => { const m = game.me; game.setWind(kn); m.reset(0, 0, game.wind.from - a * Math.PI / 180); m.settle(game.wind.from); game.course = game.turn = undefined; m.ctl.sheet = m.idealSheet(); m.ctl.autoSheet = true; run(3); }; window.deg = () => game.me.heading * 180 / Math.PI; });
    return [p, await c.newCDPSession(p)];
  };
  const box = (p, id) => p.evaluate(i => { const r = document.getElementById(i).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2 }; }, id), touch = (s, type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const turn = p => p.evaluate(() => { const a = deg(); run(1.5); return Phys.wrap((deg() - a) * Math.PI / 180) * 180 / Math.PI; });

  const [p, s] = await open(SCREENS.phone, true), d = await box(p, 'helm'), y = d.y + d.h * .35, R = d.w / 290 * 108;
  await p.evaluate(() => sail(70)); await touch(s, 'touchStart', [d.cx + 6, y]); let t = await turn(p); ok(Math.abs(t) < 3, 'a thumb laid in the middle turns the boat', t);
  await touch(s, 'touchMove', [d.cx + 6 - R * .7, y]); t = await turn(p); let x = await p.evaluate(() => Helm.x); ok(t < -8, 'left does not turn left', t); ok(Math.abs(x + .7) < .03, 'the grip is not under the thumb', x);
  await touch(s, 'touchEnd'); await p.evaluate(() => run(1.5)); t = await turn(p); x = await p.evaluate(() => Helm.x); ok(Math.abs(t) < 3 && Math.abs(x) < .01, 'let go, she does not go straight on', t, x);
  await p.evaluate(() => sail(70)); await touch(s, 'touchStart', [d.cx + R * .8, y + 20]); t = await turn(p); x = await p.evaluate(() => Helm.x); ok(t > 8 && Math.abs(x - .8) < .03, 'the grip does not come to a thumb at the side', t, x); await touch(s, 'touchMove', [d.cx + R * 3, y - 90]); await p.evaluate(() => run(.5)); x = await p.evaluate(() => Helm.x); ok(x > .97 && x <= 1, 'the grip leaves its groove', x); await touch(s, 'touchEnd');
  for (const side of [1, -1]) {                                      // a tack: hold it over until the bow is through, then let go
    await p.evaluate(a => sail(a), 46 * side); await touch(s, 'touchStart', [d.cx, y]); await touch(s, 'touchMove', [d.cx + R * side, y]); const r = await p.evaluate(k => { let t = 0; while (game.me.twa * k > -10 * Math.PI / 180 && t < 9) { run(.1); t += .1; } return [t, game.me.twa * 180 / Math.PI]; }, side); await touch(s, 'touchEnd');
    const e = await p.evaluate(() => { run(7); return [game.me.twa * 180 / Math.PI, game.me.capsized]; }); ok(r[0] < 8 && !e[1] && -e[0] * side > 36 && -e[0] * side < 62, 'no tack with the dial', side, r, e);
  }
  const c = await box(p, 'cord'); await p.evaluate(() => { sail(70); game.me.ctl.autoSheet = false; game.me.ctl.sheet = .5; run(.2); }); const g = await p.evaluate(() => game.gripY()), was = await p.evaluate(() => game.me.ctl.sheet); await touch(s, 'touchStart', [d.cx - R * .6, y, 1]); await touch(s, 'touchStart', [d.cx - R * .6, y, 1], [c.cx, c.y + g, 2]); await touch(s, 'touchMove', [d.cx - R * .6, y, 1], [c.cx, c.y + g + 40, 2]); t = await turn(p); const now = await p.evaluate(() => game.me.ctl.sheet); ok(t < -5 && now > was + .03, 'rope and helm do not work at once', t, was, now); await touch(s, 'touchEnd');
  await p.evaluate(() => { document.getElementById('a-push').click(); sail(70); }); await touch(s, 'touchStart', [d.cx, y]); await touch(s, 'touchMove', [d.cx + R * .7, y]); t = await turn(p); ok(t < -8, 'the tiller pushed right does not turn the boat left', t); await touch(s, 'touchEnd');
  await p.evaluate(() => { document.getElementById('a-push').click(); game.ui.pad = 80; game.applyUI(); }); const e = await box(p, 'helm'); ok(Math.abs(e.w / d.w - .8) < .01, 'the size setting does nothing', d.w, e.w); await p.evaluate(() => sail(70)); await touch(s, 'touchStart', [e.cx + R * .4, e.y + 40]); await p.evaluate(() => run(.5)); x = await p.evaluate(() => Helm.x); ok(Math.abs(x - .5) < .03, 'made smaller, the grip is not under the thumb', x); await touch(s, 'touchEnd'); await p.evaluate(() => { game.ui.pad = 100; game.applyUI(); });

  /* nothing on top of the dial, at sea, in a race and in training */
  for (const [name, [width, height]] of Object.entries(SCREENS)) for (const flip of [false, true]) {
    await p.setViewportSize({ width, height });
    for (const m of ['sea', 'race', 'level']) {
      const hit = await p.evaluate(async ([m, flip]) => {
        const $ = i => document.getElementById(i); game.ui.flip = flip; game.applyUI(); if (m === 'sea') { game.goHome(); game.setSail(false); } else if (m === 'race') game.startRace(COURSES.club); else { game.goHome(); game.openLevel(4); game.tryLevel(); } run(.2); game.nav = game.race ? game.guidance() : null; game.hud(.1); game.resize(); await new Promise(r => requestAnimationFrame(r)); game.hud(.1);
        const box = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, h = box($('helm')), w = h[2] - h[0], out = []; if (w < 150) out.push('no dial'); if (h[0] < 0 || h[3] > innerHeight || h[2] > innerWidth) out.push('off the screen');
        /* the groove and the ring, seven points along each */
        const pts = []; for (const [r, a] of [[150, 46], [184, 50]]) for (let i = -3; i <= 3; i++) { const q = i / 3 * a * Math.PI / 180, k = w / 290; pts.push([h[0] + w / 2 + Math.sin(q) * r * k, h[1] + (194 - Math.cos(q) * r) * k]); }
        for (const id of ['air', 'left', 'pull', 'cutbox', 'top', 'say']) for (const e of id === 'say' || id === 'top' || id === 'left' ? $(id).querySelectorAll('*') : [$(id)]) { const b = box(e); if (b[2] - b[0] < 2 || getComputedStyle(e).visibility === 'hidden') continue; if (pts.some(([x, y]) => x > b[0] - 4 && x < b[2] + 4 && y > b[1] - 4 && y < b[3] + 4)) out.push(id); }
        const A = box($('air')), C = box($('cutbox')); if (C[2] > C[0] && C[1] < A[3] && C[0] < A[2] && C[2] > A[0]) out.push(`the sail from above lies on the wind dial by ${Math.round(A[3] - C[1])}`); return [...new Set(out)].join(', ');
      }, [m, flip]); ok(!hit, `${name}${flip ? ', other side' : ''}, ${m}:`, hit);
    }
  }
  ok(!(await p.evaluate(() => LANG.missing.size)), 'not translated');

  /* a computer keeps its pad */
  const [q] = await open([1280, 760], false), k = await box(q, 'tiller'); ok(await q.evaluate(() => getComputedStyle(document.getElementById('helm')).display === 'none' && getComputedStyle(document.getElementById('stick')).display !== 'none'), 'a computer shows the dial'); await q.evaluate(() => sail(70)); await q.mouse.move(k.cx, k.y + 30); await q.mouse.down(); await q.mouse.move(k.cx + 50, k.y + 30); t = await turn(q); ok(t > 8, 'the pad of a computer does not steer', t); await q.mouse.up();
  await b.close(); console.log(bad ? `${bad} failed` : `all ok (${lang})`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 400)); process.exit(1); });
