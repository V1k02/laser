// node tests/rules.js   The umpire in situations set up by hand: rules 10 to 13, 16 to 23, 31 and 42 of the Racing Rules of Sailing 2025-2028. Wind from the north (heading 0), z grows to the south.
const P = require('../js/physics.js'), D = P.D; let bad = 0; const ok = (c, ...a) => { if (!c) { bad++; console.log('FAIL', ...a); } };
globalThis.window = globalThis; window.Phys = P; globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {}; for (const f of ['i18n', 'rules']) require(`../js/${f}.js`);
const C = { legs: [{ k: 'mark', c: [0, -300], id: 1 }, { k: 'mark', c: [0, 0], id: 2 }, { k: 'finish', a: [-20, -300], b: [20, -300], c: [0, -300] }], start: { a: [-30, 0], b: [30, 0], c: [0, 0] }, floats: [], boat: [400, 400] };

/** A race of boats that hold their course: [x, z, heading in degrees, speed, more]. steer(U, t, q): moves the helm. Returns what the umpire said. */
function play(list, secs, { t = 60, steer, easy = false, land, only = false, boom } = {}) {
  const said = [], Q = list.map(([x, z, h, u = 2, more = {}], i) => {
    const b = { x, z, heading: h * D, u, v: 0, r: 0, sog: u, aws: 6, tws: 5, awa: 0, boom: 0, capsized: 0, body: 0, waveSlope: 0, ctl: { sheet: .9, tiller: 0, autoSheet: false }, ...more.b };
    return { name: 'b' + i, b, o: { leg: 0, ok: true, done: 0, ...more.o } };
  });
  const U = new Rules.Umpire(C, Q, e => said.push(e), only, () => land); U.easy = easy; const h = 1 / 30, hit = new Set();
  for (let n = 0; n < secs / h; n++, t += h) {
    if (steer) steer(U, t, Q, h);
    for (const { b } of Q) {
      b.twa = P.wrap(-b.heading); b.awa = b.twa; if (!b.set) b.boom = -Math.sign(b.twa) * Math.min(80, Math.abs(b.twa) / D * .6) * D; b.heading = P.wrap(b.heading + b.r * h); b.sog = Math.abs(b.u); if (b.capsized) b.capsized += h;
      b.x += Math.sin(b.heading) * b.u * h; b.z -= Math.cos(b.heading) * b.u * h;
    }
    U.step(t, h);
    for (let i = 0; i < Q.length; i++) for (let j = i + 1; j < Q.length; j++) if (P.hulls(Q[i].b, Q[j].b)[0] < 0) { U.touch(i, j); hit.add(i + '-' + j); }
  }
  return { said, Q, U, hit, foul: said.filter(e => e.turns).map(e => `${e.i} ${e.why}`).join(', ') };
}
const turn = (b, to, h, rate = .9) => { const d = P.wrap(to * D - b.heading); b.r = Math.abs(d) < .03 ? 0 : Math.sign(d) * rate; };
let r;

/* the old ones still hold */
r = play([[-20, 20, 45, 2], [20, 20, -45, 2]], 15); ok(r.foul === '0 port', 'rule 10', r.foul);                                        // heading 45: wind over the port side
r = play([[0, 0, -45, 2], [7, 7, -45, 3.2]], 15); ok(r.foul === '1 behind', 'rule 12', r.foul);
r = play([[0, 0, -50, 2], [-3, 3, -45, 2]], 40); ok(r.foul === '0 windward', 'rule 11', r.foul);

/* 22: a boat on her side */
r = play([[0, 20, -45, 2], [-14.1, 5.9, -90, 0, { b: { capsized: 9 } }]], 14); ok(r.foul === '0 down', 'rule 22', r.foul);
r = play([[0, 20, -45, 2], [-14.1, 5.9, -90, 0, { b: { capsized: 0 } }]], 14, { steer: (U, t, Q) => { if (t > 67 && !Q[1].b.capsized) Q[1].b.capsized = .01; } }); ok(!/down/.test(r.foul), 'rule 22: she fell over right in front', r.foul);

