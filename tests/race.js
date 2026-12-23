// node tests/race.js [knots]   Runs a full race headless with the real race logic and prints each rival's rounding times
const P = require('../js/physics.js');
globalThis.window = globalThis; window.Phys = P; globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {};
require('../js/targets.js'); require('../js/game.js');
const kn = +process.argv[2] || 12, wind = new P.Wind(kn, 0), sea = new P.Sea(wind); wind.t = 20;
const rivals = [0, 1, 2].map(i => new Rival(i, wind)), me = new P.Boat({ x: 300, z: 300 });
const g = Object.assign(Object.create(Game.prototype), { me, rivals, wind, sea, race: { t: -40, leg: 0, ok: false, done: 0, order: [] }, say() {}, floats: [], launch: { x: 40, z: 0 } });
const log = rivals.map(() => []), caps = [0, 0, 0], legs = [0, 0, 0];
for (let i = 0; i < 120 * 1000 && !rivals.every(r => r.done); i++) {
  wind.step(1 / 120); sea.step(1 / 120);
  rivals.forEach((r, k) => { const c = !!r.b.capsized; r.act(1 / 120, wind, g.race.t, g.race); r.b.step(1 / 120, wind, sea); if (!c && r.b.capsized) caps[k]++; });
  g.raceStep(1 / 120);
  rivals.forEach((r, k) => { if (r.leg !== legs[k]) { legs[k] = r.leg; log[k].push(`m${r.leg} ${g.race.t.toFixed(0)}s`); } if (Math.abs(g.race.t) < .005) log[k].push(`gun z=${r.b.z.toFixed(0)}`); });
}
rivals.forEach((r, k) => console.log(kn + ' kn', r.name.padEnd(7), log[k].join('  '), r.done ? `finish ${r.done.toFixed(0)}s` : `NOT FINISHED at leg ${r.leg} (${r.b.x.toFixed(0)}, ${r.b.z.toFixed(0)})`, 'capsizes', caps[k]));
