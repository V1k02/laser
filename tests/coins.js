// node tests/coins.js   Coins and the chandlery: what sailing pays, what is left after buying, two devices, and what other players may send. Also finds the sailor's cap in the model.
const fs = require('fs'), path = require('path'); globalThis.window = globalThis; window.Phys = require('../js/physics.js'); globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {};
require('../js/i18n.js'); require('../js/words.js'); require('../js/targets.js'); require('../js/races.js'); window.LEVELS = [{ id: 'tack' }]; window.Care = require('../js/care.js'); require('../js/fleet.js'); require('../js/season.js'); require('../js/week.js'); require('../js/online.js'); require('../js/shop.js');
const { Shop, Online } = window; let bad = 0; const ok = (what, v, ...x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what, ...(v ? [] : x)); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fleet = ['Tern', 'Dunlin', 'Plover'], L = (r, place, d = Math.random(), x = {}) => ({ r, c: '6', d, t: 400, k: 12, b: 0, o: [...fleet.slice(0, place - 1), 'You', ...fleet.slice(place - 1)], ...x }), G = o => ({ log: [], stars: {}, gain: {}, have: {}, profile: {}, bests: {}, wallet: 'w', ...o });
const pay = (...log) => Shop.earned(G({ log }));
ok('a regatta pays by place', same([1, 2, 3, 4].map(p => Shop.pays(L('garda', p))), [60, 40, 25, 10])); ok('the club race pays half', same([1, 2, 3, 4].map(p => Shop.pays(L('club', p))), [30, 20, 12, 5]));
ok('easy rivals pay half, strong ones more', same([1, 2, 3, 4].map(p => Shop.pays(L('garda', p, 1, { l: 0 }))), [30, 20, 12, 5]) && same([1, 2, 3, 4].map(p => Shop.pays(L('garda', p, 1, { l: 2 }))), [90, 60, 37, 15]));
{ const ten = ['Tern', 'Dunlin', 'Plover', 'Curlew', 'Avocet', 'Petrel', 'Gannet', 'Skua', 'Puffin'], at = p => ({ r: 'garda', o: [...ten.slice(0, p - 1), 'You', ...ten.slice(p - 1)] }); ok('a big fleet pays every place, the better the more', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every((p, i, a) => Shop.pays(at(p)) > 0 && (!i || Shop.pays(at(p)) <= Shop.pays(at(a[i - 1]))))); }
ok('a first win pays more, once for each race', pay(L('garda', 1)) === 120 && pay(L('garda', 1), L('garda', 1)) === 180 && pay(L('garda', 1), L('kiel', 1)) === 240 && pay(L('garda', 2), L('garda', 1)) === 160);
ok('a disqualified boat gets nothing', pay(L('garda', 4, 1, { q: 1 })) === 0 && pay(L('garda', 1, 1, { q: 1 })) === 0); ok('stars pay ten each', Shop.earned(G({ stars: { tack: 3, gybe: 2, roll: 0, odd: 'x' } })) === 50);
{ const g = G({ log: [L('garda', 1), L('kiel', 3)], have: { 'cap-red': 60 } }); ok('the purse is what was won less what was paid', Shop.purse(g) === 85); g.have['hull-red'] = 400; ok('and never below zero', Shop.purse(g) === 0); }
{ const g = G({ log: [L('garda', 1, 1), L('garda', 1, 2), L('kiel', 2, 3), L('kiel', 1, 4)] }), was = Shop.earned(g); Shop.trim(g, 2); ok('old races leave the log, their coins stay', g.log.length === 2 && Shop.earned(g) === was, Shop.earned(g), was); Shop.trim(g, 0); ok('all of them', Shop.earned(g) === was); }
{ const g = G(); Shop.add(g, Shop.net(3)); Shop.add(g, Shop.net(0)); ok('online races: ten for finishing, twenty for every boat beaten', g.gain.w === 80); }
{ const a = G({ log: [L('garda', 1, 1)], gain: { phone: 70 }, have: { 'cap-red': 60 } }), b = G({ log: [L('garda', 1, 1), L('kiel', 2, 2)], gain: { phone: 30, pc: 50 }, have: { 'vest-navy': 120 } }), m = Online.merge(a, b); ok('two devices: nothing is counted twice, nothing is lost', Shop.earned(m) === 120 + 40 + 70 + 50 && same(m.have, { 'cap-red': 60, 'vest-navy': 120 }), Shop.earned(m), m.have); ok('the same both ways', same(m, Online.merge(b, a))); ok('merging again changes nothing', same(m, Online.merge(m, a))); }
{ const m = Online.pack({ gain: { a: -5, b: 'x', c: 1.5, d: 40, ['k'.repeat(60)]: 3 }, have: [1, 2] }); ok('damaged coins are left out', same(m.gain, { d: 40 }) && same(m.have, {})); }
{ const g = G({ have: { 'vest-navy': 120 }, profile: { kit: { vest: 'vest-navy', cap: 'cap-red', hull: 'vest-navy', suit: '__proto__' } } }); ok('only what was bought is worn', same(Shop.kit(g), { vest: 'vest-navy' }) && same(Shop.look(Shop.kit(g)), { vest: 0x1f3f6b })); }
ok('what other players send is checked', same(Shop.clean({ vest: 'vest-navy', cap: '<b>', hull: 'cap-red', ext: 5, x: 1, constructor: 'y' }), { vest: 'vest-navy' }) && same(Shop.clean(null), {}) && same(Shop.look('x'), {}) && same(Shop.look({ vest: 'constructor' }), {}));
{ const I = Object.values(Shop.ITEM); ok('every shelf begins with what the boat came with', Shop.SHELF.every(K => !K.all[0].price && K.all.slice(1).every(i => i.price === (i.badge ? 0 : K.price))), 0); ok('every thing has its own name', new Set(I.map(i => i.id)).size === I.length); console.log(`     ${I.filter(i => i.price).length} things for ${I.reduce((n, i) => n + i.price, 0)} coins`); }