/* 17: from behind to leeward, then luffing; the same without having been behind is allowed (rule 11) */
const reach = more => [[0, 3, -90, 3, more], [-6, 0, -90, 2.4, more]];                                                                 // boat 0 comes up from behind, to leeward: the wind is in the north, so south is leeward
const leg2 = { o: { leg: 1 } }, west = [[12, 3.6, -90, 3], [0, 0, -90, 2.2]];
C.legs[0].c = [-300, 0]; r = play(west, 26, { steer: (U, t, Q, h) => { const { b } = Q[0]; if (b.x < Q[1].b.x + 1) { b.u = 2.2; turn(b, -50, h, .25); if (P.hulls(b, Q[1].b)[0] < .3) turn(b, -90, h, 2); } } });
ok(r.said.some(e => e.k === 'luff'), 'rule 17: no warning', r.said); ok(/^0 luff/.test(r.foul) || r.hit.size && /0 (luff|course)/.test(r.foul), 'rule 17', r.foul, r.said.length);
r = play([[1, 3.6, -90, 2.2], [0, 0, -90, 2.2]], 14, { steer: (U, t, Q, h) => turn(Q[0].b, t > 63 ? -84 : -90, h, .05) }); ok(!/luff/.test(r.foul) && !r.said.some(e => e.k === 'luff'), 'luffing is allowed for a boat that was never behind', r.foul);
r = play(west, 26, { steer: (U, t, Q) => { if (Q[0].b.x < Q[1].b.x + 1) Q[0].b.u = 2.2; } }); ok(!r.foul && !r.said.length, 'rule 17: keeping her own course', r.said);
r = play(west, 14, { t: -30, steer: (U, t, Q, h) => { const { b } = Q[0]; if (b.x < Q[1].b.x + 1) { b.u = 2.2; turn(b, -84, h, .1); } } }); ok(!r.said.some(e => e.why === 'luff'), 'no proper course before the start', r.said); C.legs[0].c = [0, -300];

/* 19: two on port tack both have to go behind a starboard boat; the outside one leaves no room */
r = play([[0, 40, 45, 2], [-2.6, 42.6, 45, 2], [32, 34, -45, 2]], 6); ok(r.U.pair(0, 1).pass, 'rule 19: nobody noticed the obstacle');
if (r.U.pair(0, 1).pass) { const q = r.U.judge(0, 1); ok(q.why === 'pass', 'rule 19', q); }
const shore = { dist: x => x + 30, away: () => [1, 0] };                                                                                // land in the west
r = play([[-17, 0, 170, 2], [-13, 0, 170, 2]], 3, { land: shore }); { const q = r.U.judge(0, 1); ok(q.why === 'pass' && q.who === 'b', 'rule 19: room between her and the shore', q); }

/* 20: room to tack. Boat 0 to leeward on port tack, boat 1 to windward of her, boat 2 on starboard */
const three = () => [[0, 40, 45, 2], [-5, 37, 45, 2], [29, 40, -45, 2]];
r = play(three(), 4); ok(r.U.stopped(0) === 2 && r.U.may(0) === 1, 'may she call?', r.U.stopped(0), r.U.may(0)); ok(r.U.may(2) === -1, 'the starboard boat has no reason to call');
r = play([[0, 40, 45, 2], [-5, 37, 45, 2]], 2); ok(r.U.may(0) === -1 && !r.U.hail(0), 'no obstacle, no call');
const tackTo = (q, h, to) => { q.b.u = Math.max(1.2, q.b.u - h); turn(q.b, to, h, 1.1); };
r = play(three(), 12, { steer: (U, t, Q, h) => { if (t > 63 && !U.done) U.done = U.hail(0); } }); ok(/1 hail/.test(r.foul), 'rule 20: no answer', r.foul, r.said.map(e => e.k));
r = play(three(), 14, { steer: (U, t, Q, h) => { if (t > 63 && !U.done) U.done = U.hail(0) && t; if (U.done && t > U.done + 1) tackTo(Q[1], h, -45); const c = U.called(0); if (c && c.state !== 'asked' || Q[0].on) { Q[0].on = 1; tackTo(Q[0], h, -45); } } });
ok(!r.foul && r.said.map(e => e.k).join() === 'hail,now', 'rule 20: she tacks, and so do you', r.foul, r.said.map(e => e.k + e.i)); ok(!r.U.called(0), 'the call must end');
r = play(three(), 12, { steer: (U, t, Q, h) => { if (t > 63 && !U.done) U.done = U.hail(0) && t; if (U.done && t > U.done + 1 && !U.said) U.said = U.answer(1); if (U.said) Q[2].b.u = .4; } }); ok(/0 late/.test(r.foul), 'rule 20.2(d): called, answered and not tacked', r.foul);
r = play(three(), 9, { steer: (U, t, Q, h) => { if (t > 63 && !U.done) { U.done = U.hail(0) && t; } if (U.done && !U.said && t > U.done + .5) U.said = U.answer(1); if (U.said) tackTo(Q[0], h, -45); } }); ok(!/^0|, 0/.test(r.foul) && (!r.hit.has('0-1') || /1 hail/.test(r.foul)), 'rule 20: "You tack", and then she has to keep clear', r.foul, [...r.hit]);
r = play([[-24, 20, -45, 2], [-19, 17, -45, 2]].map(q => [q[0] + 24, ...q.slice(1)]), 1, { land: { dist: x => x + 22, away: () => [1, 0] } }); ok(r.U.stopped(0) === 'land', 'the shore stops her', r.U.stopped(0), r.Q[0].b.x);

