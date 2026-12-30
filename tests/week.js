// node tests/week.js   The race of the week, the goals, the badges, and the ghost of the best race.
const fs = require('fs'), box = {}; globalThis.window = globalThis; window.Phys = require('../js/physics.js'); globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {};
globalThis.localStorage = { getItem: k => box[k] ?? null, setItem(k, v) { if (JSON.stringify(box).length + v.length > (globalThis.room || 5e6)) throw Error('full'); box[k] = String(v); }, removeItem(k) { delete box[k]; } };
for (const f of ['i18n', 'words', 'keys', 'targets', 'races', 'tactics', 'rules']) require(`../js/${f}.js`);
window.LEVELS = [{ id: 'tack' }, { id: 'gybe' }]; window.Care = require('../js/care.js');
for (const f of ['fleet', 'season', 'week', 'ghost', 'online', 'shop']) require(`../js/${f}.js`);
const { Week, Ghost, Shop, Online, Places } = window, P = window.Phys;
let bad = 0;
const ok = (what, v, ...x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what, ...(v ? [] : x)); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const game = o => ({ log: [], stars: {}, bests: {}, gain: {}, have: {}, cups: [], week: {}, badges: {}, play: {}, profile: {}, trip: { m: 0, v: 0 }, care: undefined, ...o });

/* ---------- the race ---------- */
const N = window.RACES.length - 1, n = Week.now(), T0 = Math.max(...window.RACES.map(R => R.since || 0));
ok('the same race for everybody', same(Week.race(n), Week.race(n)) && Week.start(n) <= Date.now() && Week.start(n + 1) > Date.now() && new Date(Week.start(n)).getUTCDay() === 1);
ok('every regatta has its turn', new Set(Array.from({ length: N }, (_, i) => Week.race(T0 + N * 4 + i).R.id)).size === N && !Array.from({ length: 300 }, (_, i) => Week.race(i)).some(q => q.R.id === 'club'));
ok('new regattas do not change the weeks before them', [49, 50, 51, 52].map(i => Week.race(i).R.id).join() === 'tatran,nida,balnea,kristal' && Array.from({ length: T0 }, (_, i) => Week.race(i)).every(q => !q.R.since), [49, 50, 51, 52].map(i => Week.race(i).R.id));
ok('with a wind that can be sailed', Array.from({ length: 300 }, (_, i) => Week.race(i).how).every(h => h.kn >= 7 && h.kn <= 18 && h.seed >= 0 && h.seed < 600 && Number.isInteger(h.seed) && h.rig === '6'));

/* ---------- goals ---------- */
ok('three different goals each week', Array.from({ length: 200 }, (_, i) => Week.goals(i)).every(T => T.length === 3 && T[0].id === 'week' && new Set(T.map(q => q.id)).size === 3));
{
  const g = game(), all = { fine: true, late: 1, fouls: 0, boats: 10, place: 1, level: 2, mark: 1, kn: 16, swims: 0, week: true, cup: true, stars: 3 }; g.trip.m = 100; Week.along(g); g.trip.m = 6200; Week.along(g);
  const done = [1, 2, 3].flatMap(() => Week.note(g, all)); const left = Week.goals().filter((q, i) => !(g.week[n].g >> i & 1));
  ok('a good week reaches all of them, each once', g.week[n].g === 7 && !left.length && done.length + (Week.goals().some(q => q.id === 'sail') ? 1 : 0) === 3, g.week[n], done.map(q => q.id));
  ok('and pays for each, and for all three', Shop.earned(g) === 3 * Week.GOAL + Week.ALL, Shop.earned(g));
}
{ const g = game(); Week.note(g, { fine: false, late: 1, fouls: 0, boats: 10, place: 1, level: 2, mark: 1, kn: 16, swims: 0, week: true, cup: false }); ok('a race that was not finished properly counts for nothing', !g.week[n].g && same(g.week[n].k, [0, 0, 0]), g.week[n]); }

/* ---------- badges ---------- */
const nine = window.Fleet.BOATS.map(b => b[0]), L = (r, place, x) => ({ r, c: '6', d: Math.random(), t: 400, k: 12, b: 0, s: 1, f: 0, o: [...nine.slice(0, place - 1), 'You', ...nine.slice(place - 1)], ...x });
{
  const g = game({ log: [L('garda', 1)] }), a = Week.award(g).map(B => B.id); ok('the first win brings two badges, once', same(a, ['win', 'fleet']) && !Week.award(g).length, a);
  g.log = []; ok('a badge stays when its race has left the log', Week.got(g, 'win'));
  const e = game({ log: [L('garda', 1, { l: 0 })] }); Week.award(e); ok('easy rivals do not make the head of the fleet', Week.got(e, 'win') && !Week.got(e, 'fleet'));
  const old = game({ log: Array.from({ length: 12 }, () => L('garda', 3, { s: undefined, f: undefined })) }); Week.award(old); ok('races from before the clock was read prove nothing', !Object.keys(old.badges).length, old.badges);
  const all = game({ log: [...window.RACES.map(R => L(R.id, 1, { l: 2, k: 19 })), L('garda', 1, { k: 7 })], cups: [{ r: 'garda', c: '6', d: 1, n: 5, b: 10, l: 2, p: 1, s: 4 }], stars: Object.fromEntries(Array.from({ length: 40 }, (_, i) => ['l' + i, 3])), week: Object.fromEntries([1, 2, 3, 4].map(k => [k, { t: 0, p: 0, g: 7, k: [1, 1, 1] }])) });
  Week.award(all); ok('every badge can be earned', Week.BADGES.every(B => Week.got(all, B.id)), Week.BADGES.filter(B => !Week.got(all, B.id)).map(B => B.id));
  const gear = Object.values(Shop.ITEM).filter(I => I.badge); ok('gear that has to be earned', gear.length >= 4 && gear.every(I => !I.price && Week.BADGES.some(B => B.id === I.badge)));
  const kit = Object.fromEntries(gear.map(I => [I.kind, I.id])); ok('is worn only by those who have', same(Shop.kit(game({ profile: { kit } })), {}) && same(Shop.kit({ ...all, profile: { kit } }), Object.fromEntries(Shop.SHELF.filter(K => kit[K.id]).map(K => [K.id, kit[K.id]]))));
}

