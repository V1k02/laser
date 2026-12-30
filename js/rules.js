/* The umpire of a race: who had to keep clear, who owes a penalty, and whether the turns were done.
   Racing Rules of Sailing 2025-2028: 10 opposite tacks, 11 windward boat, 12 boat behind, 13 while tacking, 15 getting right of way, 16 changing course, 18 room at a mark, 21 boats that took a penalty or
   go back to start, 31 touching a mark, 43 no blame when forced, 44 penalties: two turns for a boat, one for a mark, each one tack and one gybe, all turned the same way, promptly and clear of others.
   Everybody racing is known by their progress round the course, o: { leg, ok, done, thru } as in Course.track, to which this adds owe (turns still to do) and the memory below. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, wrap, D } = P, hyp = Math.hypot, LEN = 4.23, ZONE = 3 * LEN;
  /** +1 on starboard tack, -1 on port. Dead downwind the boom decides. */
  const tackOf = b => (Math.abs(b.twa) > 120 * D ? -Math.sign(b.boom) : Math.sign(b.twa)) || 1;
  /** How many metres p is ahead of q, along q's hull. */
  const ahead = (p, q) => (p.x - q.x) * Math.sin(q.heading) - (p.z - q.z) * Math.cos(q.heading);
  /** Clear astern: the whole hull behind the other one's stern. */
  const astern = (p, q) => { const d = ahead(p, q), l = LEN / 2 * Math.abs(Math.cos(p.heading - q.heading)); return d + l < -LEN / 2 + .15; };
  /** Metres that p is to windward of q, across q's hull. */
  const above = (p, q) => ((p.x - q.x) * Math.cos(q.heading) + (p.z - q.z) * Math.sin(q.heading)) * tackOf(q);

  /** Called every step for each boat: notices tacks, gybes and hard turns, and counts penalty turns. Returns 'turn' or 'clear' when one was completed. */
  function watch(o, b, t, h, count = true) {
    const m = o.m || (o.m = { side: Math.sign(b.twa) || 1, tacked: -99, head: [], half: 0, seq: null, spin: 0 }), A = Math.abs(b.twa) / D, s = tackOf(b); m.t = t;      // by the lee she has not gybed yet
    if (m.now && m.now !== s && A < 60) { m.tacking = true; m.from = t; } m.now = s; if (m.tacking && (A > 38 || t - m.from > 8)) { m.tacking = false; m.tacked = t; }      // rule 13: until close-hauled
    if (!m.head.length || t - m.head[m.head.length - 1][0] > .2) { m.head.push([t, b.heading]); if (m.head.length > 10) m.head.shift(); }
    m.spin = Math.abs(b.r) > .05 && Math.sign(b.r) !== Math.sign(m.spin) ? b.r * h : m.spin + b.r * h; if (Math.abs(b.r) < .04) m.spin *= 1 - h * .4;
    let done = '';
    if (s !== m.side && A > 12 && A < 168 && !b.capsized) {
      const k = A < 90 ? 'tack' : 'gybe', dir = Math.sign(b.r) || 1, q = m.seq; m.side = s;
      m.half = o.owe > 0 && count ? q && q.dir === dir && q.k !== k && t - q.t < 20 && m.half ? m.half + 1 : 1 : 0; m.seq = { k, dir, t };
      if (m.half === 2) { m.half = 0; o.owe--; done = o.owe ? 'turn' : 'clear'; }
    }
    if (m.half && t - m.seq.t > 20) m.half = 0;
    o.taking = o.owe > 0 && (m.half > 0 || Math.abs(m.spin) > 1.2); return done;
  }
  /** How far she has turned in the last second and a half, in radians. */
  const swung = o => { const H = o.m && o.m.head; return H && H.length > 3 ? wrap(H[H.length - 1][1] - H[Math.max(0, H.length - 8)][1]) : 0; };

  /** Which of two boats must keep clear, and why. a, b: { o, b }. room: who must give room at a mark ('a', 'b' or ''). contact: judge how it came about too. Returns { who: 'a' | 'b' | '', why }. */
  function right(a, b, t, room = '', contact = false) {
    const p = a.b, q = b.b, A = a.o, B = b.o, one = (x, y, why) => x === y ? null : { who: x ? 'a' : 'b', why };
    if (p.capsized || q.capsized || A.taking && B.taking) return { who: '', why: 'capsized' };
    const back = (o, c) => t > 0 && !o.ok && !o.done && c.z < 1, r21 = one(!!(A.taking || back(A, p)), !!(B.taking || back(B, q)), A.taking || B.taking ? 'turns' : 'early') || one(p.u < -.25, q.u < -.25, 'backing'); if (r21) return r21;
    if (room) return { who: room, why: 'room' };
    const mA = A.m || {}, mB = B.m || {}; if (mA.tacking && mB.tacking) return { who: astern(p, q) || !astern(q, p) && above(p, q) * tackOf(q) < 0 ? 'a' : 'b', why: 'tacking' };
    const r13 = one(!!mA.tacking, !!mB.tacking, 'tacking'); if (r13) return r13;
    const T = tackOf(p) !== tackOf(q), rule = T ? { who: tackOf(p) < 0 ? 'a' : 'b', why: 'port' } : astern(p, q) ? { who: 'a', why: 'behind' } : astern(q, p) ? { who: 'b', why: 'behind' } : { who: above(p, q) > 0 ? 'a' : 'b', why: 'windward' };
    if (contact) {                                                 // the other boat had the right of way, but had only just got it, or swung into her
      const [w, r, wm, rm] = rule.who === 'a' ? [a, b, mA, mB] : [b, a, mB, mA], other = rule.who === 'a' ? 'b' : 'a';
      if (t - (rm.tacked ?? -99) < 1.6 && !(t - (wm.tacked ?? -99) < 1.6)) return { who: other, why: 'close' };
      const k = swung(r.o), to = wrap(Math.atan2(w.b.x - r.b.x, r.b.z - w.b.z) - r.b.heading); if (Math.abs(k) > 24 * D && k * to > 0 && Math.abs(swung(w.o)) < 14 * D) return { who: other, why: 'course' };
    }
    return rule;
  }

  const WHY = {
    port: [tr`You were on port tack and had to keep clear`, tr`She was on port tack and had to keep clear`], windward: [tr`The windward boat keeps clear, and that was you`, tr`The windward boat keeps clear, and that was her`],
    behind: [tr`The boat behind keeps clear, and that was you`, tr`The boat behind keeps clear, and that was her`], tacking: [tr`While tacking you keep clear of everybody`, tr`She was tacking and had to keep clear`],
    close: [tr`You tacked too close in front of her`, tr`She tacked too close in front of you`], course: [tr`You turned into her without giving her room`, tr`She turned into you without giving you room`],
    room: [tr`She was inside at the mark, so you had to give her room`, tr`You were inside at the mark, so she had to give you room`], turns: [tr`A boat doing penalty turns keeps clear, and that was you`, tr`She was doing penalty turns and had to keep clear`],
    early: [tr`Going back to start, you keep clear of everybody`, tr`She was going back to start and had to keep clear`], backing: [tr`A boat going backwards keeps clear, and that was you`, tr`She was going backwards and had to keep clear`]
  };

  class Umpire {
    /** boats: [{ o, b, name }], the player first. on(e): called with every decision: { t, k: 'boat' | 'mark' | 'done' | 'forced', i, j, why, turns }. only: judge the player's own boat alone, as each player does online. */
    constructor(C, boats, on, only = false) { Object.assign(this, { C, boats, on, only, t: -99, pairs: new Map(), marks: new Map() }); for (const q of boats) q.o.owe = q.o.owe || 0; }
    pair(i, j) { const k = i < j ? i * 10 + j : j * 10 + i; let p = this.pairs.get(k); if (!p) this.pairs.set(k, p = { last: -99, room: null }); return p; }
    /** The point both must go round now, if it is the same one. */
    mark(o) { if (!o.ok || o.done) return null; const s = this.C.legs[o.leg]; return s && s.k === 'mark' ? { p: s.c, k: o.leg } : s && s.k === 'gate' ? { gate: s, k: o.leg } : null; }
    step(t, h) {
      this.t = t; const B = this.boats;
      for (let i = 0; i < B.length; i++) { const q = B[i]; if (q.o.gone) continue; const e = watch(q.o, q.b, t, h, !(this.only && i)); if (e) this.on({ t, k: 'done', i, left: q.o.owe }); }
      if ((this.n = (this.n || 0) + 1) % 6) return;
      for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) this.zone(i, j);
    }
    /** Rule 18: when the first of two boats comes within three lengths of the mark, the overlap at that moment decides who gives room. It lasts until one of them has left the mark. */
    zone(i, j) {
      const a = this.boats[i], b = this.boats[j], p = this.pair(i, j), A = this.mark(a.o), near = (q, c) => hyp(q.b.x - c[0], q.b.z - c[1]);
      if (p.room) { const far = q => near(q, p.room.c) > ZONE + 3; if (far(a) || far(b)) p.room = null; return; }
      const B = this.mark(b.o); if (!A || !B || A.k !== B.k) return; let c = A.p; if (A.gate) { const w = q => near(q, A.gate.a) < near(q, A.gate.b) ? A.gate.a : A.gate.b; c = w(a); if (c !== w(b)) return; }
      const da = near(a, c), db = near(b, c); if (Math.min(da, db) > ZONE || Math.max(da, db) > ZONE + 3 * LEN) return;
      const beat = q => Math.abs(q.b.twa) < 75 * D; if (beat(a) && beat(b) && tackOf(a.b) !== tackOf(b.b)) return;                           // 18.1: not between boats on opposite tacks on a beat
      const over = !astern(a.b, b.b) && !astern(b.b, a.b); p.room = { c, who: over ? da > db ? 'a' : 'b' : astern(a.b, b.b) ? 'a' : 'b' };
    }
    /** Who must keep clear between boats i and j: true if it is i. For the rivals, before anything has happened. */
    keeps(i, j) { const [x, y] = i < j ? [i, j] : [j, i], p = this.pair(i, j), r = right(this.boats[x], this.boats[y], this.t, p.room ? p.room.who : ''); return r.who === '' ? true : r.who === (i < j ? 'a' : 'b'); }
    /** Hulls touched (or, forced, she only just got out of the way). One incident counts once. */
    touch(i, j, forced = false) {
      if (j < i) [i, j] = [j, i]; const a = this.boats[i], b = this.boats[j], p = this.pair(i, j), fresh = this.t - p.last > 7; p.last = this.t; if (!fresh || a.o.done || b.o.done) return null;
      const r = right(a, b, this.t, p.room ? p.room.who : '', true); if (!r.who) return null; const w = r.who === 'a' ? i : j, v = r.who === 'a' ? j : i; this.boats[v].o.shoved = this.t;
      if (this.only && w) { this.on({ t: this.t, k: 'other', i: w, j: v, why: r.why, turns: 0 }); return r; }
      return this.give(w, 2, { k: forced ? 'forced' : 'boat', j: v, why: r.why });
    }
    /** c: where the mark is. Only marks of the leg she is on count, and the line before the start (rule 31). */
    hit(i, c) {
      if (this.only && i) return null; const o = this.boats[i].o, C = this.C, L = C.legs, is = (s, q) => !!s && (s.k === 'mark' ? s.c === q : s.a === q || s.b === q), key = i + ':' + c.join(), last = this.marks.get(key) ?? -99; this.marks.set(key, this.t);
      if (this.t - last < 7 || o.done) return null; if (!(is(o.ok ? o.leg ? L[o.leg - 1] : C.start : C.start, c) || o.ok && is(L[o.leg], c))) return null;
      if (this.t - (o.shoved ?? -99) < 5) { this.on({ t: this.t, k: 'pushed', i, turns: 0 }); return null; }
      if (o.owe && this.t - o.owed < 5) return null;                                       // 44.1(a): the two turns cover both
      return this.give(i, 1, { k: 'mark', why: 'mark' });
    }
    give(i, n, e) {
      const o = this.boats[i].o; if (this.easy) n = 0; if (o.owe && this.t - o.owed < 6) { n = Math.max(0, 2 - o.owe); if (!n) return null; }       // all of one tangle is one incident
      o.owe = Math.min(4, (o.owe || 0) + n); o.owed = this.t; if (o.m) o.m.half = 0; const ev = { t: this.t, i, turns: n, ...e }; this.on(ev); return ev;
    }
  }

  /** Where to steer to take a penalty: on until clear of the others, then round and round one way. others: boats, marks: [x, z] to stay away from. Returns a heading, or null while she should sail on. */
  function spin(o, b, others, t, marks = []) {
    if (!o.owe) { o.whirl = 0; o.hold = 0; return null; } const room = Math.min(99, ...others.map(q => hyp(q.x - b.x, q.z - b.z)));
    if (o.whirl && room < 5.5 && t - o.hold > 4) { o.whirl = 0; o.hold = t; }                    // somebody is in the way: get clear first
    if (!o.whirl) { o.hold = Math.max(o.hold || -99, o.owed); const near = others.some(q => { const x = q.x - b.x, z = q.z - b.z, vx = Math.sin(q.heading) * q.u - Math.sin(b.heading) * b.u, vz = Math.cos(b.heading) * b.u - Math.cos(q.heading) * q.u, k = clamp(-(x * vx + z * vz) / (vx * vx + vz * vz + .01), 0, 9); return hyp(x + vx * k, z + vz * k) < 9; });
      if ((room < 10 || near || marks.some(c => hyp(c[0] - b.x, c[1] - b.z) < 13)) && t - o.hold < 25 || b.sog < .7 && t - o.hold < 10) return null; o.hold = t; o.whirl = Math.abs(b.twa) < 100 * D ? Math.sign(b.twa) || 1 : -(Math.sign(b.twa) || 1); }      // whichever comes first, the tack or the gybe
    return b.heading + o.whirl * 1.15;
  }

  /** The heading nearest to hd that keeps clear of the others. me: { b, o }, i: her number for the umpire. Returns { hd, slow, hard: number of the boat she had to dodge although she was in the right }. */
  function avoid(U, i, hd, up) {
    const b = U.boats[i].b, near = [], s = Math.sign(wrap(b.heading - up)) || 1, A = Math.abs(wrap(b.heading - up)), over = Math.sign(wrap(hd - up)) !== s && A < 85 * D && Math.abs(wrap(hd - up)) < 100 * D; for (let j = 0; j < U.boats.length; j++) { const q = U.boats[j]; if (j === i || q.o.gone) continue; const d = hyp(q.b.x - b.x, q.b.z - b.z); if (d < 30) near.push([q.b, over || q.o.taking || U.keeps(i, j), j]); }
    const marks = U.C.floats.map(f => f.p).concat([U.C.boat]).filter(c => hyp(c[0] - b.x, c[1] - b.z) < 16); if (!near.length && !marks.length) return { hd, slow: false, hard: -1 }; const sp = Math.max(1, b.sog), turnRate = .55;
    /* a tack costs half her speed for some seconds: whoever forgets that ends up in front of the others */
    const lost = (dir, t) => Math.sign(wrap(dir - up)) !== s && A < 85 * D ? 1 - .55 * clamp(t / 2, 0, 1) * (1 - clamp((t - 4) / 6, 0, 1)) : 1;
    const G = [{}, {}], gapAt = (dir, [q, must]) => { let g = 99, run = 0; const far = must ? 8.4 : 1.7, step = must ? .7 : .45; for (let t = step; t <= far; t += step) { run += sp * step * lost(dir, t); const swing = clamp(wrap(dir - b.heading), -turnRate * t, turnRate * t) * .5, a = b.heading + swing * 2, m = b.heading + swing; G[0].x = b.x + Math.sin(m) * run; G[0].z = b.z - Math.cos(m) * run; G[0].heading = a; G[1].x = q.x + (Math.sin(q.heading) * q.u + Math.cos(q.heading) * q.v) * t; G[1].z = q.z + (Math.sin(q.heading) * q.v - Math.cos(q.heading) * q.u) * t; G[1].heading = q.heading; g = Math.min(g, P.hulls(G[0], G[1])[0] + (must ? t * -.05 : 0)); } return g; };
    const buoy = (dir, c) => { let g = 99; const R = c === U.C.boat ? 3.3 : 1; for (let t = .4; t <= 3.6; t += .4) { const m = b.heading + clamp(wrap(dir - b.heading), -turnRate * t, turnRate * t) * .5, a = 2 * m - b.heading, x = c[0] - b.x - Math.sin(m) * sp * t, z = c[1] - b.z + Math.cos(m) * sp * t, k = clamp(x * Math.sin(a) - z * Math.cos(a), -1.9, 1.9); g = Math.min(g, hyp(x - Math.sin(a) * k, z + Math.cos(a) * k) - R); } return g; };
    const cost = dir => { let c = 0, w = 99, who = -1; for (const m of marks) { const g = buoy(dir, m); if (g < .7) c += (.7 - g) * 45; } for (const n of near) { const g = gapAt(dir, n), least = n[1] ? 1.5 : .25; if (g < w) { w = g; who = n[2]; } if (g < least) c += (least - g) * (n[1] ? 60 : 90); } return [c, w, who]; };
    const first = cost(hd); if (!first[0]) return { hd, slow: false, hard: -1 }; let best = [first[0], hd, first[1]];
    for (const d of [-10, 10, -20, 20, -32, 32, -48, 48, -70, 70, -100, 100]) { const x = hd + d * D, a = wrap(x - up); if (Math.abs(a) < 41 * D || Math.sign(a) !== s && A < 100 * D) continue; const c = cost(x)[0] + Math.abs(d) * .35; if (c < best[0]) best = [c, x, 0]; }
    if (over) { const x = up + s * 46 * D, c = cost(x)[0] + 6; if (c < best[0]) best = [c, x, 0]; }                                                      // not now: she would tack in somebody's way
    else if (A < 65 * D && b.u > 1.1) { const x = up - s * 45 * D, c = cost(x)[0] + 26; if (c < best[0]) best = [c, x, 0]; }                                 // or tack away
    const must = near.find(n => n[2] === first[2]); return { hd: best[1], slow: best[0] > 25 && b.u > .8, hard: must && !must[1] ? first[2] : -1 };
  }

  window.Rules = { Umpire, right, watch, spin, avoid, tackOf, WHY, ZONE };
})();