/* 23: off her course, into a boat on another leg; and a boat that has finished */
{ const mk = (x, z, h, o) => ({ b: { x, z, heading: h * D, twa: P.wrap(-h * D), boom: 0, u: 2, sog: 2, capsized: 0 }, o: { ok: true, leg: 0, m: { tacked: -99, head: [], tacks: [] }, ...o } }), a = mk(0, 0, -60, { leg: 1, off: 5 }), b = mk(1, 3, 60, { leg: 0 });
  ok(Rules.right(a, b, 60, null, true).why === 'leg' && Rules.right(a, b, 60, null, true).who === 'a', 'rule 23.2: judged', Rules.right(a, b, 60, null, true)); ok(Rules.right(a, b, 60).why === 'port', 'before a touch the right of way counts'); a.o.off = 0; ok(Rules.right(a, b, 60, null, true).why === 'port', 'on her proper course she may'); a.o.off = 5; b.o.taking = true; ok(Rules.right(a, b, 60, null, true).why === 'spun', 'rule 23.2: a boat taking a penalty'); }
r = play([[0, 20, -45, 2, { o: { done: 50 } }], [-12, 20, 45, 2]], 9); ok(!r.foul && r.said.some(e => e.why === 'over' && e.i === 0), 'rule 23.1', r.said);

/* 42 */
const alone = (secs, f, more = {}) => play([[0, 0, more.h ?? -60, more.u ?? 2, { b: more.b }]], secs, { steer: (U, t, Q, h) => f(Q[0].b, t - 60, h) }).foul;
const wave = (t, p, lo, hi) => { const k = t % p / p; return k < .5 ? lo + (hi - lo) * k * 2 : hi - (hi - lo) * (k - .5) * 2; };
ok(alone(12, (b, t) => { b.ctl.sheet = wave(t, 1.2, .5, .9); }) === '0 pump' || /0 pump/.test(alone(12, (b, t) => { b.ctl.sheet = wave(t, 1.2, .5, .9); })), '42: pumping'); ok(!alone(12, (b, t) => { b.ctl.sheet = wave(t, 5, .5, .9); }), '42: trimming slowly'); ok(!alone(12, (b, t) => { b.ctl.sheet = wave(t, 1.2, .8, .9); }), '42: small corrections');
ok(!alone(12, (b, t) => { b.ctl.autoSheet = true; b.ctl.sheet = wave(t, 1.2, .5, .9); }), '42: the automatic sheet is not pumping');
ok(!alone(20, (b, t) => { b.ctl.sheet = wave(t, 2.5, .3, .6); b.waveSlope = -.08 * Math.sin(t / 2.5 * 6.283 + 1); }, { h: 160 }), '42.3(c): one pull for each wave'); ok(/pump/.test(alone(20, (b, t) => { b.ctl.sheet = wave(t, 1.1, .3, .6); b.waveSlope = -.08 * Math.sin(t / 5 * 6.283); }, { h: 160 })), '42: more than one for each wave');
ok(/rock/.test(alone(16, (b, t) => { b.body = t % 4 < 1 ? 1 : 0; })), '42: rocking'); ok(!alone(16, (b, t) => { b.body = t % 9 < 1 ? 1 : 0; }), '42: a roll now and then');
ok(/scull/.test(alone(9, (b, t) => { b.ctl.tiller = t % 1.2 < .6 ? 1 : -1; }, { u: .6, h: -80 })), '42: sculling'); ok(!alone(9, (b, t) => { b.ctl.tiller = t % 1.2 < .6 ? 1 : -1; }, { u: .4, h: -20 }), '42.3(d): out of irons'); ok(!alone(9, (b, t) => { b.ctl.tiller = t % 1.2 < .6 ? 1 : -1; }, { u: 2.5, h: -80 }), 'steering at speed is no sculling');
ok(/tacks/.test(alone(34, (b, t, h) => turn(b, Math.floor(t / 5) % 2 ? 45 : -45, h, 1.2))), '42: tack after tack'); ok(!alone(44, (b, t, h) => turn(b, Math.floor(t / 11) % 2 ? 45 : -45, h, 1.2)), 'tacking up a beat');
{ const e = play([[0, 0, -60, 2]], 12, { easy: true, steer: (U, t, Q) => { Q[0].b.ctl.sheet = wave(t, 1.2, .5, .9); } }); ok(!e.foul && !e.Q[0].o.owe && e.said.some(x => x.why === 'pump'), 'without penalties it is only said', e.said); }
for (const k in Rules.WHY) ok(Rules.WHY[k].length === 2 && Rules.WHY[k][0], 'no words for', k);
console.log(bad ? bad + ' FAILED' : 'all ok');  process.exit(bad ? 1 : 0);
