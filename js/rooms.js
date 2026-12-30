/* The page for online races: a door to make, join or find a room, and the room itself. js/room.js holds the room, js/meet.js the way to the other browsers.
 * A room has a code. Whoever leads it is found at the meeting server under that name, and an open room also under one of a few fixed names, where everybody can look.
 * When a connection breaks the race goes on, and mend() finds the room again: with the one who led it, or with the next player in the list, who takes over. */
(function () {
  'use strict';
  const P = window.Phys, { clamp } = P, Room = window.Room, { esc, code, LONG, MOST, KINDS } = Room, $ = id => document.getElementById(id), D = P.D;
  const DOORS = 6, AT = c => `catspaw-${c}`, DOOR = n => AT(`OPEN${n}`);         // the fixed names of open rooms
  const SAVED = 'catspaw-room', FRESH = 180e3;                       // to come back to a room after the page was loaded again
  // an open race starts so long after the second boat is there; shortly before a full hour it waits for the hour
  const SOON = 45e3, HOUR = 36e5, MEETING = 4 * 60e3;
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
  const store = {
    get() {
      try {
        const s = JSON.parse(sessionStorage.getItem(SAVED));
        return s && Date.now() - s.t < FRESH && s.v === Room.VERSION ? s : null;
      } catch (e) { return null; }
    },
    set(s) { try { s ? sessionStorage.setItem(SAVED, JSON.stringify(s)) : sessionStorage.removeItem(SAVED); } catch (e) { /* storage is optional */ } }
  };
  /** The race of an open room: another one every quarter of an hour, the same wherever it is asked. */
  function slot(t = Date.now()) {
    const k = Math.floor(t / 9e5), A = window.RACES, R = A[(k * 7 + Math.floor(k / A.length)) % A.length], kn = 8 + (k * 5) % 9;
    return { race: R.id, kn, rig: '6' };
  }

  const Rooms = {
    room: null, line: null, doors: new Map(), busy: false, keep: false, mending: 0, found: null,
    boot(game) {
      this.game = game; $('toroom').onclick = () => this.open();
      $('rback').onclick = () => { this.leave(); game.openRaces(); };
      $('rpriv').onclick = () => window.Clubhouse.open(game, 'privacy');
      $('rmake').onclick = () => this.make(); $('rdoor').onsubmit = e => { e.preventDefault(); this.join(); };
      $('rcode').oninput = e => { const v = code(e.target.value); if (v !== e.target.value) e.target.value = v; };
      $('rquick').onclick = () => this.quick(); $('rlook').onclick = () => this.look();
      $('rfound').onclick = e => { const b = e.target.closest('[data-door]'); if (b) this.join(b.dataset.door); };
      $('rshare').onclick = () => this.share();
      $('rgo').onclick = () => { const q = this.room; if (q && q.host && !q.auto && q.ready().length > 1) q.start(); };
      $('rsail').onclick = () => { game.setSail(false); $('race').textContent = tr`Room`; };
      $('rlist').onclick = e => { const b = e.target.closest('[data-kick]'); if (b && this.room) this.room.kick(+b.dataset.kick); };
      $('r-open').onchange = e => this.publish(e.target.checked);
      for (const k of ['race', 'kn', 'rig'])
        $('r-' + k).onchange = e => this.room && this.room.host && this.room.set({ [k]: k === 'kn' ? +e.target.value : e.target.value });
      setInterval(() => this.tick(), 100); addEventListener('pagehide', () => { if (this.room) { this.save(); this.room.close(true); } });
      addEventListener('pageshow', e => { if (e.persisted && store.get()) location.reload(); });
      const m = location.hash.match(/^#room=(\w+)$/), s = store.get(); if (m) history.replaceState(null, '', location.pathname + location.search);
      if (s && (!m || code(m[1]) === s.room.code)) this.wake(s); else if (m) this.open(code(m[1]));
    },
    /** Shows the room, or the door to one. Also the way back from a race. */
    open(c = '') {
      const G = this.game; this.keep = true; G.goHome(); G.muster(); this.keep = false;
      $('racepick').hidden = $('brief').hidden = true; $('regattas').hidden = $('room').hidden = false;
      $('regattas').scrollTop = 0; G.pick = null;
      if (this.room)
        this.room.here();
      else { $('rname').value = $('rname').value || G.profile.name || ''; if (c) $('rcode').value = c; this.err(this.told || ''); this.told = ''; }
      this.draw(); if (!this.room) ($('rname').value ? c ? $('rjoin') : $('rquick') : $('rname')).focus({ preventScroll: true });
    },
    err(t) { $('rerr').textContent = t; $('rerr').hidden = !t; },
    wait(on, t) {
      this.busy = on;
      for (const id of ['rmake', 'rjoin', 'rquick', 'rlook']) $(id).disabled = on;
      $('rsay').textContent = on ? t || tr`Connecting...` : tr`Sail against others, everyone on their own device.`;
    },
    who() {
      const G = this.game, p = G.profile, name = window.Online.tidy($('rname').value, 24);
      if (!name) { this.err(tr`Type your name first.`); $('rname').focus(); return null; }
      if (window.Words.rude(name)) { this.err(tr`Please choose another name. Children play here too.`); $('rname').focus(); return null; }
      if (!p.name) { p.name = name; p.at = Date.now(); G.save(); } return this.me(name);
    },
    me(name = this.game.profile.name) {
      const G = this.game, p = G.profile;
      return { name, nat: p.nat, num: p.num || '', rig: G.ownRig || G.me.rig.id, kit: window.Shop.kit(G), who: window.Crew.who(G) };
    },
    why(e) {
      return {
        'peer-unavailable': tr`There is no room with this code. Check it with the person who made it.`, 'browser-incompatible': tr`This browser cannot connect to other players.`,
        blocked: tr`Could not connect to the room. One of the networks may be blocking it: try another Wi-Fi or mobile data.`, full: tr`This room is full.`,
        old: tr`You and the room have different versions of the game. Reload the page on both sides.`, closed: tr`The room was closed.`, out: tr`You were taken out of this room.`, lost: tr`The connection to the room was lost.`
      }[e && e.type || e] || (window.Online.on && !window.Online.user && navigator.onLine
        ? tr`The meeting server does not answer. Players with an account have a second way: log in and try again.`
        : tr`Could not connect. Check the internet and try again.`);
    },
    /** What the room tells the page. */
    on() {
      const G = this.game, boat = id => { const R = G.race; return R && R.net && !R.net.dead ? G.rivals.find(q => q.id === id) : null; };
      return {
        changed: () => this.draw(), go: g => this.begin(g), lost: why => this.lost(why), broken: bye => this.mend(bye), mended: () => this.mended(),
        news: (id, d) => { const r = boat(id), R = G.race; if (!r || r.left) return; if (r.away) this.show(r, false); r.hear(d, R.t, R.C.legs.length); },
        away: id => { const r = boat(id); if (r && !r.gone) { this.show(r, true); if (!r.done) G.say(tr`${r.name} has lost the connection`, 3); } },
        back: id => { const r = boat(id); if (r && r.away) this.show(r, false); },
        left: id => { const r = boat(id); if (r && !r.left) { const seen = !r.done; G.part(r); if (seen) G.say(tr`${r.name} has left the race`, 3); } }
      };
    },
    show(r, away) { r.away = away; r.view.g.visible = r.view.wake.mesh.visible = !r.gone; },

    /* ---------- into a room ---------- */
    called(link) {
      const q = this.room; if (q && q.host) return q.add(link);
      link.on('data', () => { try { link.send({ k: 'no', why: 'wait' }); } catch (e) { /* closing */ } });
      setTimeout(() => link.close(), 3000);     // perhaps later, should this browser come to lead the room
    },
    async make(open) {
      if (this.busy) return; const me = this.who(); if (!me) return; this.err(''); this.wait(true); const turn = this.turn = {};
      try {
        let l, name;
        for (let i = 0; !l; i++) {
          name = Room.random(LONG);
          try { l = await window.Meet.line(AT(name), c => this.called(c)); } catch (e) { if (e.type !== 'unavailable-id' || i > 4) throw e; }
        }
        if (this.turn !== turn) return l.shut(); this.guard(l); const room = this.room = new Room(true, me, this.on()); room.code = name; room.list[0].p = l.id;
        room.auto = !!open;
        room.set(open ? slot() : { race: 'mladez', kn: Math.round(this.game.wind.mean * P.KN), rig: me.rig });
        this.spare();
        if (open) this.publish(true);
      } catch (e) { if (this.turn === turn) this.err(this.why(e)); } if (this.turn === turn) { this.wait(false); this.draw(); }
    },
    /** door: number of an open room, instead of the code in the field. */
    async join(door, quiet) {
      if (this.busy && !quiet) return; const me = this.who(); if (!me) return; const c = door ? '' : code($('rcode').value);
      if (!door && c.length !== LONG) { this.err(tr`A room code has ${LONG} letters and numbers.`); $('rcode').focus(); return; }
      this.err(''); this.wait(true); const turn = this.turn = quiet || {}; let l;
      try {
        l = this.line || await window.Meet.line('', c => this.called(c)); if (this.turn !== turn) return l.shut(); this.line = l;
        const link = await window.Meet.call(l, door ? DOOR(door) : AT(c), 12e3), room = new Room(false, me, this.on());
        if (this.turn !== turn) return link.close();
        await new Promise((ok, no) => room.knock(link, w => w ? no(w) : ok())); if (this.turn !== turn) return room.close(); room.code ||= c; this.room = room;
      } catch (e) { if (this.turn === turn) { if (l) l.shut(); this.line = null; if (quiet) throw e; this.err(this.why(e)); } }
      if (this.turn === turn) { this.wait(false); this.draw(); }
    },
    /** Asks at all fixed names who is there. */
    async ask(turn) {
      const l = this.line || await window.Meet.line('', c => this.called(c)); if (this.turn !== turn) { l.shut(); return []; } this.line = l; const found = [];
      await Promise.race([window.Meet.nap(8000), Promise.all(Array.from({ length: DOORS }, (_, i) => l.call(DOOR(i + 1), 7500).then(link => new Promise(ok => {
        const t = setTimeout(ok, 2500);
        link.on('data', m => {
          if (m && m.k === 'info') {
            found.push({
              door: i + 1, ...Room.plan(m.plan), old: m.v !== Room.VERSION, count: clamp(Math.floor(+m.count || 0), 0, MOST), busy: !!m.busy,
              auto: !!m.auto, name: window.Online.tidy(m.name, 24)
            });
            clearTimeout(t); ok(); link.close();
          }
        });
        link.send({ k: 'ask' });
      }), () => {})))]);
      return found.sort((a, b) => a.busy - b.busy || b.count - a.count);
    },
    async look() {
      if (this.busy) return; this.err(''); this.wait(true, tr`Looking for open rooms...`); const turn = this.turn = {};
      try { this.found = await this.ask(turn); } catch (e) { if (this.turn === turn) this.err(this.why(e)); }
      if (this.turn === turn) { this.wait(false); this.draw(); }
    },
    /** Into the fullest open room that starts by itself, or a new one. */
    async quick() {
      if (this.busy || !this.who()) return; this.err(''); this.wait(true, tr`Looking for open rooms...`); const turn = this.turn = {};
      try {
        const all = (await this.ask(turn)).filter(f => !f.old && f.count < MOST); if (this.turn !== turn) return;
        for (const f of all) try { return await this.join(f.door, turn); } catch (e) { if (this.turn !== turn) return; }
        if (this.line) this.line.shut(); this.line = null; this.busy = false; await this.make(true);
      } catch (e) { if (this.turn === turn) { this.wait(false); this.err(this.why(e)); this.draw(); } }
    },
    /** Lets everybody find this room, or no longer. */
    publish(on) {
      const q = this.room; if (!q || !q.host) return; if (!on) { if (q.open) this.close(DOOR(q.open)); q.open = 0; q.tell(); return; }
      const next = (n, tries) => this.hold(DOOR(n), () => this.room === q && q.host, () => tries
        ? next(n % DOORS + 1, tries - 1)
        : this.err(tr`All open rooms are taken just now.`), () => {
        q.open = n; q.tell();
      });
      next(1, DOORS - 1);
    },
    /** The line of whoever leads the room. Its name can be lost while the server is out of reach; then it has to be won back. */
    guard(l) {
      this.line = l; l.taken = async () => {
        const q = this.room; l.shut(0); if (this.line !== l) return; this.line = null; if (!q || !q.host) return; const still = () => this.room === q && q.host;
        while (still() && !this.line)
          try {
            const m = await window.Meet.line('', c => this.called(c));
            if (still()) this.line = m; else m.shut();
          } catch (e) { await window.Meet.nap(3000); }
        if (still()) { q.seat(q.id).p = this.line.id; this.hold(AT(q.code), still); }
      };
    },
    close(id) { const l = this.doors.get(id); this.doors.delete(id); if (l && l.shut) l.shut(); },
    /** Takes a name at the meeting server as soon as it is free. taken(): it belongs to somebody else for good. */
    async hold(id, still, taken, done) {
      if (this.doors.has(id)) return; const mark = {}; this.doors.set(id, mark); const here = () => this.doors.get(id) === mark && still();
      for (let i = 0; here(); i++) {
        try {
          const l = await window.Meet.line(id, c => this.called(c));
          if (!here()) { l.shut(); break; }
          this.doors.set(id, l);
          l.taken = () => { this.close(id); this.hold(id, still, taken); };
          if (done) done();
          return;
        }
        catch (e) {
          if (e.type === 'unavailable-id') {
            if (done) { this.doors.delete(id); return taken(); }
            if (i < 4) { await window.Meet.nap(1000); continue; }      // the one who had it before has only just gone, and until it is free nobody finds the room
            const a = await this.oust(id);
            if (!here()) break;
            if (a === 'host') return this.demote();
            if (a === 'who' && taken) { this.doors.delete(id); return taken(); }
          }
        }
        await window.Meet.nap(4000);
      }
      if (this.doors.get(id) === mark) this.doors.delete(id);
    },
    /** Somebody else has the name. If it is the one who led this room before, they learn that it is led from here now. */
    async oust(id) {
      const q = this.room; if (!this.line || !q) return ''; let link; try { link = await this.line.call(id, 4000); } catch (e) { return ''; }
      return new Promise(ok => {
        const t = setTimeout(() => { link.close(); ok(''); }, 3000);
        link.on('data', m => { clearTimeout(t); setTimeout(() => link.close(), 300); ok(m && m.k === 'no' ? m.why : ''); });
        link.send({ k: 'heir', id: q.id, key: q.key });
      });
    },
    /** The others never lost the one who leads the room: go back to being a guest there. */
    demote() { const q = this.room; if (!q || !q.host) return; this.closeAll(); q.yield(); this.mend(); },
    closeAll() { for (const id of [...this.doors.keys()]) this.close(id); },
    /** With an account the code is also held in the game's own register, for guests who cannot reach the meeting server. */
    spare() {
      const q = this.room, X = window.Post;
      if (X && X.ready() && !(this.line instanceof X.Line))
        X.line(AT(q.code), c => this.called(c)).then(l => {
          l.fast = false;
          if (this.room === q && q.host) this.doors.set('spare', l); else l.shut();
        }, () => {});
    },

    /* ---------- when a connection breaks ---------- */
    /** Finds the room again. bye: the one who led it has named the next. */
    async mend(bye) {
      const room = this.room, turn = this.mending = {}, t0 = performance.now(), here = () => this.room === room && this.mending === turn && room.broken,
        me = room.id;
      this.closeAll();
      if (this.line && this.line.id === AT(room.code)) { this.line.shut(); this.line = null; }                 // the name goes to whoever leads the room now
      if (!bye) this.game.say(tr`The connection is gone. Trying again...`, 5); let tries = 0; this.draw();
      while (here()) {
        const spent = performance.now() - t0, rank = room.rank(), first = bye ? bye.heir === me : false;
        if (spent > Room.KEEP) return room.lose('lost');
        if (first || this.line && this.line.up() && tries && spent > (me === room.hostId ? 0 : 6e3 + rank * 7e3)) return this.crown(bye);
        if (!this.line || this.line.closed) {
          try {
            const l = await window.Meet.line('', c => this.called(c));
            if (!here()) return l.shut();
            this.line = l;
          } catch (e) { await window.Meet.nap(1500); continue; }
        }
        const heirs = room.heirs().filter(s => s.id !== me),
          to = new Set([...(bye ? [bye.p] : []), ...(me === room.hostId ? heirs : heirs.slice(0, rank)).map(s => s.p)].filter(Boolean));
        if (room.code && (!bye || spent > 8e3)) to.add(AT(room.code));
        /* Several names can lead to the same browser. One after the other is told who is here, and nobody once the seat is back: whoever leads the room keeps the newer connection, a guest the older, and both would be closed again and again. */
        let turns = Promise.resolve(); const say = link => new Promise(ok => { if (here()) room.knock(link, w => ok(w || 'in'), 4000); else { link.close(); ok('late'); } });
        const got = await Promise.all([...to].map(id => window.Meet.call(this.line, id, 6000).then(link => turns = turns.then(() => say(link)), () => 'none')));
        tries++;
        if (!here()) return;
        const no = got.find(w => w === 'full' || w === 'old' || w === 'out');
        if (no) return room.lose(no);
        await window.Meet.nap(700);
      }
    },
    mended() { this.mending = 0; this.draw(); if (this.game.race && this.game.race.net) this.game.say(tr`Connected again`, 3); },
    /** This browser leads the room from now on. */
    crown(bye) {
      const q = this.room; this.mending = 0; q.crown(bye); const s = q.seat(q.id);
      if (s && this.line) s.p = this.line.id;
      const still = () => this.room === q && q.host;
      if (q.code) this.hold(AT(q.code), still);
      if (q.open) this.hold(DOOR(q.open), still, () => this.publish(true));
      this.spare(); q.tell();
      if (q.list.length > 1) this.game.say(tr`You lead the room now`, 4);
    },
    leave() {
      if (this.keep) return;
      this.turn = null; this.mending = 0;
      if (this.room) store.set(null);
      if (this.busy) this.wait(false);
      const { room, line } = this; this.room = this.line = null; this.found = null; this.closeAll();
      if (room) room.close(); if (line) line.shut(); if (room) this.draw();
    },
    /** The room is gone. A race under way goes on, alone. */
    lost(why) {
      const G = this.game, R = G.race;
      if (!this.room) return;
      this.room = null; this.mending = 0; store.set(null); this.closeAll();
      if (this.line) { this.line.shut(); this.line = null; }
      if (R && R.net) { R.net.dead = true; for (const r of G.rivals) if (!r.left) G.part(r); G.say(this.why(why), 6); this.told = this.why(why); }
      this.wait(false); this.err(this.why(why)); this.draw();
    },

    /* ---------- after the page was loaded again ---------- */
    save() {
      const q = this.room, G = this.game, R = G.race, wall = Date.now() - performance.now(); if (!q || q.over || q.broken) return;
      store.set({
        v: Room.VERSION, t: Date.now(), room: q.pickle(),
        race: this.going && R && R.net && !R.net.dead && !R.done ? { ...this.going, gun: this.going.gun + wall, d: Room.pack(G.me, R, R.t) } : null
      });
    },
    wake(s) {
      let room; try { room = Room.wake(s.room, this.me(this.game.profile.name || '?'), this.on()); } catch (e) { return store.set(null); }
      this.room = room; const g = s.race; this.open(); this.mend();
      if (g && Array.isArray(g.list) && Date.now() < g.gun + 900e3)
        this.begin({ ...g, plan: Room.plan(g.plan), gun: g.gun - (Date.now() - performance.now()) }, Room.unpack(g.d));
    },

    begin(g, back) {
      const G = this.game, room = this.room, C = window.COURSES[g.plan.race], at = g.list.findIndex(s => s.id === g.id);
      this.going = g; const now = () => (performance.now() - g.gun) / 1000;
      if (back && G.race && G.race.net) return; $('regattas').hidden = true;
      const net = {
        ...g.plan, n: g.n, seed: g.seed, slot: at, dead: false, crew: g.list.map((s, i) => ({ ...s, slot: i })).filter(s => s.id !== g.id),
        due: (t, acc) => clamp(now() - t - acc, 0, 2), out: () => room.out(g.n), back: back ? { ...back, now: now() } : null
      };
      if (G.home) G.setSail({ C, net }); else G.startRace(C, net);
    },
    tick() {
      const { room, game: G } = this, R = G.race;
      if (R && R.net && document.hidden) G.advance(R.net.due(R.t, G.acc));
      if (!room) return;   // the page is in the background: the boat sails on
      if (R && R.net && !R.net.dead) room.send(Room.pack(G.me, R, R.t));
      room.tick(); this.beat = (this.beat || 0) + 1;
      if (this.beat % 20 === 0) this.save();
      if (room.host && room.auto) this.clock(room);
      if (this.beat % 5 === 0) this.count();
    },
    /** An open room starts its races by itself. */
    clock(q) {
      const now = q.now(), n = q.ready().length, busy = q.racing(), wall = Date.now(); if (n < 2 || busy) { if (q.at) { q.at = 0; q.tell(); } return; }
      if (!q.at) {
        const hour = HOUR - wall % HOUR, wait = hour > 20e3 && hour < MEETING ? hour : SOON;
        q.plan = Room.plan(slot(wall + wait)); q.at = now + wait; q.tell();
      } else if (now >= q.at) q.start();
    },
    count() {
      const q = this.room, G = this.game;
      if (!q) return;
      const left = q.at ? (q.at - q.now()) / 1000 : 0;
      if (!$('room').hidden && !$('regattas').hidden) this.note(left);
      else if (left > 0 && !G.race && (Math.round(left) === 40 || this.toldAt !== q.at)) {
        this.toldAt = q.at; G.say(tr`Somebody is here. The race starts in ${mmss(left)}`, 5);
      }
    },

    async share() {
      const name = this.room.code, url = `${location.origin}${location.pathname}#room=${name}`, b = $('rshare'),
        text = tr`Race me in Catspaw! Room code: ${name}`;
      try {
        if (window.TOUCH_UI && navigator.share)
          await navigator.share({ title: 'Catspaw', text, url });
        else { await navigator.clipboard.writeText(url); b.textContent = tr`Copied`; setTimeout(() => { b.textContent = this.shareName(); }, 1800); }
      } catch (e) { if (!e || e.name !== 'AbortError') window.prompt(tr`Copy this link`, url); }
    },
    shareName: () => window.TOUCH_UI && navigator.share ? tr`Send the link` : tr`Copy the link`,
    note(left) {
      const q = this.room, alone = q.ready().length < 2, racing = q.racing(), mine = q.list.find(s => s.id === q.id); let t = '';
      if (q.broken) t = tr`The connection is gone. Trying again...`;
      else if (q.auto) t = left > 0
        ? tr`The race starts in ${mmss(left)}`
        : racing ? tr`A race is on. The next one starts when all are in.` : tr`Waiting for a second boat. Then the race starts by itself.`;
      else if (q.host) t = alone ? tr`Waiting for someone to join.` : racing ? tr`Some boats are still racing. A new race ends theirs.` : '';
      else if (!mine || !mine.busy) t = racing ? tr`A race is on. You are in the next one.` : tr`The race starts here by itself.`;
      if ($('rnote').textContent !== t) $('rnote').textContent = t; $('rnote').setAttribute('aria-live', left > 0 ? 'off' : 'polite');
    },
    draw() {
      if ($('room').hidden) return;
      const q = this.room, G = this.game; $('rdoor').hidden = !!q; $('rin').hidden = !q;
      $('rback').textContent = q ? tr`Leave the room` : tr`All races`;
      if (!q) return this.drawDoor();
      this.err('');
      const p = q.plan, R = window.RACES.find(r => r.id === p.race), host = q.seat(q.hostId) || {}, set = (id, v) => {
        if ($(id).value !== v) $(id).value = v;
      };
      $('rsay').textContent = q.auto
        ? tr`An open room. The races start by themselves.`
        : q.host ? tr`Send the code to your friends. When everyone is here, start the race.` : tr`${host.name || '?'} picks the race and starts it.`;
      $('rcard').hidden = !q.code; $('rkey').textContent = q.code;
      if ($('rshare').textContent !== tr`Copied`) $('rshare').textContent = this.shareName();
      $('rcount').textContent = tr`${q.list.length} of ${MOST} boats`;
      $('rlist').innerHTML = q.list.map(s => {
        const what = s.away ? tr`Connection lost` : s.busy ? tr`Racing` : q.auto && s.rest ? tr`Not back yet` : s === host && !q.auto ? tr`Leads the room` : '',
          boat = [`${s.nat} ${s.num}`.trim(), P.RIGS[p.rig || s.rig].name].filter(Boolean).join(', ');
        return `<li${s.id === q.id ? ' class="me"' : ''}><b>${esc(s.name)}</b><span>${what}</span><small>${esc(boat)}</small>${q.host && !q.auto && s.id !== q.id ? `<button data-kick="${s.id}" aria-label="${esc(tr`Take ${s.name} out of the room`)}">${tr`Take out`}</button>` : ''}</li>`;
      }).join('');
      if (!$('r-race').options.length) {
        const opt = (v, n) => `<option value="${v}">${n}</option>`;
        $('r-race').innerHTML = window.RACES.map(r => opt(r.id, `${r.name}${r.kn ? `, ${tr`${r.kn} kn`}` : ''}`)).join('');
        $('r-rig').innerHTML = [['', tr`Everyone's own`], ...KINDS.map(k => [k, P.RIGS[k].name])].map(([v, n]) => opt(v, n)).join('');
        $('r-kn').innerHTML = [4, 6, 8, 10, 11, 12, 14, 16, 18, 20, 21, 22, 24].map(k => opt(k, tr`${k} kn`)).join('');
      }
      if (![...$('r-kn').options].some(o => +o.value === p.kn)) $('r-kn').add(new Option(tr`${p.kn} kn`, p.kn));
      set('r-race', p.race); set('r-kn', String(p.kn)); set('r-rig', p.rig); const mine = q.host && !q.auto;
      for (const k of ['race', 'kn', 'rig']) $('r-' + k).disabled = !mine || k === 'kn' && !!R.kn;
      $('ropen').hidden = !mine; $('r-open').checked = !!q.open; $('rabout').textContent = R.about;
      $('rgo').hidden = !mine; $('rgo').disabled = q.ready().length < 2; $('rsail').hidden = !q.auto && q.host;
      this.note(q.at ? (q.at - q.now()) / 1000 : 0); const c = G.ctx('rmap'); if (c) window.Course.drawCourse(...c, window.COURSES[p.race], { big: 1 });
    },
    drawDoor() {
      const hour = Math.ceil(Date.now() / HOUR) * HOUR, s = slot(hour), R = window.RACES.find(r => r.id === s.race),
        at = new Date(hour).toLocaleTimeString(window.LANG?.tag, { hour: 'numeric', minute: '2-digit' });
      $('rnext').textContent = tr`The meeting time is every full hour. Next at ${at}: ${R.name}, ${tr`${R.kn || s.kn} kn`}.`;
      const F = this.found; $('rfound').hidden = !F;
      if (!F) return;
      $('rfound').innerHTML = F.length ? F.map(f => {
        const Q = window.RACES.find(r => r.id === f.race), no = f.old || f.count >= MOST;
        return `<li><b>${Q.name}</b><small>${esc([tr`${f.count} of ${MOST} boats`, tr`${f.kn} kn`, f.busy ? tr`Racing` : '', f.auto ? '' : f.name].filter(Boolean).join(', '))}</small><button type="button" data-door="${f.door}"${no ? ' disabled' : ''}>${tr`Join`}</button></li>`;
      }).join('') : `<li><small>${tr`No open rooms at the moment. Quick start makes one, and others can find it.`}</small></li>`;
    }
  };
  Object.assign(window, { Rooms }); Rooms.slot = slot;
})();
