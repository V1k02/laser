/* The start of a race as the race office gives it, by the racing rules (26 and 29.1): flags on the launch, and a horn to draw attention to them.
 *   warning      5 minutes before: the flag of the class goes up, one sound
 *   preparatory  4 minutes before: flag P goes up, one sound. From now on the boats are racing
 *   one minute   flag P comes down, one long sound
 *   start        the class flag comes down, one sound
 *   recall       somebody was over the line too early: flag X and one sound, until they are all back, for four minutes at most
 * A start of three minutes, as at a club, leaves two of them out of the wait. The short one begins inside the last minute, with only the class flag up. */
(function () {
  'use strict';
  const LENGTHS = [40, 180, 300], ONE = 60, X_LASTS = 240;
  const prep = len => len - 60;                                     // seconds before the start at which flag P goes up

  /** What is flying t seconds from the start (negative: before it), without a recall. */
  const flying = (len, t) => ({ class: t >= -len && t < 0, P: len > ONE && t >= -prep(len) && t < -ONE });

  /** The race office of one race. */
  class Office {
    constructor(len) { this.len = LENGTHS.includes(len) ? len : LENGTHS[0]; this.t = -Infinity; this.X = false; this.up = flying(this.len, -Infinity); }
    /** early: how many boats are still on the wrong side after a start that was too early. Returns the signals of this moment: [name, seconds of horn]. */
    step(t, early = 0) {
      const L = this.len, was = this.t, now = [], due = at => was < at && t >= at; this.t = t;
      if (was === -Infinity) { if (L > ONE && t < -L + 1) now.push(['warning', .8]); }
      else {
        if (L > ONE && due(-prep(L))) now.push(['preparatory', .8]);
        if (L > ONE && due(-ONE)) now.push(['minute', 2.2]);
        if (due(0)) now.push(['start', 1]);
      }
      if (due(.9) && early) { this.X = true; now.push(['recall', .8]); }
      if (this.X && (!early || t > X_LASTS)) { this.X = false; now.push(['clear', 0]); }
      this.up = { ...flying(L, t), X: this.X }; return now;
    }
  }

  /* ---------- the flags ---------- */
  /** Every class has its own colour, as at the big ILCA regattas. The number stands in for the badge of the class. */
  const CLASS = { 7: ['#f6f5f0', '#c4231c'], 6: ['#1f8a4c', '#ffffff'], 4: ['#f3c622', '#14303d'] };
  const NAME = { class: tr`Class flag`, P: tr`Flag P`, X: tr`Flag X` };
  const art = (k, rig) => k === 'P' ? '<path fill="#1c4fa3" d="M0 0h28v20H0z"/><path fill="#fff" d="M8.500 6h11v8h-11z"/>' : k === 'X' ? '<path fill="#fff" d="M0 0h28v20H0z"/><path fill="#1c4fa3" d="M11.500 0h5v7.500H28v5H16.500V20h-5v-7.500H0v-5h11.500z"/>'
    : `<path fill="${CLASS[rig][0]}" d="M0 0h28v20H0z"/><text x="14" y="15.500" text-anchor="middle" font-family="Barlow Condensed,sans-serif" font-weight="700" font-size="16" fill="${CLASS[rig][1]}">${rig}</text>`;
  const svg = (k, rig) => `<svg viewBox="0 0 28 20" role="img" aria-label="${NAME[k]}">${art(k, rig)}</svg>`;
  /** The flags that are up, for the clock on the screen. */
  const row = (up, rig) => ['class', 'P', 'X'].filter(k => up[k]).map(k => svg(k, rig)).join('');

  /** The same on a cloth in the 3D world. */
  function cloth(k, rig) {
    const c = document.createElement('canvas'), g = c.getContext('2d'), w = c.width = 140, h = c.height = 100, box = (f, x, y, a, b) => {
      g.fillStyle = f; g.fillRect(x, y, a, b);
    };
    if (k === 'P') {
      box('#1c4fa3', 0, 0, w, h); box('#fff', 42, 30, 56, 40);
    } else if (k === 'X') {
      box('#fff', 0, 0, w, h); box('#1c4fa3', 58, 0, 24, h); box('#1c4fa3', 0, 38, w, 24);
    } else if (k === 'line') box('#ee6a1c', 0, 0, w, h);
    else {
      box(CLASS[rig][0], 0, 0, w, h); g.fillStyle = CLASS[rig][1]; g.font = '700 84px "Barlow Condensed",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(rig, w / 2, h / 2 + 5);
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const NX = 8, NY = 3, W = .98, H = .70;
  /** Flags on the yard of the launch. o: the launch, bow to the wind along its own +x, so the cloth streams towards -x. */
  class Mast {
    constructor(o) {
      this.flags = {}; this.t = 0; this.rig = '';
      o.traverse(q => { if (/^Flag|RedPaint/.test(q.material?.name || '')) q.visible = false; });      // the painted boards that stood in for flags
      /* z: which arm of the yard, y: how high it flies. The orange flag marks this end of the starting line and is always up */
      for (const [k, z, y] of [['line', 0, 4.52], ['class', -.62, 3.22], ['P', .62, 3.22], ['X', .62, 3.22]]) {
        const g = new THREE.PlaneGeometry(W, H, NX, NY); g.translate(-W / 2, -H / 2, 0);
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .85, metalness: 0 }));
        m.position.set(-.06, y, z); m.castShadow = true; m.visible = k === 'line';
        m.material.map = k === 'class' ? null : cloth(k); o.add(m);
        this.flags[k] = { m, y, up: k === 'line' ? 1 : 0, base: g.attributes.position.array.slice(), ph: z * 7 + y };
      }
    }
    dress(rig) {
      if (rig === this.rig) return;
      this.rig = rig; const f = this.flags.class.m.material; f.map?.dispose(); f.map = cloth('class', rig);
      f.needsUpdate = true;
    }
    /** up: { class, P, X }, w: wind in m/s. */
    tick(dt, up, w, rig) {
      this.dress(rig); this.t += dt; const lift = Math.min(1, Math.max(.12, (w - 1) / 5)), t = this.t;
      for (const k in this.flags) {
        const f = this.flags[k], to = k === 'line' || up && up[k] ? 1 : 0;
        f.up += Math.max(-dt / .9, Math.min(dt / .9, to - f.up)); f.m.visible = f.up > .02;
        if (!f.m.visible) continue;
        f.m.position.y = f.y - (1 - f.up) * 1.5; const p = f.m.geometry.attributes.position, a = p.array, b = f.base;
        for (let i = 0; i < a.length; i += 3) {
          // s: 0 at the hoist, 1 at the free end
          const s = -b[i] / W, wave = Math.sin(s * 7.5 - t * (5 + w * .9) + f.ph) * .10 + Math.sin(s * 12 - t * (8 + w) + b[i + 1] * 3) * .035;
          a[i] = b[i] * (.35 + .65 * lift); a[i + 1] = b[i + 1] - s * s * (1 - lift) * .55 - s * .04; a[i + 2] = wave * s * (.6 + .5 * lift);
        }
        p.needsUpdate = true; f.m.geometry.computeVertexNormals();
      }
    }
  }
  window.Signals = { CLASS, LENGTHS, Office, Mast, flying, row, svg, NAME };
})();
