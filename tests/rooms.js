// node tests/rooms.js   Online races without a network: a host and guests on links that delay every message, clocks that disagree, bad data, and a whole race seen from every side
const P = require('../js/physics.js'); globalThis.window = globalThis; window.Phys = P; globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {};
require('../js/i18n.js'); require('../js/targets.js'); require('../js/races.js'); window.LEVELS = []; require('../js/online.js'); require('../js/rooms.js');
const D = P.D; let bad = 0, clock = 5000, mail = []; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, v ? '' : JSON.stringify(x)); };
/** Two ends of a connection. Messages arrive in order, after lag() milliseconds, as copies. */
function pair(lag) {
  const end = () => ({ on(k, f) { this[k] = f; }, close() { if (this.shut) return; this.shut = this.to.shut = true; this.close_?.(); post(() => this.to.gone?.(), 5); }, send(m) { if (this.shut) return; const t = JSON.stringify(m); this.at = Math.max(this.at || 0, clock + lag()); mail.push([this.at, () => this.to.data?.(JSON.parse(t))]); } }), a = end(), b = end(); a.to = b; b.to = a;
  for (const e of [a, b]) { const on = e.on; e.on = function (k, f) { on.call(this, k === 'close' ? 'gone' : k, f); }; } return [a, b];
}
const post = (f, ms) => mail.push([clock + ms, f]), pass = (ms, each) => { for (const end = clock + ms; clock < end;) { clock += 5; for (let q; (q = mail.filter(m => m[0] <= clock).sort((a, b) => a[0] - b[0])).length;) { mail = mail.filter(m => m[0] > clock); q.forEach(m => m[1]()); } each && each(); } };
globalThis.setTimeout = (f, ms) => post(f, ms);
const seat = (host, me, ahead) => { const s = { log: [], news: [], left: [], goes: [] }; s.room = new Room(host, me, { changed() {}, go: g => s.goes.push(g), news: (i, d) => s.news.push([i, d]), left: i => s.left.push(i), lost: w => s.lost = w }, () => clock + ahead); s.ahead = ahead; return s; };
// a connection is added twice on purpose: PeerJS can report one two times
const nap = (s, ms) => pass(ms, () => all.forEach(q => q !== s && !q.room.over && q.room.tick()));
const joinTo = (H, G, lag) => { const [a, b] = pair(lag); H.room.add(a); H.room.add(a); G.room.join(b); G.wire = b; return G; }, jitter = m => () => m * (.7 + .6 * Math.random());

const H = seat(true, { name: 'Ján <b>', num: '215 330', nat: 'SVK', rig: '6' }, 0), A = joinTo(H, seat(false, { name: 'Eva', rig: '4' }, 91234), jitter(60)), B = joinTo(H, seat(false, { name: 'eva', rig: '9', num: 'x' }, -3000), jitter(140));
const all = [H, A, B], beat = () => all.forEach(s => s.room.tick()); pass(4000, beat);
ok('three in the room, on every side', all.every(s => s.room.list.length === 3), all.map(s => s.room.list)); ok('nobody shares a name', A.room.list.map(s => s.name).join() === 'Ján <b>,Eva,eva 2', A.room.list); ok('bad details are dropped', H.room.list[2].rig === '6' && H.room.list[2].num === '' && H.room.list[0].num === '215330', H.room.list);
ok('clocks agree within 40 ms', [A, B].every(s => Math.abs(s.room.off + s.ahead) < 40), [A, B].map(s => s.room.off + s.ahead)); ok('names are escaped for the page', Room.esc('<img src=x onerror="a">').indexOf('<') < 0);
H.room.set({ race: 'mladez', rig: '6' }); H.room.set({ kn: 'lots', race: 'mladez' }); pass(500, beat); ok('the race is known to all', all.every(s => s.room.plan.race === 'mladez' && s.room.plan.kn === 10), all.map(s => s.room.plan)); H.room.set({ race: '__proto__' }); ok('an unknown race is not taken', RACES.some(r => r.id === H.room.plan.race)); H.room.set({ race: 'mladez' }); pass(300, beat);

