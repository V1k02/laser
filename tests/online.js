// node tests/online.js [port] [part]   Online races between real browsers, with a small meeting server of its own (tests/peer.js) and connections that break.
// part: room, heir, load, open, away or post; all of them otherwise. Needs Playwright and the game on the port (8123).
const { chromium } = require('playwright'), port = process.argv[2] || 8123, only = process.argv[3], meet = 9000 + Math.floor(Math.random() * 900); let bad = 0;
const ok = (n, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(x)); };
(async () => {
  const server = await require('./peer.js')(meet), b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const player = async name => {
    const c = await b.newContext({ viewport: { width: 420, height: 640 } }), p = await c.newPage(); p.setDefaultTimeout(30000); p.on('pageerror', e => ok(`no error on the page of ${name}`, false, e.message));
    await p.addInitScript(([name, port]) => {
      window.PEER_SERVER = { host: '127.0.0.1', port, path: '/', secure: false, config: { iceServers: [] } };
      if (!localStorage.getItem('catspaw')) localStorage.setItem('catspaw', JSON.stringify({ met: 'old', profile: { name }, ui: { club: false, gfx: 'low', sharp: 50, shadow: false, mirror: false, v: 2 } }));
      { const R = window.RTCPeerConnection; window.calls = 0; window.RTCPeerConnection = class extends R { constructor(...q) { super(...q); window.calls++; } }; }
      window.setup = () => { game.draw = () => {}; window.view = () => { const q = Rooms.room, R = game.race; return q ? { n: q.list.map(s => s.name + (s.away ? '?' : '')).join(), host: q.host, lead: q.list.find(s => s.id === q.hostId)?.name, code: q.code, broken: !!q.broken, open: q.open, at: q.at, race: R && R.net ? { t: R.t, dead: R.net.dead, boats: game.rivals.map(r => [r.name, r.gone, r.left, r.b.x, r.b.z, r.quiet]), x: game.me.x, z: game.me.z } : null } : null; }; };
    }, [name, meet]);
    p.go = async () => { await p.waitForFunction(() => window.Rooms && Rooms.game && window.game && !document.getElementById('load')); await p.evaluate(() => setup()); }; p.name = name;
    p.see = () => p.evaluate(() => view()); p.till = async (f, ms = 20000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = await p.see().catch(() => undefined); if (v !== undefined && f(v)) return v; await new Promise(r => setTimeout(r, 150)); } return null; };
    await p.goto(`http://127.0.0.1:${port}/index.html`); await p.go(); return p;
  };
  const make = async p => { await p.evaluate(() => { game.openRaces(); Rooms.open(); document.getElementById('rmake').click(); }); return (await p.till(v => v && v.code)).code; };
  const join = async (p, c) => { await p.evaluate(c => { game.openRaces(); Rooms.open(c); Rooms.join(); }, c); return p.till(v => v && v.n); };
  const names = 'Anna,Boris,Cyril', three = async () => { const [A, B, C] = await Promise.all(names.split(',').map(player)), c = await make(A); await join(B, c); await join(C, c); await Promise.all([A, B, C].map(p => p.till(v => v && v.n === names))); return [A, B, C, c]; };
  const done = ps => Promise.all(ps.map(p => p.context().close())), part = async (n, f) => { if (!only || only === n) await f(); }, wait = ms => new Promise(r => setTimeout(r, ms));
  const near = (a, b) => a.race && b.race && a.race.boats.length === 2 && Math.abs(a.race.t - b.race.t) < .5;

  await part('room', async () => {
    const [A, B, C, c] = await three(); ok('three find each other with the code', (await C.see()).n === names && c.length === 5);
    await A.evaluate(() => document.getElementById('rgo').click()); let v = await Promise.all([A, B, C].map(p => p.till(v => v && v.race && v.race.t > -38)));
    for (let i = 0; i < 40 && !(v.every(Boolean) && near(v[0], v[1]) && near(v[1], v[2])); i++) { await wait(250); v = await Promise.all([A, B, C].map(p => p.see())); }      // on a slow computer they are not asked at the same moment
    ok('and start together', v.every(Boolean) && near(v[0], v[1]) && near(v[1], v[2]), v);
    ok('on clean boats', await B.evaluate(() => { game.care.p = Object.fromEntries(Object.keys(game.care.p).map(k => [k, 40])); game.advance(.02); return game.me.wear === null; }));
    /* a guest loses the connection for a moment */
    await B.evaluate(() => Rooms.room.link.close()); ok('a guest whose connection breaks is back in the same seat', !!(await B.till(v => v && !v.broken && v.n === names)) && (await B.see()).race && !(await B.see()).race.dead); await wait(500);
    const w = await A.see(); ok('and nobody lost sight of the boat', w.n === names && w.race.boats.every(q => !q[1]), w);
    /* kicked out */
    await A.evaluate(() => Rooms.open()); await A.evaluate(() => document.querySelector('#rlist [data-kick]').click()); const gone = await B.till(v => v === null) === null, told = await B.evaluate(() => [!Rooms.room, Rooms.told || document.getElementById('rerr').textContent]); ok('who is taken out is gone and is told', gone && told[0] && /taken out/.test(told[1]) && !!(await C.till(v => v && v.n === 'Anna,Cyril')), [gone, told, await C.see()]);
    await done([A, B, C]);
  });

  await part('heir', async () => {
    const [A, B, C, c] = await three(); await A.evaluate(() => document.getElementById('rgo').click()); await Promise.all([A, B, C].map(p => p.till(v => v && v.race && v.race.t > -39)));
    await A.evaluate(() => { game.goHome(); }); const t = Date.now(), v = await B.till(v => v && v.host), w = await C.till(v => v && !v.broken && v.lead === 'Boris'); ok('the one who leads the room goes: the next takes over', v && w && Date.now() - t < 6000, [v, w, Date.now() - t]);
    await wait(1500); const x = await B.till(v => v?.race?.boats.find(q => q[0] === 'Cyril')?.[5] < 1, 6000) || await B.see(), y = await C.see(); ok('the race goes on for the two others', x.race && !x.race.dead && y.race && !y.race.dead && x.race.boats.find(q => q[0] === 'Anna')[1] && !x.race.boats.find(q => q[0] === 'Cyril')[1] && x.race.boats.find(q => q[0] === 'Cyril')[5] < 1, [x, y]);
    const D = await player('Dana'); ok('the code still leads there', (await join(D, c)).n === 'Boris,Cyril,Dana'); await done([A, B, C, D]);
  });

  await part('load', async () => {
    const [A, B, C] = await three(); await A.evaluate(() => { Rooms.room.start(); }); await Promise.all([A, B, C].map(p => p.till(v => v && v.race && v.race.t > -36))); await C.evaluate(() => Rooms.save()); const was = await C.see();
    await C.reload(); await C.go(); const v = await C.till(v => v && !v.broken && v.race && v.n === names); ok('a page that is loaded again comes back into the race', v && v.race.t > was.race.t && Math.hypot(v.race.x - was.race.x, v.race.z - was.race.z) < 25, [was, v]);
    ok('and the others see the boat', !!(await A.till(v => v && v.race && v.race.boats.every(q => !q[1] && q[5] < 1.5))), await A.see());
    /* the one who leads it */
    await A.reload(); await A.go(); const w = await A.till(v => v && !v.broken && v.n === names); ok('so does the one who led the room, now as a guest', w && !w.host && w.lead === 'Boris' && w.race, w); ok('with everybody there', !!(await B.till(v => v && v.host && v.n === names)), await B.see()); await done([A, B, C]);
    const E = await player('Emil'), c = await make(E); await E.reload(); await E.go(); const e = await E.till(v => v && v.host && !v.broken); ok('alone in a room it is simply there again, under the same code', e && e.code === c, [e, c]); const F = await player('Fero'); await wait(800); ok('and others can come', !!(await join(F, c))); await done([E, F]);
  });

  await part('open', async () => {
    const [A, B, C] = await Promise.all(names.split(',').map(player)), quick = p => p.evaluate(() => { game.openRaces(); Rooms.open(); document.getElementById('rquick').click(); }); await quick(A); const a = await A.till(v => v && v.open); ok('quick start makes an open room when there is none', a && a.host, a);
    await quick(B); const v = await B.till(v => v && v.n === 'Anna,Boris'); ok('and finds it when there is', v && v.code === a.code, v); ok('two boats: the clock runs', !!(await B.till(v => v && v.at > 0)));
    await C.evaluate(() => { game.openRaces(); Rooms.open(); document.getElementById('rlook').click(); }); await C.waitForSelector('#rfound [data-door]'); ok('it is in the list of open rooms', /2/.test(await C.textContent('#rfound small'))); await C.click('#rfound [data-door]'); ok('and can be joined from there', !!(await C.till(v => v && v.n === names)));
    await A.evaluate(() => { Rooms.room.at = Rooms.room.now() + 500; Rooms.room.tell(); }); ok('the race starts by itself', (await Promise.all([A, B, C].map(p => p.till(v => v && v.race)))).every(Boolean));
    /* on a slow computer the name is let go late */ await A.evaluate(() => { const later = window.setTimeout; window.setTimeout = (f, ms, ...q) => later(f, ms === 500 ? 2600 : ms, ...q); Rooms.leave(); }); ok('and the open room outlives the one who opened it', !!(await B.till(v => v && v.host && v.n === 'Boris,Cyril'))); await wait(1500); const D = await player('Dana'); await quick(D); ok('under its open name', !!(await D.till(v => v && v.n === 'Boris,Cyril,Dana')), await D.see()); await done([A, B, C, D]);
  });

  await part('away', async () => {
    const [A, B, C, c] = await three(); await A.evaluate(() => Rooms.room.start()); await Promise.all([A, B, C].map(p => p.till(v => v && v.race)));
    /* the meeting server is gone: nobody notices */
    await server.cut(); await wait(2500); const see = await Promise.all([A, B, C].map(p => p.see())); ok('without the meeting server the race goes on', see.every(v => v.race && !v.race.dead && v.race.boats.every(q => q[5] < 1.5)), see);
    await server.back();
    /* the one who leads the room vanishes without a word */
    await A.evaluate(() => { Rooms.save = () => {}; window.Rooms.room.close = () => {}; }); await A.context().close(); const t = Date.now(), v = await B.till(v => v && v.host, 30000), w = await C.till(v => v && !v.broken && v.lead === 'Boris', 30000); ok('whoever led it is torn away: the next takes over within 20 s', v && w && Date.now() - t < 20e3, [v, w, Date.now() - t]);
    const D = await player('Dana'); await wait(4500); ok('and the code is won back', (await join(D, c))?.n.replace('?', '') === 'Anna,Boris,Cyril,Dana', await D.see()); const n = await C.evaluate(() => calls); ok('and nobody calls again and again', n < 60, n); if (process.env.SAY) console.log('calls', n); await done([B, C, D]);
  });
  await part('post', async () => {
    /* no meeting server at all: two players with an account meet through the register, here a copy of it in this process */
    await server.cut(); const D = new Map(), time = () => ({ ms: Date.now() }), T = (k, v) => v && v.now ? time() : v, ops = {
      get: k => D.get(k) ?? null, set: (k, d) => { D.set(k, JSON.parse(d, T)); }, update: (k, d) => { if (D.has(k)) Object.assign(D.get(k), JSON.parse(d, T)); }, del: k => { D.delete(k); }, list: k => [...D].filter(([q]) => q.startsWith(k + '/') && !q.slice(k.length + 1).includes('/')).map(([q, d]) => [q.split('/').pop(), d])
    };
    const [A, B] = await Promise.all(['Anna', 'Boris'].map(player)); for (const p of [A, B]) {
      await p.exposeFunction('register', (op, k, d) => ops[op](k, d)); await p.evaluate(name => {
        const out = d => { if (d) for (const k in d) if (d[k] && d[k].ms) { const t = d[k].ms; d[k] = { toMillis: () => t }; } return d; }, snap = (id, d) => ({ id, exists: () => !!d, data: () => out(d) || undefined });
        Online.db = {}; Online.user = { uid: name }; Online.sync = async () => {}; Online.F = {
          doc: (db, ...a) => a.join('/'), collection: (db, ...a) => a.join('/'), query: c => c, limit: () => 0, serverTimestamp: () => ({ now: 1 }), getDoc: async k => snap(k.split('/').pop(), await register('get', k)), setDoc: (k, d) => register('set', k, JSON.stringify(d)),
          updateDoc: (k, d) => register('update', k, JSON.stringify(d)), deleteDoc: k => register('del', k), getDocs: async k => ({ docs: (await register('list', k)).map(([id, d]) => snap(id, d)) }) };
      }, p.name);
    }
    const c = await make(A); ok('a room without the meeting server', c && D.has(`meet/catspaw-${c}`), [...D.keys()]); const v = await join(B, c); ok('is found through the register', v && v.n === 'Anna,Boris', v);
    await A.evaluate(() => Rooms.room.start()); await Promise.all([A, B].map(p => p.till(v => v && v.race && v.race.t > -39))); await wait(1500); ok('and the race is on', (await A.see()).race.boats[0][5] < 1 && (await B.see()).race.boats[0][5] < 1); await wait(1500); ok('no letters are left behind', ![...D.keys()].some(k => k.includes('/calls/')), [...D.keys()]);
    await A.evaluate(() => Rooms.leave()); ok('the next takes over there too', !!(await B.till(v => v && v.host && v.n === 'Boris'))); await wait(1500); ok('and has the name', D.get(`meet/catspaw-${c}`)?.uid === 'Boris', [...D]); await done([A, B]); await server.back();
  });
  await b.close(); await server.cut(); console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
})();
