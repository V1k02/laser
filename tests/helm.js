// node tests/helm.js   Tacks, gybes and sailing by the lee the way a player does them: hold the arrow key, let go at some point, touch nothing else. RIG=4, 6 (default) or 7 picks the sail
const P = require('../js/physics.js'); const rig = process.env.RIG || '6';
globalThis.window = globalThis; window.Phys = P; globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {};
require('../js/i18n.js'); require('../js/keys.js'); require('../js/targets.js'); require('../js/races.js'); require('../js/game.js');
const { D, KN, wrap } = P, dt = 1 / 120;
let bad = 0;

/** dir 1 starts with the wind on the starboard side, -1 on port. letGo: degrees past the wind when the key is released. */
function turn(kn, from, letGo, sheet, dir, ease) {
  const wind = new P.Wind(kn, 0), sea = new P.Sea(wind), tack = from < 90; wind.gust = 0;
  const me = new P.Boat({ rig, heading: -dir * from * D });
  Object.assign(me.ctl, P.rigGuide(kn, from * D, P.RIGS[rig])); me.settle(0); me.u = 1.5; me.ctl.autoSheet = true;
  const g = Object.assign(Object.create(Game.prototype), { me, wind, keys: {}, assist: { push: false }, say() {} });
  const run = () => { g.input(dt); wind.step(dt); sea.step(dt); me.step(dt, wind, sea); };
  for (let t = 0; t < 20; t += dt) run();
  me.ctl.autoSheet = false; if (sheet !== undefined) me.ctl.sheet = sheet;
  const cleat = me.ctl.sheet;      // on manual the sheet is the player's: nothing may move it. ease: this player eases by hand when the boat is overpowered
  const key = (dir > 0) === tack ? 'ArrowRight' : 'ArrowLeft', past = () => tack ? dir * me.heading / D : dir * wrap(Math.PI - me.heading) / D, u0 = me.sog;
  const lee = !tack && letGo <= 12, boom = Math.sign(me.boom); let far = 0;      // a gybe let go of just past dead downwind is sailing by the lee: the boom has to stay where it is, and the boat has to hold that course, within 4 degrees, or 8 on the safe side: when a wave pushes her on, the wind draws further by the lee and the sailor steers back a little
  let held = 0, min = 9, heel = 0, slow = 0; g.keys[key] = 1;
  for (let t = 0; t < 30 && !me.capsized; t += dt) {
    if (g.keys[key]) { held = t; if (past() >= letGo && Math.abs(past()) < 90 || t > 15) g.keys[key] = 0; }
    if (ease) me.ctl.sheet += P.clamp(Math.min(cleat, me.idealSheet()) - me.ctl.sheet, -.9 * dt, .4 * dt);
    run(); if (lee && t > held + 6) { const d = past() - Math.max(letGo, past.at ??= past()); far = Math.max(far, d > 0 ? d : -d / 2); } min = Math.min(min, me.sog); heel = Math.max(heel, Math.abs(me.heel) / D); if (me.sog < Math.min(.6, u0 * .45)) slow += dt;
  }
  const twa = -dir * me.twa / D, fault = me.capsized ? 'CAPSIZED' : lee && Math.sign(me.boom) !== boom ? 'GYBED' : lee && (far > 4 || twa < 155) ? 'WANDERED OFF' : twa < 0 ? 'NOT THROUGH' : twa < 32 ? 'IN IRONS' : slow > 1 ? 'STOPPED' : !ease && me.ctl.sheet !== cleat ? 'SHEET MOVED' : '';
  if (fault) bad++;
  return `held ${held.toFixed(1)}s  min ${(min * KN).toFixed(1)}/${(u0 * KN).toFixed(1)} kn  heel ${heel.toFixed(0)}  ends ${twa.toFixed(0)} deg at ${(me.sog * KN).toFixed(1)} kn  ${fault || 'ok'}`;
}
for (const kn of [5, 8, 11, 16, 20, 24]) for (const dir of [1, -1]) {
  const side = dir > 0 ? 'stbd' : 'port';
  for (const l of [-8, 5, 25, 45, 60]) console.log(`${kn} kn ${side} tack, let go ${l} past:`.padEnd(44), turn(kn, 45, l, undefined, dir, kn > 15 && l > 45));
  for (const [l, s] of [[5], [12], [30], [60], [30, .45], [30, .8]]) console.log(`${kn} kn ${side} gybe, let go ${l} past, sheet ${s ?? 'trimmed'}:`.padEnd(44), turn(kn, 150, l, s, dir, kn > 16 && s > .7));
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;
