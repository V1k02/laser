// node tests/signals.js   The start of a race: the signals of the launch at the right second, the recall, the same wind at the gun whatever the length of the wait, and the choice of the start.
const P = require('../js/physics.js'); globalThis.window = globalThis; window.Phys = P; globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {};
for (const f of ['i18n', 'keys', 'targets', 'races', 'tactics', 'rules', 'fleet', 'season', 'week', 'ghost', 'shop', 'sound', 'signals', 'device', 'game']) require(`../js/${f}.js`);
let bad = 0; const ok = (c, ...a) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', ...a); }, same = (a, b, n) => ok(JSON.stringify(a) === JSON.stringify(b), n, JSON.stringify(a));

/** Runs an office from its first moment until `end`. early(t): boats over the line. Returns [second, signal, horn] and what flew when. */
const run = (len, end = 10, early = () => 0, h = 1 / 60) => {
  const o = new Signals.Office(len), said = [], flags = {}; let was = '';
  for (let i = 0, t = -len; t < end; t = -len + ++i * h) {
    for (const [k, s] of o.step(t, early(t))) said.push([Math.round(t), k, s]);
    const now = Object.keys(o.up).filter(k => o.up[k]).join('+'); if (now !== was) flags[Math.round(t)] = was = now;
  }
  return { said, flags };
};
same(run(300).said, [[-300, 'warning', .8], [-240, 'preparatory', .8], [-60, 'minute', 2.2], [0, 'start', 1]], 'five minutes: a sound at 5, 4, 1 and 0, the one at 1 is long');
ok(run(300).flags[-300] === 'class' && run(300).flags[-240] === 'class+P' && run(300).flags[-60] === 'class' && run(300).flags[0] === '', 'the class flag from 5 to 0, flag P from 4 to 1', JSON.stringify(run(300).flags));
same(run(180).said, [[-180, 'warning', .8], [-120, 'preparatory', .8], [-60, 'minute', 2.2], [0, 'start', 1]], 'three minutes: 3, 2, 1, 0');
same(run(40).said, [[0, 'start', 1]], 'the short start has the horn at the gun only'); same(run(40).flags, { '-40': 'class', 0: '' }, 'and the class flag');
same(run(40, 60, t => t < 25 ? 1 : 0).said, [[0, 'start', 1], [1, 'recall', .8], [25, 'clear', 0]], 'recall: flag X with one sound until the last boat is back');
same(run(40, 300, () => 1).said.slice(-1), [[240, 'clear', 0]], 'flag X flies for four minutes at most');
same(run(300, 5, () => 0, .31).said.map(q => q[1]), ['warning', 'preparatory', 'minute', 'start'], 'no signal is lost at a low picture rate');
{ const o = new Signals.Office(40); o.step(70); same(o.step(70.1), [], 'back in a race that is under way: no old signals'); }
ok(new Signals.Office(77).len === 40, 'an unknown length is the short start');
ok((Signals.row({ class: true, P: true }, '4').match(/<svg/g) || []).length === 2 && /Flag P/.test(Signals.row({ P: true }, '7')), 'the clock shows the flags, with their names');

/* ---------- the same race whatever the wait ---------- */
const gun = len => {
  const V = RACES[0], w = new P.Wind(12, 0); w.gust = V.gust; w.plan = Tactics.plan(V, 77); const s = new P.Sea(w), g = Object.assign(Object.create(Game.prototype), { wind: w, sea: s });
  g.likeAll(77, len - 40); w.plan.gun = w.t + len; const h = 1 / 60; for (let i = 0; i < len / h; i++) { w.step(h); s.step(h); } return [...[[0, 0], [30, -150], [-90, -260]].flatMap(([x, z]) => { const a = w.at(x, z, {}); return [a.speed, w.dir(x)]; })];
};
const A = gun(40), B = gun(180), C = gun(300), far = Math.max(...A.map((q, i) => Math.max(Math.abs(q - B[i]), Math.abs(q - C[i])))); ok(far < .02, 'the wind at the gun is the same after 40, 180 and 300 seconds', far.toFixed(4));

/* ---------- the choice ---------- */
{ const g = { play: Season.tidyPlay ? Season.tidyPlay({ level: 1, boats: 7, start: 300 }) : { level: 1, boats: 7, start: 300 } }; ok(g.play.start === 300, 'the length of the start is remembered'); if (Season.tidyPlay) ok(!('start' in Season.tidyPlay({ start: 12 })), 'nonsense is not'); }
ok(!Week.how || !Week.how(3).start, 'the race of the week has the short start for everybody');
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
