// node tests/real.js   Is the boat as fast as a real one, and do the lines do what they do on the water?
// The real numbers are for an ILCA 7 with a sailor of about 80 kg, in knots, over the wind 10 m up:
//   up, down: best speed made good, on flat water. A. Day, Performance prediction for sailing dinghies (2017), checked against GPS tracks of races; 20 kn upwind from the InnoSportLab polar
//   reach: at 12 kn, least and most of the two measured polars, J. Binns et al. (quoted by Day) and InnoSportLab
// What the lines should do follows the ILCA coaching course on trim and the Laser Radial and ILCA 7 setting tables of the coaches. Sources and links: README
const P = require('../js/physics.js'), { D, KN } = P, dt = 1 / 60; let bad = 0;
const up = { 6: 2.67, 8: 3.28, 10: 3.63, 12: 3.74, 16: 3.81, 20: 3.85 }, down = { 6: 2.97, 8: 3.82, 10: 4.55, 12: 5.2 }, reach = { 60: [5.8, 6.3], 90: [7.1, 7.35], 120: [7.2, 8.1] };

/** Sails one straight line with the coach's trim and says how it went. o: lines set by hand, rig, hike, chop (1: usual waves), gust, secs, tries (on different waves) */
function sail(kn, a, o = {}) {
  const s = { kn: 0, vmg: 0, flap: 0, dip: 0, rock: 0, sheet: 0, capsized: 0, why: [] }, tries = o.tries || 1, secs = o.secs || 50; let n = 0;
  for (let q = 0; q < tries; q++) {
    const wind = new P.Wind(kn, 0); wind.gust = o.gust || 0; wind.t = 20 + q * 41; wind.chop = o.chop ?? 1e-9; const sea = new P.Sea(wind); for (let i = 0; i < q * 137; i++) sea.step(.05);
    const b = new P.Boat({ heading: -a * D, rig: o.rig || '7' }); Object.assign(b.ctl, P.rigGuide(kn, a * D, b.rig), { autoSheet: true, autoHike: true }); b.settle(0); b.u = 1.5; for (const k of ['vang', 'cunningham', 'outhaul', 'board']) if (o[k] !== undefined) b.ctl[k] = o[k]; if (o.hike !== undefined) { b.ctl.autoHike = false; b.ctl.hike = o.hike; }
    for (let t = 0; t < secs; t += dt) {
      if (o.sheet !== undefined) { b.ctl.autoSheet = false; b.ctl.sheet = o.sheet; } wind.step(dt); sea.step(dt); P.helm(b, -a * D); b.step(dt, wind, sea); s.dip = Math.max(s.dip, b.dip); s.rock = Math.max(s.rock, b.sway);
      if (b.capsized) { s.capsized++; s.why.push(b.why); break; } if (t > secs * .4) { n++; s.kn += b.sog * KN; s.vmg += Math.abs(b.vmg) * KN; s.flap += b.flap; s.sheet += b.ctl.sheet; }
    }
  }
  for (const k of ['kn', 'vmg', 'flap', 'sheet']) s[k] /= n || 1; return s;
}
const best = (kn, list, o) => Math.max(...list.map(a => sail(kn, a, o).vmg)), pc = x => (x * 100).toFixed(0) + ' %', f = (x, n = 2) => x.toFixed(n);
function check(what, ok, how) { console.log((ok ? 'ok    ' : 'FAIL  ') + what.padEnd(86) + how); if (!ok) bad++; }

/* ---------- speed ---------- */
for (const kn in up) { const v = best(+kn, [40, 43, 46], {}); check(`${kn} kn upwind`, Math.abs(v / up[kn] - 1) < .1, `made good ${f(v)}, real ${f(up[kn])}: ${pc(v / up[kn])}`); }
for (const kn in down) { const v = best(+kn, [145, 155, 165, 175], {}); check(`${kn} kn downwind`, Math.abs(v / down[kn] - 1) < .1, `made good ${f(v)}, real ${f(down[kn])}: ${pc(v / down[kn])}`); }
for (const a in reach) { const v = sail(12, +a).kn; check(`12 kn, reaching at ${a}°`, v > .9 * reach[a][0] && v < 1.1 * reach[a][1], `${f(v)}, measured ${reach[a].map(x => f(x)).join(' to ')}`); }
{ const fl = sail(16, 170).kn, wv = sail(16, 170, { chop: 1, tries: 4 }).kn; check('16 kn, running: the waves carry her', wv > fl * 1.08, `${f(wv)} in waves, ${f(fl)} on flat water`); }

