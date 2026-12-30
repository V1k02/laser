// node tests/lee.js   Sailing by the lee: past dead downwind with the boom still on the old side. It has to be the quickest way down the run, want a loose vang and the boom out, and end with the boom swinging across
const P = require('../js/physics.js'), { D, KN } = P, dt = 1 / 60; let bad = 0; const no = t => { bad++; console.log('FAIL', t); };
/** Steers to an angle off the wind (180 dead downwind, more is by the lee) and returns speed and speed straight downwind in knots, or how the attempt ended. */
function sail(rig, kn, angle, ctl = {}) {
  let u = 0, v = 0, n = 0, heel = 0;
  for (let go = 0; go < 10; go++) {
    const wind = new P.Wind(kn, 0), sea = new P.Sea(wind), b = new P.Boat({ rig, heading: -150 * D }); wind.gust = 0; for (let i = 0; i < go * 137; i++) sea.step(.05);
    b.settle(0); b.u = 2; Object.assign(b.ctl, P.rigGuide(kn, 170 * D, b.rig), { sheet: 0 }, ctl); const side = Math.sign(b.boom);
    for (let t = 0; t < 55; t += dt) { wind.step(dt); sea.step(dt); P.helm(b, -(150 + (angle - 150) * Math.min(1, t / 8)) * D); b.step(dt, wind, sea); if (b.capsized) return { end: 'capsized' }; if (Math.sign(b.boom) !== side) return { end: 'gybed' }; if (t > 15) { n++; u += b.sog * KN; v -= b.vmg * KN; heel += b.heel / D * -side; } }
  }
  return { u: u / n, v: v / n, heel: heel / n };
}
for (const rig of ['4', '6', '7']) for (const kn of [6, 10, 14, 18]) {
  const run = sail(rig, kn, 180), lee = sail(rig, kn, 190), reach = sail(rig, kn, 160), hard = sail(rig, kn, 190, { vang: 1 }), far = sail(rig, kn, 222), what = `ILCA ${rig}, ${kn} kn`;
  console.log(`${what}: dead run ${run.u?.toFixed(2)}  by the lee ${lee.u?.toFixed(2)} (${lee.v?.toFixed(2)} straight down, the run ${run.v?.toFixed(2)}, a broad reach ${reach.v?.toFixed(2)})  vang tight ${hard.u?.toFixed(2) || hard.end}  heel to windward ${lee.heel?.toFixed(0)}  42 past: ${far.end || 'held'}`);
  if (lee.end) { no(`${what}: ${lee.end} at 10 past`); continue; }
  /* the least there is to gain: an ILCA 7 in 14 knots, which surfs on the waves for more than half of a dead run already */
  if (!(lee.u > run.u * 1.03)) no(`${what}: no faster than a dead run`); if (!(lee.v > run.v * 1.01)) no(`${what}: no sooner at the mark than on a dead run`); if (!(lee.v > reach.v)) no(`${what}: a broad reach is quicker down the run`); if (lee.u > run.u * 1.2) no(`${what}: too much of a good thing`);
  if (!hard.end && hard.u > lee.u * .995) no(`${what}: a tight vang costs nothing`); if (far.end !== 'gybed') no(`${what}: the boom does not swing across at 42 past`);
}
/* off the wind the sail is blown forward at every height, also where it twists out past square to the boat */
for (const s of [1, -1]) for (const angle of [150, 165, 180, 190]) for (const ctl of [{}, { vang: 0, outhaul: 0 }, { vang: 1 }]) {
  const wind = new P.Wind(12, 0), sea = new P.Sea(wind), b = new P.Boat({ rig: '6', heading: -s * 150 * D }), wrong = new Set(); b.settle(0); b.u = 2; Object.assign(b.ctl, P.rigGuide(12, 170 * D, b.rig), { sheet: 0 }, ctl);
  for (let t = 0; t < 16; t += dt) { wind.step(dt); sea.step(dt); P.helm(b, -s * (150 + (angle - 150) * Math.min(1, t / 8)) * D); b.step(dt, wind, sea); if (t > 10) b.st.forEach((o, i) => { if (o.fill > .3 && o.dir !== Math.sign(b.boom)) wrong.add(i + 1); }); }
  if (Math.sign(b.boom) !== -s) no(`${angle} on side ${s}: the boom changed sides`); if (wrong.size) no(`${angle} on side ${s}, ${JSON.stringify(ctl)}: strips ${[...wrong]} of the sail are blown towards the wind`);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;
