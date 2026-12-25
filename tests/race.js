// node tests/race.js [race id|all] [knots or 0] [wind pattern]   Sails a whole regatta headless with the real race logic: three rivals, and a "you" that only follows the arrows. RIG=4, 6 (default) or 7 picks the sail
const P = require('../js/physics.js'); const rig = process.env.RIG || '6';
globalThis.window = globalThis; window.Phys = P; globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {};
require('../js/i18n.js'); require('../js/targets.js'); require('../js/races.js'); require('../js/game.js');
const ids = !process.argv[2] || process.argv[2] === 'all' ? RACES.map(r => r.id) : [process.argv[2]]; let bad = 0;
for (const id of ids) {
  const V = RACES.find(r => r.id === id), C = window.COURSE = COURSES[id], kn = +process.argv[3] || V.kn || 12, wind = new P.Wind(kn, 0); wind.gust = V.gust; wind.chop = V.chop; wind.t = +process.argv[4] || 20; const sea = new P.Sea(wind);
  const rivals = [0, 1, 2].map(i => new Rival(i, wind, rig)), me = new P.Boat({ rig, x: 20, z: 52, heading: -60 * P.D }); me.settle(0); const said = [];
  const g = Object.assign(Object.create(Game.prototype), { me, rivals, wind, sea, bests: {}, log: [], save() {}, race: { C, t: -40, leg: 0, ok: false, done: 0, order: [] }, say(t) { said.push(t); }, floats: C.floats.map(f => ({ x: f.p[0], z: f.p[1] })), launch: { x: 40, z: 0 } });
  wind.boats = [me, ...rivals.map(r => r.b)]; const log = [[], [], [], []], caps = [0, 0, 0, 0], legs = [0, 0, 0, 0], h = 1 / 120, all = [[me, g.race, 'You'], ...rivals.map(r => [r.b, r, r.name])];
  for (let i = 0; i < 120 * 1300 && !all.every(a => a[1].done); i++) {
    wind.step(h); sea.step(h);
    if (i % 12 === 0) { const N = g.guidance(); me.want = !N ? -62 * P.D : N.dir ?? -62 * P.D; }                    // hold below the line, then steer where the arrow points
    const guide = P.rigGuide(kn, me.twa, P.RIGS[rig]); for (const k in guide) me.ctl[k] = guide[k]; const hold = g.race.t < -9 || g.race.done; me.ctl.autoSheet = !hold; if (hold) me.ctl.sheet = .15; if (me.capsized) { if (me.capsized > 3) me.rightUp(); } else P.helm(me, me.want); me.assist = Math.abs(me.twa) < 40 * P.D ? 1 : 0;
    all.forEach(([b, r], k) => { const c = !!b.capsized; if (k) r.act(h, wind, g.race.t, g.race); b.step(h, wind, sea); if (!c && b.capsized) caps[k]++; });
    if (i % 2) g.collide(h * 2); g.raceStep(h);
    all.forEach(([b, r], k) => { if (r.leg !== legs[k]) { legs[k] = r.leg; log[k].push(g.race.t.toFixed(0)); } });
  }
  console.log(`${V.name} (${kn} kn): ${Course.orderText(C)}`);
  all.forEach(([b, r, n], k) => { if (!r.done) bad++; console.log('  ' + n.padEnd(7), log[k].join(' ').padEnd(26), r.done ? `finish ${r.done.toFixed(0)}s` : `NOT FINISHED at leg ${r.leg} (${b.x.toFixed(0)}, ${b.z.toFixed(0)})`, 'capsizes', caps[k]); });
  console.log('   ', [...new Set(said)].join(' | '));
}
console.log(bad ? `${bad} did not finish` : 'all finished');
