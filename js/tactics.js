/* Wind that rewards a plan. Every race gets one of three patterns, and the coach and the rivals read it the way racing sailors are taught:
     swing: the wind goes back and forth round an average. Stay on the tack that is lifted, tack when it heads you, keep near the middle.
     turn:  it keeps turning one way. Sail toward the new wind first, and tack back before the layline.
     side:  one side has more wind, and it bends round the land there. Go to that side.
   Sources: David Dellenbaugh, "Wind direction: oscillating or persistent" and "Sail fast up the first beat in persistent shifts" (WindCheck); at Garda the right side, under the cliffs, has more wind in the Ora
   (class reports from Torbole and Riva). Our courses are about a tenth of the real length, so the swings are quicker too: one or two on a beat.
   Angles in degrees, + is to the right looking upwind (the wind veers). */
(function () {
  'use strict';
  const P = window.Phys, { clamp, wrap, lerp, D } = P;
  /** The same numbers from the same seed, so everyone in an online race has the same wind. */
  function dice(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /** V: the regatta. V.wind can fix the pattern: { kind, dir }. */
  function plan(V, seed) {
    const r = dice(Math.round(seed * 1000) + [...V.id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7)); r(); r();
    const fix = V.wind || {}, x = r(), kind = fix.kind || (x < .44 ? 'swing' : x < .74 ? 'turn' : 'side'), dir = fix.dir || (r() < .5 ? -1 : 1), wild = clamp(V.gust, .7, 1.4), big = r();
    const q = { kind, dir: kind === 'swing' ? 0 : dir, seed, gun: 0, osc: 0, per: 70 + 34 * r(), ph: r(), turn: 0, t0: -10, t1: 1, side: 0, bend: 0 };
    if (kind === 'swing') q.osc = (6 + 2.5 * big) * wild;
    if (kind === 'turn') { q.turn = dir * (11 + 6 * big); q.t1 = 130 + 70 * r(); q.osc = 1.8 * wild; }
    if (kind === 'side') { q.side = dir * (.34 + .12 * big); q.bend = dir * (4 + 3 * r() + 3 * P.smooth(13, 17, V.kn || 11));      /* a boat hiked flat out gets little from more wind, so there the bend counts */ q.osc = 2.4 * wild; }
    return q;
  }

  /** What the race office and the locals say before the start. */
  const forecast = q => q.kind === 'swing' ? tr`The wind swings back and forth, about ${Math.round(q.osc)}° each way.` : q.kind === 'turn' ? q.dir > 0 ? tr`The wind is expected to keep turning right during the race.` : tr`The wind is expected to keep turning left during the race.`
    : q.dir > 0 ? tr`There is more wind on the right side of the course.` : tr`There is more wind on the left side of the course.`;
  const tip = q => q.kind === 'swing' ? tr`Stay near the middle. Sail the tack that points you closer to the mark, and tack when the wind swings against you.` : q.kind === 'turn' ? q.dir > 0 ? tr`Go right first, toward the new wind. When it has turned you tack and point almost at the mark.` : tr`Go left first, toward the new wind. When it has turned you tack and point almost at the mark.`
    : q.dir > 0 ? tr`Work the right side: darker water means more wind. Do not sail past the line that takes you to the mark.` : tr`Work the left side: darker water means more wind. Do not sail past the line that takes you to the mark.`;

  /** Which way a boat is tacking: +1 when she sails to the right of the wind (port tack). */
  const heads = (b, up) => Math.sign(wrap(b.heading - up)) || 1;
  /** How much the wind helps on this tack, against its average: + lifted, - headed. */
  const lift = (b, up, avg) => -wrap(up - avg) / D * heads(b, up);
  /** Is this leg sailed against the wind? s: the leg's end, from: where it begins. */
  const upwind = (from, to, up) => Math.abs(wrap(Math.atan2(to[0] - from[0], -(to[1] - from[1])) - up)) < 44 * D;

  /** A plan for one boat on a beat to c: the lane she keeps to (its middle and half width, metres right of the mark) and whether to tack now.
   *  m: { s, last, want } is her memory. keen: 0 to 1, how well she reads the wind. */
  function advise(q, m, b, c, up, avg, t, keen = 1) {
    const s = heads(b, up); if (m.s !== s) { if (m.s) m.last = t; m.s = s; m.want = 0; }
    const L = lift(b, up, avg), out = { mid: 0, wide: 46, flip: false, lift: L }; if (!q || !keen) return out;
    if (q.kind === 'swing') { if (!m.want && L < -Math.max(3, q.osc * lerp(.75, .42, keen)) && t - (m.last ?? -99) > 13) m.want = -s; if (m.want === s || L > -1) m.want = 0; out.flip = !!m.want; out.wide = 52; }
    else {                                                         // one long board to the good side, then back to the mark; tacks cost more than a small detour gives
      const ux = Math.sin(up), uz = -Math.cos(up), dx = c[0] - b.x, dz = c[1] - b.z, fwd = dx * ux + dz * uz, off = (dx * uz - dz * ux) * q.dir;      // off: metres already on the good side
      const more = q.kind === 'turn' ? q.turn * q.dir * (1 - P.smooth(q.t0, q.t1, t)) : 0, far = fwd * Math.tan((44 - .5 * more) * D) * (q.kind === 'turn' ? .96 : .88) * lerp(.45, 1, keen), back = lerp(40, 18, keen);
      out.mid = q.dir * (far - back) / 2; out.wide = Math.max(12, (far + back) / 2); if (off > far * .6) m.been = true;
      if (!m.been && !m.want && s !== q.dir && fwd > 50 && off < far * .35 && t - (m.last ?? -99) > 9) m.want = -s; if (fwd < 45) m.want = 0; if (fwd < 30) m.been = false; out.flip = !!m.want;
    }
    return out;
  }

  window.Tactics = { plan, forecast, tip, advise, lift, heads, upwind };
})();
