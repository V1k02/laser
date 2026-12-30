/* "Rig the boat": whatever the player taps, there is always a step that can be done now, and a wrong one says why.  node tests/rigup.js */
global.window = global; global.document = { getElementById: () => null }; global.matchMedia = () => ({ matches: false }); global.tr = (s, ...v) => s.reduce((a, q, i) => a + q + (v[i] ?? ''), '');
require('../js/physics.js'); require('../js/rigup.js'); const { RigUp } = window, { STEPS } = RigUp; let bad = 0; const check = (ok, name) => { console.log((ok ? 'ok   ' : 'FAIL ') + name); if (!ok) bad++; };
const fresh = () => { const r = Object.create(RigUp.prototype); Object.assign(r, { done: [], t: {}, missed: 0, wrong: [] }); r.ask(); return r; }; let turns = 0, few = 9, wrong = 0, mute = 0, twice = 0;
for (let n = 0; n < 300; n++) {
  const r = fresh(); let s = n * 7919 + 1; const rnd = k => (s = s * 16807 % 2147483647) % k;
  while (!r.over && turns++ < 9999) {
    const o = r.options; if (new Set(o).size !== o.length) twice++; if (r.next().length > 3) few = Math.min(few, o.length); if (!o.some(q => r.can(q))) { wrong++; break; }
    const left = o.filter(q => !r.wrong.includes(q.id)), q = left[rnd(left.length)]; if (!r.pick(q.id)) { if (!q.early || r.now) mute++; if (!r.html().includes(q.early)) mute++; } else { if (!r.html().includes(q.say)) mute++; r.ask(); }
  }
  if (r.done.length !== STEPS.length || !r.html().includes('data-go')) wrong++;
}
check(!wrong, `always one step that can be done, and every way ends with the boat rigged (${turns} taps)`); check(few >= 2, 'more than one to choose from until near the end'); check(!twice, 'no step offered twice at once'); check(!mute, 'a wrong step says why, a right one says how');
const r = fresh(); while (!r.over) { r.pick(r.next().find(q => r.can(q)).id); r.ask(); } check(!r.missed && r.html().includes('Every step'), 'no mistakes, and it says so');
const pos = id => STEPS.findIndex(q => q.id === id); check(STEPS.every(q => q.needs.every(n => pos(n) < pos(q.id))), 'the usual order meets every need'); 
check(STEPS.map(q => q.id).join(' ') === 'joint sail up boom vang strap outhaul cunningham sheet rudder plug launch board hang', 'the order a sailor uses: boom on its pin, vang, strap, outhaul, cunningham, mainsheet, and the rudder under the traveller until the boat floats');
const need = id => { const all = new Set(), add = q => STEPS.find(z => z.id === q).needs.forEach(n => { all.add(n); add(n); }); add(id); return all; };
check(need('strap').has('vang') && need('outhaul').has('vang') && !need('outhaul').has('strap') && need('hang').has('launch') && need('hang').has('rudder') && need('launch').has('rudder'), 'the boom is not lifted before the vang holds it, the outhaul before the strap is no mistake, and the rudder is hung on only afloat');
console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
