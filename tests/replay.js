// node tests/replay.js [race id|all] [wind seed]   Sails a race headless, records it, and checks the story of gains and losses: whatever two boats are compared, the parts must add up to the difference between
// their finishing times, and the gap at the end must be that difference. V=1 prints the story.
const P = require('../js/physics.js'); globalThis.window = globalThis; window.Phys = P; globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {};
for (const f of ['i18n', 'keys', 'targets', 'races', 'tactics', 'rules', 'replay', 'fleet', 'game']) require(`../js/${f}.js`);
const ids = !process.argv[2] ? ['mladez', 'kristal'] : process.argv[2] === 'all' ? RACES.map(r => r.id) : [process.argv[2]]; let bad = 0; const no = t => { bad++; console.log('  WRONG', t); };
for (const id of ids) {
  const V = RACES.find(r => r.id === id), C = COURSES[id], wind = new P.Wind(V.kn || 12, 0); wind.gust = V.gust; wind.chop = V.chop; wind.t = 20; wind.plan = Tactics.plan(V, +process.argv[3] || 20); wind.plan.gun = 60; const sea = new P.Sea(wind), h = 1 / 60;
  const rivals = [0, 1, 2].map(i => new Rival(i, wind, '6')), race = { C, t: -40 }, boats = rivals.map(r => ({ o: r, b: r.b, name: r.name })); race.ump = new Rules.Umpire(C, boats, () => {}); for (const r of rivals) r.i -= 1; wind.boats = rivals.map(r => r.b); const T = new Track(C, boats, wind, -40);
  for (let i = 0; i < 1300 / h && !rivals.every(r => r.done); i++) { wind.step(h); sea.step(h); race.t += h; for (const r of rivals) { r.act(h, wind, race.t, race); r.b.step(h, wind, sea); } race.ump.step(race.t, h); T.step(race.t); for (const r of rivals) { Course.track(C, r, r.b, race.t); if (!r.ok && race.t > 0 && r.b.z < 0) r.ok = true; } }
  for (let i = 0; i < 90; i++) { race.t += h; T.step(race.t); }
  console.log(V.name, 'finish', rivals.map(r => r.name + ' ' + r.done.toFixed(1)).join(', '), T.t.length, 'frames'); if (!T.over) no('the recording did not end');
  for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const A = Replay.analyse(T, a, b), want = rivals[a].done - rivals[b].done, sum = Object.values(A.diff).reduce((x, y) => x + y, 0); if (Math.abs(A.final - want) > .01) no(`gap ${A.final} is not ${want}`); if (Math.abs(sum - want) > .01) no(`the parts make ${sum}, not ${want}`);
    if (A.gap.flat().some(v => !isFinite(v) || v < 0)) no('a gap that is no number'); if (A.moments.some(m => !(m.k >= 0 && m.k < T.t.length))) no('a moment outside the race');
    if (process.env.V) { console.log(`  ${rivals[a].name} against ${rivals[b].name}: ${want.toFixed(1)} s = ` + Object.entries(A.diff).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')); for (const m of A.moments) console.log(`    ${T.t[m.k].toFixed(0)} s, leg ${m.leg + 1}: ${m.c} ${m.v.toFixed(1)}`, m.c === 'moves' ? m.n.join(':') : m.c === 'shift' ? `${m.turn.toFixed(0)}° side ${m.side}` : ''); }
  }
}
console.log(bad ? `${bad} wrong` : 'replay adds up'); process.exit(bad ? 1 : 0);
