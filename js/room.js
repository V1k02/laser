/* A room for online races, seen from one browser. One player's browser is the hub: the others are connected to it, and it passes everything on.
 * Every browser sails its own boat with the full physics and tells the others about it ten times a second. In between, the other boats are sailed here too, with
 * the helm and trim their sailors last reported, and drawn towards where they are said to be. Wind, waves and clock are the same for everyone, so a gust hits all.
 * A seat stays free for a while when its connection breaks. When the hub goes, the next player in the list takes over; js/rooms.js finds the way there.
 * Remote: somebody else's boat. Room: who is in it, the shared clock, the messages. Nothing that arrives is trusted: numbers are checked, names escaped. */
(function () {
  'use strict';
  // VERSION: raise it when boats sail differently, so that nobody races an older game. LEAD: seconds from the button to the gun
  const VERSION = 6, MOST = 6, LETTERS = 'BCDFGHJKLMNPQRSTVWXZ23456789', LONG = 5, LEAD = 40.5;
  // how long a broken connection goes unmentioned, and how long the seat is kept in a race and before one
  const GRACE = 4e3, KEEP = 60e3, KEEP_ASHORE = 150e3;
  const QUIET = 9e3, QUIET_ASHORE = 90e3;                             // silence that counts as a broken connection. Ashore a phone may be away to send the code
  const P = window.Phys, { clamp, wrap } = P, KINDS = ['4', '6', '7'];
  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
    fin = (v, a, b, or = 0) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : or;
  const code = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LONG);
  const random = n => [...crypto.getRandomValues(new Uint8Array(n))].map(v => LETTERS[v % LETTERS.length]).join('');
  const sailor = d => {
    d = d && typeof d === 'object' ? d : {}; const T = window.Online.tidy;
    return { name: window.Words.clean(T(d.name, 24), '?'), nat: String(d.nat || '').replace(/[^A-Z]/g, '').slice(0, 3), num: String(d.num || '').replace(/\D/g, '').slice(0, 6),
      rig: KINDS.includes(d.rig) ? d.rig : '6', kit: window.Shop ? window.Shop.clean(d.kit) : {}, who: window.Looks.clean(d.who) };
  };
  const plan = d => {
    d = d && typeof d === 'object' ? d : {}; const R = window.RACES.find(r => r.id === d.race) || window.RACES[0];
    return { race: R.id, kn: R.kn || Math.round(fin(d.kn, 4, 24, 11)), rig: KINDS.includes(d.rig) ? d.rig : '' };
  };
  /** The name a browser has at the meeting server, as others tell it. */
  const line = p => typeof p === 'string' && /^[\w-]{1,64}$/.test(p) ? p : '';

  /* ---------- a boat as it goes over the wire ---------- */
  const CTL = ['tiller', 'sheet', 'vang', 'cunningham', 'outhaul', 'hike', 'board'],
    BODY = ['x', 'z', 'heading', 'u', 'v', 'r', 'heel', 'p', 'boom', 'crewY', 'capsized', 'righting', 'body', 'push', 'assist'];
  const LIMIT = {
    x: 900, z: 900, heading: 7, u: 12, v: 6, r: 6, heel: 3.2, p: 9, boom: 3.2, crewY: 2, capsized: 1e5, righting: 9, body: 2, push: 1,
    assist: 1
  },
    SIZE = 1 + BODY.length + CTL.length + 6;
  const short = v => Math.round(v * 1000) / 1000;
  /** o: how far round the course, as in Course.track, and the penalty turns still to do. Everybody judges only their own boat (js/rules.js). */
  function pack(b, o, t) {
    return [
      t, ...BODY.map(k => +b[k]), ...CTL.map(k => +b.ctl[k]), (b.ctl.autoHike ? 1 : 0) + (b.ctl.autoSheet ? 2 : 0), o.leg, o.ok ? 1 : 0,
      o.thru ? 1 : 0,
      (o.owe || 0) + (o.dsq ? 8 : 0) + (o.dnf ? 16 : 0) + (t - (o.hail ?? -99) < 2 ? 32 : 0) + (t - (o.you ?? -99) < 2 ? 64 : 0),
      o.done || 0
    ].map(short);
  }
  function unpack(a) {
    if (!Array.isArray(a) || a.length !== SIZE || !a.every(v => typeof v === 'number' && isFinite(v))) return null;
    const s = { t: a[0], b: {}, ctl: {} }; let i = 1;
    for (const k of BODY) s.b[k] = clamp(a[i++], -LIMIT[k], LIMIT[k]);
    for (const k of CTL) s.ctl[k] = clamp(a[i++], k === 'tiller' ? -1 : 0, 1);
    s.b.capsized = Math.max(0, s.b.capsized); s.b.body = Math.max(0, Math.round(s.b.body)); s.b.assist = Math.max(0, s.b.assist);
    s.ctl.autoHike = !!(a[i] & 1); s.ctl.autoSheet = !!(a[i++] & 2); s.leg = Math.max(0, Math.floor(a[i++]));
    s.ok = a[i++] === 1; s.thru = a[i++]; const w = Math.max(0, Math.floor(a[i++])); s.owe = Math.min(4, w & 7);
    s.dsq = !!(w & 8); s.dnf = !!(w & 16); s.hail = !!(w & 32); s.you = !!(w & 64); s.done = Math.max(0, a[i]);
    return s;
  }

  class Remote {
    constructor(who, x, z, heading, rig, from) {
      this.id = who.id; this.name = who.name; this.b = new P.Boat({ x, z, heading, rig }); this.b.settle(from);
      this.leg = this.done = this.thru = this.quiet = 0; this.ok = this.left = this.away = false; this.last = -1e9;
      this.e = { x: 0, z: 0, heading: 0, heel: 0, boom: 0 };
    }
    /** Not to be seen: for good, or until the connection is back. */
    get gone() { return this.left || this.away; }
    set gone(v) { this.left = v; }
    /** News of the boat. It is a moment old: carry it on to now (t, race time), and close the gap over the next steps instead of jumping. */
    hear(a, t, legs) {
      const s = unpack(a);
      if (!s || s.t <= this.last) return;
      const b = this.b, q = s.b, age = clamp(t - s.t, 0, 1.5), sh = Math.sin(q.heading), ch = Math.cos(q.heading), first = this.last === -1e9;
      this.last = s.t; this.quiet = 0;
      const to = {
        x: q.x + (sh * q.u + ch * q.v) * age, z: q.z + (sh * q.v - ch * q.u) * age, heading: wrap(q.heading + q.r * age), heel: q.heel,
        boom: q.boom
      },
        far = first || Math.hypot(to.x - b.x, to.z - b.z) > 12;
      for (const k in to) { const d = k === 'heading' ? wrap(to[k] - b[k]) : to[k] - b[k]; if (far) { b[k] = to[k]; this.e[k] = 0; } else this.e[k] = d; }
      for (const k of ['u', 'v', 'r', 'p', 'crewY']) b[k] += (q[k] - b[k]) * (far ? 1 : .6);
      if (q.body && !b.body) { b.bodyT = 0; b.bodySide = b.face; }
      if (!!q.capsized !== !!b.capsized || Math.abs(q.righting - b.righting) > .5) { b.capsized = q.capsized; b.righting = q.righting; }
      b.body = q.body; b.push = q.push; b.assist = q.assist; Object.assign(b.ctl, s.ctl);
      this.leg = Math.min(s.leg, legs - 1); this.ok = s.ok; this.thru = s.thru;
      if (s.owe > (this.owe || 0)) this.owed = t;
      this.owe = s.owe; this.dsq = s.dsq; this.dnf = s.dnf; this.hail = s.hail; this.you = s.you;
      if (s.done && !this.done) this.done = s.done;
    }
    act(dt) {
      const b = this.b, k = Math.min(1, dt * 6); for (const i in this.e) { const d = this.e[i] * k; this.e[i] -= d; b[i] += d; }
      if ((this.quiet += dt) > 3) { const f = Math.exp(-dt * 1.5); b.u *= f; b.v *= f; b.r *= f; }      // nothing heard: let it drift to a stop
    }
  }

  /* ---------- the room ---------- */
  class Room {
    /** on: changed(), go(race), news(id, state), away(id), back(id), left(id), broken(bye), mended(), lost(why). A link is a PeerJS connection, or anything with send(), close() and on(). */
    constructor(host, me, on, now = () => performance.now()) {
      Object.assign(this, {
        host, on, now, me: sailor(me), id: host ? 0 : -1, hostId: host ? 0 : -1, key: random(20), keys: new Map(), banned: new Set(), list: [], links: new Map(), since: new Map(), plan: plan({}), n: 0,
        off: 0, best: Infinity, next: 1, fresh: new Map(), flushed: 0, pinged: -1e9, broken: 0, over: false, code: '', auto: false, open: 0, at: 0,
      });
      if (host) { this.list.push({ id: 0, ...this.me, name: this.free(this.me.name), busy: false }); this.keys.set(0, this.key); }
    }
    say(link, m) {
      if (!link || link.dataChannel && link.dataChannel.bufferedAmount > 65536 && m.k === 's') return;
      try { link.send(m); } catch (e) { /* closing: the silence is noticed below */ }
    }
    all(m) { for (const [, l] of this.links) if (l.id !== undefined) this.say(l.link, m); }
    of(id) { for (const [, l] of this.links) if (l.id === id) return l; return null; }
    seat(id) { return this.list.find(s => s.id === id); }
    room() { return { k: 'room', host: this.id, plan: this.plan, n: this.n, list: this.list, code: this.code, auto: this.auto, open: this.open, at: this.at }; }
    tell() {
      if (this.host) {
        this.all(this.room()); const h = this.heirs()[0], l = h && this.of(h.id);
        if (l) this.say(l.link, { k: 'will', keys: [...this.keys] });
      }      // the heir can then tell who is who
      this.on.changed();
    }
    /** Who takes over when the one who leads the room is gone, first in line first. */
    heirs() { return this.list.filter(s => s.id !== this.hostId && s.p && !s.away); }
    rank() { const i = this.heirs().findIndex(s => s.id === this.id); return i < 0 ? 0 : i; }
    /** Two sailors never have the same name; "You" is what the game calls its own player. */
    free(name) {
      const used = new Set(['you', ...this.list.map(s => s.name.toLowerCase())]); let n = name || '?', i = 2;
      while (used.has(n.toLowerCase())) n = `${name || '?'} ${i++}`;
      return n;
    }
    racing() { return this.list.some(s => s.busy); }
    /** Those the next race would start with. In a room that starts by itself nobody is taken along who has not come back to it. */
    ready() { return this.list.filter(s => !s.away && !this.since.has(s.id) && !(this.auto && (s.rest || s.busy))); }

    /* ---- the one who leads the room ---- */
    /** Somebody has connected. They are in once they have said who they are. */
    add(link) {
      if (this.links.has(link)) return;                                      // PeerJS sometimes says twice that a connection is open
      const l = { link, id: undefined, heard: this.now(), came: this.now(), n: 0 }; this.links.set(link, l);
      link.on('data', m => { if (!this.over && this.links.has(link)) this.hearGuest(l, m); });
      link.on('close', () => this.drop(l)); link.on('error', () => this.drop(l));
    }
    no(l, why) { this.say(l.link, { k: 'no', why }); setTimeout(() => { this.links.delete(l.link); l.link.close(); }, 600); }
    hearGuest(l, m) {
      if (!m || typeof m !== 'object') return; l.heard = this.now(); if (++l.n > 150) return;             // a flood: the rest of this second is not read
      if (m.k === 'ping') return this.say(l.link, { k: 'pong', a: m.a, b: this.now() });
      if (l.id === undefined) return this.greet(l, m);
      if (m.k === 'bye') return this.drop(l, true); if (m.k === 'nap') return this.drop(l);
      if (m.k === 'in') { const s = this.seat(l.id); if (s && s.rest) { s.rest = false; this.tell(); } return; }
      if (m.n !== this.n) return; if (m.k === 'out') this.gone(l.id);
      if (m.k === 's') { const s = unpack(m.d); if (!s) return; if (s.done) this.idle(l.id); this.fresh.set(l.id, m.d); this.on.news(l.id, m.d); this.flush(); }
    }
    greet(l, m) {
      const key = typeof m.key === 'string' && m.key.length > 11 ? m.key.slice(0, 40) : '';
      if (m.k === 'ask') { if (this.open) this.say(l.link, this.info()); return; }
      if (m.k === 'heir') return this.claimed(l, m.id, key);
      if (m.k !== 'hi') return; if (m.v !== VERSION) return this.no(l, 'old'); if (key && this.banned.has(key)) return this.no(l, 'out');
      const p = line(l.link.peer), known = this.list.find(s => s.id !== this.id && (this.keys.has(s.id) ? key && this.keys.get(s.id) === key : p && s.p === p));
      if (known) return this.back(l, known, key, p);
      if (this.list.length >= MOST) { const s = this.list.find(s => s.away); if (!s) return this.no(l, 'full'); this.remove(s.id); }
      const s = sailor(m.me); l.id = this.next++;
      if (key) this.keys.set(l.id, key);
      this.list.push({ id: l.id, ...s, name: this.free(s.name), busy: false, p });
      this.say(l.link, { k: 'you', id: l.id, host: this.id, b: this.now() }); this.tell();
    }
    /** Somebody whose connection broke is here again and gets the old seat. */
    back(l, s, key, p) {
      const old = this.of(s.id); if (old) { this.links.delete(old.link); try { old.link.close(); } catch (e) { /* already */ } }
      l.id = s.id; s.p = p;
      if (key) this.keys.set(s.id, key);
      this.since.delete(s.id); const was = s.away; s.away = false;
      this.say(l.link, { k: 'you', id: s.id, host: this.id, b: this.now() });
      if (was) this.on.back(s.id);
      this.tell();
    }
    /** What somebody sees of an open room before they come in. */
    info() {
      return {
        k: 'info', v: VERSION, plan: this.plan, count: this.list.filter(s => !s.away).length, busy: this.racing(), auto: this.auto,
        name: (this.seat(this.id) || {}).name
      };
    }
    /** Out of this race, but still in the room. */
    gone(id) { this.flush(true); this.all({ k: 'out', id, n: this.n }); this.on.left(id); this.idle(id); }
    idle(id) { const s = this.seat(id); if (s && s.busy) { s.busy = false; this.tell(); } }
    /** A connection has ended. final: on purpose; otherwise the seat is kept for a while. */
    drop(l, final) {
      if (!this.links.delete(l.link)) return;
      try { l.link.close(); } catch (e) { /* already */ }
      if (l.id === undefined || this.over || !this.seat(l.id)) return;
      if (final) return this.remove(l.id); if (!this.since.has(l.id)) this.since.set(l.id, this.now()); this.on.changed();
    }
    remove(id) {
      this.list = this.list.filter(s => s.id !== id); this.since.delete(id); this.keys.delete(id); this.fresh.delete(id);
      this.on.left(id); this.tell();
    }
    /** Somebody is sent out and cannot come back. */
    kick(id) {
      const l = this.of(id);
      if (!this.host || id === this.id) return;
      const k = this.keys.get(id);
      if (k) this.banned.add(k);
      if (l) { this.no(l, 'out'); this.links.delete(l.link); }
      this.remove(id);
    }
    set(d) { this.plan = plan({ ...this.plan, ...d }); this.tell(); }
    start() {
      const all = this.ready(), go = all.map(s => s.id);
      if (!go.length) return;
      this.n++; this.at = 0; this.fresh.clear();
      for (const s of this.list) { s.busy = go.includes(s.id); if (this.auto && s.busy) s.rest = true; }
      const m = { ...this.room(), k: 'go', gun: this.now() + LEAD * 1000, seed: Math.floor(Math.random() * 600), go };
      this.all(m); this.on.changed();
      if (go.includes(this.id)) this.on.go(this.race(m, m.gun));
    }
    race(m, gun) {
      return { n: this.n, plan: this.plan, gun, seed: fin(m.seed, 0, 600), list: this.list.filter(s => m.go.includes(s.id)).map(s => ({ ...s })), id: this.id };
    }
    /** The heir says it leads the room now. True if nobody is connected here any more; then this browser was the one that was cut off. */
    claimed(l, id, key) {
      if (!key || this.keys.get(id) !== key) return this.no(l, 'who'); if ([...this.links.values()].some(q => q.id !== undefined)) return this.no(l, 'host');
      this.say(l.link, { k: 'yes' }); this.yield(); this.on.broken({ heir: id, p: line(l.link.peer) });
    }
    /** From leading the room to being a guest in it, with the connection still to be found. */
    yield() {
      const links = [...this.links.keys()]; this.links.clear();
      setTimeout(() => links.forEach(k => { try { k.close(); } catch (e) { /* already */ } }), 400);
      this.host = false; this.hostId = -1; this.link = null; this.since.clear(); this.broken = this.now();
    }

    /* ---- a guest ---- */
    /** Says who this is, and waits to be let in. done(why): empty when it worked. */
    knock(link, done, ms = 6000) {
      let end = why => { clearTimeout(t); end = () => {}; if (why) try { link.close(); } catch (e) { /* already */ } done(why); };
      const t = setTimeout(() => end('blocked'), ms);
      link.on('data', m => {
        if (this.link === link) { if (!this.over) this.hearHost(m); return; } if (!m || typeof m !== 'object') return;
        if (m.k === 'no') end(['full', 'old', 'out', 'wait'].includes(m.why) ? m.why : 'closed');
        if (m.k === 'you') { if (this.over || this.host || this.link) return end('late'); this.link = link; this.hearHost(m); end(''); }
      });
      const cut = () => { if (this.link === link) this.snap(); else end('lost'); }; link.on('close', cut); link.on('error', cut);
      this.say(link, { k: 'hi', v: VERSION, me: this.me, key: this.key });
    }
    join(link) { this.knock(link, why => { if (why) this.lose(why); }); }
    hearHost(m) {
      if (!m || typeof m !== 'object') return; const now = this.heard = this.now();
      if (m.k === 'pong') {
        const rtt = now - fin(m.a, 0, 1e12, now); this.best += 2;
        if (rtt >= 0 && rtt <= this.best && typeof m.b === 'number') { this.best = rtt; this.off = m.b + rtt / 2 - now; }
        return;
      }   // the quickest answer tells the time best
      if (m.k === 'out') { if (m.n === this.n && m.id !== this.id) this.on.left(m.id); return; }
      if (m.k === 'you') {
        this.id = Number.isInteger(m.id) ? m.id : -1; this.hostId = Number.isInteger(m.host) ? m.host : 0; this.best = Infinity;
        this.asked = 0; this.off = fin(m.b, 0, 1e12, now) - now; const b = this.broken; this.broken = 0;
        if (b) this.on.mended();
        return;
      }
      if (m.k === 'no') return this.lose(m.why === 'out' ? 'out' : 'closed');
      if (m.k === 'bye') return Number.isInteger(m.heir) ? this.snap({ heir: m.heir, p: line(m.p), nap: !!m.nap }) : this.lose('closed');
      if (this.id < 0) return;
      if (m.k === 'will') {
        if (Array.isArray(m.keys))
          this.keys = new Map(m.keys.filter(q => Array.isArray(q) && Number.isInteger(q[0]) && typeof q[1] === 'string').slice(0, MOST));
        return;
      }
      if (m.k === 'room') { this.read(m); this.on.changed(); return; }
      if (m.k === 'go') {
        this.read(m); this.on.changed();
        if (Array.isArray(m.go) && m.go.includes(this.id) && this.seat(this.id)) this.on.go(this.race(m, fin(m.gun, 0, 1e12) - this.off));
        return;
      }
      if (m.k === 's' && m.n === this.n && Array.isArray(m.a))
        for (const q of m.a.slice(0, MOST)) if (Array.isArray(q) && q[0] !== this.id) this.on.news(q[0], q[1]);
    }
    read(m) {
      const was = this.list; this.plan = plan(m.plan); this.n = fin(m.n, 0, 1e9); this.code = code(m.code) || this.code;
      this.auto = m.auto === true; this.open = Math.floor(fin(m.open, 0, 9));
      this.at = m.at ? fin(m.at, 0, 1e12) - this.off : 0;
      if (Number.isInteger(m.host)) this.hostId = m.host;
      const seen = new Set();
      this.list = (Array.isArray(m.list) ? m.list : []).filter(s => s && Number.isInteger(s.id) && !seen.has(s.id) && seen.add(s.id)).slice(0, MOST)
        .map(s => ({ id: s.id, ...sailor(s), busy: !!s.busy, rest: !!s.rest, away: !!s.away, p: line(s.p) }));
      const names = new Set(['you']); for (const s of this.list) { while (names.has(s.name.toLowerCase())) s.name += '*'; names.add(s.name.toLowerCase()); }
      for (const s of was) {
        const q = this.seat(s.id);
        if (s.id === this.id) continue;
        if (!q) this.on.left(s.id); else if (q.away && !s.away) this.on.away(s.id); else if (s.away && !q.away) this.on.back(s.id);
      }
    }
    /** The connection is gone, but the room may still be there. bye: { heir, p, nap } when the one who led it has named the next. */
    snap(bye) {
      if (this.over || this.broken || this.host) return;
      const l = this.link; this.link = null; this.broken = this.now();
      setTimeout(() => { try { l && l.close(); } catch (e) { /* already */ } }, 300);
      this.on.broken(bye); this.on.changed();
    }
    /** This browser leads the room from now on. bye: what the one before said; without nap they do not come back. */
    crown(bye) {
      const was = this.hostId, now = this.now(); this.host = true; this.hostId = this.id; this.link = null; this.broken = 0;
      this.links = new Map(); this.since.clear(); this.fresh.clear(); this.off = 0; this.best = Infinity; this.at = 0;
      this.keys.set(this.id, this.key); this.next = Math.max(this.next, ...this.list.map(s => s.id + 1));
      if (!this.seat(this.id)) this.list.push({ id: this.id, ...this.me, name: this.free(this.me.name), busy: false });
      if (bye && !bye.nap && was !== this.id && this.seat(was)) this.remove(was);
      for (const s of this.list) if (s.id !== this.id) this.since.set(s.id, now);
      this.tell();
    }
    lose(why) { if (this.over) return; this.close(); this.on.lost(why); }

    /** This boat, for the others. */
    send(d) {
      if (this.host) {
        if (d[SIZE - 1]) this.idle(this.id);
        this.fresh.set(this.id, d); this.flush();
      } else if (this.link) this.say(this.link, { k: 's', n: this.n, d });
    }
    out(n) { if (n !== this.n || this.over) return; if (this.host) this.gone(this.id); else this.say(this.link, { k: 'out', n }); }
    /** Back in the room and ready for the next race. */
    here() { if (this.host) { const s = this.seat(this.id); if (s && s.rest) { s.rest = false; this.tell(); } } else this.say(this.link, { k: 'in' }); }
    flush(all) {
      const now = this.now(); if (!this.fresh.size || !all && now - this.flushed < 80) return; this.flushed = now;
      for (const [, l] of this.links)
        if (l.id !== undefined) { const a = [...this.fresh].filter(([id]) => id !== l.id); if (a.length) this.say(l.link, { k: 's', n: this.n, a }); }
      this.fresh.clear();
    }
    /** A few times a second: keep the clock, and notice who has gone quiet. */
    tick() {
      if (this.over) return; const now = this.now(), slept = now - (this.ticked || now); this.ticked = now;
      if (slept > 3000) {
        this.heard += slept;
        for (const [, l] of this.links) l.heard += slept;
        for (const [k, v] of this.since) this.since.set(k, v + slept);
      }      // this page was asleep, not the others
      const on = this.racing(), SILENT = on ? QUIET : QUIET_ASHORE;
      if (!this.host) {
        if (!this.link) return;
        if (now - this.pinged > (this.best === Infinity || this.asked < 6 ? 250 : 2000)) {
          this.asked = (this.asked || 0) + 1; this.pinged = now; this.say(this.link, { k: 'ping', a: now });
        }
        if (now - this.heard > SILENT) this.snap(); return;
      }
      this.flush(); if (now - (this.sec || 0) > 1000) { this.sec = now; for (const [, l] of this.links) l.n = 0; }
      for (const [, l] of [...this.links]) if (l.id === undefined ? now - l.came > 20e3 : now - l.heard > SILENT) this.drop(l);
      for (const [id, t] of [...this.since]) {
        const s = this.seat(id);
        if (!s)
          this.since.delete(id);
        else if (now - t > (on ? KEEP : KEEP_ASHORE)) this.remove(id); else if (!s.away && now - t > GRACE) { s.away = true; this.on.away(id); this.tell(); }
      }
      if (now - this.pinged > 2000) { this.pinged = now; this.all({ k: 'here' }); }
    }
    /** Leaves the room. nap: only for a moment, the page is being loaded again. */
    close(nap) {
      if (this.over) return;
      if (this.host) {
        const h = this.heirs().find(s => this.of(s.id));
        this.all(h ? { k: 'bye', heir: h.id, p: h.p, nap: !!nap } : { k: 'bye' });
      } else this.say(this.link, { k: nap ? 'nap' : 'bye' });
      this.over = true; const links = this.host ? [...this.links.keys()] : [this.link];
      setTimeout(() => links.forEach(l => { try { l && l.close(); } catch (e) { /* already */ } }), 300);
    }
    /** What is needed to come back after the page was loaded again. */
    pickle() {
      const { id, hostId, key, list, plan, n, code, auto, open } = this;
      return { id, hostId, key, list, plan, n, code, auto, open, keys: [...this.keys] };
    }
    static wake(s, me, on, now) {
      const r = new Room(false, me, on, now); r.read({ ...s, host: s.hostId });
      Object.assign(r, { id: s.id, key: s.key, keys: new Map(s.keys), broken: r.now() });
      return r;
    }
  }
  Object.assign(window, { Room, Remote }); Object.assign(Room, { pack, unpack, code, esc, plan, sailor, random, MOST, LONG, KINDS, LEAD, VERSION, KEEP });
})();
