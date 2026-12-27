// node tests/make_targets.js > js/targets.js   Best steady speed (knots) for each wind and angle, used for the "% of target" readout.
// Off the wind every wave carries the boat a little differently, so each figure is the mean of several minutes on different waves. One thread for each sail
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads'), P = require('../js/physics.js'), { D, KN } = P, dt = 1 / 60;
const winds = [4, 7, 10, 13, 16, 20, 24], angles = [30, 40, 50, 65, 80, 95, 110, 130, 150, 180];
const run = (kn, a, rig) => {
  let s = 0, n = 0;
  for (let go = 0; go < (a > 90 ? 6 : 2); go++) {
    const wind = new P.Wind(kn, 0), sea = new P.Sea(wind); wind.gust = 0; for (let i = 0; i < go * 137; i++) sea.step(.05);
    const b = new P.Boat({ heading: -a * D, rig }); Object.assign(b.ctl, P.rigGuide(kn, a * D, b.rig), { autoSheet: true }); b.settle(0); b.u = 1.5;
    for (let t = 0; t < 90; t += dt) { wind.step(dt); sea.step(dt); P.helm(b, -a * D); b.step(dt, wind, sea); if (b.capsized) return 0; if (t > 20) { s += b.sog; n++; } }
  }
  return +(s / n * KN).toFixed(2);
};
if (!isMainThread) parentPort.postMessage(winds.map(w => angles.map(a => run(w, a, workerData))));
else Promise.all(Object.keys(P.RIGS).map(r => new Promise((ok, no) => new Worker(__filename, { workerData: r }).on('message', t => ok([r, t])).on('error', no))))
  .then(all => console.log('window.TARGETS = ' + JSON.stringify({ winds, angles, kn: Object.fromEntries(all) }) + ';'));
