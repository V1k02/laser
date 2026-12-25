/* Training: every level explains one skill, shows it being sailed, then hands over the boat.
 * The demonstration is a virtual player: it uses the same tiller, ropes and body weight as you do, on the same physics.
 */
(function () {
  'use strict';
  const P = window.Phys, { D, KN, clamp, wrap, smooth } = P, abs = Math.abs, sign = Math.sign;
  const pct = x => Math.round(x * 100) + '%', by = (v, a, b) => v <= a ? 3 : v <= b ? 2 : 1, over = (v, a, b) => v >= a ? 3 : v >= b ? 2 : 1;
  const inTime = (a, b) => r => [by(r.t, a, b), tr`Done in ${Math.round(r.t)} seconds.`];
  const turned = (kind, a, b) => r => { const k = r.mans.filter(m => m.kind === kind).slice(-2), v = k.reduce((s, m) => s + m.kept, 0) / (k.length || 1); return [over(v, a, b), kind === 'tack' ? tr`You kept ${pct(Math.min(v, 1))} of your speed through each tack.` : tr`You kept ${pct(Math.min(v, 1))} of your speed through each gybe.`]; };
  const upwind = r => r.A > 37 && r.A < 57 && r.kn > .75 * r.target;

  /* ---------- the other boats: same physics, sailing a part ---------- */
  /* Rules: Racing Rules of Sailing 2025-2028. A part steers o.want (degrees off the wind) and may ask for o.pace, m/s, so that the boats meet whatever the player's speed is. */
  const near = (o, r) => Math.hypot(o.b.x - r.b.x, o.b.z - r.b.z);
  /** On a collision course until close by, then steady: she stays level with the player, seen across the wind. */
  function rung(o, r) { if (near(o, r) > 24 && !o.off) o.pace = clamp(r.b.sog + .16 * (o.b.z - r.b.z), 1, 2.9); else o.off = true; }
  /** On port: goes behind the player in good time. */
  function ducks(o, r) { const [f, u] = r.see(o.b, r.b); if (!o.duck) { rung(o, r); if (near(o, r) < 27) o.duck = true; } else if (!o.passed) { const b = r.b, t = clamp(near(o, r) / 3.6, 0, 6), x = b.x + Math.sin(b.cog) * b.sog * t - Math.sin(b.heading) * 5.5, z = b.z - Math.cos(b.cog) * b.sog * t + Math.cos(b.heading) * 5.5; o.want = clamp(wrap(Math.atan2(x - o.b.x, -(z - o.b.z)) - o.b.windFrom) / D, 46, 120); if (o.b.x > b.x + 1.5 && near(o, r) > 4) { o.passed = true; o.want = 46; } } }
  /** Sails level with the player to leeward, comes up slowly, holds it, goes back down. o.luff runs from 0 to 1. */
  function luffs(o, r, h) { const [f] = r.see(r.b, o.b); o.pace = clamp(r.b.sog + .35 * f, 1.2, 3.6); o.luff = o.luff || 0; if (r.i > 0 && !r.idle) { o.T = (o.T || 0) + h; o.want = o.T < 9 ? -95 + 43 * smooth(1, 9, o.T) : o.T < 13 ? -52 : Math.max(-95, -52 - 5 * (o.T - 13)); o.luff = Math.min(1, o.T / 13); } }
  function plods(o, r) { o.pace = Math.min(2.4, .73 * r.target / KN); }
  /** To the buoy, round it close, away upwind. */
  function rounds(o, r) { const b = o.b, d = Math.hypot(b.x, b.z); if (d < 12.6 || Math.hypot(r.b.x, r.b.z) < 12.6) o.zone = true; const to = (x, z) => wrap(Math.atan2(x - b.x, -(z - b.z)) - b.windFrom) / D; o.leg = o.leg || 0; if (!o.leg && b.z > -3) o.leg = 1; if (o.leg === 1 && b.z > 1.5) o.leg = 2; if (o.leg === 2 && b.x > -1) o.leg = 3; o.want = [clamp(Math.abs(to(-4.6, -1)), 120, 179), 110, 62, 46][o.leg]; o.pace = o.leg ? undefined : 2.2; }
  /** Close-hauled for the end of the line, over it just after the gun. */
  function starts(o, r) { const c = r.clock ?? -18, d = Math.hypot(o.b.x - 32, o.b.z + 1), t = Math.max(.6, 1.2 - c); if (c < 1 && o.b.z > -1) o.pace = clamp(d / t, .5, 2.7); else o.pace = undefined; o.want = o.b.z > 0 ? clamp(wrap(Math.atan2(32 - o.b.x, 1 + o.b.z) - o.b.windFrom) / D, -56, -43) : -46; }
  /** Keeps her shadow on the player until the player does something about it. */
  function covers(o, r) { if (o.out || r.i > 0 && !r.idle && (abs(r.A - abs(o.q.a)) > 13 || sign(r.b.twa) === sign(o.q.a))) { o.out = true; o.pace = undefined; o.want = abs(o.q.a) > 90 && near(o, r) < 18 ? sign(o.q.a) * 179 : o.q.a; return; } /* she is behind, so she keeps clear */ const S = P.shadow(o.b), up = Math.abs(o.q.a) < 90 ? 12 : 13.5, x = r.b.x - S.dx * up, z = r.b.z - S.dz * up, sh = Math.sin(o.b.heading), ch = Math.cos(o.b.heading), f = (x - o.b.x) * sh - (z - o.b.z) * ch, s = (x - o.b.x) * ch + (z - o.b.z) * sh; o.pace = clamp(r.b.sog + .5 * f, .8, 3.4); o.want = o.q.a + clamp(s * 4, -9, 9); }
  /** Comes on port and tacks close to leeward, ahead of the player. */
  function leebows(o, r) {
    const [f, u] = r.see(o.b, r.b); if (!o.tack) { if (r.b.x - o.b.x > 15) o.pace = clamp(r.b.sog + .22 * (o.b.z - r.b.z + 3), 1, 3); if (r.b.x - o.b.x < 14.5) { o.tack = true; o.want = -46; o.pace = undefined; } return; }
    if (!o.done && o.b.twa > 34 * D && Math.abs(o.b.r) < .3) o.done = true; if (o.done && r.i < 1) { o.pace = clamp(r.b.sog + .5 * (5 - f), .8, 3.3); o.want = -46 + clamp((u + 5) * -3, -7, 7); } else if (o.done) o.pace = undefined;
  }
  function runs(o, r) { const v = Math.min(2.6, .84 * r.target / KN); o.cap = v * (1 - 1.5 * o.b.dirty); o.pace = Math.min(o.cap, 3); }

  class Traffic {
    constructor(run, q, i, rig, from) { this.run = run; this.q = q; this.i = i; this.name = ['Tern', 'Dunlin', 'Plover'][i]; this.b = new P.Boat({ x: q.at[0], z: q.at[1], heading: wrap(from + q.a * D), rig }); this.b.settle(from); this.b.windFrom = from; this.b.u = this.b.sog = q.u; this.b.cog = this.b.heading; this.b.twa = wrap(from - this.b.heading); this.b.awa = this.b.twa * .7; this.want = q.a; }
    get A() { return abs(this.b.twa) / D; }
    act(h, wind) {
      const b = this.b, c = b.ctl, R = this.run; Object.assign(c, P.rigGuide(wind.mean * KN, b.twa, b.rig)); c.autoSheet = true; if (b.capsized) { if (b.capsized > 3) b.rightUp(); return; }
      this.q.act(this, R, h); const to = b.windFrom + this.want * D; b.assist = abs(b.twa) < 42 * D && sign(b.twa) !== -sign(this.want) ? 1 : 0; P.helm(b, to);
      if (this.pace !== undefined) b.u += clamp(this.pace - b.u, -.7 * h, .5 * h);
    }
  }

  /** Drawn on the water in training only: a boat's wind shadow, and the zone around a buoy. */
  class Water {
    constructor(scene) {
      const T = window.THREE, mat = o => new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, fog: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -300, ...o }), N = this.N = 22, M = this.M = 8; this.g = new T.Group(); scene.add(this.g);
      const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = 64; c.height = 128; const I = q.createImageData(64, 128);
      for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const u = (x / 63 - .5) * 3.4, d = y / 127, k = (y * 64 + x) * 4; I.data.set([214, 40, 24, 255 * .62 * Math.exp(-u * u) * smooth(0, .07, d) * Math.pow(1 - d, .6)], k); } q.putImageData(I, 0, 0);
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.flipY = false; tex.premultiplyAlpha = false;
      const grid = (n, m) => { const g = new T.BufferGeometry(), uv = [], ix = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { uv.push(j / m, i / n); if (i < n && j < m) { const a = i * (m + 1) + j; ix.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); } } g.setAttribute('position', new T.BufferAttribute(new Float32Array((n + 1) * (m + 1) * 3), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; };
      this.shade = new T.Mesh(grid(N, M), mat({ map: tex })); this.ring = new T.Mesh(grid(72, 1), mat({ color: 0xffffff, opacity: .8 })); for (const m of [this.shade, this.ring]) { m.frustumCulled = false; m.renderOrder = 3; this.g.add(m); }
    }
    /** from: the boat whose shadow to show. zone: [x, z, radius] */
    update(from, zone, sea) {
      this.shade.visible = !!from && !from.capsized; this.ring.visible = !!zone;
      if (this.shade.visible) { const S = P.shadow(from), p = this.shade.geometry.attributes.position; let k = 0; for (let i = 0; i <= this.N; i++) { const d = S.len * i / this.N, w = S.half(d) * 1.7; for (let j = 0; j <= this.M; j++) { const c = (j / this.M * 2 - 1) * w, x = from.x + S.dx * d + S.dz * c, z = from.z + S.dz * d - S.dx * c; p.setXYZ(k++, x, sea.height(x, z) + .1, z); } } p.needsUpdate = true; }
      if (zone) { const p = this.ring.geometry.attributes.position; let k = 0; for (let i = 0; i <= 72; i++) for (const r of [zone[2] - .16, zone[2] + .16]) { const a = i / 72 * Math.PI * 2, x = zone[0] + Math.sin(a) * r, z = zone[1] + Math.cos(a) * r; p.setXYZ(k++, x, sea.height(x, z) + .1, z); } p.needsUpdate = true; }
    }
  }

  const LEVELS = [
    { group: tr`First steps`, id: 'find-the-wind', name: tr`Find the wind`, line: tr`The no-go zone and sailing close-hauled`, kn: 9, a: -90,
      why: tr`No boat can sail straight into the wind. Inside about 40° either side of it the sail only flaps: that is the no-go zone. The closest course that still works is called close-hauled.`,
      steps: [tr`Start across the wind, on a beam reach.`, tr`Turn slowly toward the wind.`, tr`When the front edge of the sail shakes, you are too close.`, tr`Turn away a few degrees until it fills again. That is close-hauled.`],
      goals: [{ t: tr`Turn toward the wind until the sail shakes`, ok: r => r.A < 36, tip: r => tr`The red zone on the dial is the no-go zone` }, { t: tr`Turn away until the sail fills, then hold that course`, hold: 5, ok: r => r.A > 37 && r.A < 57 && r.kn > .6 * r.target, tip: r => r.A <= 37 ? tr`Too close. Turn away from the wind` : r.A >= 57 ? tr`Too far off. Turn toward the wind` : tr`That is close-hauled. Keep it there` }],
      *demo(d) { d.step(0); yield* d.sail(-90, 3.5); d.step(1); yield* d.sail(-68, 2.5, .5); yield* d.sail(-48, 2.5, .5); yield* d.sail(-31, r => r.A < 34, .6); d.step(2); yield* d.sail(-31, 1.6); d.step(3); yield* d.sail(-49, r => r.done > 1, 1, 24); yield* d.sail(-47, 1.5); }, score: inTime(45, 75) },

    { group: tr`First steps`, id: 'stop-and-go', name: tr`Stop and go`, line: tr`Lying-to: the way to stop anywhere`, kn: 9, a: -60, manual: ['sheet'],
      why: tr`A dinghy has no brake. To stop, point it on a close reach and let the sheet go. The sail flaps, the power is gone and you drift quietly. Pull the sheet in and you are off again. This is called lying-to.`,
      steps: [tr`Sail a close reach: the wind about 60° off the bow.`, tr`Let the sheet right out. The sail flaps and the boat slows.`, tr`Keep the bow where it is. Turning into the wind would leave you stuck.`, tr`Pull the sheet in until the sail fills, and go.`],
      goals: [{ t: tr`Let the sheet right out and stop`, hold: 2, ok: r => r.kn < 1.1 && r.A > 38 && r.A < 88, tip: r => r.A < 42 ? tr`Turn away from the wind a little` : r.A > 80 ? tr`Turn toward the wind, back to a close reach` : r.c.sheet > .2 ? tr`Sheet right out` : tr`Now wait. Keep the bow steady` }, { t: tr`Sheet in and get going again`, ok: r => r.kn > 3 && r.A < 95, tip: r => r.A < 42 ? tr`Turn away from the wind a little` : tr`Pull in until the sail stops flapping` }],
      *demo(d) { d.step(0); yield* d.sail(-60, 3); d.step(1); d.set('sheet', 0); yield* d.sail(-60, 4); d.step(2); yield* d.sail(-60, r => r.done > 0); yield* d.sail(-60, 1.5); d.step(3); d.trim(); yield* d.sail(-60, r => r.kn > 3.4, 1, 14); }, score: inTime(35, 60) },

    { group: tr`First steps`, id: 'trim-the-sail', name: tr`Trim the sail`, line: tr`When in doubt, let it out`, kn: 10, a: -90, manual: ['sheet'], ctl: { sheet: .95 },
      why: tr`A sail pulled in too far looks full but is stalled, and the boat only leans and drags. Let it out until the front edge just shakes, then pull in until it just stops. Every time you change course, trim again.`,
      steps: [tr`The sheet is in too tight here. The boat is slow.`, tr`Ease until the front edge of the sail begins to shake.`, tr`Pull in slowly until the shaking just stops.`, tr`Turn away from the wind and the sail needs easing again.`],
      goals: [{ t: tr`Ease the sheet until the sail starts to shake`, ok: r => r.b.flap > .22 && r.A > 65, tip: r => tr`Let the sheet out` }, { t: tr`Pull in until it just stops shaking`, hold: 3, ok: r => r.trimmed && r.A > 65, tip: r => r.off > 0 ? tr`A little too tight. Ease` : tr`Still shaking. Pull in` }, { t: tr`Turn away to a broad reach and trim again`, hold: 4, ok: r => r.trimmed && r.A > 115 && r.A < 155, tip: r => r.A <= 115 ? tr`Turn away from the wind` : r.A >= 155 ? tr`Too far. Turn back toward the wind a little` : r.off > .1 ? tr`Ease the sheet` : r.off < -.1 ? tr`Pull in a little` : tr`Nicely trimmed` }],
      *demo(d) { d.step(0); yield* d.sail(-90, 3); d.step(1); d.set('sheet', 0, .22); yield* d.sail(-90, r => r.done > 0, 1, 9); yield* d.sail(-90, 1); d.step(2); d.trim(.2); yield* d.sail(-90, r => r.done > 1, 1, 9); d.step(3); d.trim(); yield* d.sail(-132, r => r.done > 2, .5, 16); }, score: inTime(40, 75) },

    { group: tr`First steps`, id: 'sail-downwind', name: tr`Sail downwind`, line: tr`Boom out, daggerboard up`, kn: 10, a: -95, manual: ['sheet', 'board'],
      why: tr`On a run the wind comes from behind and simply pushes. The boom goes right out so the sail catches as much as it can. The daggerboard is no longer needed to stop you sliding sideways, so lift it part way: less drag, and the boat trips over it less.`,
      steps: [tr`Turn away from the wind until it is almost behind you.`, tr`Ease the sheet as you turn, until the boom is right out.`, tr`Lift the daggerboard about half way.`, tr`Stay a little off dead downwind so the boom cannot swing across by surprise.`],
      goals: [{ t: tr`Turn onto a run`, ok: r => r.A > 150, tip: r => tr`Turn away from the wind and ease the sheet` }, { t: tr`Boom right out`, ok: r => r.c.sheet < .3, tip: r => tr`Let the sheet out` }, { t: tr`Lift the daggerboard half way`, ok: r => r.c.board < .62, tip: r => window.TOUCH_UI ? tr`Press Board, then slide it up` : tr`Hold N, or press Daggerboard and slide it up` }, { t: tr`Hold the run`, hold: 7, ok: r => r.A > 146 && r.A < 176 && r.c.sheet < .36, tip: r => r.A >= 176 ? tr`Too straight. The boom could swing across` : r.A <= 146 ? tr`Turn away from the wind` : tr`Steady` }],
      *demo(d) { d.step(0); yield* d.sail(-95, 2); d.trim(.45); d.step(1); yield* d.sail(-163, r => r.A > 152, .5); d.set('sheet', .14); yield* d.sail(-163, 2.5); d.step(2); d.set('board', .45, .3); yield* d.sail(-163, 3); d.step(3); yield* d.sail(-163, 8); }, score: inTime(40, 70) },

    { group: tr`Turning`, id: 'tack', name: tr`Tack#turn`, line: tr`Turn the bow through the wind`, kn: 10, a: -46,
      why: tr`To get upwind you zigzag, and a tack is the corner of the zigzag. The bow swings through the no-go zone and the sail fills on the other side. For a few seconds there is no power, so the boat has to coast through on its speed.`,
      steps: [tr`Sail close-hauled with good speed. A slow boat stops half way.`, tr`Check the water is clear, then turn into the wind and keep turning.`, tr`As the boom comes across, duck and cross to the new side, facing forward.`, tr`Stop turning when the sail fills, about 90° from your old course, and build speed.`],
      goals: [{ t: tr`Sail close-hauled at good speed`, hold: 2, ok: upwind, tip: r => r.A >= 57 ? tr`Turn toward the wind` : tr`Build speed` }, { t: tr`Tack: turn through the wind to the other side`, ok: r => r.count('tack') > 0, tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : tr`Hold the turn toward the wind` }, { t: tr`Get your speed back, then tack again`, ok: r => r.count('tack') > 1, tip: r => r.kn < .75 * r.target ? tr`Build speed first` : tr`Now tack back` }],
      *demo(d) { d.step(0); yield* d.sail(-46, r => r.done > 0, 1, 8); yield* d.sail(-46, 1); d.step(1); yield* d.turn(1, r => r.A < 8); d.step(2); yield* d.turn(1, r => r.s < 0 && r.A > 20); d.step(3); yield* d.settle(); yield* d.sail(46, 3); d.step(1); yield* d.turn(-1, r => r.A < 8); d.step(2); yield* d.turn(-1, r => r.s > 0 && r.A > 20); d.step(3); yield* d.settle(); yield* d.sail(-46, 2); }, score: turned('tack', .62, .5) },

    { group: tr`Turning`, id: 'gybe', name: tr`Gybe#turn`, line: tr`Turn the stern through the wind`, kn: 9, a: -140,
      why: tr`Downwind you change sides by turning the stern through the wind. The sail is powered the whole time, so the boom crosses fast. Go in with speed: the faster you sail downwind, the less wind is left in the sail. Keep the boat flat.`,
      steps: [tr`Turn away onto a broad reach and get up to speed.`, tr`Check behind you, then keep turning away from the wind, smoothly.`, tr`The boom flies across. Duck, and cross to the new side.`, tr`Straighten up straight away. Turning on too far is what tips boats in.`],
      goals: [{ t: tr`Get up to speed on a broad reach`, hold: 2, ok: r => r.A > 125 && r.kn > .75 * r.target, tip: r => r.A <= 125 ? tr`Turn away from the wind` : tr`Build speed` }, { t: tr`Gybe: turn away until the boom crosses`, ok: r => r.count('gybe') > 0, tip: r => r.turning ? tr`Boom across. Let go and straighten up` : tr`Keep turning away from the wind` }, { t: tr`Gybe back the other way`, ok: r => r.count('gybe') > 1, tip: r => r.kn < .7 * r.target ? tr`Build speed first` : tr`Turn away from the wind again` }],
      *demo(d) { d.step(0); yield* d.sail(-145, r => r.done > 0, 1, 9); yield* d.sail(-150, 1); d.step(1); yield* d.turn(-1, r => r.s < 0, .75); d.step(2); yield* d.turn(-1, r => r.flipped, .6, 3); d.step(3); yield* d.settle(); yield* d.sail(150, 4); d.step(1); yield* d.turn(1, r => r.s > 0, .75); d.step(2); yield* d.turn(1, r => r.flipped, .6, 3); d.step(3); yield* d.settle(); yield* d.sail(-150, 2); }, score: turned('gybe', .78, .62) },

    { group: tr`Turning`, id: 'get-out-of-irons', name: tr`Get out of irons`, line: tr`Stuck facing the wind? Sail backwards`, kn: 9, a: 3, u: 0, stuck: true, body: 'push', ctl: { sheet: .2 },
      why: tr`A tack that runs out of speed leaves you in irons: stopped, pointing at the wind, with a rudder that does nothing. So give it some water flow, backwards. Push the boom out against the wind and the boat slides astern. In reverse the rudder works the other way round.`,
      steps: [tr`You are stopped, head to wind. Turning does nothing.`, tr`Push the boom out by hand and hold it. The boat starts to move backwards.`, tr`Now steer, and the bow goes the other way: boom out to the right, steer left, and the bow swings right.`, tr`When the bow is well off the wind, let the boom go, straighten up and sail off.`],
      goals: [{ t: tr`Push the boom out and slide backwards`, ok: r => r.b.push && r.b.u < -.45, tip: r => window.TOUCH_UI ? tr`Hold the button to push the boom out` : tr`Hold X to push the boom out` }, { t: tr`Keep the boom out and back the bow off the wind`, ok: r => r.A > 42, tip: r => !r.b.push ? tr`Keep holding the boom out` : r.c.tiller * r.b.push > -.3 ? r.b.push > 0 ? tr`Steer left. The bow will swing right` : tr`Steer right. The bow will swing left` : tr`That is it. Going backwards, the rudder works in reverse` }, { t: tr`Let the boom go and sail away`, ok: r => !r.b.push && r.kn > 2.4 && r.b.u > 0, tip: r => r.b.push ? tr`Let go of the boom` : r.A < 45 ? tr`Turn away from the wind` : tr`Straighten up and wait for speed` }],
      *demo(d) { d.step(0); yield* d.turn(0, 2.5); d.step(1); d.body(true); yield* d.turn(0, r => r.done > 0, 0, 6); d.step(2); yield* d.turn(-1, r => r.A > 48, .9, 12); d.step(3); d.body(false); yield* d.sail(65, r => r.done > 2, .7, 12); yield* d.sail(65, 2); }, score: inTime(24, 45) },

    { group: tr`Turning`, id: 'right-a-capsize', name: tr`Right a capsize`, line: tr`Everybody swims sooner or later`, kn: 10, a: -80, over: true, manual: ['sheet', 'vang', 'board'], ctl: { sheet: .8, vang: .6, board: .35 },
      why: tr`First rule: stay with the boat. Free the ropes before you pull it up, or the sail fills at once and throws you straight back in. The daggerboard is your lever, so it has to be all the way out.`,
      steps: [tr`Let the mainsheet run free.`, tr`Let the vang off, so the boom can swing.`, tr`Push the daggerboard all the way down. It is what you stand on.`, tr`Climb on the board, lean back and hold the edge of the deck. Boats like this swing toward the wind as they come up.`, tr`Slide back in, sort yourself out, then sheet in and go.`],
      goals: [{ t: tr`Let the mainsheet out`, ok: r => r.c.sheet < .25, tip: r => tr`Sheet out first` }, { t: tr`Let the vang off`, ok: r => r.c.vang < .3, tip: r => window.TOUCH_UI ? tr`Press Vang, then slide it up` : tr`Hold F, or press Vang and slide it up` }, { t: tr`Daggerboard all the way down`, ok: r => r.c.board > .9, tip: r => window.TOUCH_UI ? tr`Press Board, then slide it down` : tr`Hold B, or press Daggerboard and slide it down` }, { t: tr`Climb on the daggerboard and right the boat`, ok: r => !r.b.capsized, tip: r => r.b.righting ? tr`Lean back. Here it comes` : window.TOUCH_UI ? tr`Press the red button` : tr`Press Space` }, { t: tr`Sheet in and sail away`, ok: r => r.kn > 2.4 && !r.b.capsized, tip: r => r.A < 45 ? tr`Turn away from the wind` : tr`Pull the sheet in until the sail fills` }],
      *demo(d) { d.step(0); yield* d.wait(1.2); d.set('sheet', .05); yield* d.wait(1.8); d.step(1); d.set('vang', .15); yield* d.wait(2); d.step(2); d.set('board', 1); yield* d.wait(2); d.step(3); d.right(); yield* d.wait(r => r.done > 3, 7); d.step(4); d.trim(.3); yield* d.sail(-75, r => r.done > 4, .8, 14); yield* d.sail(-75, 1.5); }, score: inTime(38, 70) },

    { group: tr`Around the buoys`, id: 'beat-to-a-buoy', name: tr`Beat to a buoy`, line: tr`Zigzag upwind and pick your last tack`, kn: 11, a: -46, at: [0, 0], marks: [[0, -72]], span: 110, mid: [0, -35],
      why: tr`A buoy straight upwind can only be reached by zigzagging. Every tack costs a little, so use few of them. The one that matters most is the last: tack when the buoy is square off your shoulder, just past 90° to the side, and you will reach it.`,
      steps: [tr`Sail close-hauled. The buoy is off to one side.`, tr`Keep going until the buoy is a little more than 90° to your side.`, tr`Tack. Now you point at it, or just above it.`, tr`If you still can’t reach it, do not pinch. Tack twice more instead.`],
      goals: [{ t: tr`Tack upwind and reach the buoy`, mark: 0, ok: r => r.dist(0) < 9, tip: r => { const g = abs(r.bearing(0)); return r.A > 60 ? tr`Turn back up to close-hauled` : g > 92 ? tr`The buoy is square to your side. Tack now` : g > 25 ? tr`Keep going. Tack when the buoy is just past 90° to the side` : tr`You are pointing at it. Hold this course`; } }],
      *demo(d) { d.step(0); yield* d.sail(-46, 3.5); d.step(1); yield* d.sail(-46, r => abs(r.bearing(0)) > 98, 1, 60); d.step(2); yield* d.turn(1, r => r.s < 0 && r.A > 20); yield* d.settle(); d.step(3); yield* d.sail(r => Math.max(44, r.to(0)), r => r.done > 0, 1, 60); }, score: inTime(62, 95) },

    { group: tr`Around the buoys`, id: 'round-the-windward-buoy', name: tr`Round the windward buoy`, line: tr`From a beat to a run, buoy on your left`, kn: 10, a: -46, at: [27, 14.5], marks: [[0, 0]], span: 70, mid: [0, 4], manual: ['sheet', 'board'], lost: r => !r.i && r.b.x < -8 ? tr`You went past below the buoy. Press Restart and aim higher` : '',
      why: tr`At the top of the course you turn from close-hauled to a run. The boat only wants to turn away from the wind when it is flat and the sail is eased. If it heels with the sheet in tight, it fights you and heads back up.`,
      steps: [tr`Aim one boat length to the side of the buoy. Never pinch at it.`, tr`As the buoy comes level, ease the sheet and keep the boat flat.`, tr`Turn away smoothly, easing all the way round.`, tr`Once you are running, lift the daggerboard half way.`],
      goals: [{ t: tr`Pass above the buoy, leaving it on your left`, mark: 0, ok: r => r.passed(0, 'above'), tip: r => r.A > 60 ? tr`Turn back up toward the wind` : tr`Aim just to the right of the buoy` }, { t: tr`Ease the sheet and turn away around it`, mark: 0, ok: r => r.A > 135 && r.b.x < 0, tip: r => r.c.sheet > .5 ? tr`Ease the sheet as you turn` : tr`Keep turning away from the wind` }, { t: tr`Run past it with the boom out and the daggerboard half up`, ok: r => r.b.z > 8 && r.c.board < .65 && r.c.sheet < .45, tip: r => r.c.sheet >= .45 ? tr`Ease the sheet` : r.c.board >= .65 ? tr`Lift the daggerboard half way` : tr`Keep running` }],
      *demo(d) { d.step(0); d.trim(); yield* d.sail(r => Math.min(-45, r.to([3.6, -3.2])), r => r.b.x < 6 && r.b.z < 2, 1, 40); yield* d.sail(-46, r => r.done > 0, 1, 10); d.step(1); d.trim(.6); yield* d.sail(-90, .7, .8); d.step(2); yield* d.sail(-168, r => r.A > 150, .85, 9); d.step(3); d.set('board', .45, .4); yield* d.sail(-168, r => r.done > 2, 1, 14); yield* d.sail(-168, 1.5); }, score: r => { const n = r.near[0]; return r.touched ? [1, tr`You touched the buoy. In a race that costs a One-Turn Penalty.`] : [by(n, 7, 11), tr`Closest point ${num(n, 1)} m from the buoy, without touching it.`]; } },

    { group: tr`Around the buoys`, id: 'round-the-leeward-buoy', name: tr`Round the leeward buoy`, line: tr`Wide in, tight out`, kn: 10, a: 171, at: [-13, -34], marks: [[0, 0]], span: 70, mid: [0, -8], manual: ['sheet', 'board'], ctl: { board: .4, sheet: .15 }, lost: r => r.i < 3 && r.b.x > 2 && r.b.z < 0 && r.near[0] < 30 ? tr`You cut inside the buoy. Press Restart and go wider` : r.i < 3 && (r.b.z > 45 || r.b.x < -60) ? tr`Too far away now. Press Restart` : '',
      why: tr`Turning tightly right at the buoy leaves you far below it when you come out. So start wide and finish close: you leave the buoy already close-hauled, right beside it, and nobody can slip in between. Get your jobs done before the turn, not in it.`,
      steps: [tr`Daggerboard down well before the buoy.`, tr`Come in wide, two or three boat lengths to the side.`, tr`Turn gradually and pull the sheet in at the same rate as you turn.`, tr`Pass close to the buoy as you reach close-hauled, then hike and go.`],
      goals: [{ t: tr`Daggerboard down before you get there`, mark: 0, ok: r => r.c.board > .9, tip: r => window.TOUCH_UI ? tr`Press Board, then slide it down` : tr`Hold B` }, { t: tr`Go past wide, with the buoy on your left`, mark: 0, ok: r => r.b.z > -3 && r.b.x < -4, tip: r => r.b.x > -7 ? tr`Wider. Leave room to turn` : tr`Good line. Start turning as the buoy comes level` }, { t: tr`Turn left and sheet in, out close to the buoy`, mark: 0, ok: r => r.b.x > 0 && r.b.z > 0 && r.A < 66 && r.s < 0, tip: r => r.off < -.2 ? tr`Turn left and pull the sheet in` : tr`Keep turning, up to close-hauled` }, { t: tr`Hold close-hauled and leave the buoy behind`, hold: 2.5, ok: r => r.A > 36 && r.A < 66 && r.s < 0, tip: r => r.off < -.15 ? tr`Sheet in` : tr`Hike and go` }],
      *demo(d) { d.step(0); d.set('board', 1); yield* d.sail(172, 2.5); d.step(1); yield* d.sail(r => r.to([-8.5, -2]), r => r.b.z > -4.5, 1, 30); d.step(2); d.trim(.55); yield* d.sail(105, r => r.b.z > 1.5 || r.b.x > -3, .7, 8); yield* d.sail(50, r => r.A < 60, .7, 12); d.step(3); yield* d.sail(46, r => r.done > 3, 1, 12); yield* d.sail(46, 2); }, score: r => { const e = r.exit || 20; return r.touched ? [1, tr`You touched the buoy. In a race that costs a One-Turn Penalty.`] : [by(e, 6.5, 10), tr`You came out ${num(e, 1)} m from the buoy. One boat length is 4.2 m.`]; } },

    { group: tr`Around the buoys`, id: 'start-on-the-gun', name: tr`Start on the gun`, line: tr`Wait, then hit the line at full speed`, kn: 10, a: -58, at: [10, 21], line_: true, span: 95, mid: [0, 4], manual: ['sheet'], ctl: { sheet: 0 }, u: .3, count: 30,
      why: tr`You may not be over the line before the gun, and being late at full speed is no better than being early. So wait just below the line with the sail flapping, and leave yourself room to accelerate. A dinghy needs about eight seconds to get going.`,
      steps: [tr`Wait below the line, on a close reach with the sheet eased.`, tr`Creep forward with a little sheet if you slip too far back.`, tr`With about ten seconds left, sheet in and build speed.`, tr`Come up to close-hauled and cross just after the gun.`],
      goals: [{ t: tr`Cross the line just after the gun`, ok: r => r.crossed !== undefined, tip: r => r.clock < -11 ? (r.b.z < 9 ? tr`Very close to the line. Sheet right out` : r.b.z > 30 ? tr`Drifting back. A little sheet to creep forward` : tr`Hold here with the sail flapping`) : r.clock < 0 ? (r.b.z < 4 ? tr`Careful. Not over yet` : tr`Sheet in and go`) : r.b.z < 0 ? tr`Over early. Go back below the line and start again` : tr`Go, go` }],
      *demo(d) { d.step(0); const pace = r => window.targetSpeed(10, 47 * D, r.b.rig) / window.targetSpeed(10, 47 * D); yield* d.sail(-58, r => r.clock > -22 / pace(r)); d.step(1); yield* d.sail(-58, r => { d.set('sheet', r.b.z > 24 ? .4 : 0); const v = pace(r); return r.clock > -r.b.z / 1.55 / v - 5.4 / v - .5; }   /* a smaller sail needs a longer run */); d.step(2); d.trim(.5); yield* d.sail(-56, 3); d.step(3); yield* d.sail(-47, r => r.done > 0, 1, 20); yield* d.sail(-47, 2.5); }, score: r => { if (r.early) return [1, tr`You were over early and had to restart. Crossed ${num(r.crossed, 1)} seconds after the gun.`]; const s = Math.min(by(r.crossed, 2, 5), over(r.speed, .75, .55)); return [s, tr`Crossed ${num(r.crossed, 1)} seconds after the gun at ${pct(Math.min(1, r.speed))} of full speed.`]; } },

    { group: tr`Around the buoys`, id: 'penalty-turn', name: tr`Penalty turn`, line: tr`One tack and one gybe, same direction`, kn: 10, a: -46,
      why: tr`Touch a buoy and you owe a One-Turn Penalty: one tack and one gybe, turning the same way all through. Break a right-of-way rule and you owe two turns. Get clear of other boats first, then spin promptly.`,
      steps: [tr`Sail clear, with speed on.`, tr`Tack, and keep the helm over.`, tr`Turn on down away from the wind, straight into the gybe.`, tr`Keep turning until you are close-hauled again.`],
      goals: [{ t: tr`Turn a full circle without changing direction`, bar: r => abs(r.spin) / 325, ok: r => abs(r.spin) > 325 && r.count('any') > 1, tip: r => abs(r.spin) < 30 ? tr`Pick a side and hold the turn` : tr`Keep turning the same way` }, { t: tr`Back to close-hauled`, hold: 1.5, ok: r => r.A > 36 && r.A < 62, tip: r => r.A >= 62 ? tr`Turn toward the wind` : tr`Bear away a little` }],
      *demo(d) { d.step(0); yield* d.sail(-46, 3); d.step(1); yield* d.turn(1, r => r.s < 0 && r.A > 40); d.step(2); yield* d.turn(1, r => r.s > 0, .85); yield* d.turn(1, r => r.A < 100, .85, 9); d.step(3); yield* d.sail(-48, r => r.done > 1, .9, 14); yield* d.sail(-46, 1.5); }, score: inTime(32, 50) },

    { group: tr`Right of way`, id: 'port-gives-way', name: tr`Port gives way`, line: tr`Rule 10: pass behind a starboard boat`, kn: 10, a: 46, at: [0, 0], give: true,
      fleet: [{ at: [60, 0], a: -46, u: 2, tag: tr`Has right of way`, act: rung }],
      foul: tr`She had to avoid you. On port tack you keep clear of starboard. Press Restart and turn away sooner`, lost: r => r.i < 2 && r.s > 0 ? tr`Tacking away keeps clear too. But here, pass behind her. Press Restart` : r.i < 2 && r.rel()[0] > 5 && r.gap() > 6 && r.b.x > r.o.b.x ? tr`You went too far ahead to practise this. Press Restart` : '',
      why: tr`Wind over the left side means you are on port tack, over the right side means starboard tack. When the two meet, port keeps clear: she must not have to change course because of you. The cheapest way is often to pass just behind her. Boats call this a duck.`,
      steps: [tr`Sail close-hauled on port tack and keep looking to the right, under the sail too.`, tr`Is she staying at the same angle and getting bigger? Then you will collide.`, tr`Turn away early and gently, easing the sheet. Aim just behind her stern. A late, sharp turn costs much more.`, tr`As her stern goes past, turn back up to close-hauled.`],
      goals: [{ t: tr`Sail on until the other boat is close`, ok: r => r.away() < 30, tip: r => r.A > 57 ? tr`Turn toward the wind` : tr`She is on starboard tack. You are the one who keeps clear` }, { t: tr`Turn away and pass behind her`, ok: r => { const [f, u] = r.rel(); return f < -2 && u < 1.5; }, tip: r => r.A < 55 ? tr`Turn away from the wind now, and aim behind her stern` : tr`Good. Keep aiming just behind her stern` }, { t: tr`Back up to close-hauled`, hold: 1.5, ok: r => upwind(r) && r.s < 0, tip: r => r.A >= 57 ? tr`Turn back toward the wind` : tr`Build speed` }],
      *demo(d) { d.step(0); yield* d.sail(46, r => r.away() < 38, 1, 40); d.step(1); yield* d.sail(46, r => r.away() < 25, 1, 20); d.step(2); yield* d.sail(r => clamp(r.to(r.behind(2.6)), 46, 125), r => r.done > 1, .8, 20); d.step(3); yield* d.sail(47, r => r.done > 2, .8, 14); yield* d.sail(47, 1.5); }, score: r => { const g = r.closest[0]; return [by(g, 4, 8), tr`You passed ${num(g, 1)} m from her. One boat length is 4.2 m.`]; } },

    { group: tr`Right of way`, id: 'hold-your-course', name: tr`Hold your course`, line: tr`Rules 14 and 16: having right of way has duties`, kn: 10, a: -46, at: [0, 0],
      fleet: [{ at: [-56, 0], a: 46, u: 2, tag: tr`Must keep clear`, act: ducks }, { at: [-112, 0], a: 46, u: 2, tag: tr`Must keep clear`, act: rung }],
      foul: tr`You touched. Even with right of way you must avoid contact if you can. Press Restart`, lost: r => r.i === 0 && r.wander > 1 ? tr`You turned while she was keeping clear. Then she cannot get out of your way. Press Restart` : '',
      why: tr`On starboard tack you have right of way over port. In return you must be predictable: if you change course, you have to leave the other boat room to keep clear. And if it becomes clear that she is not going to, you must do what you can to avoid the crash.`,
      steps: [tr`You are on starboard tack. The first boat on port has to keep clear of you.`, tr`Call “Starboard!” early, so she knows you are there. Then hold your course.`, tr`The second boat is not looking. Hold on until it is clear that she will not turn.`, tr`Now avoid her: turn away and pass behind her stern, or tack.`, tr`Then carry on. She broke the rule and owes a Two-Turns Penalty.`],
      goals: [{ t: tr`Hold your course while the first boat keeps clear`, ok: r => r.boats[0].passed, tip: r => r.away(0) > 40 ? tr`Close-hauled, and steady` : tr`Steady. Do not turn. She is going behind you` }, { t: tr`The second boat is not looking. Avoid her`, ok: r => r.close1 && r.gap(1) > .5 && (r.rel(1)[0] < -2.5 && r.rel(1)[1] < 1.5 || r.count('tack') > 0 && r.away(1) > r.closest[1] + 3), tip: r => r.away(1) > 23 ? tr`Hold your course for now` : tr`She is not turning. Turn away now and aim behind her stern` }, { t: tr`Sail on close-hauled`, hold: 2, ok: r => r.A > 36 && r.A < 60 && r.kn > .6 * r.target, tip: r => r.A < 37 ? tr`Turn away from the wind until the sail fills` : r.A >= 60 ? tr`Turn toward the wind` : tr`Build speed` }],
      *demo(d) { d.step(0); yield* d.sail(-46, r => r.away(0) < 40, 1, 40); d.step(1); yield* d.sail(-46, r => r.done > 0, 1, 40); d.step(2); yield* d.sail(-46, r => r.away(1) < 22, 1, 60); d.step(3); yield* d.sail(r => clamp(r.to(r.behind(4, 1)), -125, -46), r => r.done > 1, 1, 14); d.step(4); yield* d.sail(-52, r => r.done > 2, .8, 20); yield* d.sail(-47, 1.5); }, score: r => { const g = r.closest[1]; return [over(g, .6, .3), tr`The second boat passed ${num(g, 1)} m from you.`]; } },

    { group: tr`Right of way`, id: 'windward-keeps-clear', name: tr`Windward keeps clear`, line: tr`Rule 11: side by side on the same tack`, kn: 10, a: -95, at: [0, 0], give: true,
      fleet: [{ at: [0, 9], a: -95, u: 2.6, tag: tr`Has right of way`, act: luffs }], foul: tr`Too close. The windward boat keeps clear of the leeward one. Press Restart and turn up as soon as she does`, lost: r => r.away() > 34 ? tr`Too far away now. Press Restart and stay beside her` : '',
      why: tr`Two boats on the same tack, side by side: the one nearer the wind keeps clear. The leeward boat may turn up toward the wind and push you up. That is called luffing. She has to do it in a way that leaves you room, but you have to answer at once.`,
      steps: [tr`You are the windward boat. She is to leeward, on the same tack.`, tr`Leave space between you, at least a boat length.`, tr`She turns up. Turn up with her straight away, and sheet in.`, tr`When she turns back down, you may follow. A boat that catches up from behind to leeward, within two boat lengths, may not luff above her proper course.`],
      goals: [{ t: tr`Sail beside her`, hold: 4, ok: r => abs(r.rel()[0]) < 5 && r.gap() > 2 && r.away() < 20, tip: r => r.gap() <= 2 ? tr`Too close. Turn toward the wind` : tr`Stay beside her. Leave a boat length` }, { t: tr`She luffs. Turn up with her and keep clear`, bar: r => r.o.luff, ok: r => r.o.luff >= 1, tip: r => r.gap() < 3.2 ? tr`Too close. Turn up more` : r.A > r.o.A + 9 ? tr`Turn up with her` : tr`Good. Stay clear of her` }, { t: tr`She turns back down. Sail on beside her`, hold: 3, ok: r => r.o.A > 82 && r.A > 72 && r.gap() > 2, tip: r => r.A < 72 ? tr`You can turn back down now` : tr`Steady` }],
      *demo(d) { const by = (r, k = 0) => clamp(-r.o.A - k + (7.5 - r.away()) * 3, -100, -44); d.step(0); yield* d.sail(-95, 2); d.step(1); yield* d.sail(r => by(r), r => r.done > 0, 1, 20); d.step(2); yield* d.sail(r => by(r), r => r.done > 1, 1, 40); d.step(3); yield* d.sail(r => by(r), r => r.done > 2, 1, 25); yield* d.sail(r => by(r), 1.5); }, score: r => { const g = r.closest[0]; return [over(g, 2.5, 1.3), tr`At the closest there were ${num(g, 1)} m of water between you.`]; } },

    { group: tr`Right of way`, id: 'overtake', name: tr`Overtake#level`, line: tr`Rule 12: the boat behind keeps clear`, kn: 10, a: -95, at: [0, 0], give: true,
      fleet: [{ at: [-19, 2], a: -95, u: 1.9, tag: tr`Has right of way`, act: plods }], foul: tr`Too close. A boat that catches up from behind keeps clear. Press Restart and leave more room`,
      why: tr`The boat that catches up from behind keeps clear of the one in front. Once you are level, the windward rule takes over. Pass on the windward side with room to spare. To leeward you would sail into her wind shadow and stop there.`,
      steps: [tr`You are faster and coming up behind her.`, tr`Decide early, and turn up a little to pass on the windward side.`, tr`Stay a good boat length away. You are the windward boat now, so you still keep clear.`, tr`Do not turn back in front of her until you are well ahead.`],
      goals: [{ t: tr`Catch up without touching her`, ok: r => r.rel()[0] > -4, tip: r => r.dirty > .1 ? tr`You are in her wind shadow. Turn toward the wind` : r.away() < 16 && abs(r.rel()[1]) < 4 ? tr`Turn toward the wind and go round her` : tr`Aim to pass on the windward side` }, { t: tr`Pass her and get clear ahead`, ok: r => r.rel()[0] > 5.5, tip: r => r.dirty > .1 ? tr`You are in her wind shadow. That is why it is slow` : r.gap() < 2 ? tr`Too close. Turn toward the wind` : tr`Good. Keep your distance` }],
      *demo(d) { d.step(0); yield* d.sail(-95, 2.5); d.step(1); yield* d.sail(-78, r => r.rel()[1] > 6.5, .8, 14); d.step(2); yield* d.sail(r => clamp(-94 + (6.5 - r.rel()[1]) * 3, -100, -75), r => r.done > 0, 1, 40); yield* d.sail(r => clamp(-94 + (6.5 - r.rel()[1]) * 3, -100, -75), r => r.rel()[0] > 4, 1, 40); d.step(3); yield* d.sail(-93, r => r.done > 1, 1, 20); yield* d.sail(-95, 2); }, score: inTime(50, 75) },

    { group: tr`Right of way`, id: 'tack-clear', name: tr`Tack clear of others`, line: tr`Rule 13: while tacking you have no rights`, kn: 10, a: 46, at: [0, 0], give: true,
      fleet: [{ at: [70, 0], a: -46, u: 2, tag: tr`Has right of way`, act: rung }], foul: tr`Too close. She had to avoid you before your tack was finished. Press Restart and tack sooner`, lost: r => r.i < 2 && r.gap() > 5 && r.s < 0 && r.b.x > r.o.b.x ? tr`You passed behind her. That is fine too, but here you should tack. Press Restart` : '',
      why: tr`From the moment your bow passes the wind until you are close-hauled on the new tack, you keep clear of everybody. Only then do the normal rules start again, and even then you must first give the others room to react. So tack early, not under somebody’s bow.`,
      steps: [tr`You are on port tack, and a starboard boat is coming.`, tr`Tack while she is still well away: you need four or five seconds to finish it.`, tr`Come out close-hauled. Now you are on the same tack, ahead of her and to leeward.`, tr`Build speed and hold your course.`],
      goals: [{ t: tr`Sail on until you can judge her course`, ok: r => r.away() < 44, tip: r => r.A > 57 ? tr`Turn toward the wind` : tr`She stays at the same angle, so you would meet` }, { t: tr`Tack before she gets near`, ok: r => r.count('tack') > 0, tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : tr`Tack now` }, { t: tr`Build speed and stay clear`, hold: 4, ok: r => r.A > 36 && r.A < 60 && r.gap() > 1 && r.s > 0, tip: r => r.A >= 60 ? tr`Turn toward the wind` : tr`Hold close-hauled` }],
      *demo(d) { d.step(0); yield* d.sail(46, r => r.away() < 42, 1, 40); d.step(1); yield* d.turn(-1, r => r.s > 0 && r.A > 20); yield* d.settle(); d.step(2); yield* d.sail(-47, r => r.held > 1.5 || r.done > 2, 1, 10); d.step(3); yield* d.sail(-47, r => r.done > 2, 1, 14); yield* d.sail(-47, 1.5); }, score: r => { const g = r.tackGap ?? 0; return [over(g, 9, 4), tr`When your tack was finished she was ${num(g, 0)} m away.`]; } },

    { group: tr`Right of way`, id: 'room-at-the-buoy', name: tr`Room at the buoy`, line: tr`Rule 18: the inside boat gets room`, kn: 10, a: 171, at: [-21, -48], marks: [[0, 0]], zone: 12.6, span: 82, mid: [-4, -10], give: true,
      fleet: [{ at: [-13, -47], a: 173, u: 2.2, tag: tr`Inside: gets room`, act: rounds }], foul: tr`Too close. The outside boat gives the inside boat room to round. Press Restart and go wider`, lost: r => r.b.x > 2 && r.b.z < 0 && r.near[0] < 30 && r.i < 2 ? tr`You cut inside the buoy. Press Restart and go wider` : r.i < 3 && (r.b.z > 48 || r.b.x < -66) ? tr`Too far away now. Press Restart` : '',
      why: tr`Around every buoy there is an imaginary circle, the zone, three boat lengths wide. Look at the moment the first boat reaches it. If you overlap, the outside boat gives the inside boat room to sail to the buoy, round it and leave it behind. If not, the boat behind gives it.`,
      steps: [tr`You are side by side, and she is nearer the buoy: she is the inside boat.`, tr`She reaches the zone overlapped with you, so she gets room, even if the overlap breaks later.`, tr`Do not go round outside her. Slow down, or swing wide, and let her go first.`, tr`Then turn in close behind her, tight round the buoy. From there you can sail where you like.`],
      goals: [{ t: tr`Stay outside until she reaches the zone`, mark: 0, ok: r => r.o.zone, tip: r => r.gap() < 1.5 ? tr`Too close. Give her more room` : tr`Drop back a little, and swing wide` }, { t: tr`Give her room to round first`, mark: 0, ok: r => r.o.b.x > 0 && r.o.b.z > 0, tip: r => r.rel()[0] > -4 ? tr`Go wider, so that she gets ahead` : tr`Good. Follow her round` }, { t: tr`Turn in close behind her`, mark: 0, ok: r => r.b.x > 0 && r.b.z > 0 && r.A < 66 && r.s < 0, tip: r => r.b.z < -2 ? tr`Good line. Start turning as the buoy comes level` : tr`Keep turning, up to close-hauled` }, { t: tr`Hold close-hauled and leave the buoy behind`, hold: 2.5, ok: r => r.A > 36 && r.A < 66 && r.s < 0, tip: r => tr`Hike and go` }],
      *demo(d) { d.step(0); yield* d.sail(174, 2); yield* d.sail(-166, r => r.o.zone || r.b.z > -26, .7, 20); d.step(1); yield* d.sail(r => clamp(wrap(r.to([-19, -9]) * D) / D, 120, 179), r => r.o.b.z > -5, .8, 14); d.step(2); yield* d.sail(r => clamp(r.to([-11.5, -2.5]), 70, 178), r => r.b.z > -4.5, .8, 25); d.step(3); yield* d.sail(105, r => r.b.z > 1 || r.b.x > -3, .7, 8); yield* d.sail(50, r => r.A < 60, .7, 12); yield* d.sail(47, r => r.done > 3, 1, 12); yield* d.sail(47, 1.5); }, score: r => { const e = r.exit || 20; return r.touched ? [1, tr`You touched the buoy. In a race that costs a One-Turn Penalty.`] : [by(e, 8, 13), tr`You came out ${num(e, 1)} m from the buoy. One boat length is 4.2 m.`]; } },

    { group: tr`Right of way`, id: 'no-room-at-the-start', name: tr`No room at the start`, line: tr`Do not squeeze in at the launch`, kn: 10, a: -78, at: [73, 15], line_: true, span: 100, mid: [38, 4], manual: ['sheet'], ctl: { sheet: 0 }, u: .3, count: 18, give: true,
      fleet: [{ at: [62, 32], a: -46, u: 1.6, tag: tr`Has right of way`, act: starts }], foul: tr`No room there. The leeward boat has right of way and may close the gap. Press Restart and go behind her`,
      why: tr`At a starting mark nobody gets room. If you come in high and try to slip between the launch and a boat to leeward, she may keep her course and shut you out. You are the windward boat and must keep clear. This mistake is called barging.`,
      steps: [tr`She is close-hauled and heading for the end of the line. The gap beside the launch will close.`, tr`Do not go for it. Wait with the sail eased until she has gone past.`, tr`Turn down behind her stern and build speed.`, tr`Come up to close-hauled and cross just behind her, clear of the launch.`],
      goals: [{ t: tr`Hold back until she has gone past`, ok: r => r.o.b.x < r.b.x - 2 && r.o.b.z < r.b.z, tip: r => r.b.x < 58 ? tr`Too near. Sheet right out and wait` : tr`Wait here with the sail flapping` }, { t: tr`Go behind her and cross the line`, ok: r => r.crossed !== undefined, tip: r => r.b.z < 0 ? tr`You are over the line outside the end. Go back below it` : r.off < -.2 ? tr`Sheet in and follow her` : tr`Follow her, and stay clear of the launch` }],
      *demo(d) { d.step(0); yield* d.sail(-72, r => r.clock > -14.5); d.step(1); yield* d.sail(-72, r => r.done > 0 && r.o.b.x < r.b.x - 5, 1, 30); d.step(2); d.trim(.6); yield* d.sail(r => clamp(r.to([36, 5]), -120, -46), r => r.b.x < 40, 1, 40); d.step(3); yield* d.sail(-47, r => r.done > 1, 1, 20); yield* d.sail(-47, 2); }, score: r => [by(r.crossed, 17, 26), tr`Crossed ${num(r.crossed, 1)} seconds after the gun, with clear water around you.`] },

    { group: tr`Race situations`, id: 'dirty-wind', name: tr`Dirty wind`, line: tr`Tack out of a wind shadow`, kn: 8, a: -46, at: [0, 0], shade: 'them',
      fleet: [{ at: [-4.3, -11.5], a: -46, u: 1.9, tag: tr`Takes your wind`, act: covers }],
      why: tr`Every sail leaves slower, disturbed wind behind it. It reaches five to ten boat lengths, furthest in light wind, and lies opposite the wind that boat feels: to leeward and a little behind her. In 7 knots you may get only 5. The boats around you sail away while you sit in it.`,
      steps: [tr`A boat ahead and to windward covers you. The red patch is her wind shadow. On real water you cannot see it.`, tr`Notice the signs: less speed, less heel, a softer sail.`, tr`Tack at once. Every second in dirty wind costs distance.`, tr`Sail on in clear wind until your speed is back. In a strong wind dirty air hurts less, so there it can pay to stay.`],
      goals: [{ t: tr`Feel it: sail on in her shadow`, hold: 6, ok: r => r.dirty > .1, tip: r => tr`Watch your speed drop` }, { t: tr`Tack out into clear wind`, ok: r => r.count('tack') > 0 && r.dirty < .05, tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : r.s < 0 ? tr`Sail on until you are out of it` : tr`Tack now` }, { t: tr`Get your speed back in clear wind`, hold: 2, ok: r => upwind(r) && r.kn > .9 * r.target && r.dirty < .05, tip: r => r.A >= 57 ? tr`Turn toward the wind` : tr`Build speed` }],
      *demo(d) { d.step(0); yield* d.sail(-46, r => r.held > 2 || r.done > 0, 1, 12); d.step(1); yield* d.sail(-46, r => r.done > 0, 1, 14); yield* d.sail(-46, 1); d.step(2); yield* d.turn(1, r => r.s < 0 && r.A > 20); yield* d.settle(); d.step(3); yield* d.sail(46, r => r.done > 2, 1, 20); yield* d.sail(46, 1.5); }, score: r => [by(r.t, 32, 55), tr`In her shadow you made ${num(r.slow, 1)} knots, in clear wind ${num(r.kn, 1)}.`] },

    { group: tr`Race situations`, id: 'lee-bow', name: tr`Lee bow`, line: tr`Somebody tacks right under your bow`, kn: 10, a: -46, at: [0, 0], shade: 'them',
      fleet: [{ at: [-48, -4], a: 46, u: 2, tag: tr`Must keep clear`, act: leebows }],
      why: tr`A boat close ahead and just to leeward also spoils your wind. Her sail bends the air toward its own stern, so it reaches you from further ahead: you point lower and go slower, and slide back into her wake. Waiting only makes it worse.`,
      steps: [tr`A port boat comes and tacks close to leeward, just ahead of you. If she finishes the tack in time, that is allowed.`, tr`The wind now comes from further ahead. You have to turn away, and you lose speed.`, tr`Tack away at once, before you fall behind her.`, tr`Build speed, then tack back when you are clear. Next time, wave her across or go behind her before it comes to this.`],
      goals: [{ t: tr`Hold your course until she has tacked`, ok: r => r.o.done && r.dirty > .05, tip: r => r.A > 57 ? tr`Turn toward the wind` : tr`Watch what she does` }, { t: tr`Tack away from her`, ok: r => r.count('tack') > 0, tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : tr`Tack now` }, { t: tr`Build speed and get clear`, hold: 3, ok: r => upwind(r) && r.s < 0 && r.dirty < .04, tip: r => tr`Build speed` }, { t: tr`Tack back into clear wind`, ok: r => r.count('tack') > 1 && r.dirty < .04, tip: r => r.turning ? tr`Keep turning until the sail fills, then let go` : tr`Now tack back` }],
      *demo(d) { d.step(0); yield* d.sail(-46, r => r.o.done, 1, 40); d.step(1); yield* d.sail(r => -46, r => r.done > 0, 1, 14); yield* d.sail(-46, .6); d.step(2); yield* d.turn(1, r => r.s < 0 && r.A > 20); yield* d.settle(); d.step(3); yield* d.sail(46, r => r.done > 2, 1, 20); yield* d.turn(-1, r => r.s > 0 && r.A > 20); yield* d.settle(); yield* d.sail(-46, r => r.done > 3, 1, 8); yield* d.sail(-46, 1); }, score: turned('tack', .6, .48) },

    { group: tr`Race situations`, id: 'take-their-wind', name: tr`Take their wind`, line: tr`Attack from behind on a run`, kn: 9, a: -165, at: [0, 0], shade: 'me',
      fleet: [{ at: [-6, 15.5], a: -165, u: 2, tag: tr`Has right of way`, act: runs }], foul: tr`Too close. A boat that catches up from behind keeps clear. Press Restart and leave more room`, give: true, lost: r => r.away() > 60 ? tr`Too far away now. Press Restart` : '',
      why: tr`Downwind the boats behind are the dangerous ones, because their shadow falls forward. Put yours on the boat ahead and she slows down, while you keep coming. Line it up with the wind she feels, which her flag shows, not with the true wind.`,
      steps: [tr`Your own shadow is the red patch in front of you.`, tr`Steer so that it covers her sail. She slows down.`, tr`Stay on her wind and close in.`, tr`About two boat lengths away, turn out to the windward side and pass with room to spare. You are the one who keeps clear.`],
      goals: [{ t: tr`Put your wind shadow on her`, hold: 3, ok: r => r.o.b.dirty > .08, tip: r => r.shadeSide() > 0 ? tr`Your shadow is to the left of her. Steer right` : tr`Your shadow is to the right of her. Steer left` }, { t: tr`Keep it on her and close in`, ok: r => r.away() < 10.5, tip: r => r.o.b.dirty > .08 ? tr`She is slowing down. Keep it there` : r.shadeSide() > 0 ? tr`Your shadow is to the left of her. Steer right` : tr`Your shadow is to the right of her. Steer left` }, { t: tr`Turn out to one side and pass her`, ok: r => r.rel()[0] > 3, tip: r => r.gap() < 1.8 ? tr`Too close. Give her more room` : r.away() > 26 ? tr`Come back closer to her` : tr`Go past beside her, not over her` }],
      *demo(d) { const on = r => clamp(wrap((r.toward(r.cover())) * D) / D, -179, -140); d.step(0); yield* d.sail(-165, 2.5); d.step(1); yield* d.sail(on, r => r.done > 0, .7, 40); d.step(2); yield* d.sail(on, r => r.done > 1, .7, 60); d.step(3); yield* d.sail(-138, r => r.rel()[1] > 5.5, .8, 14); yield* d.sail(r => clamp(-163 + (6 - r.rel()[1]) * 4, -172, -140), r => r.done > 2, .8, 60); yield* d.sail(-163, 2); }, score: inTime(75, 105) },

    { group: tr`Race situations`, id: 'keep-your-wind-clear', name: tr`Keep your wind clear`, line: tr`Somebody sits on your wind downwind`, kn: 9, a: -160, at: [0, 0], shade: 'them', view: { zoom: 2.3, el: .3 },
      fleet: [{ at: [4, -13], a: -160, u: 2, tag: tr`Takes your wind`, act: covers }],
      why: tr`On a run the boat behind can park her shadow on you, and you feel it before you see it: the sail goes light and the boat slows. Do not wait for her to roll over you. Change your angle, so her shadow falls beside you.`,
      steps: [tr`Look behind you often. She is behind you, on your wind.`, tr`The pull in the sheet fades and you slow down.`, tr`Turn up toward the wind a little, or gybe and go the other way.`, tr`Hold the new course until the wind is clear, then turn back down.`],
      goals: [{ t: tr`Feel it: sail on in her shadow`, hold: 4, ok: r => r.dirty > .08, tip: r => tr`Watch your speed drop` }, { t: tr`Turn up or gybe, until your wind is clear`, ok: r => r.dirty < .04 && (r.A < 148 || r.count('gybe') > 0), tip: r => r.turning ? tr`Boom across. Let go and straighten up` : r.A > 140 ? tr`Turn up toward the wind, or gybe` : tr`Good. Hold this until you are out of it` }, { t: tr`Get your speed back in clear wind`, hold: 4, ok: r => r.dirty < .05 && r.A > 100 && r.kn > .75 * r.target, tip: r => r.A <= 100 ? tr`Turn away from the wind` : tr`Build speed` }],
      *demo(d) { d.step(0); yield* d.sail(-160, r => r.held > 1.5, 1, 12); d.step(1); yield* d.sail(-160, r => r.done > 0, 1, 14); yield* d.sail(-160, 1); d.step(2); yield* d.sail(-122, r => r.done > 1, .8, 25); d.step(3); yield* d.sail(-125, r => r.done > 2, .8, 20); yield* d.sail(-145, 2); }, score: r => [by(r.t, 36, 60), tr`In her shadow you made ${num(r.slow, 1)} knots, in clear wind ${num(r.kn, 1)}.`] },

    { group: tr`Advanced`, id: 'handle-a-gust', name: tr`Handle a gust`, line: tr`Ease, hike, trim`, kn: 12, a: -46, manual: ['sheet', 'hike'], ctl: { hike: .55 }, gusts: true,
      why: tr`A gust shows as a dark patch on the water before it arrives. Heel is slow, so the aim is to turn the extra wind into speed instead. The order is always the same: ease, hike, trim. Ease as it hits, lean out hard, and pull back in as the boat takes off.`,
      steps: [tr`Watch the water. Dark ripples mean more wind is coming.`, tr`Ease the sheet the moment it hits.`, tr`Hike out hard to keep the boat flat.`, tr`As the boat speeds up, trim back in. When the gust goes, lean in again.`],
      goals: [1, 2, 3].map(n => ({ t: tr`Keep it flat through gust ${n} of 3`, bar: r => r.gustP, ok: r => r.gustN >= n, tip: r => r.gustSay })),
      *demo(d) { for (let n = 0; n < 3; n++) { d.step(0); d.set('hike', .5); d.trim(); yield* d.sail(-46, r => r.gustOn || r.done > n, 1, 14); d.step(1); d.set('sheet', .52, .75); yield* d.sail(-46, .7); d.step(2); d.set('hike', 1, .9); yield* d.sail(-46, 1.6); d.step(3); d.trim(.25); yield* d.sail(-46, r => r.done > n, 1, 12); if (d.brief && n) return; } yield* d.sail(-46, 1.5); }, score: r => [by(r.worst, 13, 20), tr`Most heel in a gust: ${Math.round(r.worst)}°.`] },

    { group: tr`Advanced`, id: 'tame-a-strong-wind', name: tr`Tame a strong wind`, line: tr`Cunningham, vang and outhaul`, kn: 19, a: -48, manual: ['vang', 'cunningham', 'outhaul'], ctl: { vang: .3, cunningham: .05, outhaul: .25 },
      why: tr`When you can hike no harder, take power out of the sail. The cunningham pulls the depth forward and lets the top open. The vang bends the mast and holds the boom down when you ease. The outhaul flattens the foot.`,
      steps: [tr`The sail is set for light wind. The boat heels and staggers.`, tr`Pull the cunningham on hard.`, tr`Vang on hard, so easing the sheet spills wind without the boom flying up.`, tr`Outhaul tight, for a flat foot.`, tr`Now drive it: flat, fast, close-hauled.`],
      goals: [{ t: tr`Cunningham on`, ok: r => r.c.cunningham > .75, tip: r => window.TOUCH_UI ? tr`Press Cunn., then slide it down` : tr`Hold T, or press Cunningham` }, { t: tr`Vang on`, ok: r => r.c.vang > .7, tip: r => window.TOUCH_UI ? tr`Press Vang, then slide it down` : tr`Hold R, or press Vang` }, { t: tr`Outhaul tight`, ok: r => r.c.outhaul > .72, tip: r => window.TOUCH_UI ? tr`Press Outhaul, then slide it down` : tr`Hold Y, or press Outhaul` }, { t: tr`Sail flat and fast upwind`, hold: 7, ok: r => r.A > 36 && r.A < 60 && abs(r.lee) < 14 && r.kn > .75 * r.target, tip: r => r.A >= 60 ? tr`Turn toward the wind` : r.lee >= 14 ? tr`Turn up a touch to ease the pressure` : tr`Flat and fast. Hold it` }],
      *demo(d) { d.step(0); yield* d.sail(-48, 3); d.step(1); d.set('cunningham', .95); yield* d.sail(-47, 2.6); d.step(2); d.set('vang', .85); yield* d.sail(-47, 2.2); d.step(3); d.set('outhaul', .9); yield* d.sail(-47, 2.4); d.step(4); yield* d.sail(-47, r => r.done > 3, 1, 20); yield* d.sail(-47, 1.5); }, score: inTime(35, 60) },

    { group: tr`Advanced`, id: 'roll-tack', name: tr`Roll tack`, line: tr`Use your weight to swing the boat round`, kn: 6, a: -46, body: 'roll', slow: .6,
      why: tr`In light wind an ordinary tack nearly stops the boat. In a roll tack you pull it over on top of you as the bow passes the wind, wait for the boom, then cross and squeeze it flat. That last squeeze fans the sail and gives the speed back. Racing rules allow it as long as you come out no faster than you went in.`,
      steps: [tr`Sail close-hauled at full speed. Let the boat lean a touch away from the wind, so it heads up by itself.`, tr`Turn gently. Too much rudder is a brake.`, tr`As the bow reaches the wind, lean out hard on the old side and roll the boat over you.`, tr`Wait. Stay there until the boom has crossed.`, tr`Now cross, lean out on the new side and flatten the boat, sheeting in as it comes up.`],
      goals: [{ t: tr`Sail close-hauled at full speed`, hold: 2, ok: upwind, tip: r => r.A >= 57 ? tr`Turn toward the wind` : tr`Build speed` }, ...[1, 2].map(n => ({ t: n === 1 ? tr`Roll tack` : tr`And roll tack back again`, ok: r => r.rolls('tack') >= n, tip: r => r.b.body === 1 ? (r.crossedBoom ? tr`Boom is across. Let go now to flatten` : tr`Hold it. Wait for the boom`) : r.b.body === 2 ? tr`Across, and squeeze it flat` : r.last && !r.last.rolled && r.last.age < 6 ? tr`No roll that time. Try again` : r.last && r.last.rolled && r.last.age < 6 && r.man ? tr`Good roll. Let it settle` : r.turning ? tr`Roll now` : r.kn < .75 * r.target ? tr`Build speed first` : window.TOUCH_UI ? tr`Turn into the wind, then hold the roll button` : tr`Turn into the wind, then hold X` }))],
      *demo(d) { for (const s of [1, -1]) { d.step(0); yield* d.sail(-46 * s, r => r.kn > .82 * r.target && r.goal > 0, 1, 12); yield* d.sail(-46 * s, 1); d.step(1); yield* d.turn(s, r => r.A < 14, .75); d.step(2); d.body(true); yield* d.turn(s, r => r.A < 4 || r.flipped, .75); d.step(3); yield* d.turn(s, r => r.flipped && r.A > 17, .75, 5); d.step(4); d.body(false); yield* d.settle(); if (d.brief) return yield* d.sail(46, 1); } yield* d.sail(-46, 2); }, score: turned('tack', .77, .68) },

    { group: tr`Advanced`, id: 'roll-gybe', name: tr`Roll gybe`, line: tr`The same trick with the wind behind`, kn: 7, a: -150, body: 'roll', slow: .6,
      why: tr`A light wind gybe can leave the boom hanging on the old side. Roll the boat over you, away from the sail, and it turns by itself with hardly any rudder. A tug on the sheet brings the boom over. Then cross and flatten it to shoot off on the new side.`,
      steps: [tr`Sail a broad reach with good speed.`, tr`Turn away. Lean out and roll the boat over you: the heel helps it turn.`, tr`As the stern passes the wind, a sharp tug on the sheet brings the boom across.`, tr`Cross once the boom is over, and flatten the boat. Straighten up at the same time.`],
      goals: [{ t: tr`Get up to speed on a broad reach`, hold: 2, ok: r => r.A > 130 && r.kn > .75 * r.target, tip: r => r.A <= 130 ? tr`Turn away from the wind` : tr`Build speed` }, ...[1, 2].map(n => ({ t: n === 1 ? tr`Roll gybe` : tr`And roll gybe back again`, ok: r => r.rolls('gybe') >= n, tip: r => r.b.body === 1 ? (r.crossedBoom ? tr`Boom is across. Let go now to flatten` : tr`Hold it and keep turning`) : r.b.body === 2 ? tr`Across, and squeeze it flat` : r.man && r.man.rolled ? tr`Good roll. Let it settle` : r.last && !r.last.rolled && r.last.age < 6 ? tr`No roll that time. Try again` : r.kn < .7 * r.target ? tr`Build speed first` : window.TOUCH_UI ? tr`Turn away from the wind and hold the roll button` : tr`Turn away from the wind and hold X` }))],
      *demo(d) { for (const s of [1, -1]) { d.step(0); yield* d.sail(-150 * s, r => r.kn > .8 * r.target && r.goal > 0, 1, 12); yield* d.sail(-152 * s, 1.5); d.step(1); d.body(true); yield* d.turn(-s, r => r.A > 172, .6); d.step(2); yield* d.turn(-s, r => r.flipped, .55, 5); d.step(3); yield* d.turn(0, .25); d.body(false); yield* d.settle(); if (d.brief) return yield* d.sail(150, 1); } yield* d.sail(-150, 2); }, score: turned('gybe', .8, .72) },

    { group: tr`Advanced`, id: 'gybe-in-a-breeze', name: tr`Gybe in a breeze`, line: tr`Fast in, flat, and steer back under it`, kn: 17, a: -125, manual: ['board'], ctl: { board: .9 },
      why: tr`In strong wind the instinct is to slow down before gybing. Do the opposite. At full speed downwind you are running away from the wind, so the sail is light when it crosses. Steer an S: turn through, then steer back the moment the boom goes over, to keep the boat under the sail.`,
      steps: [tr`Lift the daggerboard half way, so the boat cannot trip over it.`, tr`Get to full speed on a broad reach, and keep the boat flat.`, tr`Turn through in one smooth movement at top speed.`, tr`As the boom crosses, steer back the other way for a moment. That is the S.`, tr`Balance the boat, then carry on.`],
      goals: [{ t: tr`Daggerboard half up`, ok: r => r.c.board < .65, tip: r => window.TOUCH_UI ? tr`Press Board, then slide it up` : tr`Hold N` }, { t: tr`Full speed on a broad reach`, hold: 1.5, ok: r => r.A > 125 && r.kn > .75 * r.target, tip: r => r.A <= 125 ? tr`Turn away from the wind` : tr`Build speed` }, ...[1, 2].map(n => ({ t: n === 1 ? tr`Gybe at full speed` : tr`And gybe back`, ok: r => r.count('gybe') >= n, tip: r => r.turning ? tr`Let go as the boom crosses and the boat steers back under the sail` : r.kn < .7 * r.target ? tr`Too slow. Build speed first` : tr`Turn away from the wind, smoothly` }))],
      *demo(d) { d.step(0); d.set('board', .45); yield* d.sail(-130, 2.2); for (const s of [1, -1]) { d.step(1); yield* d.sail(-148 * s, r => r.goal > (s > 0 ? 1 : 2) && r.kn > .8 * r.target, .8, 10); yield* d.sail(-150 * s, 1); d.step(2); yield* d.turn(-s, r => r.sgn === s, .6); yield* d.turn(-s, r => r.flipped, .5, 2.5); d.step(3); yield* d.settle(); d.step(4); } yield* d.sail(-148, 2); }, score: r => { const h = Math.max(...r.mans.filter(m => m.kind === 'gybe').slice(-2).map(m => m.heel)); return [by(h, 16, 26), tr`Most heel in the gybes: ${Math.round(h)}°.`]; } }
  ];
  LEVELS.forEach((L, i) => { L.n = i + 1; });

  /* ---------- one go at a level, by the player or by the demonstrator ---------- */
  class Run {
    /** show: sail the demonstration. brief: a manoeuvre that comes round again is shown once, not on both tacks. */
    constructor(game, L, show, brief) { this.g = game; this.L = L; this.show = show; this.brief = brief; this.begin(); }
    begin() {
      const { g, L } = this, b = this.b = g.me, w = g.wind, c = this.c = b.ctl, at = L.at || [0, 0], man = L.manual || [];
      w.hit = 1; w.gust = L.gusts || L.count ? 0 : .25; g.keys = {}; g.pad = undefined; g.turn = undefined; g.course = undefined;
      b.reset(at[0], at[1], wrap(w.from + L.a * D)); const kn = L.kn, tg = window.targetSpeed(kn, L.a * D, b.rig) / KN;
      Object.assign(c, P.rigGuide(kn, L.a * D, b.rig), { tiller: 0, hike: .5 }); b.windFrom = w.from; b.twa = wrap(w.from - b.heading); b.tws = w.mean; b.settle(w.from); b.u = b.way = b.sog = L.u ?? tg * .8; if (Math.abs(L.a) > 30) { b.awa = b.twa * .8; b.aws = w.mean; c.sheet = b.idealSheet(); }
      for (const [id, f] of Object.entries(window.AUTO_LINES)) c[f] = !man.includes(id); Object.assign(c, L.ctl); if (L.stuck) b.stuck = 1;
      if (L.over) { b.u = 0; b.capsized = 5; b.heel = -94 * D * sign(b.twa || wrap(w.from - b.heading)); }
      Object.assign(this, { t: 0, i: 0, held: 0, mans: [], man: null, s: sign(wrap(w.from - b.heading)) || 1, sgn: 0, spin: 0, lastH: b.heading, buf: [], near: (L.marks || []).map(() => 99), touched: false, dunked: 0, finished: false, clock: L.count ? -L.count : 0, crossed: undefined, early: false, gustT: -6, gustN: 0, gustP: 0, gustOn: false, gustHeel: 0, worst: 0, gustSay: tr`Hold close-hauled. A gust is on its way`, stepN: 0, wants: {}, face: b.face, flipT: 9, trail: [], px: b.x, pz: b.z });
      this.boats = (L.fleet || []).map((q, i) => new Traffic(this, q, i, b.rig.id, w.from)); g.traffic(this.boats, L); this.o = this.boats[0]; this.closest = this.boats.map(() => 99); this.foul = ''; this.wander = 0; this.slow = 0; this.tackGap = undefined; this.exit = undefined; this.close1 = false; this.idle = true;
      this.sense(0); if (this.show) this.script = L.demo(this.hands());
    }
    get goal() { return this.i; } get done() { return this.i; }
    get last() { return this.man || this.mans[this.mans.length - 1]; }
    get turning() { return !!this.g.turn; }
    get flipped() { return this.flipT < 2.5; }
    get crossedBoom() { return this.b.face !== this.b.bodySide; }
    count(k) { return k === 'any' ? this.mans.length + (this.man ? 1 : 0) : this.mans.filter(m => m.kind === k).length; }
    rolls(k) { return this.mans.filter(m => m.kind === k && m.rolled).length; }
    pt(m) { return Array.isArray(m) ? m : this.L.marks[m]; }
    dist(m) { const p = this.pt(m); return Math.hypot(this.b.x - p[0], this.b.z - p[1]); }
    /** Degrees off the bow, positive to starboard. */
    bearing(m) { const p = this.pt(m); return wrap(Math.atan2(p[0] - this.b.x, -(p[1] - this.b.z)) - this.b.heading) / D; }
    /** Course to a point as an angle off the wind; positive is wind from port. */
    to(m) { const p = this.pt(m); return wrap(Math.atan2(p[0] - this.b.x, -(p[1] - this.b.z)) - this.b.windFrom) / D; }
    passed(m) { const p = this.pt(m); return this.px > p[0] && this.b.x <= p[0] && this.b.z < p[1] && this.b.z > p[1] - 20; }

    /* The other boats. rel: how far the player is ahead of boat i, and how far to her windward side, in metres */
    see(b, o) { const x = b.x - o.x, z = b.z - o.z, sh = Math.sin(o.heading), ch = Math.cos(o.heading); return [x * sh - z * ch, (x * ch + z * sh) * (o.twa >= 0 ? 1 : -1)]; }
    rel(i = 0) { return this.see(this.b, this.boats[i].b); }
    gap(i = 0) { return P.hulls(this.b, this.boats[i].b)[0]; }
    away(i = 0) { return near(this.boats[i], this); }
    get dirty() { return this.b.dirty; }
    /** The spot to steer for to pass close behind her. */
    behind(m, i = 0) { const o = this.boats[i].b, t = clamp(this.away(i) / 3.4, 0, 6), k = 3.6 + m; return [o.x + Math.sin(o.cog) * o.sog * t - Math.sin(o.heading) * k, o.z - Math.cos(o.cog) * o.sog * t + Math.cos(o.heading) * k]; }
    /** Where the player has to be for the shadow to fall on her, and which side of her it falls now (1 left as the player looks). */
    cover() { const S = P.shadow(this.b), d = Math.max(6, this.away() - 6); return [this.o.b.x - S.dx * d, this.o.b.z - S.dz * d]; }
    toward([x, z]) { const S = P.shadow(this.b), o = this.o.b, d = (o.x - this.b.x) * S.dz - (o.z - this.b.z) * S.dx; return -165 - clamp(d * 5, -25, 14) * (this.o.b.z > this.b.z ? 1 : -1); }
    shadeSide() { const S = P.shadow(this.b), o = this.o.b; return (o.x - this.b.x) * S.dz - (o.z - this.b.z) * S.dx < 0 ? 1 : -1; }
    /** Who had to keep clear and did not: contact, or a boat with right of way that would hit the player within a second. */
    referee(dt) {
      const L = this.L, b = this.b; this.boats.forEach((o, i) => {
        const g = this.gap(i), q = o.b, at = (s, t) => ({ x: s.x + Math.sin(s.cog ?? s.heading) * s.sog * t, z: s.z - Math.cos(s.cog ?? s.heading) * s.sog * t, heading: s.heading }); this.closest[i] = Math.min(this.closest[i], Math.max(0, g));
        if (!L.foul || this.foul) return; if (g < .1 || L.give && this.away(i) < 14 && [.35, .7, 1].some(t => P.hulls(at(b, t), at(q, t))[0] < 0)) this.foul = L.foul;
      });
      if (this.boats.length && this.i === 0 && this.away(0) < 26 && this.away(0) > 5 && (this.A > 62 || this.A < 30)) this.wander += dt; if (this.boats[1] && this.away(1) < 26) this.close1 = true; if (this.i === 0 && this.dirty > .05) this.slow = this.kn;
    }

    /** What the level's goals and tips look at. */
    sense(dt) {
      const b = this.b, L = this.L, twa = wrap((b.windFrom ?? this.g.wind.from) - b.heading);
      this.A = abs(twa) / D; this.kn = b.sog * KN; this.lee = -b.windward * b.heel / D; this.target = Math.max(.5, window.targetSpeed(this.g.wind.mean * KN, twa, b.rig));
      this.off = this.c.sheet - b.idealSheet(); this.trimmed = abs(this.off) < .13 && b.flap < .3;
      const dh = wrap(b.heading - this.lastH) / D; this.lastH = b.heading; this.spin = dh * this.spin < 0 && abs(dh) > .02 * dt * 60 ? this.spin * Math.max(0, 1 - dt * 3) + dh : this.spin + dh; if (abs(b.r) < .06) this.spin *= Math.max(0, 1 - dt * .6);
      this.flipT += dt; if (b.face !== this.face) { this.face = b.face; this.flipT = 0; }
      this.buf.push([this.t, b.sog, abs(b.heel) / D, b.body === 1]); while (this.buf.length && this.buf[0][0] < this.t - 5) this.buf.shift();
      const s = sign(twa);
      if (s !== this.s && this.A > 2 && this.A < 178) {                                            // through the wind
        this.s = s; const kind = this.A < 90 ? 'tack' : 'gybe', old = this.buf.filter(q => q[0] < this.t - 1.2), inn = Math.max(.4, ...old.map(q => q[1])), w = this.buf.filter(q => q[0] > this.t - 2.5);
        if (this.man && L.id === 'penalty-turn') this.mans.push(this.man);
        this.man = { kind, inn, sum: 0, n: 0, age: 0, ok: 0, heel: Math.max(0, ...w.map(q => q[2])), used: w.some(q => q[3]), rolled: false, kept: 0 };
      }
      this.sgn = -s; const m = this.man;                                                            // sgn: side the bow points, +1 starboard of the wind
      if (m) {
        m.age += dt; if (m.age < 5) { m.sum += b.sog * dt; m.n += dt; } m.heel = Math.max(m.heel, abs(b.heel) / D); if (b.body === 1) m.used = true; if (m.used && b.squeeze > .35) m.rolled = true;
        const set = b.capsized ? false : abs(b.r) < .16 && abs(b.heel) < 12 * D && !b.body && (m.kind === 'tack' ? this.A > 35 : this.A < 174); m.ok = set ? m.ok + dt : 0;
        if (m.ok > .5 && m.age > 2.5) { m.kept = m.sum / Math.max(.1, m.n) / m.inn; if (this.kn > .4) this.mans.push(m); this.man = null; if (this.boats.length) this.tackGap = Math.max(0, this.gap()); } else if (b.capsized) this.man = null;
      }
      (L.marks || []).forEach((p, i) => { this.near[i] = Math.min(this.near[i], this.dist(i)); });
      if (b.capsized && !L.over && !this.wet) this.dunked++; this.wet = !!b.capsized;
    }
    /** Advance the level. Returns true when it is complete. */
    step(dt) {
      if (this.finished) return true; const { b, L, g } = this; this.t += dt; this.idle = false; if (L.count) this.clock += dt; this.sense(dt); if (this.boats.length) this.referee(dt);
      if (g.touched) { this.touched = true; g.touched = false; }
      if (L.gusts) this.gust(dt);
      if (L.count) {                                                                                // the start line runs along z = 0
        const p = window.COURSE, cross = this.pz >= 0 && b.z < 0 && b.x > p.pin[0] && b.x < p.boat[0];
        if (this.clock < 0 ? false : b.z < 0 && this.clock - dt < 0) this.early = true;
        if (cross && this.clock >= 0 && this.crossed === undefined) { this.crossed = this.clock; this.speed = this.kn / this.target; }
      }
      if ((L.id === 'round-the-leeward-buoy' || L.id === 'room-at-the-buoy') && this.i > 1 && this.exit === undefined && this.pz > -99 && b.x > 0 && b.z > -30 && this.A < 70) this.exit = this.dist(0);
      const G = L.goals[this.i], ok = !this.foul && !!G.ok(this); this.px = b.x; this.pz = b.z;
      this.held = ok ? this.held + dt : Math.max(0, this.held - dt * 2);
      if (ok && this.held >= (G.hold || 0)) { this.i++; this.held = 0; if (this.i >= L.goals.length) { this.finished = true; return true; } }
      if ((this.trailT = (this.trailT || 0) + dt) > .25) { this.trailT = 0; this.trail.push([b.x, b.z]); if (this.trail.length > 700) this.trail.shift(); }
      return false;
    }
    get progress() { const G = this.L.goals[Math.min(this.i, this.L.goals.length - 1)]; return clamp(G.bar ? G.bar(this) : G.hold ? this.held / G.hold : 0, 0, 1); }
    get tip() { if (this.foul) return this.foul; const no = this.L.lost && this.L.lost(this); if (no) return no; const G = this.L.goals[this.i]; return G && G.tip ? G.tip(this) : ''; }
    /** Gusts by appointment: a warning, seven seconds of wind, then a rest. */
    gust(dt) {
      const w = this.g.wind; if (this.b.capsized) { this.gustT = -7; w.hit = 1; this.gustOn = false; return; }
      this.gustT += dt; const T = this.gustT, on = T >= 0 && T < 7.5; w.hit = 1 + .62 * smooth(0, .8, T) * (1 - smooth(6, 7.5, T));
      if (on && !this.gustOn) this.gustHeel = 0; this.gustOn = on; this.gustP = clamp(T / 7.5, 0, 1); if (on) this.gustHeel = Math.max(this.gustHeel, this.lee);
      this.gustSay = T < -3 ? tr`Hold close-hauled. A gust is on its way` : T < 0 ? tr`Gust in ${Math.ceil(-T)}` : T < 1.2 ? tr`Ease` : T < 3 ? tr`Hike hard` : T < 7.5 ? tr`Trim back in as the boat speeds up` : '';
      if (T >= 7.5) { if (this.gustHeel < 24 && this.A < 70) { this.gustN++; this.worst = Math.max(this.worst, this.gustHeel); this.missed = false; } else this.missed = true; this.gustT = -6; this.gustP = 0; }
      if (this.missed && T < -3) this.gustSay = this.A >= 70 ? tr`Come back up to close-hauled for the next one` : tr`Too much heel that time. Ease sooner. Here comes another`;
    }
    result() { const [s, text] = this.L.score(this); return this.dunked ? [1, tr`You got there, with a swim on the way. ` + text] : [s, text]; }

    /* ---------- the demonstrator's hands ---------- */
    hands() {
      const R = this, g = this.g, b = this.b, flip = () => g.assist.push ? -1 : 1, until = (u, max) => { let t = 0; const f = typeof u === 'function' ? u : () => t >= u; return () => { t += R.dt; return !f(R) && t < (max || (typeof u === 'function' ? 25 : 1e9)); }; };
      return {
        brief: this.brief, step(n) { R.stepN = n; }, body(on) { g.body(on); }, right() { b.rightUp(); },
        set(id, v, rate = .55) { R.wants[id] = { v, rate }; }, trim(rate = .5) { R.wants.sheet = { v: null, rate }; },
        *wait(u, max) { const more = until(u, max); do { g.pad = undefined; yield; } while (more()); },
        /** Steer to an angle off the wind; negative is starboard tack. */
        *sail(a, u, gain = 1, max) { const more = until(u, max); do { const A = typeof a === 'function' ? a(R) : a, e = wrap(b.windFrom + A * D - b.heading); g.pad = clamp((2.6 * e - 1.15 * b.r) * 2 / (clamp(b.u, .8, 5) + .6), -.8 * gain, .8 * gain) * flip(); yield; } while (more()); },
        *turn(dir, u, hard = .85, max) { const more = until(u, max); do { g.pad = dir ? dir * hard * flip() : 0; yield; } while (more()); },
        /** Let go of the helm and let the boat settle, as a player would. */
        *settle() { const more = until(r => !r.man && !g.turn, 9); do { g.pad = undefined; yield; } while (more()); }
      };
    }
    /** How fast to play the demonstration, dt being time on the screen. Every step gets a few seconds at normal speed; then a long straight stretch is run through quickly. Turns never are. */
    pace(dt) {
      const slow = this.L.slow, b = this.b; if (this.stepN !== this.pacedN) { this.pacedN = this.stepN; this.seen = 0; } this.seen += dt;
      const calm = !slow && this.seen > 3 && !this.g.turn && !this.man && abs(b.r) < .16 && !b.capsized; this.fast = clamp((this.fast || 1) + (calm ? 2 : -8) * dt, 1, 3); return slow || this.fast;
    }
    /** One frame of the demonstration. Returns true when it is over. */
    act(dt) {
      this.dt = dt; if (this.script.next().done) return true; const c = this.c;
      for (const id in this.wants) { const { v, rate } = this.wants[id], to = v === null ? this.b.idealSheet() : v; if (!this.b.capsized || v !== null) this.g.setCtl(id, c[id] + clamp(to - c[id], -rate * dt, rate * dt)); }
      return false;
    }
  }
  window.LEVELS = LEVELS; window.LevelRun = Run; window.SchoolWater = Water;
})();
