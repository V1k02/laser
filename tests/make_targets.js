// node tests/make_targets.js > js/targets.js   Best steady speed (knots) for each wind and angle, used for the "% of target" readout
const P = require('../js/physics.js'), { D, KN } = P, dt = 1 / 60;
const winds = [4, 7, 10, 13, 16, 20, 24], angles = [30, 40, 50, 65, 80, 95, 110, 130, 150, 180];
const run = (kn, a, rig) => {
  const wind = new P.Wind(kn, 0), sea = new P.Sea(wind); wind.gust = 0;
  const b = new P.Boat({ heading: -a * D, rig }); Object.assign(b.ctl, P.rigGuide(kn, a * D, b.rig), { autoSheet: true }); b.settle(0); b.u = 1.5;
  let s = 0, n = 0;
  for (let t = 0; t < 110; t += dt) { wind.step(dt); sea.step(dt); P.helm(b, -a * D); b.step(dt, wind, sea); if (b.capsized) return 0; if (t > 20) { s += b.sog; n++; } }
  return +(s / n * KN).toFixed(2);
};
console.log('window.TARGETS = ' + JSON.stringify({ winds, angles, kn: Object.fromEntries(Object.keys(P.RIGS).map(r => [r, winds.map(w => angles.map(a => run(w, a, r)))])) }) + ';');
