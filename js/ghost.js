/* The player's best race on each course, kept in this browser as a track, and sailed again beside them as a half see-through boat.
 * Rec writes the track down during a race. Shade is the boat: it has its own sail, sheet and sailor like every other boat, but where it is
 * and how it leans comes from the track. It touches nobody, takes nobody's wind, and is no rival. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, wrap, D } = P, KEY = 'catspaw-ghosts', MOST = 30, STEP = .5, FROM = -10;
  /** What is written down twice a second, and by how much it is multiplied to fit into two bytes. */
  const OF = [['x', 60], ['z', 60], ['heading', 1e4], ['heel', 1e4], ['boom', 1e4], ['crewY', 1e4], ['u', 2e3]], N = OF.length;

  class Rec {
    constructor(b) { this.b = b; this.f = []; this.next = FROM; this.marks = []; }
    /** t: race time. leg: how many legs are done. */
    step(t, leg) {
      if (leg > this.marks.length) this.marks.push(Math.round(t * 10) / 10);
      if (t < this.next || this.f.length > 3600 * N) return; this.next += STEP;
      for (const [k, by] of OF) this.f.push(clamp(Math.round((k === 'heading' ? wrap(this.b[k]) : this.b[k]) * by), -32767, 32767));
    }
  }

  /* ---------- kept in the browser ---------- */
  const text = f => {
    const a = new Uint8Array(Int16Array.from(f).buffer); let s = '';
    for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192));
    return btoa(s);
  };
  const numbers = s => {
    const b = atob(s), a = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return new Int16Array(a.buffer, 0, a.length >> 1);
  };
  let all = null;
  const load = () => {
    if (!all) {
      try { all = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { all = {}; }
      if (typeof all !== 'object' || Array.isArray(all)) all = {};
    }
    return all;
  };
  function store() {
    const old = Object.entries(all).sort((a, b) => b[1].d - a[1].d);
    for (let n = Math.min(MOST, old.length); n >= 0; n = n > 4 ? n - 4 : n - 1) {      // a full browser: the oldest go first
      try { all = Object.fromEntries(old.slice(0, n)); localStorage.setItem(KEY, JSON.stringify(all)); return; } catch (e) { /* try with fewer */ }
    }
  }
  const good = q => q && typeof q === 'object' && q.t > 0 && typeof q.f === 'string' && q.f.length > 40 && ['4', '6', '7'].includes(q.c);
  /** key: as for best times (game.bestKey), or that of a race of the week. now: only a race sailed since the wind can build and the water can flow (v). */
  const get = (key, now) => { const q = load()[key]; return good(q) && (q.v || !now) ? q : null; };
  /** Keeps this race if it was faster than the one that is there. how: what it was sailed with, for startRace. */
  function keep(key, rec, t, rig, how) {
    const was = get(key); if (was && was.t <= t || rec.f.length < 20 * N) return false; load();
    all[key] = {
      t: Math.round(t * 10) / 10, d: Date.now(), c: rig, kn: how.kn, seed: how.seed, l: how.level, b: how.boats, m: rec.marks,
      ...(how.plain ? {} : { v: 2 }), f: text(rec.f)
    };
    store();
    return true;
  }
  const clear = () => { all = {}; try { localStorage.removeItem(KEY); } catch (e) { /* storage is optional */ } };

  /* ---------- the boat ---------- */
  class Shade {
    /** q: from get(). wind: the one of this race, which is the same as then. */
    constructor(q, wind) {
      this.q = q; this.f = numbers(q.f); this.n = Math.floor(this.f.length / N); this.b = new P.Boat({ rig: q.c });
      this.b.ctl.autoSheet = this.b.ctl.autoHike = true; this.b.settle(wind.from); this.set(FROM);
    }
    at(i, k) { return this.f[clamp(i, 0, this.n - 1) * N + k] / OF[k][1]; }
    /** Puts the boat where it was at race time t; places in between follow a smooth curve. */
    set(t) {
      const s = clamp((t - FROM) / STEP, 0, this.n - 1), i = Math.floor(s), u = s - i, b = this.b;
      OF.forEach(([name], k) => {
        const p1 = this.at(i, k), turn = v => name === 'heading' ? p1 + wrap(v - p1) : v, p0 = turn(this.at(i - 1, k)), p2 = turn(this.at(i + 1, k)),
          p3 = turn(this.at(i + 2, k));
        const smooth = k < 3;
        b[name] = smooth ? p1 + .5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0))) : p1 + (p2 - p1) * u;
      });
    }
    /** t: race time. The boat sails by itself, so that sail and sailor move as they should, and is then put back on its track. */
    step(h, t, wind, sea) {
      this.over = t > this.q.t + 6; if (this.over) return; const b = this.b, g = P.rigGuide(wind.now * P.KN, b.twa, b.rig); for (const k in g) b.ctl[k] = g[k];
      b.capsized = 0; b.step(h, wind, sea); this.set(t);
    }
    /** Seconds the player is ahead of it after leg i; negative when behind. */
    gap(i, t) { const m = this.q.m[i]; return m === undefined ? null : Math.round((m - t) * 10) / 10; }
  }

  window.Ghost = { Rec, Shade, get, keep, clear, STEP, FROM };
})();
