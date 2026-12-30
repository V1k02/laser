/* The umpire of a race: who had to keep clear, who owes a penalty, and whether the turns were done.
   Racing Rules of Sailing 2025-2028: 10 opposite tacks, 11 windward boat, 12 boat behind, 13 while tacking, 15 getting right of way, 16 changing course, 17 no luffing after coming from behind to leeward,
   18 room at a mark, 19 room at an obstruction, 20 "Room to tack", 21 boats that took a penalty or go back to start, 22 capsized boats, 23 leaving boats alone that are on another leg, take a penalty or
   still race, 31 touching a mark, 42 only wind and water move the boat, 43 no blame when forced, 44 penalties: two turns for a boat, one for a mark, each one tack and one gybe, all turned the same way,
   promptly and clear of others. Rule 42 costs two turns every time, as at most big regattas; Appendix P would send a boat home the second time.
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
    const m = o.m || (o.m = { side: Math.sign(b.twa) || 1, tacked: -99, head: [], half: 0, seq: null, spin: 0 }), A = Math.abs(b.twa) / D, s = tackOf(b);
    m.t = t;      // by the lee she has not gybed yet
    if (b.capsized) m.wet = t;
    if (m.now && m.now !== s && A < 60) { m.tacking = true; m.from = t; (m.tacks ??= []).push(t); if (m.tacks.length > 4) m.tacks.shift(); }
    m.now = s;
    if (m.tacking && (A > 38 || t - m.from > 8)) {
      m.tacking = false; m.tacked = t;
      if (s !== m.last_ && A > 38) { m.last_ = s; if (o.owe) m.full = []; else { (m.full ??= []).push(t); if (m.full.length > 5) m.full.shift(); } }
    }      // rule 13: until close-hauled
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
  /** On her side, or up again but not yet sailing (rule 22). */
  const down = (o, b, t) => !!b.capsized || !!o.m && t - (o.m.wet ?? -99) < 4 && b.sog < 1.2;
  const overlapped = (p, q) => !astern(p, q) && !astern(q, p);

  /** What she would do without the others (definition: proper course). Returns how many degrees she sails above it, and whether she sails away from where she has to go. Null before the start. */
  function course(C, o, b, t) {
    const s = t > 0 && o.ok && !o.done && C.legs[o.leg]; if (!s) return null;
    const c = s.k === 'gate' && hyp(s.a[0] - b.x, s.a[1] - b.z) > hyp(s.b[0] - b.x, s.b[1] - b.z) ? s.b : s.k === 'gate' ? s.a : s.c;
    // w: how close to the wind the mark lies
    const up = b.heading + b.twa, to = Math.atan2(c[0] - b.x, b.z - c[1]), w = Math.abs(wrap(up - to)) / D, A = Math.abs(b.twa) / D;
    // on a run nobody has to sail deeper than the fastest angle
    const least = w < 50 ? 42 : Math.min(w, 150), aside = Math.abs(wrap(b.heading - to)) / D;
    return { above: least - A, off: w < 50 ? A > 80 || A < 28 : aside > 50 && !(w > 120 && A > 118) };
  }
  /** How far she has turned in the last second and a half, in radians. */
  const swung = o => { const H = o.m && o.m.head; return H && H.length > 3 ? wrap(H[H.length - 1][1] - H[Math.max(0, H.length - 8)][1]) : 0; };

  /** Which of two boats must keep clear, and why. a, b: { o, b }. duty: { who: 'a' | 'b', why }, what the umpire remembers of the two: room at a mark or an obstruction, or a call for room to tack.
   *  contact: they have touched, so judge how it came about too; low: the one that came from behind to leeward. Returns { who: 'a' | 'b' | '', why }. */
  function right(a, b, t, duty = null, contact = false, low = '') {
    const p = a.b, q = b.b, A = a.o, B = b.o, one = (x, y, why) => x === y ? null : { who: x ? 'a' : 'b', why }, at = k => k === 'a' ? a : b,
      not = k => k === 'a' ? 'b' : 'a';
    const nobody = { who: '', why: 'capsized' }, dA = down(A, p, t), dB = down(B, q, t);
    if (dA && dB || A.taking && B.taking) return nobody;
    if (dA || dB)
      return contact && (dA ? p : q).capsized && (dA ? p : q).capsized < 5
        ? nobody
        : { who: dA ? 'b' : 'a', why: 'down' };      // 22: if possible, so not when she fell over right in front of the other
    const free = r => contact && t > 0 && at(r.who === 'a' ? 'b' : 'a').o.off > 2
      ? { who: not(r.who), why: at(r.who).o.taking ? 'spun' : 'leg' }
      : r;      // 23.2
    const back = (o, c) => t > 0 && !o.ok && !o.done && c.z < 1;
    const r21 = one(!!(A.taking || back(A, p)), !!(B.taking || back(B, q)), A.taking || B.taking ? 'turns' : 'early') || one(p.u < -.25, q.u < -.25, 'backing');
    if (r21) return r21.why === 'turns' ? free(r21) : r21;
    if (duty) return duty;
    const mA = A.m || {}, mB = B.m || {};
    if (mA.tacking && mB.tacking) return { who: astern(p, q) || !astern(q, p) && above(p, q) * tackOf(q) < 0 ? 'a' : 'b', why: 'tacking' };
    const r13 = one(!!mA.tacking, !!mB.tacking, 'tacking'); if (r13) return r13;
    const rule = tackOf(p) !== tackOf(q) ? { who: tackOf(p) < 0 ? 'a' : 'b', why: 'port' }
      : astern(p, q) ? { who: 'a', why: 'behind' } : astern(q, p) ? { who: 'b', why: 'behind' } : { who: above(p, q) > 0 ? 'a' : 'b', why: 'windward' };
    // the other boat had the right of way, but had only just got it, or swung into her, or should not have been there
    if (contact) {
      const w = at(rule.who), other = not(rule.who), r = at(other), wm = w.o.m || {}, rm = r.o.m || {};
      if (t - (rm.tacked ?? -99) < 1.6 && !(t - (wm.tacked ?? -99) < 1.6)) return { who: other, why: 'close' };
      const k = swung(r.o), to = wrap(Math.atan2(w.b.x - r.b.x, r.b.z - w.b.z) - r.b.heading);
      if (Math.abs(k) > 24 * D && k * to > 0 && Math.abs(swung(w.o)) < 14 * D) return { who: other, why: 'course' };
      if (low === other && r.o.luff > .4) return { who: other, why: 'luff' };                                                        // 17
      if (t > 0 && A.leg !== B.leg) return free(rule);
    }
    return rule;
  }

  /** Rule 42, for the player: only the wind and the water may move the boat. b: the boat, o: what is remembered. Returns what was done too often, or ''.
   *  pump: the sheet in and out again and again. Allowed: trimming to a gust, and one pull for each wave or gust that can start her surfing or planing (42.3c).
   *  rock: rolling her again and again without a tack or a gybe. scull: working the tiller to and fro. Allowed: turning down to close-hauled when stopped (42.3d). tacks: tack after tack for the roll alone. */
  function propel(o, b, t, h, crowd) {
    const m = o.kin || (o.kin = { s: b.ctl.sheet, dir: 0, pumps: [], rolls: [], helm: [], aws: b.aws, wave: 0 }), c = b.ctl, A = Math.abs(b.twa) / D;
    const keep = (list, s) => { while (list.length && t - list[0] > s) list.shift(); return list.length; };
    m.aws += (b.aws - m.aws) * Math.min(1, h * .8); const gust = Math.abs(b.aws - m.aws) > .09 * m.aws + .15;
    if ((b.waveSlope || 0) < -.03) {
      if (!m.face) m.wave = 1;
      m.face = true;
    } else if (b.waveSlope > 0) m.face = false;                  // her stern has been lifted by a new wave
    if (b.capsized) { m.pumps.length = m.rolls.length = m.helm.length = 0; m.dir = 0; m.s = m.top = c.sheet; return ''; }

    /* a stroke is a quick pull of at least a sixth of the sheet, after letting out as much */
    if (c.autoSheet) { m.dir = 0; m.s = c.sheet; }
    else if (m.dir >= 0 ? c.sheet < m.s - .02 : c.sheet > m.s + .02) { m.dir = m.dir > 0 ? -1 : 1; m.from = m.s; m.t0 = t; m.done = false; m.s = c.sheet; }
    else if (m.dir >= 0 ? c.sheet > m.s : c.sheet < m.s) m.s = c.sheet;
    if (!c.autoSheet && m.dir > 0 && !m.done && m.s - m.from > .16 && t - m.t0 < 1.2) {
      m.done = true; const surf = A > 95 && b.tws > 4.5 && (m.wave || gust); if (surf) m.wave = 0; else if (!gust) m.pumps.push(t);
    }
    if (keep(m.pumps, 7) >= 4) { m.pumps.length = 0; return 'pump'; }

    if (b.body === 1 && !m.body) { m.rolls.push(t); m.r0 = tackOf(b); } if (m.rolls.length && tackOf(b) !== m.r0) m.rolls.length = 0; m.body = b.body === 1;
    if (keep(m.rolls, 16) >= 3) { m.rolls.length = 0; return 'rock'; }

    const side = Math.abs(c.tiller) > .7 ? Math.sign(c.tiller) : 0;
    if (side && side !== m.side) { if (m.side && b.sog < 1.3 && A > 48) m.helm.push(t); m.side = side; }
    if (keep(m.helm, 5) >= 6) { m.helm.length = 0; return 'scull'; }

    const T = o.m && o.m.full || []; if (T.length === 5 && T[4] - T[0] < 32 && !o.owe && t > 0 && !crowd) { T.length = 0; return 'tacks'; }
    return '';
  }

  const WHY = {
    port: [
      tr`You were on port tack and had to keep clear`, tr`She was on port tack and had to keep clear`
    ], windward: [tr`The windward boat keeps clear, and that was you`, tr`The windward boat keeps clear, and that was her`],
    behind: [
      tr`The boat behind keeps clear, and that was you`, tr`The boat behind keeps clear, and that was her`
    ], tacking: [tr`While tacking you keep clear of everybody`, tr`She was tacking and had to keep clear`],
    close: [tr`You tacked too close in front of her`, tr`She tacked too close in front of you`], course: [
      tr`You turned into her without giving her room`, tr`She turned into you without giving you room`
    ],
    room: [
      tr`She was inside at the mark, so you had to give her room`, tr`You were inside at the mark, so she had to give you room`
    ], turns: [tr`A boat doing penalty turns keeps clear, and that was you`, tr`She was doing penalty turns and had to keep clear`],
    early: [
      tr`Going back to start, you keep clear of everybody`, tr`She was going back to start and had to keep clear`
    ], backing: [tr`A boat going backwards keeps clear, and that was you`, tr`She was going backwards and had to keep clear`],
    down: [tr`A capsized boat must be avoided, and that was up to you`, tr`You were capsized, so she had to stay away from you`],
    luff: [tr`You came from behind to leeward, so you must not luff above your course`, tr`She came from behind to leeward, so she must not luff you`],
    pass: [tr`She was inside at the obstacle, so you had to give her room`, tr`You were inside at the obstacle, so she had to give you room`],
    hail: [tr`She called for room to tack and you did not give it`, tr`You called for room to tack and she did not give it`],
    late: [tr`You called for room to tack, so you had to tack at once`, tr`She called for room to tack and then did not tack`],
    leg: [tr`You left your course and got in the way of a boat on another leg`, tr`She left her course and got in your way on another leg`],
    spun: [tr`You left your course and got in the way of a boat doing her penalty`, tr`She left her course and got in the way of your penalty`],
    over: [tr`You have finished. Keep out of the way of boats still racing`, tr`She has finished and had to keep out of your way`],
    pump: [tr`You pumped the sheet in and out again and again`, ''], rock: [tr`You rocked the boat again and again`, ''],
    scull: [tr`You sculled with the tiller, to and fro`, ''], tacks: [tr`You made tack after tack only to roll the boat forward`, '']
  };

  class Umpire {
    /** boats: [{ o, b, name }], the player first. on(e): called with every decision: { t, k: 'boat' | 'mark' | 'done' | 'forced' | 'solo', i, j, why, turns }, and with 'luff' (a warning), 'hail' (i calls j for room to tack),
     *  'you' (i answers "You tack") and 'now' (i has her room and should tack). only: judge the player's own boat alone, as each player does online. land: the shore { dist(x, z), away(x, z) }, or nothing. */
    constructor(C, boats, on, only = false, land = () => null) {
      Object.assign(this, { C, boats, on, only, land, t: -99, pairs: new Map(), marks: new Map() }); for (const q of boats) q.o.owe = q.o.owe || 0;
    }
    pair(i, j) {
      const k = i < j ? i * 10 + j : j * 10 + i; let p = this.pairs.get(k);
      if (!p) this.pairs.set(k, p = { i: Math.min(i, j), last: -99, room: null, pass: null, hail: null, low: '', back: '' });
      return p;
    }
    /** The point both must go round now, if it is the same one. */
    mark(o) {
      if (!o.ok || o.done) return null;
      const s = this.C.legs[o.leg];
      return s && s.k === 'mark' ? { p: s.c, k: o.leg } : s && s.k === 'gate' ? { gate: s, k: o.leg } : null;
    }
    step(t, h) {
      this.t = t; const B = this.boats;
      for (let i = 0; i < B.length; i++) {
        const q = B[i];
        if (q.o.gone) continue;
        const e = watch(q.o, q.b, t, h, !(this.only && i));
        if (e) this.on({ t, k: 'done', i, left: q.o.owe });
      }
      const me = B[0],
        k = me.o.done || me.o.gone ? '' : propel(me.o, me.b, t, h, B.some((q, i) => i && !q.o.gone && hyp(q.b.x - me.b.x, q.b.z - me.b.z) < 5 * LEN));
      if (k) this.give(0, 2, { k: 'solo', why: k });
      if ((this.n = (this.n || 0) + 1) % 6) return; const dt = t - (this.seen ?? t); this.seen = t;
      for (const { o, b } of B) {
        const c = o.gone || b.capsized ? null : course(this.C, o, b, t);
        o.luff = c && c.above > 12 && b.sog > .6 ? (o.luff || 0) + dt : 0; o.off = c && c.off ? (o.off || 0) + dt : 0;
      }
      for (let i = 0; i < B.length; i++)
        for (let j = i + 1; j < B.length; j++) if (!B[i].o.gone && !B[j].o.gone) { this.zone(i, j); this.side(i, j); this.pass(i, j); this.hailed(i, j); }
    }
    /** What the umpire remembers of two boats and of who has to give room: a call for room to tack, a mark, an obstacle. */
    duty(p) {
      return p.hail
        ? { who: p.hail.by === p.i ? 'b' : 'a', why: 'hail' }
        : p.room ? { who: p.room.who, why: 'room' } : p.pass ? { who: p.pass.who, why: 'pass' } : null;
    }
    judge(i, j, contact) { const p = this.pair(i, j); return right(this.boats[i], this.boats[j], this.t, this.duty(p), contact, p.low || ''); }

    /** Rule 17: a boat that was clear astern and comes up to leeward, within two lengths, must not sail above her own course as long as the two are side by side. */
    side(i, j) {
      const a = this.boats[i], b = this.boats[j], p = this.pair(i, j), d = hyp(a.b.x - b.b.x, a.b.z - b.b.z);
      if (d > 6 * LEN || tackOf(a.b) !== tackOf(b.b) || a.b.capsized || b.b.capsized) { p.low = p.back = ''; p.since = this.t; return; }
      const near = Math.abs(above(a.b, b.b)) < 2 * LEN;
      if (!overlapped(a.b, b.b)) { p.back = astern(a.b, b.b) ? 'a' : 'b'; p.low = ''; p.since = this.t; return; }
      if (p.back) { const q = p.back === 'a' ? [a, b] : [b, a]; if (near && above(q[0].b, q[1].b) < 0) p.low = p.back; p.back = ''; } if (!near) p.low = '';
      /* she need not touch to break this one: the player is told, and after three seconds close by it counts */
      const L = p.low && (p.low === 'a' ? i : j); if (L !== 0 || p.low === '') return; const o = a.o, v = p.low === 'a' ? j : i;
      if (P.hulls(a.b, b.b)[0] > LEN || !o.luff) { p.told = 0; return; }
      if (o.luff > .5 && !p.told) {
        p.told = this.t;
        if (this.t - (p.warned ?? -99) > 12) { p.warned = this.t; this.on({ t: this.t, k: 'luff', i: 0, j: v, why: 'luff', turns: 0 }); }
      }
      else if (p.told && this.t - p.told > 3 && this.t - p.last > 7) { p.last = this.t; p.told = 0; this.give(0, 2, { k: 'boat', j: v, why: 'luff' }); }
    }

    /** Rule 19: two boats side by side come to something both have to avoid: the outside one leaves the inside one room to pass it. Not at the start (the launch is a mark there), and at a mark rule 18 counts. */
    pass(i, j) {
      const p = this.pair(i, j), a = this.boats[i].b, b = this.boats[j].b, t = this.t; if (p.pass && t > p.pass.end) p.pass = null;
      if (p.room || p.hail || a.capsized || b.capsized || hyp(a.x - b.x, a.z - b.z) > 3 * LEN || Math.abs(wrap(a.heading - b.heading)) > 50 * D
        || !overlapped(a, b))
        return;
      const h = a.heading + wrap(b.heading - a.heading) / 2, sh = Math.sin(h), ch = Math.cos(h), set = who => {
        if (!p.pass && t - (p.since ?? -99) < 1.2) return;
        p.pass = { who, end: t + 2.5 };
      };
      const L = this.land();
      if (L) {
        const da = L.dist(a.x, a.z) - 9, db = L.dist(b.x, b.z) - 9;
        if (Math.min(da, db) < 1.5 * LEN && Math.abs(da - db) > 1) return set(da < db ? 'b' : 'a');
      }
      const things = this.boats.map((q, k) => k === i || k === j || q.o.gone || !(q.b.capsized || this.keeps(i, k) && this.keeps(j, k))
        ? null
        : q.b).filter(Boolean);
      if (t > 20) things.push({ x: this.C.boat[0], z: this.C.boat[1], u: 0, heading: 0 });
      for (const q of things) {
        const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, on = (q.x - mx) * sh - (q.z - mz) * ch; if (on < -1 || on > 5 * LEN) continue;
        const qx = Math.sin(q.heading) * q.u, qz = -Math.cos(q.heading) * q.u, close = (a.u + b.u) / 2 - (qx * sh - qz * ch);
        if (close < .3) continue;
        const k = Math.min(5, on / close);
        // to the right of each of them, when they get there
        const x = (q.x + qx * k - mx) * ch + (q.z + qz * k - mz) * sh, xa = (a.x - mx) * ch + (a.z - mz) * sh, xb = -xa, A = x - xa, B = x - xb;
        if (A * B > 0 && Math.min(Math.abs(A), Math.abs(B)) < 3.4) return set(Math.abs(A) < Math.abs(B) ? 'b' : 'a');
      }
    }

    /** Rule 20: what stops boat i, close-hauled, within the next few seconds: 'land', the number of a boat she has to avoid, or null. */
    stopped(i) {
      const { b, o } = this.boats[i], sh = Math.sin(b.heading), ch = Math.cos(b.heading);
      if (o.done || b.capsized || b.u < .7 || Math.abs(b.twa) > 56 * D || o.m && o.m.tacking) return null;
      const L = this.land();
      if (L) { const d = L.dist(b.x, b.z); if (d < 9 + 5 * LEN && L.dist(b.x + sh * 4.5 * LEN, b.z - ch * 4.5 * LEN) < Math.min(d, 9)) return 'land'; }
      for (let k = 0; k < this.boats.length; k++) {
        const q = this.boats[k];
        if (k === i || q.o.gone || hyp(q.b.x - b.x, q.b.z - b.z) > 7 * LEN || !(q.b.capsized || tackOf(q.b) !== tackOf(b) && this.keeps(i, k))) continue;
        const x = q.b.x - b.x, z = q.b.z - b.z, vx = Math.sin(q.b.heading) * q.b.u - sh * b.u, vz = ch * b.u - Math.cos(q.b.heading) * q.b.u,
          s = clamp(-(x * vx + z * vz) / (vx * vx + vz * vz + .01), 0, 7);
        if (s > .6 && hyp(x + vx * s, z + vz * s) < 3.2) return k;
      }
      return null;
    }
    /** The boats on her tack that are in her way if she tacks now: to windward of her, or just behind to windward. The nearest first. */
    beside(i) {
      const b = this.boats[i].b, d = j => hyp(this.boats[j].b.x - b.x, this.boats[j].b.z - b.z);
      return this.boats.map((q, j) => j).filter(j => {
        const q = this.boats[j];
        if (j === i || q.o.gone || q.o.done || q.b.capsized || tackOf(q.b) !== tackOf(b) || Math.abs(q.b.twa) > 75 * D || q.o.m && q.o.m.tacking) return false;
        const w = above(q.b, b), f = ahead(q.b, b); return w > .5 && w < 3.2 * LEN && f > -3 * LEN - w * .5 && f < 1.6 * LEN;
      }).sort((x, y) => d(x) - d(y));
    }
    /** Whom boat i may call for room to tack now, or -1. */
    may(i) {
      if (this.boats[i].o.taking || this.boats.some((q, j) => j !== i && this.pair(i, j).hail)) return -1;
      const J = this.beside(i);
      return J.length && this.stopped(i) !== null ? J[0] : -1;
    }
    /** "Room to tack!" on: she passes on a call she got herself, which is always allowed (20.3). */
    hail(i, on = false) {
      const j = on ? this.beside(i)[0] ?? -1 : this.may(i);
      if (j < 0) return false;
      const p = this.pair(i, j); p.hail = { by: i, to: j, t: this.t, state: 'asked' };
      this.on({ t: this.t, k: 'hail', i, j, turns: 0 }); return true;
    }
    /** Who has called boat i and still waits for her answer: { by, t }, or null. */
    asked(i) {
      for (let j = 0; j < this.boats.length; j++) { const h = j !== i && this.pair(i, j).hail; if (h && h.to === i && h.state === 'asked') return h; }
      return null;
    }
    /** The call boat i has made herself, or null. */
    called(i) { for (let j = 0; j < this.boats.length; j++) { const h = j !== i && this.pair(i, j).hail; if (h && h.by === i) return h; } return null; }
    /** Boat i has been called by j, and lets her tack. */
    clears(i, j) { const h = this.pair(i, j).hail; return !!h && h.to === i && h.state !== 'asked'; }
    /** "You tack!" From now on she keeps clear of the boat that called. */
    answer(i) {
      const h = this.asked(i);
      if (!h) return false;
      h.state = 'you'; h.t2 = this.t; this.on({ t: this.t, k: 'you', i, j: h.by, turns: 0 });
      this.on({ t: this.t, k: 'now', i: h.by, j: i, turns: 0 });
      return true;
    }
    /** The course of a call: the answer has to come within five seconds, by tacking or by "You tack"; then the caller tacks at once; when she is round and clear it is over. */
    hailed(i, j) {
      const p = this.pair(i, j), h = p.hail;
      if (!h) return;
      const t = this.t, A = this.boats[h.by], B = this.boats[h.to], gone = q => q.b.capsized || q.o.done || q.o.gone,
        turned = q => q.o.m && ((q.o.m.tacks || []).at(-1) ?? -99) > h.t;
      const mine = k => !this.only || !k; if (gone(A) || gone(B) || t - h.t > 20) { p.hail = null; return; }
      if (h.state === 'asked') {
        if (turned(B)) { h.state = 'turns'; h.t2 = t; this.on({ t, k: 'now', i: h.by, j: h.to, turns: 0 }); }
        else if (turned(A)) { h.state = 'you'; h.t2 = t; }                                          // she did not wait
        else if (t - h.t > 5) { p.hail = null; p.last = t; if (mine(h.to)) this.give(h.to, 2, { k: 'boat', j: h.by, why: 'hail' }); }
        return;
      }
      if (turned(A)) { if (!A.o.m.tacking && (P.hulls(A.b, B.b)[0] > 2 || t - h.t2 > 9)) p.hail = null; return; }
      if (t - h.t2 > 5) { p.hail = null; if (mine(h.by)) this.give(h.by, 2, { k: 'boat', j: h.to, why: 'late' }); }
    }
    /** Rule 18: when the first of two boats comes within three lengths of the mark, the overlap at that moment decides who gives room. It lasts until one of them has left the mark. */
    zone(i, j) {
      const a = this.boats[i], b = this.boats[j], p = this.pair(i, j), A = this.mark(a.o), near = (q, c) => hyp(q.b.x - c[0], q.b.z - c[1]);
      if (p.room) { const far = q => near(q, p.room.c) > ZONE + 3; if (far(a) || far(b)) p.room = null; return; }
      const B = this.mark(b.o);
      if (!A || !B || A.k !== B.k) return;
      let c = A.p;
      if (A.gate) { const w = q => near(q, A.gate.a) < near(q, A.gate.b) ? A.gate.a : A.gate.b; c = w(a); if (c !== w(b)) return; }
      const da = near(a, c), db = near(b, c); if (Math.min(da, db) > ZONE || Math.max(da, db) > ZONE + 3 * LEN) return;
      const beat = q => Math.abs(q.b.twa) < 75 * D;
      if (beat(a) && beat(b) && tackOf(a.b) !== tackOf(b.b)) return;                           // 18.1: not between boats on opposite tacks on a beat
      const over = !astern(a.b, b.b) && !astern(b.b, a.b); p.room = { c, who: over ? da > db ? 'a' : 'b' : astern(a.b, b.b) ? 'a' : 'b' };
    }
    /** Who must keep clear between boats i and j: true if it is i. For the rivals, before anything has happened. */
    keeps(i, j) { const [x, y] = i < j ? [i, j] : [j, i], r = this.judge(x, y); return r.who === '' ? true : r.who === (i < j ? 'a' : 'b'); }
    /** Hulls touched (or, forced, she only just got out of the way). One incident counts once. */
    touch(i, j, forced = false) {
      if (j < i) [i, j] = [j, i];
      const a = this.boats[i], b = this.boats[j], p = this.pair(i, j), fresh = this.t - p.last > 7; p.last = this.t;
      if (!fresh || a.o.done && b.o.done) return null;
      if (a.o.done || b.o.done) {
        const w = a.o.done ? i : j; this.on({ t: this.t, k: 'boat', i: w, j: w === i ? j : i, why: 'over', turns: 0 });
        return null;
      }      // 23.1
      const r = this.judge(i, j, true); if (!r.who) return null; const w = r.who === 'a' ? i : j, v = r.who === 'a' ? j : i; this.boats[v].o.shoved = this.t;
      if (this.only && w) { this.on({ t: this.t, k: 'other', i: w, j: v, why: r.why, turns: 0 }); return r; }
      return this.give(w, 2, { k: forced ? 'forced' : 'boat', j: v, why: r.why });
    }
    /** c: where the mark is. Only marks of the leg she is on count, and the line before the start (rule 31). */
    hit(i, c) {
      if (this.only && i) return null;
      const o = this.boats[i].o, C = this.C, L = C.legs, is = (s, q) => !!s && (s.k === 'mark' ? s.c === q : s.a === q || s.b === q),
        key = i + ':' + c.join(), last = this.marks.get(key) ?? -99;
      this.marks.set(key, this.t);
      if (this.t - last < 7 || o.done) return null; if (!(is(o.ok ? o.leg ? L[o.leg - 1] : C.start : C.start, c) || o.ok && is(L[o.leg], c))) return null;
      if (this.t - (o.shoved ?? -99) < 5) { this.on({ t: this.t, k: 'pushed', i, turns: 0 }); return null; }
      if (o.owe && this.t - o.owed < 5) return null;                                       // 44.1(a): the two turns cover both
      return this.give(i, 1, { k: 'mark', why: 'mark' });
    }
    give(i, n, e) {
      const o = this.boats[i].o;
      if (this.easy) n = 0;
      if (o.owe && this.t - o.owed < 6) { n = Math.max(0, 2 - o.owe); if (!n) return null; }       // all of one tangle is one incident
      o.owe = Math.min(4, (o.owe || 0) + n); o.owed = this.t; if (o.m) o.m.half = 0; const ev = { t: this.t, i, turns: n, ...e }; this.on(ev); return ev;
    }
  }

  /** Where to steer to take a penalty: on until clear of the others, then round and round one way. others: boats, marks: [x, z] to stay away from. Returns a heading, or null while she should sail on. */
  function spin(o, b, others, t, marks = []) {
    if (!o.owe) { o.whirl = 0; o.hold = 0; return null; } const room = Math.min(99, ...others.map(q => hyp(q.x - b.x, q.z - b.z)));
    if (o.whirl && room < 5.5 && t - o.hold > 4) { o.whirl = 0; o.hold = t; }                    // somebody is in the way: get clear first
    if (!o.whirl) {
      o.hold = Math.max(o.hold || -99, o.owed);
      const near = others.some(q => {
        const x = q.x - b.x, z = q.z - b.z, vx = Math.sin(q.heading) * q.u - Math.sin(b.heading) * b.u,
          vz = Math.cos(b.heading) * b.u - Math.cos(q.heading) * q.u, k = clamp(-(x * vx + z * vz) / (vx * vx + vz * vz + .01), 0, 9);
        return hyp(x + vx * k, z + vz * k) < 9;
      });
      if ((room < 10 || near || marks.some(c => hyp(c[0] - b.x, c[1] - b.z) < 13)) && t - o.hold < 25 || b.sog < .7 && t - o.hold < 10) return null;
      o.hold = t; o.whirl = Math.abs(b.twa) < 100 * D ? Math.sign(b.twa) || 1 : -(Math.sign(b.twa) || 1); }      // whichever comes first, the tack or the gybe
    return b.heading + o.whirl * 1.15;
  }

  /** The heading nearest to hd that keeps clear of the others. me: { b, o }, i: her number for the umpire. Returns { hd, slow, hard: number of the boat she had to dodge although she was in the right }. */
  function avoid(U, i, hd, up) {
    const b = U.boats[i].b, near = [], s = Math.sign(wrap(b.heading - up)) || 1, A = Math.abs(wrap(b.heading - up)),
      over = Math.sign(wrap(hd - up)) !== s && A < 85 * D && Math.abs(wrap(hd - up)) < 100 * D;
    for (let j = 0; j < U.boats.length; j++) {
      const q = U.boats[j];
      if (j === i || q.o.gone) continue;
      const d = hyp(q.b.x - b.x, q.b.z - b.z);
      if (d < 30) near.push([q.b, over && !U.clears(j, i) || q.o.taking || U.keeps(i, j), j]);
    }
    const marks = U.C.floats.map(f => f.p).concat([U.C.boat]).filter(c => hyp(c[0] - b.x, c[1] - b.z) < 16);
    if (!near.length && !marks.length) return { hd, slow: false, hard: -1 };
    const sp = Math.max(1, b.sog), turnRate = .55;
    /* a tack costs half her speed for some seconds: whoever forgets that ends up in front of the others */
    const lost = (dir, t) => Math.sign(wrap(dir - up)) !== s && A < 85 * D ? 1 - .55 * clamp(t / 2, 0, 1) * (1 - clamp((t - 4) / 6, 0, 1)) : 1;
    const G = [{}, {}], gapAt = (dir, [q, must]) => {
      let g = 99, run = 0; const far = must ? 8.4 : 1.7, step = must ? .7 : .45;
      for (let t = step; t <= far; t += step) {
        run += sp * step * lost(dir, t);
        const swing = clamp(wrap(dir - b.heading), -turnRate * t, turnRate * t) * .5, a = b.heading + swing * 2, m = b.heading + swing;
        G[0].x = b.x + Math.sin(m) * run; G[0].z = b.z - Math.cos(m) * run; G[0].heading = a;
        G[1].x = q.x + (Math.sin(q.heading) * q.u + Math.cos(q.heading) * q.v) * t;
        G[1].z = q.z + (Math.sin(q.heading) * q.v - Math.cos(q.heading) * q.u) * t; G[1].heading = q.heading;
        g = Math.min(g, P.hulls(G[0], G[1])[0] + (must ? t * -.05 : 0));
      }
      return g;
    };
    const buoy = (dir, c) => {
      let g = 99; const R = c === U.C.boat ? 3.3 : 1;
      for (let t = .4; t <= 3.6; t += .4) {
        const m = b.heading + clamp(wrap(dir - b.heading), -turnRate * t, turnRate * t) * .5, a = 2 * m - b.heading, x = c[0] - b.x - Math.sin(m) * sp * t,
          z = c[1] - b.z + Math.cos(m) * sp * t, k = clamp(x * Math.sin(a) - z * Math.cos(a), -1.9, 1.9);
        g = Math.min(g, hyp(x - Math.sin(a) * k, z + Math.cos(a) * k) - R);
      }
      return g;
    };
    const cost = dir => {
      let c = 0, w = 99, who = -1;
      for (const m of marks) { const g = buoy(dir, m); if (g < .7) c += (.7 - g) * 45; }
      for (const n of near) {
        const g = gapAt(dir, n), least = n[1] ? 1.5 : .25;
        if (g < w) { w = g; who = n[2]; }
        if (g < least) c += (least - g) * (n[1] ? 60 : 90);
      }
      return [c, w, who];
    };
    const first = cost(hd); if (!first[0]) return { hd, slow: false, hard: -1 }; let best = [first[0], hd, first[1]];
    for (const d of [-10, 10, -20, 20, -32, 32, -48, 48, -70, 70, -100, 100]) {
      const x = hd + d * D, a = wrap(x - up);
      if (Math.abs(a) < 41 * D || Math.sign(a) !== s && A < 100 * D) continue;
      const c = cost(x)[0] + Math.abs(d) * .35;
      if (c < best[0]) best = [c, x, 0];
    }
    if (over) {
      const x = up + s * 46 * D, c = cost(x)[0] + 6;
      if (c < best[0]) best = [c, x, 0];
    }                                                      // not now: she would tack in somebody's way
    else if (A < 65 * D && b.u > 1.1) {
      const x = up - s * 45 * D, c = cost(x)[0] + 26;
      if (c < best[0]) best = [c, x, 0];
    }                                 // or tack away
    const must = near.find(n => n[2] === first[2]); return { hd: best[1], slow: best[0] > 25 && b.u > .8, hard: must && !must[1] ? first[2] : -1 };
  }

  window.Rules = { Umpire, right, watch, course, propel, spin, avoid, tackOf, WHY, ZONE };
})();