/* ---------- the three sails ---------- */
{ const v = r => best(8, [42, 46], { rig: r }), [a, b, c] = ['7', '6', '4'].map(v); check('8 kn: the ILCA 7 is faster than the 6, and the 6 than the 4', a > b * 1.03 && b > c * 1.03, [a, b, c].map(x => f(x)).join(' ')); }
{ const v = r => best(22, [42, 46], { rig: r }), [a, b] = ['7', '6'].map(v); check('22 kn upwind: the smaller sail is no slower', b > a * .99, `ILCA 7 ${f(a)}, ILCA 6 ${f(b)}`); }

/* ---------- vang, cunningham and outhaul ---------- */
for (const [kn, least, all] of [[16, .02, .12], [20, .04, .25]]) {
  const v = o => sail(kn, 44, { gust: .5, ...o }).vmg, g = v({}), L = { vang: v({ vang: 0 }), cunningham: v({ cunningham: 0 }), outhaul: v({ outhaul: 0 }) }, none = v({ vang: 0, cunningham: 0, outhaul: 0 });
  for (const k in L) check(`${kn} kn upwind without ${k}`, L[k] < g * (1 - least), `${pc(L[k] / g - 1)} speed made good`); check(`${kn} kn upwind with all three off`, none < g * (1 - all), `${pc(none / g - 1)} speed made good`);
}
for (const r of ['7', '6', '4']) { const s = sail(18, 44, { rig: r, gust: .5 }); check(`18 kn upwind, ILCA ${r}, all three on: the sail does not flap`, s.flap < .08, `flapping ${pc(s.flap)}`); }
{ const g = sail(6, 44).vmg, v = sail(6, 44, { vang: 1, cunningham: 1, outhaul: 1 }).vmg; check('6 kn upwind with all three on: too flat, no power', v < g * .95, `${pc(v / g - 1)} speed made good`); }
{ const g = sail(10, 90).kn, v = sail(10, 90, { outhaul: 1, cunningham: 1 }).kn; check('10 kn, reaching with a flat sail: slower', v < g * .99, `${pc(v / g - 1)} speed`); }
for (const r of ['7', '4']) { const s = sail(5, 45, { rig: r }), v = sail(5, 45, { rig: r, sheet: 1 }); check(`5 kn upwind, ILCA ${r}: block to block closes the leech, so ease the sheet`, s.sheet < .95 && v.vmg < s.vmg * .98, `pulled right in ${pc(v.vmg / s.vmg - 1)} speed made good`); }
{ const s = sail(10, 40), v = sail(10, 40, { sheet: .9 }); check('10 kn upwind: block to block is right, eased is slower', v.vmg < s.vmg * .98 && s.sheet > .97, `eased ${pc(v.vmg / s.vmg - 1)} speed made good`); }

/* ---------- what goes wrong in a strong wind ---------- */
{ const o = { hike: .7, chop: 1, gust: 1, tries: 8, secs: 60 }, tight = sail(22, 120, { ...o, vang: 1 }), good = sail(22, 120, o), hard = sail(22, 120, { ...o, vang: 1, hike: 1 }); check('22 kn, reaching with a tight vang and lazy hiking: the boom digs in', tight.capsized > good.capsized + 1 && tight.why.includes('boom') && !hard.capsized, `capsized ${tight.capsized} of 8, with the vang eased ${good.capsized}, hiked out ${hard.capsized}`); }
{ const o = { chop: 1, gust: 1, tries: 4, secs: 70 }, wild = sail(23, 172, { ...o, vang: 0, board: 0, sheet: 0 }), calm = sail(23, 172, o); check('23 kn, running with the vang off, the board up and the sheet right out: she rolls', wild.rock > calm.rock * 1.5 && wild.capsized > calm.capsized, `capsized ${wild.capsized} of 4, trimmed for it ${calm.capsized} of 4`); }

/* ---------- a tack ---------- */
for (const kn of [6, 12, 18]) {
  const wind = new P.Wind(kn, 0), sea = new P.Sea(wind), b = new P.Boat({ heading: -44 * D, rig: '7' }); wind.gust = 0; Object.assign(b.ctl, P.rigGuide(kn, 44 * D, b.rig), { autoSheet: true, autoHike: true }); b.settle(0); b.u = 1.5; let v = 0, back = 0, low = 9;
  for (let t = -20; t < 16 && !back; t += dt) { b.assist = t > 0 && (b.twa > 0 || b.twa > -30 * D) ? 1 : 0; wind.step(dt); sea.step(dt); P.helm(b, t > 0 ? 44 * D : -44 * D); b.step(dt, wind, sea); if (t < 0 && t > -5) v += b.sog * dt / 5; if (t > 0) low = Math.min(low, b.sog); if (t > 1 && b.twa < -38 * D && b.sog > .8 * v) back = t; }
  check(`${kn} kn: a tack`, back > 2.5 && back < 8 && low < .9 * v, `back at speed after ${f(back, 1)} s, slowest ${pc(low / v)}`);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
