/* Everything you hear, made on the spot from noise and tones, so there is nothing to download.
 * Sound has a main volume and four parts, each with its own: wind and water, the boat, signals of a race, and life around the club.
 * A browser lets a page make sound only after the first click, tap or key: if sound is on, it starts with that. */
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rnd = (a, b) => a + Math.random() * (b - a);
  const PARTS = [
    ['all', tr`All sounds`], ['wind', tr`Wind and water`], ['boat', tr`Ropes, sail and hull`], ['race', tr`Horn and countdown`], ['shore', tr`Club, shop and gulls`]
  ];
  /** Tones of a compressed-air horn: two trumpets a little out of tune, a third apart. */
  const HORN = [311, 313.5, 392, 394.5];

  class Sound {
    constructor() { this.on = false; this.want = false; this.vol = {}; this.t = {}; }
    /** How loud a part is set, 0 to 100. */
    level(k) { const v = this.vol[k]; return Number.isFinite(v) ? clamp(v, 0, 100) : k === 'all' ? 80 : 70; }
    setLevel(k, v) { this.vol[k] = clamp(Math.round(v), 0, 100); if (this.ac) this.mix(); }
    /** An ear hears loudness roughly as the square of the slider. 70 is as it was mixed. */
    mix() {
      for (const [k] of PARTS)
        this.bus[k].gain.setTargetAtTime(k === 'all' ? Math.pow(this.level(k) / 80, 2) : Math.pow(this.level(k) / 70, 2), this.ac.currentTime, .05);
    }

    /** Called from a click, a tap or a key. */
    start() {
      this.want = true; if (!this.ac) { try { this.build(); } catch (e) { this.want = false; return; } } this.on = true; this.awake();
    }
    stop() { this.want = this.on = false; if (this.ac) this.ac.suspend(); }
    /** On again after the last visit: with the first touch or key, because the browser wants one. */
    later() {
      this.want = true;
      const K = ['pointerup', 'keydown', 'touchend'], f = () => {
        for (const k of K) removeEventListener(k, f, true);
        if (this.want && !this.on) { this.start(); this.heard?.(); }
      };
      for (const k of K) addEventListener(k, f, true);
    }
    /** Silent while the page is out of sight. */
    awake() { if (!this.ac) return; if (this.on && !document.hidden) this.ac.resume?.(); else this.ac.suspend?.(); }

    build() {
      const ac = new (window.AudioContext || window.webkitAudioContext)(); this.ac = ac;
      const press = ac.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; press.connect(ac.destination);
      this.bus = {}; for (const [k] of PARTS) { const g = this.bus[k] = ac.createGain(); g.gain.value = 0; g.connect(k === 'all' ? press : this.bus.all); }
      const n = ac.sampleRate * 4, buf = this.noise = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const loop = (part, type, f, q) => {
        const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), p = this.pan();
        s.buffer = buf; s.loop = true; s.playbackRate.value = rnd(.92, 1.08); b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0;
        s.connect(b).connect(g); if (p) g.connect(p).connect(this.bus[part]); else g.connect(this.bus[part]); s.start(0, Math.random() * 3); return { b, g, p };
      };
      this.wind = loop('wind', 'bandpass', 420, .7); this.whistle = loop('wind', 'bandpass', 900, 9); this.water = loop('wind', 'lowpass', 700, .3);
      this.hiss = loop('wind', 'bandpass', 1900, .5); this.lap = loop('wind', 'bandpass', 330, 2.2); this.flutter = loop('boat', 'bandpass', 190, .8);
      this.rope = loop('boat', 'bandpass', 1500, 1.2); this.near = loop('wind', 'lowpass', 900, .3); this.mix();
    }
    pan() { return this.ac.createStereoPanner ? this.ac.createStereoPanner() : null; }

    /* ---------- single sounds ---------- */
    /** The way out for a sound of its own: the part it belongs to, and where it comes from (-1 left to 1 right). */
    out(part = 'shore', side = 0) {
      const b = this.bus[part];
      if (!side) return b;
      const p = this.pan();
      if (!p) return b;
      p.pan.value = clamp(side, -1, 1); p.connect(b);
      return p;
    }
    shape(q, t, g, len, rise = .004) {
      q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(g, t + rise);
      q.gain.exponentialRampToValueAtTime(g * .012, t + Math.max(rise + .01, len * .85));
      q.gain.linearRampToValueAtTime(0, t + Math.max(rise + .02, len));
    }
    /** A tone that dies away. to: slides to this pitch. */
    tone(part, f, g, len, { type = 'sine', at = 0, to, rise, side } = {}) {
      if (!this.on) return;
      const A = this.ac, o = A.createOscillator(), q = A.createGain(), t = A.currentTime + at; o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
      this.shape(q, t, g, len, rise); o.connect(q).connect(this.out(part, side)); o.start(t); o.stop(t + len + .02);
    }
    /** A short piece of noise through a filter. */
    puff(part, type, f, Q, g, len, { at = 0, to, rise, side } = {}) {
      if (!this.on) return;
      const A = this.ac, s = A.createBufferSource(), b = A.createBiquadFilter(), q = A.createGain(), t = A.currentTime + at;
      s.buffer = this.noise; b.type = type; b.Q.value = Q; b.frequency.setValueAtTime(f, t);
      if (to) b.frequency.exponentialRampToValueAtTime(to, t + len);
      this.shape(q, t, g, len, rise); s.connect(b).connect(q).connect(this.out(part, side)); s.start(t, Math.random() * 3); s.stop(t + len + .02);
    }
    /** Coins on the counter. */
    till() {
      for (const [f, g, at, len] of [[1900, .07, 0, .5], [2850, .04, .02, .4], [2300, .07, .13, .7], [3460, .035, .14, .5]])
        this.tone('shore', f, g, len, { at, rise: .003 });
    }

    /** The horn of the race office. far: metres away, because sound needs three seconds for a kilometre. Sailors go by the flag for that reason. */
    horn(len = .7, far = 0, side = 0, at = 0) {
      if (!this.on) return;
      const A = this.ac, t = A.currentTime + at + Math.min(far, 900) / 340, g = A.createGain(), b = A.createBiquadFilter(), v = .15 / (1 + far / 90);
      b.type = 'lowpass'; b.frequency.value = 3400 / (1 + far / 260); b.Q.value = .5; g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + .045); g.gain.setValueAtTime(v, t + len - .05);
      g.gain.exponentialRampToValueAtTime(v * .12, t + len + .10);
      g.gain.exponentialRampToValueAtTime(1e-4, t + len + .9);      // the end hangs over the water for a moment
      for (const f of HORN) {
        const o = A.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .955, t);
        o.frequency.exponentialRampToValueAtTime(f, t + .06); o.connect(b); o.start(t); o.stop(t + len + 1);
      }
      b.connect(g).connect(this.out('race', side));
    }
    /** The sailor's watch counts down. */
    beep(last) { this.tone('race', last ? 3136 : 2637, .035, last ? .28 : .07, { type: 'square', rise: .002 }); }

    splash(g = 1, side = 0) {
      this.puff('boat', 'lowpass', 1500, .4, .50 * g, .9, { to: 260, rise: .02, side });
      this.puff('boat', 'bandpass', 2300, .5, .16 * g, 1.3, { at: .05, rise: .12, side });
    }
    slap(g) {
      this.puff('boat', 'lowpass', rnd(420, 700), 1.4, .55 * g, .26, { to: 160, rise: .006 });
      this.puff('boat', 'bandpass', 2000, .5, .07 * g, .5, { at: .03, rise: .05 });
    }
    thud(g) {
      this.tone('boat', 104, .30 * g, .24, { to: 58 }); this.puff('boat', 'lowpass', 620, 1, .8 * g, .12);
      this.puff('boat', 'bandpass', 2100, 3, .25 * g, .07, { at: .012 });
    }
    knock(g, side = 0) { this.tone('boat', 138, .32 * g, .26, { to: 88, side }); this.puff('boat', 'bandpass', 640, 2, 1.1 * g, .13, { side }); }
    /** One tooth of the ratchet in the mainsheet block. */
    tooth(g) { this.puff('boat', 'bandpass', rnd(2500, 3300), 5, .30 * g, .018, { rise: .001 }); }
    /** A rope let go into its cleat. */
    cleat() { this.puff('boat', 'bandpass', 1900, 4, .8, .035, { rise: .001 }); this.puff('boat', 'bandpass', 1250, 5, .7, .05, { at: .035, rise: .001 }); }
    creak(g) {
      const f = rnd(210, 330);
      for (let i = 0; i < 5; i++) this.tone('boat', f * (1 + i * .035), .020 * g, .05, { type: 'sawtooth', at: i * rnd(.028, .05), rise: .006 });
    }
    /** One beat of a flogging sail. */
    crack(g, side = 0) {
      this.puff('boat', 'bandpass', rnd(150, 260), .9, 2.0 * g, .13, { rise: .012, side });
      this.puff('boat', 'bandpass', rnd(900, 1500), .8, .34 * g, .05, { at: .01, rise: .004, side });
    }

    /** A gull somewhere above. */
    gull(g = 1, side = rnd(-1, 1)) {
      if (!this.on) return; const A = this.ac, n = 2 + Math.floor(Math.random() * 4), f0 = rnd(820, 1050); let t = A.currentTime + .05;
      const b = A.createBiquadFilter(), air = A.createBiquadFilter(), end = A.createGain(); b.type = 'bandpass';
      b.frequency.value = 2300; b.Q.value = 1.1; air.type = 'lowpass'; air.frequency.value = 4200;
      end.gain.value = .08 * g; b.connect(air).connect(end).connect(this.out('shore', side));
      for (let i = 0; i < n; i++) {
        const len = (i ? .22 : .42) * rnd(.9, 1.15), f = f0 * (1 - i * .02), o = A.createOscillator(), w = A.createOscillator(), wg = A.createGain(),
          q = A.createGain(), v = i ? .8 - i * .1 : 1;
        o.type = 'sawtooth'; o.frequency.setValueAtTime(f * .78, t);
        o.frequency.exponentialRampToValueAtTime(f * 1.42, t + len * .28);
        o.frequency.exponentialRampToValueAtTime(f * .92, t + len);
        // the rough edge in the voice
        w.frequency.value = rnd(26, 34); wg.gain.value = f * .035; w.connect(wg).connect(o.frequency);
        q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(v, t + len * .22);
        q.gain.linearRampToValueAtTime(v * .7, t + len * .7); q.gain.linearRampToValueAtTime(0, t + len);
        o.connect(q).connect(b); o.start(t); w.start(t); o.stop(t + len); w.stop(t + len); t += len + rnd(.05, .11);
      }
    }
    /** A halyard against an aluminium mast. */
    halyard(g) {
      g *= 1.8; const f = rnd(2050, 2650), side = rnd(-.8, .8); this.tone('shore', f, g, .24, { side, rise: .002 });
      this.tone('shore', f * 2.41, g * .5, .10, { side, rise: .002 });
      this.tone('shore', f * .53, g * .35, .16, { side, rise: .002 });
    }

    /* ---------- what goes on all the time ---------- */
    /** b: apparent wind, speed and how much the sail shakes. Used on the water and, with made-up values, at the club. */
    update(b, t) {
      if (!this.on) return;
      const now = this.ac.currentTime, s = (p, v, k = .08) => p.setTargetAtTime(v, now, k), u = Math.abs(b.u), W = b.aws,
        swell = .85 + .15 * Math.sin(t * .7) * Math.sin(t * .31 + 1);
      s(this.wind.g.gain, clamp(W * W * .0011, 0, .14) * swell); s(this.wind.b.frequency, 260 + W * 42);
      s(this.whistle.g.gain, clamp((W - 8) * .010, 0, .09) * swell); s(this.whistle.b.frequency, 520 + W * 48 + 60 * Math.sin(t * 1.3));
      s(this.water.g.gain, clamp(u * .035, 0, .22)); s(this.water.b.frequency, 380 + u * 260); s(this.hiss.g.gain, clamp((u - 2.6) * .018, 0, .05), .2);
      s(this.lap.g.gain, clamp(.05 - u * .008, .012, .05) * (.55 + .45 * Math.sin(t * 2.1) * Math.sin(t * 1.37 + .6)), .06);
      s(this.lap.b.frequency, 300 + 90 * Math.sin(t * 3.1), .06);
      const f = clamp(b.flap * W * .06, 0, .5); s(this.flutter.g.gain, f * .35 * Math.max(0, Math.sin(t * 34) * .7 + Math.sin(t * 21)), .012);
      if (f > .035 && (this.t.crack = (this.t.crack || 0) - (t - (this.t.last ?? t))) <= 0) {
        this.crack(clamp(f * 1.6, 0, .7)); this.t.crack = rnd(.09, .16) * (1 + 5 / Math.max(4, W));
      }
      this.t.last = t;
    }
    /** Quiet: nothing on the water is heard in this room. */
    hush() {
      this.update({ aws: 0, u: 0, flap: 0 }, 0);
      if (this.on) { for (const k of ['rope', 'near', 'lap']) this[k].g.gain.setTargetAtTime(0, this.ac.currentTime, .1); }
      this.t = {};
    }

    /** The player's boat, and who is near. m: the boat, o: { dt, others: [[boat, distance, side]], sheet: true if the player holds it }. */
    boat(m, { dt, others }) {
      if (!this.on || !(dt > 0)) { return; } const T = this.t, c = m.ctl, now = this.ac.currentTime, W = m.aws;
      /* the ropes: the ratchet clicks when the sheet comes in and holds it back when it goes out; the small lines run and then sit in their cleats */
      const was = T.ctl || c, d = k => ((c[k] || 0) - (was[k] || 0)) / dt; let run = 0;
      const sheet = T.sheet = (T.sheet || 0) + (d('sheet') - (T.sheet || 0)) * Math.min(1, dt * 12);
      if (sheet > .06) {
        T.teeth = (T.teeth || 0) + Math.min(sheet, 1.6) * 34 * dt;
        if (T.teeth > 1) { T.teeth %= 1; this.tooth(clamp(.35 + W * .05, 0, 1)); }
      } else if (sheet < -.06) run = clamp(-sheet, 0, 1.5) * .10;
      for (const k of ['vang', 'cunningham', 'outhaul', 'board']) {
        const v = Math.abs(d(k)), q = T[k] || 0; T[k] = q + (v - q) * Math.min(1, dt * 10);
        if (T[k] > .08) {
          run = Math.max(run, clamp(T[k], 0, 1) * .06); T[k + 'on'] = (T[k + 'on'] || 0) + dt;
        } else if (T[k + 'on']) { if (T[k + 'on'] > .15) k === 'board' ? this.thud(.16) : this.cleat(); T[k + 'on'] = 0; }
      }
      this.rope.g.gain.setTargetAtTime(run, now, .03);
      this.rope.b.frequency.setTargetAtTime(1100 + 1500 * Math.min(1, run * 9), now, .05);
      T.ctl = { sheet: c.sheet, vang: c.vang, cunningham: c.cunningham, outhaul: c.outhaul, board: c.board };
      /* the boom comes to a stop on the other side, the crew crosses, waves hit the bow, the rig works */
      const v = Math.abs(m.boomV || 0);
      if ((T.boomV || 0) > 1.1 && v < .35 && !m.capsized) this.thud(clamp(T.boomV * .28, .2, 1));
      T.boomV = v < .35 ? 0 : Math.max(v, (T.boomV || 0) - dt * 2);
      if (T.side && m.side !== T.side && !m.capsized) { this.thud(.14); T.step = .22; } T.side = m.side; if (T.step > 0 && (T.step -= dt) <= 0) this.thud(.10);
      T.slap = (T.slap || 0) - dt;
      if ((m.spray || 0) > (T.spray || 0) + .05 && T.slap < 0 && !m.capsized) { this.slap(clamp(m.spray * 1.6, .15, 1)); T.slap = rnd(.25, .5); }
      T.spray = (T.spray || 0) + ((m.spray || 0) - (T.spray || 0)) * Math.min(1, dt * 4);
      T.creak = (T.creak ?? 4) - dt * clamp((W - 5) * .25, 0, 1.6);
      if (T.creak < 0) { T.creak = rnd(3, 9); if (c.sheet > .6 && !m.capsized) this.creak(clamp(W * .08, .3, 1)); }
      if (!!m.capsized !== !!T.wet) { T.wet = !!m.capsized; this.splash(T.wet ? 1 : .5); }
      /* the nearest boat: her bow wave, her sail when it shakes */
      const N = others && others[0], k = N ? clamp(1 - N[1] / 26, 0, 1) : 0;
      this.near.g.gain.setTargetAtTime(k * k * clamp(Math.abs(N ? N[0].u : 0) * .05, 0, .2), now, .12);
      if (N && this.near.p) this.near.p.pan.setTargetAtTime(clamp(N[2], -1, 1), now, .1);
      if (N && k > .2 && N[0].flap > .3 && (T.other = (T.other || 0) - dt) < 0) { T.other = rnd(.14, .24); this.crack(k * .22, N[2]); }
      for (const [b, far, side] of others || []) {
        const w = (T.swims ||= new WeakMap()).get(b);
        if (w === false && b.capsized && far < 90) this.splash(.7 / (1 + far / 25), side);
        T.swims.set(b, !!b.capsized);
      }
      T.gull = (T.gull ?? rnd(8, 25)) - dt; if (T.gull < 0) { T.gull = rnd(25, 80); this.gull(rnd(.15, .5)); }
    }
  }
  Sound.PARTS = PARTS; window.Sound = Sound;
})();