/* the cap: js/rig.js colours it by the numbers of its vertices, which change if the sailor is built again */
(async () => {
const b = Buffer.from((await require('../js/unpack.js').jobs.boats(new Uint8Array(fs.readFileSync(path.join(__dirname, '../js/models.bin'))))).buffer), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), [, lo, hi] = fs.readFileSync(path.join(__dirname, '../js/rig.js'), 'utf8').match(/CAP = \[(\d+), (\d+)\]/).map(Number);
const prim = j.meshes[j.nodes.find(x => x.name === 'SailorBody').mesh].primitives.find(p => j.materials[p.material].name === 'Sailor'), acc = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], k = { SCALAR: 1, VEC3: 3 }[a.type], o = bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0); return new T(b.buffer.slice(o, o + a.count * k * T.BYTES_PER_ELEMENT)); }, V = acc(prim.attributes.POSITION), F = acc(prim.indices);
let low = 9, top = 0, front = 0, high = 0, cut = 0; for (let i = 0; i < V.length / 3; i++) { const y = V[i * 3 + 1]; if (i >= lo && i <= hi) { low = Math.min(low, y); top = Math.max(top, y); front = Math.max(front, V[i * 3]); } else high = Math.max(high, y); } for (let i = 0; i < F.length; i += 3) { const k = [0, 1, 2].filter(q => F[i + q] >= lo && F[i + q] <= hi).length; if (k && k < 3) cut++; }
ok('the cap is where rig.js looks for it', low > 1.68 && top > high && front > .3 && !cut, { low, top, high, front, cut });
/* the light boats of js/light.js use the points of the full ones: after a new models.bin they have to be made again (blender/light.mjs) */
require('../js/light.js'); const wrong = []; let whole = 0, few = 0;
const decode = text => { const out = []; let last = 0, z = 0, k = 0; for (const c of Buffer.from(text, 'base64')) { z |= (c & 127) << k; if (c > 127) { k += 7; continue; } last += z & 1 ? -(z + 1) / 2 : z / 2; out.push(last); z = k = 0; } return out; };
for (const [node, by] of Object.entries(window.LIGHT)) {
  const prims = new Map(), add = i => { const n = j.nodes[i]; if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) prims.set(j.materials[p.material].name, p); for (const c of n.children || []) add(c); }, at = j.nodes.findIndex(n => n.name === node);
  if (at < 0) { wrong.push(node); continue; } add(at);
  for (const [mat, text] of Object.entries(by)) {
    const p = prims.get(mat); if (!p) { wrong.push(`${node} ${mat}`); continue; }
    const I = decode(text), n = j.accessors[p.attributes.POSITION].count; few += I.length / 3; whole += j.accessors[p.indices].count / 3; if (I.length % 3 || I.some(i => i < 0 || i >= n)) wrong.push(`${node} ${mat}: ${Math.max(...I)} of ${n}`);
  }
}
ok('the light boats fit the model', !wrong.length && few < whole / 4 && few > 1000, wrong, few, whole);
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;
})();