nap(A, 60000); pass(1000, beat); ok('a minute in another app before the race is fine', all.every(s => s.room.list.length === 3 && !s.lost), all.map(s => [s.room.list.length, s.lost])); pass(3000, beat);

/* junk from a guest must not get through or stop the room */
for (const m of [null, 5, 'x', {}, { k: 's' }, { k: 's', n: 0, d: [1, 2] }, { k: 'go', plan: {} }, { k: 'room', list: [] }, { k: 'hi', v: 1, me: null }, { k: 'you', id: 0 }]) A.wire.send(m); pass(400, beat); ok('junk changes nothing', all.every(s => s.room.list.length === 3) && !H.goes.length && !H.news.length);
for (const m of [null, [], { k: 'room', list: 'x' }, { k: 's', n: 0, a: [[1, null], null, 4] }]) A.room.hearHost(m); pass(300); H.room.tell(); pass(400, beat); ok('nor junk from a host', A.room.list.length === 3);

/* a race: every side sails its own boat with the real physics and hears of the others */
H.room.start(); pass(400, beat); ok('the start reaches everyone', all.every(s => s.goes.length === 1)); const guns = all.map(s => s.goes[0].gun - s.ahead); ok('one gun for all, within 40 ms', Math.max(...guns) - Math.min(...guns) < 40, guns); ok('everyone is racing', B.room.list.every(s => s.busy));
const C = COURSES.mladez, V = C.race, h = 1 / 120, SLOT = i => [-32 + i * 13, 50 + (i % 2) * 11];
all.forEach((s, k) => {
  const g = s.goes[0], wind = s.wind = new P.Wind(g.plan.kn, 0), run = wind.mean * .8 * g.seed; wind.gust = V.gust; wind.chop = V.chop; wind.t = g.seed; wind.drift = [Math.sin(Math.PI) * run, -Math.cos(Math.PI) * run]; s.sea = new P.Sea(wind); s.R = { t: -40, leg: 0, ok: false, done: 0 }; s.gun = g.gun - s.ahead;
  s.me = new P.Boat({ rig: g.plan.rig, heading: -60 * D }); [s.me.x, s.me.z] = SLOT(k); s.me.settle(0); s.them = g.list.map((q, i) => i === k ? null : new Remote(q, ...SLOT(i), -60 * D, g.plan.rig, 0)); s.off = []; s.sent = 0; s.room.on.news = (id, d) => s.them.find(q => q && q.id === id).hear(d, s.R.t, C.legs.length);
});
const guide = s => { const b = s.me, up = 0, R = s.R, way = R.done ? [] : Course.route(C, R, b, up, R.t < 0, 40), a = Course.along(way, 7) || Course.along(way, 1), wait = R.t < -9 && !R.ok; return R.done || wait || !a ? -62 * D : a[2]; };
let caught = 0, capsizes = 0; const step = () => { beat(); all.forEach((s, k) => {
  const due = (clock - s.gun) / 1000; if (k === 1 && due > 60 && due < 64) return; if (k === 1 && due >= 64 && !caught) caught = due - s.R.t;                       // one player's page stands still for four seconds
  while (s.R.t + h <= due) { const b = s.me, g = P.rigGuide(10, b.twa, b.rig); s.wind.step(h); s.sea.step(h); if ((s.i = (s.i || 0) + 1) % 12 === 0) s.want = guide(s); Object.assign(b.ctl, g); const hold = s.R.t < -9 || s.R.done; b.ctl.autoSheet = !hold; if (hold) b.ctl.sheet = .15; if (k === 2 && !s.over && s.R.t > 90) { s.over = 1; b.heel = 80 * D; } if (b.capsized) { capsizes = Math.max(capsizes, b.capsized); if (b.capsized > 3) b.rightUp(); } else P.helm(b, s.want || 0); b.assist = Math.abs(P.wrap(s.want - b.heading)) > .8 ? 1 : 0; b.step(h, s.wind, s.sea);
    for (const r of s.them) if (r) { r.act(h); r.b.step(h, s.wind, s.sea); } s.R.t += h; Course.track(C, s.R, b, s.R.t); }
  if (clock - s.sent >= 100) { s.sent = clock; s.room.send(Room.pack(s.me, s.R, s.R.t)); } });
  if (clock % 250 === 0 && H.R.t > -30) all.forEach((s, k) => s.them.forEach((r, i) => { if (r && !(H.R.t > 59 && H.R.t < 67)) s.off.push(Math.hypot(r.b.x - all[i].me.x, r.b.z - all[i].me.z)); })); };
