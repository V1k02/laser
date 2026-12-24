// node tests/hike.js   Manual and automatic hiking on a reach and on runs: seat, heel and how restless the sailor is. RIG=4, 6 (default) or 7 picks the sail
const P = require('../js/physics.js'), { D } = P; const rig = process.env.RIG || '6';
let bad = 0;
for (const kn of [6, 11, 17]) for (const a of [100, 150, 178]) for (const dir of [1, -1]) for (const hike of dir > 0 ? ['auto', 0, .5, 1] : ['auto', .5]) {
  const w = new P.Wind(kn, 0), sea = new P.Sea(w); w.gust = 0;
  const b = new P.Boat({ rig, heading: -dir * a * D }); Object.assign(b.ctl, P.rigGuide(kn, a * D, P.RIGS[rig]), { autoSheet: true }); b.settle(0); b.u = 1.5;
  let n = 0, y = 0, yy = 0, h = 0, flips = 0, last = 0;
  for (let t = 0; t < 30 && !b.capsized; t += 1 / 120) {
    if (t > 10 && hike !== 'auto') { b.ctl.autoHike = false; b.ctl.hike += P.clamp(hike - b.ctl.hike, -.5 / 120, .5 / 120); }
    w.step(1 / 120); sea.step(1 / 120); P.helm(b, -dir * a * D); b.step(1 / 120, w, sea);
    if (t > 15) { const s = b.crewY * dir; n++; y += s; yy += s * s; h -= b.heel * dir / D; const g = Math.sign(Math.round(s * 4)); if (g && last && g !== last) flips++; if (g) last = g; }
  }
  const m = y / n, ok = !b.capsized; if (!ok && !(hike === 0 && a < 120)) bad++;   // sitting in on a windy reach is meant to tip you in
  console.log(`${kn} kn ${a} deg ${dir > 0 ? 'stbd' : 'port'} hike ${hike}:`.padEnd(32), b.capsized ? 'CAPSIZED' : `seat ${m.toFixed(2)} +-${Math.sqrt(Math.max(0, yy / n - m * m)).toFixed(2)}  leeward heel ${(h / n).toFixed(0)}  side swaps ${flips}`);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;
