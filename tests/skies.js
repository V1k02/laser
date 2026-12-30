// node tests/skies.js   The sky goes with the wind: the usual one without a number, the same one for the same number, and nothing jumps when one turns into another.
globalThis.window = globalThis; window.Phys = require('../js/physics.js'); require('../js/skies.js'); const { SKIES, pick, of, mix, dice } = Skies; let bad = 0;
const ok = (what, v, ...x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what, ...(v ? [] : x)); }, N = Array.from({ length: 200 }, (_, i) => (i + 1) / 200), share = (kn, at) => N.reduce((s, n) => { const k = pick(kn, n, at); s[k] = (s[k] || 0) + 1; return s; }, {});
const keys = Object.keys(SKIES.fair).join(), flat = S => Object.values(S).flat();
ok('every sky has the same numbers', Object.values(SKIES).every(S => Object.keys(S).join() === keys && flat(S).length === flat(SKIES.fair).length && flat(S).every(v => isFinite(v) && v >= 0)));
ok('in the menu and in lessons it is the usual one', [4, 9, 14, 24].every(kn => pick(kn) === 'fair' && pick(kn, 0, 'garda') === 'fair'));
{ const calm = share(6), breeze = share(12), blow = share(20), garda = share(16, 'garda'), kiel = share(20, 'kiel'); ok('light wind: hazy, late or fair', !calm.grey && !calm.blue && calm.hazy > 40 && calm.late > 40 && calm.fair > 40, calm); ok('a breeze: mostly fair', breeze.fair >= 90 && breeze.blue > 30 && !breeze.grey, breeze);
  ok('strong wind: grey or blue', blow.grey > 80 && blow.blue > 40 && !blow.late && !blow.hazy, blow); ok('blue on Garda, grey in the Baltic', garda.blue > 100 && garda.grey < 40 && kiel.grey > 130, garda, kiel); }
ok('the same number, the same sky', dice(77.25) === dice(77.25) && new Set(N.map(n => dice(n * 1000))).size > 190 && N.every(n => dice(n * 5000) > 0 && dice(n * 5000) <= 1));
ok('the usual sky closes as the wind gets up', of('fair', 11).cover === SKIES.fair.cover && of('fair', 24).cover < .37 && of('fair', 24).power < 2 && of('nonsense', 11).haze === SKIES.fair.haze);
{ const A = SKIES.fair, B = SKIES.late; ok('one turns into the other', JSON.stringify(mix(A, B, 0)) === JSON.stringify(A) && flat(mix(A, B, 1)).every((v, i) => Math.abs(v - flat(B)[i]) < 1e-9)); }
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;
