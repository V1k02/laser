// node tests/polar.js [polar|controls|manoeuvres]   Steady-state speeds and handling checks for js/physics.js. RIG=4, 6 (default) or 7 picks the sail
const P = require('../js/physics.js'); const rig = process.env.RIG || '6';
const { D, KN } = P, dt = 1 / 60;

function sail(kn, twaDeg, ctl = {}, secs = 45) {
  const wind = new P.Wind(kn, 0); wind.gust = 0;
  const sea = new P.Sea(wind);
  const b = new P.Boat({ rig, heading: -twaDeg * D });
  Object.assign(b.ctl, P.rigGuide(kn, twaDeg * D, P.RIGS[rig]), { autoSheet: true });
  b.settle(0); Object.assign(b.ctl, ctl); b.u = 1.5;
  let n = 0, v = 0, vmg = 0, heel = 0, rud = 0, lee = 0, crew = 0, cap = 0, sheet = 0;
  for (let t = 0; t < secs; t += dt) {
    wind.step(dt); sea.step(dt); P.helm(b, -twaDeg * D); b.step(dt, wind, sea);
    if (b.capsized) { cap = 1; break; }
    if (t > secs * .55) { n++; v += b.sog; vmg += b.vmg; heel += b.heel; rud += b.rudder; lee += b.leeway; crew += b.crewY; sheet += b.ctl.sheet; }
  }
  n = n || 1;
  return { kn: v / n * KN, vmg: vmg / n * KN, heel: heel / n / D, rud: rud / n / D, lee: lee / n / D, crew: crew / n, sheet: sheet / n, cap, boom: b.boom / D, b };
}
const f = (x, n = 1) => x.toFixed(n).padStart(6);

const jobs = {
  polar() {
    for (const w of [5, 8, 12, 16, 21]) {
      console.log(`TWS ${w} kn   twa   kn   vmg   heel   rud   lee  crew  sheet boom`);
      for (const a of [35, 40, 45, 52, 60, 75, 90, 110, 135, 155, 175]) {
        const r = sail(w, a);
        console.log(' '.repeat(12), f(a, 0), f(r.kn), f(r.vmg), f(r.heel), f(r.rud), f(r.lee), f(r.crew, 2), f(r.sheet, 2), f(r.boom), r.cap ? 'CAPSIZE' : '');
      }
    }
  },
  controls() {
    for (const [w, a] of [[6, 45], [11, 45], [20, 45], [12, 90], [12, 165]]) {
      console.log(`--- ${w} kn wind, ${a} deg: boat speed (heel) for control at 0, .25, .5, .75, 1; guide=`, JSON.stringify(P.rigGuide(w, a * D, P.RIGS[rig]), (k, v) => typeof v === 'number' ? +v.toFixed(2) : v));
      for (const k of ['cunningham', 'vang', 'outhaul', 'board'])
        console.log(k.padEnd(11), [0, .25, .5, .75, 1].map(x => { const r = sail(w, a, { [k]: x }); return r.cap ? '  CAPSIZE   ' : `${f(r.kn, 2)} (${f(r.heel)})`; }).join(' '));
      const base = sail(w, a).sheet;
      console.log('sheet      ', [-.25, -.12, 0, .1, .2].map(d => { const s = P.clamp(base + d, 0, 1), r = sail(w, a, { sheet: s, autoSheet: false }); return `${s.toFixed(2)}:${r.cap ? 'CAP' : r.kn.toFixed(2)}`; }).join('  '));
    }
  },
  manoeuvres() {
    for (const w of [6, 12, 18]) for (const [name, from, to] of [['tack', -45, 45], ['gybe', -150, -210]]) {
      const wind = new P.Wind(w, 0), sea = new P.Sea(wind); wind.gust = 0;
      const b = new P.Boat({ rig, heading: from * D });
      Object.assign(b.ctl, P.rigGuide(w, from * D, P.RIGS[rig]), { autoSheet: true }); b.settle(0);
      let done = 0, minU = 99, maxH = 0;
      for (let t = 0; t < 50; t += dt) {
        wind.step(dt); sea.step(dt); P.helm(b, (t < 25 ? from : to) * D); b.step(dt, wind, sea);
        if (t > 25) { minU = Math.min(minU, b.u); maxH = Math.max(maxH, Math.abs(b.heel) / D); if (!done && Math.abs(P.wrap(b.heading - to * D)) < 4 * D) done = t - 25; }
      }
      console.log(w, 'kn', name, 'time', done.toFixed(1), 's  min speed', (minU * KN).toFixed(1), 'kn  max heel', maxH.toFixed(0), ' end', (b.u * KN).toFixed(1), 'boom', (b.boom / D).toFixed(0), b.capsized ? 'CAPSIZED' : '');
    }
    const wind = new P.Wind(12, 0), sea = new P.Sea(wind); wind.gust = 0;       // hands off, sheet released: should luff and stop
    const b = new P.Boat({ rig, heading: -90 * D }); b.ctl.sheet = 0;
    for (let t = 0; t < 40; t += dt) { wind.step(dt); sea.step(dt); P.helm(b, -60 * D); b.step(dt, wind, sea); }
    console.log('sheet dumped at 60 deg: speed', (b.u * KN).toFixed(2), 'kn, flap', b.flap.toFixed(2));
  }
};
jobs[process.argv[2] || 'polar']();
