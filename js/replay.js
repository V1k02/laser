/* After the race: where every boat went, and where time was won and lost. The way big regattas show it (SAP Sailing Analytics, TracTrac): tracks on a map, ladder rungs across the wind, the gap to the leader over time.
   Track writes down where everybody is, twice a second. analyse() counts "seconds to go" for each boat: every leg weighs as much as it took the fleet, and on a beat the way is measured on ladder rungs, lines
   square to the wind of that moment. So a wind shift alone changes the order, and what is left over is put down to a capsize, penalty turns, tacks and gybes, dirty wind, more or less wind, sailing past the
   layline, or plain speed. The parts add up to the difference between the finishing times, to the tenth. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, wrap, lerp, D, KN } = P, hyp = Math.hypot, STEP = .5, FROM = -20, LAY = 44 * D, COS = Math.cos(LAY);
  const CAPS = 1, TURNS = 2, X = 0, Z = 1, HD = 2, LEG = 3, OK = 4, THRU = 5, STATE = 6, TWS = 7, DIRTY = 8, BY = 9, SOG = 10, TWA = 11;

  class Track {
    /** boats: [{ o, b, name }], the player first; o: progress round the course as in Course.track. */
    constructor(C, boats, wind, t) {
      Object.assign(this, {
        C, wind, kn: wind.mean * KN, plan: wind.plan, from: wind.from, t: [], shift: [], next: Math.max(FROM, t), over: false,
        rig: boats[0].b.rig, ver: 0
      });
      this.boats = boats.map(({ o, b, name }) => ({ o, b, name, f: [], at: [], start: null, done: 0, leg: 0 }));
    }
    step(t) {
      if (this.over) return;
      for (const q of this.boats) {                                 // the moments that count are kept to the exact time
        const o = q.o;
        if (o.ok && q.start === null && t > 0) { q.start = t; this.ver++; }
        if (o.leg > q.leg) { q.leg = o.leg; q.at[o.leg - 1] = t; }
        if (o.dnf && !q.dnf) { q.dnf = q.gone = true; this.ver++; }
        if (o.done && !q.done && !o.dnf) { q.done = o.done; q.dsq = !!o.dsq; q.at[this.C.legs.length - 1] = o.done; this.ver++; }
        if (o.left ?? o.gone) q.gone = true;
      }
      if (t < this.next) return;
      this.next += STEP;
      if (this.next <= t) this.next = t + STEP;
      this.t.push(t); const w = this.wind; this.shift.push(w.shift ? w.shift() : 0);
      for (const q of this.boats) {
        const { o, b } = q, a = w.at(b.x, b.z, this._a || (this._a = {})), by = b.dirty > .05 && b.dirtyBy ? this.boats.findIndex(p => p.b === b.dirtyBy) : -1;
        q.f.push([
          b.x, b.z, b.heading, Math.min(o.leg, this.C.legs.length - 1), o.ok ? 1 : 0, o.thru ? 1 : 0,
          (b.capsized ? CAPS : 0) + (o.owe > 0 && (o.taking || o.whirl) ? TURNS : 0), a.speed, b.dirty || 0, by, b.sog, b.twa
        ]);
      }
      if (this.boats.every(q => q.done || q.gone) || t > 1800) this.over = true;
    }
    /** Which way the wind blows at x in frame k. */
    dir(k, x = 0) { return this.from + this.shift[k] + this.wind.bend.call({ plan: this.plan }, x); }
    side(x) { return this.wind.side.call({ plan: this.plan }, x); }
  }

  const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 : 0; };
  const CAUSES = ['start', 'shift', 'wind', 'dirty', 'moves', 'over', 'turns', 'capsize', 'speed'];

  /** Everything the page shows. me, ref: numbers of the two boats compared. */
  function analyse(R, me = 0, ref = 1) {
    const { C, boats, t } = R, L = C.legs, N = t.length, len = [], beat = []; let k0 = t.findIndex(v => v >= 0); if (k0 < 0) k0 = 0;
    L.forEach((s, i) => {
      const a = i ? L[i - 1].c : C.start.c, dx = s.c[0] - a[0], dz = s.c[1] - a[1];
      beat[i] = window.Tactics.upwind(a, s.c, R.from);
      len[i] = Math.max(8, beat[i] ? Math.abs(dz * Math.cos(R.from) - dx * Math.sin(R.from)) : hyp(dx, dz));
    });
    const cut = (q, i) => i < 0 ? q.start : q.at[i],
      took = i => boats.map(q => cut(q, i) && cut(q, i - 1) !== undefined ? cut(q, i) - Math.max(0, cut(q, i - 1) || 0) : NaN).filter(isFinite);
    const pace = L.map((s, i) => { const a = took(i); return a.length ? median(a) : len[i] / (beat[i] ? 1.1 : 1.9); }), rest = [];
    for (let i = L.length - 1, s = 0; i >= 0; i--) { rest[i] = s; s += pace[i]; }
    const all = rest[0] + pace[0];
    /** Seconds to go from a place on leg i, with the wind from w. */
    const legLeft = (f, w) => {
      const i = f[LEG], s = L[i]; if (f[THRU]) return 0; let cx = s.c[0], cz = s.c[1];
      if (s.a) {
        const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], u = clamp(((f[X] - s.a[0]) * dx + (f[Z] - s.a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
        cx = s.a[0] + dx * u; cz = s.a[1] + dz * u;
      }
      const dx = cx - f[X], dz = cz - f[Z], d = hyp(dx, dz);
      return clamp((beat[i] ? d * Math.max(COS, Math.cos(wrap(Math.atan2(dx, -dz) - w))) : d) / len[i], 0, 1.4) * pace[i];
    };
    const go = (q, k, w = R.from + R.shift[k]) => {
      const f = q.f[k];
      if (q.done && t[k] >= q.done) return q.done - t[k];
      return f[OK] ? legLeft(f, w) + rest[f[LEG]] : all + Math.max(0, f[Z]) / 1.6;
    };
    const V = (v, a) => window.targetSpeed ? window.targetSpeed(clamp(v * KN, 3, 25), Math.max(45 * D, Math.abs(a)), R.rig) : v;

    const pure = L.map(() => []), first = boats.map(q => {
      const T = q.f.map((f, k) => go(q, k)), tag = Array(N).fill(''), mark = (k, a, b, s) => {
        for (let j = Math.max(0, Math.round(k - a / STEP)); j <= Math.min(N - 1, k + b / STEP); j++) if (!tag[j]) tag[j] = s;
      };
      const f = q.f, tacks = []; let side = 0;
      for (let k = 0; k < N; k++) { if (f[k][STATE] & CAPS) mark(k, .5, 8, 'capsize'); }
      for (let k = 0; k < N; k++) if (f[k][STATE] & TURNS) mark(k, .5, 4, 'turns');
      for (let k = 0; k < N; k++) {
        const A = Math.abs(f[k][TWA]) / D, s = Math.sign(f[k][TWA]);
        if (A > 15 && A < 170 && s !== side) { if (side && t[k] > 0 && !tag[k]) { tacks.push(k); mark(k, 2.5, 6, 'moves'); } side = s; }
        if (k && f[k][LEG] !== f[k - 1][LEG]) mark(k, 3, 4, 'moves');
      }
      for (let k = 1; k < N; k++)
        if (!tag[k]) {
          const g = f[k], s = L[g[LEG]];
          if (beat[g[LEG]] && g[OK]) {
            const r = wrap(Math.atan2(s.c[0] - g[X], -(s.c[1] - g[Z])) - R.dir(k, g[X])), h = Math.sign(wrap(g[HD] - R.dir(k, g[X])));
            if (Math.abs(r) > 49 * D && h === -Math.sign(r)) { tag[k] = 'over'; continue; }
          }
          if (g[DIRTY] > .06) tag[k] = 'dirty';
        }
      /* what each half second cost against the pace of the fleet; a wind shift turns the rungs under a boat that does nothing */
      const plain = [];
      for (let k = k0; k < N - 1; k++) {
        const dt = t[k + 1] - t[k], loss = T[k + 1] - T[k] + dt, g = f[k], i = g[LEG], live = !(q.done && t[k] >= q.done),
          rot = live && g[OK] && beat[i] && t[k] >= 20 ? go(q, k, R.from + R.shift[k + 1]) - T[k] : 0,
          less = live && g[OK] ? (1 - V(g[TWS], g[TWA]) / V(R.wind.mean, g[TWA])) * dt : 0;
        plain[k] = { dt, loss, rot, less, i, live };
        if (live && !tag[k] && t[k] >= 20) pure[i].push((loss - rot - less) / dt);
      }
      return { T, tag, tacks, plain };
    }), base = pure.map(a => clamp(median(a), -.6, .5));
    /* the parts of each boat's time. Whatever stops a boat costs just as long as it lasts */
    const out = first.map(({ T, tag, tacks, plain }) => {
      const bits = [], sum = Object.fromEntries(CAUSES.map(c => [c, 0])), legs = [], add = (k, c, v) => {
        if (!v) return;
        const i = c === 'start' ? -1 : plain[k].i; sum[c] += v; bits.push([k, c, v, i]);
        const w = legs[i + 1] || (legs[i + 1] = {}); w[c] = (w[c] || 0) + v;
      };
      if (N) { plain[k0] = plain[k0] || { i: 0 }; add(k0, 'start', T[k0] + (t[k0] || 0) - all); }
      for (let k = k0; k < N - 1; k++) {
        const e = plain[k];
        if (!e.live) { add(k, 'speed', e.loss); continue; }
        if (t[k] < 20) { add(k, 'start', e.loss); continue; }
        const c = tag[k]; add(k, 'shift', e.rot);
        if (!c) {
          add(k, 'wind', e.less); add(k, 'speed', e.loss - e.rot - e.less);
        } else { const cost = e.dt - (e.dt - e.loss + e.rot) / (1 - base[e.i]); add(k, c, cost); add(k, 'speed', e.loss - e.rot - cost); }
      }
      return { T, tag, tacks, sum, legs, bits, total: Object.values(sum).reduce((a, b) => a + b, 0) };
    });
    const lead = t.map((_, k) => Math.min(...boats.map((q, i) => q.gone && !q.done || q.dsq ? Infinity : out[i].T[k])));
    const gap = out.map(o => o.T.map((v, k) => v - lead[k])), A = out[me], B = out[ref],
      diff = Object.fromEntries(CAUSES.map(c => [c, A.sum[c] - B.sum[c]])), final = N ? A.T[N - 1] - B.T[N - 1] : 0;

    /* key moments: the biggest differences, each cause on each leg once, at the time when most of it happened */
    const cells = new Map(), put = (bits, s) => {
      for (const [k, c, v, i] of bits) {
        const id = i + c; let e = cells.get(id);
        if (!e) cells.set(id, e = { leg: i, c, v: 0, s: new Map() });
        e.v += v * s; e.s.set(k, (e.s.get(k) || 0) + v * s);
      }
    };
    put(A.bits, 1); put(B.bits, -1);
    const moments = [...cells.values()].filter(e => Math.abs(e.v) >= 1.5).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 7).map(e => {
      const ks = [...e.s.keys()].sort((a, b) => a - b), W = 24; let best = -1, at = ks[0];
      for (let i = 0; i < ks.length; i++) {
        let s = 0;
        for (let j = i; j < ks.length && ks[j] < ks[i] + W; j++) s += e.s.get(ks[j]) * Math.sign(e.v);
        if (s > best) { best = s; at = ks[i]; }
      }
      const end = Math.min(N - 1, at + W), mine = A.legs[e.leg + 1]?.[e.c] || 0, hers = B.legs[e.leg + 1]?.[e.c] || 0,
        count = o => o.tacks.filter(k => o === A ? boats[me].f[k][LEG] === e.leg : boats[ref].f[k][LEG] === e.leg).length;
      return {
        c: e.c, leg: e.leg, v: e.v, k: at, end, mine, hers, n: [count(A), count(B)], turn: (R.shift[end] - R.shift[at]) / D,
        side: Math.sign(boats[me].f[at][X] - boats[ref].f[at][X]) || 1,
        by: boats[mine > -hers ? me : ref].f[Math.min(N - 1, at + 6)][BY]
      };
    }).sort((a, b) => a.k - b.k);
    /* gaining or losing on the other boat, for the colour of the track */
    const near = Math.round(4 / STEP), trend = t.map((_, k) => {
      const a = Math.max(k0, k - near), b = Math.min(N - 1, k + near), r = b > a ? (A.T[b] - B.T[b] - A.T[a] + B.T[a]) / (t[b] - t[a]) : 0;
      return r < -.12 ? 1 : r > .12 ? -1 : 0;
    });
    const rounds = [{ i: -1, at: boats.map(q => q.start) }, ...L.map((_, i) => ({ i, at: boats.map(q => q.dsq && i === L.length - 1 ? undefined : q.at[i]) }))];
    return { me, ref, k0, all, pace, beat, len, out, gap, lead, diff, final, moments, trend, rounds };
  }

  /* ---------- the page ---------- */
  const $ = id => document.getElementById(id), INK = '#102d38', DIM = '#49616a', GAIN = '#0a7aa6', LOSS = '#cf4a12', EVEN = '#7d8f94',
    RATES = [2, 5, 10, 20], FONT = 'Barlow, "Segoe UI", sans-serif';
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`,
    sec = v => window.num(Math.abs(v), Math.abs(v) < 9.95 ? 1 : 0), esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const signed = v => `${v > 0 ? '−' : '+'}${tr`${sec(v)} s`}`;       // + is time gained
  const CAUSE = {
    start: tr`Start and first 20 s`, shift: tr`Wind shifts`, wind: tr`More or less wind`, dirty: tr`Dirty wind#cause`,
    moves: tr`Tacks, gybes, roundings`, over: tr`Past the layline`, turns: tr`Penalty turns`, capsize: tr`Capsizes#cause`,
    speed: tr`Boat speed and height`
  };

  const Page = {
    analyse, CAUSES, on: false, rate: 10,
    boot(game) {
      this.game = game; $('rclose').onclick = () => this.close();
      $('rpic').onclick = () => { const r = this.kept, G = this.game; this.play(false); r ? window.Reel.share(this.R, this.col, r) : window.Reel.now(G); };
      $('rplay').onclick = () => this.play(!this.going);
      $('rwith').onchange = e => { this.ref = +e.target.value; this.read(); };
      $('rrate').innerHTML = RATES.map(v => `<button role="radio" data-v="${v}">${v}×</button>`).join('');
      $('rrate').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { this.rate = +b.dataset.v; this.rates(); } };
      this.rates();
      $('rzoom').onclick = () => { this.close_ = !this.close_; $('rzoom').textContent = this.close_ ? tr`Whole course` : tr`Close up`; };
      $('rkeys').onclick = e => {
        const b = e.target.closest('[data-m]');
        if (!b) return;
        const m = this.A.moments[+b.dataset.m]; this.sel = m; this.k = m.k;
        this.stop = Math.min(this.R.t.length - 1, m.end); this.rate = Math.min(this.rate, 5); this.rates();
        this.play(true, true);
        if (this.narrow) $('rmapbox').scrollIntoView({ block: 'nearest' });
      };
      const c = $('rgap'), at = e => {
        const r = c.getBoundingClientRect(), a = this.area;
        return a ? clamp((e.clientX - r.left - a.x) / a.w, 0, 1) * (this.R.t.length - 1 - this.A.k0) + this.A.k0 : 0;
      };
      c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); this.drag = true; this.play(false); this.seek(at(e)); });
      c.addEventListener('pointermove', e => {
        if (this.drag) this.seek(at(e));
        this.hover = this.drag || e.pointerType !== 'mouse' ? null : [at(e), e.clientX - c.getBoundingClientRect().left];
      });
      for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, () => { this.drag = false; });
      c.addEventListener('pointerleave', () => { this.hover = null; });
    },
    rates() { for (const b of $('rrate').children) b.setAttribute('aria-checked', +b.dataset.v === this.rate); },
    seek(k) { this.k = clamp(k, this.A.k0, this.R.t.length - 1); this.sel = this.stop = null; },
    play(on, keep) {
      if (on && !keep) { this.stop = null; if (this.k >= this.R.t.length - 1.01) this.k = this.A.k0; }
      this.going = on; $('rplay').textContent = on ? tr`Pause` : tr`Play`; $('rplay').setAttribute('aria-pressed', on);
    },
    key(e) {
      if (e.code === 'Escape') return this.close(); if (e.target.closest?.('select')) return;
      if (e.code === 'Space' && !e.target.closest?.('button')) { e.preventDefault(); this.play(!this.going); }
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault(); this.play(false); this.seek(this.k + (e.code === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 20 : 4));
      }
    },
    /** rec: a Track. colours: one for each boat. kept: what is known about a race from before (js/reel.js), null for the one just sailed. */
    open(rec, colours, title, order, kept = null) {
      if (rec.t.length < 10 || !rec.t.some(t => t > 0)) return;
      this.R = rec; this.col = colours; const names = this.names = rec.boats.map((q, i) => i ? q.name : tr`You`);
      this.kept = kept; $('rclose').textContent = kept ? tr`Close` : tr`Back to result`;
      $('rpic').hidden = !kept && !this.game.race?.done; this.on = true; this.back = document.activeElement;
      $('replay').hidden = false; $('replay').scrollTop = $('rside').scrollTop = 0;
      $('replay').querySelector('h2').textContent = title;
      const best = order.map(n => rec.boats.findIndex(q => q.name === n)).find(i => i > 0); this.ref = best ?? 1;
      $('rwith').innerHTML = names.map((n, i) => i ? `<option value="${i}">${esc(n)}</option>` : '').join('');
      $('rwith').value = this.ref;
      this.sel = this.stop = this.hover = null; this.k = rec.t.length - 1; this.read(); this.play(false); this.close_ = false;
      $('rzoom').textContent = tr`Close up`; $('rclose').focus({ preventScroll: true });
    },
    close() {
      this.on = this.going = false; this.kept = null; $('replay').hidden = true;
      if (this.back && this.back.isConnected) this.back.focus({ preventScroll: true });
      this.game.last = performance.now();
    },
    /** Works out the story and writes the lists. */
    read() {
      const R = this.R, A = this.A = analyse(R, 0, this.ref), her = esc(this.names[this.ref]), L = R.C.legs,
        name = i => i < 0 ? tr`Start` : window.Course.nameOf(L[i]);
      this.ver = R.ver; this.end = R.t.length; const both = R.boats[0].done && R.boats[this.ref].done;
      $('rsum').textContent = this.R.boats[0].dnf
        ? tr`You did not finish`
        : !both
          ? tr`Not everybody has finished yet`
          : A.final > 0
            ? tr`You finished ${sec(A.final)} s behind ${this.names[this.ref]}`
            : tr`You finished ${sec(A.final)} s ahead of ${this.names[this.ref]}`;
      $('rkeys').innerHTML = A.moments.map((m, i) => `<li><button data-m="${i}" class="${m.v < 0 ? 'up' : 'down'}"><i>${i + 1}</i><span>${this.tell(m, her)}<small>${mmss(Math.max(0, R.t[m.k]))}, ${name(m.leg)}</small></span><b>${signed(m.v)}</b></button></li>`).join('')
        || `<li class="none">${tr`No big differences. You sailed almost the same race.`}</li>`;
      const rows = CAUSES.map(c => [c, A.diff[c]]).filter(r => Math.abs(r[1]) >= .05).sort((a, b) => a[1] - b[1]),
        top = Math.max(3, ...rows.map(r => Math.abs(r[1])));
      $('rparts').innerHTML = rows.map(([c, v]) => `<tr><th scope="row">${CAUSE[c]}</th><td class="bar"><i class="${v < 0 ? 'up' : 'down'}" style="width:${(Math.abs(v) / top * 50).toFixed(1)}%"></i></td><td>${signed(v)}</td></tr>`).join('') + `<tr class="all"><th scope="row">${tr`Together`}</th><td></td><td>${signed(A.final)}</td></tr>`;
      const lead = A.rounds.map(r => Math.min(...r.at.filter(v => v !== undefined && v !== null)));
      $('rtimes').innerHTML = `<tr><th></th>${this.names.map((n, i) => `<th scope="col"><i style="background:${this.col[i]}"></i>${esc(n)}</th>`).join('')}</tr>` + A.rounds.map((r, j) => `<tr><th scope="row">${name(r.i)}</th>${r.at.map(v => `<td>${v === undefined || v === null ? '–' : v - lead[j] < .05 ? mmss(v) : '+' + sec(v - lead[j])}</td>`).join('')}</tr>`).join('');
      this.box = this.area_(R, A); this.was = '';
    },
    /** The water that was sailed on. */
    area_(R, A) {
      const f = R.boats.flatMap((q, i) => q.f.filter((_, k) => k >= A.k0 && !(q.done && R.t[k] > q.done))),
        xs = [...f.map(a => a[X]), ...R.C.floats.map(c => c.p[0]), R.C.boat[0]],
        zs = [...f.map(a => a[Z]), ...R.C.floats.map(c => c.p[1]), R.C.boat[1]], lim = (a, b) => a.reduce(b, a[0]);
      return [lim(xs, (a, b) => Math.min(a, b)), lim(xs, (a, b) => Math.max(a, b)), lim(zs, (a, b) => Math.min(a, b)), lim(zs, (a, b) => Math.max(a, b))];
    },
    /** The map for a picture to be sent: how things stood when the player came in, without names. */
    picture(R, colours, g, w, h) {
      const A = analyse(R, 0, 1), done = R.boats[0].done, k = done && !R.boats[0].dnf ? R.t.findIndex(t => t > done + 1) : -1, big = 1.25;
      g.save(); g.scale(big, big);
      Object.assign(Object.create(this), {
        R, A, col: colours, names: R.boats.map(() => ''), ref: 1, k: k < 0 ? R.t.length - 1 : k, sel: null, close_: false,
        box: this.area_(R, A), plain: true
      }).map([g, w / big, h / big]);
      g.restore();
    },
    /** One key moment in words. The number beside it says how much it was. */
    tell(m, her) {
      const won = m.v < 0, by = m.by >= 0 ? esc(this.names[m.by]) : '';
      switch (m.c) {
        case 'start': return won ? tr`You got away from the line better than ${her}` : tr`${her} got away from the line better`;
        case 'capsize': return won ? tr`${her} capsized` : tr`You capsized#replay`;
        case 'turns': return won ? tr`${her} had to do penalty turns` : tr`You had to do penalty turns`;
        case 'dirty':
          return won
            ? m.by === 0 ? tr`${her} sailed in your dirty wind` : tr`${her} sailed in dirty wind`
            : by ? tr`You sailed in the dirty wind of ${by}` : tr`You sailed in dirty wind`;
        case 'over': return won ? tr`${her} sailed past the layline` : tr`You sailed past the layline and lost height for nothing`;
        case 'wind': return won ? tr`You found more wind than ${her}` : tr`${her} found more wind than you`;
        case 'moves':
          return won
            ? tr`Your tacks, gybes and roundings cost less. Tacks and gybes: you ${m.n[0]}, ${her} ${m.n[1]}`
            : tr`Your tacks, gybes and roundings cost more. Tacks and gybes: you ${m.n[0]}, ${her} ${m.n[1]}`;
        case 'speed': return won ? tr`You were faster than ${her}, or sailed closer to the wind` : tr`${her} was faster than you, or sailed closer to the wind`;
      }
      const n = Math.round(Math.abs(m.turn)), right = m.turn > 0;
      if (n < 2 || (m.side > 0 === right) !== won) return won ? tr`The wind shifts suited you better than ${her}` : tr`The wind shifts suited ${her} better`;
      return won
        ? right ? tr`The wind turned right ${n}° and you were to the right of ${her}` : tr`The wind turned left ${n}° and you were to the left of ${her}`
        : right ? tr`The wind turned right ${n}° and ${her} was to the right of you` : tr`The wind turned left ${n}° and ${her} was to the left of you`;
    },
    frame(dt) {
      const R = this.R;
      if (R.ver !== this.ver || this.end !== R.t.length && R.over) {
        const end = this.k >= this.end - 1.5 && !this.going; this.read();
        if (end) this.k = R.t.length - 1;
      }
      if (this.going) { this.k += dt * this.rate / STEP; const end = this.stop ?? R.t.length - 1; if (this.k >= end) { this.k = end; this.play(false); } }
      this.narrow = innerWidth <= 860;
      const now = `${this.k.toFixed(2)}|${innerWidth}|${innerHeight}|${this.hover}|${this.close_}|${this.ref}|${this.sel && this.sel.k}|${document.fonts ? document.fonts.status : ''}`;
      if (now === this.was) return;
      this.was = now;
      this.map(); this.chart(); const list = this.list();
      if (list !== this.wasList) { $('rnow').innerHTML = this.wasList = list; }
      const t = mmss(Math.max(0, R.t[Math.floor(this.k)]));
      if ($('rclock').textContent !== t) $('rclock').textContent = t;
      $('rgap').setAttribute('aria-valuenow', Math.round(this.k));
      $('rgap').setAttribute('aria-valuemax', R.t.length - 1); $('rgap').setAttribute('aria-valuetext', t);
      [...$('rkeys').children].forEach((e, i) => e.classList.toggle('on', !!this.sel && this.A.moments[i] === this.sel));
    },
    /** A boat at the playhead, between two frames. */
    spot(q, k = this.k) {
      const i = Math.min(Math.floor(k), q.f.length - 2), u = k - i, a = q.f[i], b = q.f[i + 1];
      return { x: lerp(a[X], b[X], u), z: lerp(a[Z], b[Z], u), h: a[HD] + wrap(b[HD] - a[HD]) * u, f: u > .5 ? b : a };
    },
    list() {
      const R = this.R, k = Math.round(this.k),
        rows = R.boats.map((q, i) => ({ q, i, gap: this.A.gap[i][k], f: q.f[k] })).sort((a, b) => (a.q.dsq || 0) - (b.q.dsq || 0) || a.gap - b.gap);
      return rows.map(({ q, i, gap, f }) => `<li${i ? '' : ' class="me"'}><i style="background:${this.col[i]}"></i><span>${esc(this.names[i])}</span><span>${q.done && R.t[k] >= q.done ? q.dsq ? tr`Disqualified` : tr`Finished` : q.dnf && k > R.t.length - 3 ? tr`Did not finish` : f[STATE] & CAPS ? tr`Capsized#list` : f[STATE] & TURNS ? tr`Penalty turns` : tr`${window.num(f[SOG] * KN, 1)} kn`}</span><b>${gap < .05 ? tr`Leads` : '+' + tr`${sec(gap)} s`}</b></li>`).join('');
    },
    map(q = this.game.ctx('rmapc')) {
      if (!q) return;
      const [g, w, h] = q, { R, A } = this, C = R.C, k = Math.min(Math.floor(this.k), R.t.length - 1), me = this.spot(R.boats[0]),
        her = this.spot(R.boats[this.ref]);
      let [x0, x1, z0, z1] = this.box, s, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; const pad = [24, 58];
      s = Math.min((w - pad[0] * 2) / (x1 - x0), (h - pad[1] - 26) / (z1 - z0)); let oy = (pad[1] - 26) / 2;
      if (this.close_) {
        const far = clamp(hyp(me.x - her.x, me.z - her.z) + 40, 70, 130); s = Math.max(s, Math.min(w, h) / far);
        cx = lerp(me.x, her.x, hyp(me.x - her.x, me.z - her.z) < 90 ? .5 : 0);
        cz = lerp(me.z, her.z, hyp(me.x - her.x, me.z - her.z) < 90 ? .5 : 0); oy = 0;
      }
      const MX = x => w / 2 + (x - cx) * s, MZ = z => h / 2 + oy + (z - cz) * s, line = (col, wd, pts, dash = []) => {
        g.strokeStyle = col; g.lineWidth = wd; g.setLineDash(dash); g.beginPath();
        pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.setLineDash([]);
      };
      g.lineJoin = g.lineCap = 'round';
      g.fillStyle = '#cfe1e3'; g.fillRect(0, 0, w, h);
      if (R.plan && R.plan.side)
        for (let x = 0; x < w; x += 6) {
          const v = R.side((x + 3 - w / 2) / s + cx);
          g.fillStyle = v > 0 ? `rgba(20,86,104,${(v * .55).toFixed(3)})` : `rgba(255,255,255,${(-v * .7).toFixed(3)})`;
          g.fillRect(x, 0, 6, h);
        }
      const gap = 74;
      for (let x = (w % gap) / 2 + gap / 2 - 10; x < w; x += gap)
        for (let y = 30; y < h; y += gap) {
          const a = R.dir(k, (x - w / 2) / s + cx); g.save(); g.translate(x, y); g.rotate(a + Math.PI);
          g.strokeStyle = 'rgba(16,45,56,.17)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 9); g.lineTo(0, -9);
          g.moveTo(-3.5, -4.5); g.lineTo(0, -9); g.lineTo(3.5, -4.5); g.stroke(); g.restore();
        }      // the wind, everywhere at this moment
      /* ladder rungs: whoever is on the higher one is ahead */
      const i = me.f[LEG], up = R.dir(k), ux = Math.sin(up), uz = -Math.cos(up), lad = p => p.x * ux + p.z * uz, rung = (p, col, wd, dash) => {
        const c = Math.cos(up), n = Math.sin(up); line(col, wd, [-600, 600].map(d => [MX(p.x + c * d), MZ(p.z + n * d)]), dash);
      };
      if (!this.plain && A.beat[i] && R.t[k] > 0 && !(R.boats[0].done && R.t[k] >= R.boats[0].done)) {
        const both = her.f[LEG] === i, d = Math.round(lad(me) - lad(her));
        if (both) rung(her, 'rgba(16,45,56,.5)', 1.5, [6, 4]);
        rung(me, 'rgba(16,45,56,.5)', 1.5, [6, 4]);
        if (both && Math.abs(d) > 1) {
          this.rung = d > 0 ? tr`You are ${d} m ahead on the ladder` : tr`You are ${-d} m behind on the ladder`;
        } else this.rung = both ? tr`Level on the ladder` : ''; } else this.rung = '';
      /* tracks: the others thin, your own wide and coloured by what it won or lost */
      R.boats.forEach((q, n) => {
        if (!n) return;
        const pts = [];
        for (let j = A.k0; j <= k && !(q.done && R.t[j] > q.done + 2); j++) pts.push([MX(q.f[j][X]), MZ(q.f[j][Z])]);
        if (pts.length > 1) {
          g.globalAlpha = this.plain ? .75 : n === this.ref ? .95 : .4; line(this.col[n], n === this.ref ? 2 : 1.5, pts);
          g.globalAlpha = 1;
        }
      });
        const F = R.boats[0], last = F.done ? R.t.findIndex(t => t > F.done + 2) : -1, to = last > 0 ? Math.min(k, last) : k,
          wide = Math.max(4, Math.min(6, s * 2));
        if (to > A.k0) {
          line('#f3f1ea', wide + 3, F.f.slice(A.k0, to + 1).map(f => [MX(f[X]), MZ(f[Z])]));
          for (let j = A.k0; j < to;) {
            const c = A.trend[j]; let e = j + 1;
            while (e < to && A.trend[e] === c) e++;
            line(this.plain ? this.col[0] : c > 0 ? GAIN : c < 0 ? LOSS : EVEN, c || this.plain ? wide : wide - 2, F.f.slice(j, e + 1).map(f => [MX(f[X]), MZ(f[Z])]));
            j = e;
          }
        }
      /* the course */
      line(INK, 2, [C.pin, C.boat].map(p => [MX(p[0]), MZ(p[1])]));
      if (C.own) { const f = C.legs[C.legs.length - 1]; line(INK, 2, [f.a, f.b].map(p => [MX(p[0]), MZ(p[1])]), [4, 4]); }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      for (const f of C.floats) {
        const r = f.small ? 4 : 9; g.fillStyle = f.small ? INK : '#a8431f'; g.beginPath();
        g.arc(MX(f.p[0]), MZ(f.p[1]), r, 0, 7); g.fill();
        if (f.id) { g.fillStyle = '#fff'; g.font = `700 12px ${FONT}`; g.fillText(f.id, MX(f.p[0]), MZ(f.p[1]) + .5); }
      }
      g.fillStyle = INK; g.fillRect(MX(C.boat[0]) - 3, MZ(C.boat[1]) - 6, 6, 12);
      /* key moments, numbered as in the list */
      const pins = [];
      if (!this.plain)
        A.moments.forEach((m, n) => {
          const j = Math.min(m.k + 8, F.f.length - 1);
          if (j > k + 8 && this.sel !== m) return;
          let x = MX(F.f[j][X]) + 17, y = MZ(F.f[j][Z]) - 10;
          for (let t = 0; t < 12 && pins.some(p => hyp(p[0] - x, p[1] - y) < 22); t++) y += 11;
          x = clamp(x, 13, w - 13); pins.push([x, y]); line(INK, 1, [[MX(F.f[j][X]), MZ(F.f[j][Z])], [x, y]]);
          g.fillStyle = '#f3f1ea'; g.beginPath(); g.arc(x, y, this.sel === m ? 14 : 11.5, 0, 7); g.fill();
          g.fillStyle = m.v < 0 ? GAIN : LOSS; g.beginPath(); g.arc(x, y, this.sel === m ? 12 : 9.5, 0, 7); g.fill();
          g.fillStyle = '#fff'; g.font = `700 13px ${FONT}`; g.fillText(n + 1, x, y + .5);
        });
      /* the boats, each with its name */
      const big = this.close_ ? s * 2.3 : 9, tags = []; [...R.boats.keys()].reverse().forEach(n => {
        const b = R.boats[n], p = this.spot(b), x = MX(p.x), y = MZ(p.z);
        if (b.gone && !b.done) return;
        const z = Math.max(n ? 8 : 10, big); g.save(); g.translate(x, y); g.rotate(p.h); g.fillStyle = this.col[n];
        g.strokeStyle = '#f3f1ea'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -z);
        g.bezierCurveTo(z * .5, -z * .4, z * .5, z * .3, z * .36, z * .85); g.lineTo(-z * .36, z * .85);
        g.bezierCurveTo(-z * .5, z * .3, -z * .5, -z * .4, 0, -z); g.stroke(); g.fill();
        if (this.close_) {
          const a = Math.abs(p.f[TWA]), o = -Math.sign(p.f[TWA]) * -clamp((a - 30 * D) * .62, .08, 1.45); g.strokeStyle = '#fff';
          g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, -z * .4);
          g.lineTo(Math.sin(o) * z * 1.15, -z * .4 + Math.cos(o) * z * 1.15); g.stroke();
        }
        g.restore();
        if (this.plain) return;
        g.font = `600 13px ${FONT}`; const t = this.names[n], tw = g.measureText(t).width; let tx = x + z + 5, ty = y;
        if (tx + tw > w - 4) tx = x - z - 5 - tw;
        for (let u = 0; u < 8 && tags.some(a => Math.abs(a[1] - ty) < 15 && tx < a[0] + a[2] + 4 && a[0] < tx + tw + 4); u++) ty += 15;
        tags.push([tx, ty, tw]); g.textAlign = 'left'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(243,241,234,.92)';
        g.strokeText(t, tx, ty); g.fillStyle = INK; g.fillText(t, tx, ty); g.textAlign = 'center';
      });
      /* wind of the moment */
      if (this.plain) return;
      const n = Math.round(R.shift[k] / D), text = tr`Wind ${Math.round(R.kn)} kn` + (n > 0 ? ', ' + tr`${n}° right` : n < 0 ? ', ' + tr`${-n}° left` : '');
      g.font = `600 14px ${FONT}`;
      const rows = [text, this.rung].filter(Boolean), tw = Math.max(...rows.map(t => g.measureText(t).width));
      g.fillStyle = 'rgba(243,241,234,.92)'; g.beginPath(); g.roundRect(8, 8, tw + 46, 12 + rows.length * 18, 5);
      g.fill();
      g.save(); g.translate(25, 14 + rows.length * 9 - 8 + 8); g.rotate(R.dir(k) + Math.PI); g.fillStyle = INK; g.beginPath();
      g.moveTo(0, -11); g.lineTo(6, 1); g.lineTo(1.6, 0); g.lineTo(1.6, 11); g.lineTo(-1.6, 11); g.lineTo(-1.6, 0);
      g.lineTo(-6, 1); g.fill(); g.restore(); g.fillStyle = INK; g.textAlign = 'left';
      rows.forEach((t, i) => g.fillText(t, 44, 23.5 + i * 18));
    },
    chart() {
      const q = this.game.ctx('rgap');
      if (!q) return;
      const [g, w, h] = q, { R, A } = this, N = R.t.length, k0 = A.k0, small = w < 560, left = 34, right = small ? 12 : 78, top = 20, bottom = 20,
        W = w - left - right, H = h - top - bottom;
      this.area = { x: left, w: W };
      if (N - k0 < 3) return;
      const live = R.boats.map((q, i) => i).filter(i => !(R.boats[i].gone && !R.boats[i].done)), most = Math.max(10, ...live.map(i => {
        const a = [...A.gap[i].slice(k0)].sort((x, y) => x - y);
        return a[Math.floor(a.length * .985)];
      })), st = [5, 10, 15, 30, 60, 120, 300].find(v => most / v <= 4) || 600, Y = v => top + clamp(v / (most * 1.04), 0, 1.03) * H, TX = k => left + (k - k0) / (N - 1 - k0) * W;
      g.font = `500 12px ${FONT}`; g.textBaseline = 'middle'; g.lineWidth = 1;
      for (let v = 0; v <= most; v += st) {
        g.strokeStyle = 'rgba(16,45,56,.14)'; g.beginPath(); g.moveTo(left, Y(v)); g.lineTo(left + W, Y(v)); g.stroke();
        g.fillStyle = DIM; g.textAlign = 'right'; g.fillText(v, left - 7, Y(v));
      }
      g.textAlign = 'center'; let last = -99;
      A.rounds.forEach(r => {
        const t = r.at[0];
        if (t === undefined || t === null || r.i < 0) return;
        const x = TX(k0 + (t - R.t[k0]) / STEP); g.strokeStyle = 'rgba(16,45,56,.3)'; g.beginPath(); g.moveTo(x, top);
        g.lineTo(x, top + H); g.stroke();
        const s = R.C.legs[r.i], n = s.k === 'finish' ? tr`Finish` : s.id, tw = g.measureText(n).width;
        const at = Math.min(x, w - tw / 2 - 2);
        if (at - last > tw / 2 + 12) { g.fillStyle = DIM; g.fillText(n, at, top + H + 11); last = at + tw / 2; }
      });
      g.lineJoin = 'round';
      for (const i of [...live].reverse()) {
        const G = A.gap[i]; g.strokeStyle = this.col[i]; g.lineWidth = i ? 2 : 3;
        g.globalAlpha = !i || i === this.ref ? 1 : .55; g.beginPath();
        for (let k = k0; k < N; k++) {
          const a = Math.max(k0, k - 2), b = Math.min(N - 1, k + 2); let s = 0;
          for (let j = a; j <= b; j++) s += G[j];
          const v = Y(s / (b - a + 1)); k > k0 ? g.lineTo(TX(k), v) : g.moveTo(TX(k), v);
        }
        g.stroke(); g.globalAlpha = 1;
      }
      if (!small) {
        const ends = live.map(i => [Y(A.gap[i][N - 1]), i]).sort((a, b) => a[0] - b[0]); let y = -99;
        for (const e of ends) { e[2] = Math.max(e[0], y + 15); y = e[2]; }
        const over = y - (top + H + 4);
        if (over > 0) for (const e of ends) e[2] -= over;
        g.textAlign = 'left';
        for (const [y0, i, y1] of ends) {
          g.strokeStyle = this.col[i]; g.lineWidth = 2; g.beginPath(); g.moveTo(left + W + 1, y0); g.lineTo(left + W + 9, y1);
          g.stroke(); g.fillStyle = INK; g.font = `${i ? 500 : 700} 13px ${FONT}`; let n = this.names[i];
          while (n.length > 2 && g.measureText(n).width > right - 14) n = n.slice(0, -2) + '…';
          g.fillText(n, left + W + 12, y1);
        }
      }
      A.moments.forEach((m, n) => {
        const x = TX(Math.min(m.k + 8, N - 1)); g.fillStyle = m.v < 0 ? GAIN : LOSS; g.beginPath(); g.arc(x, 9, 8, 0, 7);
        g.fill(); g.strokeStyle = '#f3f1ea'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#fff';
        g.textAlign = 'center'; g.font = `700 11px ${FONT}`; g.fillText(n + 1, x, 9.5);
      });
      const x = TX(this.k); g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(x, top - 2); g.lineTo(x, top + H);
      g.stroke(); g.fillStyle = INK; g.beginPath(); g.arc(x, top + H, 6, 0, 7); g.fill();
      for (const i of live) {
        g.fillStyle = this.col[i]; g.strokeStyle = '#f3f1ea'; g.lineWidth = 2; g.beginPath();
        g.arc(x, Y(A.gap[i][Math.round(this.k)]), 4.5, 0, 7); g.fill(); g.stroke();
      }
      if (this.hover) {                                            // one readout for every boat at this time
        const k = Math.round(this.hover[0]), hx = TX(k), rows = live.map(i => [A.gap[i][k], i]).sort((a, b) => a[0] - b[0]), bw = 128,
          bh = 24 + rows.length * 16, bx = hx + 12 + bw > w ? hx - 12 - bw : hx + 12, by = Math.max(2, Math.min(h - bh - 2, top));
        g.strokeStyle = 'rgba(16,45,56,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(hx, top); g.lineTo(hx, top + H);
        g.stroke(); g.fillStyle = '#fff'; g.strokeStyle = 'rgba(16,45,56,.25)'; g.beginPath();
        g.roundRect(bx, by, bw, bh, 4); g.fill(); g.stroke();
        g.textAlign = 'left'; g.font = `500 12px ${FONT}`; g.fillStyle = DIM;
        g.fillText(mmss(Math.max(0, R.t[k])), bx + 8, by + 11);
        rows.forEach(([v, i], n) => {
          const y = by + 27 + n * 16; g.strokeStyle = this.col[i]; g.lineWidth = 3; g.beginPath(); g.moveTo(bx + 8, y);
          g.lineTo(bx + 18, y); g.stroke(); g.fillStyle = INK; g.font = `700 12px ${FONT}`;
          g.fillText(v < .05 ? '0' : '+' + sec(v), bx + 23, y); g.font = `500 12px ${FONT}`; g.fillStyle = DIM;
          let s = this.names[i];
          while (s.length > 2 && g.measureText(s).width > 62) s = s.slice(0, -2) + '…';
          g.fillText(s, bx + 60, y);
        });
      }
    }
  };
  window.Track = Track; window.Replay = Page;
})();
