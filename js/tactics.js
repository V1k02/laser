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
  function dice(seed) {
    let a = seed >>> 0;
    return () => {
      a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  /** V: the regatta. V.wind can fix the pattern: { kind, dir }. In one race of two the wind also grows or fades. V.flow: the current there, see js/races.js; a tide runs in or out.
   *  plain: as it was before there was any of that, for a race against an older best. */
  function plan(V, seed, plain) {
    const r = dice(Math.round(seed * 1000) + [...V.id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7)); r(); r();
    const fix = V.wind || {}, x = r(), kind = fix.kind || (x < .44 ? 'swing' : x < .74 ? 'turn' : 'side'), dir = fix.dir || (r() < .5 ? -1 : 1),
      wild = clamp(V.gust, .7, 1.4), big = r();
    const q = { kind, dir: kind === 'swing' ? 0 : dir, seed, gun: 0, osc: 0, per: 70 + 34 * r(), ph: r(), turn: 0, t0: -10, t1: 1, side: 0, bend: 0 };
    if (kind === 'swing') q.osc = (6 + 2.5 * big) * wild;
    if (kind === 'turn') { q.turn = dir * (11 + 6 * big); q.t1 = 130 + 70 * r(); q.osc = 1.8 * wild; }
    if (kind === 'side') {
      q.side = dir * (.34 + .12 * big); q.bend = dir * (4 + 3 * r() + 3 * P.smooth(13, 17, V.kn || 11));      /* a boat hiked flat out gets little from more wind, so there the bend counts */
      q.osc = 2.4 * wild;
    }
    if (plain) return q;
    const g = r();
    if (g < .3) q.grow = .12 + .12 * r(); else if (g > .8) q.grow = -.10 - .10 * r();
    q.t2 = 20 + 40 * r(); q.t3 = q.t2 + 150 + 60 * r();
    if (V.flow) q.flow = stream(V.flow, V.flow.tide && r() < .5 ? -1 : 1, .65 + .35 * r()); return q;
  }

  /** The current of a place on the game's water. F: { kn, to, side }, s: which way, k: how strong now. */
  const stream = (F, s, k) => { const v = F.kn * k * s / P.KN; return { x: Math.sin(F.to * D) * v, z: -Math.cos(F.to * D) * v, side: F.side || 0 }; };
  /** The current in words, or nothing. */
  function tide(f) {
    if (!f) return ''; const kn = num(Math.hypot(f.x, f.z) * P.KN, 1), a = wrap(Math.atan2(f.x, -f.z)) / D;
    return (Math.abs(a) < 45
      ? tr`A current of ${kn} knots runs up the course, against the wind.`
      : Math.abs(a) > 135
        ? tr`A current of ${kn} knots runs down the course, with the wind.`
        : a > 0
          ? tr`A current of ${kn} knots runs across the course, from left to right.`
          : tr`A current of ${kn} knots runs across the course, from right to left.`)
      + (f.side ? ` ${f.side > 0 ? tr`It is stronger on the right side.` : tr`It is stronger on the left side.`}` : '');
  }
  /** What to do about it. */
  function drift(f) {
    if (!f) return ''; const a = Math.abs(wrap(Math.atan2(f.x, -f.z))) / D;
    return a < 45
      ? tr`It pushes you over the line, so wait further back. Tack for the mark a little earlier than it looks.`
      : a > 135
        ? tr`It carries you away from the line, so wait close to it. Tack for the mark a little later than it looks.`
        : tr`Aim a little upstream of where you want to go. On the tack that goes with the stream you reach the turning point for the mark sooner than it looks.`;
  }

  /** What the race office and the locals say before the start. */
  const wind = q => q.kind === 'swing' ? tr`The wind swings back and forth, about ${Math.round(q.osc)}° each way.` : q.kind === 'turn' ? q.dir > 0
    ? tr`The wind is expected to keep turning right during the race.`
    : tr`The wind is expected to keep turning left during the race.`
    : q.dir > 0 ? tr`There is more wind on the right side of the course.` : tr`There is more wind on the left side of the course.`;
  const forecast = q => [
    wind(q), !q.grow ? '' : q.grow > 0 ? tr`It should build during the race.` : tr`It should fade during the race.`, tide(q.flow)
  ].filter(Boolean).join(' ');
  const play = q => q.kind === 'swing' ? tr`Stay near the middle. Sail the tack that points you closer to the mark, and tack when the wind swings against you.` : q.kind === 'turn' ? q.dir > 0
    ? tr`Go right first, toward the new wind. When it has turned you tack and point almost at the mark.`
    : tr`Go left first, toward the new wind. When it has turned you tack and point almost at the mark.`
    : q.dir > 0
      ? tr`Work the right side: darker water means more wind. Do not sail past the line that takes you to the mark.`
      : tr`Work the left side: darker water means more wind. Do not sail past the line that takes you to the mark.`;
  const tip = q => [
    play(q),
    !q.grow ? '' : q.grow > 0 ? tr`Be ready to flatten the sail as the wind grows.` : tr`Give the sail more shape as the wind goes.`,
    drift(q.flow)
  ].filter(Boolean).join(' ');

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
    if (q.kind === 'swing') {
      if (!m.want && L < -Math.max(3, q.osc * lerp(.75, .42, keen)) && t - (m.last ?? -99) > 13) m.want = -s;
      if (m.want === s || L > -1) m.want = 0;
      out.flip = !!m.want; out.wide = 52;
    }
    // one long board to the good side, then back to the mark; tacks cost more than a small detour gives
    else {
      // off: metres already on the good side
      const ux = Math.sin(up), uz = -Math.cos(up), dx = c[0] - b.x, dz = c[1] - b.z, fwd = dx * ux + dz * uz, off = (dx * uz - dz * ux) * q.dir;
      const more = q.kind === 'turn' ? q.turn * q.dir * (1 - P.smooth(q.t0, q.t1, t)) : 0,
        far = fwd * Math.tan((44 - .5 * more) * D) * (q.kind === 'turn' ? .96 : .88) * lerp(.45, 1, keen), back = lerp(40, 18, keen);
      out.mid = q.dir * (far - back) / 2; out.wide = Math.max(12, (far + back) / 2); if (off > far * .6) m.been = true;
      if (!m.been && !m.want && s !== q.dir && fwd > 50 && off < far * .35 && t - (m.last ?? -99) > 9) m.want = -s;
      if (fwd < 45) m.want = 0;
      if (fwd < 30) m.been = false;
      out.flip = !!m.want;
    }
    return out;
  }

  window.Tactics = { plan, stream, tide, drift, forecast, tip, advise, lift, heads, upwind };
})();
