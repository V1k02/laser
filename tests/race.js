// node tests/race.js [race id|all] [knots or 0] [wind seed]   Sails a whole regatta headless with the real race logic: the rivals, and a "you" that follows the arrows, keeps clear and does its penalty turns.
// BOATS=4 to 10 and LEVEL=0 to 2 pick the fleet (4 boats of the medium level otherwise). RIG=4, 6 (default) or 7 picks the sail. START=180 or 300: the long start with all its signals. BLIND=1: "you" keeps clear of nobody. Every boat must finish, and must have done every turn it owed; one rival in a race may run out of time.
const P = require('../js/physics.js'); const rig = process.env.RIG || '6', START = +process.env.START || 40;
globalThis.window = globalThis; window.Phys = P; globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {};
for (const f of ['i18n', 'keys', 'targets', 'races', 'tactics', 'rules', 'fleet', 'season', 'week', 'ghost', 'shop', 'sound', 'signals', 'device', 'game']) require(`../js/${f}.js`); window.Care = require('../js/care.js');
const ids = !process.argv[2] || process.argv[2] === 'all' ? RACES.map(r => r.id) : [process.argv[2]]; let bad = 0;
for (const id of ids) {
  const V = RACES.find(r => r.id === id), C = window.COURSE = COURSES[id], kn = +process.argv[3] || V.kn || 12, wind = new P.Wind(kn, 0); wind.gust = V.gust; wind.chop = V.chop; wind.t = 20; wind.plan = Tactics.plan(V, +process.argv[4] || 20); wind.plan.gun = 20 + START; const sea = new P.Sea(wind);
  const rivals = Array.from({ length: (+process.env.BOATS || 4) - 1 }, (_, i) => new Rival(i, wind, rig, +(process.env.LEVEL ?? 1), V.tough)), me = new P.Boat({ rig, x: waiting(wind)[0], z: waiting(wind)[1], heading: -60 * P.D }); me.settle(0); const said = [];
  const g = Object.assign(Object.create(Game.prototype), { me, rivals, wind, sea, assist: { coach: process.env.COACH !== '0' }, bests: {}, log: [], stars: {}, gain: {}, have: {}, week: {}, badges: {}, cups: [], play: {}, trip: { m: 0, v: 0 }, sound: new Sound(), cams: { h: 0, az: 0 }, time: 0, wallet: 'test', care: Care.tidy(), save() {}, race: { C, how: { level: 1, boats: 4, kn, seed: 20 }, fouls: 0, swims: 0, office: new Signals.Office(START), t: -START, leg: 0, ok: false, done: 0, order: [] }, say(t) { said.push(t); }, floats: C.floats.map(f => ({ x: f.p[0], z: f.p[1] })), launch: { x: 40, z: 0 } });
  wind.boats = [me, ...rivals.map(r => r.b)]; let late = 0; const N0 = rivals.length + 1, log = Array.from({ length: N0 }, () => []), caps = Array(N0).fill(0), off = [], legs = Array(N0).fill(0), h = 1 / 120, all = [[me, g.race, 'You'], ...rivals.map(r => [r.b, r, r.name])]; let give = 0, soft = false;
  for (let i = 0; i < 120 * 1300 && !all.every(a => a[1].done || a[1].dnf); i++) {
    wind.step(h); sea.step(h);
    if (i % 12 === 0) { const N = g.nv = g.guidance(), U = g.race.ump, hd = !N ? -62 * P.D : N.dir ?? -62 * P.D; me.want = hd; if (U && !g.race.done && !process.env.BLIND) { const a = Rules.avoid(U, 0, hd, wind.dir(me.x)); me.want = a.hd; soft = a.slow; }
      if (U && U.asked(0) && !g.over) g.over = { hd: wind.dir(me.x) + (Math.sign(me.twa) || 1) * 45 * P.D, end: g.race.t + 6 }; if (g.over) if (g.race.t < g.over.end) me.want = g.over.hd; else g.over = null; }      // hold below the line, then steer where the arrow points
    const round = g.race.ump ? Rules.spin(g.race, me, rivals.map(r => r.b), g.race.t, C.floats.map(f => f.p).concat([C.boat])) : null; if (round !== null) me.want = round;
    const guide = P.rigGuide(kn, me.twa, P.RIGS[rig]); for (const k in guide) me.ctl[k] = guide[k]; const hold = !g.nv || g.nv.dir === null || g.race.done; me.ctl.autoSheet = !hold && !g.nv.early && !(soft && round === null); if (hold) me.ctl.sheet = .15; else if (!me.ctl.autoSheet) me.ctl.sheet = .3; if (me.capsized) { if (me.capsized > 3) me.rightUp(); } else P.helm(me, me.want); me.assist = Math.abs(me.twa) < 40 * P.D ? 1 : 0;
    all.forEach(([b, r], k) => { const c = !!b.capsized; if (k) r.act(h, wind, g.race.t, g.race); b.step(h, wind, sea); if (!c && b.capsized) caps[k]++; });
    if (i % 2) g.collide(h * 2); g.raceStep(h);
    all.forEach(([, r], k) => { if (r.ok) off[k] ??= g.race.t; });
    all.forEach(([b, r], k) => { if (r.leg !== legs[k]) { legs[k] = r.leg; log[k].push(g.race.t.toFixed(0)); } });
  }
  const q = wind.plan; console.log(`${V.name} (${kn} kn, ${q.kind}${q.dir ? q.dir > 0 ? ' right' : ' left' : ''}): ${Course.orderText(C)}`);
  const turns = g.race.calls.filter(e => e.turns).map(e => `${e.t.toFixed(0)}s ${all[e.i][2]} ${e.turns} (${e.why}${e.k === 'forced' ? ', forced' : ''}${e.j !== undefined ? ', ' + all[e.j][2] : ''})`);
  { const p = g.log[0].o.indexOf('You'), n = Shop.pays(g.log[0]) + (p ? 0 : Shop.FIRST); if (g.race.coins !== n || Shop.purse(g) !== n) { bad++; console.log('FAIL coins', g.race.coins, 'for place', p + 1); } }
  all.forEach(([b, r, n], k) => { if (r.dnf && k && ++late < 2) { console.log('  ' + n.padEnd(7), log[k].join(' ').padEnd(26), 'out of time'); return; } if (!r.done || r.owe || r.dsq) bad++; console.log('  ' + n.padEnd(7), log[k].join(' ').padEnd(26), r.done ? `finish ${r.done.toFixed(0)}s` : `NOT FINISHED at leg ${r.leg} (${b.x.toFixed(0)}, ${b.z.toFixed(0)})`, 'start', (off[k] ?? 0).toFixed(1), 'capsizes', caps[k], r.owe ? `OWES ${r.owe}` : '', r.dsq ? 'DISQUALIFIED' : ''); });
  if (turns.length) console.log('   penalties:', turns.join(', ')); const cried = g.race.calls.filter(e => e.k === 'hail').map(e => `${e.t.toFixed(0)}s ${all[e.i][2]} to ${all[e.j][2]}`); if (cried.length) console.log('   room to tack:', cried.join(', ')); if (process.env.V) console.log('   ', [...new Set(said)].join(' | '));
}
console.log(bad ? `${bad} did not finish cleanly` : 'all finished');