for (let i = 0; i < 700 && !all.every(s => s.R.done); i++) pass(1000, step); pass(2000, step);
ok('penalties travel', (() => { const a = Room.pack(H.me, { leg: 1, ok: true, owe: 2, dsq: true, done: 9 }, 5), s = Room.unpack(a); return s.owe === 2 && s.dsq && s.done === 9 && a[a.length - 1] === 9 && !Room.unpack(a.slice(1)); })());
ok('all three finish', all.every(s => s.R.done), all.map(s => [s.R.leg, s.R.t])); ok('winds are the same', Math.abs(H.wind.puff(10, -80) - B.wind.puff(10, -80)) < .02 && Math.abs(H.wind.t - B.wind.t) < .1, [H.wind.t, B.wind.t]);
all.forEach((s, k) => { const o = [...s.off].sort((a, b) => a - b), at = q => o[Math.floor(o.length * q)]; ok(`side ${k} sees the others where they are: half within ${at(.5).toFixed(2)} m, 95% within ${at(.95).toFixed(2)} m`, at(.5) < .5 && at(.95) < 1.6, o[o.length - 1]); });
const order = s => [[s.R.done, all.indexOf(s)], ...s.them.map((r, i) => r && [r.done, i]).filter(Boolean)].sort((a, b) => a[0] - b[0]).map(a => a[1]).join(); ok('the same result everywhere', all.every(s => order(s) === order(H)) && Math.abs(A.them[0].done - H.R.done) < .01, all.map(order)); ok('the page that stood still caught up', caught > 3.5, caught); ok('a capsize happened and was seen', capsizes > 3); ok('nobody is racing any more', all.every(s => s.room.list.every(q => !q.busy)), all.map(s => s.room.list.map(q => q.busy)));

/* coming and going */
H.room.start(); pass(400, beat); A.room.out(A.room.n); pass(400, beat); ok('back in the room: the others see the boat go', H.left.includes(1) && B.left.includes(1) && !H.room.list[1].busy && H.room.list.length === 3); A.room.out(1); pass(300, beat); ok('an old race changes nothing', H.room.list.filter(s => s.busy).length === 2);
A.room.close(); pass(800, beat); ok('a player who leaves is gone everywhere', H.room.list.length === 2 && B.room.list.length === 2); B.room.tick = () => {}; pass(21000, () => H.room.tick()); ok('silence for 20 s of a race counts as leaving', H.room.list.length === 1, H.room.list); ok('and that player is told', B.lost === 'lost' || B.lost === 'closed', B.lost);
const crowd = Array.from({ length: 6 }, (_, i) => joinTo(H, seat(false, { name: 'N' + i }, i), jitter(30))); pass(1500, () => [H, ...crowd].forEach(s => s.room.tick())); ok('six boats at most', H.room.list.length === 6 && crowd.filter(s => s.lost === 'full').length === 1, crowd.map(s => s.lost)); H.room.close(); pass(1000); ok('the host closing the room is told to all', crowd.filter(s => s.lost === 'closed').length === 5, crowd.map(s => s.lost));
ok('codes read as people type them', Room.code(' bk7-qz ') === 'BK7QZ');
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exit(bad ? 1 : 0);
