// node tests/turtle.js   A boat on her side: soon righted, or upside down when nobody stands on the daggerboard.
const P = require('../js/physics.js'), { D } = P; globalThis.window = globalThis; window.Phys = P; globalThis.document = {}; let bad = 0; globalThis.matchMedia = () => ({ matches: true }); for (const f of ['i18n', 'keys', 'targets', 'races', 'tactics', 'room']) require(`../js/${f}.js`);
const ok = (what, v, ...x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what, ...(v ? [] : x)); }, h = 1 / 60;
/** Lies there for some seconds, then is righted. Gives the heel on the way, and how long it took. */
function go(kn, wait, side, still) {
  const w = new P.Wind(kn, 0), s = new P.Sea(w), b = new P.Boat({ rig: '6' }), step = () => { w.step(h); s.step(h); b.step(h, w, s); }, way = []; w.gust = 0; b.capsized = .01; b.heel = side * 80 * D; b.turtle = !still;
  for (let t = 0; t < wait; t += h) step(); const at = Math.abs(b.heel) / D; b.rightUp(); let t = 0; for (; t < 20 && b.capsized; t += h) { way.push(Math.abs(b.heel) / D); step(); } return { at, t, way, side: Math.sign(way[way.length - 40]), b };
}
const calm = go(12, 6, 1), late = go(12, 40, 1), left = go(12, 40, -1), half = go(12, 16, 1);
ok('righted soon it takes 4.3 seconds', calm.at > 90 && calm.at < 95 && Math.abs(calm.t - 4.3) < .1, calm.at, calm.t);
ok('left alone she lies upside down', late.at === 180 && left.at === 180, late.at, left.at); ok('and then it takes more than twice as long', late.t > 9.5 && late.t < 11.5 && left.t === late.t, late.t);
ok('halfway over, something between', half.at > 105 && half.at < 150 && half.t > calm.t + .5 && half.t < late.t - .5, half.at, half.t);
ok('slowly at first, and without a jump', late.way[30] > 177 && [calm, late, left, half].every(q => q.way.every((v, i) => !i || q.way[i - 1] - v < 1.2 && v <= q.way[i - 1] + 1e-6)), late.way[30]);
ok('she goes over sooner in a strong wind', go(25, 13, 1).at > 105 && go(4, 13, 1).at < 95); ok('not in the lesson about it', go(25, 40, 1, true).at < 95);
{ const b = late.b, w = new P.Wind(12, 0), s = new P.Sea(w); b.heading = -60 * D; b.ctl.autoSheet = b.ctl.autoHike = true; for (let t = 0; t < 20; t += h) { w.step(h); s.step(h); P.helm(b, -60 * D); b.step(h, w, s); } ok('and sails on', !b.capsized && b.sog > 1.5, b.sog); }
{ const b = new P.Boat({ rig: '6' }), o = { leg: 0, ok: true }; b.capsized = 30; b.heel = Math.PI; b.rightUp(); const q = Room.unpack(Room.pack(b, o, 1)); ok('others see her come up as slowly', q && q.b.righting < -6 && Math.abs(q.b.heel - Math.PI) < .002, q && q.b.righting); }
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;
