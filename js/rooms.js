/* Online races between browsers, over PeerJS. One player makes a room and is its hub: the others connect to that browser, and it passes everything on.
   PeerJS's public server only introduces the browsers to each other; the race itself goes straight between them. The library is fetched when a room is opened.
   Every browser sails its own boat with the full physics and tells the others about it ten times a second. In between, the other boats are sailed here too, with the
   helm and trim their sailors last reported, and drawn towards where they are said to be. Wind, waves and clock are the same for everyone, so a gust hits all of them.
   Room: who is in it, the shared clock, the messages. Remote: somebody else's boat. Rooms: the page. Nothing that arrives is trusted: numbers are checked, names escaped. */
(function () {
  'use strict';
  const LIB = 'lib/peerjs/peerjs.min.js';                           // version 1.5.5
  const VERSION = 4, MOST = 6, LETTERS = 'BCDFGHJKLMNPQRSTVWXZ23456789', LONG = 5, LEAD = 40.5;   // VERSION: raise it when boats sail differently, so that nobody races an older game. LEAD: seconds from the button to the gun
  const P = window.Phys, { clamp, wrap } = P, KINDS = ['4', '6', '7'], $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), fin = (v, a, b, or = 0) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : or;
  const code = t => String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LONG);
  const sailor = d => { d = d && typeof d === 'object' ? d : {}; const T = window.Online.tidy; return { name: T(d.name, 24), nat: String(d.nat || '').replace(/[^A-Z]/g, '').slice(0, 3), num: String(d.num || '').replace(/\D/g, '').slice(0, 6), rig: KINDS.includes(d.rig) ? d.rig : '6', kit: window.Shop ? window.Shop.clean(d.kit) : {} }; };
  const plan = d => { d = d && typeof d === 'object' ? d : {}; const R = window.RACES.find(r => r.id === d.race) || window.RACES[0]; return { race: R.id, kn: R.kn || Math.round(fin(d.kn, 4, 24, 11)), rig: KINDS.includes(d.rig) ? d.rig : '' }; };

  /* ---------- a boat as it goes over the wire ---------- */
  const CTL = ['tiller', 'sheet', 'vang', 'cunningham', 'outhaul', 'hike', 'board'], BODY = ['x', 'z', 'heading', 'u', 'v', 'r', 'heel', 'p', 'boom', 'crewY', 'capsized', 'righting', 'body', 'push', 'assist'];
  const LIMIT = { x: 900, z: 900, heading: 7, u: 12, v: 6, r: 6, heel: 3.2, p: 9, boom: 3.2, crewY: 2, capsized: 1e5, righting: 9, body: 2, push: 1, assist: 1 }, SIZE = 1 + BODY.length + CTL.length + 6;
  const short = v => Math.round(v * 1000) / 1000;
  /** o: how far round the course, as in Course.track, and the penalty turns still to do. Everybody judges only their own boat (js/rules.js). */
  function pack(b, o, t) { return [t, ...BODY.map(k => +b[k]), ...CTL.map(k => +b.ctl[k]), (b.ctl.autoHike ? 1 : 0) + (b.ctl.autoSheet ? 2 : 0), o.leg, o.ok ? 1 : 0, o.thru ? 1 : 0, (o.owe || 0) + (o.dsq ? 8 : 0) + (o.dnf ? 16 : 0), o.done || 0].map(short); }
  function unpack(a) {
    if (!Array.isArray(a) || a.length !== SIZE || !a.every(v => typeof v === 'number' && isFinite(v))) return null;
    const s = { t: a[0], b: {}, ctl: {} }; let i = 1; for (const k of BODY) s.b[k] = clamp(a[i++], -LIMIT[k], LIMIT[k]); for (const k of CTL) s.ctl[k] = clamp(a[i++], k === 'tiller' ? -1 : 0, 1);
    s.b.capsized = Math.max(0, s.b.capsized); s.b.righting = Math.max(0, s.b.righting); s.b.body = Math.max(0, Math.round(s.b.body)); s.b.assist = Math.max(0, s.b.assist);
    s.ctl.autoHike = !!(a[i] & 1); s.ctl.autoSheet = !!(a[i++] & 2); s.leg = Math.max(0, Math.floor(a[i++])); s.ok = a[i++] === 1; s.thru = a[i++]; const w = Math.max(0, Math.floor(a[i++])); s.owe = Math.min(4, w & 7); s.dsq = !!(w & 8); s.dnf = !!(w & 16); s.done = Math.max(0, a[i]); return s;
  }

  class Remote {
    constructor(who, x, z, heading, rig, from) { this.id = who.id; this.name = who.name; this.b = new P.Boat({ x, z, heading, rig }); this.b.settle(from); this.leg = this.done = this.thru = this.quiet = 0; this.ok = this.gone = false; this.last = -1e9; this.e = { x: 0, z: 0, heading: 0, heel: 0, boom: 0 }; }
    /** News of the boat. It is a moment old: carry it on to now (t, race time), and close the gap over the next steps instead of jumping. */
    hear(a, t, legs) {
      const s = unpack(a); if (!s || s.t <= this.last) return; const b = this.b, q = s.b, age = clamp(t - s.t, 0, 1.5), sh = Math.sin(q.heading), ch = Math.cos(q.heading), first = this.last === -1e9; this.last = s.t; this.quiet = 0;
      const to = { x: q.x + (sh * q.u + ch * q.v) * age, z: q.z + (sh * q.v - ch * q.u) * age, heading: wrap(q.heading + q.r * age), heel: q.heel, boom: q.boom }, far = first || Math.hypot(to.x - b.x, to.z - b.z) > 12;
      for (const k in to) { const d = k === 'heading' ? wrap(to[k] - b[k]) : to[k] - b[k]; if (far) { b[k] = to[k]; this.e[k] = 0; } else this.e[k] = d; }
      for (const k of ['u', 'v', 'r', 'p', 'crewY']) b[k] += (q[k] - b[k]) * (far ? 1 : .6);
      if (q.body && !b.body) { b.bodyT = 0; b.bodySide = b.face; } if (!!q.capsized !== !!b.capsized || Math.abs(q.righting - b.righting) > .5) { b.capsized = q.capsized; b.righting = q.righting; }
      b.body = q.body; b.push = q.push; b.assist = q.assist; Object.assign(b.ctl, s.ctl);
      this.leg = Math.min(s.leg, legs - 1); this.ok = s.ok; this.thru = s.thru; if (s.owe > (this.owe || 0)) this.owed = t; this.owe = s.owe; this.dsq = s.dsq; this.dnf = s.dnf; if (s.done && !this.done) this.done = s.done;
    }
    act(dt) {
      const b = this.b, k = Math.min(1, dt * 6); for (const i in this.e) { const d = this.e[i] * k; this.e[i] -= d; b[i] += d; }
      if ((this.quiet += dt) > 3) { const f = Math.exp(-dt * 1.5); b.u *= f; b.v *= f; b.r *= f; }      // nothing heard: let it drift to a stop
    }
  }

  /* ---------- the room ---------- */
  class Room {
    /** on: changed(), go(plan), news(id, state), left(id), lost(why). A link is a PeerJS connection, or anything with send(), close() and on(). */
    constructor(host, me, on, now = () => performance.now()) {
      Object.assign(this, { host, on, now, me: sailor(me), id: host ? 0 : -1, list: [], links: new Map(), plan: plan({}), n: 0, off: 0, best: Infinity, next: 1, fresh: new Map(), flushed: 0, pinged: -1e9, over: false });
      if (host) this.list.push({ id: 0, ...this.me, name: this.free(this.me.name), busy: false });
    }
    say(link, m) { if (link.dataChannel && link.dataChannel.bufferedAmount > 65536 && m.k === 's') return; try { link.send(m); } catch (e) { /* closing: the silence is noticed below */ } }
    all(m) { for (const [, l] of this.links) if (l.id !== undefined) this.say(l.link, m); }
    room() { return { k: 'room', plan: this.plan, n: this.n, list: this.list }; }
    tell() { if (this.host) this.all(this.room()); this.on.changed(); }
    /** Two sailors never have the same name; "You" is what the game calls its own player. */
    free(name) { const used = new Set(['you', ...this.list.map(s => s.name.toLowerCase())]); let n = name || '?', i = 2; while (used.has(n.toLowerCase())) n = `${name || '?'} ${i++}`; return n; }

    /** Host: somebody has connected. They are in once they have said who they are. */
    add(link) {
      if (this.links.has(link)) return;                                      // PeerJS sometimes says twice that a connection is open
      const l = { link, id: undefined, heard: this.now() }; this.links.set(link, l); link.on('data', m => { if (!this.over && this.links.has(link)) this.hearGuest(l, m); }); link.on('close', () => this.drop(l)); link.on('error', () => this.drop(l));
    }
    hearGuest(l, m) {
      if (!m || typeof m !== 'object') return; l.heard = this.now();
      if (m.k === 'ping') return this.say(l.link, { k: 'pong', a: m.a, b: this.now() });
      if (m.k === 'hi' && l.id === undefined) {
        const why = m.v !== VERSION ? 'old' : this.list.length >= MOST ? 'full' : ''; if (why) { this.say(l.link, { k: 'no', why }); setTimeout(() => { this.links.delete(l.link); l.link.close(); }, 600); return; }
        const s = sailor(m.me); l.id = this.next++; this.list.push({ id: l.id, ...s, name: this.free(s.name), busy: false }); this.say(l.link, { k: 'you', id: l.id, b: this.now() }); this.tell(); return;
      }
      if (l.id === undefined) return; if (m.k === 'bye') return this.drop(l);
      if (m.n !== this.n) return; if (m.k === 'out') this.gone(l.id);
      if (m.k === 's') { const s = unpack(m.d); if (!s) return; if (s.done) this.idle(l.id); this.fresh.set(l.id, m.d); this.on.news(l.id, m.d); this.flush(); }
    }
    /** Out of this race, but still in the room. */
    gone(id) { this.flush(true); this.all({ k: 'out', id, n: this.n }); this.on.left(id); this.idle(id); }
    idle(id) { const s = this.list.find(q => q.id === id); if (s && s.busy) { s.busy = false; this.tell(); } }
    drop(l) { if (!this.links.delete(l.link)) return; try { l.link.close(); } catch (e) { /* already */ } if (l.id === undefined || this.over) return; this.list = this.list.filter(s => s.id !== l.id); this.fresh.delete(l.id); this.on.left(l.id); this.tell(); }
    set(d) { this.plan = plan({ ...this.plan, ...d }); this.tell(); }
    start() {
      this.n++; this.fresh.clear(); for (const s of this.list) s.busy = true;
      const go = { k: 'go', n: this.n, plan: this.plan, gun: this.now() + LEAD * 1000, seed: Math.floor(Math.random() * 600), list: this.list }; this.all(go); this.on.changed(); this.on.go({ ...go, id: 0 });
    }

    /** Guest: connect to the host's browser. */
    join(link) {
      this.link = link; this.heard = this.now(); link.on('data', m => { if (!this.over) this.hearHost(m); }); link.on('close', () => this.lose('lost')); link.on('error', () => this.lose('lost'));
      this.say(link, { k: 'hi', v: VERSION, me: this.me });
    }
    hearHost(m) {
      if (!m || typeof m !== 'object') return; const now = this.heard = this.now();
      if (m.k === 'pong') { const rtt = now - fin(m.a, 0, 1e12, now); this.best += 2; if (rtt >= 0 && rtt <= this.best && typeof m.b === 'number') { this.best = rtt; this.off = m.b + rtt / 2 - now; } return; }   // the quickest answer tells the time best
      if (m.k === 'out') { if (m.n === this.n && m.id !== this.id) this.on.left(m.id); return; }
      if (m.k === 'you') { this.id = Number.isInteger(m.id) ? m.id : -1; if (this.best === Infinity) this.off = fin(m.b, 0, 1e12, now) - now; return; }
      if (m.k === 'no') return this.lose(m.why === 'full' ? 'full' : 'old'); if (m.k === 'bye') return this.lose('closed'); if (this.id < 0) return;
      if (m.k === 'room') { this.read(m); this.on.changed(); return; }
      if (m.k === 'go') { this.read(m); this.on.changed(); if (this.list.some(s => s.id === this.id)) this.on.go({ n: this.n, plan: this.plan, gun: fin(m.gun, 0, 1e12) - this.off, seed: fin(m.seed, 0, 600), list: this.list, id: this.id }); return; }
      if (m.k === 's' && m.n === this.n && Array.isArray(m.a)) for (const q of m.a.slice(0, MOST)) if (Array.isArray(q) && q[0] !== this.id) this.on.news(q[0], q[1]);
    }
    read(m) {
      const was = this.list; this.plan = plan(m.plan); this.n = fin(m.n, 0, 1e9); const seen = new Set(); this.list = (Array.isArray(m.list) ? m.list : []).filter(s => s && Number.isInteger(s.id) && !seen.has(s.id) && seen.add(s.id)).slice(0, MOST).map(s => ({ id: s.id, ...sailor(s), busy: !!s.busy }));
      const names = new Set(['you']); for (const s of this.list) { while (names.has(s.name.toLowerCase())) s.name += '*'; names.add(s.name.toLowerCase()); } for (const s of was) if (!seen.has(s.id)) this.on.left(s.id);
    }
    lose(why) { if (this.over) return; this.close(); this.on.lost(why); }

    /** This boat, for the others. */
    send(d) { if (this.host) { if (d[SIZE - 1]) this.idle(0); this.fresh.set(0, d); this.flush(); } else if (this.link) this.say(this.link, { k: 's', n: this.n, d }); }
    out(n) { if (n !== this.n || this.over) return; if (this.host) this.gone(0); else this.say(this.link, { k: 'out', n }); }
    flush(all) { const now = this.now(); if (!this.fresh.size || !all && now - this.flushed < 80) return; this.flushed = now; for (const [, l] of this.links) if (l.id !== undefined) { const a = [...this.fresh].filter(([id]) => id !== l.id); if (a.length) this.say(l.link, { k: 's', n: this.n, a }); } this.fresh.clear(); }
    /** A few times a second: keep the clock, and notice who has gone quiet. */
    tick() {
      if (this.over) return; const now = this.now(), slept = now - (this.ticked || now); this.ticked = now; if (slept > 3000) { this.heard += slept; for (const [, l] of this.links) l.heard += slept; }      // this page was asleep, not the others
      const SILENT = this.list.some(s => s.busy) ? 20e3 : 90e3;                // a phone that goes to send the code is away for a while
      if (this.host) { this.flush(); for (const [, l] of [...this.links]) if (now - l.heard > SILENT) this.drop(l); if (now - this.pinged > 2000) { this.pinged = now; this.all({ k: 'here' }); } }
      else { if (now - this.pinged > (this.best === Infinity || this.asked < 6 ? 250 : 2000)) { this.asked = (this.asked || 0) + 1; this.pinged = now; this.say(this.link, { k: 'ping', a: now }); } if (now - this.heard > SILENT) this.lose('lost'); }
    }
    close() { if (this.over) return; if (this.host) this.all({ k: 'bye' }); else if (this.link) this.say(this.link, { k: 'bye' }); this.over = true; const links = this.host ? [...this.links.keys()] : [this.link]; setTimeout(() => links.forEach(l => { try { l && l.close(); } catch (e) { /* already */ } }), 300); }
  }

  /* ---------- the page: a door to make or join a room, and the room ---------- */
  const Rooms = {
    room: null, code: '', peer: null, busy: false, keep: false,
    boot(game) {
      this.game = game; $('toroom').onclick = () => this.open(); $('rback').onclick = () => { this.leave(); game.openRaces(); }; $('rpriv').onclick = () => window.Clubhouse.open(game, 'privacy');
      $('rmake').onclick = () => this.make(); $('rdoor').onsubmit = e => { e.preventDefault(); this.join(); }; $('rcode').oninput = e => { const v = code(e.target.value); if (v !== e.target.value) e.target.value = v; };
      $('rshare').onclick = () => this.share(); $('rgo').onclick = () => { if (this.room && this.room.host && this.room.list.length > 1) this.room.start(); };
      for (const k of ['race', 'kn', 'rig']) $('r-' + k).onchange = e => this.room && this.room.set({ [k]: k === 'kn' ? +e.target.value : e.target.value });
      setInterval(() => this.tick(), 100); addEventListener('pagehide', () => { if (this.room) this.leave(); });
      const m = location.hash.match(/^#room=(\w+)$/); if (m) { history.replaceState(null, '', location.pathname + location.search); this.open(code(m[1])); }
    },
    /** Shows the room, or the door to one. Also the way back from a race. */
    open(c = '') {
      const G = this.game; this.keep = true; G.goHome(); G.muster(); this.keep = false; $('racepick').hidden = $('brief').hidden = true; $('regattas').hidden = $('room').hidden = false; $('regattas').scrollTop = 0; G.pick = null;
      if (!this.room) { $('rname').value = $('rname').value || G.profile.name || ''; if (c) $('rcode').value = c; this.err(this.told || ''); this.told = ''; } this.draw(); if (!this.room) ($('rname').value ? $('rcode') : $('rname')).focus({ preventScroll: true });
    },
    err(t) { $('rerr').textContent = t; $('rerr').hidden = !t; },
    wait(on) { this.busy = on; for (const id of ['rmake', 'rjoin']) $(id).disabled = on; $('rsay').textContent = on ? tr`Connecting...` : tr`Sail against friends, everyone on their own device.`; },
    who() { const G = this.game, p = G.profile, name = window.Online.tidy($('rname').value, 24); if (!name) { this.err(tr`Type your name first.`); $('rname').focus(); return null; } if (!p.name) { p.name = name; p.at = Date.now(); G.save(); } return { name, nat: p.nat, num: p.num || '', rig: G.me.rig.id, kit: window.Shop.kit(G) }; },
    lib() {
      return this.loading || (this.loading = new Promise((ok, no) => { if (window.Peer) return ok(); const s = document.createElement('script'); s.src = LIB; s.onload = () => ok(); s.onerror = () => { s.remove(); this.loading = null; no({ type: 'network' }); }; document.head.append(s); }));
    },
    /** A line to PeerJS's server. window.PEER_SERVER can name another one: { host, port, path }. */
    async line(id) {
      await this.lib(); return new Promise((ok, no) => { const o = { debug: 0, ...(window.PEER_SERVER || {}) }, p = id ? new window.Peer(id, o) : new window.Peer(o), t = setTimeout(() => { p.destroy(); no({ type: 'network' }); }, 15e3);
        p.on('open', () => { clearTimeout(t); ok(p); }); p.on('error', e => { clearTimeout(t); if (!p.open) p.destroy(); no(e); }); });
    },
    why(e) { return { 'peer-unavailable': tr`There is no room with this code. Check it with the person who made it.`, 'browser-incompatible': tr`This browser cannot connect to other players.`, blocked: tr`Could not connect to the room. One of the networks may be blocking it: try another Wi-Fi or mobile data.`, full: tr`This room is full.`, old: tr`You and the room have different versions of the game. Reload the page on both sides.`, closed: tr`The room was closed.`, lost: tr`The connection to the room was lost.` }[e && e.type || e] || tr`Could not connect. Check the internet and try again.`; },
    on() {
      return { changed: () => this.draw(), go: g => this.begin(g), news: (id, d) => { const R = this.game.race, r = R && R.net && !R.net.dead && this.game.rivals.find(q => q.id === id); if (r && !r.gone) r.hear(d, R.t, R.C.legs.length); },
        left: id => { const R = this.game.race, r = R && R.net && this.game.rivals.find(q => q.id === id); if (r && !r.gone) { this.game.part(r); if (!r.done) this.game.say(tr`${r.name} has left the race`, 3); } }, lost: why => this.lost(why) };
    },
    async make() {
      if (this.busy) return; const me = this.who(); if (!me) return; this.err(''); this.wait(true); const turn = this.turn = {};
      try {
        let p; for (let i = 0; !p; i++) { const a = crypto.getRandomValues(new Uint8Array(LONG)); this.code = [...a].map(v => LETTERS[v % LETTERS.length]).join(''); try { p = await this.line('catspaw-' + this.code); } catch (e) { if (e.type !== 'unavailable-id' || i > 4) throw e; } }
        if (this.turn !== turn) return p.destroy(); this.peer = p; const room = this.room = new Room(true, me, this.on()); room.set({ race: 'mladez', kn: Math.round(this.game.wind.mean * P.KN), rig: me.rig });
        p.on('connection', c => c.on('open', () => { if (this.room === room) room.add(c); else c.close(); })); p.on('disconnected', () => { if (this.room === room) setTimeout(() => { if (this.room === room && p.disconnected && !p.destroyed) p.reconnect(); }, 3000); });
      } catch (e) { if (this.turn === turn) this.err(this.why(e)); } if (this.turn === turn) { this.wait(false); this.draw(); }
    },
    async join() {
      if (this.busy) return; const me = this.who(); if (!me) return; const c = code($('rcode').value); if (c.length !== LONG) { this.err(tr`A room code has ${LONG} letters and numbers.`); $('rcode').focus(); return; } this.err(''); this.wait(true); const turn = this.turn = {}; let p;
      try {
        p = await this.line(); if (this.turn !== turn) return p.destroy(); this.peer = p; const link = p.connect('catspaw-' + c, { serialization: 'json', reliable: true });
        await new Promise((ok, no) => { const t = setTimeout(() => no('blocked'), 15e3); link.on('open', () => { clearTimeout(t); ok(); }); link.on('error', () => { clearTimeout(t); no('blocked'); }); p.on('error', e => { if (!link.open) { clearTimeout(t); no(e); } }); });
        if (this.turn !== turn) return; this.code = c; const room = this.room = new Room(false, me, this.on()); room.join(link);
      } catch (e) { if (p) p.destroy(); if (this.turn === turn) { this.peer = null; this.err(this.why(e)); } } if (this.turn === turn) { this.wait(false); this.draw(); }
    },
    leave() { if (this.keep) return; this.turn = null; if (this.busy) this.wait(false); const { room, peer } = this; this.room = this.peer = null; if (room) room.close(); if (peer) setTimeout(() => peer.destroy(), 500); if (room) this.draw(); },
    /** The room is gone. A race under way goes on, alone. */
    lost(why) {
      const G = this.game, R = G.race; this.room = null; if (this.peer) { const p = this.peer; this.peer = null; setTimeout(() => p.destroy(), 500); }
      if (R && R.net) { R.net.dead = true; for (const r of G.rivals) if (!r.gone) G.part(r); G.say(this.why(why), 6); this.told = this.why(why); }
      this.wait(false); this.err(this.why(why)); this.draw();
    },
    begin(g) {
      const G = this.game, room = this.room, C = window.COURSES[g.plan.race], slot = g.list.findIndex(s => s.id === g.id);
      const net = { ...g.plan, n: g.n, seed: g.seed, slot, dead: false, crew: g.list.map((s, i) => ({ ...s, slot: i })).filter(s => s.id !== g.id), due: (t, acc) => clamp((performance.now() - g.gun) / 1000 - t - acc, 0, 2), out: () => room.out(g.n) };
      if (G.home) G.setSail({ C, net }); else G.startRace(C, net);
    },
    tick() {
      const { room, game: G } = this; const R = G.race; if (R && R.net && document.hidden) G.advance(R.net.due(R.t, G.acc)); if (!room) return;   // the page is in the background: the boat sails on
      if (R && R.net && !R.net.dead) room.send(pack(G.me, R, R.t)); room.tick();
    },
    async share() {
      const url = `${location.origin}${location.pathname}#room=${this.code}`, b = $('rshare'), text = tr`Race me in Catspaw! Room code: ${this.code}`;
      try { if (window.TOUCH_UI && navigator.share) await navigator.share({ title: 'Catspaw', text, url }); else { await navigator.clipboard.writeText(url); b.textContent = tr`Copied`; setTimeout(() => { b.textContent = this.shareName(); }, 1800); } } catch (e) { if (!e || e.name !== 'AbortError') window.prompt(tr`Copy this link`, url); }
    },
    shareName: () => window.TOUCH_UI && navigator.share ? tr`Send the link` : tr`Copy the link`,
    draw() {
      if ($('room').hidden) return; const q = this.room, G = this.game; $('rdoor').hidden = !!q; $('rin').hidden = !q; $('rback').textContent = q ? tr`Leave the room` : tr`All races`; if (!q) return; this.err(''); const p = q.plan, R = window.RACES.find(r => r.id === p.race), host = q.list[0] || {}, set = (id, v) => { if ($(id).value !== v) $(id).value = v; };
      $('rsay').textContent = q.host ? tr`Send the code to your friends. When everyone is here, start the race.` : tr`${host.name || '?'} picks the race and starts it.`; $('rkey').textContent = this.code; if ($('rshare').textContent !== tr`Copied`) $('rshare').textContent = this.shareName();
      $('rcount').textContent = tr`${q.list.length} of ${MOST} boats`; $('rlist').innerHTML = q.list.map(s => `<li${s.id === q.id ? ' class="me"' : ''}><b>${esc(s.name)}</b><span>${s.busy ? tr`Racing` : s === host ? tr`Made the room` : ''}</span><small>${esc([`${s.nat} ${s.num}`.trim(), P.RIGS[p.rig || s.rig].name].filter(Boolean).join(', '))}</small></li>`).join('');
      if (!$('r-race').options.length) { $('r-race').innerHTML = window.RACES.map(r => `<option value="${r.id}">${r.name}${r.kn ? `, ${tr`${r.kn} kn`}` : ''}</option>`).join(''); $('r-rig').innerHTML = [['', tr`Everyone's own`], ...KINDS.map(k => [k, P.RIGS[k].name])].map(([v, n]) => `<option value="${v}">${n}</option>`).join(''); $('r-kn').innerHTML = [4, 6, 8, 10, 11, 12, 14, 16, 18, 20, 21, 22, 24].map(k => `<option value="${k}">${tr`${k} kn`}</option>`).join(''); }
      if (![...$('r-kn').options].some(o => +o.value === p.kn)) $('r-kn').add(new Option(tr`${p.kn} kn`, p.kn)); set('r-race', p.race); set('r-kn', String(p.kn)); set('r-rig', p.rig); for (const k of ['race', 'kn', 'rig']) $('r-' + k).disabled = !q.host || k === 'kn' && !!R.kn;
      $('rabout').textContent = R.about; const alone = q.list.length < 2, racing = q.list.some(s => s.busy); $('rgo').hidden = !q.host; $('rgo').disabled = alone;
      $('rnote').textContent = q.host ? alone ? tr`Waiting for someone to join.` : racing ? tr`Some boats are still racing. A new race ends theirs.` : '' : racing ? tr`A race is on. You are in the next one.` : tr`The race starts here by itself.`; if (!q.host && q.list.find(s => s.id === q.id)?.busy) $('rnote').textContent = '';
      const c = G.ctx('rmap'); if (c) window.Course.drawCourse(...c, window.COURSES[p.race], { big: 1 });
    }
  };
  Object.assign(window, { Rooms, Room, Remote }); Room.pack = pack; Room.unpack = unpack; Room.code = code; Room.esc = esc; Room.MOST = MOST;
})();
