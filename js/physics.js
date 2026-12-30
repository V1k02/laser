/* Dinghy physics: wind field, waves, sail shape and a four-degree-of-freedom boat.
 *
 * World axes: +X east, +Z south, +Y up. A bearing b points along (sin b, -cos b).
 * Boat axes:  forward and starboard. Heel is positive when the mast leans to starboard,
 *             yaw rate is positive when turning to starboard, boom angle is positive to starboard.
 * SI units and radians everywhere unless a name ends in Deg or Kn.
 */
(function (root) {
  'use strict';
  const { sin, cos, asin, tanh, abs, sign, sqrt, min, max, atan2, hypot, PI, exp } = Math;
  const D = PI / 180, KN = 1.94384, G = 9.81, RHO_A = 1.225, RHO_W = 1025;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wrap = a => { a = (a + PI) % (2 * PI); return (a < 0 ? a + 2 * PI : a) - PI; };

  /* ---------- tiling noise, sampled identically here and in the water shader ---------- */
  const NOISE_N = 128;
  const noiseData = (() => {
    let s = 9137;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const out = new Float32Array(NOISE_N * NOISE_N);
    let total = 0;
    for (const [cells, w] of [[4, 1], [8, .6], [16, .32], [32, .16]]) {
      total += w;
      const g = Float32Array.from({ length: cells * cells }, rnd);
      for (let j = 0; j < NOISE_N; j++) for (let i = 0; i < NOISE_N; i++) {
        const x = i / NOISE_N * cells, y = j / NOISE_N * cells, x0 = x | 0, y0 = y | 0;
        const u = smooth(0, 1, x - x0), v = smooth(0, 1, y - y0), x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
        out[j * NOISE_N + i] += w * lerp(lerp(g[y0 * cells + x0], g[y0 * cells + x1], u), lerp(g[y1 * cells + x0], g[y1 * cells + x1], u), v);
      }
    }
    let lo = 1e9, hi = -1e9;
    for (const v of out) { lo = min(lo, v); hi = max(hi, v); }
    return out.map(v => (v - lo) / (hi - lo));
  })();
  function noise(u, v) {                      // u, v in tiles; bilinear like a GPU sampler
    let x = (u - Math.floor(u)) * NOISE_N - .5, y = (v - Math.floor(v)) * NOISE_N - .5;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, m = NOISE_N - 1;
    const a = noiseData[(y0 & m) * NOISE_N + (x0 & m)], b = noiseData[(y0 & m) * NOISE_N + ((x0 + 1) & m)];
    const c = noiseData[((y0 + 1) & m) * NOISE_N + (x0 & m)], d = noiseData[((y0 + 1) & m) * NOISE_N + ((x0 + 1) & m)];
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
  }

  /* ---------- wind ---------- */
  /** The wind over the water. Where the water moves (flow), it is the wind that a boat feels which drifts with the water: race committees measure it like that too. So a current changes only where the boats get to. */
  class Wind {
    constructor(kn = 12, fromDeg = 0) {
      this.set(kn); this.from = fromDeg * D; this.t = 0; this.gust = 1; this.drift = [0, 0]; this.plan = null;
      this.flow = null; this.alive = null;
    }
    set(kn) { this.mean = kn / KN; }
    /** How much of the average wind blows now: a race may bring a wind that builds or fades (plan.grow), and in free sailing it comes and goes over some minutes (alive: since when). */
    pace(t = this.t) {
      const q = this.plan; if (q) return q.grow ? 1 + q.grow * smooth(q.t2, q.t3, t - q.gun) : 1;
      return this.alive === null ? 1 : 1 + .13 * sin((t - this.alive) / 95) - .07 * sin((t - this.alive) / 41);
    }
    get now() { return this.mean * this.pace(); }
    /** The current at x, in metres a second: to the right, and down the wind. It runs harder on one side, over the deeper water. flow: { x, z, side }, side + for the right. */
    stream(x) { const f = this.flow, k = 1 + (f.side || 0) * Math.tanh(x / 65); return [f.x * k, f.z * k]; }
    step(dt) {
      this.t += dt;                          // gust pattern is carried downwind
      const b = this.from + PI, s = this.mean * .8 * dt;
      this.drift[0] += sin(b) * s; this.drift[1] -= cos(b) * s;
    }
    puff(x, z) {                             // -1 .. 1, what you see as dark patches on the water
      const px = x - this.drift[0], pz = z - this.drift[1];
      return clamp((.68 * noise(px / 420, pz / 420) + .32 * noise(px / 150 + .37, pz / 150 + .11) - .5) * 2.6, -1, 1) + this.side(x);
    }
    /** How far the wind has swung from its average, the same for everyone. A race brings a plan of its own (js/tactics.js); gun: this.t at the starting signal. */
    shift(t = this.t) {
      const q = this.plan; if (!q) return this.gust * (5 * sin(t / 47) + 3 * sin(t / 19 + 1.3)) * D;
      const s = t - q.gun; return (q.osc * sin(2 * PI * (s / q.per + q.ph)) + q.turn * smooth(q.t0, q.t1, s)) * D;
    }
    /** More wind on one side of the course, on the scale of puff(); + is the right, looking upwind. */
    side(x) { const q = this.plan; return q && q.side ? q.side * Math.tanh(x / (q.edge || 65)) : 0; }
    /** The wind bends round the land on one side. */
    bend(x) { const q = this.plan; return q && q.bend ? q.bend * smooth(0, 110, x * sign(q.bend)) * D : 0; }
    /** Direction at x without the wobble of single gusts. */
    dir(x = 0, t = this.t) { return this.from + this.shift(t) + this.bend(x); }
    at(x, z, out = {}) {
      const p = this.puff(x, z);
      const s = this.side(x), f = this.plan && this.plan.force;
      // hit: a gust sent by a training level
      out.speed = this.mean * this.pace() * (1 + .32 * (f ? this.gust * (p - s) + f * s : this.gust * p)) * (this.hit || 1);
      out.from = this.dir(x) + 4 * D * this.gust * (p - s);
      out.vx = -sin(out.from) * out.speed; out.vz = cos(out.from) * out.speed;
      out.puff = this.hit > 1.1 ? 1 : p;
      return out;
    }
  }

  /* ---------- Gerstner sea: same eight components go to the shader ---------- */
  class Sea {
    constructor(wind) { this.build(wind); }
    build(wind) {
      if (wind.swell) return this.roll(wind);
      const U = wind.mean, lp = 2.4 + .72 * U, F = this.flow = wind.flow || null;
      const against = F ? clamp(F.x * sin(wind.from) - F.z * cos(wind.from), -1, 1) : 0,
        hs = (.036 * U + .0012 * U * U) * (wind.chop || 1) * (1 + .5 * against);      // against the wind a current makes the waves higher, with it lower
      const L = [1.9, 1.42, 1.13, .92, .71, .52, .37, .26], W = [.45, .8, 1, .85, .6, .42, .28, .2];
      const spread = [8, -16, 5, 27, -32, 40, -12, -48];
      const norm = sqrt(W.reduce((a, w) => a + w * w / 2, 0)), to = wind.from + PI;
      this.full = this.hs = hs; this.grown = 1;
      this.c = L.map((l, i) => {
        const lam = l * lp, k = 2 * PI / lam, a = W[i] / norm * hs / 4, d = to + spread[i] * D;
        return { k, a, dx: sin(d), dz: -cos(d), w: sqrt(G * k), ph: this.c ? this.c[i].ph : i * 2.1, q: min(.75, .16 / (k * a + 1e-6)) };
      });
    }
    /** Two long swells of nearly the same length, so that waves come in groups, grow and fade. swell: both lengths and the height, in metres. */
    roll(wind) {
      const [p, q, hs] = wind.swell, to = wind.from + PI; this.flow = null;
      const S = [[p, 1, 0], [q, .9, 5], [p * .8, .2, -9], [q * .45, .1, 20], [4, .06, -24], [3, .05, 30], [2.2, .04, -12], [1.6, .03, -40]];
      const norm = sqrt(S.reduce((n, w) => n + w[1] * w[1], 0)); this.full = this.hs = hs; this.grown = 1;
      this.c = S.map(([lam, w, a0], i) => {
        const k = 2 * PI / lam, a = w / norm * hs * .705, d = to + a0 * D;
        return { k, a, dx: sin(d), dz: -cos(d), w: sqrt(G * k), ph: this.c ? this.c[i].ph : i * 2.1, q: min(.75, .16 / (k * a + 1e-6)) };
      });
    }
    /** Without the wind the waves stay as high as they are; with it they follow, about a minute behind. A current carries them along. */
    step(dt, wind) {
      const F = this.flow; for (const c of this.c) c.ph = (c.ph + (c.w + (F ? c.k * (c.dx * F.x + c.dz * F.z) : 0)) * dt) % (2 * PI);
      if (wind && !wind.swell) { this.grown += (Math.pow(wind.pace(), 1.7) - this.grown) * min(1, dt / 45); this.hs = this.full * this.grown; }
    }
    height(x, z) {
      let px = x, pz = z, y = 0; const g = this.grown;
      for (let n = 0; n < 3; n++) {
        let ox = 0, oz = 0; y = 0;
        for (const c of this.c) {
          const th = c.k * (c.dx * px + c.dz * pz) - c.ph, h = c.q * c.a * cos(th);
          ox += c.dx * h; oz += c.dz * h; y += c.a * g * sin(th);
        }
        px = x - ox; pz = z - oz;
      }
      return y;
    }
  }

  /* ---------- sail geometry and trim ---------- */
  /* one hull, three rigs: only the sail and the lower mast change. aft: the ILCA 4 lower mast is bent back to keep the helm balanced.
     k: how much sooner (1) or later (less) in the wind range the rig needs flattening, from its heeling moment */
  const RIGS = {}, N_STRIPS = 7, TACK = .97, MAST_X = 1.10;
  for (const [id, luff, foot, area, aft] of [['7', 5.13, 2.74, 7.06, 0], ['6', 4.56, 2.60, 5.76, 0], ['4', 4.09, 2.42, 4.70, .06]]) {
    const chordAt = h => foot * (1 - h) + (.42 * h * (1 - h) + .07 * h) * foot / 2.74, strips = []; let A = 0;
    for (let i = 0; i < N_STRIPS; i++) {
      const h = (i + .5) / N_STRIPS, c = chordAt(h), s = c * luff / N_STRIPS; strips.push({ h, c, s, z: TACK + h * luff });
      A += s;
    }
    for (const s of strips) s.s *= area / A;
    RIGS[id] = {
      id, name: 'ILCA ' + id, luff, foot, area, aft, mast: luff + .99, chordAt, strips,
      k: sqrt(area * (.7 + .4 * luff) / (7.06 * (.7 + .4 * 5.13)))
    };
  }

  /** How the control lines and the wind load set the shape of the sail.
   *  vang: holds the boom down when the sheet is eased, so the boom goes out and not up: the mast stays bent, the leech stays straight and the whole sail
   *        eases as one ("vang sheeting"). Bar tight it bends the mast nearly as far as a sheet that is block to block.
   *  cunningham: brings the draft forward again when the wind has blown it aft, flattens the head and opens the top of the leech.
   *  outhaul: flattens the bottom third.
   *  Sources: World Sailing / ILCA Technical Course for Coaches, ILCA Trim; ilcasailing.org/lasers-in-strong-wind; chewvalleysailing.org.uk, Kicker settings upwind;
   *  A. Day 2017, Performance prediction for sailing dinghies: a flat dinghy sail has about 60 % of the lift of a full one, what is left over is spilled with the sheet. */
  const BLOCK = .56;                                                 // how far down the boom comes with the sheet block to block, on the scale of the vang
  function sailShape(ctl, load, out = {}) {
    const down = smooth(.75, 1, ctl.sheet), a = BLOCK * down, v = ctl.vang;       // sheet past the corner pulls down, not in
    // whichever pulls the boom down further has it: with the sheet in, a vang that is only snug hangs slack
    const pull = Math.pow(a * a * a * a + v * v * v * v, .25);
    out.pull = pull; out.leech = min(1, pull); out.down = down;
    out.bend = clamp(.07 + .78 * pull + .10 * ctl.cunningham + .05 * load, 0, 1);
    out.twist = (3 + (12 + 20 * sqrt(load)) * Math.pow(max(0, 1 - pull), 2.2) + 1.2 * load * out.bend) * D;
    out.open = 2.5 * ctl.cunningham * min(load, 1.4) * D;
    out.draft = clamp(.385 + .075 * load + .05 * out.bend - .19 * ctl.cunningham * (.45 + .55 * min(load, 1.3)), .27, .56);
    out.taut = clamp(.55 * min(1, 1.5 * pull) + .45 * ctl.cunningham, 0, 1); out.outhaul = ctl.outhaul; out.cunningham = ctl.cunningham; out.load = load;
    out.thin = 1 - smooth(.10, .62, load);                           // light air has no strength to follow a deep curve or a closed leech
    out.shut = Math.pow(clamp((pull - .24) / .32, 0, 1), 3);         // the last bit of the pull closes the leech
    return out;
  }
  function camberAt(sh, h) {
    const bump = sin(PI * clamp(.14 + .78 * h, 0, 1));
    let f = (.140 - .022 * h) * (1 - .62 * sh.bend * bump) * (1 - (.15 + .28 * h * h) * sh.cunningham) * (1 + .08 * min(sh.load, 1.6));
    const w = .92 * (1 - h) * (1 - h);                              // the outhaul owns the bottom third
    return lerp(f, lerp(.165, .030, sh.outhaul), w);
  }
  const twistAt = (sh, h) => sh.twist * Math.pow(h, 1.25) + (sh.open || 0) * h * h * h;
  /** How far the boom points up (radians): pulled down by the sheet block to block, held level by the vang, lifted by the wind when both are off. down: 0..1, how hard the sheet pulls it down */
  const boomRise = (sh, load, down) => -.112 * down + (1 - down) * ((1 - min(1, sh.leech)) * (.05 + .07 * min(1.2, load)) + .015);
  const GOOSE = .955;                                                // the boom at the mast, metres above the water
  /* the traveller is tight, so sheeted right in the boom stops over the leeward corner, not on the centreline */
  const BOOM_IN = 8.5, BOOM_RUN = 88 - BOOM_IN;
  const sheetLimit = s => (BOOM_IN + BOOM_RUN * Math.pow(1 - min(1, s / .97), 1.12)) * D;

  /** By the lee: past dead downwind with the boom still on the old side. The wind now enters at the leech, a clean edge without a mast in front of it, and leaves at the mast,
   *  and the flow takes hold where on a dead run it only piles up. past: degrees from the stern to the apparent wind, on the side of the boom.
   *  It wants a few degrees to start, the boom right out and a soft leech; beyond the limit the wind gets behind the sail, the leech shakes and the boom swings across. A tight vang brings that limit closer.
   *  Sources: S. Cockerill, "Downwind sailing: the 4th dimension" (yachtsandyachting.com 245173); D. Peckover, "Sailing by the lee" (fleet20.blogspot.com and sailzing.com);
   *  S. Chapin, "Primary Laser advice" (boom at 90, less in a strong wind; vang off a little; heeled to windward); coaches in ILCA clinics: about 15 degrees, and half as much pressure again in the sail.
   *  Against it: G. Magnander, L. Larsson, "Wind-tunnel investigation of the ILCA 7 MKII sail in downwind conditions" (Journal of Sailing Technology 2023, 8, 118) found no gain on a 1:7 model in steady wind,
   *  but went only 10 degrees past, measured from the apparent wind. So there is next to none here up to that angle, and beyond it a little less than the coaches claim. */
  const leeGain = kn => lerp(.42, .30, smooth(12, 19, kn)), leeLimit = leech => lerp(47, 35, smooth(.40, .85, leech));
  const leeFlow = (past, boom, leech) => smooth(8, 20, past) * (1 - smooth(leeLimit(leech) - 12, leeLimit(leech) - 2, past)) * smooth(56, 77, boom) * (1 - .85 * smooth(.42, .85, leech)) * lerp(.7, 1, smooth(0, .12, leech));

  /** Stall angle: a flat sail stalls sooner than a full one, so it cannot pull as hard. Draft blown aft closes the groove, draft a little forward opens it. */
  const stallAt = (f, p, thin = 0, shut = 0) => (9 - 34 * max(0, p - .44) + 9 * max(0, .41 - p) + 55 * min(f, .12) - 60 * thin * max(0, f - .080) - 20 * thin * shut) * D;

  /** Section coefficients of a thin cambered membrane. alpha 0..PI is the angle to the pressure side.
   *  Attached flow: with a full sail the whole rig comes to the lift and drag of the ORC mainsail table (as in Day 2017). Separated flow: a force of nearly the same size at every angle,
   *  square to the chord within a few degrees, which is what the ILCA 7 sail shows in the wind tunnel (Magnander 2023; data zenodo.org/records/7905074). */
  function section(alpha, f, p, o, back = 0, thin = 0, shut = 0, k = 1) {
    let a = alpha, rev = 1;
    if (a > PI / 2) { a = PI - a; rev = .85; }
    const luffA = (.6 + 15 * (f / p - .08)) * D;                   // rounder or fuller entry luffs sooner, a flat sail stays quiet at a smaller angle
    const fill = smooth(.15 * luffA, luffA + 3 * D * clamp(f / .09, .3, 1), a) * (1 - back);  // back = 1: cloth is on the wrong side and just flogs
    const aS = stallAt(f, p, thin, shut), sep = smooth(aS, aS + 13 * D, a) * (1 - back);
    const fe = f < .09 ? f : .09 + .45 * (f - .09);                // a very deep section separates at the back
    const clA = 3.55 * k * (a + 1.1 * fe) * fill * rev;
    const cdA = .012 + f * f + 28 * pow2(max(0, f - .1)) + clA * clA / (PI * 5) + 3.4 * pow2(p - .43) * clA + .11 * (.25 + f / .08) * (1 - fill);
    const cn = 1.36 + .06 * sin(a) * sin(a) + 1.1 * (f - .10), clS = cn * cos(a - 4 * D), cdS = cn * sin(max(0, a - 4 * D)) + .02;
    o.cl = lerp(clA, clS, sep); o.cd = lerp(cdA, cdS, sep); o.fill = fill; o.sep = sep;
    return o;
  }

  function foilCL(a, slope, stall) {
    const s = smooth(stall, stall + 10 * D, abs(a));
    return lerp(slope * a, 1.05 * sin(2 * a), s);
  }
  /** Drag of the bare hull, level, 160 kg all up, as a drag area: R = 1/2 rho u^2 A. Speeds in knots, areas in square metres.
   *  Up to 9 knots: A. Day, E. Nixon 2014, "Measurement and prediction of the resistance of a Laser sailing dinghy" (tank tests at 0.48 scale); up to 10 knots, full size:
   *  R. Lindstrand Levin, J. Peter 2014 (SSPA towing tank). They agree. Beyond that the area falls as it does on other planing dinghies (Day et al. 2019). */
  const HULL_V = [0, 1, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 10, 12, 14, 16, 18, 22];
  const HULL_A = [
    .0150, .0131, .0125, .0126, .0132, .0144, .0157, .0177, .0207, .0229, .0241, .0245, .0243, .0232, .0221, .0212, .0206, .0196, .0177,
    .0160, .0146, .0134, .0118
  ];
  const STERN = .06;                                                 // going backwards the square stern pushes a wall of water: 1.1 m wide, some 5 cm deep
  function hullDrag(u) {
    const v = abs(u) * KN; let i = 1; while (i < HULL_V.length - 1 && v > HULL_V[i]) i++;
    return .5 * RHO_W * u * u * (lerp(HULL_A[i - 1], HULL_A[i], clamp((v - HULL_V[i - 1]) / (HULL_V[i] - HULL_V[i - 1]), 0, 1)) + (u < 0 ? STERN : 0));
  }
  /** The part of that drag that is friction of water on gelcoat, which is all a dirty or a rough hull can make worse: the ITTC 1957 line on 3.1 square metres of wetted hull, two thirds of them once she planes. */
  function skinDrag(u) {
    const v = abs(u); if (v < .05) return 0; const cf = .075 / pow2(Math.log10(v * 3.9 / 1.1e-6) - 2);
    return min(.92 * hullDrag(v), .5 * RHO_W * v * v * cf * 3.1 * (1 - .34 * smooth(3, 5.5, v)));
  }
  /** Heeled a little she wets less and slips along more easily, up to about 4 1/2 knots; faster than that heel only makes more waves, and with the gunwale in the water it is a brake at any speed. */
  function heelDrag(heel, u) {
    const h = abs(heel), fast = smooth(2.2, 3.3, abs(u)), s = sin(h);
    return 1 + lerp(-.14 * smooth(0, 20 * D, h), 2.2 * s * s, fast) + 1.6 * max(0, h - 22 * D);
  }

  /** Sideways shift of the buoyancy in metres when she heels, with 160 kg aboard: worked out from the 3D model of the hull, which has the lines of the real one. Greatest at 35 degrees, nothing left at 90. */
  const formArm = h => .36 * tanh(3.3 * h) * Math.pow(max(0, cos(h)), .68);

  /* ---------- one boat in another's wind ---------- */
  const LENGTH = 4.2;
  /** The wind shadow of a boat. It lies opposite her apparent wind, not the true wind: about ten boat lengths long in light air, five in a strong wind.
   * Sources: D. Dellenbaugh, Speed & Smarts (7 knots become 5 in the shadow, and light air makes it bigger and worse); four mast heights in a breeze, eight or more in light air. */
  function shadow(o) {
    const a = o.heading + o.awa, light = 1 - smooth(6, 18, o.tws * KN), size = Math.sqrt(o.rig.area / 7.06);
    return { dx: -sin(a), dz: cos(a), len: LENGTH * lerp(5, 10, light) * size, loss: lerp(.22, .30, light), half: d => 1.5 + .11 * max(0, d) };
  }
  /** Changes the wind w at boat b for what the others take from it, and returns how spoiled it is (0 clear). */
  function spoil(b, boats, w) {
    let bad = 0, worst = 0; b.dirtyBy = null;
    for (const o of boats) {
      if (o === b || o.capsized || !o.tws) continue; const x = b.x - o.x, z = b.z - o.z; if (x * x + z * z > 2600) continue;
      const S = shadow(o), d = x * S.dx + z * S.dz, c = (x * S.dz - z * S.dx) / S.half(d);
      let k = d > 0 && d < S.len ? S.loss * smooth(.2, 2, d) * Math.pow(1 - d / S.len, .7) * exp(-c * c) : 0;
      /* close-hauled, the air leaves her sail bent aft: a boat astern or on her windward quarter is headed and slowed. That is what a lee bow does */
      const sh = sin(o.heading), ch = cos(o.heading), fore = x * sh - z * ch, up = (x * ch + z * sh) * sign(o.awa),
        near = abs(o.awa) < 70 * D ? smooth(3, -1.5, fore) * smooth(-19, -6, fore) * exp(-pow2((up - 2.5) / 4.2)) : 0;
      if (near > .01) { w.from += sign(wrap(o.heading - w.from)) * 6 * D * near; k = 1 - (1 - k) * (1 - .1 * near); }
      const felt = max(k, near * .22); if (felt > worst) { worst = felt; b.dirtyBy = o; } bad = 1 - (1 - bad) * (1 - felt); w.speed *= 1 - k;
    }
    if (bad) { w.vx = -sin(w.from) * w.speed; w.vz = cos(w.from) * w.speed; } return bad;
  }
  /** Water between two hulls in metres (below 0 they touch), and the direction from a to b. */
  function hulls(a, b) {
    const L = 1.75, B = 1.25, seg = q => [q.x, q.z, sin(q.heading), -cos(q.heading)], A = seg(a), C = seg(b); let best = [1e9, 0, 0];
    const end = (P, Q, s) => {
      for (const e of [-L, L]) {
        const x = P[0] + P[2] * e, z = P[1] + P[3] * e, t = clamp((x - Q[0]) * Q[2] + (z - Q[1]) * Q[3], -L, L), dx = (Q[0] + Q[2] * t - x) * s,
          dz = (Q[1] + Q[3] * t - z) * s, d = hypot(dx, dz);
        if (d < best[0]) best = [d, dx, dz];
      }
    };
    end(A, C, 1); end(C, A, -1);
    const X = C[0] - A[0], Z = C[1] - A[1], det = A[2] * C[3] - A[3] * C[2];
    if (abs(det) > .02) { const t = (X * C[3] - Z * C[2]) / det, u = (X * A[3] - Z * A[2]) / det; if (abs(t) < L && abs(u) < L) best = [0, X, Z]; }
    const n = hypot(best[1], best[2]) || 1; return [best[0] - B, best[1] / n, best[2] / n];
  }

  /* ---------- the boat ---------- */
  const HULL = 59, RIG = 14, CREW = 80, MASS = HULL + RIG + CREW + 6, REACH = 1.16;
  const BOARD = { x: .22, s: .245, z: -.47 }, RUD = { x: -2.19, s: .125, z: -.40 };

  const LINES = ['vang', 'cunningham', 'outhaul'];
  class Boat {
    constructor(o = {}) {
      this.ctl = Object.assign({ sheet: .75, vang: .45, cunningham: .2, outhaul: .5, tiller: 0, hike: .5, board: 1, autoHike: true, autoSheet: false }, o.ctl);
      this.crewSkill = o.skill || 1; this.wear = null; this.setRig(o.rig);      // wear: what a neglected boat costs (js/care.js), null for one in good order
      this.reset(o.x || 0, o.z || 0, o.heading || 0);
    }
    setRig(id) { this.rig = RIGS[id] || RIGS['7']; }
    reset(x, z, heading) {
      Object.assign(this, { x, z, heading, u: .8, v: 0, r: 0, heel: 0, p: 0, y: 0, pitch: 0, windward: 1, sog: 0, puff: 0, flap: 0, dip: 0, was: 0, fresh: 99, past: 0, rev: 0, slip: false, tug: false, righting: 0, turtle: true, boom: 0, boomV: 0, rudder: 0, crewY: 0,
        capsized: 0, why: '', side: 1, slam: 0, body: 0, bodyT: 0, bodySide: 1, squeeze: 0, way: .8, push: 0, stuck: 0, assist: 0, face: 1, aws: 0, awa: 0, tws: 0, twa: 0, vmg: 0, drive: 0, sideForce: 0, leeway: 0, bal: 0, held: 0, rock: 0, beat: 0, sway: 0, load: .3, crewM: 0, waveSlope: 0, spray: 0, dirty: 0, dirtyBy: null, tack: null });
      this.shape = sailShape(this.ctl, .3); this.clm = 0;
      this.st = this.rig.strips.map(() => ({ cl: 0, cd: 0, fill: 1, sep: 0, alpha: 0, rev: 0 }));
      this._w = {};
    }

    /** Set the boom and sheet as they would already be on this heading. */
    settle(windFrom) {
      const twa = wrap(windFrom - this.heading), want = clamp(abs(twa) * .62 - 14 * D, BOOM_IN * D, 80 * D);
      this.boom = (twa >= 0 ? -1 : 1) * want; this.boomV = 0; this.awa = twa; this.crewY = (twa >= 0 ? 1 : -1) * .3;
      this.face = this.side = this.windward = sign(this.crewY);
      this.ctl.sheet = clamp(.97 * (1 - Math.pow(max(0, want / D - BOOM_IN) / BOOM_RUN, 1 / 1.12)), 0, 1);
      return this;
    }

    /** Where the sheet has to be for the middle of the sail to sit just under its stall angle. */
    idealSheet() {
      const f = camberAt(this.shape, .4), p = this.shape.draft, thin = this.shape.thin;
      const lee = -this.windward * this.heel, aS = stallAt(f, p, thin, this.shape.shut * .4),
        over = clamp((lee - 5 * D) * 1.5 + this.p * -this.windward * .25, 0, 26 * D);
      // square out, but not in a strong wind
      const kn = this.tws * KN, A = abs(this.awa) / D, most = lerp(86, 70, smooth(12, 30, kn)) + 2 * smooth(0, 12, this.past) * (1 - smooth(13, 19, kn));
      // close-hauled just under the stall, on a reach a little into it: there the drag begins to push as well
      const deep = (1 + 4.5 * smooth(28, 100, A)) * D;
      const want = clamp(abs(this.awa) - twistAt(this.shape, .4) - aS - deep + over, 0, most * D) / D;
      // pinned head to wind with the helm up: ease, or the boat will never bear away
      const pinned = abs(this.u) < 1.1 && this.ctl.tiller * -sign(this.awa) > .5 && abs(this.awa) > 18 * D;
      const q = clamp(((pinned ? 60 : want) - BOOM_IN) / BOOM_RUN, 0, 1);
      const out = this.tack && this.tack.over ? .17 * (1 - this.tack.back) : 0;      // eased out of a tack, back in as she speeds up
      return clamp(min(.97 * (1 - Math.pow(q, 1 / 1.12)) + (want < BOOM_IN + 1 ? .03 : 0), 1 - out, 1 - .07 * this.shape.thin), 0, 1);
    }

    /** A tack the way it is taught and measured on an ILCA (only while help is on, see assist):
     *  in:   sheeted hard, the boat luffs with a touch of leeward heel and turns her speed into height;
     *  over: the sail backs, the sailor hangs on the old side and the boat rolls over with the bow through the wind;
     *  out:  the sailor crosses behind the boom, the sheet runs out a little, and the boat is hiked flat and trimmed in as the speed returns.
     * Sources: ilcasailing.org/tacking-a-laser and /tacking; Rooster Sailing, "Tacking, the technical stuff"; Applied Sciences 2025, 15, 8629 (an elite ILCA 7 is back at 80 % speed 6.5 s after starting to turn). */
    tacking(dt) {
      let T = this.tack; const s = sign(this.twa) || 1, A = abs(this.twa) / D;
      if (!this.assist || this.capsized || this.body) { this.tack = null; return; }
      if (!T) {
        if (A > 42) return;
        T = this.tack = { s, v: max(.6, this.way), over: 0, roll: lerp(17, 7, smooth(8, 18, this.tws * KN)) * D * smooth(.5, 1.4, this.way) };
      }
      const past = -T.s * this.twa / D; if (A > 75) { this.tack = null; return; }
      if (past > 0) T.over += dt; T.back = smooth(.55, .9, hypot(this.u, this.v) / T.v);
      /* heel, positive toward the old windward side, which is the new leeward side */
      const up = smooth(-16, 12, past), flat = 1 - smooth(.9, 2.7, T.over); T.heel = T.s * (T.roll * up * flat - 3 * D * smooth(-40, -28, past) * (1 - up));
    }

    step(dt, wind, sea) {
      const c = this.ctl, w = wind.at(this.x, this.z, this._w), sh = sin(this.heading), ch = cos(this.heading);
      this.dirty += ((wind.boats ? spoil(this, wind.boats, w) : 0) - this.dirty) * min(1, dt * 2);          // felt a moment later
      const cphi = cos(this.heel), sphi = sin(this.heel);
      /* true wind in boat axes */
      const wf = w.vx * sh - w.vz * ch, ws = w.vx * ch + w.vz * sh;
      this.tws = w.speed; this.twa = wrap(w.from - this.heading); this.windFrom = w.from; this.puff = w.puff;
      const af = wf - this.u, as = ws - this.v;
      this.aws = hypot(af, as); this.awa = atan2(-as, -af); this.tacking(dt); const T = this.tack;
      if (c.autoSheet && !this.capsized) c.sheet += clamp(this.idealSheet() - c.sheet, -.9 * dt, .55 * dt * (this.wear ? this.wear.haul : 1));

      const load = pow2(this.aws / 7.6); this.load += (min(load, 2.4) - this.load) * min(1, dt * 3);
      const wr = this.wear; let trim = c;
      if (wr) {
        trim = this._c ||= {}; trim.sheet = c.sheet;
        for (const k of LINES) trim[k] = c[k] * (1 - wr.reach);
      }      // stretched ropes and stiff blocks do not pull all the way
      const shape = sailShape(trim, this.load, this.shape);

      /* boom swings like a wind vane until the sheet stops it */
      const past = this.past = this.boom * this.awa > 0 && abs(this.awa) > 100 * D ? 180 - abs(this.awa) / D : 0, edge = leeLimit(shape.leech);
      this.slip = past > edge || this.slip && past > 20;      // slip: the wind has got behind the sail, now it goes all the way
      const flow = leeFlow(past, abs(this.boom) / D, shape.leech);
      this.rev += (flow - this.rev) * min(1, dt * (flow > this.rev ? 1.6 : 9));      // takes a moment to settle in, and is gone at once
      const lim = sheetLimit(c.sheet),
        eb = sign(this.boom) * min(abs(this.boom), (this.slip
          ? 32
          // eb: ahead of the beam the boom itself, so a sail let go streams with the wind and flogs
          : lerp(90, lerp(32, edge, smooth(0, 12, past)), smooth(95 * D, 125 * D, abs(this.awa)))) * D);
      const free = abs(this.awa) > 100 * D && (this.slip || this.boom * this.awa < 0),
        // free: with the wind behind the leech it does not drift across, it flies
        vane = free ? clamp(3 * sin(-this.awa - eb), -1, 1) : sin(-this.awa - eb);
      this.boomV += (vane * 1.9 * this.aws * this.aws * .11 - this.boomV * (free ? .5 + .1 * this.aws : .9 + .22 * this.aws)) * dt;
      if ((this.body === 1 || this.tug) && this.boom * this.awa > 0 && abs(this.awa) > 115 * D)
        this.boomV += (-sign(this.boom) * 2.4 - this.boomV) * min(1, dt * 8);   // a tug on the sheet brings the boom over
      /* heeled on a reach the end of the boom reaches the water, sooner with a tight vang that keeps it down. The water drags it aft: the sail is sheeted in when it should be eased, and over she goes */
      const bh = this.heel * sign(this.boom), rise = boomRise(shape, this.load, shape.down * (1 - smooth(11 * D, 20 * D, abs(this.boom)))), out = this.rig.foot;
      this.dip = this.capsized || bh < .2
        ? 0
        : smooth(0, .30, out * cos(rise) * abs(sin(this.boom)) * sin(bh) - (GOOSE + out * sin(rise)) * cos(bh) - .10 * sin(bh));
      if (this.dip) this.boomV -= sign(this.boom) * this.dip * abs(sin(this.boom)) * 1.05 * this.u * abs(this.u) * dt;
      this.boom += this.boomV * dt;
      this.slam *= exp(-dt * 4); this.squeeze *= exp(-dt * .3);
      if (this.push) { this.boom += clamp(this.push * 62 * D - this.boom, -1.3 * dt, 1.3 * dt); this.boomV = 0; }   // held out against the wind by hand
      if (abs(this.boom) > lim && !this.push) {
        const s = sign(this.boom), hit = s * this.boomV;
        if (hit > 1.6) this.slam = min(1, hit * .3);
        this.boom = max(lim, abs(this.boom) - 1.9 * dt) * s; if (hit > 0) this.boomV = 0;
      }

      /* aerodynamic strips */
      let Fx = 0, Fy = 0, Mh = 0, N = 0, flap = 0, clm = 0; const gain = leeGain(w.speed * KN);
      const bs = this.boom >= 0 ? 1 : -1;
      /* after a tack or a gybe the flow over the sail has to build up again: half the lift at once, nine tenths after the air has gone six chords (H. Wagner 1925), two seconds in a moderate wind and four in light air */
      if (bs !== this.was) { if (this.was) this.fresh = 0; this.was = bs; }
      this.fresh += this.aws * dt / (.7 * this.rig.foot);
      const young = this.fresh > 40 ? 0 : .165 * exp(-.091 * this.fresh) + .335 * exp(-.6 * this.fresh);
      const eased = 1 - .08 * smooth(12 * D, 45 * D, abs(this.boom)), { strips, area, aft } = this.rig, rake = .07 + .07 * shape.bend;
      for (let i = 0; i < strips.length; i++) {
        const s = strips[i], o = this.st[i], arm = s.z - .25, g = Math.pow(s.z / 3, .12);
        const vf = wf * g - this.u, vs = (ws * g - this.v) * cphi - this.p * arm;
        const V = hypot(vf, vs) + 1e-6, ef = vf / V, es = vs / V;
        const th = this.boom + bs * twistAt(shape, s.h), ct = cos(th), st = sin(th);
        let nf = st, ns = ct;                                       // normal to the chord (-ct, st)
        let sn = ef * nf + es * ns;
        const wrong = sn * bs < 0 ? 1 - smooth(35 * D, 60 * D, atan2(abs(sn), -ef * ct + es * st)) : 0;
        o.dir = sn < 0 ? -1 : 1;                                    // the side the cloth is blown to. Not the sign of ns: that turns over where the cloth twists out past square
        if (sn < 0) { sn = -sn; nf = -nf; ns = -ns; }
        const al = atan2(sn, -ef * ct + es * st);
        section(al, camberAt(shape, s.h), shape.draft, o, wrong, shape.thin, shape.shut * s.h, eased);
        o.cd += .12 * pow2(o.cl - this.clm) * (1 - o.sep); clm += o.cl * s.s / area;
        o.alpha = al;
        o.cl *= 1 - young * (1 - o.sep);
        let lf = nf - sn * ef, ls = ns - sn * es; const ln = hypot(lf, ls) + 1e-6;
        const cp = lerp(.36 + .2 * (shape.draft - .4), .5, o.sep) * s.c, shake = past ? smooth(edge - 9, edge, past) * s.h : 0;
        o.rev = this.rev; o.sep *= 1 - .9 * this.rev; o.fill *= 1 - .8 * shake;
        const q = .5 * RHO_A * V * V * s.s * (1 + gain * this.rev - .35 * shake) * (this.capsized ? .05 : 1);
        const X = q * (o.cl * lf / ln + o.cd * ef), Y = q * (o.cl * ls / ln + o.cd * es);
        Fx += X; Fy += Y * cphi; Mh += Y * arm;
        N += (MAST_X - rake * s.z - aft * max(0, s.z - 1) - cp * ct) * Y * cphi - (cp * st * cphi + s.z * sphi) * X;
        flap += (1 - o.fill) * s.s / area;
      }
      this.flap = flap; this.clm = clm;                             // lift that varies along the mast leaves more drag behind than lift spread evenly
      const wd = .5 * RHO_A * (.44 + .16 * pow2(this.crewY / REACH)) * this.aws;                       // hull, spars and sailor windage
      Fx += wd * af; Fy += wd * as * 1.7; Fx -= this.dip * 8.5 * this.u * abs(this.u);
      this.drive = Fx; this.sideForce = Fy;
      /* square before a strong wind the sail does not steady the boat, it rocks it: the air leaves the two edges by turns, about in time with her own roll. The further the head of the sail is twisted past square
         (boom right out, loose vang), the harder it rocks; sheeted in a little, with the vang on and some daggerboard down, she runs steadily */
      const square = smooth(125, 160, abs(this.awa) / D) * (1 - this.rev), loose = smooth(4, 26, (abs(this.boom) + twistAt(shape, .8)) / D - 84);
      this.rock = square * smooth(13, 21, w.speed * KN); this.beat += dt * 3.5; const rocks = square * (.06 + .5 * loose);
      this.sway += (rocks - this.sway) * min(1, dt * (rocks > this.sway ? .22 : 1));      // builds up over a few swings
      const sailM = Mh + (this.capsized ? 0 : this.sway * .5 * RHO_A * this.aws * this.aws * area * 3 * sin(this.beat));

      /* foils */
      const spd = hypot(this.u, this.v), help = this.capsized ? 0 : this.assist, level = this.body ? 0 : help;   // help: 1 while the player is mid tack or gybe
      const rt = clamp(c.tiller, -1, 1) * 38 * D; this.rudder += clamp(rt - this.rudder, -2.4 * dt, 2.4 * dt);
      let hydroM = 0;
      const foil = (x, z, S, slope, stall, defl, e, wash) => {
        const vl = this.v + this.r * x + this.p * (z - .25), fw = this.u, q = .5 * RHO_W * S * (fw * fw + vl * vl), d = fw >= 0 ? 1 : -1;
        if (wr) { slope *= 1 - wr.slope; stall *= 1 - wr.stall; }                      // nicks in the leading edge: less lift, and the flow lets go sooner
        const flow = atan2(vl, abs(fw) + .05) - wash, a = flow + defl * d, vent = 1 - .55 * smooth(28 * D, 60 * D, abs(this.heel)),
          cl = foilCL(a, slope, stall) * vent;
        const cd = .0095 + (wr ? wr.cd : 0) + cl * cl / (PI * e) + .9 * smooth(stall, stall + 12 * D, abs(a)) * sin(a) * sin(a), cf = cos(flow), sf = sin(flow);
        const Y = -q * (cl * cf + cd * sf) * cphi; Fx += q * (cl * sf - cd * cf) * d; Fy += Y; N += x * Y;
        hydroM += Y * (z - .25);      // lift stands square to the water, drag lies along it
        return cl;
      };
      const down = c.board, eB = .35 + 2.8 * down,
        clB = foil(BOARD.x, BOARD.z * (.25 + .75 * down), BOARD.s * (.14 + .86 * down), lerp(1.6, 3.9, down), 14 * D, 0, eB, 0);
      // the rudder works in the water the board has already turned
      foil(RUD.x, RUD.z, RUD.s, 3.7, 20 * D, this.rudder, 3, this.u > .4 ? 1.6 * clB / (PI * eB) * down : 0);

      /* hull */
      const plane = smooth(3.2, 4.8, this.u),
        R = (hullDrag(this.u) + (wr ? wr.skin * skinDrag(this.u) : 0)) * heelDrag(this.heel, this.u) * (1 + 12 * pow2(atan2(this.v, max(1, abs(this.u)))));
      const enc = smooth(135 * D, 30 * D, abs(this.twa));            // punching into chop, less of it with the waves on the side, none from behind
      Fx -= sign(this.u) * (R + 60 * Math.pow(sea.hs, 1.5) * enc * min(1, abs(this.u) / 2));
      const side = .5 * RHO_W * .5 * this.v * abs(this.v) + 25 * this.v; Fy -= side; hydroM += side * .3;
      N -= 58 * this.u * abs(this.u) * sphi * (1 + 3 * abs(sphi));   // a heeled hull carves away from its low side: leaning to leeward she rounds up
      N -= this.r * (60 + 85 * spd) + 60 * this.r * abs(this.r);
      const grip = .5 * RHO_W * RUD.s * max(.5, this.u * this.u) * 3.7 * -RUD.x;
      this.bal += (clamp(this.rudder - N / grip, -9 * D, 9 * D) - this.bal) * min(1, dt * 2);      // the rudder angle that would keep her straight
      if (spd < .9 && !this.push && !this.stuck) N += c.tiller * 34 * (1 - spd / .9);            // sculling to escape from irons
      if (help) {                                                   // a well-timed roll: the boat carries its way and keeps turning
        const near = 1 - smooth(35 * D, 60 * D, abs(this.twa));
        N += help * near * (c.tiller * 150 - this.r * 60); Fx += help * near * max(0, min(1.9, this.way * .8) - this.u) * 170;
      }

      /* flattening a rolled boat fans the sail: it wins back the way she had, never more (racing rule 42.3) */
      if (this.squeeze > .02 && !this.capsized) Fx += this.squeeze * max(0, min(2.6, this.way * .97) - this.u) * 420;
      if (!help && !this.body && this.squeeze < .05) this.way += (spd - this.way) * dt * .5;

      /* waves: ride height, trim and a push down their faces */
      const e = 1.65, hb = sea.height(this.x + sh * e, this.z - ch * e), hs = sea.height(this.x - sh * e, this.z + ch * e);
      const hm = sea.height(this.x, this.z), hl = sea.height(this.x + ch * .55, this.z + sh * .55), hp = sea.height(this.x - ch * .55, this.z - sh * .55);
      const slope = (hb - hs) / (2 * e), roll = atan2(hp - hl, 1.1);
      /* down the face of a wave she slides, up the back of the next she labours. On a run a good sailor works every wave, with a pull on the sheet and a shift of weight as the stern lifts (racing rule 42.3 allows both),
         and gets more out of the face than the back takes away: measured downwind speeds are a fifth above flat water */
      Fx -= MASS * G * slope * (slope < 0 ? 1 + .7 * smooth(95 * D, 130 * D, abs(this.twa)) : 1); this.waveSlope = slope;
      const yT = (hb + hs + 2 * hm) / 4 + .03 * plane, kP = 1 - exp(-dt * 9);
      this.y += (yT - this.y) * kP;
      const trimBow = .035 * smooth(1.8, 3, this.u) - .008 * plane - .02 * smooth(2.0, 3, -this.u);
      const oldPitch = this.pitch; this.pitch += (slope * .85 + trimBow - this.pitch) * (1 - exp(-dt * 6));
      this.spray = max(this.spray * exp(-dt * 3), clamp((this.pitch - oldPitch) / dt * this.u * .35 + (this.u - 3.2) * .2, 0, 1));

      /* roll and the sailor */
      const wMg = CREW * G * .84;
      const want = -(sailM + hydroM);
      this.crewM += (want - this.crewM) * min(1, dt * 5);
      let yT2;
      /* the heel a good sailor holds: in light air a few degrees to leeward on the beat and well over to windward on the run, where the hull wets less and the rudder goes light; from about 9 knots flat. By the lee a few degrees to windward in any but a strong wind */
      const kn = this.tws * KN, A = abs(this.awa) / D,
        tilt = 12 * max((1 - smooth(7, 11, kn)) * smooth(95, 135, A), .5 * this.rev * (1 - smooth(11, 17, kn))) - 5 * (1 - smooth(4.5, 8, kn)) * (1 - smooth(45, 75, A));
      const hT = this.held += (tilt * D * this.face - this.held) * min(1, dt * .8),
        lift = (MASS * G * formArm(hT) - (.44 * wMg + RIG * G * 2.3) * sin(hT)) / wMg;
      if (c.autoHike)
        yT2 = clamp(this.crewM / wMg + lift - 2.0 * (this.heel - hT) - lerp(1.5, .5, this.rock) * this.p, this.face > 0 ? -.35 : -REACH, this.face > 0 ? REACH : .35) * this.crewSkill;
      else yT2 = this.face * lerp(-.25, REACH, c.hike);
      if (T && this.face === T.s) yT2 = T.s * lerp(.22, .5, smooth(-14, 4, -T.s * this.twa / D));      // sits in, then hangs on until the boom is over
      if (this.body) {
        this.bodyT += dt; const s = this.bodySide;
        if (this.body === 1)
          yT2 = s * clamp((this.crewM / wMg + 2.4 * (s * 27 * D - this.heel) - .8 * this.p) * s,  -.55, REACH);   // hang on the old side and pull the boat over
        else {
          yT2 = clamp(this.crewM / wMg - 3.4 * this.heel - 1.3 * this.p, -REACH, REACH);
          if (abs(this.heel) < 4 * D && abs(this.p) < .25 && this.bodyT > .35 || this.bodyT > 3) this.body = 0;
        }  // across, and squeeze it flat
      }
      if (abs(this.boom) > 1.5 * D) this.face = -sign(this.boom);   // the side the sailor sits on: opposite the boom, steady even dead downwind
      const vMax = (this.body ? 2.8 : 1.7 + max(.9 * help, c.autoHike ? 1.3 * smooth(8 * D, 22 * D, abs(this.heel)) : 0)) * dt;
      this.crewY += clamp(yT2 - this.crewY, -vMax, vMax);
      if (abs(this.crewY) > .14) this.side = sign(this.crewY);
      /* by hand: leaning out further than the sail needs rolls the boat to windward, but the sailor comes in again before it goes over */
      let arm = this.crewY;
      if (!c.autoHike && !this.body) { const need = this.crewM * this.face / wMg, over = arm * this.face - need, run = smooth(100 * D, 135 * D, abs(this.awa));
        const soft = over > 0 ? .36 * tanh(over / .45) * (1 - smooth(8 * D, 22 * D, this.heel * this.face)) : lerp(over, .15 * tanh(over / .2), run);
        arm = this.face * (need + soft) - (over > 0 ? .35 : .35 * run) * this.p;
      }
      const relHeel = this.heel - roll * .6;
      let M = sailM + hydroM - MASS * G * formArm(relHeel) + wMg * arm * cphi + CREW * G * lerp(.44, .24, smooth(.5, REACH, abs(arm))) * sphi + RIG * G * 2.3 * sphi;
      M -= this.p * (95 + 12 * spd);
      M += this.slam * bs * 34 * area * (1 - .7 * help);
      M -= level * (this.p * 420 + 2200 * (this.heel - (T ? T.heel : 0)));

      if (this.capsized) {
        this.capsized += dt; Fx = -120 * this.u; Fy = -300 * this.v; N = -140 * this.r;
        const d = sign(this.heel) || 1;
        if (this.righting) {
          this.righting = this.righting + dt || .001; const k = smooth(0, 4.2, this.righting);
          this.heel = d * (this.righting < 0 ? 94 + 86 * smooth(0, TURTLE, -this.righting) : lerp(94, 6, k)) * D; this.p = 0;
          this.crewY = -d * lerp(.9, .45, k);
          if (this.righting > 4.3) { this.capsized = 0; this.righting = 0; this.p = 0; this.boom *= .5; c.sheet = min(c.sheet, .2); c.autoHike = true; }
        // left alone on her side the mast sinks, sooner when the wind presses on the hull, and she turns upside down
        } else {
          const a = abs(this.heel) / D, over = this.turtle && this.capsized > clamp(26 - 1.1 * this.tws * KN, 9, 20);
          this.heel = over && a > 92
            ? d * min(180, a + (3 + 15 * sin(PI * clamp((a - 94) / 86, 0, 1))) * dt) * D
            : this.heel + (d * 94 * D - this.heel) * min(1, dt * 2);
          this.p = 0;
        }
      } else {
        this.p += M / 165 * dt; this.heel += this.p * dt;
        if (abs(this.heel) > 76 * D) {
          this.why = this.dip > .1 && lim > abs(this.boom) + 3 * D
            ? 'boom'
            : this.heel * this.face > 0 ? this.rock > .15 ? 'roll' : '' : this.fresh < 9 && abs(this.awa) > 80 * D ? 'gybe' : 'power';
          this.capsized = .01; this.righting = 0;
        }      // why: what threw her over, for the coach
      }

      /* integrate */
      this.u += (Fx / (MASS * 1.06) + this.v * this.r) * dt;
      this.v += (Fy / (MASS * 1.75) - this.u * this.r * .55) * dt;
      this.r += N / 235 * dt;
      this.heading = wrap(this.heading + this.r * cphi * dt);
      this.x += (sh * this.u + ch * this.v) * dt; this.z += (-ch * this.u + sh * this.v) * dt;
      if (wind.flow) { const f = wind.stream(this.x); this.x += f[0] * dt; this.z += f[1] * dt; }      // the water carries her along
      this.leeway = atan2(this.v, max(.3, this.u));
      const cog = this.heading + this.leeway; this.sog = spd; this.cog = cog;
      this.vmg = spd * cos(wrap(cog - w.from));
      // off the wind the side away from the boom, as in the racing rules, by the lee as well
      this.windward = abs(this.awa) > 90 * D && abs(this.boom) > 20 * D ? this.face : this.awa >= 0 ? 1 : -1;
      if (!isFinite(this.u + this.v + this.r + this.heel)) this.reset(this.x || 0, this.z || 0, this.heading || 0);
    }
    /** Throw your weight: on = roll the boat over you, off = cross to the high side and flatten it. */
    roll(on) {
      if (on && !this.body && !this.capsized) { this.body = 1; this.bodyT = 0; this.bodySide = this.face; }
      else if (!on && this.body === 1) {
        this.body = 2; this.bodyT = 0;
        if (this.face !== this.bodySide) this.squeeze = smooth(6 * D, 18 * D, this.heel * this.bodySide);
      }
    }
    /** From her side it takes 4.3 seconds. From upside down the hull has to come round to her side first, slowly in the beginning: righting counts up from below 0 for that. */
    rightUp() {
      if (!this.capsized || this.righting) return;
      const k = clamp((abs(this.heel) / D - 94) / 86, 0, 1); this.righting = k > .01 ? -TURTLE * (.5 - sin(asin(1 - 2 * k) / 3)) : .001;
    }
  }
  const pow2 = x => x * x, TURTLE = 6.2;                              // seconds from upside down to her side

  /** The settings a good sailor would have on for a wind strength (knots), true wind angle (radians) and rig. Within half a percent of the fastest trim there is in this model on a beat, and on the same side as what coaches teach:
   *  beat:  vang just snug in light air, down to where the sheet pulls it block to block from 8 knots, bar tight ("super vang") from 16; cunningham only takes the wrinkles out up to 8, starts to depower at 12, all the way on from 18;
   *         foot fullest at 8 to 10 knots, flatter in very light air, tight in a strong wind.
   *  reach: vang never past block to block, foot full; cunningham off unless she is overpowered. Daggerboard up bit by bit as she bears away.
   *  run:   leech a little open, everything else off, a quarter of the board left down; in a strong wind more vang and half the board, or she starts to roll.
   *  Sources: thesailingstore.com, ILCA 7 sail settings; Laser Radial tips (Australian Sailing coaches); Laser training manual (callalajuniorsailingschool.org); ILCA technical course for coaches. */
  function rigGuide(kn, twa, rig = RIGS['7']) {
    kn *= rig.k;
    const a = abs(twa) / D, B = 1 - smooth(50, 88, a), R = smooth(112, 152, a), X = 1 - B - R, s = (x, y) => smooth(x, y, kn),
      broad = smooth(86, 128, a), mix = (b, x, r) => clamp(B * b + X * x + R * r, 0, 1);
    return {
      vang: mix(.27 + .29 * s(4, 9) + .44 * s(11.5, 17.5), .22 + .26 * s(5, 12) + .12 * s(15, 21), .20 + .25 * s(9, 21)),
      cunningham: mix(.04 + .96 * s(6.5, 20), .85 * s(9, 21) * (1 - .75 * broad), 0),
      outhaul: mix(.33 + .17 * (1 - s(4, 8)) + .62 * s(10, 23), .05 + .22 * (1 - s(4, 8)) + .65 * s(11, 24) * (1 - .8 * broad), .05 + .15 * (1 - s(4, 8)) + .15 * s(16, 26)),
      board: max(1 - .75 * smooth(50, 138, a) - .38 * s(11, 18) * smooth(50, 72, a) * (1 - smooth(95, 125, a)), .45 * s(13, 23) * smooth(140, 162, a))
    };
  }

  /** Steers to a heading; used by the rivals and by the tests. */
  function helm(boat, target, gain = 1) {
    const e = wrap(target - boat.heading), sp = clamp(boat.u, .8, 5);
    boat.ctl.tiller = clamp(gain * (2.6 * e - 1.1 * boat.r) * 2 / (sp + .6) + boat.bal / (38 * D), -.85, .85);
  }

  const api = {
    hullDrag, skinDrag, heelDrag, Wind, Sea, Boat, RIGS, sailShape, camberAt, twistAt, sheetLimit, boomRise, GOOSE, leeLimit, section,
    rigGuide, helm, shadow, hulls, LENGTH, noise, noiseData, NOISE_N, D, KN, clamp, lerp, smooth, wrap
  };
  root.Phys = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