/* ---------- kept, merged, shown to others ---------- */
{
  const a = game({ week: { [n]: { t: 400, p: 3, g: 1, k: [1, 500, 0] } }, badges: { win: 5 } }), b = game({ week: { [n]: { t: 390, p: 5, g: 2, k: [0, 200, 1] }, 3: { t: 300, p: 1, g: 7, k: [1, 1, 1] } }, badges: { win: 3, gun: 9 } }), m = Online.merge(a, b);
  ok('two devices: the best of both', same(m.week[n], { t: 390, p: 3, g: 3, k: [1, 500, 1] }) && m.week[3].t === 300 && same(m.badges, { win: 3, gun: 9 }) && same(Online.merge(m, a), m), m.week, m.badges);
  const c = Online.card({ ...a, profile: { name: 'A' }, bests: Object.fromEntries(Array.from({ length: 70 }, (_, i) => ['r' + i, 100])) }); ok('the time travels with the best times, within what the rules allow', c.bests[Week.key(n)] === 400 && Object.keys(c.bests).length === 66);
  const rows = [['a', 400], ['b', 380], ['c', 0], ['d', 20]].map(([id, t]) => Online.read(id, { name: id, bests: t ? { [Week.key(n)]: t } : {} })); ok('the table of the week, fastest first, without impossible times', same(Online.weekly(rows, n).map(r => r.uid), ['b', 'a']));
  ok('damaged weeks are left out', same(Week.tidy({ x: 1, 5: null, 6: { t: 'a', p: -4, g: 99, k: 'b' }, 7: [] }), { 6: { t: 0, p: 0, g: 7, k: [0, 0, 0] } }) && same(Week.tidy('x'), {}) && same(Week.tidyBadges({ win: 'x', evil: 4 }), {}));
}

/* ---------- the ghost ---------- */
{
  const w = new P.Wind(12, 0), sea = new P.Sea(w), b = new P.Boat({ x: 0, z: 0, heading: -45 * P.D }); b.settle(0); b.ctl.autoSheet = true; const R = new Ghost.Rec(b), way = [];
  for (let t = -12, i = 0; t < 180; t += 1 / 60, i++) { w.step(1 / 60); sea.step(1 / 60); P.helm(b, (Math.floor((t + 12) / 30) % 2 ? 45 : -45) * P.D); b.step(1 / 60, w, sea); R.step(t, t > 100 ? 1 : 0); if (i % 25 === 0 && t > 0 && t < 178) way.push([t, b.x, b.z, b.heading, b.heel]); }
  ok('a race is kept', Ghost.keep('garda/6', R, 179, '6', { kn: 12, seed: 33, level: 1, boats: 10 }) && !Ghost.keep('garda/6', R, 190, '6', {}) && Ghost.get('garda/6').t === 179);
  const S = new Ghost.Shade(Ghost.get('garda/6'), w), off = way.map(([t, x, z, h, l]) => { S.set(t); return [Math.hypot(S.b.x - x, S.b.z - z), Math.abs(P.wrap(S.b.heading - h)) / P.D, Math.abs(S.b.heel - l) / P.D]; }), most = k => Math.max(...off.map(o => o[k]));
  ok('and sails the same way again: 10 cm, four degrees', most(0) < .1 && most(1) < 4 && most(2) < 6, most(0), most(1), most(2));
  let t = -10; for (; t < 60; t += 1 / 60) S.step(1 / 60, t, w, sea); ok('as a boat with a sail that is trimmed', Number.isFinite(S.b.x) && S.b.load !== undefined && S.b.aws > 1);
  ok('it knows how far ahead one is', S.gap(0, 98) > 1.5 && S.gap(0, 103) < -2 && S.gap(5, 10) === null); const kb = box['catspaw-ghosts'].length / 1024; ok('and takes little room', kb < 12, kb);
  globalThis.room = box['catspaw-ghosts'].length * 5.5; for (let i = 0; i < 8; i++) { const now = Date.now; Date.now = () => now() + i * 1000 + 1000; Ghost.keep('r' + i, R, 179, '6', { kn: 12, seed: 1, level: 1, boats: 4 }); Date.now = now; } ok('a full browser loses the oldest, not the newest', !!Ghost.get('r7') && !Ghost.get('r0')); box['catspaw-ghosts'] = '{"a":{"t":5,"f":3},"b":null}'; Ghost.clear(); ok('nothing kept, nothing shown', Ghost.get('a') === null);
}
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;
