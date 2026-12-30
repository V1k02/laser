// node tests/school.js [level or range, as 1-9]   Sails every training level: the demonstration must pass it with top marks,
// a slow-fingered player on arrow keys must get through it, and doing nothing must not. RIG=4, 6 (default) or 7 picks the sail
const P = require('../js/physics.js'); const rig = process.env.RIG || '6';
globalThis.window = globalThis; window.Phys = P; globalThis.matchMedia = () => ({ matches: false }); globalThis.document = {}; globalThis.$ = () => ({});
document.getElementById = () => ({ checked: false });
require('../js/i18n.js'); require('../js/keys.js'); require('../js/targets.js'); require('../js/races.js'); require('../js/tactics.js'); require('../js/game.js'); require('../js/beach.js'); require('../js/school.js');
const { KN } = P, dt = 1 / 60; let bad = 0;
function go(L, show, push, keys) {
  const wind = new P.Wind(L.kn, 0), sea = new P.Sea(wind), me = new P.Boat({ rig }), g = Object.assign(Object.create(Game.prototype), { me, wind, sea, level: { i: 0, L }, keys: {}, assist: { push }, say() {}, rivals: [], floats: [], launch: { x: 40, z: 0 }, traffic(l) { this.rivals = l; } }), log = [], late = [];
  const R = g.level.run = new LevelRun(g, L, show); let over = false, was = 0;
  for (let t = 0; t < 240 && !over; t += dt) {
    if (show && R.act(dt)) break;
    if (keys) { late.push(g.pad || 0); const v = late.length > 15 ? late.shift() : 0; if (Math.round(t / dt) % 6 === 0) { const on = Math.abs(v) > (g.keys.ArrowLeft || g.keys.ArrowRight ? .16 : .3); g.keys = { ArrowRight: on && v > 0, ArrowLeft: on && v < 0 }; } g.pad = undefined; }   // a quarter second late, all or nothing
    g.input(dt); g.autoTrim(dt);
    wind.boats = [me, ...g.rivals.map(r => r.b)]; for (let k = 0; k < 2; k++) { wind.step(dt / 2); sea.step(dt / 2); me.step(dt / 2, wind, sea); for (const r of g.rivals) { r.act(dt / 2, wind); r.b.step(dt / 2, wind, sea); } } if (g.rivals.length) g.collide(dt);
    over = R.step(dt); if (!show && t > 45) break; if (R.i > was) { was = R.i; log.push(R.t.toFixed(0)); }
    for (const p of L.marks || []) if (Math.hypot(me.x - p[0], me.z - p[1]) < 1.45) R.touched = true;
    if (show && over) while (!R.act(dt)) { g.input(dt); for (let k = 0; k < 2; k++) me.step(dt / 2, wind, sea); }
  }
  return { R, over, log };
}
const [lo, hi = lo] = (process.argv[2] || `1-${LEVELS.length}`).split('-').map(Number);
for (const L of LEVELS) if (L.n >= lo && L.n <= hi) {
  for (const push of [false, true]) {
    const { R, over, log } = go(L, true, push), [stars, text] = over ? R.result() : [0, `stuck on "${L.goals[R.i].t}": angle ${R.A.toFixed(0)} speed ${R.kn.toFixed(1)}/${R.target.toFixed(1)} heel ${R.lee.toFixed(0)} at ${R.b.x.toFixed(0)},${R.b.z.toFixed(0)} ${R.dunked ? 'CAPSIZED' : ''} ${R.tip}`];
    if (stars !== 3) bad++; if (!push || stars !== 3) console.log(`${String(L.n).padStart(2)} ${L.name.padEnd(24)} ${stars === 3 ? 'ok  ' : 'FAIL'} ${stars} stars, goals at ${log.join(' ')} s. ${text}`);
  }
  const k = go(L, true, false, true); if (!k.over) { bad++; console.log(`   ${L.name}: FAIL on arrow keys, stuck on "${L.goals[k.R.i].t}" angle ${k.R.A.toFixed(0)} at ${k.R.b.x.toFixed(0)},${k.R.b.z.toFixed(0)} ${k.R.dunked ? 'capsized' : ''} ${k.R.tip}`); } else console.log(`      arrow keys: ${k.R.result().join(' stars. ')}`);
  const idle = go(L, false); if (idle.over) { bad++; console.log(`   ${L.name}: FAIL, passed without touching anything`); }
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;
