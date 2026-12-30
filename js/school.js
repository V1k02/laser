/* Training: every level explains one skill, shows it being sailed, then hands over the boat.
 * The demonstration is a virtual player: it uses the same tiller, ropes and body weight as you do, on the same physics.
 */
(function () {
  'use strict';
  const P = window.Phys, { D, KN, clamp, wrap, smooth } = P, abs = Math.abs, sign = Math.sign;
  const byHand = key => window.TOUCH_UI || Keys.none(key);            // no key for it: name the button instead
  const pct = x => Math.round(x * 100) + '%', by = (v, a, b) => v <= a ? 3 : v <= b ? 2 : 1, over = (v, a, b) => v >= a ? 3 : v >= b ? 2 : 1;
  const inTime = (a, b) => r => [by(r.t, a, b), tr`Done in ${Math.round(r.t)} seconds.`];
  const turned = (kind, a, b) => r => {
    const k = r.mans.filter(m => m.kind === kind).slice(-2), v = k.reduce((s, m) => s + m.kept, 0) / (k.length || 1);
    return [
      over(v, a, b),
      kind === 'tack'
        ? tr`You kept ${pct(Math.min(v, 1))} of your speed through each tack.`
        : tr`You kept ${pct(Math.min(v, 1))} of your speed through each gybe.`
    ];
  };
  const upwind = r => r.A > 37 && r.A < 57 && r.kn > .75 * r.target;

  /* ---------- the other boats: same physics, sailing a part ---------- */
  /* Rules: Racing Rules of Sailing 2025-2028. A part steers o.want (degrees off the wind) and may ask for o.pace, m/s, so that the boats meet whatever the player's speed is. */
  const near = (o, r) => Math.hypot(o.b.x - r.b.x, o.b.z - r.b.z);
  /** On a collision course until close by, then steady: she stays level with the player, seen across the wind. */
  function rung(o, r) { if (near(o, r) > 24 && !o.off) o.pace = clamp(r.b.sog + .16 * (o.b.z - r.b.z), 1, 2.9); else o.off = true; }
  /** On port: goes behind the player in good time. */
  function ducks(o, r) {
    const [f, u] = r.see(o.b, r.b);
    if (!o.duck) {
      rung(o, r);
      if (near(o, r) < 27) o.duck = true;
    } else if (!o.passed) {
      const b = r.b, t = clamp(near(o, r) / 3.6, 0, 6), x = b.x + Math.sin(b.cog) * b.sog * t - Math.sin(b.heading) * 5.5,
        z = b.z - Math.cos(b.cog) * b.sog * t + Math.cos(b.heading) * 5.5;
      o.want = clamp(wrap(Math.atan2(x - o.b.x, -(z - o.b.z)) - o.b.windFrom) / D, 46, 120);
      if (o.b.x > b.x + 1.5 && near(o, r) > 4) { o.passed = true; o.want = 46; }
    }
  }
  /** Sails level with the player to leeward, comes up slowly, holds it, goes back down. o.luff runs from 0 to 1. */
  function luffs(o, r, h) {
    const [f] = r.see(r.b, o.b); o.pace = clamp(r.b.sog + .35 * f, 1.2, 3.6); o.luff = o.luff || 0;
    if (r.i > 0 && !r.idle) {
      o.T = (o.T || 0) + h;
      o.want = o.T < 9 ? -95 + 39 * smooth(1, 9, o.T) : o.T < 13 ? -56 : Math.max(-95, -56 - 5 * (o.T - 13));
      o.luff = Math.min(1, o.T / 13);
    }
  }
  function plods(o, r) { o.pace = Math.min(2.4, .73 * r.target / KN); }
  /** To the buoy, round it close, away upwind. */
  function rounds(o, r) {
    const b = o.b, d = Math.hypot(b.x, b.z);
    if (d < 12.6 || Math.hypot(r.b.x, r.b.z) < 12.6) o.zone = true;
    const to = (x, z) => wrap(Math.atan2(x - b.x, -(z - b.z)) - b.windFrom) / D; o.leg = o.leg || 0;
    if (!o.leg && b.z > -3) o.leg = 1;
    if (o.leg === 1 && b.z > 1.5) o.leg = 2;
    if (o.leg === 2 && b.x > -1) o.leg = 3;
    o.want = [clamp(Math.abs(to(-4.6, -1)), 120, 179), 110, 62, 46][o.leg];
    o.pace = o.leg ? undefined : { 4: 2.4, 6: 2.5, 7: 2.7 }[r.b.rig.id];
  }
  /** Close-hauled for the end of the line, over it just after the gun. */
  function starts(o, r) {
    const c = r.clock ?? -18, d = Math.hypot(o.b.x - 32, o.b.z + 1), t = Math.max(.6, 1.2 - c);
    if (c < 1 && o.b.z > -1) o.pace = clamp(d / t, .5, 2.7); else o.pace = undefined;
    o.want = o.b.z > 0 ? clamp(wrap(Math.atan2(32 - o.b.x, 1 + o.b.z) - o.b.windFrom) / D, -56, -43) : -46;
  }
  /** Keeps her shadow on the player until the player does something about it. */
  function covers(o, r) {
    if (o.out || r.i > 0 && !r.idle && (abs(r.A - abs(o.q.a)) > 13 || sign(r.b.twa) === sign(o.q.a))) {
      o.out = true; o.pace = undefined; o.want = abs(o.q.a) > 90 && near(o, r) < 18 ? sign(o.q.a) * 179 : o.q.a;
      return;
    } /* she is behind, so she keeps clear */
    const S = P.shadow(o.b), up = Math.abs(o.q.a) < 90 ? 12 : 13.5, x = r.b.x - S.dx * up, z = r.b.z - S.dz * up, sh = Math.sin(o.b.heading),
      ch = Math.cos(o.b.heading), f = (x - o.b.x) * sh - (z - o.b.z) * ch, s = (x - o.b.x) * ch + (z - o.b.z) * sh;
    o.pace = clamp(r.b.sog + .5 * f, .8, 3.4); o.want = o.q.a + clamp(s * 4, -9, 9);
  }
  /** Comes on port and tacks close ahead, a little to windward of the player's bow. */
  function leebows(o, r) {
    const [f, u] = r.see(o.b, r.b);
    if (!o.tack) {
      if (r.b.x - o.b.x > 15) o.pace = clamp(r.b.sog + .22 * (o.b.z - r.b.z + 5.5), 1, 3);
      if (r.b.x - o.b.x < 13) { o.tack = true; o.want = -46; o.pace = undefined; }
      return;
    }
    if (!o.done && o.b.twa > 34 * D && Math.abs(o.b.r) < .3) o.done = true;
    if (o.done && r.i < 1) {
      o.pace = clamp(r.b.sog + .5 * (6.5 - f), .8, 3.3); o.want = -46 + clamp((u - 1.5) * -3, -7, 7);
    } else if (o.done) o.pace = undefined;
  }
  /** Close-hauled away from the scene. */
  function leaves(o) { o.want = o.q.a; }
  /** Overtakes to windward, keeping her distance. */
  function passes(o, r) { o.want = 46; o.pace = 2.9; }
  /** Always on the tack the wind is against. */
  function headed(o, r) { const L = wrap(o.b.windFrom - r.g.wind.from) / D; if (abs(L) > 1.5) o.want = L > 0 ? 46 : -46; }
  /** One long board to the wrong side, then a tack for the buoy. */
  function corner(o, r) {
    const p = r.L.marks[0], to = wrap(Math.atan2(p[0] - o.b.x, -(p[1] - o.b.z)) - o.b.windFrom) / D * r.k;
    if (to > 49) o.home = true;
    o.want = r.k * (o.home ? clamp(to, 45, 120) : -46);
  }
  const lifted = r => r.A > 60
    ? tr`Turn toward the wind`
    : r.lift > 1
      ? tr`Lifted ${Math.round(r.lift)}°. Stay on this tack`
      : r.lift < -3 ? tr`Headed ${Math.round(-r.lift)}°. Tack now` : tr`Watch the wind. It is swinging back`;
  /** How far the player is ahead of the other boat, straight into the wind. */
  const ahead = (r, a, b, up) => {
    const m = r.lead(up);
    return [
      over(m, a, b),
      m >= 1
        ? tr`You were ${num(m, 0)} m ahead of the other boat, measured straight into the wind.`
        : tr`The other boat was ahead this time. Choose your side sooner.`
    ];
  };
  /** Out to one side, back at the right moment, to the buoy. */
  const board = (t, tip, x) => [
    { t, ok: r => r.k * r.b.x > x, tip: r => r.A > 60 ? tr`Turn toward the wind` : tip(r) },
    {
      t: tr`Tack when you can point at the buoy`, mark: 0, fresh: true, ok: r => r.count('tack') > 0 && r.s === r.k,
      tip: r => r.turning
        ? tr`Keep turning until the sail fills, then let go`
        : r.fetch() > 46 ? tr`The buoy is square to your side. Tack now` : tr`Not yet. Hold on until the buoy is square to your side`
    },
    {
      t: tr`Reach the buoy`, mark: 0, ok: r => r.dist(0) < 9,
      tip: r => abs(r.to(0)) < 43
        ? tr`You can’t quite reach it. Two short tacks will do it`
        : abs(r.bearing(0)) > 25 ? tr`Point at the buoy` : tr`You are pointing at it. Hold this course`
    }
  ];
  /** Waits on the starting line beside the player, sail flapping, and goes with seven seconds left. */
  function queues(o, r) {
    const b = o.b, c = b.ctl, go = r.clock > -7.2;
    if (go) {
      o.want = r.clock < -3 ? -55 : -46;
      o.pace = r.clock < 0 ? clamp(b.z / Math.max(.8, .4 - r.clock) * 1.45, .5, 2.4) : Math.min(2.2, .8 * r.target / KN);
      return;
    }
    c.autoSheet = false; c.sheet = 0; o.want = -56; o.pace = clamp((b.z - o.q.at[1]) * .4, .02, .6);
  }
  /** Started well and has right of way over everybody who comes back. */
  function goes(o, r) { o.want = -46; o.pace = r.clock < 0 ? clamp(o.b.z / Math.max(.4, .5 - r.clock) * 1.4, .8, 2.4) : Math.min(2.4, .85 * r.target / KN); }
  /** Rounds the other buoy of the gate, the one further down the wind. */
  function gates(o, r) {
    const b = o.b, k = r.k, [x, z] = r.L.marks[k > 0 ? 0 : 1], to = (px, pz) => wrap(Math.atan2(px - b.x, -(pz - b.z)) - b.windFrom) / D; o.leg = o.leg || 0;
    if (!o.leg && b.z > z - .5) o.leg = 1; if (o.leg === 1 && abs(b.x) > abs(x) + 1.2) o.leg = 2; if (o.leg === 2 && b.z < z - 1) o.leg = 3;
    o.want = o.leg ? -k * [0, 100, 62, 46][o.leg] : to(x + 3.4 * k, z + 1); if (!o.leg && abs(o.want) > 172) o.want = sign(o.q.a) * 172;
    o.pace = o.leg ? undefined : clamp(r.i < 2 ? r.b.sog + .3 * (r.b.z - b.z) : 2.4, 1.6, 3);
  }
  /** Points at the buoy all the time, is carried down by the current, and has to tack for it in the end. */
  function aims(o, r) {
    const [x, z] = r.L.marks[0], b = o.b, to = wrap(Math.atan2(x - b.x, -(z - b.z)) - b.windFrom) / D; if (Math.hypot(x - b.x, z - b.z) < 6) o.low = 3;
    if (!o.low && to < 43) o.low = 1;
    if (o.low === 1 && to < -42) o.low = 2;
    if (o.low !== 3) o.want = o.low === 1 ? 46 : o.low ? clamp(to, -120, -46) : clamp(to, 46, 120);
  }
  /** Close to windward on the same tack: tacks when the player calls for room. */
  function gives(o, r, h) {
    if (r.asked === undefined) {
      const [f, u] = r.see(o.b, r.b); o.want = r.k * (46 + clamp((u - 4.8) * 4, -6, 5));
      o.pace = clamp(r.b.sog - .5 * (f + 1.5), .8, 3);
      return;
    }
    o.T = (o.T || 0) + h; o.pace = undefined; if (o.T > .7) { o.want = -r.k * 46; if (r.gaveAt === undefined && sign(o.b.twa) === r.k) r.gaveAt = r.t; }
  }
  /** On starboard, on a course that would hit the player. */
  function crosses(o, r) { if (r.asked === undefined) rung(o, r); else o.pace = undefined; o.want = o.q.a; }
  function runs(o, r) { const v = Math.min(2.6, .8 * r.target / KN); o.cap = v * (1 - 1.5 * o.b.dirty); o.pace = Math.min(o.cap, 3); }

  class Traffic {
    constructor(run, q, i, rig, from) {
      this.run = run; this.q = q; this.i = i; this.name = ['Tern', 'Dunlin', 'Plover'][i];
      this.b = new P.Boat({ x: q.at[0], z: q.at[1], heading: wrap(from + q.a * D), rig }); this.b.settle(from);
      this.b.windFrom = from; this.b.u = this.b.sog = q.u; this.b.cog = this.b.heading;
      this.b.twa = wrap(from - this.b.heading); this.b.awa = this.b.twa * .7; this.want = q.a;
    }
    get A() { return abs(this.b.twa) / D; }
    act(h, wind) {
      const b = this.b, c = b.ctl, R = this.run; b.tug = b.past > 36;
      Object.assign(c, P.rigGuide(wind.mean * KN, b.twa, b.rig)); c.autoSheet = true;
      if (b.capsized) { if (b.capsized > 3) b.rightUp(); return; }
      this.q.act(this, R, h); const to = b.windFrom + this.want * D; b.assist = abs(b.twa) < 42 * D && sign(b.twa) !== -sign(this.want) ? 1 : 0; P.helm(b, to);
      if (this.pace !== undefined) b.u += clamp(this.pace - b.u, -.7 * h, .5 * h);
    }
  }

  /** Drawn on the water in training only: a boat's wind shadow, and the zone around a buoy. */
  class Water {
    constructor(scene) {
      const T = window.THREE,
        mat = o => new T.MeshBasicMaterial({
          transparent: true, depthWrite: false, side: T.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -5,
          polygonOffsetUnits: -300, ...o
        }),
        N = this.N = 22, M = this.M = 8;
      this.g = new T.Group(); scene.add(this.g);
      const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = 64; c.height = 128; const I = q.createImageData(64, 128);
      for (let y = 0; y < 128; y++)
        for (let x = 0; x < 64; x++) {
          const u = (x / 63 - .5) * 3.4, d = y / 127, k = (y * 64 + x) * 4;
          I.data.set([214, 40, 24, 255 * .62 * Math.exp(-u * u) * smooth(0, .07, d) * Math.pow(1 - d, .6)], k);
        }
      q.putImageData(I, 0, 0);
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.flipY = false; tex.premultiplyAlpha = false;
      const grid = (n, m) => {
        const g = new T.BufferGeometry(), uv = [], ix = [];
        for (let i = 0; i <= n; i++)
          for (let j = 0; j <= m; j++) {
            uv.push(j / m, i / n);
            if (i < n && j < m) { const a = i * (m + 1) + j; ix.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); }
          }
        g.setAttribute('position', new T.BufferAttribute(new Float32Array((n + 1) * (m + 1) * 3), 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
        return g;
      };
      this.lines = [0x0b5f9e, 0xffffff].map(color => {
        const m = new T.Mesh(grid(40, 1), mat({ color, opacity: .85 })); m.frustumCulled = false; m.renderOrder = 3;
        this.g.add(m);
        return m;
      });
      this.shade = new T.Mesh(grid(N, M), mat({ map: tex }));
      this.ring = new T.Mesh(grid(72, 1), mat({ color: 0xffffff, opacity: .8 }));
      for (const m of [this.shade, this.ring]) { m.frustumCulled = false; m.renderOrder = 3; this.g.add(m); }
    }
    /** from: the boat whose shadow to show. zone: [x, z, radius]. rungs: lines square to the wind, { up: where it comes from, at: two points } */
    update(from, zone, sea, rungs) {
      this.lines.forEach((m, n) => {
        m.visible = !!rungs;
        if (!rungs) return;
        const [px, pz] = rungs.at[n], sx = Math.cos(rungs.up), sz = Math.sin(rungs.up), p = m.geometry.attributes.position;
        let k = 0;
        for (let i = 0; i <= 40; i++)
          for (const w of [-.11, .11]) {
            const c = (i / 40 - .5) * 110, x = px + sx * c + sz * w, z = pz + sz * c - sx * w;
            p.setXYZ(k++, x, sea.height(x, z) + .1, z);
          }
        p.needsUpdate = true;
      });
      this.shade.visible = !!from && !from.capsized; this.ring.visible = !!zone;
      if (this.shade.visible) {
        const S = P.shadow(from), p = this.shade.geometry.attributes.position; let k = 0;
        for (let i = 0; i <= this.N; i++) {
          const d = S.len * i / this.N, w = S.half(d) * 1.7;
          for (let j = 0; j <= this.M; j++) {
            const c = (j / this.M * 2 - 1) * w, x = from.x + S.dx * d + S.dz * c, z = from.z + S.dz * d - S.dx * c;
            p.setXYZ(k++, x, sea.height(x, z) + .1, z);
          }
        }
        p.needsUpdate = true;
      }
      if (zone) {
        const p = this.ring.geometry.attributes.position; let k = 0;
        for (let i = 0; i <= 72; i++)
          for (const r of [zone[2] - .16, zone[2] + .16]) {
            const a = i / 72 * Math.PI * 2, x = zone[0] + Math.sin(a) * r, z = zone[1] + Math.cos(a) * r;
            p.setXYZ(k++, x, sea.height(x, z) + .1, z);
          }
        p.needsUpdate = true;
      }
    }
  }

  const LEVELS = [
    { group: tr`First steps`, id: 'find-the-wind', name: tr`Find the wind`, line: tr`The no-go zone and sailing close-hauled`, kn: 9, a: -90,
      why: tr`No boat can sail straight into the wind. Inside about 40° either side of it the sail only flaps: that is the no-go zone. The closest course that still works is called close-hauled.`,
      steps: [
        tr`Start across the wind, on a beam reach.`, tr`Turn slowly toward the wind.`,
        tr`When the front edge of the sail shakes, you are too close.`,
        tr`Turn away a few degrees until it fills again. That is close-hauled.`
      ],
      goals: [
        { t: tr`Turn toward the wind until the sail shakes`, ok: r => r.A < 36, tip: r => tr`The red zone on the dial is the no-go zone` },
        {
          t: tr`Turn away until the sail fills, then hold that course`, hold: 5, ok: r => r.A > 37 && r.A < 57 && r.kn > .6 * r.target,
          tip: r => r.A <= 37
            ? tr`Too close. Turn away from the wind`
            : r.A >= 57 ? tr`Too far off. Turn toward the wind` : tr`That is close-hauled. Keep it there`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-90, 3.5); d.step(1); yield* d.sail(-68, 2.5, .5); yield* d.sail(-48, 2.5, .5);
        yield* d.sail(-31, r => r.A < 34, .6); d.step(2); yield* d.sail(-31, 1.6); d.step(3);
        yield* d.sail(-49, r => r.done > 1, 1, 24); yield* d.sail(-47, 1.5);
      }, score: inTime(45, 75) },

    { group: tr`First steps`, id: 'stop-and-go', name: tr`Stop and go`, line: tr`Lying-to: the way to stop anywhere`, kn: 9, a: -60, manual: ['sheet'],
      why: tr`A dinghy has no brake. To stop, point it on a close reach and let the sheet go. The sail flaps, the power is gone and you drift quietly. Pull the sheet in and you are off again. This is called lying-to.`,
      steps: [
        tr`Sail a close reach: the wind about 60° off the bow.`, tr`Let the sheet right out. The sail flaps and the boat slows.`,
        tr`Keep the bow where it is. Turning into the wind would leave you stuck.`,
        tr`Pull the sheet in until the sail fills, and go.`
      ],
      goals: [
        {
          t: tr`Let the sheet right out and stop`, hold: 2, ok: r => r.kn < 1.1 && r.A > 38 && r.A < 88,
          tip: r => r.A < 42
            ? tr`Turn away from the wind a little`
            : r.A > 80 ? tr`Turn toward the wind, back to a close reach` : r.c.sheet > .2 ? tr`Sheet right out` : tr`Now wait. Keep the bow steady`
        },
        {
          t: tr`Sheet in and get going again`, ok: r => r.kn > 3 && r.A < 95,
          tip: r => r.A < 42 ? tr`Turn away from the wind a little` : tr`Pull in until the sail stops flapping`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-60, 3); d.step(1); d.set('sheet', 0); yield* d.sail(-60, 4); d.step(2);
        yield* d.sail(-60, r => r.done > 0); yield* d.sail(-60, 1.5); d.step(3); d.trim();
        yield* d.sail(-60, r => r.kn > 3.4, 1, 14);
      }, score: inTime(35, 60) },

    { group: tr`First steps`, id: 'trim-the-sail', name: tr`Trim the sail`, line: tr`When in doubt, let it out`, kn: 10, a: -90, manual: ['sheet'], ctl: { sheet: .95 },
      why: tr`A sail pulled in too far looks full but is stalled, and the boat only leans and drags. Let it out until the front edge just shakes, then pull in until it just stops. Every time you change course, trim again.`,
      steps: [
        tr`The sheet is in too tight here. The boat is slow.`, tr`Ease until the front edge of the sail begins to shake.`,
        tr`Pull in slowly until the shaking just stops.`, tr`Turn away from the wind and the sail needs easing again.`
      ],
      goals: [
        { t: tr`Ease the sheet until the sail starts to shake`, ok: r => r.b.flap > .22 && r.A > 65, tip: r => tr`Let the sheet out` },
        {
          t: tr`Pull in until it just stops shaking`, hold: 3, ok: r => r.trimmed && r.A > 65,
          tip: r => r.off > 0 ? tr`A little too tight. Ease` : tr`Still shaking. Pull in`
        },
        {
          t: tr`Turn away to a broad reach and trim again`, hold: 4, ok: r => r.trimmed && r.A > 115 && r.A < 155,
          tip: r => r.A <= 115
            ? tr`Turn away from the wind`
            : r.A >= 155
              ? tr`Too far. Turn back toward the wind a little`
              : r.off > .1 ? tr`Ease the sheet` : r.off < -.1 ? tr`Pull in a little` : tr`Nicely trimmed`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-90, 3); d.step(1); d.set('sheet', 0, .22); yield* d.sail(-90, r => r.done > 0, 1, 9);
        yield* d.sail(-90, 1); d.step(2); d.trim(.2); yield* d.sail(-90, r => r.done > 1, 1, 9); d.step(3); d.trim();
        yield* d.sail(-132, r => r.done > 2, .5, 16);
      }, score: inTime(40, 75) },

    { group: tr`First steps`, id: 'sail-downwind', name: tr`Sail downwind`, line: tr`Boom out, daggerboard up`, kn: 10, a: -95, manual: ['sheet', 'board'],
      why: tr`On a run the wind comes from behind and simply pushes. The boom goes right out so the sail catches as much as it can. The daggerboard is no longer needed to stop you sliding sideways, so lift it part way: less drag, and the boat trips over it less.`,
      steps: [
        tr`Turn away from the wind until it is almost behind you.`, tr`Ease the sheet as you turn, until the boom is right out.`,
        tr`Lift the daggerboard about half way.`, tr`Stay a little off dead downwind so the boom cannot swing across by surprise.`
      ],
      goals: [
        { t: tr`Turn onto a run`, ok: r => r.A > 150, tip: r => tr`Turn away from the wind and ease the sheet` },
        { t: tr`Boom right out`, ok: r => r.c.sheet < .3, tip: r => tr`Let the sheet out` },
        {
          t: tr`Lift the daggerboard half way`, ok: r => r.c.board < .62,
          tip: r => byHand('board-') ? tr`Press Board, then slide it up` : tr`Hold ${Keys.of('board-')}, or press Daggerboard and slide it up`
        },
        {
          t: tr`Hold the run`, hold: 7, ok: r => r.A > 146 && r.A < 176 && !r.past && r.c.sheet < .36,
          tip: r => r.A >= 176 || r.past ? tr`Too straight. The boom could swing across` : r.A <= 146 ? tr`Turn away from the wind` : tr`Steady`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-95, 2); d.trim(.45); d.step(1); yield* d.sail(-163, r => r.A > 152, .5); d.set('sheet', .14);
        yield* d.sail(-163, 2.5); d.step(2); d.set('board', .45, .3); yield* d.sail(-163, 3); d.step(3);
        yield* d.sail(-163, 8);
      }, score: inTime(40, 70) },

    { group: tr`Turning`, id: 'tack', name: tr`Tack#turn`, line: tr`Turn the bow through the wind`, kn: 10, a: -46,
      why: tr`To get upwind you zigzag, and a tack is the corner of the zigzag. The bow swings through the no-go zone and the sail fills on the other side. For a few seconds there is no power, so the boat has to coast through on its speed.`,
      steps: [
        tr`Sail close-hauled with good speed. A slow boat stops half way.`,
        tr`Check the water is clear, then luff up gently and keep turning. The sheet stays in until the sail flaps.`,
        tr`The sail flaps and the boat rolls over. When the boom comes across, duck and cross to the new side, facing forward.`,
        tr`Come out a few degrees low with the sheet eased a little. Hike the boat flat, sheet in and head up as the speed returns.`
      ],
      goals: [
        { t: tr`Sail close-hauled at good speed`, hold: 2, ok: upwind, tip: r => r.A >= 57 ? tr`Turn toward the wind` : tr`Build speed` },
        {
          t: tr`Tack: turn through the wind to the other side`, ok: r => r.count('tack') > 0,
          tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : tr`Hold the turn toward the wind`
        },
        {
          t: tr`Get your speed back, then tack again`, ok: r => r.count('tack') > 1,
          tip: r => r.kn < .75 * r.target ? tr`Build speed first` : tr`Now tack back`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-46, r => r.done > 0, 1, 8); yield* d.sail(-46, 1); d.step(1); yield* d.turn(1, r => r.A < 8);
        d.step(2); yield* d.turn(1, r => r.s < 0 && r.A > 20); d.step(3); yield* d.settle(); yield* d.sail(46, 3);
        d.step(1); yield* d.turn(-1, r => r.A < 8); d.step(2); yield* d.turn(-1, r => r.s > 0 && r.A > 20); d.step(3);
        yield* d.settle(); yield* d.sail(-46, 2);
      }, score: turned('tack', .62, .5) },

    { group: tr`Turning`, id: 'gybe', name: tr`Gybe#turn`, line: tr`Turn the stern through the wind`, kn: 9, a: -140,
      why: tr`Downwind you change sides by turning the stern through the wind. The sail is powered the whole time, so the boom crosses fast. Go in with speed: the faster you sail downwind, the less wind is left in the sail. Keep the boat flat.`,
      steps: [
        tr`Turn away onto a broad reach and get up to speed.`, tr`Check behind you, then keep turning away from the wind, smoothly.`,
        tr`The boom flies across. Duck, and cross to the new side.`,
        tr`Straighten up straight away. Turning on too far is what tips boats in.`
      ],
      goals: [
        {
          t: tr`Get up to speed on a broad reach`, hold: 2, ok: r => r.A > 125 && r.kn > .75 * r.target,
          tip: r => r.A <= 125 ? tr`Turn away from the wind` : tr`Build speed`
        },
        {
          t: tr`Gybe: turn away until the boom crosses`, ok: r => r.count('gybe') > 0,
          tip: r => r.flipped
            ? tr`Boom across. Let go and straighten up`
            : r.past ? tr`Not gybed yet. Keep turning until the boom comes across` : tr`Keep turning away from the wind`
        },
        {
          t: tr`Gybe back the other way`, ok: r => r.count('gybe') > 1,
          tip: r => r.past
            ? tr`Not gybed yet. Keep turning until the boom comes across`
            : r.kn < .7 * r.target ? tr`Build speed first` : tr`Turn away from the wind again`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-145, r => r.done > 0, 1, 9); yield* d.sail(-150, 1); d.step(1);
        yield* d.turn(-1, r => r.s < 0, .75); d.step(2); yield* d.turn(-1, r => r.flipped, .6, 3); d.step(3);
        yield* d.settle(); yield* d.sail(150, 4); d.step(1); yield* d.turn(1, r => r.s > 0, .75); d.step(2);
        yield* d.turn(1, r => r.flipped, .6, 3); d.step(3); yield* d.settle(); yield* d.sail(-150, 2);
      }, score: turned('gybe', .78, .62) },

    { group: tr`Turning`, id: 'get-out-of-irons', name: tr`Get out of irons`, line: tr`Stuck facing the wind? Sail backwards`, kn: 9, a: 3, u: 0, stuck: true, body: 'push', ctl: { sheet: .2 },
      why: tr`A tack that runs out of speed leaves you in irons: stopped, pointing at the wind, with a rudder that does nothing. So give it some water flow, backwards. Push the boom out against the wind and the boat slides astern. In reverse the rudder works the other way round.`,
      steps: [
        tr`You are stopped, head to wind. Turning does nothing.`,
        tr`Push the boom out by hand and hold it. The boat starts to move backwards.`,
        tr`Now steer, and the bow goes the other way: boom out to the right, steer left, and the bow swings right.`,
        tr`When the bow is well off the wind, let the boom go, straighten up and sail off.`
      ],
      goals: [
        {
          t: tr`Push the boom out and slide backwards`, ok: r => r.b.push && r.b.u < -.45,
          tip: r => byHand('roll') ? tr`Hold the button to push the boom out` : tr`Hold ${Keys.of('roll')} to push the boom out`
        },
        {
          t: tr`Keep the boom out and back the bow off the wind`, ok: r => r.A > 42,
          tip: r => !r.b.push
            ? tr`Keep holding the boom out`
            : r.c.tiller * r.b.push > -.3
              ? r.b.push > 0 ? tr`Steer left. The bow will swing right` : tr`Steer right. The bow will swing left`
              : tr`That is it. Going backwards, the rudder works in reverse`
        },
        {
          t: tr`Let the boom go and sail away`, ok: r => !r.b.push && r.kn > 2.4 && r.b.u > 0,
          tip: r => r.b.push ? tr`Let go of the boom` : r.A < 45 ? tr`Turn away from the wind` : tr`Straighten up and wait for speed`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.turn(0, 2.5); d.step(1); d.body(true); yield* d.turn(0, r => r.done > 0, 0, 6); d.step(2);
        yield* d.turn(-1, r => r.A > 48, .9, 12); d.step(3); d.body(false); yield* d.sail(65, r => r.done > 2, .7, 12);
        yield* d.sail(65, 2);
      }, score: inTime(24, 45) },

    { group: tr`Turning`, id: 'right-a-capsize', name: tr`Right a capsize`, line: tr`Everybody swims sooner or later`, kn: 10, a: -80, over: true, manual: ['sheet', 'vang', 'board'], ctl: { sheet: .8, vang: .6, board: .35 },
      why: tr`First rule: stay with the boat. Free the ropes before you pull it up, or the sail fills at once and throws you straight back in. The daggerboard is your lever, so it has to be all the way out. Do not wait too long: if nobody leans on the board, the mast sinks and the boat turns upside down. You can still right it, standing on the edge of the deck, but it takes more than twice as long.`,
      steps: [
        tr`Let the mainsheet run free.`, tr`Let the vang off, so the boom can swing.`,
        tr`Push the daggerboard all the way down. It is what you stand on.`,
        tr`Climb on the board, lean back and hold the edge of the deck. Boats like this swing toward the wind as they come up.`,
        tr`Slide back in, sort yourself out, then sheet in and go.`
      ],
      goals: [
        { t: tr`Let the mainsheet out`, ok: r => r.c.sheet < .25, tip: r => tr`Sheet out first` },
        {
          t: tr`Let the vang off`, ok: r => r.c.vang < .3,
          tip: r => byHand('vang-') ? tr`Press Vang, then slide it up` : tr`Hold ${Keys.of('vang-')}, or press Vang and slide it up`
        },
        {
          t: tr`Daggerboard all the way down`, ok: r => r.c.board > .9,
          tip: r => byHand('board+') ? tr`Press Board, then slide it down` : tr`Hold ${Keys.of('board+')}, or press Daggerboard and slide it down`
        },
        {
          t: tr`Climb on the daggerboard and right the boat`, ok: r => !r.b.capsized,
          tip: r => r.b.righting ? tr`Lean back. Here it comes` : byHand('up') ? tr`Press the red button` : tr`Press ${Keys.of('up')}`
        },
        {
          t: tr`Sheet in and sail away`, ok: r => r.kn > 2.4 && !r.b.capsized,
          tip: r => r.A < 45 ? tr`Turn away from the wind` : tr`Pull the sheet in until the sail fills`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.wait(1.2); d.set('sheet', .05); yield* d.wait(1.8); d.step(1); d.set('vang', .15); yield* d.wait(2);
        d.step(2); d.set('board', 1); yield* d.wait(2); d.step(3); d.right(); yield* d.wait(r => r.done > 3, 7);
        d.step(4); d.trim(.3); yield* d.sail(-75, r => r.done > 4, .8, 14); yield* d.sail(-75, 1.5);
      }, score: inTime(38, 70) },

    { group: tr`Turning`, id: 'leave-and-land', name: tr`Leave the beach and land`, line: tr`Out of the shallows and safely back`, kn: 8, a: -64, at: [-6, 9], beach: true, manual: ['sheet', 'board'], ctl: { sheet: 0, board: .12 }, u: 0,
      marks: [[-46, 2]], span: 72, mid: [-21, 3],
      why: tr`Close to the beach the water is too shallow for the daggerboard, and without it the boat slips sideways. So you leave with it partly up and push it down as soon as there is enough water. Coming back, the last metres decide: come slowly and stop with the bow into the wind, because then the sail has no power. The wind blows along the shore here, which is the easiest. If it blows straight onto the beach, stop further out, take the mainsheet off the boom, and drift in with the sail flapping in front of the boat.`,
      steps: [tr`You stand in knee-deep water and hold the bow into the wind. The rudder is on and the sheet is loose.`, tr`Climb in, turn away a little, sheet in and sail off across the wind.`, tr`It is deep enough. Push the daggerboard right down.`,
        tr`Tack behind the buoy and sail back toward the beach.`, tr`Ease the sheet so that you come in slowly. Daggerboard up before it touches the bottom.`, tr`Turn into the wind and let the boat stop. Step out on the side of the shore and hold the bow.`],
      lost: r => r.stuck > 5 ? tr`The boat sits on the sand. Press Restart` : '',
      goals: [{
        t: tr`Sail out of the shallow water`, ok: r => r.deep > 1.02,
        tip: r => r.A < 50
          ? tr`Turn away from the wind a little`
          : r.A > 125 ? tr`Turn toward the wind` : r.c.sheet < .3 ? tr`Sheet in and sail off across the wind` : tr`Good. On to deeper water`
      },
        {
          t: tr`Daggerboard down`, ok: r => r.c.board > .9,
          tip: r => byHand('board+') ? tr`Deep enough. Press Board, then slide it down` : tr`Deep enough. Hold ${Keys.of('board+')}`
        },
        {
          t: tr`Sail out past the buoy`, mark: 0, ok: r => r.b.x < -43,
          tip: r => r.A > 110 ? tr`Turn toward the wind` : r.off < -.3 ? tr`Sheet in` : tr`Good. Keep going`
        },
        {
          t: tr`Tack and come back slowly`, ok: r => r.deep < 1.15 && r.b.x > -30,
          tip: r => r.s > 0
            ? tr`Tack, and sail back across the wind`
            : r.b.x < -27
              ? tr`Good. Straight at the beach`
              : r.c.board > .35
                ? byHand('board-') ? tr`Press Board, then slide it up` : tr`Hold ${Keys.of('board-')}`
                : r.kn > 3 ? tr`Ease the sheet and come in slowly` : tr`Good. Slowly on`
        },
        {
          t: tr`Stop in knee-deep water, bow into the wind`, hold: .8, ok: r => r.deep > .12 && r.deep < .95 && r.A < 52 && r.kn < 1.1,
          tip: r => r.A >= 52
            ? tr`Now turn into the wind`
            : r.kn > 1.1 ? tr`Let the sheet out and let the boat stop` : r.deep >= .95 ? tr`Still too deep to stand here. A little closer` : tr`Hold it there`
        }],
      *demo(d) {
        d.step(0); yield* d.wait(1.6); d.step(1); d.set('sheet', .62, .5); yield* d.sail(-84, r => r.done > 0, 1, 20);
        d.step(2); d.set('board', 1, .8); d.trim(.6); yield* d.sail(-90, r => r.b.x < -44, 1, 26);
        d.step(3); yield* d.turn(1, r => r.sgn > 0 && r.A > 60, .75, 9); yield* d.settle(); d.trim(.6);
        const in_ = r => clamp(r.to([-9.5, 12]), 62, 112); yield* d.sail(in_, r => r.b.x > -29, 1, 26);
        d.step(4); d.set('board', .15, .5); d.set('sheet', .3, .35); yield* d.sail(in_, r => r.done > 3, 1, 24);
        d.set('sheet', .2, .5); yield* d.sail(in_, r => r.deep < .95, 1, 12); d.step(5); d.set('sheet', 0, .4);
        yield* d.turn(-1, r => r.A < 24, .8, 6); yield* d.sail(4, r => r.done > 4, .9, 12); yield* d.sail(2, 1.5, .8);
      },
      score: r => {
        const slow = r.inKn < 3.4, n = (slow ? 0 : 1) + (r.scraped > .4 ? 1 : 0) + (r.bump > 1.6 ? 1 : 0);
        return [
          Math.max(1, 3 - n),
          tr`You came into the shallows at ${num(r.inKn, 1)} knots.` + (r.scraped > .4
            ? ' ' + tr`The daggerboard touched the bottom.`
            : r.bump > 1.6 ? ' ' + tr`The hull hit the sand.` : '')
        ];
      } },

    { group: tr`Around the buoys`, id: 'beat-to-a-buoy', name: tr`Beat to a buoy`, line: tr`Zigzag upwind and pick your last tack`, kn: 11, a: -46, at: [0, 0], marks: [[0, -72]], span: 110, mid: [0, -35],
      why: tr`A buoy straight upwind can only be reached by zigzagging. Every tack costs a little, so use few of them. The one that matters most is the last: tack when the buoy is square off your shoulder, just past 90° to the side, and you will reach it.`,
      steps: [
        tr`Sail close-hauled. The buoy is off to one side.`, tr`Keep going until the buoy is a little more than 90° to your side.`,
        tr`Tack. Now you point at it, or just above it.`, tr`If you still can’t reach it, do not pinch. Tack twice more instead.`
      ],
      goals: [{ t: tr`Tack upwind and reach the buoy`, mark: 0, ok: r => r.dist(0) < 9, tip: r => {
        const g = abs(r.bearing(0));
        return r.A > 60
          ? tr`Turn back up to close-hauled`
          : g > 92
            ? tr`The buoy is square to your side. Tack now`
            : g > 25 ? tr`Keep going. Tack when the buoy is just past 90° to the side` : tr`You are pointing at it. Hold this course`;
      } }],
      *demo(d) {
        d.step(0); yield* d.sail(-46, 3.5); d.step(1); yield* d.sail(-46, r => abs(r.bearing(0)) > 98, 1, 60); d.step(2);
        yield* d.turn(1, r => r.s < 0 && r.A > 20); yield* d.settle(); d.step(3);
        yield* d.sail(r => Math.max(44, r.to(0)), r => r.done > 0, 1, 60);
      }, score: inTime(62, 95) },

    { group: tr`Around the buoys`, id: 'round-the-windward-buoy', name: tr`Round the windward buoy`, line: tr`From a beat to a run, buoy on your left`, kn: 10, a: -46, at: [27, 14.5], marks: [[0, 0]], span: 70, mid: [0, 4], manual: ['sheet', 'board'], lost: r => !r.i && r.b.x < -8 ? tr`You went past below the buoy. Press Restart and aim higher` : '',
      why: tr`At the top of the course you turn from close-hauled to a run. The boat only wants to turn away from the wind when it is flat and the sail is eased. If it heels with the sheet in tight, it fights you and heads back up.`,
      steps: [
        tr`Aim one boat length to the side of the buoy. Never pinch at it.`,
        tr`As the buoy comes level, ease the sheet and keep the boat flat.`, tr`Turn away smoothly, easing all the way round.`,
        tr`Once you are running, lift the daggerboard half way.`
      ],
      goals: [
        {
          t: tr`Pass above the buoy, leaving it on your left`, mark: 0, ok: r => r.passed(0, 'above'),
          tip: r => r.A > 60 ? tr`Turn back up toward the wind` : tr`Aim just to the right of the buoy`
        },
        {
          t: tr`Ease the sheet and turn away around it`, mark: 0, ok: r => r.A > 135 && r.b.x < 0,
          tip: r => r.c.sheet > .5 ? tr`Ease the sheet as you turn` : tr`Keep turning away from the wind`
        },
        {
          t: tr`Run past it with the boom out and the daggerboard half up`, ok: r => r.b.z > 8 && r.c.board < .65 && r.c.sheet < .45,
          tip: r => r.c.sheet >= .45 ? tr`Ease the sheet` : r.c.board >= .65 ? tr`Lift the daggerboard half way` : tr`Keep running`
        }
      ],
      *demo(d) {
        d.step(0); d.trim(); yield* d.sail(r => Math.min(-45, r.to([3.6, -3.2])), r => r.b.x < 6 && r.b.z < 2, 1, 40);
        yield* d.sail(-46, r => r.done > 0, 1, 10); d.step(1); d.trim(.6); yield* d.sail(-90, .7, .8); d.step(2);
        yield* d.sail(-168, r => r.A > 150, .85, 9); d.step(3); d.set('board', .45, .4);
        yield* d.sail(-168, r => r.done > 2, 1, 14); yield* d.sail(-168, 1.5);
      }, score: r => {
        const n = r.near[0];
        return r.touched
          ? [1, tr`You touched the buoy. In a race that costs a One-Turn Penalty.`]
          : [by(n, 7, 11), tr`Closest point ${num(n, 1)} m from the buoy, without touching it.`];
      } },

    { group: tr`Around the buoys`, id: 'round-the-leeward-buoy', name: tr`Round the leeward buoy`, line: tr`Wide in, tight out`, kn: 10, a: 171, at: [-13, -34], marks: [[0, 0]], span: 70, mid: [0, -8], manual: ['sheet', 'board'], ctl: { board: .4, sheet: .15 }, lost: r => r.i < 3 && r.b.x > 2 && r.b.z < 0 && r.near[0] < 30
      ? tr`You cut inside the buoy. Press Restart and go wider`
      : r.i < 3 && (r.b.z > 45 || r.b.x < -60) ? tr`Too far away now. Press Restart` : '',
      why: tr`Turning tightly right at the buoy leaves you far below it when you come out. So start wide and finish close: you leave the buoy already close-hauled, right beside it, and nobody can slip in between. Get your jobs done before the turn, not in it.`,
      steps: [
        tr`Daggerboard down well before the buoy.`, tr`Come in wide, two or three boat lengths to the side.`,
        tr`Turn gradually and pull the sheet in at the same rate as you turn.`,
        tr`Pass close to the buoy as you reach close-hauled, then hike and go.`
      ],
      goals: [
        {
          t: tr`Daggerboard down before you get there`, mark: 0, ok: r => r.c.board > .9,
          tip: r => byHand('board+') ? tr`Press Board, then slide it down` : tr`Hold ${Keys.of('board+')}`
        },
        {
          t: tr`Go past wide, with the buoy on your left`, mark: 0, ok: r => r.b.z > -3 && r.b.x < -4,
          tip: r => r.b.x > -7 ? tr`Wider. Leave room to turn` : tr`Good line. Start turning as the buoy comes level`
        },
        {
          t: tr`Turn left and sheet in, out close to the buoy`, mark: 0, ok: r => r.b.x > 0 && r.b.z > 0 && r.A < 66 && r.s < 0,
          tip: r => r.off < -.2 ? tr`Turn left and pull the sheet in` : tr`Keep turning, up to close-hauled`
        },
        {
          t: tr`Hold close-hauled and leave the buoy behind`, hold: 2.5, ok: r => r.A > 36 && r.A < 66 && r.s < 0,
          tip: r => r.off < -.15 ? tr`Sheet in` : tr`Hike and go`
        }
      ],
      *demo(d) {
        d.step(0); d.set('board', 1); yield* d.sail(172, 2.5); d.step(1);
        yield* d.sail(r => r.to([-8.8, -1.5]), r => r.b.z > -4.4, 1, 30); d.step(2); d.trim(.55);
        yield* d.sail(100, r => r.b.z > 4 || r.b.x > -2.6, .7, 8); yield* d.sail(50, r => r.A < 60, .7, 12); d.step(3);
        yield* d.sail(46, r => r.done > 3, 1, 12); yield* d.sail(46, 2);
      }, score: r => {
        const e = r.exit || 20;
        return r.touched
          ? [1, tr`You touched the buoy. In a race that costs a One-Turn Penalty.`]
          : [by(e, 6.5, 10), tr`You came out ${num(e, 1)} m from the buoy. One boat length is 4.2 m.`];
      } },

    { group: tr`Around the buoys`, id: 'start-on-the-gun', name: tr`Start on the gun`, line: tr`Wait, then hit the line at full speed`, kn: 10, a: -58, at: [10, 21], line_: true, span: 95, mid: [0, 4], manual: ['sheet'], ctl: { sheet: 0 }, u: .3, count: 30,
      why: tr`You may not be over the line before the gun, and being late at full speed is no better than being early. So wait just below the line with the sail flapping, and leave yourself room to accelerate. A dinghy needs about eight seconds to get going.`,
      steps: [
        tr`Wait below the line, on a close reach with the sheet eased.`, tr`Creep forward with a little sheet if you slip too far back.`,
        tr`With about ten seconds left, sheet in and build speed.`, tr`Come up to close-hauled and cross just after the gun.`
      ],
      goals: [{
        t: tr`Cross the line just after the gun`, ok: r => r.crossed !== undefined,
        tip: r => r.clock < -11
          ? (r.b.z < 9
            ? tr`Very close to the line. Sheet right out`
            : r.b.z > 30 ? tr`Drifting back. A little sheet to creep forward` : tr`Hold here with the sail flapping`)
          : r.clock < 0
            ? (r.b.z < 4 ? tr`Careful. Not over yet` : tr`Sheet in and go`)
            : r.b.z < 0 ? tr`Over early. Go back below the line and start again` : tr`Go, go`
      }],
      *demo(d) {
        d.step(0); const pace = r => window.targetSpeed(10, 47 * D, r.b.rig) / window.targetSpeed(10, 47 * D);
        yield* d.sail(-58, r => r.clock > -22 / pace(r)); d.step(1);
        yield* d.sail(-58, r => {
          d.set('sheet', r.b.z > 24 ? .4 : 0); const v = pace(r);
          return r.clock > -r.b.z / 1.7 / v - 3.1 / v - .2;
        }   /* a smaller sail needs a longer run */);
        d.step(2); d.trim(.5); yield* d.sail(-56, 3); d.step(3); yield* d.sail(-47, r => r.done > 0, 1, 20);
        yield* d.sail(-47, 2.5);
      }, score: r => {
        if (r.early) return [1, tr`You were over early and had to restart. Crossed ${num(r.crossed, 1)} seconds after the gun.`];
        const s = Math.min(by(r.crossed, 2, 5), over(r.speed, .75, .55));
        return [s, tr`Crossed ${num(r.crossed, 1)} seconds after the gun at ${pct(Math.min(1, r.speed))} of full speed.`];
      } },

    { group: tr`Around the buoys`, id: 'hold-your-place', name: tr`Hold your place on the line`, line: tr`Stand still between two boats, then go`,
      kn: 10, a: -57, at: [9, 5.6], line_: true, span: 84, mid: [2, 4], manual: ['sheet'], ctl: { sheet: 0 }, u: .3, count: 30,
      fleet: [{ at: [1.5, 5], a: -56, u: .3, tag: tr`To leeward`, act: queues }, { at: [16, 6], a: -56, u: .3, tag: tr`To windward`, act: queues }],
      foul: tr`You touched. Keep a gap on both sides, and more of it to leeward. Press Restart`,
      why: tr`In a big fleet you have to take your place on the line early and keep it. That means almost standing still without drifting into anybody. The gap to leeward matters most: you can only build speed if there is room to turn down into it. Pushing the boat forward by waggling the rudder is against the rules.`,
      steps: [tr`Lie beside the others just below the line, with the sheet right out.`, tr`Slipping back? One short pull on the sheet, then let it out again.`, tr`Watch the gap to leeward. If it closes, turn up toward the wind until the boat slows down.`,
        tr`With eight or nine seconds left, turn down into the gap and sheet in.`, tr`Come up to close-hauled and cross just after the gun, at full speed.`],
      goals: [{ t: tr`Hold your place between the two boats`, bar: r => clamp((r.kept || 0) / 16, 0, 1), ok: r => r.clock > -9,
        tip: r => r.b.z < 2.6 ? tr`Too close to the line. Sheet right out` : r.gap(0) < 1.3 ? tr`The gap to leeward is closing. Turn up toward the wind` : r.gap(1) < 1.1 ? tr`Close to the boat to windward. Turn away a little`
          : r.inPlace ? tr`Good. Stay right here` : r.b.z > 8 ? tr`Slipping back. One short pull on the sheet` : tr`Get back between the two boats` },
      { t: tr`Cross the line just after the gun`, ok: r => r.crossed !== undefined,
        tip: r => r.b.z < 0
          ? tr`Over early. Go back below the line and start again`
          : r.clock < -5
            ? tr`Turn down into the gap and sheet in`
            : r.clock < 0 ? r.b.z < 2.5 ? tr`Careful. Not over yet` : tr`Sheet in and go` : tr`Go, go` }],
      *demo(d) {
        const wait = r => { d.set('sheet', r.b.z > 6.2 && r.kn < 1.1 ? .5 : 0, 1.6); return r.gap(0) < 1.6 ? -46 : -57; };
        d.step(0); yield* d.sail(wait, r => r.clock > -23); d.step(1); yield* d.sail(wait, r => r.clock > -16); d.step(2);
        yield* d.sail(wait, r => r.clock > -8.8);
        d.step(3); d.trim(1.2); yield* d.sail(-64, r => r.clock > -5.6);
        yield* d.sail(-54, r => { const t = r.b.z / Math.max(.6, r.b.sog * .66); d.set('sheet', t < -r.clock - .1 ? .3 : .95, 1.4); return r.clock > -1.6; });
        d.step(4); d.trim(1); yield* d.sail(-47, r => r.done > 1, 1, 12); yield* d.sail(-47, 2);
      },
      score: r => {
        if (r.early) return [1, tr`You were over early and had to restart. Crossed ${num(r.crossed, 1)} seconds after the gun.`];
        const s = Math.min(over(r.kept || 0, 13, 7), by(r.crossed, 2.5, 5));
        return [s, tr`You held your place for ${num(r.kept || 0, 0)} seconds, and crossed ${num(r.crossed, 1)} seconds after the gun.`]; } },

    { group: tr`Around the buoys`, id: 'called-back', name: tr`Called back`, line: tr`The flags at the start, and flag X`, kn: 10, a: -47, at: [12, -.6], line_: true, span: 100, mid: [0, 6], manual: ['sheet'], u: 2.1, count: 1,
      fleet: [{ at: [-1, 2.2], a: -46, u: 2, tag: tr`Started well`, act: goes }, { at: [24, 3], a: -46, u: 2, tag: tr`Started well`, act: goes }],
      foul: tr`Whoever comes back has to keep clear of the boats that started well. Press Restart`,
      why: tr`The race office talks with flags. The horn only draws your eyes to them, so if the two do not agree, the flag counts. If some part of your hull was over the line at the start, you have to go back and start again. Those who do not are scored as if they had not started.`,
      legend: [
        ['class', tr`Up 5 minutes before the start. It comes down at the start.`],
        ['P', tr`Up from 4 minutes to 1 minute before the start.`],
        ['X', tr`Up after the start, with one more sound: somebody was over too early.`]
      ],
      steps: [tr`The class flag comes down, but you are already over the line. Up goes flag X.`, tr`Let the sheet out at once, and wait until there is room to turn.`, tr`Turn away and sail right back below the line, with the whole boat.`,
        tr`Everybody is back, so the flag comes down. Turn up again and sheet in.`, tr`Cross the line close-hauled. Now you are in the race.`],
      goals: [{ t: tr`Which flag is up now?`, hold: 1, ok: r => r.clock > 1, tip: r => tr`Flag X. You were over too early. Let the sheet out` },
        {
          t: tr`Get the whole boat back below the line`, ok: r => r.b.z > 2.4,
          tip: r => r.kn > 3.4 && r.A < 70
            ? tr`Let the sheet out and slow down`
            : r.b.z < 0 && r.A < 80 ? tr`When there is room, turn away from the wind and go back` : tr`Back below the line. Keep clear of the others`
        },
        {
          t: tr`The flag is down. Start again`, ok: r => r.crossed !== undefined,
          tip: r => r.b.z < 0
            ? tr`Go back below the line and cross between the buoy and the launch`
            : r.A > 62 ? tr`Turn up toward the wind and sheet in` : tr`Go, go`
        }],
      *demo(d) {
        d.step(0); yield* d.sail(-47, r => r.clock > 1.8); d.step(1); d.set('sheet', 0, 1.6);
        yield* d.sail(-58, r => r.clock > 5); d.step(2); d.set('sheet', .3, .8);
        yield* d.sail(-138, r => r.done > 1, 1, 24); d.step(3); d.trim(.8); yield* d.sail(-60, 2.4); d.step(4);
        yield* d.sail(-47, r => r.done > 2, 1, 20); yield* d.sail(-47, 1.5);
      },
      score: r => [by(r.crossed, 24, 36), tr`You crossed again ${num(r.crossed, 0)} seconds after the gun.`] },

    { group: tr`Right of way`, id: 'port-gives-way', name: tr`Port gives way`, line: tr`Rule 10: pass behind a starboard boat`, kn: 10, a: 46, at: [0, 0], give: true,
      fleet: [{ at: [60, 0], a: -46, u: 2, tag: tr`Has right of way`, act: rung }],
      foul: tr`She had to avoid you. On port tack you keep clear of starboard. Press Restart and turn away sooner`, lost: r => r.i < 2 && r.s > 0
        ? tr`Tacking away keeps clear too. But here, pass behind her. Press Restart`
        : r.i < 2 && r.rel()[0] > 5 && r.gap() > 6 && r.b.x > r.o.b.x ? tr`You went too far ahead to practise this. Press Restart` : '',
      why: tr`Wind over the left side means you are on port tack, over the right side means starboard tack. When the two meet, port keeps clear: she must not have to change course because of you. The cheapest way is often to pass just behind her. Boats call this a duck.`,
      steps: [
        tr`Sail close-hauled on port tack and keep looking to the right, under the sail too.`,
        tr`Is she staying at the same angle and getting bigger? Then you will collide.`,
        tr`Turn away early and gently, easing the sheet. Aim just behind her stern. A late, sharp turn costs much more.`,
        tr`As her stern goes past, turn back up to close-hauled.`
      ],
      goals: [{
        t: tr`Sail on until the other boat is close`, ok: r => r.away() < 30,
        tip: r => r.A > 57 ? tr`Turn toward the wind` : tr`She is on starboard tack. You are the one who keeps clear`
      }, { t: tr`Turn away and pass behind her`, ok: r => {
        const [f, u] = r.rel();
        return f < -2 && u < 1.5;
      }, tip: r => r.A < 55
        ? tr`Turn away from the wind now, and aim behind her stern`
        : tr`Good. Keep aiming just behind her stern` }, {
          t: tr`Back up to close-hauled`, hold: 1.5, ok: r => upwind(r) && r.s < 0,
          tip: r => r.A >= 57 ? tr`Turn back toward the wind` : tr`Build speed`
        }],
      *demo(d) {
        d.step(0); yield* d.sail(46, r => r.away() < 38, 1, 40); d.step(1); yield* d.sail(46, r => r.away() < 25, 1, 20);
        d.step(2); yield* d.sail(r => clamp(r.to(r.behind(2.6)), 46, 125), r => r.done > 1, .8, 20); d.step(3);
        yield* d.sail(47, r => r.done > 2, .8, 14); yield* d.sail(47, 1.5);
      }, score: r => { const g = r.closest[0]; return [by(g, 4, 8), tr`You passed ${num(g, 1)} m from her. One boat length is 4.2 m.`]; } },

    { group: tr`Right of way`, id: 'hold-your-course', name: tr`Hold your course`, line: tr`Rules 14 and 16: having right of way has duties`, kn: 10, a: -46, at: [0, 0],
      fleet: [{ at: [-56, 0], a: 46, u: 2, tag: tr`Must keep clear`, act: ducks }, { at: [-112, 0], a: 46, u: 2, tag: tr`Must keep clear`, act: rung }],
      foul: tr`You touched. Even with right of way you must avoid contact if you can. Press Restart`, lost: r => r.i === 0 && r.wander > 1
        ? tr`You turned while she was keeping clear. Then she cannot get out of your way. Press Restart`
        : '',
      why: tr`On starboard tack you have right of way over port. In return you must be predictable: if you change course, you have to leave the other boat room to keep clear. And if it becomes clear that she is not going to, you must do what you can to avoid the crash.`,
      steps: [
        tr`You are on starboard tack. The first boat on port has to keep clear of you.`,
        tr`Call “Starboard!” early, so she knows you are there. Then hold your course.`,
        tr`The second boat is not looking. Hold on until it is clear that she will not turn.`,
        tr`Now avoid her: turn away and pass behind her stern, or tack.`,
        tr`Then carry on. She broke the rule and owes a Two-Turns Penalty.`
      ],
      goals: [
        {
          t: tr`Hold your course while the first boat keeps clear`, ok: r => r.boats[0].passed,
          tip: r => r.away(0) > 40 ? tr`Close-hauled, and steady` : tr`Steady. Do not turn. She is going behind you`
        },
        {
          t: tr`The second boat is not looking. Avoid her`,
          ok: r => r.close1 && r.gap(1) > .5 && (r.rel(1)[0] < -2.5 && r.rel(1)[1] < 1.5 || r.count('tack') > 0 && r.away(1) > r.closest[1] + 3),
          tip: r => r.away(1) > 23 ? tr`Hold your course for now` : tr`She is not turning. Turn away now and aim behind her stern`
        },
        {
          t: tr`Sail on close-hauled`, hold: 2, ok: r => r.A > 36 && r.A < 60 && r.kn > .6 * r.target,
          tip: r => r.A < 37 ? tr`Turn away from the wind until the sail fills` : r.A >= 60 ? tr`Turn toward the wind` : tr`Build speed`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-46, r => r.away(0) < 40, 1, 40); d.step(1); yield* d.sail(-46, r => r.done > 0, 1, 40);
        d.step(2); yield* d.sail(-46, r => r.away(1) < 22, 1, 60); d.step(3);
        yield* d.sail(r => clamp(r.to(r.behind(4, 1)), -125, -46), r => r.done > 1, 1, 14); d.step(4);
        yield* d.sail(-52, r => r.done > 2, .8, 20); yield* d.sail(-47, 1.5);
      }, score: r => { const g = r.closest[1]; return [over(g, .6, .3), tr`The second boat passed ${num(g, 1)} m from you.`]; } },

    { group: tr`Right of way`, id: 'windward-keeps-clear', name: tr`Windward keeps clear`, line: tr`Rule 11: side by side on the same tack`, kn: 10, a: -95, at: [0, 0], give: true,
      fleet: [{ at: [0, 9], a: -95, u: 2.6, tag: tr`Has right of way`, act: luffs }], foul: tr`Too close. The windward boat keeps clear of the leeward one. Press Restart and turn up as soon as she does`, lost: r => r.away() > 34 ? tr`Too far away now. Press Restart and stay beside her` : '',
      why: tr`Two boats on the same tack, side by side: the one nearer the wind keeps clear. The leeward boat may turn up toward the wind and push you up. That is called luffing. She has to do it in a way that leaves you room, but you have to answer at once.`,
      steps: [
        tr`You are the windward boat. She is to leeward, on the same tack.`, tr`Leave space between you, at least a boat length.`,
        tr`She turns up. Turn up with her straight away, and sheet in.`,
        tr`When she turns back down, you may follow. A boat that catches up from behind to leeward, within two boat lengths, may not luff above her proper course.`
      ],
      goals: [
        {
          t: tr`Sail beside her`, hold: 4, ok: r => abs(r.rel()[0]) < 5 && r.gap() > 2 && r.away() < 20,
          tip: r => r.gap() <= 2 ? tr`Too close. Turn toward the wind` : tr`Stay beside her. Leave a boat length`
        },
        {
          t: tr`She luffs. Turn up with her and keep clear`, bar: r => r.o.luff, ok: r => r.o.luff >= 1,
          tip: r => r.gap() < 3.2 ? tr`Too close. Turn up more` : r.A > r.o.A + 9 ? tr`Turn up with her` : tr`Good. Stay clear of her`
        },
        {
          t: tr`She turns back down. Sail on beside her`, hold: 3, ok: r => r.o.A > 82 && r.A > 72 && r.gap() > 2,
          tip: r => r.A < 72 ? tr`You can turn back down now` : tr`Steady`
        }
      ],
      *demo(d) {
        const by = (r, k = 0) => clamp(-r.o.A - k + (8.3 - r.away()) * 3.4, -100, -44); d.step(0); yield* d.sail(-95, 2);
        d.step(1); yield* d.sail(r => by(r), r => r.done > 0, 1, 20); d.step(2);
        yield* d.sail(r => by(r), r => r.done > 1, 1, 40); d.step(3); yield* d.sail(r => by(r), r => r.done > 2, 1, 25);
        yield* d.sail(r => by(r), 1.5);
      }, score: r => { const g = r.closest[0]; return [over(g, 2.5, 1.3), tr`At the closest there were ${num(g, 1)} m of water between you.`]; } },

    { group: tr`Right of way`, id: 'overtake', name: tr`Overtake#level`, line: tr`Rule 12: the boat behind keeps clear`, kn: 10, a: -95, at: [0, 0], give: true,
      fleet: [{ at: [-19, 2], a: -95, u: 1.9, tag: tr`Has right of way`, act: plods }], foul: tr`Too close. A boat that catches up from behind keeps clear. Press Restart and leave more room`,
      why: tr`The boat that catches up from behind keeps clear of the one in front. Once you are level, the windward rule takes over. Pass on the windward side with room to spare. To leeward you would sail into her wind shadow and stop there.`,
      steps: [
        tr`You are faster and coming up behind her.`, tr`Decide early, and turn up a little to pass on the windward side.`,
        tr`Stay a good boat length away. You are the windward boat now, so you still keep clear.`,
        tr`Do not turn back in front of her until you are well ahead.`
      ],
      goals: [
        {
          t: tr`Catch up without touching her`, ok: r => r.rel()[0] > -4,
          tip: r => r.dirty > .1
            ? tr`You are in her wind shadow. Turn toward the wind`
            : r.away() < 16 && abs(r.rel()[1]) < 4 ? tr`Turn toward the wind and go round her` : tr`Aim to pass on the windward side`
        },
        {
          t: tr`Pass her and get clear ahead`, ok: r => r.rel()[0] > 5.5,
          tip: r => r.dirty > .1
            ? tr`You are in her wind shadow. That is why it is slow`
            : r.gap() < 2 ? tr`Too close. Turn toward the wind` : tr`Good. Keep your distance`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-95, 2.5); d.step(1); yield* d.sail(-78, r => r.rel()[1] > 6.5, .8, 14); d.step(2);
        yield* d.sail(r => clamp(-94 + (6.5 - r.rel()[1]) * 3, -100, -75), r => r.done > 0, 1, 40);
        yield* d.sail(r => clamp(-94 + (6.5 - r.rel()[1]) * 3, -100, -75), r => r.rel()[0] > 4, 1, 40); d.step(3);
        yield* d.sail(-93, r => r.done > 1, 1, 20); yield* d.sail(-95, 2);
      }, score: inTime(50, 75) },

    { group: tr`Right of way`, id: 'tack-clear', name: tr`Tack clear of others`, line: tr`Rule 13: while tacking you have no rights`, kn: 10, a: 46, at: [0, 0], give: true,
      fleet: [{ at: [70, 0], a: -46, u: 2, tag: tr`Has right of way`, act: rung }], foul: tr`Too close. She had to avoid you before your tack was finished. Press Restart and tack sooner`, lost: r => r.i < 2 && r.gap() > 5 && r.s < 0 && r.b.x > r.o.b.x
        ? tr`You passed behind her. That is fine too, but here you should tack. Press Restart`
        : '',
      why: tr`From the moment your bow passes the wind until you are close-hauled on the new tack, you keep clear of everybody. Only then do the normal rules start again, and even then you must first give the others room to react. So tack early, not under somebody’s bow.`,
      steps: [
        tr`You are on port tack, and a starboard boat is coming.`,
        tr`Tack while she is still well away: you need four or five seconds to finish it.`,
        tr`Come out close-hauled. Now you are on the same tack, ahead of her and to leeward.`, tr`Build speed and hold your course.`
      ],
      goals: [
        {
          t: tr`Sail on until you can judge her course`, ok: r => r.away() < 44,
          tip: r => r.A > 57 ? tr`Turn toward the wind` : tr`She stays at the same angle, so you would meet`
        },
        {
          t: tr`Tack before she gets near`, ok: r => r.count('tack') > 0,
          tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : tr`Tack now`
        },
        {
          t: tr`Build speed and stay clear`, hold: 4, ok: r => r.A > 36 && r.A < 60 && r.gap() > 1 && r.s > 0,
          tip: r => r.A >= 60 ? tr`Turn toward the wind` : tr`Hold close-hauled`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(46, r => r.away() < 42, 1, 40); d.step(1); yield* d.turn(-1, r => r.s > 0 && r.A > 20);
        yield* d.settle(); d.step(2); yield* d.sail(-47, r => r.held > 1.5 || r.done > 2, 1, 10); d.step(3);
        yield* d.sail(-47, r => r.done > 2, 1, 14); yield* d.sail(-47, 1.5);
      }, score: r => { const g = r.tackGap ?? 0; return [over(g, 9, 4), tr`When your tack was finished she was ${num(g, 0)} m away.`]; } },

    { group: tr`Right of way`, id: 'room-to-tack', name: tr`Ask for room to tack`, line: tr`When you want to tack and cannot`, kn: 10, a: 46, near: 14, hail: true,
      fleet: [{ at: [-5, -2], a: 46, u: 2.2, tag: tr`In your way`, act: gives }, { at: [58, 0], a: -46, u: 2.2, tag: tr`Has right of way`, act: crosses }],
      foul: tr`Too late. You had to keep clear. Press Restart and call sooner`,
      why: tr`You are on port and meet a boat on starboard. You would like to tack, but another boat sails close beside you to windward. Then you may call “Room to tack!”. She has to give you room: she tacks as soon as she can, or answers “You tack!” and keeps clear. You may only call when you are close-hauled and really have to act soon. The shore or a moored boat counts just the same.`,
      steps: [
        tr`The boat ahead is on starboard, so you have to keep clear. The one beside you leaves you no room to tack.`,
        tr`Call “Room to tack!” early enough for her to hear you, look round and turn.`,
        tr`She tacks. Now you have to tack at once, too.`, tr`Build speed on the new tack. Nobody lost much.`
      ],
      goals: [{
        t: tr`Call “Room to tack!”`, ok: r => r.asked !== undefined,
        tip: r => r.soon > 0
          ? tr`Too soon. You may only call when you really have to act`
          : r.away(1) > 34
            ? tr`Hold your course close-hauled. She is still far off`
            : byHand('hail') ? tr`Now. Press “Room to tack!”` : tr`Now. Press ${Keys.of('hail')} to call`
      },
        {
          t: tr`Tack as soon as she turns`, ok: r => r.count('any') > 0,
          tip: r => r.gaveAt === undefined ? tr`She heard you. Wait until she turns` : tr`She is turning. Tack now`
        },
        {
          t: tr`Get back to full speed`, hold: 2, ok: r => r.A > 36 && r.A < 62 && r.kn > .75 * r.target,
          tip: r => r.A > 62 ? tr`Turn toward the wind` : tr`Build speed`
        }],
      *demo(d) {
        d.step(0); yield* d.sail(46, r => r.away(1) < 30, 1, 20); d.step(1); d.hail();
        yield* d.sail(46, r => r.gaveAt !== undefined, 1, 6); d.step(2); yield* d.turn(-1, r => r.sgn < 0, .8);
        yield* d.settle(); d.step(3); yield* d.sail(-46, r => r.done > 2, 1, 12); yield* d.sail(-46, 1);
      },
      score: r => {
        const m = r.mans[0], w = m && r.gaveAt !== undefined ? Math.max(0, m.at - r.gaveAt) : 0;
        return [by(w, 3.5, 6), tr`You tacked ${num(w, 1)} seconds after she did.`];
      } },

    { group: tr`Right of way`, id: 'room-at-the-buoy', name: tr`Room at the buoy`, line: tr`Rule 18: the inside boat gets room`, kn: 10, a: 171, at: [-21, -48], marks: [[0, 0]], zone: 12.6, span: 82, mid: [-4, -10], give: true,
      fleet: [{ at: [-13, -47], a: 173, u: 2.5, tag: tr`Inside: gets room`, act: rounds }], foul: tr`Too close. The outside boat gives the inside boat room to round. Press Restart and go wider`, lost: r => r.b.x > 2 && r.b.z < 0 && r.near[0] < 30 && r.i < 2
        ? tr`You cut inside the buoy. Press Restart and go wider`
        : r.i < 3 && (r.b.z > 48 || r.b.x < -66) ? tr`Too far away now. Press Restart` : '',
      why: tr`Around every buoy there is an imaginary circle, the zone, three boat lengths wide. Look at the moment the first boat reaches it. If you overlap, the outside boat gives the inside boat room to sail to the buoy, round it and leave it behind. If not, the boat behind gives it.`,
      steps: [
        tr`You are side by side, and she is nearer the buoy: she is the inside boat.`,
        tr`She reaches the zone overlapped with you, so she gets room, even if the overlap breaks later.`,
        tr`Do not go round outside her. Slow down, or swing wide, and let her go first.`,
        tr`Then turn in close behind her, tight round the buoy. From there you can sail where you like.`
      ],
      goals: [
        {
          t: tr`Stay outside until she reaches the zone`, mark: 0, ok: r => r.o.zone,
          tip: r => r.gap() < 1.5 ? tr`Too close. Give her more room` : tr`Drop back a little, and swing wide`
        },
        {
          t: tr`Give her room to round first`, mark: 0, ok: r => r.o.b.x > 0 && r.o.b.z > 0,
          tip: r => r.rel()[0] > -4 ? tr`Go wider, so that she gets ahead` : tr`Good. Follow her round`
        },
        {
          t: tr`Turn in close behind her`, mark: 0, ok: r => r.b.x > 0 && r.b.z > 0 && r.A < 66 && r.s < 0,
          tip: r => r.b.z < -2 ? tr`Good line. Start turning as the buoy comes level` : tr`Keep turning, up to close-hauled`
        },
        { t: tr`Hold close-hauled and leave the buoy behind`, hold: 2.5, ok: r => r.A > 36 && r.A < 66 && r.s < 0, tip: r => tr`Hike and go` }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(174, 2); yield* d.sail(-166, r => r.o.zone || r.b.z > -26, .7, 20); d.step(1);
        yield* d.sail(r => clamp(wrap(r.to([-19, -9]) * D) / D, 120, 179), r => r.o.b.z > -5, .8, 14); d.step(2);
        yield* d.sail(r => clamp(r.to([-11.5, -2.5]), 70, 178), r => r.b.z > -4.5, .8, 25); d.step(3);
        yield* d.sail(105, r => r.b.z > 1 || r.b.x > -3, .7, 8); yield* d.sail(50, r => r.A < 60, .7, 12);
        yield* d.sail(47, r => r.done > 3, 1, 12); yield* d.sail(47, 1.5);
      }, score: r => {
        const e = r.exit || 20;
        return r.touched
          ? [1, tr`You touched the buoy. In a race that costs a One-Turn Penalty.`]
          : [by(e, 8, 13), tr`You came out ${num(e, 1)} m from the buoy. One boat length is 4.2 m.`];
      } },

    { group: tr`Right of way`, id: 'no-room-at-the-start', name: tr`No room at the start`, line: tr`Do not squeeze in at the launch`, kn: 10, a: -78, at: [73, 15], line_: true, span: 100, mid: [38, 4], manual: ['sheet'], ctl: { sheet: 0 }, u: .3, count: 18, give: true,
      fleet: [{ at: [62, 32], a: -46, u: 1.6, tag: tr`Has right of way`, act: starts }], foul: tr`No room there. The leeward boat has right of way and may close the gap. Press Restart and go behind her`,
      why: tr`At a starting mark nobody gets room. If you come in high and try to slip between the launch and a boat to leeward, she may keep her course and shut you out. You are the windward boat and must keep clear. This mistake is called barging.`,
      steps: [
        tr`She is close-hauled and heading for the end of the line. The gap beside the launch will close.`,
        tr`Do not go for it. Wait with the sail eased until she has gone past.`, tr`Turn down behind her stern and build speed.`,
        tr`Come up to close-hauled and cross just behind her, clear of the launch.`
      ],
      goals: [
        {
          t: tr`Hold back until she has gone past`, ok: r => r.o.b.x < r.b.x - 2 && r.o.b.z < r.b.z,
          tip: r => r.b.x < 58 ? tr`Too near. Sheet right out and wait` : tr`Wait here with the sail flapping`
        },
        {
          t: tr`Go behind her and cross the line`, ok: r => r.crossed !== undefined,
          tip: r => r.b.z < 0
            ? tr`You are over the line outside the end. Go back below it`
            : r.off < -.2 ? tr`Sheet in and follow her` : tr`Follow her, and stay clear of the launch`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-72, r => r.clock > -14.5); d.step(1);
        yield* d.sail(-72, r => r.done > 0 && r.o.b.x < r.b.x - 5, 1, 30); d.step(2); d.trim(.6);
        yield* d.sail(r => clamp(r.to([36, 5]), -120, -46), r => r.b.x < 40, 1, 40); d.step(3);
        yield* d.sail(-47, r => r.done > 1, 1, 20); yield* d.sail(-47, 2);
      }, score: r => [by(r.crossed, 17, 26), tr`Crossed ${num(r.crossed, 1)} seconds after the gun, with clear water around you.`] },

    { group: tr`Penalties`, id: 'penalty-turn', name: tr`Penalty turn`, line: tr`One tack and one gybe, same direction`, kn: 10, a: -46,
      why: tr`Touch a buoy and you owe a One-Turn Penalty: one tack and one gybe, turning the same way all through. Break a right-of-way rule and you owe two turns. Get clear of other boats first, then spin promptly.`,
      steps: [
        tr`Sail clear, with speed on.`, tr`Tack, and keep the helm over.`, tr`Turn on down away from the wind, straight into the gybe.`,
        tr`Keep turning until you are close-hauled again.`
      ],
      goals: [
        {
          t: tr`Turn a full circle without changing direction`, bar: r => abs(r.spin) / 325,
          ok: r => abs(r.spin) > 325 && r.count('any') > 1,
          tip: r => abs(r.spin) < 30 ? tr`Pick a side and hold the turn` : tr`Keep turning the same way`
        },
        { t: tr`Back to close-hauled`, hold: 1.5, ok: r => r.A > 36 && r.A < 62, tip: r => r.A >= 62 ? tr`Turn toward the wind` : tr`Bear away a little` }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-46, 3); d.step(1); yield* d.turn(1, r => r.s < 0 && r.A > 40); d.step(2);
        yield* d.turn(1, r => r.s > 0, .85); yield* d.turn(1, r => r.A < 100, .85, 9); d.step(3);
        yield* d.sail(-48, r => r.done > 1, .9, 14); yield* d.sail(-46, 1.5);
      }, score: inTime(32, 50) },

    { group: tr`Penalties`, id: 'two-turns', name: tr`Two turns after a foul`, line: tr`Get clear, then two tacks and two gybes`, kn: 10, a: 46, at: [0, 0], give: true, turns: true, view: { zoom: 1.9, el: .3 },
      fleet: [
        { at: [-9, -8], a: -46, u: 2.1, tag: tr`You fouled her`, act: leaves },
        { at: [-8.5, .5], a: 46, u: 2.6, tag: tr`Coming past`, act: passes }
      ], foul: tr`Too close. While you do your turns you keep clear of everybody. Press Restart and get further away first`,
      why: tr`Break a rule against another boat and you owe a Two-Turns Penalty: two tacks and two gybes, all turning the same way. First you must get well clear, then turn at once. While you turn you have no rights, so you keep clear of everybody. Wait too long and the penalty no longer counts.`,
      steps: [
        tr`You were on port tack and a starboard boat had to dodge you. Now you owe two turns.`,
        tr`Another boat is coming past, so do not turn here. Bear away from her into open water.`,
        tr`Clear by three boat lengths? Turn at once. Sailing across the wind, the gybe comes first, then the tack.`,
        tr`Keep the tiller over for the second gybe and the second tack. Do not stop or turn back.`,
        tr`After the last tack the penalty is done. Close-hauled and race on.`
      ],
      goals: [
        {
          t: tr`Get well clear of the others`, hold: .4, ok: r => r.clear() > 12.6,
          tip: r => r.A < 65 ? tr`Turn away from the wind, away from her` : tr`Good. Hold this until there is room`
        },
        {
          t: tr`Two full turns, all one way`, fresh: true, bar: r => abs(r.spin) / 640, ok: r => abs(r.spin) > 585 && r.count('any') > 3,
          tip: r => abs(r.spin) < 30
            ? tr`Clear. Pick a side and hold the turn`
            : abs(r.spin) > 340 ? tr`One turn done. Keep turning the same way` : tr`Keep turning the same way`
        },
        { t: tr`Back to close-hauled`, hold: 1.5, ok: r => r.A > 36 && r.A < 62, tip: r => r.A >= 62 ? tr`Turn toward the wind` : tr`Bear away a little` }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(46, 1.2); d.step(1); yield* d.sail(92, r => r.done > 0, 1, 25); d.step(2);
        yield* d.turn(1, r => abs(r.spin) > 330, .85, 30); d.step(3); yield* d.turn(1, r => abs(r.spin) > 655, .85, 30);
        d.step(4); yield* d.sail(48, r => r.done > 2, .9, 16); yield* d.sail(46, 1.5);
      }, score: inTime(48, 75) },

    { group: tr`Penalties`, id: 'penalty-at-the-finish', name: tr`Penalty at the finish`, line: tr`Turn first, then finish from the course side`, kn: 10, a: 46, at: [-32.5, 5], line_: true, span: 80, mid: [-10, 3], turns: true,
      why: tr`You can touch a mark at the finish too, and you owe the turn before you finish. Do it straight away. Then your whole boat must be back on the course side of the line before you cross it. In a race here you have 45 seconds to put it right after crossing with a penalty. After that you are disqualified.`,
      steps: [
        tr`You have just touched the buoy at the end of the finishing line. You owe one turn.`,
        tr`Do not cross the line yet. It would not count.`, tr`One tack and one gybe, turning the same way.`,
        tr`Check that the whole boat is below the line.`, tr`Now cross it, close-hauled and at speed.`
      ],
      goals: [
        {
          t: tr`Do your turn before you finish`, bar: r => abs(r.spin) / 325, ok: r => abs(r.spin) > 325 && r.count('any') > 1,
          tip: r => abs(r.spin) < 30
            ? r.b.z < 0 ? tr`Crossing now does not count. Do your turn` : tr`Pick a side and hold the turn`
            : tr`Keep turning the same way`
        },
        { t: tr`Whole boat below the line`, ok: r => r.b.z > 2.3, tip: r => tr`Go back below the line` },
        {
          t: tr`Cross the line and finish`, ok: r => r.pz > 0 && r.b.z <= 0 && r.b.x > -37.5 && r.b.x < 39.5,
          tip: r => r.b.z < 0 ? tr`Go back below the line and cross between the buoy and the launch` : r.A > 60 ? tr`Turn toward the wind` : tr`Go, go`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(60, 1); d.step(1); yield* d.sail(80, .6); d.step(2);
        yield* d.turn(1, r => abs(r.spin) > 300, .85, 25); d.step(3);
        yield* d.sail(r => r.b.z < 3 ? 100 : 50, r => r.done > 1, 1, 14); d.step(4);
        yield* d.sail(48, r => r.done > 2, 1, 25); yield* d.sail(47, 2);
      }, score: inTime(34, 52) },

    { group: tr`Race situations`, id: 'dirty-wind', name: tr`Dirty wind`, line: tr`Tack out of a wind shadow`, kn: 8, a: -46, at: [0, 0], shade: 'them',
      fleet: [{ at: [-4.3, -11.5], a: -46, u: 1.9, tag: tr`Takes your wind`, act: covers }],
      why: tr`Every sail leaves slower, disturbed wind behind it. It reaches five to ten boat lengths, furthest in light wind, and lies opposite the wind that boat feels: to leeward and a little behind her. In 7 knots you may get only 5. The boats around you sail away while you sit in it.`,
      steps: [
        tr`A boat ahead and to windward covers you. The red patch is her wind shadow. On real water you cannot see it.`,
        tr`Notice the signs: less speed, less heel, a softer sail.`, tr`Tack at once. Every second in dirty wind costs distance.`,
        tr`Sail on in clear wind until your speed is back. In a strong wind dirty air hurts less, so there it can pay to stay.`
      ],
      goals: [
        { t: tr`Feel it: sail on in her shadow`, hold: 6, ok: r => r.dirty > .1, tip: r => tr`Watch your speed drop` },
        {
          t: tr`Tack out into clear wind`, ok: r => r.count('tack') > 0 && r.dirty < .05,
          tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : r.s < 0 ? tr`Sail on until you are out of it` : tr`Tack now`
        },
        {
          t: tr`Get your speed back in clear wind`, hold: 2, ok: r => upwind(r) && r.kn > .9 * r.target && r.dirty < .05,
          tip: r => r.A >= 57 ? tr`Turn toward the wind` : tr`Build speed`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-46, r => r.held > 2 || r.done > 0, 1, 12); d.step(1);
        yield* d.sail(-46, r => r.done > 0, 1, 14); yield* d.sail(-46, 1); d.step(2);
        yield* d.turn(1, r => r.s < 0 && r.A > 20); yield* d.settle(); d.step(3);
        yield* d.sail(46, r => r.done > 2, 1, 20); yield* d.sail(46, 1.5);
      }, score: r => [by(r.t, 32, 55), tr`In her shadow you made ${num(r.slow, 1)} knots, in clear wind ${num(r.kn, 1)}.`] },

    { group: tr`Race situations`, id: 'lee-bow', name: tr`Lee bow`, line: tr`Somebody tacks close ahead of you`, kn: 10, a: -46, at: [0, 0], shade: 'them', near: 19,
      fleet: [{ at: [-48, -5.5], a: 46, u: 2, tag: tr`Must keep clear`, act: leebows }],
      why: tr`A boat that tacks close ahead of you spoils your wind. Her sail bends the air toward its own stern, so it reaches you from further ahead: you point lower and go slower, and slide back into her wake. Just to leeward of your bow this is called a lee bow. Slightly above it, as here, part of her wind shadow hits you too. Waiting only makes it worse.`,
      steps: [
        tr`A port boat comes and tacks close ahead, slightly above you. If she finishes the tack in time, that is allowed.`,
        tr`The wind now comes from further ahead. You have to turn away, and you lose speed.`,
        tr`Tack away at once, before you fall behind her.`,
        tr`Build speed, then tack back when you are clear. Next time, wave her across or go behind her before it comes to this.`
      ],
      goals: [
        {
          t: tr`Hold your course until she has tacked`, ok: r => r.o.done && r.dirty > .05,
          tip: r => r.A > 57 ? tr`Turn toward the wind` : tr`Watch what she does`
        },
        { t: tr`Tack away from her`, ok: r => r.count('tack') > 0, tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : tr`Tack now` },
        { t: tr`Build speed and get clear`, hold: 3, ok: r => upwind(r) && r.s < 0 && r.dirty < .04, tip: r => tr`Build speed` },
        {
          t: tr`Tack back into clear wind`, ok: r => r.count('tack') > 1 && r.dirty < .04,
          tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : tr`Now tack back`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-46, r => r.o.done, 1, 40); d.step(1); yield* d.sail(r => -46, r => r.done > 0, 1, 14);
        yield* d.sail(-46, .6); d.step(2); yield* d.turn(1, r => r.s < 0 && r.A > 20); yield* d.settle(); d.step(3);
        yield* d.sail(46, r => r.done > 2, 1, 20); yield* d.turn(-1, r => r.s > 0 && r.A > 20); yield* d.settle();
        yield* d.sail(-46, r => r.done > 3, 1, 8); yield* d.sail(-46, 1);
      }, score: turned('tack', .6, .48) },

    { group: tr`Race situations`, id: 'take-their-wind', name: tr`Take their wind`, line: tr`Attack from behind on a run`, kn: 9, a: -165, at: [0, 0], shade: 'me',
      fleet: [{ at: [-4, 16.5], a: -165, u: 2, tag: tr`Has right of way`, act: runs }], foul: tr`Too close. A boat that catches up from behind keeps clear. Press Restart and leave more room`, give: true, lost: r => r.away() > 60 ? tr`Too far away now. Press Restart` : '',
      why: tr`Downwind the boats behind are the dangerous ones, because their shadow falls forward. Put yours on the boat ahead and she slows down, while you keep coming. Line it up with the wind she feels, which her flag shows, not with the true wind.`,
      steps: [
        tr`Your own shadow is the red patch in front of you.`, tr`Steer so that it covers her sail. She slows down.`,
        tr`Stay on her wind and close in.`,
        tr`About two boat lengths away, turn out to the windward side and pass with room to spare. You are the one who keeps clear.`
      ],
      goals: [
        {
          t: tr`Put your wind shadow on her`, hold: 3, ok: r => r.o.b.dirty > .08,
          tip: r => r.shadeSide() > 0 ? tr`Your shadow is to the left of her. Steer right` : tr`Your shadow is to the right of her. Steer left`
        },
        {
          t: tr`Keep it on her and close in`, ok: r => r.away() < 10.5,
          tip: r => r.o.b.dirty > .08
            ? tr`She is slowing down. Keep it there`
            : r.shadeSide() > 0 ? tr`Your shadow is to the left of her. Steer right` : tr`Your shadow is to the right of her. Steer left`
        },
        {
          t: tr`Turn out to one side and pass her`, ok: r => r.rel()[0] > 3,
          tip: r => r.gap() < 1.8 ? tr`Too close. Give her more room` : r.away() > 26 ? tr`Come back closer to her` : tr`Go past beside her, not over her`
        }
      ],
      *demo(d) {
        const on = r => clamp(wrap((r.toward(r.cover())) * D) / D, -179, -140); d.step(0); yield* d.sail(-165, 2.5); d.step(1);
        yield* d.sail(on, r => r.done > 0, .7, 40); d.step(2); yield* d.sail(on, r => r.done > 1, .7, 60); d.step(3);
        yield* d.sail(-138, r => r.rel()[1] > 5.5, .8, 14);
        yield* d.sail(r => clamp(-163 + (6 - r.rel()[1]) * 4, -172, -140), r => r.done > 2, .8, 60);
        yield* d.sail(-163, 2);
      }, score: inTime(75, 105) },

    { group: tr`Race situations`, id: 'keep-your-wind-clear', name: tr`Keep your wind clear`, line: tr`Somebody sits on your wind downwind`, kn: 9, a: -160, at: [0, 0], shade: 'them', view: { zoom: 2.3, el: .3 },
      fleet: [{ at: [4, -13], a: -160, u: 2, tag: tr`Takes your wind`, act: covers }],
      why: tr`On a run the boat behind can park her shadow on you, and you feel it before you see it: the sail goes light and the boat slows. Do not wait for her to roll over you. Change your angle, so her shadow falls beside you.`,
      steps: [
        tr`Look behind you often. She is behind you, on your wind.`, tr`The pull in the sheet fades and you slow down.`,
        tr`Turn up toward the wind a little, or gybe and go the other way.`,
        tr`Hold the new course until the wind is clear, then turn back down.`
      ],
      goals: [
        { t: tr`Feel it: sail on in her shadow`, hold: 4, ok: r => r.dirty > .08, tip: r => tr`Watch your speed drop` },
        {
          t: tr`Turn up or gybe, until your wind is clear`, ok: r => r.dirty < .04 && (r.A < 148 || r.count('gybe') > 0),
          tip: r => r.turning
            ? tr`Boom across. Let go and straighten up`
            : r.A > 140 ? tr`Turn up toward the wind, or gybe` : tr`Good. Hold this until you are out of it`
        },
        {
          t: tr`Get your speed back in clear wind`, hold: 4, ok: r => r.dirty < .05 && r.A > 100 && r.kn > .75 * r.target,
          tip: r => r.A <= 100 ? tr`Turn away from the wind` : tr`Build speed`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-160, r => r.held > 1.5, 1, 12); d.step(1); yield* d.sail(-160, r => r.done > 0, 1, 14);
        yield* d.sail(-160, 1); d.step(2); yield* d.sail(-122, r => r.done > 1, .8, 25); d.step(3);
        yield* d.sail(-125, r => r.done > 2, .8, 20); yield* d.sail(-145, 2);
      }, score: r => [by(r.t, 40, 62), tr`In her shadow you made ${num(r.slow, 1)} knots, in clear wind ${num(r.kn, 1)}.`] },

    { group: tr`Wind and tactics`, id: 'tack-on-the-shifts', name: tr`Tack on the shifts`, line: tr`Lifted, stay. Headed, tack`, kn: 10, a: -46, at: [0, 0], rungs: 'boats', wind: { osc: 10, per: 46, ph: .05 },
      fleet: [{ at: [9, 1], a: 46, u: 2, tag: tr`Ignores the wind`, act: headed }],
      why: tr`The wind is never quite steady. It swings to one side and back again. When it lets you point higher, you are lifted. When it pushes your bow down, you are headed, and at that moment the other tack is lifted. Sail the lifted tack, and tack when the wind heads you.`,
      steps: [
        tr`The lines on the water are square to the wind. The boat whose line is further up is ahead. Now you are level.`,
        tr`The wind has swung to the right and lifts you on starboard tack. Stay on it. The other boat sails the headed tack.`,
        tr`The wind swings back past the middle, and your bow is pushed down. That is a header.`,
        tr`Tack. The same wind now lifts you on the other tack.`,
        tr`Do it again on the next swing. Ignore small flickers: every tack costs a boat length or two.`
      ],
      goals: [
        { t: tr`Sail the lifted tack until the wind heads you`, ok: r => r.t > 5 && r.s > 0 && r.lift < -2, tip: r => lifted(r) },
        {
          t: tr`Tack onto the lifted side`, fresh: true, ok: r => r.count('tack') > 0 && r.lift > 0,
          tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : r.lift < 0 ? tr`Headed ${Math.round(-r.lift)}°. Tack now` : lifted(r)
        },
        { t: tr`Stay on it until you are headed again`, ok: r => r.s < 0 && r.lift < -2, tip: r => lifted(r) },
        {
          t: tr`Tack again`, fresh: true, ok: r => r.count('tack') > 0 && r.lift > 0,
          tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : r.lift < 0 ? tr`Headed ${Math.round(-r.lift)}°. Tack now` : lifted(r)
        },
        { t: tr`Hold close-hauled`, hold: 4, ok: r => r.A > 36 && r.A < 60, tip: r => lifted(r) }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-46, 2.5); d.step(1); yield* d.sail(-45, r => r.done > 0, 1, 40); d.step(2);
        yield* d.sail(-46, .8); d.step(3); yield* d.turn(1, r => r.s < 0 && r.A > 20); yield* d.settle();
        yield* d.sail(45, r => r.done > 2, 1, 40); d.step(4); yield* d.turn(-1, r => r.s > 0 && r.A > 20);
        yield* d.settle(); yield* d.sail(-45, r => r.done > 4, 1, 20); yield* d.sail(-45, 1.5);
      }, score: r => ahead(r, 18, 10, r.g.wind.from) },

    { group: tr`Wind and tactics`, id: 'sail-to-the-new-wind', name: tr`Sail to the new wind`, line: tr`When the wind keeps turning one way`, kn: 10, a: -46, at: [0, 0], marks: [[0, -92]], span: 126, mid: [2, -42], rungs: 'boats', wind: { turn: 22, t0: 2, t1: 34 },
      fleet: [{ at: [-9, 1], a: -46, u: 2, tag: tr`Goes left`, act: corner }], lost: r => r.i < 1 && r.b.x < -24
        ? tr`You went left, away from the new wind. Press Restart and go right first`
        : '',
      why: tr`Sometimes the wind does not swing back. A front or a sea breeze turns it steadily one way. Then waiting for the next swing does not work. Sail toward the side it is turning to first, even though the other tack looks better now. When it has turned, you tack and point almost straight at the buoy.`,
      steps: [
        tr`The forecast says: the wind will keep turning right. The other boat stays left, where she is lifted at first.`,
        tr`Tack and go right, toward the new wind.`, tr`You are being headed. Hold on: this is the price, and you pay it early.`,
        tr`When the buoy is square to your side, tack. In the new wind you point straight at it.`,
        tr`The boat on the left is lifted too, but on the outside of the turn. She has much further to sail.`
      ],
      goals: board(tr`Go right first, toward the new wind`, r => r.s > 0
        ? tr`The wind is turning right. Tack and go right`
        : tr`Good. Hold on, although it heads you`, 20),
      *demo(d) {
        d.step(0); yield* d.sail(-46, 2.5); d.step(1); yield* d.turn(1, r => r.s < 0 && r.A > 20); yield* d.settle(); d.step(2);
        yield* d.sail(45, r => r.fetch() > 48, 1, 45); d.step(3); yield* d.turn(-1, r => r.s > 0 && r.A > 20);
        yield* d.settle(); yield* d.sail(r => Math.min(-44, r.to(0)), r => r.dist(0) < 45, 1, 40); d.step(4);
        yield* d.sail(r => Math.min(-44, r.to(0)), r => r.done > 2, 1, 40);
      }, score: r => ahead(r, 16, 7) },

    { group: tr`Wind and tactics`, id: 'the-windy-side', name: tr`The windy side`, line: tr`Look for the darker water`, kn: 7, a: -46, at: [0, 0], marks: [[0, -74]], span: 108, mid: [0, -34], rungs: 'boats', view: { zoom: 2.1, el: .3, az: 32 }, flip: true, wind: { side: 1.15, edge: 9, force: .75, tell: 1 },
      fleet: [{ at: [-9, 1], a: -46, u: 1.5, tag: tr`Goes to the calm side`, act: corner }], lost: r => r.i < 1 && r.k * r.b.x < -24
        ? tr`This is the calm side: the water is smooth and light. Press Restart and look for the dark water`
        : '',
      why: tr`One side of the course often has more wind, near a headland, under a cliff or away from tall trees. More wind makes small ripples, and rippled water looks darker. In light wind a few knots more are worth a lot. The favoured side is the one you should choose before the start. In this level it changes from one try to the next.`,
      steps: [
        tr`Before you choose, look up the course. One side is darker: there is more wind there.`,
        tr`You are heading for the light, smooth side. Tack and go to the dark water.`, tr`Feel it: more pressure and more speed.`,
        tr`Do not go too far. When the buoy is square to your side, tack. Every metre beyond that is wasted.`,
        tr`Sail back to the buoy. The boat on the calm side is still on her way.`
      ],
      goals: board(tr`Sail to the side with more wind`, r => r.s === r.k
        ? tr`Look for the darker water, then tack toward it`
        : tr`Good. More wind here, more speed`, 15),
      *demo(d) {
        d.step(0); yield* d.sail(-46, 2.5); d.step(1); yield* d.turn(1, r => r.s < 0 && r.A > 20); yield* d.settle(); d.step(2);
        yield* d.sail(45, r => r.fetch() > 50, 1, 60); d.step(3); yield* d.turn(-1, r => r.s > 0 && r.A > 20);
        yield* d.settle(); yield* d.sail(r => Math.min(-44, r.to(0)), r => r.dist(0) < 45, 1, 50); d.step(4);
        yield* d.sail(r => Math.min(-44, r.to(0)), r => r.done > 2, 1, 50);
      }, score: r => ahead(r, 11, 5) },

    { group: tr`Wind and tactics`, id: 'better-end-of-the-line', name: tr`The better end of the line`, line: tr`Start where the wind comes from`, kn: 10, a: -75, at: [22, 14], line_: true, span: 104, mid: [6, 4], manual: ['sheet'], ctl: { sheet: 0 }, u: .3, count: 36, rungs: 'ends', wind: { turn: -9, t0: -10, t1: -9 },
      fleet: [{ at: [62, 19], a: -46, u: 1.6, tag: tr`Starts at the launch`, act: starts }], lost: r => r.crossed === undefined && r.b.x < -45
        ? tr`You passed outside the buoy. Press Restart and stay closer to the line`
        : '',
      why: tr`A starting line is almost never square to the wind. One end is nearer to it, and a boat that starts there is ahead at once. To find it, stop on the line and point straight into the wind: your bow points nearer to the better end. Check again shortly before the gun, because the wind may shift.`,
      steps: [
        tr`The wind has swung to the left. The lines on the water are square to it, and the one at the buoy is further up.`,
        tr`So the buoy end is better. Go there early, below the line.`,
        tr`Slow down if you are too soon, but leave room to build speed.`, tr`Cross close to the buoy, just after the gun.`,
        tr`Both boats started well, and yet you are ahead. The line gave you that.`
      ],
      goals: [
        {
          t: tr`Go to the better end, below the line`, ok: r => r.b.x < 5 && r.b.z > 0,
          tip: r => r.b.z < 1.5
            ? tr`Too close. Drop back below the line`
            : r.off < -.35 ? tr`The buoy end is nearer the wind. Sheet in and go there` : tr`Good. On to the buoy end`
        },
        {
          t: tr`Cross near the buoy after the gun`, ok: r => r.crossed !== undefined,
          tip: r => r.b.z < 0
            ? r.clock < 0 || r.early
              ? tr`Over early. Go back below the line and start again`
              : tr`Go back below the line and cross between the buoy and the launch`
            : r.clock < 0 ? r.b.z / .95 + 2.5 < -r.clock ? tr`Too soon. Ease the sheet and wait` : tr`Sheet in and go` : tr`Go, go`
        },
        { t: tr`Hold close-hauled`, hold: 5, ok: r => r.A > 36 && r.A < 62, tip: r => r.A >= 62 ? tr`Turn toward the wind` : tr`Hike and go` }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-75, 3); d.step(1); d.trim(.6);
        const end = r => clamp(r.to([-27, -.5]), -88, -47), left = r => r.dist([-27, -.5]), v = window.targetSpeed(10, 47 * D, d.rig) / KN;
        yield* d.sail(end, r => r.b.x < 4, 1, 30); d.step(2); d.set('sheet', .12, .9);
        yield* d.sail(end, r => -r.clock < left(r) / v / .92 + 1.6, 1, 30); d.step(3); d.trim(.6);
        yield* d.sail(r => {
          if (r.clock < 0 && left(r) / Math.max(1, r.b.sog) < .4 - r.clock) d.set('sheet', .35, .8); else d.trim(.8);
          return end(r);
        }, r => r.done > 1, 1, 24);
        d.step(4); yield* d.sail(-46, r => r.done > 2, 1, 20); yield* d.sail(-46, 1.5);
      }, score: r => {
        const q = ahead(r, 8, 4);
        return r.early ? [1, tr`You were over early and had to restart. Crossed ${num(r.crossed, 1)} seconds after the gun.`] : q;
      } },

    { group: tr`Wind and tactics`, id: 'choose-the-gate-buoy', name: tr`Choose the gate buoy`, line: tr`Two buoys, and one is better`, kn: 9, a: 168, at: [3, -46], flip: true, manual: ['board'], ctl: { board: .5 }, marks: [[-9, 0], [9, 0]], rungs: 'marks',
      wind: { turn: 12, t0: -10, t1: -9 }, span: 74, mid: [0, -18],
      fleet: [{ at: [-5, -45], a: 170, u: 2.2, tag: tr`Takes the other buoy`, act: gates }],
      lost: r => r.b.z > 1 && r.k * r.b.x < -4 && r.i < 2 ? tr`That was the buoy further from the wind. Press Restart and try the other one` : '',
      why: tr`At the bottom of the course there is often a gate: two buoys, and you may round either of them. They are almost never level with each other. The one nearer to the wind saves you the way twice, once going down and once coming back up. It also decides on which side of the course you start the next leg, so look for the better wind, and for the buoy with fewer boats.`,
      steps: [
        tr`The lines on the water are square to the wind. One buoy lies further up.`, tr`Steer for it, and leave yourself room to turn.`,
        tr`Daggerboard down. Sail between the buoys and turn outwards, close around yours.`,
        tr`Both boats rounded well, and yet you are ahead. The buoy gave you that.`
      ],
      goals: [{
        t: tr`Steer for the better buoy`, hold: 2, ok: r => abs(r.bearing([7 * r.k, -2])) < 14,
        tip: r => tr`Which buoy does the wind reach first? Point beside it, on the inside`
      },
        {
          t: tr`Sail between the buoys and turn round yours`, ok: r => r.k * r.b.x > 9 && r.b.z < 6 && r.A < 100,
          tip: r => r.b.z < -9
            ? r.c.board < .8 ? tr`Daggerboard down before the buoy` : tr`Pass just inside the buoy`
            : r.b.z < .5 ? tr`Now turn round it` : tr`Keep turning, close around the buoy`
        },
        {
          t: tr`Hold close-hauled`, hold: 6, ok: r => r.A > 36 && r.A < 62 && r.b.z < 4,
          tip: r => r.A >= 62 ? tr`Turn toward the wind` : r.A < 36 ? tr`Too close to the wind. Turn away a little` : tr`Hike and go`
        }],
      *demo(d) {
        const k = d.k, near = r => clamp(abs(r.to([5.6 * k, .4])), 120, 176) * sign(r.to([5.6 * k, .4]));
        d.step(0); yield* d.sail(168 * k, 2.5); d.step(1); yield* d.sail(near, r => r.b.z > -11, 1, 30); d.step(2);
        d.set('board', 1, .8); d.trim(.7); yield* d.sail(near, r => r.b.z > -.6, 1, 12);
        yield* d.sail(100 * k, r => r.k * r.b.x > 9.4, 1, 6); yield* d.sail(62 * k, r => r.b.z < .5, 1, 4); d.step(3);
        yield* d.sail(46 * k, r => r.done > 2, 1, 16); yield* d.sail(46 * k, 1);
      },
      score: r => ahead(r, 4.5, 2) },

    { group: tr`Wind and tactics`, id: 'sail-in-a-current', name: tr`Sail in a current`, line: tr`When the water moves as well`, kn: 8, a: 60, at: [-46, 4], marks: [[22, -34]], stream: { kn: 1.05, to: 180 }, span: 104, mid: [-10, -10], view: { zoom: 1.9, el: .3, az: 20 },
      fleet: [{ at: [-49, 11], a: 60, u: 2, tag: tr`Points at the buoy`, act: aims }],
      why: tr`In some places the water itself moves, with the tide or along the coast. It takes your boat with it, and you do not feel it. The buoys show it: they lean, and the water leaves a tail behind them. If you point at the buoy, you are carried off your line and sail a long curve. Aim upstream of it instead. You are right when the buoy stays at the same angle from your bow.`,
      steps: [tr`Look at the buoy. It leans, and the tail behind it shows where the water goes: here it runs down the wind.`, tr`Point upstream of the buoy, so that it is a little to the right of your bow. The other boat points straight at it.`, tr`Now you move a little sideways over the ground, straight towards the buoy. She is carried down and has to turn up more and more.`,
        tr`Keep the buoy at the same angle. If it slides to one side, turn a little to that side.`, tr`You are there. She is below the buoy and has to tack.`],
      goals: [
        { t: tr`Aim upstream of the buoy`, hold: 3, ok: r => abs(r.set()) < 7, tip: r => r.setTip },
        { t: tr`Sail to the buoy in a straight line`, mark: 0, ok: r => r.dist(0) < 7, tip: r => r.setTip }
      ],
      *demo(d) {
        const on = r => r.aim(); d.step(0); yield* d.sail(60, 2.5); d.step(1); yield* d.sail(on, r => r.done > 0, 1, 10);
        d.step(2); yield* d.sail(on, r => r.dist(0) < 45, 1.4, 25); d.step(3);
        yield* d.sail(on, r => r.dist(0) < 20, 1.4, 25); d.step(4); yield* d.sail(on, r => r.done > 1, 1, 25);
      },
      score: r => {
        const o = r.o.b, p = r.L.marks[0], m = Math.hypot(o.x - p[0], o.z - p[1]);
        return [over(m, 17, 8), tr`When you were at the buoy, the boat that pointed at it was still ${num(m, 0)} m away.`];
      } },

    { group: tr`Advanced`, id: 'handle-a-gust', name: tr`Handle a gust`, line: tr`Ease, hike, trim`, kn: 12, a: -46, manual: ['sheet', 'hike'], ctl: { hike: .55 }, gusts: true, view: { zoom: 1.5, el: .1, az: 24 },
      why: tr`A gust shows as a dark patch on the water before it arrives. Heel is slow, so the aim is to turn the extra wind into speed instead. The order is always the same: ease, hike, trim. Ease as it hits, lean out hard, and pull back in as the boat takes off.`,
      steps: [
        tr`Watch the water. Dark ripples mean more wind is coming.`, tr`Ease the sheet the moment it hits.`,
        tr`Hike out hard to keep the boat flat.`, tr`As the boat speeds up, trim back in. When the gust goes, lean in again.`
      ],
      goals: [1, 2, 3].map(n => ({ t: tr`Keep it flat through gust ${n} of 3`, bar: r => r.gustP, ok: r => r.gustN >= n, tip: r => r.gustSay })),
      *demo(d) {
        for (let n = 0; n < 3; n++) {
          d.step(0); d.set('hike', .5); d.trim(); yield* d.sail(-46, r => r.gustOn || r.done > n, 1, 14); d.step(1);
          d.set('sheet', .52, .75); yield* d.sail(-46, .7); d.step(2); d.set('hike', 1, .9); yield* d.sail(-46, 1.6);
          d.step(3); d.trim(.25); yield* d.sail(-46, r => r.done > n, 1, 12);
          if (d.brief && n) return;
        }
        yield* d.sail(-46, 1.5);
      }, score: r => [by(r.worst, 13, 20), tr`Most heel in a gust: ${Math.round(r.worst)}°.`] },

    { group: tr`Advanced`, id: 'tame-a-strong-wind', name: tr`Tame a strong wind`, line: tr`Cunningham, vang and outhaul`, kn: 19, a: -48, manual: ['vang', 'cunningham', 'outhaul'], ctl: { vang: .3, cunningham: .05, outhaul: .25 },
      why: tr`When you can hike no harder, take power out of the sail. The cunningham pulls the depth forward and lets the top open. The vang bends the mast and holds the boom down when you ease. The outhaul flattens the foot.`,
      steps: [
        tr`The sail is set for light wind. The boat heels and staggers.`, tr`Pull the cunningham on hard.`,
        tr`Vang on hard, so easing the sheet spills wind without the boom flying up.`, tr`Outhaul tight, for a flat foot.`,
        tr`Now drive it: flat, fast, close-hauled.`
      ],
      goals: [
        {
          t: tr`Cunningham on`, ok: r => r.c.cunningham > .75,
          tip: r => byHand('cunningham+') ? tr`Press Cunn., then slide it down` : tr`Hold ${Keys.of('cunningham+')}, or press Cunningham`
        },
        {
          t: tr`Vang on`, ok: r => r.c.vang > .7,
          tip: r => byHand('vang+') ? tr`Press Vang, then slide it down` : tr`Hold ${Keys.of('vang+')}, or press Vang`
        },
        {
          t: tr`Outhaul tight`, ok: r => r.c.outhaul > .72,
          tip: r => byHand('outhaul+') ? tr`Press Outhaul, then slide it down` : tr`Hold ${Keys.of('outhaul+')}, or press Outhaul`
        },
        {
          t: tr`Sail flat and fast upwind`, hold: 7, ok: r => r.A > 36 && r.A < 60 && abs(r.lee) < 14 && r.kn > .75 * r.target,
          tip: r => r.A >= 60 ? tr`Turn toward the wind` : r.lee >= 14 ? tr`Turn up a touch to ease the pressure` : tr`Flat and fast. Hold it`
        }
      ],
      *demo(d) {
        d.step(0); yield* d.sail(-48, 3); d.step(1); d.set('cunningham', .95); yield* d.sail(-47, 2.6); d.step(2);
        d.set('vang', .85); yield* d.sail(-47, 2.2); d.step(3); d.set('outhaul', .9); yield* d.sail(-47, 2.4);
        d.step(4); yield* d.sail(-47, r => r.done > 3, 1, 20); yield* d.sail(-47, 1.5);
      }, score: inTime(35, 60) },

    { group: tr`Advanced`, id: 'roll-tack', name: tr`Roll tack`, line: tr`Use your weight to swing the boat round`, kn: 6, a: -46, body: 'roll', slow: .6,
      why: tr`In light wind an ordinary tack nearly stops the boat. In a roll tack you pull it over on top of you as the bow passes the wind, wait for the boom, then cross and squeeze it flat. That last squeeze fans the sail and gives the speed back. Racing rules allow it as long as you come out no faster than you went in.`,
      steps: [
        tr`Sail close-hauled at full speed. Let the boat lean a touch away from the wind, so it heads up by itself.`,
        tr`Turn gently. Too much rudder is a brake.`,
        tr`As the bow reaches the wind, lean out hard on the old side and roll the boat over you.`,
        tr`Wait. Stay there until the boom has crossed.`,
        tr`Now cross, lean out on the new side and flatten the boat, sheeting in as it comes up.`
      ],
      goals: [
        { t: tr`Sail close-hauled at full speed`, hold: 2, ok: upwind, tip: r => r.A >= 57 ? tr`Turn toward the wind` : tr`Build speed` },
        ...[1, 2].map(n => ({
          t: n === 1 ? tr`Roll tack` : tr`And roll tack back again`, ok: r => r.rolls('tack') >= n,
          tip: r => r.b.body === 1
            ? (r.crossedBoom ? tr`Boom is across. Let go now to flatten` : tr`Hold it. Wait for the boom`)
            : r.b.body === 2
              ? tr`Across, and squeeze it flat`
              : r.last && !r.last.rolled && r.last.age < 6
                ? tr`No roll that time. Try again`
                : r.last && r.last.rolled && r.last.age < 6 && r.man
                  ? tr`Good roll. Let it settle`
                  : r.turning
                    ? tr`Roll now`
                    : r.kn < .75 * r.target
                      ? tr`Build speed first`
                      : byHand('roll') ? tr`Turn into the wind, then hold the roll button` : tr`Turn into the wind, then hold ${Keys.of('roll')}`
        }))
      ],
      *demo(d) {
        for (const s of [1, -1]) {
          d.step(0); yield* d.sail(-46 * s, r => r.kn > .82 * r.target && r.goal > 0, 1, 12); yield* d.sail(-46 * s, 1);
          d.step(1); yield* d.turn(s, r => r.A < 14, .75); d.step(2); d.body(true);
          yield* d.turn(s, r => r.A < 4 || r.flipped, .75); d.step(3);
          yield* d.turn(s, r => r.flipped && r.A > 17, .75, 5); d.step(4); d.body(false); yield* d.settle();
          if (d.brief) return yield* d.sail(46, 1);
        }
        yield* d.sail(-46, 2);
      }, score: turned('tack', .77, .68) },

    { group: tr`Advanced`, id: 'roll-gybe', name: tr`Roll gybe`, line: tr`The same trick with the wind behind`, kn: 7, a: -150, body: 'roll', slow: .6,
      why: tr`A light wind gybe can leave the boom hanging on the old side. Roll the boat over you, away from the sail, and it turns by itself with hardly any rudder. A tug on the sheet brings the boom over. Then cross and flatten it to shoot off on the new side.`,
      steps: [
        tr`Sail a broad reach with good speed.`, tr`Turn away. Lean out and roll the boat over you: the heel helps it turn.`,
        tr`As the stern passes the wind, a sharp tug on the sheet brings the boom across.`,
        tr`Cross once the boom is over, and flatten the boat. Straighten up at the same time.`
      ],
      goals: [
        {
          t: tr`Get up to speed on a broad reach`, hold: 2, ok: r => r.A > 130 && r.kn > .75 * r.target,
          tip: r => r.A <= 130 ? tr`Turn away from the wind` : tr`Build speed`
        },
        ...[1, 2].map(n => ({
          t: n === 1 ? tr`Roll gybe` : tr`And roll gybe back again`, ok: r => r.rolls('gybe') >= n,
          tip: r => r.b.body === 1
            ? (r.crossedBoom ? tr`Boom is across. Let go now to flatten` : tr`Hold it and keep turning`)
            : r.b.body === 2
              ? tr`Across, and squeeze it flat`
              : r.man && r.man.rolled
                ? tr`Good roll. Let it settle`
                : r.last && !r.last.rolled && r.last.age < 6
                  ? tr`No roll that time. Try again`
                  : r.kn < .7 * r.target
                    ? tr`Build speed first`
                    : byHand('roll') ? tr`Turn away from the wind and hold the roll button` : tr`Turn away from the wind and hold ${Keys.of('roll')}`
        }))
      ],
      *demo(d) {
        for (const s of [1, -1]) {
          d.step(0); yield* d.sail(-150 * s, r => r.kn > .8 * r.target && r.goal > 0, 1, 12); yield* d.sail(-152 * s, 1.5);
          d.step(1); d.body(true); yield* d.turn(-s, r => r.A > 172, .6); d.step(2);
          yield* d.turn(-s, r => r.flipped, .55, 5); d.step(3); yield* d.turn(0, .25); d.body(false); yield* d.settle();
          if (d.brief) return yield* d.sail(150, 1);
        }
        yield* d.sail(-150, 2);
      }, score: turned('gybe', .8, .72) },

    { group: tr`Advanced`, id: 'gybe-in-a-breeze', name: tr`Gybe in a breeze`, line: tr`Fast in, flat, and steer back under it`, kn: 17, a: -125, manual: ['board'], ctl: { board: .9 },
      why: tr`In strong wind the instinct is to slow down before gybing. Do the opposite. At full speed downwind you are running away from the wind, so the sail is light when it crosses. Steer an S: turn through, then steer back the moment the boom goes over, to keep the boat under the sail.`,
      steps: [
        tr`Lift the daggerboard half way, so the boat cannot trip over it.`, tr`Get to full speed on a broad reach, and keep the boat flat.`,
        tr`Turn through in one smooth movement at top speed.`,
        tr`As the boom crosses, steer back the other way for a moment. That is the S.`, tr`Balance the boat, then carry on.`
      ],
      goals: [
        {
          t: tr`Daggerboard half up`, ok: r => r.c.board < .65,
          tip: r => byHand('board-') ? tr`Press Board, then slide it up` : tr`Hold ${Keys.of('board-')}`
        },
        {
          t: tr`Full speed on a broad reach`, hold: 1.5, ok: r => r.A > 125 && r.kn > .75 * r.target,
          tip: r => r.A <= 125 ? tr`Turn away from the wind` : tr`Build speed`
        },
        ...[1, 2].map(n => ({
          t: n === 1 ? tr`Gybe at full speed` : tr`And gybe back`, ok: r => r.count('gybe') >= n,
          tip: r => r.turning || r.past
            ? tr`Let go as the boom crosses and the boat steers back under the sail`
            : r.kn < .7 * r.target ? tr`Too slow. Build speed first` : tr`Turn away from the wind, smoothly`
        }))
      ],
      *demo(d) {
        d.step(0); d.set('board', .45); yield* d.sail(-130, 2.2);
        for (const s of [1, -1]) {
          d.step(1); yield* d.sail(-148 * s, r => r.goal > (s > 0 ? 1 : 2) && r.kn > .8 * r.target, .8, 10);
          yield* d.sail(-150 * s, 1); d.step(2); yield* d.turn(-s, r => r.sgn === s, .6);
          yield* d.turn(-s, r => r.flipped, .5, 2.5); d.step(3); yield* d.settle(); d.step(4);
        }
        yield* d.sail(-148, 2);
      }, score: r => {
        const h = Math.max(...r.mans.filter(m => m.kind === 'gybe').slice(-2).map(m => m.heel));
        return [by(h, 16, 26), tr`Most heel in the gybes: ${Math.round(h)}°.`];
      } },

    { group: tr`Advanced`, id: 'by-the-lee', name: tr`Sail by the lee`, line: tr`A little past dead downwind, and faster`, kn: 10, a: -150, manual: ['sheet', 'vang'], ctl: { sheet: .35, vang: .8, board: .4 }, flow: true, view: { zoom: .8, el: .08 },
      why: tr`Dead downwind the air only piles up in the sail and pushes. Steer 10 to 15° further, with the boom still on the old side, and it flows across the sail backwards: in at the leech, out past the mast. The sail pulls harder, so the boat is faster and steadier. This is sailing by the lee. You have not gybed: the side of the boom decides which tack you are on.`,
      steps: [
        tr`Turn onto a run and let the boom right out, until it is square to the boat.`,
        tr`Ease the vang. The leech has to be soft, or the boom swings across early.`,
        tr`Turn on past dead downwind, slowly, and leave the boom where it is. 10 to 15° past is best.`,
        tr`Now the wind runs from the leech to the mast. The telltales point at the mast, the boat leans toward you and speeds up.`,
        tr`When the leech shakes, you have gone too far. Steer back a few degrees at once, or the boom swings across.`,
        tr`To finish, steer back up to a broad reach. Good sailors switch between the two all the way down the run.`
      ],
      goals: [{
        t: tr`Run with the boom right out`, ok: r => r.A > 164 && r.c.sheet < .14,
        tip: r => r.c.sheet >= .14 ? tr`Let the sheet out` : tr`Turn away from the wind`
      }, {
        t: tr`Ease the vang`, ok: r => r.c.vang < .45,
        tip: r => byHand('vang-') ? tr`Press Vang, then slide it up` : tr`Hold ${Keys.of('vang-')}, or press Vang and slide it up`
      },
        {
          t: tr`Steer past dead downwind, with the boom still on the old side`, ok: r => r.past > 8,
          tip: r => r.flipped ? tr`The boom came across. Turn away from the wind again, a little at a time` : tr`Turn away from the wind, a little at a time`
        },
        {
          t: tr`Hold it by the lee`, hold: 10, ok: r => r.past > 6 && r.b.rev > .5,
          tip: r => r.flipped
            ? tr`The boom came across. Turn away from the wind again, a little at a time`
            : r.c.sheet > .3
              ? tr`Let the sheet out`
              : r.b.past > P.leeLimit(r.b.shape.leech) - 9
                ? tr`The leech is shaking. Steer back a little`
                : r.b.rev > .5 ? tr`That is it. Feel the boat speed up` : tr`A little further past the wind`
        },
        { t: tr`Steer back up to a broad reach`, ok: r => !r.past && r.A < 158, tip: r => tr`Turn back toward the side you sit on` }],
      *demo(d) {
        d.step(0); yield* d.sail(-150, 1.2); d.set('sheet', .02); yield* d.sail(-172, r => r.done > 0, .8, 9);
        yield* d.sail(-172, 1); d.step(1); d.set('vang', .22); yield* d.sail(-174, 3); d.step(2);
        yield* d.sail(-190, r => r.done > 2, .5, 10); d.step(3); yield* d.sail(-190, r => r.done > 3, .7, 18);
        d.step(4); yield* d.sail(-200, 2.6, .5); yield* d.sail(-188, 2.5, .6); d.step(5);
        yield* d.sail(-152, r => r.done > 4, .7, 12); yield* d.sail(-152, 1.5);
      },
      score: r => {
        const n = r.mans.length + (r.man ? 1 : 0), t = Math.max(.1, r.leeT);
        return [
          by(n, 0, 1),
          tr`By the lee you made ${num(r.leeV / t, 1)} knots. Dead downwind it would have been ${num(r.leeD / t, 1)}.` + (n ? ' ' + tr`This time the boom swung across. Try it without.` : '')
        ];
      } },

    { group: tr`Advanced`, id: 'ride-the-waves', name: tr`Ride the waves`, line: tr`Down with the wave, up between them`, kn: 14, a: -156, manual: [], swell: { 4: [10, 14, .38], 6: [10, 13, .4], 7: [10.5, 13.5, .36] }, marks: [[-80, 139]], view: { zoom: 1.25, el: .12, az: 26 }, slow: 1.4,
      why: tr`Waves run faster than your boat. Each one lifts the stern and pushes you for a moment, and with good timing you can ride it for ten seconds or more. Begin to turn down the wave as soon as the stern lifts, because the boat needs a second to follow. Before the bow digs into the wave in front, turn back up. That gives you speed for the next one.`,
      steps: [tr`Steer a broad reach and build speed. Look over your shoulder for the next wave.`, tr`The stern begins to lift. Turn down the wave now, gently.`, tr`You are on it. Follow the slope and keep the bow out of the trough.`,
        tr`The wave runs away under you. Turn up toward the buoy again and gather speed.`, tr`Wave by wave, you are at the buoy sooner than by the straight way. One pull on the sheet for each wave is allowed, but no more.`],
      goals: [
        { t: tr`Catch a wave`, hold: 2, ok: r => r.riding, tip: r => r.waveTip },
        {
          t: tr`Ride the waves to the buoy`, mark: 0, ok: r => r.dist(0) < 8,
          tip: r => r.dist(0) < 24 || abs(r.bearing(0)) > 55 ? tr`Point at the buoy` : r.waveTip
        }
      ],
      *demo(d) {
        const go = r => { const to = r.to(0), w = r.ahead(1.3); return r.dist(0) < 16 ? to : clamp(to + clamp(w / .03, -1, 1) * 13, -176, -105); };
        d.step(0); yield* d.sail(go, r => r.t > 3 && r.ahead(1.3) < -.012, 1.2, 8); d.step(1);
        yield* d.sail(go, r => r.riding, 1.2, 8); d.step(2); yield* d.sail(go, r => r.ahead(1.3) > .008, 1.2, 14);
        d.step(3); yield* d.sail(go, 5, 1.2); d.step(4);
        if (d.brief) { yield* d.sail(go, 7, 1.2); return; }
        yield* d.sail(go, r => r.done > 1, 1.2, 70);
      },
      score: r => {
        const v = 160 / r.t * KN;
        return [
          by(r.t, 41.6, 45),
          tr`You averaged ${num(v, 1)} knots. On flat water it would have been ${num(r.flat, 1)}. You rode the waves for ${num(r.rideT, 0)} seconds.`
        ];
      } }
  ];
  LEVELS.forEach((L, i) => { L.n = i + 1; });

  /* ---------- one go at a level, by the player or by the demonstrator ---------- */
  class Run {
    /** show: sail the demonstration. brief: a manoeuvre that comes round again is shown once, not on both tacks. */
    constructor(game, L, show, brief) { this.g = game; this.L = L; this.show = show; this.brief = brief; this.begin(); }
    begin() {
      const { g, L } = this, b = this.b = g.me, w = g.wind, c = this.c = b.ctl, k = this.k = L.flip && !this.show && Math.random() < .5 ? -1 : 1,
        at = L.at ? [L.at[0] * k, L.at[1]] : [0, 0], man = L.manual || [];      // flip: the level comes in mirror image, too
      w.plan = L.wind
        ? { kind: '', dir: 0, osc: 0, per: 60, ph: 0, t0: -10, t1: 1, bend: 0, ...L.wind, turn: (L.wind.turn || 0) * k, side: (L.wind.side || 0) * k, gun: w.t }
        : null;
      const dir = x => L.wind ? w.dir(x) : w.from, from = dir(at[0]);
      const moves = w.flow; w.flow = L.stream ? window.Tactics.stream(L.stream, 1, 1) : null;
      if (L.swell || w.swell || w.flow || moves) {
        w.swell = L.swell ? L.swell[b.rig.id] : null; g.sea.build(w);
        g.sea.c.forEach((c, i) => { c.ph = i * 2.1; });
      }      // the same waves every time
      Object.assign(this, {
        kept: 0, inPlace: false, asked: undefined, gaveAt: undefined, soon: 0, rideT: 0, riding: false,
        flat: window.targetSpeed(L.kn, L.a * D, b.rig), deep: 9, scraped: 0, bump: 0, inKn: 0, stuck: 0
      });
      w.hit = 1; w.sent = null; w.gust = L.gusts || L.count ? 0 : .25; g.keys = {}; g.lean = null; g.pad = undefined;
      g.turn = undefined; g.course = undefined; g.wasPast = 0;
      b.reset(at[0], at[1], wrap(from + L.a * k * D)); const kn = L.kn, tg = window.targetSpeed(kn, L.a * D, b.rig) / KN;
      Object.assign(c, P.rigGuide(kn, L.a * D, b.rig), { tiller: 0, hike: .5 }); b.windFrom = from;
      b.twa = wrap(from - b.heading); b.tws = w.mean; b.settle(from); b.u = b.way = b.sog = L.u ?? tg * .8;
      if (Math.abs(L.a) > 30) { b.awa = b.twa * .8; b.aws = w.mean; c.sheet = b.idealSheet(); }
      for (const [id, f] of Object.entries(window.AUTO_LINES)) c[f] = !man.includes(id); Object.assign(c, L.ctl); if (L.stuck) b.stuck = 1;
      if (L.over) { b.u = 0; b.turtle = false; b.capsized = 5; b.heel = -94 * D * sign(b.twa || wrap(from - b.heading)); }
      Object.assign(this, {
        t: 0, i: 0, held: 0, mans: [], man: null, s: sign(wrap(from - b.heading)) || 1, sgn: 0, spin: 0, lastH: b.heading, buf: [],
        near: (L.marks || []).map(() => 99), touched: false, dunked: 0, finished: false, clock: L.count ? -L.count : 0, leeT: 0,
        leeV: 0, leeD: 0, crossed: undefined, early: false, gustT: -6, gustN: 0, gustP: 0, gustOn: false, gustHeel: 0, worst: 0,
        gustSay: tr`Hold close-hauled. A gust is on its way`, stepN: 0, wants: {}, face: b.face, flipT: 9, trail: [], px: b.x,
        pz: b.z
      });
      this.boats = (L.fleet || []).map((q, i) => new Traffic(this, k > 0 ? q : { ...q, at: [-q.at[0], q.at[1]], a: -q.a }, i, b.rig.id, dir(q.at[0] * k)));
      g.traffic(this.boats, L); this.o = this.boats[0]; this.closest = this.boats.map(() => 99); this.foul = '';
      this.wander = 0; this.slow = 0; this.tackGap = undefined; this.exit = undefined; this.close1 = false;
      this.idle = true;
      this.sense(0); if (this.show) this.script = L.demo(this.hands());
    }
    get goal() { return this.i; } get done() { return this.i; }
    get last() { return this.man || this.mans[this.mans.length - 1]; }
    get turning() { return !!this.g.turn; }
    get flipped() { return this.flipT < 2.5; }
    /** Degrees past dead downwind with the boom still on the old side: by the lee. */
    get past() { const b = this.b; return this.A > 120 && sign(b.boom) === sign(b.twa) ? 180 - this.A : 0; }
    get crossedBoom() { return this.b.face !== this.b.bodySide; }
    count(k) { return k === 'any' ? this.mans.length + (this.man ? 1 : 0) : this.mans.filter(m => m.kind === k).length; }
    rolls(k) { return this.mans.filter(m => m.kind === k && m.rolled).length; }
    pt(m) { return Array.isArray(m) ? m : this.L.marks[m]; }
    dist(m) { const p = this.pt(m); return Math.hypot(this.b.x - p[0], this.b.z - p[1]); }
    /** Degrees off the bow, positive to starboard. */
    bearing(m) { const p = this.pt(m); return wrap(Math.atan2(p[0] - this.b.x, -(p[1] - this.b.z)) - this.b.heading) / D; }
    /** Course to a point as an angle off the wind; positive is wind from port. */
    to(m) { const p = this.pt(m); return wrap(Math.atan2(p[0] - this.b.x, -(p[1] - this.b.z)) - this.b.windFrom) / D; }
    /** How much the wind helps on this tack, against its average: + lifted, - headed. */
    get lift() { return wrap(this.g.wind.dir(this.b.x) - this.g.wind.from) / D * this.s; }
    /** The course for a point, as an angle off the wind, with an allowance for the current. */
    aim(m = 0) {
      const p = this.pt(m), b = this.b, [x, z] = this.g.wind.stream(b.x);
      return wrap(window.Course.steer(Math.atan2(p[0] - b.x, -(p[1] - b.z)), Math.max(1.2, b.sog), { x, z }) - b.windFrom) / D;
    }
    /** Degrees she points to the right of that course. */
    set(m = 0) { return wrap((wrap(this.b.heading - this.b.windFrom) / D - this.aim(m)) * D) / D; }
    get setTip() {
      const q = this.set();
      return this.dist(0) < 14
        ? tr`Point at the buoy`
        : q > 5
          ? tr`The water carries you down. Turn up, against the stream`
          : q < -5 ? tr`Too much. Turn back towards the buoy a little` : tr`Good. The buoy stays at the same angle`;
    }
    /** The slope of the water under the boat T seconds from now, if she carries on like this: below 0 the bow points down the wave. */
    ahead(T) {
      const { b, g } = this, c = g.sea.c, v = b.sog, s = Math.sin(b.heading), k = Math.cos(b.heading), x = b.x + s * v * T, z = b.z - k * v * T, e = 1.65;
      let y = 0;
      for (const w of c) for (const q of [1, -1]) y += q * w.a * Math.sin(w.k * (w.dx * (x + s * e * q) + w.dz * (z - k * e * q)) - w.ph - w.w * T);
      return y / (2 * e);
    }
    /** What to do about the waves. The words come early, because reading and turning take a moment. */
    get waveTip() {
      const n = this.ahead(2.3); if (this.A < 105) return tr`Turn away from the wind`;
      if (n < -.008) return this.riding ? tr`You are on it. Follow the slope` : tr`The stern lifts. Turn down the wave`;
      return this.riding ? tr`Up again, before the bow reaches the trough` : tr`Up toward the buoy, and gather speed`;
    }
    /** Near the beach: the daggerboard drags on the bottom, and the hull runs onto the sand. */
    shallow(dt) {
      const b = this.b, B = window.Beach, was = this.deep, deep = this.deep = B.depth(b.x, b.z); if (deep < .8 && was >= .8 && this.i > 2) this.inKn = this.kn;
      if (this.c.board > .2 && deep < .2 + .72 * this.c.board) {
        b.u *= Math.exp(-2.4 * dt); b.v *= Math.exp(-2.4 * dt);
        if (this.i > 2 || this.c.board > .5) this.scraped += dt;
      }
      if (deep < .18) {
        this.bump = Math.max(this.bump, this.kn); b.u *= Math.exp(-4 * dt); b.v *= Math.exp(-4 * dt);
        if (deep < .06) { b.x = Math.min(b.x, B.edge(b.z) - .7); b.u = Math.min(b.u, .3); }
      }
      this.stuck = deep < .22 && this.kn < .4 && this.A > 45 ? this.stuck + dt : 0;
    }
    /** Room to tack: the call. */
    hail() {
      if (!this.L.hail || this.asked !== undefined || this.finished) return false;
      if (this.away(1) > 34 || this.A > 62) { this.soon = 3; return false; }
      this.asked = this.t;
      return true;
    }
    /** Metres ahead of the other boat, straight into the wind. */
    lead(u = this.g.wind.dir(this.b.x)) { const o = this.o.b; return (this.b.x - o.x) * Math.sin(u) - (this.b.z - o.z) * Math.cos(u); }
    /** How far off the wind the buoy lies on the other tack: from 45 or so she can be reached after a tack. */
    fetch() { return this.to(0) * this.s; }
    /** Distance to the nearest of the other boats. */
    clear() { return Math.min(...this.boats.map((o, i) => this.away(i))); }
    passed(m) { const p = this.pt(m); return this.px > p[0] && this.b.x <= p[0] && this.b.z < p[1] && this.b.z > p[1] - 20; }

    /* The other boats. rel: how far the player is ahead of boat i, and how far to her windward side, in metres */
    see(b, o) {
      const x = b.x - o.x, z = b.z - o.z, sh = Math.sin(o.heading), ch = Math.cos(o.heading);
      return [x * sh - z * ch, (x * ch + z * sh) * (o.twa >= 0 ? 1 : -1)];
    }
    rel(i = 0) { return this.see(this.b, this.boats[i].b); }
    gap(i = 0) { return P.hulls(this.b, this.boats[i].b)[0]; }
    away(i = 0) { return near(this.boats[i], this); }
    get dirty() { return this.b.dirty; }
    /** The spot to steer for to pass close behind her. */
    behind(m, i = 0) {
      const o = this.boats[i].b, t = clamp(this.away(i) / 3.4, 0, 6), k = 3.6 + m;
      return [o.x + Math.sin(o.cog) * o.sog * t - Math.sin(o.heading) * k, o.z - Math.cos(o.cog) * o.sog * t + Math.cos(o.heading) * k];
    }
    /** Where the player has to be for the shadow to fall on her, and which side of her it falls now (1 left as the player looks). */
    cover() { const S = P.shadow(this.b), d = Math.max(6, this.away() - 6); return [this.o.b.x - S.dx * d, this.o.b.z - S.dz * d]; }
    toward([x, z]) {
      const S = P.shadow(this.b), o = this.o.b, d = (o.x - this.b.x) * S.dz - (o.z - this.b.z) * S.dx;
      return -165 - clamp(d * 5, -25, 14) * (this.o.b.z > this.b.z ? 1 : -1);
    }
    shadeSide() { const S = P.shadow(this.b), o = this.o.b; return (o.x - this.b.x) * S.dz - (o.z - this.b.z) * S.dx < 0 ? 1 : -1; }
    /** Who had to keep clear and did not: contact, or a boat with right of way that would hit the player within a second. */
    referee(dt) {
      const L = this.L, b = this.b; this.boats.forEach((o, i) => {
        const g = this.gap(i), q = o.b,
          at = (s, t) => ({ x: s.x + Math.sin(s.cog ?? s.heading) * s.sog * t, z: s.z - Math.cos(s.cog ?? s.heading) * s.sog * t, heading: s.heading });
        this.closest[i] = Math.min(this.closest[i], Math.max(0, g));
        if (!L.foul || this.foul) return;
        if (g < .1 || L.give && this.away(i) < 14 && [.35, .7, 1].some(t => P.hulls(at(b, t), at(q, t))[0] < 0)) this.foul = L.foul;
      });
      if (this.boats.length && this.i === 0 && this.away(0) < 26 && this.away(0) > 5 && (this.A > 62 || this.A < 30)) this.wander += dt;
      if (this.boats[1] && this.away(1) < 26) this.close1 = true;
      if (this.i === 0 && this.dirty > .05) this.slow = this.kn;
    }

    /** What the level's goals and tips look at. */
    sense(dt) {
      const b = this.b, L = this.L, twa = wrap((b.windFrom ?? this.g.wind.from) - b.heading);
      this.A = abs(twa) / D; this.kn = b.sog * KN; this.lee = -b.windward * b.heel / D;
      this.target = Math.max(.5, window.targetSpeed(this.g.wind.mean * KN, twa, b.rig));
      this.off = this.c.sheet - b.idealSheet(); this.trimmed = abs(this.off) < .13 && b.flap < .3;
      const dh = wrap(b.heading - this.lastH) / D; this.lastH = b.heading;
      this.spin = dh * this.spin < 0 && abs(dh) > .02 * dt * 60 ? this.spin * Math.max(0, 1 - dt * 3) + dh : this.spin + dh;
      if (abs(b.r) < .06) this.spin *= Math.max(0, 1 - dt * .6);
      this.flipT += dt; if (b.face !== this.face) { this.face = b.face; this.flipT = 0; }
      this.buf.push([this.t, b.sog, abs(b.heel) / D, b.body === 1]); while (this.buf.length && this.buf[0][0] < this.t - 5) this.buf.shift();
      const s = this.A > 120 ? b.face : sign(twa);                                                  // on a run the boom decides, not the stern
      if (s !== this.s && this.A > 2 && this.A < 178) {                                            // through the wind
        this.s = s;
        const kind = this.A < 90 ? 'tack' : 'gybe', old = this.buf.filter(q => q[0] < this.t - 1.2),
          inn = Math.max(.4, kind === 'tack' ? Math.max(0, ...old.map(q => q[1])) : old.reduce((n, q) => n + q[1], 0) / (old.length || 1)),
          w = this.buf.filter(q => q[0] > this.t - 2.5);
        if (this.man && (L.turns || L.id === 'penalty-turn')) this.mans.push(this.man);
        this.man = {
          kind, at: this.t, inn, sum: 0, n: 0, age: 0, ok: 0, heel: Math.max(0, ...w.map(q => q[2])), used: w.some(q => q[3]), rolled: false,
          kept: 0
        };
      }
      this.sgn = -s; const m = this.man;                                                            // sgn: side the bow points, +1 starboard of the wind
      if (m) {
        m.age += dt;
        if (m.age < 5) { m.sum += b.sog * dt; m.n += dt; }
        m.heel = Math.max(m.heel, abs(b.heel) / D);
        if (b.body === 1) m.used = true;
        if (m.used && b.squeeze > .35) m.rolled = true;
        const set = b.capsized ? false : abs(b.r) < .16 && abs(b.heel) < 12 * D && !b.body && (m.kind === 'tack' ? this.A > 35 : this.A < 174);
        m.ok = set ? m.ok + dt : 0;
        if (m.ok > .5 && m.age > 2.5) {
          m.kept = m.sum / Math.max(.1, m.n) / m.inn;
          if (this.kn > .4) this.mans.push(m);
          this.man = null;
          if (this.boats.length) this.tackGap = Math.max(0, this.gap());
        } else if (b.capsized) this.man = null;
      }
      (L.marks || []).forEach((p, i) => { this.near[i] = Math.min(this.near[i], this.dist(i)); });
      this.leeFor = b.rev > .8 ? (this.leeFor || 0) + dt : 0;
      if (this.leeFor > 2.5) {
        this.leeT += dt; this.leeV += this.kn * dt; this.leeD += window.targetSpeed(b.tws * KN, Math.PI, b.rig) * dt;
      }      // up to speed by the lee, against a dead run in the same wind
      if (b.capsized && !L.over && !this.wet) this.dunked++; this.wet = !!b.capsized;
    }
    /** Advance the level. Returns true when it is complete. */
    step(dt) {
      if (this.finished) return true;
      const { b, L, g } = this; this.t += dt; this.idle = false;
      if (L.count) this.clock += dt;
      this.sense(dt);
      if (this.boats.length) this.referee(dt);
      if (g.touched) { this.touched = true; g.touched = false; }
      if (L.gusts) this.gust(dt);
      this.soon = Math.max(0, this.soon - dt);
      if (L.swell) { this.riding = b.waveSlope < -.02 && this.kn > 1.12 * this.flat; if (this.riding) this.rideT += dt; }
      if (L.beach) this.shallow(dt);
      if (L.id === 'hold-your-place' && this.clock < -9) {
        const [l, w] = this.boats.map(o => o.b);
        this.inPlace = b.z > 2.2 && b.z < 8.8 && b.x > l.x + 1 && b.x < w.x - 1 && this.gap(0) > 1 && this.gap(1) > .8;
        if (this.inPlace) this.kept += dt;
      }
      if (L.count) {                                                                                // the start line runs along z = 0
        const p = window.COURSE, cross = this.pz >= 0 && b.z < 0 && b.x > p.pin[0] && b.x < p.boat[0];
        if (this.clock < 0 ? false : b.z < 0 && this.clock - dt < 0) this.early = true;
        if (cross && this.clock >= 0 && this.crossed === undefined) { this.crossed = this.clock; this.speed = this.kn / this.target; }
      }
      if ((L.id === 'round-the-leeward-buoy' || L.id === 'room-at-the-buoy') && this.i > 1 && this.exit === undefined && this.pz > -99 && b.x > 0 && b.z > -30
        && this.A < 70)
        this.exit = this.dist(0);
      const G = L.goals[this.i], ok = !this.foul && !!G.ok(this); this.px = b.x; this.pz = b.z;
      this.held = ok ? this.held + dt : Math.max(0, this.held - dt * 2);
      if (ok && this.held >= (G.hold || 0)) {
        this.i++; this.held = 0;
        if (L.goals[this.i] && L.goals[this.i].fresh) { this.spin = 0; this.mans = []; }
        if (this.i >= L.goals.length) { this.finished = true; return true; }
      }
      if ((this.trailT = (this.trailT || 0) + dt) > .25) { this.trailT = 0; this.trail.push([b.x, b.z]); if (this.trail.length > 700) this.trail.shift(); }
      return false;
    }
    get progress() {
      const G = this.L.goals[Math.min(this.i, this.L.goals.length - 1)];
      return clamp(G.bar ? G.bar(this) : G.hold ? this.held / G.hold : 0, 0, 1);
    }
    get tip() {
      if (this.foul) return this.foul;
      const no = this.L.lost && this.L.lost(this);
      if (no) return no;
      const G = this.L.goals[this.i];
      return G && G.tip ? G.tip(this) : '';
    }
    /** Gusts by appointment: a warning, seven seconds of wind, then a rest. */
    gust(dt) {
      const w = this.g.wind; if (this.b.capsized) { this.gustT = -7; w.hit = 1; w.sent = null; this.gustOn = false; return; }
      this.gustT += dt; const T = this.gustT, on = T >= 0 && T < 7.5; w.hit = 1 + .62 * smooth(0, .8, T) * (1 - smooth(6, 7.5, T));
      // where it is on the water: from its first edge, metres upwind of the boat, and how long it is
      w.sent = T < 11 ? [this.b.x, this.b.z, -T * 6.5, 7.5 * 6.5] : null;
      if (on && !this.gustOn) this.gustHeel = 0; this.gustOn = on; this.gustP = clamp(T / 7.5, 0, 1); if (on) this.gustHeel = Math.max(this.gustHeel, this.lee);
      this.gustSay = T < -3
        ? tr`Hold close-hauled. A gust is on its way`
        : T < 0 ? tr`Gust in ${Math.ceil(-T)}` : T < 1.2 ? tr`Ease` : T < 3 ? tr`Hike hard` : T < 7.5 ? tr`Trim back in as the boat speeds up` : '';
      if (T >= 7.5) {
        if (this.gustHeel < 24 && this.A < 70) { this.gustN++; this.worst = Math.max(this.worst, this.gustHeel); this.missed = false; } else this.missed = true;
        this.gustT = -6; this.gustP = 0;
      }
      if (this.missed && T < -3)
        this.gustSay = this.A >= 70 ? tr`Come back up to close-hauled for the next one` : tr`Too much heel that time. Ease sooner. Here comes another`;
    }
    result() { const [s, text] = this.L.score(this); return this.dunked ? [1, tr`You got there, with a swim on the way. ` + text] : [s, text]; }

    /* ---------- the demonstrator's hands ---------- */
    hands() {
      const R = this, g = this.g, b = this.b, flip = () => g.assist.push ? -1 : 1, until = (u, max) => {
        let t = 0;
        const f = typeof u === 'function' ? u : () => t >= u;
        return () => { t += R.dt; return !f(R) && t < (max || (typeof u === 'function' ? 25 : 1e9)); };
      };
      return {
        brief: this.brief, rig: b.rig, k: this.k, hail() { g.shout(); }, step(n) { R.stepN = n; }, body(on) { g.body(on); }, right() { b.rightUp(); },
        set(id, v, rate = .55) { R.wants[id] = { v, rate }; }, trim(rate = .5) { R.wants.sheet = { v: null, rate }; },
        *wait(u, max) { const more = until(u, max); do { g.pad = undefined; yield; } while (more()); },
        /** Steer to an angle off the wind; negative is starboard tack. */
        *sail(a, u, gain = 1, max) {
          const more = until(u, max);
          do {
            const A = typeof a === 'function' ? a(R) : a, e = wrap(b.windFrom + A * D - b.heading);
            g.pad = clamp((2.6 * e - 1.15 * b.r) * 2 / (clamp(b.u, .8, 5) + .6) + b.bal / (38 * D), -.8 * gain, .8 * gain) * flip();
            yield;
          } while (more());
        },
        *turn(dir, u, hard = .85, max) { const more = until(u, max); do { g.pad = dir ? dir * hard * flip() : 0; yield; } while (more()); },
        /** Let go of the helm and let the boat settle, as a player would. */
        *settle() { const more = until(r => !r.man && !g.turn, 9); do { g.pad = undefined; yield; } while (more()); }
      };
    }
    /** How fast to play the demonstration, dt being time on the screen. Every step gets a few seconds at normal speed; then a long straight stretch is run through quickly. Turns never are, nor, in a level with near, anything with the other boat that close. */
    pace(dt) {
      const slow = this.L.slow, b = this.b; if (this.stepN !== this.pacedN) { this.pacedN = this.stepN; this.seen = 0; } this.seen += dt;
      const calm = !slow && this.seen > 3 && !this.g.turn && !this.man && abs(b.r) < .16 && !b.capsized && !(this.L.near && this.away() < this.L.near);
      this.fast = clamp((this.fast || 1) + (calm ? 2 : -8) * dt, 1, 3);
      return slow || this.fast;
    }
    /** One frame of the demonstration. Returns true when it is over. */
    act(dt) {
      this.dt = dt; if (this.script.next().done) return true; const c = this.c;
      for (const id in this.wants) {
        const { v, rate } = this.wants[id], to = v === null ? this.b.idealSheet() : v;
        if (!this.b.capsized || v !== null) this.g.setCtl(id, c[id] + clamp(to - c[id], -rate * dt, rate * dt));
      }
      return false;
    }
  }
  window.LEVELS = LEVELS; window.LevelRun = Run; window.SchoolWater = Water;
})();
