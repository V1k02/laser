/* The visible boat: bending mast, cloth sail, rigging, telltales and the sailor. Reads a Phys.Boat, never writes to it.
 * Boat space: +X bow, +Y up, +Z starboard, origin at the waterline amidships. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, lerp, smooth, D } = P;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const LINES = { sheet: 0x2f5d73, vang: 0xb8301c, cunningham: 0x2f8a4e, outhaul: 0x1f62b0 };

  /* ---------- sailcloth ---------- */
  const TRIM = { 6: '#1c5fc4', 4: '#f5780f' };                       // corners of the sail by class, as on the real ones; the ILCA 7 is all white
  const CW = 1024, CH = 2048; let weave = null;
  /** Bare cloth. Its thousands of threads are drawn once for all sails that are made together. */
  let tired = 0;
  function cloth() {
    clearTimeout(tired); tired = setTimeout(() => { weave.width = weave.height = 0; weave = null; }, 5000);
    if (weave) return weave;
    weave = document.createElement('canvas'); weave.width = CW; weave.height = CH; const g = weave.getContext('2d');
    g.fillStyle = '#eceae2'; g.fillRect(0, 0, CW, CH);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '90,100,110'},${.03 * Math.random()})`;
      g.fillRect(Math.random() * CW, Math.random() * CH, 2 + Math.random() * 50, 1);
    }
    return weave;
  }
  function sailTexture(...q) {
    const t = new THREE.CanvasTexture(sailCloth(...q)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    window.Files.lean(t, async () => sailCloth(...q)); return t;
  }
  /** size: 1, or less for a sail that is never seen close up. */
  function sailCloth(number, accent, mirror, nat, trim, size = 1) {
    const W = CW, H = CH, c = document.createElement('canvas'); c.width = W * size; c.height = H * size;
    const g = c.getContext('2d'); g.scale(size, size);
    if (mirror) { g.translate(W, 0); g.scale(-1, 1); }              // drawn as seen from this side, so numbers always read
    g.drawImage(cloth(), 0, 0);
    const X = u => (mirror ? 1 - u : u) * W, Y = h => (1 - h) * H;
    g.lineWidth = 3;
    for (let i = 1; i < 11; i++) {                                  // cross-cut panel seams
      const y = Y(i / 11);
      g.strokeStyle = 'rgba(120,130,135,.34)'; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y - 26 * (mirror ? -1 : 1)); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(0, y + 5); g.lineTo(W, y + 5 - 26 * (mirror ? -1 : 1)); g.stroke();
    }
    const tri = (pts, f) => { g.fillStyle = f; g.beginPath(); pts.forEach(([u, h], i) => i ? g.lineTo(X(u), Y(h)) : g.moveTo(X(u), Y(h))); g.fill(); };
    if (!trim) {
      tri([[0, 0], [.17, 0], [0, .075]], 'rgba(170,176,178,.6)'); tri([[1, 0], [.82, 0], [1, .085]], 'rgba(170,176,178,.6)');
      tri([[0, .9], [1, .93], [1, 1], [0, 1]], 'rgba(170,176,178,.5)');
    }
    else for (const [u, h, p, q] of [
      [0, 0, [.21, 0], [0, .115]], [1, 0, [.77, 0], [1, .135]], [.5, 1, [0, .895], [1, .915]]
    ]) {   // coloured corners: tack, clew and head, with seams fanning out of each
      tri(h ? [p, q, [1, 1], [0, 1]] : [[u, h], p, q], trim); g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 3;
      for (const t of [.25, .5, .75]) { g.beginPath(); g.moveTo(X(u), Y(h)); g.lineTo(X(lerp(p[0], q[0], t)), Y(lerp(p[1], q[1], t))); g.stroke(); }
      g.strokeStyle = 'rgba(20,40,60,.3)'; g.beginPath(); g.moveTo(X(p[0]), Y(p[1])); g.lineTo(X(q[0]), Y(q[1])); g.stroke();
    }
    for (const [h, l] of [[.26, .30], [.49, .36], [.72, .44]]) {     // battens
      const y = Y(h); g.fillStyle = 'rgba(205,205,198,.95)'; g.fillRect(Math.min(X(1 - l), X(1)), y - 13, l * W, 26);
      g.strokeStyle = 'rgba(110,120,125,.5)'; g.strokeRect(Math.min(X(1 - l), X(1)), y - 13, l * W, 26);
    }
    /* window */
    g.save(); const wx = Math.min(X(.16), X(.56)), ww = .40 * W; g.beginPath(); g.roundRect(wx, Y(.205), ww, .115 * H, 46); g.clip(); g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(165,195,205,.24)'; g.fillRect(0, 0, W, H); g.restore();
    g.strokeStyle = 'rgba(120,130,135,.6)'; g.lineWidth = 7; g.beginPath(); g.roundRect(wx, Y(.205), ww, .115 * H, 46); g.stroke();
    /* own insignia: three ruffled gust lines under a small disc */
    g.strokeStyle = g.fillStyle = accent; g.lineCap = 'round'; const cx = X(.40), cy = Y(.80);
    g.beginPath(); g.ellipse(cx + 48, cy - 70, 30, 24, 0, 0, 7); g.fill();
    for (let k = 0; k < 3; k++) {
      g.lineWidth = 19 - k * 3; g.beginPath();
      for (let t = 0; t <= 1; t += .04) {
        const x = cx + (t - .5) * (250 - k * 62), y = cy + k * 38 + Math.sin(t * 9.4 + k) * 11;
        t ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
    g.fillStyle = '#12303b'; g.font = '700 190px "Barlow Semi Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(X(.47), Y(mirror ? .575 : .635)); g.scale(1.02, .72); g.fillText(number, 0, 0);
    if (nat) { g.font = g.font.replace('190', '150'); g.fillText(nat, 0, -176); }
    g.restore();
    return c;
  }

  const NU = 20, NV = 34;
  function sailGeometry() {
    const g = new THREE.BufferGeometry(), n = (NU + 1) * (NV + 1), uv = new Float32Array(n * 2), idx = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const k = j * (NU + 1) + i; uv[k * 2] = i / NU; uv[k * 2 + 1] = j / NV; }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  }

  /* ---------- rope: a thin tube through a list of points ---------- */
  /* A rope is a tube through up to n points. A point may carry k, how many times thicker it is there: that is a knot. `thin` keeps it from vanishing when seen from far off. */
  class Rope {
    constructor(parent, r, color, n) {
      this.r = r; this.n = n; this.k = 6; this.thin = 0;
      const g = new THREE.BufferGeometry(), idx = [];
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * this.k * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * this.k * 3), 3));
      for (let i = 0; i < n - 1; i++)
        for (let j = 0; j < this.k; j++) { const a = i * this.k + j, b = i * this.k + (j + 1) % this.k; idx.push(a, b, a + this.k, b, b + this.k, a + this.k); }
      g.setIndex(idx);
      this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: .85 }));
      this.mesh.frustumCulled = false; this.mesh.castShadow = true; parent.add(this.mesh);
    }
    set(pts) {
      const { n, k } = this, r0 = Math.max(this.r, this.thin), p = this.mesh.geometry.attributes.position.array,
        q = this.mesh.geometry.attributes.normal.array, last = pts.length - 1;
      if (last >= n) { this.over = pts.length; }
      let ax = 0, ay = 0, az = 0;
      for (let i = 0; i < n; i++) {
        const m = Math.min(i, last), a = pts[m], b0 = pts[Math.max(0, m - 1)], b1 = pts[Math.min(m + 1, last)],
          r = i > last ? 0 : a.k ? Math.max(this.r * a.k, r0) : r0;
        let tx = b1.x - b0.x, ty = b1.y - b0.y, tz = b1.z - b0.z; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
        /* carry the last ring's direction along, so the tube never twists */
        let d = ax * tx + ay * ty + az * tz; ax -= d * tx; ay -= d * ty; az -= d * tz; let h = Math.hypot(ax, ay, az);
        if (h < .2) { ax = Math.abs(ty) < .9 ? -tz : 0; ay = Math.abs(ty) < .9 ? 0 : tz; az = Math.abs(ty) < .9 ? tx : -ty; h = Math.hypot(ax, ay, az) || 1; }
        ax /= h; ay /= h; az /= h;
        const bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax;
        for (let j = 0; j < k; j++) {
          const t = j / k * 6.2832, c = Math.cos(t), s = Math.sin(t), o = (i * k + j) * 3, nx = ax * c + bx * s, ny = ay * c + by * s, nz = az * c + bz * s;
          q[o] = nx; q[o + 1] = ny; q[o + 2] = nz; p[o] = a.x + nx * r; p[o + 1] = a.y + ny * r; p[o + 2] = a.z + nz * r;
        }
      }
      this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.normal.needsUpdate = true;
    }
  }
  const sag = (a, b, d, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, v = a.clone().lerp(b, t); v.y -= d * 4 * t * (1 - t); return v; });

  const knot = (p, k = 2) => { p = p.clone(); p.k = k; return p; };
  /** Runs a rope over wheels. A stop is a point, or a wheel { c, n, r }: centre, axle and radius to the middle of the rope; dir says which way round
   *  the axle it runs (-1 unless given). Every straight part touches its wheels, and gets the slack asked for in `sag` of the stop it starts from. */
  function reeve(stops) {
    const S = stops.map(q => q.c
      ? { ...q, i: q.c, o: q.c, dir: q.dir || -1, u: (Math.abs(q.n.y) < .9 ? V(0, 1, 0) : V(1, 0, 0)).cross(q.n).normalize() }
      : { i: q.p || q, o: q.p || q, sag: q.sag, k: (q.p || q).k }),
      out = [];
    for (const q of S) if (q.c) q.v = q.n.clone().cross(q.u);
    const on = (q, t) => q.c.clone().addScaledVector(q.u, Math.cos(t) * q.r).addScaledVector(q.v, Math.sin(t) * q.r);
    const seen = (q, A) => {
      const d = A.clone().sub(q.c), x = d.dot(q.u), y = d.dot(q.v);
      return [Math.atan2(y, x), Math.acos(Math.min(1, q.r / (Math.hypot(x, y) || 1)))];
    };
    for (let n = 0; n < 4; n++)
      S.forEach((q, j) => {
        if (!q.c) return;
        const [a, x] = seen(q, S[j - 1].o), [b, y] = seen(q, S[j + 1].i); q.t0 = a + q.dir * x; q.t1 = b - q.dir * y;
        q.i = on(q, q.t0); q.o = on(q, q.t1);
      });
    S.forEach((q, j) => {
      if (q.c) {
        let w = (q.t1 - q.t0) * q.dir % 6.28319;
        if (w < 0) w += 6.28319;
        if (w > 5.9) w = 0;
        const m = Math.max(1, Math.ceil(w / .45));
        for (let e = 0; e <= m; e++) out.push(on(q, q.t0 + q.dir * w * e / m));
      }
      else if (q.k) {
        const to = S[j + 1] ? S[j + 1].i : S[j - 1].o, d = to.clone().sub(q.i).normalize().multiplyScalar(.0035 * q.k);
        if (S[j + 1])
          out.push(knot(q.i, q.k * .5), knot(q.i.clone().add(d), q.k), knot(q.i.clone().addScaledVector(d, 2), q.k * .9), q.i.clone().addScaledVector(d, 3));
        else out.push(q.i.clone().addScaledVector(d, 3), knot(q.i.clone().addScaledVector(d, 2), q.k * .9), knot(q.i.clone().add(d), q.k), knot(q.i, q.k * .5));
      }
      else out.push(q.i);
      if (q.sag && S[j + 1]) {
        const a = out[out.length - 1], b = S[j + 1].i;
        for (let e = 1; e < 6; e++) { const v = a.clone().lerp(b, e / 6); v.y -= q.sag * 4 * e / 6 * (1 - e / 6); out.push(v); }
      }
    });
    return out;
  }
  /** A smooth line through a few points. */
  const curve = (P, n) => new THREE.CatmullRomCurve3(P, false, 'centripetal').getPoints(n);
  const unit = (a, b) => b.clone().sub(a).normalize();

  /** How much higher the hull floats on her side and upside down, when only the air inside carries her. */
  const afloat = heel => .10 * Math.abs(Math.sin(heel)) + .30 * smooth(1.8, 3.05, Math.abs(heel));

  /* ---------- sailor: bones are aimed in boat space, then converted to local rotations ---------- */
  const basis = (dir, pole) => {
    const y = dir.clone().normalize(), z = new THREE.Vector3().crossVectors(pole, y).normalize(), x = new THREE.Vector3().crossVectors(y, z);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  };
  const turnY = (q, a) => q.set(0, Math.sin(a / 2), 0, Math.cos(a / 2));
  /* Every bone has y along the limb and x to its front: the side a joint folds to, out of the palm on the hands, up on the feet. */
  class Sailor {
    constructor(obj) {
      this.b = {}; const parent = { Hips: '', Spine: 'Hips', Chest: 'Spine', Neck: 'Chest', Head: 'Neck' };
      for (const s of 'LR')
        Object.assign(parent, {
          ['UpperArm' + s]: 'Chest', ['Forearm' + s]: 'UpperArm' + s, ['Twist' + s]: 'Forearm' + s, ['Hand' + s]: 'Forearm' + s,
          ['Grip' + s]: 'Hand' + s, ['Thigh' + s]: 'Hips', ['Shin' + s]: 'Thigh' + s, ['Foot' + s]: 'Shin' + s
        });
      for (const n in parent) {
        const bone = obj.getObjectByName(n);
        this.b[n] = { bone, parent: parent[n], off: bone.position.clone(), P: V(), Q: new THREE.Quaternion() };
      }
      for (const s of 'LR') {
        const T = this.b['Twist' + s], H = this.b['Hand' + s]; T.rest = T.bone.quaternion.clone();
        T.hand = H.bone.quaternion.clone().invert();
      }
      this.v = {}; this.arm = {}; this.fresh = true; this.off = false; this.duck = 0; this.head = V(); this.handF = V(); this.handA = V();
    }
    aim(n, dir, pole, root) {
      const b = this.b[n], pa = this.b[b.parent];
      b.Q.copy(basis(dir, pole));
      if (pa) { b.P.copy(b.off).applyQuaternion(pa.Q).add(pa.P); b.bone.quaternion.copy(pa.Q).invert().multiply(b.Q); }
      else { b.P.copy(root); b.bone.position.copy(root); b.bone.quaternion.copy(b.Q); }
      return b;
    }
    /** Two bones from a joint to a target, the middle one out towards pole: directions of both, and of the bend. */
    bend(up, lo, end, target, pole) {
      const U = this.b[up], pa = this.b[U.parent], start = U.off.clone().applyQuaternion(pa.Q).add(pa.P);
      const l1 = this.b[lo].off.length(), l2 = this.b[end].off.length(), d = target.clone().sub(start), L = clamp(d.length(), .12, (l1 + l2) * .995);
      d.normalize();
      const a = Math.acos(clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1)), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
      const d1 = d.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)), knee = start.clone().addScaledVector(d1, l1);
      return { d1, d2: start.addScaledVector(d, L).sub(knee).normalize(), side };
    }
    limb(up, lo, end, target, pole, polesign, endDir, endPole) {
      const { d1, d2, side } = this.bend(up, lo, end, target, pole), bp = side.multiplyScalar(polesign);
      this.aim(up, d1, bp); this.aim(lo, d2, bp); this.aim(end, endDir || d2, endPole || bp);
    }
    /** Turns the unit vector v about the axis k towards `to`: rate is the share of the way, most the largest angle. Where `to` lies along the axis it says nothing, and v stays. */
    swing(v, k, to, rate, most) {
      v.addScaledVector(k, -v.dot(k)); const p = to.clone().addScaledVector(k, -to.dot(k)), l = p.length() / to.length();
      if (v.lengthSq() < 1e-6) v.copy(p);
      v.normalize();
      return l < .02 ? v : v.applyAxisAngle(k, clamp(Math.atan2(k.dot(v.clone().cross(p)), v.dot(p)) * rate * smooth(.03, .4, l), -most, most)).normalize();
    }
    /** Closes fist c round something that comes from `from`, passes `at` and leaves by the thumb. The arm follows the wrist, and half of the hand's turn is taken up in the forearm.
     *  The fist turns round the bar, and the elbow round the arm, no faster than a man can, so neither ever snaps over. */
    hold(c, at, from, pole, dt = 1) {
      const A = ['UpperArm' + c, 'Forearm' + c, 'Hand' + c], off = this.b['Grip' + c].off, U = this.b[A[0]], C = this.b.Chest,
        z = unit(from, at).multiplyScalar(c === 'L' ? 1 : -1), q = new THREE.Quaternion(), first = this.fresh || !this.arm[c],
        W = this.arm[c] = first ? { y: null, t: 0, e: pole.clone() } : this.arm[c];
      const arm = at.clone().sub(U.off.clone().applyQuaternion(C.Q).add(C.P)).normalize(), rate = first ? .55 : 1 - Math.exp(-dt * 7);
      this.swing(W.e, arm, pole, first ? 1 : 1 - Math.exp(-dt * 10), first ? 9 : 9 * dt);
      const lay = () => {
        const y = W.y.clone().multiplyScalar(Math.sqrt(1 - W.t * W.t)).addScaledVector(z, W.t), x = y.clone().cross(z).normalize();
        return [y, x, at.clone().sub(off.clone().applyQuaternion(q.copy(basis(y, x))))];
      };
      if (!W.y) W.y = this.swing(arm.clone(), z, arm, 1, 9); else this.swing(W.y, z, W.y, 0, 0);
      for (let i = 0; i < (first ? 9 : 2); i++) {
        const { d2 } = this.bend(...A, lay()[2], W.e); this.swing(W.y, z, d2, rate, first ? 9 : 5 * dt);
        W.t += (clamp(d2.dot(z), -.72, .72) * .4 - W.t) * rate;
      }      // the wrist gives a little towards the forearm
      const [y, x, w] = lay(); this.limb(...A, w, W.e, -1, y, x);
      const T = this.b['Twist' + c], F = this.b[A[1]], H = this.b[A[2]], d = F.Q.clone().invert().multiply(H.Q).multiply(T.hand);
      let a = 2 * Math.atan2(d.y, d.w);
      if (a > Math.PI) a -= 2 * Math.PI;
      if (a < -Math.PI) a += 2 * Math.PI;
      turnY(T.bone.quaternion, a / 2).multiply(T.rest); return off.clone().applyQuaternion(H.Q).add(H.P);
    }
    /** Capsized: crouch on the daggerboard close to the hull, arms straight on the gunwale, weight hung out behind. World up is sideways in boat space. */
    board(boat) {
      const d = boat.heel > 0 ? 1 : -1, a = Math.abs(boat.heel), up = V(0, Math.cos(a), -d * Math.sin(a)), away = V(0, -Math.sin(a), -d * Math.cos(a)),
        F = away.clone().negate(), lean = (q, p = 0) => up.clone().addScaledVector(away, q).addScaledVector(F, p).normalize();
      // on the blade, wherever it has been pulled up to
      const y = Math.max(-.32, -.65 + LIFT * Math.cos(RAKE) * (1 - boat.ctl.board)), x = -.08 + (y + .56) * Math.tan(RAKE);
      const root = V(x, y, -d * .09).addScaledVector(up, .56).addScaledVector(away, .24);
      this.aim('Hips', lean(-.30), F, root); this.aim('Spine', lean(-.42), F); this.aim('Chest', lean(-.55), F);
      this.aim('Neck', lean(-.25), F); this.aim('Head', lean(-.02), F);
      for (const c of 'LR') {
        const e = c === 'L' ? d : -d;
        this.limb('Thigh' + c, 'Shin' + c, 'Foot' + c, V(x + e * .11, y, -d * .09), V(e * .25, 0, 0).add(F), 1, V(e * .25, 1, 0), V(0, 0, -d));
      }
      for (const c of 'LR') {
        const e = c === 'L' ? d : -d, at = V(x + e * .21, .24, -d * .70);
        this.hold(c, at, at.clone().add(V(e, 0, 0)), V(e * .8, 0, 0).addScaledVector(up, -.5));
      }
      this.head.copy(this.b.Head.P); this.handA.set(-1.0, .42, -d * .05); this.handF.set(-.1, .30, 0);
    }
    /** In the water beside the hull: on her side he holds on to the daggerboard, upside down to the edge of the deck. */
    swim(boat) {
      const d = boat.heel > 0 ? 1 : -1, a = Math.abs(boat.heel), up = V(0, Math.cos(a), -d * Math.sin(a)), away = V(0, -Math.sin(a), -d * Math.cos(a)),
        k = smooth(2, 2.9, a), at = (x, u, w) => V(x, 0, 0).addScaledVector(up, u).addScaledVector(away, w);
      const F = V(1 - k, 0, 0).addScaledVector(away, -.25 - .75 * k).normalize(), side = F.clone().cross(up), sea = -afloat(a), t = boat.capsized,
        lean = q => up.clone().addScaledVector(F, q).normalize();
      const root = at(lerp(-.62, -.10, k), sea - .46 + .02 * Math.sin(t * 2.1), lerp(.52, 1.04, k));
      this.aim('Hips', lean(.05), F, root); this.aim('Spine', lean(.12), F); this.aim('Chest', lean(.16), F);
      this.aim('Neck', lean(.05), F); this.aim('Head', lean(-.02), F);
      for (const c of 'LR') {
        const e = c === 'L' ? -1 : 1, kick = Math.sin(t * 4.4 + e * 1.57);
        this.limb('Thigh' + c, 'Shin' + c, 'Foot' + c, root.clone().addScaledVector(side, e * .15).addScaledVector(up, -.74).addScaledVector(F, .20 * kick - .12), F, 1, lean(-1.4).negate());
        const on = at(-.25, .025, .36 + e * d * .13).lerp(at(-.10 - e * d * .20, -.215, .68), k);
        this.hold(c, on, on.clone().addScaledVector(side, -e * .2), side.clone().multiplyScalar(e).addScaledVector(up, -.4));
      }
      this.head.copy(this.b.Head.P); this.handA.set(-1.0, .42, -d * .05); this.handF.set(-.1, .30, 0);
    }
    /** Upside down: his feet on the edge of the deck, the daggerboard in both hands, his weight out behind him, until she lies on her side. */
    edge(boat) {
      const d = boat.heel > 0 ? 1 : -1, a = Math.abs(boat.heel), up = V(0, Math.cos(a), -d * Math.sin(a)), away = V(0, -Math.sin(a), -d * Math.cos(a)),
        F = away.clone().negate(), lean = q => up.clone().addScaledVector(away, q).normalize();
      const x = -.10, root = V(x, .26, d * .64).addScaledVector(up, .64).addScaledVector(away, .42);
      this.aim('Hips', lean(-.35), F, root); this.aim('Spine', lean(-.55), F); this.aim('Chest', lean(-.70), F);
      this.aim('Neck', lean(-.25), F); this.aim('Head', lean(-.02), F);
      for (const c of 'LR') {
        const e = c === 'L' ? d : -d;
        this.limb('Thigh' + c, 'Shin' + c, 'Foot' + c, V(x + e * .13, .26, d * .64), V(e * .2, 0, 0).add(F), 1, F.clone().add(V(e * .2, 0, 0)));
        const on = V(x + e * .05, -.60 + LIFT * Math.cos(RAKE) * (1 - boat.ctl.board) + (e > 0 ? .10 : 0), d * .03);
        this.hold(c, on, on.clone().add(V(e * .2, 0, 0)), V(e, 0, 0).addScaledVector(up, -.5));
      }
      this.head.copy(this.b.Head.P); this.handA.set(-1.0, .42, d * .05); this.handF.set(-.1, .30, 0);
    }
    /** A value that follows its target without a jolt, however long the frame: critically damped, w is its quickness. */
    ease(k, to, w, dt) {
      const o = this.v[k] || (this.v[k] = { x: to, d: 0 }); if (this.fresh) { o.x = to; o.d = 0; }
      const a = o.x - to, c = o.d + w * a, e = Math.exp(-w * dt); o.x = to + (a + c * dt) * e; o.d = (o.d - w * c * dt) * e; return o.x;
    }
    /** Where he is on his way across. a: the side he left, q: 0 seated there to 1 seated on the other side, w: 0 to 1 the hands change over once he sits.
     *  He goes when the boom does. When it swings fast, as in a gybe, he is already off the deck and low as it comes. */
    move(b, dt) {
      const held = !b.push && !b.body && b.past > 0
        ? !b.slip && !b.tug && b.past < P.leeLimit(b.shape.leech)
        : !b.push && b.boom * b.awa < 0
          // the wind keeps the boom out: however fast the sheet is hauled in or let go, it will not come over
          && (Math.abs(b.boom) > P.sheetLimit(b.ctl.sheet) - .02 || Math.sin(Math.abs(b.awa) - Math.abs(b.boom)) > .3);
      const want = b.body === 1 ? b.bodySide : b.face,
        turn = this.ease('turn', held ? 0 : clamp((b.boom - (this.lb ?? b.boom)) / Math.max(dt, .004), -5, 5), 18, dt);
      this.lb = b.boom; this.turn = turn; this.held = held;
      if (this.fresh) { this.a = want; this.go = this.q = this.vq = this.w = this.wait = 0; }
      const over = want !== this.a, soon = !over && b.body !== 1 && b.boom * this.a < 0 && turn * this.a > .35 && -b.boom * this.a / (turn * this.a) < .5;
      this.wait = over ? this.wait + dt : 0;                          // a boom that only shakes about the middle leaves him where he is
      const back = this.go === 0,
        go = this.go = this.q > .4 && this.q < 1
          ? back && !(over && this.q > .6) ? 0 : 1
          : over && (Math.abs(b.boom) > .06 || this.wait > .15 || this.q > .02) ? 1 : soon ? .30 : 0;      // past the middle he finishes what he has begun
      if (this.q === 1) {                                             // seated on the new side
        if (!over && this.w < .35) { this.w = Math.max(0, this.w - dt / .5); if (!this.w) { this.q = .999; this.go = 0; } }
        else if ((this.w += dt / .95) >= 1) { this.a = -this.a; this.q = this.vq = this.w = 0; [this.v.in, this.v.out] = [this.v.out, this.v.in]; }
        return;
      }
      const v = clamp((go - this.q) * 9, -.95, .95); this.vq += (v - this.vq) * (1 - Math.exp(-dt * 12)); this.q = clamp(this.q + this.vq * dt, 0, 1);
      if (go === 1 && this.q > .985) { this.q = 1; this.vq = 0; } if (!go && this.q < .004) this.q = this.vq = 0;
    }
    /** How he sits with his weight t metres out from the middle: hips across the boat, and how far he leans out. His seat stays on the deck; in light air he bends inwards, in a breeze he hangs outside the gunwale. */
    seat(t) { return { z: .475 + .085 * smooth(.1, .5, t) + .225 * smooth(.5, 1.12, t), lean: -.30 + .36 * smooth(-.2, .45, t) + .84 * smooth(.45, 1.12, t) }; }
    /** Height of the hips when he sits at z: on the side deck, and with the thighs across the gunwale further out. */
    onDeck(z) { return .3945 - .105 * (z - .45) - .036 * smooth(.56, .76, z); }

    /* The order of the movements follows the Laser training manual (chapter 8), ilcasailing.org/tacking-a-laser and lasersailingtips.com: weight aft and in, the back foot over the strap and across,
     * turn facing forward, duck under the boom, sit down, feet under the strap, and only then change hands, the tiller hand having come round behind the back. On a run he sits forward, the front foot against the end of the cockpit. */
    pose(boat, tillerEnd, ratchet, dt, boom) {
      const lies = Math.abs(boat.heel), off = boat.capsized > 0 && lies > .85 ? !boat.righting ? 'swim' : lies > 2.52 ? 'edge' : 'board' : '',
        far = !this.at || Math.hypot(boat.x - this.at[0], boat.z - this.at[1]) > 4;
      this.at = [boat.x, boat.z];
      if (off !== this.off || far) {
        if (!far) { this.old = Object.values(this.b).map(b => [b.bone, b.bone.quaternion.clone(), b.bone.position.clone()]); this.fade = 0; }
        this.fresh = !off;
      }
      this.off = off;
      if (off) { this[off](boat); this.blend(dt); return; }      // off the boat: the mainsheet has been let go
      this.move(boat, dt);
      const { a, q, w } = this, sm = smooth, mix = (A, B, k) => A.clone().lerp(B, k), up = V(0, 1, 0), bez = (A, B, C, E, t) => {
        const u = 1 - t;
        return A.clone().multiplyScalar(u * u * u).addScaledVector(B, 3 * u * u * t).addScaledVector(C, 3 * u * t * t).addScaledVector(E, t * t * t);
      };
      const cross = sm(.06, .34, q) * (1 - sm(.66, .94, q)), run = this.ease('run', sm(.65, 1.15, Math.abs(boat.boom)), 2.5, dt),
        aft = this.ease('aft', sm(3, 5.2, boat.u), 1.5, dt);
      const t0 = this.ease('in', clamp(boat.crewY * a, -.25, 1.16), 6, dt), t1 = this.ease('out', clamp(-boat.crewY * a, -.25, 1.16), 6, dt),
        S0 = this.seat(t0), S1 = this.seat(t1);
      /* hips: along the side deck, back and low through the cockpit, down on the other deck */
      const eh = sm(.15, .82, q), z = a * lerp(S0.z, -S1.z, eh), ay = Math.abs(z), X = t => lerp(-.46 - .05 * sm(.5, 1.1, t), -.40, run) - .14 * aft,
        xs = lerp(X(t0), X(t1), eh), lift = sm(.10, .36, q) * (1 - sm(.62, .86, q));
      const root = V(lerp(xs, -.76, sm(.08, .44, q) * (1 - sm(.54, .92, q))), lerp(this.onDeck(Math.max(ay, .45)), .47, lift), z);
      /* he turns through forward: head first, then shoulders, then hips. Ducking he folds towards the bow: bending inwards would bring his head against the boom */
      const side0 = lerp(1.28, .85, run), yaw = e => {
        const g = a * side0 * (2 * e - 1);
        return V(Math.cos(g), 0, Math.sin(g));
      }, F = yaw(sm(.16, .84, q)), fold = (this.duck || 0) * (1 - sm(.15, .62, q)), Fc = yaw(1 - (1 - sm(.10, .78, q)) * (1 - .30 * fold)), el = Math.PI * sm(.14, .84, q) + 1.15 * fold, out = V(-Math.sin(el), 0, a * Math.cos(el));
      const heel = clamp(boat.heel, -.45, .45), sky = V(0, Math.cos(heel), -Math.sin(heel)),
        // his back and head stay upright when the boat heels
        tilt = (l, k) => mix(up, sky, k).multiplyScalar(Math.cos(l)).addScaledVector(out, Math.sin(l)).normalize();
      const UP = [0, .3, .5, .6, .85].map(k => k * (1 - .6 * (this.duck || 0))), bends = l => {
        const o = Math.max(l, 0), c = Math.min(l, 0);
        return [o + c * .45, o * .92 + c * .8 - .07, o * .84 + c * 1.05 - .13, o * .62 + c * .8 - .10, o * .38 + c * .42 - .03];
      };
      /* under the boom: bend until the back and the cap are clear of it */
      let lean = lerp(S0.lean, S1.lean, sm(.1, .9, q)); lean = lerp(lean, -.75, cross);
      if (boom) {
        const L = [.139, .207, .213, .102, .215], tops = l => {
          const B = bends(l), p = root.clone(); let back;
          B.forEach((x, i) => {
            p.addScaledVector(tilt(x, UP[i]), L[i]);
            if (i === 2) back = p.clone().addScaledVector(up, .18 * Math.abs(Math.sin(x)) + .02);
          });
          return [p, back];
        };
        const rel = p => {
          const d = p.clone().sub(boom.M);
          return [d.dot(boom.dir), d.dot(boom.side)];
        }, free = p => boom.under(clamp(rel(p)[0], 0, 2.7)) - .05 - p.y;
        const [d, l] = rel(tops(lean)[0]), l2 = l - this.turn * .40 * d, near = l * l2 < 0 ? 0 : Math.min(Math.abs(l), Math.abs(l2)),
          duck = this.ease('duck', d > 0 && d < 2.9 ? Math.max(cross, this.held ? 1 - sm(.17, .30, near) : 1 - sm(.34, .62, near)) : 0, 13, dt);
        if (duck > .01) {
          let lo = -1.35, hi = lean; const clear = x => tops(x).every(p => free(p) > 0);
          if (!clear(hi)) { for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; clear(m) ? lo = m : hi = m; } lean = lerp(lean, lo, duck); }
        }
        this.duck = duck;
      }
      const B = bends(lean), sail = V(1.10 - Math.cos(boat.boom) * 1.1, 1.95, Math.sin(boat.boom) * 1.1).sub(root).setY(0).normalize(),
        still = 1 - cross, T = mix(Fc, sail, .5 * still).normalize();      // chest and head turn to the middle of the sail wherever the boom is
      const lay = new THREE.Quaternion(),
        // the way he faces is tilted along with him, so that no bend can turn him round
        put = (n, dir, face) => this.aim(n, dir, face.clone().setY(0).normalize().applyQuaternion(lay.setFromUnitVectors(up, dir)), root);
      put('Hips', tilt(B[0], UP[0]), F); put('Spine', tilt(B[1], UP[1]), mix(F, T, .5)); put('Chest', tilt(B[2], UP[2]), T);
      const look = mix(sail, yaw(sm(.02, .66, q)), Math.max(cross, .35 * run));
      put('Neck', tilt(B[3], UP[3]), mix(T, look, .45)); put('Head', tilt(B[4], UP[4]), look);

      /* feet: under the strap when seated. The old back foot leads across and becomes the front one */
      const strap = (s, e, x) => {
        const r = e > 0 ? run : 0;
        return {
          p: V(lerp(x + e * .13, x + .055, r), lerp(.164, .172, r), s * lerp(.045, .10, r)),
          d: V(lerp(e * .12, .95, r), lerp(.06, .30, r), -s * lerp(1, .12, r)).normalize()
        };
      };
      const x0 = X(t0), x1 = X(t1), foot = c => {
        const lead = (c === 'L') === (a > 0), from = strap(a, lead ? -1 : 1, x0), to = strap(-a, lead ? 1 : -1, x1),
          out0 = from.p.clone().add(V(0, .03, a * .13)), in1 = to.p.clone().add(V(0, .06, -a * .14));
        if (lead) {
          const m = V(-.64, .164, -a * .17), dm = V(1, 0, -a * .25).normalize(), k = sm(.05, .36, q), n = sm(.70, .95, q);
          return k < 1
            ? { p: bez(from.p, out0, m.clone().add(V(0, .26, a * .06)), m, k), d: mix(from.d, dm, sm(.12, .40, q)).normalize() }
            : { p: bez(m, m.clone().add(V(.05, .12, -a * .03)), in1, to.p, n), d: mix(dm, to.d, n).normalize() };
        }
        const dm = V(1, 0, a * .1).normalize(), k = sm(.42, .74, q);
        return {
          p: bez(from.p, out0.setY(.26), in1.setY(.36), to.p, k),
          d: q < .5 ? mix(from.d, dm, sm(.16, .5, q)).normalize() : mix(dm, to.d, sm(.5, .78, q)).normalize()
        };
      };
      for (const c of 'LR') {
        const f = foot(c), U = this.b['Thigh' + c], h = U.off.clone().applyQuaternion(this.b.Hips.Q).add(this.b.Hips.P), d = f.p.clone().sub(h),
          H = V(d.x, 0, d.z), ahead = H.dot(F), R = V(-F.z, 0, F.x).multiplyScalar(c === 'R' ? 1 : -1);
        // the knee folds square to the line from hip to foot, so it never swings round
        this.limb('Thigh' + c, 'Shin' + c, 'Foot' + c, f.p, F.clone().multiplyScalar(Math.max(-d.y, .02)).addScaledVector(up, Math.max(ahead, .05)).normalize().addScaledVector(R, .30 - .20 * sm(.6, 1.1, Math.max(t0, t1))), 1, f.d, mix(up, F, .0));
      }

      /* hands: they work in front of the lifejacket, the back one on the extension, the front one on the sheet. Their places hang from the shoulders, a bent arm away; when he is folded up they hang down before his knees */
      const C = this.b.Chest, ax = (x, y, z) => V(x, y, z).applyQuaternion(C.Q), front = ax(1, 0, 0), right = V(-Fc.z, 0, Fc.x),
        lat = c => right.clone().multiplyScalar(c === 'R' ? 1 : -1), folded = sm(.05, .75, -front.y);
      const c1 = a > 0 ? 'L' : 'R', c2 = a > 0 ? 'R' : 'L', hike = sm(.5, 1.1, Math.max(t0, t1)),
        shoulder = c => this.b['UpperArm' + c].off.clone().applyQuaternion(C.Q).add(C.P),
        low = (c, s = -.05, f = .20) => shoulder(c).addScaledVector(lat(c), s).addScaledVector(Fc, f).add(V(0, -.26, 0));
      const at = (c, s, f, y, to) => shoulder(c).add(ax(f, y, c === 'R' ? s : -s)).lerp(to, folded),
        by = (c, s, f, y) => root.clone().addScaledVector(lat(c), s).addScaledVector(Fc, f).add(V(0, y, 0));
      const pull = boat.ctl.sheet - (this.ls ?? boat.ctl.sheet); this.ls = boat.ctl.sheet;
      const haul = this.ease('haul', clamp(pull / Math.max(dt, .004) * .25, -.13, .13), 9, dt);
      const tiller = c => at(c, .046 - .05 * hike, .242, lerp(-.197, -.087, hike), low(c, .12, .03)),
        sheet = c => at(c, -.084, .232, lerp(-.057, -.147, hike) + haul, low(c)).lerp(ratchet, .10);
      const reach = p => { const d = p.clone().sub(tillerEnd), l = d.length(); return l > 1.12 ? tillerEnd.clone().addScaledVector(d, 1.12 / l) : p; };
      const back = by(c1, -.02, -.20, .13), kb = sm(.52, .92, q), ka = sm(.08, .42, q);
      const t1c = tiller(c1), hip = by(c1, .31, -.06, .16);
      let A1 = reach(mix(bez(t1c, t1c.clone().addScaledVector(lat(c1), .20), hip.clone().addScaledVector(lat(c1), .10).addScaledVector(Fc, .14), hip, ka), back, kb)),
        F2 = mix(sheet(c2), low(c2), cross), from1 = tillerEnd, from2 = ratchet, held = 0, given = 0;
      // the sheet hand takes the extension too, the other lets go, comes round and takes the sheet
      if (w > 0) {
        const g = tillerEnd.clone().addScaledVector(unit(tillerEnd, A1), A1.distanceTo(tillerEnd) - .17), end = reach(tiller(c2)), L2 = lat(c2),
          L1 = lat(c1), k1 = sm(0, .36, w), k2 = sm(.40, .86, w), k3 = sm(.42, .90, w);
        F2 = w < .4
          ? mix(F2, g, k1)
          : bez(g, g.clone().addScaledVector(L2, .12).add(V(0, .26, 0)), end.clone().addScaledVector(L2, .16).add(V(0, .20, 0)), end, k2);
        if (w > .42) { held = 1; A1 = bez(back, back.clone().addScaledVector(L1, .34), sheet(c1).addScaledVector(L1, .28).add(V(0, -.06, 0)), sheet(c1), k3); }
        from2 = mix(ratchet, tillerEnd, sm(.08, .36, w)); from1 = mix(tillerEnd, ratchet, sm(.46, .80, w)); given = sm(.68, .84, w);
      }
      const elbow = (c, k) => lat(c).multiplyScalar(.6 - .1 * k).addScaledVector(Fc, -.4 - .6 * k).add(V(0, -1 + .75 * k, 0)),
        H1 = this.hold(c1, A1, from1, elbow(c1, kb * (1 - sm(.42, .8, w))), dt), H2 = this.hold(c2, F2, from2, elbow(c2, 0), dt);
      this.handA.copy(held ? H2 : H1); this.handF.copy(H2).lerp(H1, given);
      const hq = this.b['Hand' + (given > .5 ? c1 : c2)].Q, ks = this.fresh || !this.thumb ? 1 : 1 - Math.exp(-dt * 12),
        th = V(0, 0, (given > .5 ? c1 : c2) === 'L' ? 1 : -1).applyQuaternion(hq), pa = V(1, 0, 0).applyQuaternion(hq);
      this.thumb = this.thumb ? this.thumb.lerp(th, ks) : th; this.palm = this.palm ? this.palm.lerp(pa, ks) : pa;
      const sd = a * Math.cos(Math.PI * eh),
        P = (x, y, c) => this.handF.clone().addScaledVector(this.thumb, x).addScaledVector(this.palm, y).addScaledVector(F, c);
      this.tail = [
        ...curve([
          P(.05, 0, 0), P(.085, .012, .015), P(.075, .035, .06), P(.02, .05, .13), P(-.10, .05, .17), V(-.27, .16, -sd * .12),
          V(-.23, .100, -sd * .10), V(-.16, .0935, -sd * .04)
        ], 18),
        knot(V(-.17, .095, sd * .06), 2.1)
      ];      // the spare sheet comes out past the thumb and hangs to the floor
      this.head.copy(V(.10, .045, 0).applyQuaternion(this.b.Head.Q)).add(this.b.Head.P);      // his eyes
      this.fresh = false; this.blend(dt);
    }
    /** From the daggerboard into the boat and back: the last pose fades into the new one. */
    blend(dt) {
      if (!this.old) return;
      const k = smooth(0, .7, this.fade += dt);
      if (k >= 1) { this.old = null; return; }
      for (const [bone, q, p] of this.old) { bone.quaternion.copy(q.clone().slerp(bone.quaternion, k)); bone.position.copy(p.clone().lerp(bone.position, k)); }
    }
  }

  /* The sailor's kit is painted in one pair of colours; the red and blue of the roughness map say where the lifejacket's and the wetsuit's own go instead, with the same light and shade.
   * The cap is white, so its own colour is only laid over it. CAP: its first and last vertex in the model (dome, button and peak follow each other); tests/coins.js checks them. */
  const VEST = [.6038, .0245, .0116], PANEL = [.0123, .1023, .1473], CAP = [15375, 16448], CAPWHITE = .74,
    BODY = { tips: [6604, 7863], head: [12880, 15374], end: 17494 };      // BODY: fingertips, head and the first point after the last (tests/looks.js)
  function dress(m) {
    for (const t of [m.map, m.normalMap]) t.anisotropy = 4;
    const W = [.2126, .7152, .0722], lum = c => c[0] * W[0] + c[1] * W[1] + c[2] * W[2], over = (hex, was) => {
      const c = new THREE.Color(hex);
      return new THREE.Vector3(c.r, c.g, c.b).divideScalar(lum(was));
    }, u = {
      uVest: { value: V() }, uPanel: { value: V() }, uCap: { value: V() }, uCapOn: { value: 0 }
    }, who = window.Looks.uniforms(), [V1, V2] = window.Looks.VERTEX, [F1, F2] = window.Looks.FRAGMENT;
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u, who);
      sh.vertexShader = V1 + 'varying float vCap;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vCap = gl_VertexID >= ${CAP[0]} && gl_VertexID <= ${CAP[1]} ? 1.0 : 0.0;${V2(BODY)}`);
      sh.fragmentShader = F1 + 'uniform vec3 uVest, uPanel, uCap; uniform float uCapOn; varying float vCap;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 k = texture2D(roughnessMap, vRoughnessMapUv).rgb; float l = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)); diffuseColor.rgb = mix(mix(diffuseColor.rgb, l * uVest, k.r), l * uPanel, k.b); diffuseColor.rgb = mix(diffuseColor.rgb, l * uCap, step(.5, vCap) * uCapOn); }${F2}`).replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * fineK;'));
    };
    const paint = (vest, panel, cap) => {
      u.uVest.value.copy(over(vest, VEST)); u.uPanel.value.copy(over(panel, PANEL));
      u.uCapOn.value = cap === undefined ? 0 : 1;
      if (cap !== undefined) u.uCap.value.copy(over(cap, [CAPWHITE, CAPWHITE, CAPWHITE]));
    };
    paint.who = who;
    return paint;
  }
  /** A digital compass on a small bracket. It shows a steady number, renewed four times a second. */
  class Compass {
    constructor(parent) {
      const g = this.g = new THREE.Group(), T = this.head = new THREE.Group(),
        dark = new THREE.MeshStandardMaterial({ color: 0x1b1e20, roughness: .55 }),
        plate = (w, h, r) => {
        const s = new THREE.Shape(), a = w / 2, b = h / 2; s.moveTo(r - a, -b); s.lineTo(a - r, -b);
        s.quadraticCurveTo(a, -b, a, r - b); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(r - a, b);
        s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, r - b); s.quadraticCurveTo(-a, -b, r - a, -b);
        return s;
      };
      const c = this.c = document.createElement('canvas'); c.width = 256; c.height = 160;
      this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8;
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(plate(.112, .080, .016), {
        depth: .014, bevelSize: .004, bevelThickness: .004, bevelSegments: 2, curveSegments: 5
      }), dark),
        glass = new THREE.Mesh(new THREE.PlaneGeometry(.094, .0588), new THREE.MeshStandardMaterial({ map: this.map, roughness: .22 }));
      glass.position.z = .0186; T.add(body, glass);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(.036, .040, .008, 20), dark), stem = new THREE.Mesh(new THREE.BoxGeometry(.018, .060, .030), dark);
      foot.position.y = .004; stem.position.set(.012, .034, 0); T.position.set(.006, .078, 0);
      T.rotation.set(0, -Math.PI / 2, 0); T.rotateX(-.62); g.add(foot, stem, T);
      g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); parent.add(g); this.t = 0; this.write(0);
    }
    write(n) {
      if (n === this.n) return;
      this.n = n; const g = this.c.getContext('2d'); g.fillStyle = '#b9c2ae'; g.fillRect(0, 0, 256, 160);
      g.fillStyle = '#12181a'; g.font = '700 128px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center';
      g.textBaseline = 'middle'; g.fillText(String(n).padStart(3, '0'), 122, 88);
      g.font = '700 64px "Barlow Semi Condensed", sans-serif'; g.fillText('°', 226, 62); this.map.needsUpdate = true;
    }
    show(h, dt) {
      const w = a => Math.atan2(Math.sin(a), Math.cos(a));
      this.h = this.h === undefined || Math.abs(w(h - this.h)) > 1.5 ? h : this.h + w(h - this.h) * (1 - Math.exp(-dt * 2.5));
      this.t -= dt;
      if (this.t <= 0) { this.t = .25; this.write((Math.round(this.h / D) % 360 + 360) % 360); }
    }
  }
  const COMPASS = [1.36, .3690];                                      // ahead of the mast, where the sailor sees it past the mast from either side

  /* Where the fixed fittings are, printed by blender/build_models.py. Boat space, metres. */
  let AT;
  const places = () => ({
    eye: V(-.028, .262, 0), deck: V(1.0, .3731, .024), cam: V(.665, .3586, .024), trav: V(-1.70, .2754, .475), slot: V(.275, .326, 0),
    hole: V(.479, .428, 0), base: V(.986, .362, 0)
  });              // made with the first boat: three.js loads after this file
  // up the mast from its foot: gooseneck, vang tang, bottom of the sail. TILL: height of the tiller
  const GOOSE = .945, TANG = .445, SAIL = .995, TILL = .335, REST = -.229;      // REST: how the boom slopes when its end lies on the stern, radians
  const VANE = [.300, .850];                                          // the pin of the wind vane: in front of the mast, and up the mast from its foot
  const RAKE = Math.atan(135 / 341), LIFT = .36;                     // lean of the daggerboard, and how far it comes up before it meets the vang
  /* Blocks: groove of the wheel, hook to axle, axle to becket. The same numbers as in build_blocks. */
  const BLK = {
    Main: [.0135, .031], Becket: [.0135, .031, .030], Small: [.0085, .030], Ratchet: [.0245, .044], Micro: [.0075, .017],
    MicroBecket: [.0075, .017, .018], Double: [.0075, .017, .018]
  };
  /* The spare ends of the control lines lie beside the board, down the slope to the cockpit, each with a loop to pull on. */
  const TAIL = [
    [0.632, 0.3595, 0.025], [0.6, 0.3384, 0.03], [0.555, 0.337, 0.046], [0.515, 0.3356, 0.062], [0.475, 0.3345, 0.076],
    [0.44, 0.3315, 0.083], [0.4, 0.3105, 0.088], [0.35, 0.3008, 0.096], [0.3, 0.2926, 0.112], [0.262, 0.2864, 0.138],
    [0.268, 0.2874, 0.168], [0.305, 0.308, 0.17], [0.338, 0.3003, 0.14], [0.34, 0.3035, 0.1]
  ];

  /* ---------- one complete boat ---------- */
  /* ---------- a boat seen from far off ---------- */
  /** The triangles in js/light.js: differences from the number before, seven bits a byte. */
  function triangles(text) {
    const b = atob(text), out = []; let last = 0, z = 0, k = 0;
    for (let i = 0; i < b.length; i++) {
      const c = b.charCodeAt(i); z |= (c & 127) << k;
      if (c > 127) { k += 7; continue; }
      last += z & 1 ? -(z + 1) / 2 : z / 2; out.push(last); z = k = 0;
    }
    return out;
  }
  const PLAIN = {}, INKS = ['Gelcoat', 'Deck', 'Stripe', 'Nonskid', 'Cockpit', 'Trunk', 'RailGrey', 'BlackPlastic', 'Foil', 'Aluminium', 'Carbon'];
  /** The same points with fewer triangles. part: name in js/light.js. */
  function fewer(geometry, part, mat) {
    const g = new THREE.BufferGeometry(); for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k]);
    const key = part + mat; g.setIndex((PLAIN[key] ||= new THREE.BufferAttribute(new Uint16Array(triangles(window.LIGHT[part][mat])), 1))); return g;
  }
  /** All materials of a part in one mesh. Where the picture is read says which colour it has. */
  function whole(node, part) {
    if (PLAIN[part]) return PLAIN[part]; const P0 = [], N0 = [], U0 = [];
    node.traverse(o => {
      const t = o.isMesh && window.LIGHT[part][o.material.name];
      if (!t) return;
      const p = o.geometry.attributes.position, n = o.geometry.attributes.normal, u = (INKS.indexOf(o.material.name) + .5) / 16;
      for (const i of triangles(t)) { P0.push(p.getX(i), p.getY(i), p.getZ(i)); N0.push(n.getX(i), n.getY(i), n.getZ(i)); U0.push(u, .5); }
    });
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', P0, 3], ['normal', N0, 3], ['uv', U0, 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), n));
    return PLAIN[part] = g;
  }

  class BoatView {
    /** New letters and number on the sail. */
    setNumber(number, nat) {
      const o = this.opt;
      if (o.number === number && (o.nat || '') === (nat || '')) return;
      o.number = number; o.nat = nat; this.paint();
    }
    /** Draws the cloth again: number, letters and the colour of the class. */
    paint() {
      const o = this.opt, trim = TRIM[o.rig];
      for (const [m, mirror] of this.cloth) { m.map.dispose(); m.map = sailTexture(o.number, o.sailMark || o.accentCss, mirror, o.nat, trim, this.size); }
    }
    constructor(world, models, opt) {
      this.opt = opt; this.size = opt.mate && !opt.fine ? .5 : 1;
      this.world = world; this.g = new THREE.Group(); this.g.rotation.order = 'YZX'; world.scene.add(this.g);
      const hull = models.Boat.clone(true), man = models.cloneSkinned(models.Sailor); this.g.add(hull, man);
      const recolor = new Map(), tint = { Stripe: opt.accent, Sailor: 1 };
      this.g.traverse(o => {
        if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; o.frustumCulled = false;
        if (tint[o.material.name] !== undefined) {
          let m = recolor.get(o.material.name);
          if (!m) {
            m = o.material.clone();
            if (m.name === 'Sailor') { this.skin = dress(m); this.skin(opt.vest || opt.accent, opt.panel || 0x1d5a6b); } else m.color.set(tint[m.name]);
            recolor.set(o.material.name, m);
          }
          o.material = m;
        }
      });
      const get = n => hull.getObjectByName(n);
      this.rudder = get('Rudder'); this.ext = get('TillerExt'); this.boom = get('Boom'); this.board = get('Daggerboard');
      this.mast = get('Mast'); this.vaneMount = get('VaneMount'); this.vane = get('Vane');
      this.boom.rotation.order = 'YZX';
      AT = AT || places(); this.tails = curve(TAIL.map(p => V(...p)), 34);
      /* with nobody aboard the end of the mainsheet hangs over the lip of the cockpit and lies on the floor */
      this.spare = curve([
        [-.0480, .2380, -.013], [-.0660, .2050, -.02], [-.0800, .1500, -.04], [-.105, .100, -.06], [-.14, .0895, -.075], [-.20, .0940, -.09],
        [-.33, .0940, -.15], [-.47, .0940, -.17], [-.56, .0940, -.09], [-.50, .0940, -.03], [-.40, .0940, -.05], [-.38, .0985, -.13],
        [-.46, .0985, -.18], [-.62, .0940, -.16]
      ].map(p => V(...p)), 40);
      this.spare.push(knot(V(-.64, .096, -.15), 2.1));
      /* the blocks come once each in the model and are copied for every place they are used */
      const kit = {};
      for (const n of ['BlockMain', 'BlockBecket', 'BlockSmall', 'Ratchet', 'BlockMicro', 'BlockMicroBecket', 'BlockDouble', 'VangFitting']) {
        kit[n] = get(n); kit[n].removeFromParent();
      }
      this.small = new THREE.Group(); this.g.add(this.small); this.hw = {};
      const hw = (id, n, big) => {
        const o = kit[n].clone(true);
        o.traverse(m => { m.castShadow = false; });
        (big ? this.g : this.small).add(o); this.hw[id] = o;
      };
      hw('aft', 'BlockBecket', 1); hw('fwd', 'BlockMain', 1); hw('ratchet', 'Ratchet', 1); hw('trav', 'BlockSmall', 1);
      hw('trav2', 'BlockMain', 1); hw('vfit', 'VangFitting'); hw('key', 'BlockMicroBecket'); hw('casc', 'BlockDouble');
      hw('cunUp', 'BlockMicroBecket'); hw('cunLow', 'BlockMicro'); hw('out1', 'BlockMicroBecket'); hw('out2', 'BlockMicro'); hw('out3', 'BlockMicro');
      this.mastParts = [];
      this.mast.traverse(o => {
        if (o.isMesh) {
          o.geometry = o.geometry.clone();
          this.mastParts.push({ plain: o.material.name === 'Aluminium', g: o.geometry, p0: o.geometry.attributes.position.array.slice() });
        }
      });
      this.boomParts = [];
      this.boom.traverse(o => {
        if (o.isMesh) {
          o.geometry = o.geometry.clone();
          this.boomParts.push({ plain: o.material.name === 'Aluminium', g: o.geometry, p0: o.geometry.attributes.position.array.slice() });
        }
      });
      this.trav = this.hw.trav; this.down = 0; this.lines = {};
      {
        const m = new THREE.MeshStandardMaterial({ color: 0xc3c8ca, roughness: .3, metalness: .8 }), g = new THREE.TorusGeometry(.0115, .0034, 6, 18);
        this.rings = [0, 1].map(() => { const o = new THREE.Mesh(g, m); this.small.add(o); return o; });
      }
      this.sailor = new Sailor(man); this.skins = {}; man.traverse(o => { if (o.isSkinnedMesh) this.skins[o.material.name] = o; }); this.whoU = this.skin.who;
      this.geo = sailGeometry(); this.sail = new THREE.Group(); this.g.add(this.sail);
      this.uni = { uSunV: { value: V() }, uWrinkle: { value: 0 } };
      for (const mirror of [false, true]) {
        const m = new THREE.MeshStandardMaterial({
          map: sailTexture(opt.number, opt.sailMark || opt.accentCss, mirror, opt.nat, TRIM[opt.rig], this.size), roughness: .62,
          transparent: true, side: mirror ? THREE.BackSide : THREE.FrontSide, shadowSide: THREE.DoubleSide
        });
        m.onBeforeCompile = sh => {
          Object.assign(sh.uniforms, this.uni);
          sh.fragmentShader = 'uniform vec3 uSunV; uniform float uWrinkle;\n' + sh.fragmentShader
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
              { vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
                float w = cos(vMapUv.y * 210.0 - vMapUv.x * 34.0) * exp(-vMapUv.x * 7.5) * uWrinkle; normal = normalize(normal + up * w); }`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
              totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, .93, .80) * max(0.0, -dot(normalize(normal), uSunV)) * .62;`);
        };
        (this.cloth || (this.cloth = [])).push([m, mirror]); const mesh = new THREE.Mesh(this.geo, m);
        mesh.castShadow = !mirror; mesh.receiveShadow = true; mesh.frustumCulled = false; this.sail.add(mesh);
      }
      this.sleeve = new Rope(this.g, .040, 0xe6e4db, 24); this.sleeve.mesh.material.roughness = .6;
      /* real sizes: 7 mm mainsheet, 5 and 6 mm control lines, 4 mm Dyneema for the parts that never touch a cleat */
      const R = (k, n, r) => new Rope(this.g, r, LINES[k] ?? k, n), S = (k, n, r) => {
        const o = new Rope(this.small, r, LINES[k] ?? k, n); o.mesh.castShadow = false;
        return o;
      }, DY = 0xb4b8b6;
      this.rope = {
        sheet: R('sheet', 112, .0035), trav: R(0xd8d3c4, 24, .0025), vang1: S(DY, 30, .0020), vang2: S('vang', 84, .0025),
        cun1: S(DY, 16, .0020), cun2: S('cunningham', 96, .0027), out1: S(DY, 22, .0020), out2: S('outhaul', 96, .0027),
        clew: S(0x23282b, 22, .0032), hold: S(0x1c2022, 18, .0026), leech: new Rope(this.g, .006, 0xd5d8d6, 14)
      };
      {
        const m = this.rope.leech.mesh; m.castShadow = m.receiveShadow = false; m.material.emissive.set(0xd9d6ca);
        m.material.emissiveIntensity = .55;
      }   // as bright as the cloth it is sewn into, or it reads as a dark dotted line
      this.tales = [];
      const tg = [0x1f8f45, 0xc22a1a];
      for (const h of [.30, .52, .74]) for (const e of [1, -1]) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(7 * 2 * 3), 3)); const idx = [];
        for (let i = 0; i < 6; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        g.setIndex(idx);
        const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: tg[e > 0 ? 0 : 1], side: THREE.DoubleSide })); m.frustumCulled = false; this.g.add(m);
        /* and how it shows through the cloth on the other side */
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(7 * 2 * 3), 3));
        sg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(7 * 2 * 4), 4)); sg.setIndex(idx);
        const thru = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({
          vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2,
          polygonOffsetUnits: -4
        }));
        thru.renderOrder = 1; thru.frustumCulled = false; this.g.add(thru); this.tales.push({ m, h, e, lift: 0, way: 1, thru });
        const dim = new THREE.Color(tg[e > 0 ? 0 : 1]).multiplyScalar(.55); for (let i = 0; i < 14; i++) sg.attributes.color.setXYZ(i, dim.r, dim.g, dim.b);
      }
      this.shake = 0; this.belly = Array(NV + 1).fill(-1); this.flut = Array(NV + 1).fill(0); this.wake = new Wake(world); this.t = Math.random() * 9;
      const A = this.arr = this.geo.attributes.position.array; this.at = (i, j) => { const k = (j * (NU + 1) + i) * 3; return V(A[k], A[k + 1], A[k + 2]); };
      if (opt.mate) this.plainly();
      if (opt.kit) this.wear(opt.kit);
      if (opt.who) this.crew(opt.who);
    }
    /** Who sails her (js/looks.js). */
    crew(who) { const w = window.Looks.clean(who); if (this.who && window.Looks.same(w, this.who)) return; this.opt.who = w; window.Looks.seat(this, w); }
    /** What stands in for this boat when she is far off or one of many: a tenth of the triangles, a sixth of the drawing jobs, and no ropes that nobody could see. */
    plainly() {
      const ink = new Uint8Array(64), map = new THREE.DataTexture(ink, 16, 1), mat = new THREE.MeshStandardMaterial({ map, roughness: .32 }),
        find = n => this.g.getObjectByName(n);
      map.colorSpace = THREE.SRGBColorSpace; const c = new THREE.Color();
      const dye = () => {
        const by = {};
        this.g.traverse(o => { if (o.isMesh && o.material.name) by[o.material.name] ||= o.material; });
        INKS.forEach((n, i) => { if (by[n]) { c.copy(by[n].color).convertLinearToSRGB(); ink.set([c.r * 255, c.g * 255, c.b * 255, 255], i * 4); } });
        ink.set([128, 128, 128, 255], 60); map.needsUpdate = true;
      };
      const swaps = [], hide = [], parts = [['HullMesh', find('HullMesh')], ['Rudder', this.rudder], ['Daggerboard', this.board]].map(([n, node]) => {
        const m = new THREE.Mesh(whole(node, n), mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
        m.visible = false; m.position.copy(node.position); m.name = 'plain'; this.g.add(m); hide.push(node);
        return [m, node];
      });
      for (const [n, node] of [['Mast', this.mast], ['Boom', this.boom]])
        node.traverse(o => {
          if (!o.isMesh) return;
          if (window.LIGHT[n][o.material.name]) swaps.push([o, o.geometry, fewer(o.geometry, n, o.material.name)]); else hide.push(o);
        });
      this.g.traverse(o => {
        if (!o.isSkinnedMesh) return;
        if (window.LIGHT.SailorBody[o.material.name]) swaps.push([o, o.geometry, fewer(o.geometry, 'SailorBody', o.material.name)]); else hide.push(o);
      });
      hide.push(this.small, this.vane, this.vaneMount, ...Object.values(this.hw).filter(o => o.parent !== this.small), ...Object.entries(this.rope).filter(([k, o]) => k !== 'sheet' && k !== 'leech' && o.mesh.parent !== this.small).map(e => e[1].mesh), ...this.tales.flatMap(q => [q.m, q.thru]));
      this.few = { on: false, dye, parts, swaps, hide }; dye();
    }
    /** on: draw her simply from now on. */
    simple(on) {
      const F = this.few;
      if (!F || F.on === on) return;
      F.on = on;
      for (const [m] of F.parts) m.visible = on;
      for (const o of F.hide) o.visible = !on;
      for (const [o, full, few] of F.swaps) o.geometry = on ? few : full;
    }
    /** The player's own best race (js/ghost.js): a boat one can see through, without a shadow or a wake. */
    ghostly() {
      this.simple(true); const seen = new Map(), white = new THREE.Color(0xdff1f7), mine = new Set(this.cloth.map(q => q[0]));
      this.g.traverse(o => {
        if (!o.material) return; o.castShadow = o.receiveShadow = false; let m = seen.get(o.material); if (!m) {
          const was = o.material;
          m = mine.has(was) || Object.prototype.hasOwnProperty.call(was, 'onBeforeCompile')
            ? was
            : was.clone();      // cloth and sailor belong to this boat alone
          if (m.color) m.color.lerp(white, .55); m.transparent = true; m.opacity = .42; seen.set(was, m); } o.material = m;
      });
      this.pale = [...seen.values()]; this.wake.mesh.visible = false;
    }
    /** How much of a ghost is seen: 0 to 1. */
    faint(v) { for (const m of this.pale) m.opacity = .42 * v; }
    /** Gear from the chandlery (js/shop.js): one colour for each kind. Whatever is not named is the gear the boat came with. */
    wear(kit) {
      const o = this.opt, k = o.kit = kit || {}; if (!this.gear) {
        if (!Object.keys(k).length) return;                          // most boats never change: they go on sharing their materials
        this.gearUp();
      }
      for (const n in this.gear) { const [m, was] = this.gear[n]; if (k[n] === undefined) m.color.copy(was); else m.color.set(k[n]); }
      this.skin(k.vest ?? (o.vest || o.accent), k.suit ?? (o.panel || 0x1d5a6b), k.cap); this.rope.sheet.mesh.material.color.set(k.sheet ?? LINES.sheet);
      if (k.compass !== undefined && !this.compass) {
        this.compass = new Compass(this.g); this.compassAt = this.compass.g.position.set(COMPASS[0], COMPASS[1], 0);
      }
      if (this.compass) this.compass.g.visible = k.compass !== undefined;
      this.few?.dye();
    }
    /** From now on some of its materials are its own. */
    gearUp() {
      const own = (name, root) => {
        let m = null;
        root.traverse(q => { if (q.isMesh && q.material.name === name) q.material = m = m || q.material.clone(); });
        return [m, m.color.clone()];
      };
      this.gear = { ext: own('Carbon', this.ext), hull: own('Gelcoat', this.g), vane: own('VaneOrange', this.vane), shades: own('Lens', this.g) };
    }
    /** Dirt and wear on the hull (js/care.js): only the player's own boat has them. */
    grime(p) { if (!this.gear) this.gearUp(); this.coat ||= window.Grime.coat(this.gear.hull[0]); window.Grime.show(this.coat, p); }
    mastAt(z, b, o = V()) {                                          // z: height above the step
      const t = z / b.rig.mast, bend = b.shape.bend * b.rig.mast / 6.12, lee = b.boom >= 0 ? 1 : -1;
      return o.set(1.12 - .052 * z - b.rig.aft * Math.max(0, z - 1) - .50 * bend * t ** 2.4 + .16 * bend * Math.sin(Math.PI * Math.min(1, t * 1.05)), .02 + z, lee * .13 * Math.min(1.6, b.load) * t * t);
    }
    update(b, dt, full) {
      this.t += dt; const t = this.t, sh = b.shape;
      this.g.position.set(b.x, b.y + afloat(b.heel), b.z); this.g.rotation.set(b.heel, Math.PI / 2 - b.heading, b.pitch); this.g.updateMatrixWorld(true);
      this.wake.update(dt, b);
      if (!full) { this.lag = (this.lag || 0) + dt; return; } dt += this.lag || 0; this.lag = 0;      // a boat far away is drawn every third time
      if (this.opt.rig !== b.rig.id) { this.opt.rig = b.rig.id; this.paint(); }
      const few = !!this.few && this.few.on;
      /* spars */
      // a smaller rig has a shorter lower mast
      const p = V(), cut = 6.12 - b.rig.mast, tall = y => y > 2.8 ? y - cut : y > 1.2 ? 1.2 + (y - 1.2) * (1 - cut / 1.6) : y;
      const mc = Math.cos(b.boom), ms = Math.sin(b.boom);            // nothing stays the mast, so it turns in its step with the boom
      for (const { g, p0, plain } of this.mastParts) {
        if (few && !plain) continue;
        const a = g.attributes.position.array;
        for (let i = 0; i < a.length; i += 3) {
          const y = tall(p0[i + 1]); this.mastAt(y, b, p); a[i] = p0[i] * mc + p0[i + 2] * ms + p.x - 1.12; a[i + 1] = y;
          a[i + 2] = p0[i + 2] * mc - p0[i] * ms + p.z;
        }
        g.attributes.position.needsUpdate = true;
      }
      /* the boom turns with the mast, about its middle. d: metres aft of that, y above the boom's middle, s to starboard of it */
      const sb = ms, cb = mc, dir = V(-cb, 0, sb), side = V(sb, 0, cb), bs = b.boom >= 0 ? 1 : -1, M = this.mastAt(GOOSE, b);
      this.down += (sh.down * (1 - smooth(11 * D, 20 * D, Math.abs(b.boom))) * (1 - .9 * this.sailor.duck) - this.down) * (1 - Math.exp(-dt * 10));
      const dn = this.down, foot = P.boomRise(sh, b.load, dn), lay = this.loose ? this.loose.lay : 0, rise = lerp(foot, REST, lay), sr = Math.sin(rise), cr = Math.cos(rise);
      const onBoom = (d, y = 0, s = 0) => M.clone().addScaledVector(dir, d * cr - y * sr).addScaledVector(side, s).setY(M.y + d * sr + y * cr - this.bow * (d / 2.6) ** 2);
      /* tight traveller: its block slides along the line to the corner under the boom, and is only lifted a little by the sheet */
      const E = AT.trav, half = .487, over = TILL + .0158, tw = .0160 / Math.cos(b.rudder), tan = -Math.tan(b.rudder);
      /* where the line meets the tiller, when its corner is at t */
      const meet = t => {
        let z = tan * (E.x + 2.145);
        for (let i = 0; i < 3; i++) z = tan * (2.145 + lerp(E.x, t.x, clamp(z < t.z ? (z + E.z) / (t.z + E.z) : (E.z - z) / (E.z - t.z), 0, 1)));
        return z;
      };
      const lineAt = (z, zt) => {
        let y = E.y;
        for (const q of [zt - tw, zt + tw]) y = Math.max(y, E.y + (over - E.y) * (z < q ? (z + E.z) / (q + E.z) : (E.z - z) / (E.z - q)));
        return y;
      };      // lying on the tiller
      const swing = (at, hook, strap) => {
        const w = unit(at, hook).multiplyScalar(2.2).add(unit(at, strap)), nd = V(-cb * sr, -cr, sb * sr), dn = Math.max(.3, w.dot(nd)), al = w.dot(dir);
        return w.addScaledVector(nd, dn - w.dot(nd)).addScaledVector(dir, clamp(al, -.62 * dn, .62 * dn) - al).normalize();
      };
      const chain = bow => {
        this.bow = bow;
        const P1 = onBoom(2.741, -.0405), tz = clamp(P1.z, -.385, .385), lift = Math.sqrt(half * half - E.z * E.z) * Math.sqrt(1 - (tz / half) ** 2),
          up = Math.atan2(P1.y - E.y, P1.x - E.x);
        const top = V(E.x + clamp(Math.cos(up) * lift, -.06, .06), 0, tz), zt = meet(top);
        top.y = Math.max(E.y + Math.sin(up) * lift, lineAt(tz, zt) + .004 + .024 * (1 - smooth(tw + .012, tw + .034, Math.abs(tz - zt))), .325 - .045 * (Math.abs(tz) / .6) ** 2.2);
        const lead = unit(top, P1);
        const hook = top.clone().addScaledVector(lead, .030 - .0110), load = swing(P1, hook, onBoom(1.765, -.0415)),
          axle = P1.clone().addScaledVector(load, .031);
        return { P1, top, zt, lead, hook, load, gap: hook.distanceTo(axle) - .031 };
      };
      /* sheet hard in: the boom is hauled down and bends until its end block meets the traveller block */
      let T = chain(0);
      if (dn > .004) {
        let lo = .02, hi = .36;
        for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (chain(m).gap > .056 && chain(m).P1.y > .3) lo = m; else hi = m; }
        T = chain(lo * dn);
      }
      if (lay) T.load.lerp(side.clone().negate(), lay).normalize();      // its end block lies on its side on the deck
      const bow = this.bow;
      for (const { g, p0, plain } of this.boomParts) {
        if (few && !plain) continue;
        const a = g.attributes.position.array;
        for (let i = 0; i < a.length; i += 3) a[i + 1] = p0[i + 1] - bow * (p0[i] / 2.6) ** 2;
        g.attributes.position.needsUpdate = true;
      }
      this.boom.position.copy(M); this.boom.rotation.set(0, b.boom, -rise);
      if (few) this.vaneAt = null; else this.turnVane(b, dt, t); if (this.compass && this.compass.g.visible) this.compass.show(b.heading, dt);
      this.rudder.rotation.y = b.rudder; { const k = LIFT * (1 - b.ctl.board); this.board.position.set(Math.sin(RAKE) * k, Math.cos(RAKE) * k, 0); }
      if (few) for (const [m, node] of this.few.parts) { m.position.copy(node.position); m.rotation.copy(node.rotation); }
      const tl = .985, te = V(-2.145 + Math.cos(b.rudder) * tl, TILL + .043, -Math.sin(b.rudder) * tl), rat = V(-.03, .315, 0);
      this.sailor.pose(b, te, rat, dt, { M, dir, side, under: d => onBoom(d, -.045).y });
      if (!few) window.Looks.sway(this, b, dt);
      this.ext.position.copy(te); this.ext.quaternion.setFromUnitVectors(V(1, 0, 0), this.sailor.handA.clone().sub(te).normalize());
      this.shapeSail(b, dt, t, bs, foot);
      if (few) this.lead(b, onBoom, T); else this.rigging(b, { M, dir, side, onBoom, T, over, tw });
      this.uni.uSunV.value.copy(this.world.sun).transformDirection(this.world.cam.matrixWorldInverse);
      this.uni.uWrinkle.value = clamp(.10 + .55 * sh.bend + .25 * Math.min(1, b.load) - .95 * b.ctl.cunningham, 0, .5);
    }
    /** The wind vane: its clamp turns with the mast, the arrow points where the wind on the boat comes from. It swings a little past and settles, and shivers in a breeze. */
    turnVane(b, dt, t) {
      const c = this.mastAt(VANE[1], b), mc = Math.cos(b.boom), ms = Math.sin(b.boom), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
        w = 3 + 1.6 * Math.min(b.aws, 9), v = this.vaneAt || (this.vaneAt = { a: b.awa, r: 0 });
      this.vaneMount.position.copy(c); this.vaneMount.rotation.y = b.boom; this.vane.position.set(c.x + VANE[0] * mc, c.y, c.z - VANE[0] * ms);
      for (let left = Math.min(dt, .1); left > 1e-6; left -= 1 / 60) {
        const h = Math.min(left, 1 / 60); v.r += (w * w * wrap(b.awa - v.a) - .9 * w * v.r) * h; v.a += v.r * h;
      }
      if (!Number.isFinite(v.a) || Math.abs(v.r) > 60) { v.a = b.awa; v.r = 0; }
      const cam = this.world.cam, far = this.close || !cam ? 0 : cam.getWorldPosition(V()).distanceTo(this.g.position);
      this.vane.scale.setScalar(clamp(far / 4.5, 1, 2.2));      // drawn larger from far off, or it could not be read while sailing
      this.vane.rotation.y = -(v.a + Math.sin(t * 9) * Math.sin(t * 5.3) * .05 * Math.min(1, b.aws / 6));
    }
    /** Of all the ropes only the mainsheet is seen from far off, as a thin line. */
    lead(b, onBoom, { P1, hook }) {
      const cam = this.world.cam, far = cam ? cam.getWorldPosition(V()).distanceTo(this.g.position) : 5,
        px = cam && cam.isPerspectiveCamera ? 2 * Math.tan(cam.fov * D / 2) * far / (innerHeight || 800) : .004, S = this.rope.sheet;
      S.thin = Math.min(.0085, px * .55);
      S.set([P1, hook, P1, onBoom(1.765, -.0415), onBoom(1.159, -.0405), AT.eye, this.sailor.off ? AT.eye : this.sailor.handF]);
    }
    /** Every rope and every loose block, in the order the rigging guide leads them. */
    rigging(b, { M, dir, side, onBoom, T, over, tw }) {
      const hw = this.hw, R = this.rope, cam = this.world.cam, far = cam ? cam.getWorldPosition(V()).distanceTo(this.g.position) : 5,
        px = cam && cam.isPerspectiveCamera ? 2 * Math.tan(cam.fov * D / 2) * far / (innerHeight || 800) : .004;
      for (const k in R) if (k !== 'leech') R[k].thin = Math.min(.0085, px * .55); 
      const near = this.small.visible = this.close || far < 35;
      for (const id of ['aft', 'fwd', 'ratchet', 'trav', 'trav2']) hw[id].visible = this.close || far < 60;      // less than a pixel beyond that
      const up = V(0, 1, 0), c = b.ctl, E = AT.trav, mat = new THREE.Matrix4();
      /** Puts a block at its hook with its wheel along `load`, axle n. Gives its wheel for reeve(), and the becket. */
      const hang = (id, type, hook, load, n, r) => {
        const [groove, reach, becket] = BLK[type], y = load.clone().normalize(), z = n.clone().addScaledVector(y, -n.dot(y)).normalize(),
          x = y.clone().cross(z);
        hw[id].position.copy(hook); hw[id].quaternion.setFromRotationMatrix(mat.makeBasis(x, y, z));
        const at = hook.clone().addScaledVector(y, reach);
        return { c: at, n: z, r: groove + r, eye: becket && hook.clone().addScaledVector(y, reach + becket) };
      };
      const both = (at, a, b, wa = 1) => unit(at, a).multiplyScalar(wa).add(unit(at, b)), axle = (at, i, o) => unit(at, i).cross(unit(at, o)).normalize();

      /** The way down from a to b beside the mast: on side q of the vang and never through the mast, until it is under the vang fitting. */
      const past = (a, b2, q) => { const out = [], y1 = Math.max(.430, b2.y + .02); for (let e = 1; e < 10; e++) {
        const y = lerp(a.y, y1, e / 9), p = a.clone().lerp(b2, (a.y - y) / (a.y - b2.y)), A = this.mastAt(y - .02, b), rel = p.clone().sub(A);
        let d = rel.dot(dir), w = rel.dot(side) * q;
        if (w < .0225) { w = .0225; d = Math.max(d, .052 - .03 * smooth(.5, .7, y)); }
        const l = Math.hypot(d, w);
        if (l < .0362) { d *= .0362 / l; w *= .0362 / l; }
        out.push(A.addScaledVector(dir, d).addScaledVector(side, w * q).setY(y));
      } return out; };
      /** Along the top of the boom, which may be bent. */
      const lie = (d0, d1, y0, y1, s0 = 0, s1 = 0, n = 6) => Array.from({ length: n - 1 }, (_, i) => {
        const e = (i + 1) / n;
        return onBoom(lerp(d0, d1, e), lerp(y0, y1, e), lerp(s0, s1, e));
      });

      /* mainsheet: becket of the end block, traveller block, end block, eye strap, forward block, ratchet block, hand; a knot in the tail */
      const { P1, top, lead, hook } = T, aboard = this.g.children[1].visible && !this.sailor.off, rs = R.sheet.r, strap = onBoom(1.765, -.0415),
        P2 = onBoom(1.159, -.0405), hand = aboard ? this.sailor.handF.clone() : V(-.0685, .3285, -.012), slack = b.flap * .10 + .006;
      const an = axle(P1, hook, strap), aft = hang('aft', 'Becket', P1, T.load, an, rs), low = hang('trav2', 'Main', hook, unit(hook, aft.c), an, rs),
        wide = clamp((low.c.distanceTo(aft.c) - .1) / .5, 0, 1);
      const fd = both(P2, strap, AT.eye), fwd = hang('fwd', 'Main', P2, fd, axle(P2, strap, AT.eye), rs), rn = axle(AT.eye, fwd.c, hand),
        ra = hang('ratchet', 'Ratchet', AT.eye, both(AT.eye, fwd.c, hand, 1.2).add(V(0, .5, 0)), rn, rs);
      R.sheet.set(reeve([
        { p: knot(aft.eye, 2.1), sag: slack * .3 * wide }, { ...low, sag: slack * .3 * wide }, aft, { p: strap, sag: .004 },
        { ...fwd, sag: slack }, ...(aboard ? [{ ...ra, sag: .03 }, hand, ...this.sailor.tail] : [ra, hand, ...this.spare])
      ]));
      { /* traveller line: the tight shape over the tiller and through its block */
        const P = [V(E.x, E.y, -E.z), V(0, over, T.zt - tw), V(0, over, T.zt + tw), top.clone(), V(E.x, E.y, E.z)].sort((m, n) => m.z - n.z), H = [];
        for (const q of P) {
          while (H.length > 1) { const [m, n] = H.slice(-2); if ((n.y - m.y) * (q.z - m.z) <= (q.y - m.y) * (n.z - m.z)) H.pop(); else break; }
          H.push(q);
        }
        for (const q of H) if (!q.x) q.x = lerp(E.x, top.x, q.z < top.z ? (q.z + E.z) / (top.z + E.z) : (E.z - q.z) / (E.z - top.z));
        const at = Math.max(1, H.findIndex(q => q.z === top.z)), c = top.clone().addScaledVector(lead, -.011), n = unit(c, H[at - 1]).cross(unit(c, H[at + 1]));
        if (n.length() < .03) n.set(-1, 0, 0);
        const w = hang('trav', 'Small', hook, lead.clone().negate(), n.normalize(), R.trav.r); R.trav.set(reeve([...H.slice(0, at), w, ...H.slice(at + 1)]));
      }
      this.lines = {
        sheet: [top, aft.c, strap, fwd.c, ra.c, hand],
        board: [AT.slot.clone(), AT.slot.clone().add(V(.10 + Math.sin(RAKE) * LIFT * (1 - c.board), .12 + Math.cos(RAKE) * LIFT * (1 - c.board), 0))]
      };

      if (!near) return;

      /* vang, from the fitting on the mast to the key under the boom. The Dyneema turns once round each and pulls on a double block; the control line does the rest */
      const tang = this.mastAt(TANG, b).addScaledVector(dir, .048), key = onBoom(.519, -.034), Y = unit(tang, key),
        Z = side.clone().negate().addScaledVector(Y, side.dot(Y)).normalize(), X = Y.clone().cross(Z).normalize(),
        F = (x, y, z = 0) => tang.clone().addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z);
      hw.vfit.position.copy(tang); hw.vfit.quaternion.setFromRotationMatrix(mat.makeBasis(X, Y, Z)); const down = Y.clone().negate();
      const kb = hang('key', 'MicroBecket', key, down, side, R.vang1.r), hold = F(-.008, .175 + .13 * (1 - c.vang)),
        db = hang('casc', 'Double', hold, down, side, R.vang2.r), W = (x, y, z, r) => ({ c: F(x, y, z), n: side, r }), rv = R.vang2.r,
        half2 = q => ({ ...db, c: db.c.clone().addScaledVector(Z, q * .0039) });
      R.vang1.set(reeve([knot(kb.eye, 2.3), W(.024, .086, 0, .0105), kb, knot(hold, 2.3)]));
      const cam2 = F(.044, .047), pull = F(.072, .056), s0 = pull.clone().addScaledVector(dir, .045).addScaledVector(side, .012).setY(pull.y - .034),
        at = (d, y, w) => s0.clone().addScaledVector(dir, d).addScaledVector(side, w).setY(Math.max(.375, s0.y + y));
      R.vang2.set([
        ...reeve([
          knot(db.eye, 2), W(-.004, .044, .0047, .008 + rv), half2(1), W(-.004, .044, -.0047, .008 + rv), half2(-1),
          W(-.008, .017, 0, .007 + rv), cam2
        ]),
        ...curve([pull, pull.clone().lerp(s0, .5).setY(lerp(pull.y, s0.y, .4)), s0], 6), knot(s0, 2.1),
        ...curve([s0, at(.024, -.022, .012), at(.052, -.050, .006), at(.050, -.062, -.008), at(.020, -.034, -.010), s0], 16)
      ]);
      this.lines.vang = [key, tang.clone()];

      /* cunningham, on the port side: Dyneema from the vang pin through the ring in the sail to a block, which the control line pulls down */
      const ring = this.onSail(.036, .016), n = ring.n.multiplyScalar(Math.sign(ring.n.dot(side)) || 1), rel = ring.p.clone().sub(onBoom(.074)),
        rx = rel.dot(side), ry = rel.y,
        wrap = q => {
        const t = Math.atan2(ry, rx * q) - Math.acos(Math.min(1, .0332 / Math.hypot(rx, ry)));
        return [0, .5, 1].map(e => onBoom(.064 + .010 * e, .0332 * Math.sin(t * e), q * .0332 * Math.cos(t * e)));
      }, h1 = M.clone().addScaledVector(dir, .060).addScaledVector(side, -.041).setY(.892 - .10 * c.cunningham);
      const out45 = dir.clone().multiplyScalar(.72).addScaledVector(side, -.694), foot = this.mastAt(.392, b).addScaledVector(out45, .0405),
        lb = hang('cunLow', 'Micro', foot, unit(foot, h1), out45.clone().negate(), R.cun2.r),
        cu = hang('cunUp', 'MicroBecket', h1, unit(h1, lb.c), side, R.cun2.r),
        wheel = q => ({ c: V(AT.deck.x, AT.deck.y, q * AT.deck.z), n: V(0, 0, 1), r: .008 + R.cun2.r }),
        jaws = q => [V(AT.cam.x + .028, AT.cam.y + .003, q * AT.cam.z), V(AT.cam.x, AT.cam.y, q * AT.cam.z), ...this.tails.map(p => V(p.x, p.y, q * p.z))];
      R.cun1.set([
        knot(tang.clone().addScaledVector(side, .0165), 1.8), ...wrap(1), ring.p.clone().addScaledVector(n, .006),
        ring.p.clone().addScaledVector(n, -.006), ...wrap(-1).reverse(), knot(h1, 2)
      ]);
      R.cun2.set(reeve([knot(cu.eye, 1.9), lb, cu, ...past(cu.c, wheel(-1).c, -1), wheel(-1), ...jaws(-1)]));
      this.rings[0].position.copy(ring.p); this.rings[0].quaternion.setFromUnitVectors(V(0, 0, 1), n);
      this.lines.cunningham = [ring.p, h1, cu.c, V(AT.deck.x, AT.deck.y, -AT.deck.z), V(AT.cam.x, AT.cam.y, -AT.cam.z)];

      /* outhaul, on the starboard side: Dyneema from the end of the boom through the clew and back, to blocks along the boom, then down past the mast */
      const cl = this.onSail(.984, .0075), d1 = 1.90 - .14 * c.outhaul, Yb = onBoom(1, 0).sub(onBoom(0, 0)).normalize(), ro = R.out2.r,
        h3 = this.mastAt(.966, b).addScaledVector(side, .036).addScaledVector(dir, .010);
      const o1 = hang('out1', 'MicroBecket', onBoom(d1, .037, .006), Yb.clone().negate(), up, ro),
        o2 = hang('out2', 'Micro', onBoom(1.632, .037, .002), Yb, up, ro), dk = V(AT.deck.x, AT.deck.y, AT.deck.z), fall = past(h3, dk, 1),
        in3 = onBoom(.11, .0318, .010), o3 = hang('out3', 'Micro', h3, both(h3, in3, fall[2]), axle(h3, in3, fall[2]), ro);
      R.out1.set([
        knot(onBoom(2.785, .040, 0), 2), cl.p.clone().addScaledVector(cl.n, .005), cl.p.clone().addScaledVector(cl.n, -.005),
        onBoom(2.7935, .036, -.009), onBoom(2.7955, .036, 0), onBoom(2.7935, .036, .009), ...lie(2.7935, d1, .036, .037, .009, .006),
        knot(onBoom(d1, .037, .006), 2)
      ]);
      R.out2.set(reeve([
        knot(o1.eye, 1.9), { ...o2, dir: 1 }, { ...o1, dir: 1 }, onBoom(1.67, .0252, .0205), onBoom(1.53, .0240, .0215),
        ...lie(1.53, .11, .0240, .0318, .0215, .010, 9), in3, o3, ...fall, wheel(1), ...jaws(1)
      ]));
      this.rings[1].position.copy(cl.p); this.rings[1].quaternion.setFromUnitVectors(V(0, 0, 1), cl.n);
      {
        const d = M.distanceTo(V(cl.p.x, M.y, cl.p.z)), a = .0342;
        R.clew.set([cl.p, ...Array.from({ length: 19 }, (_, i) => {
          const t = .75 + i / 18 * 4.783;
          return onBoom(d, a * Math.cos(t), a * Math.sin(t));
        }), cl.p.clone()]);
      }
      this.lines.outhaul = [cl.p, onBoom(1.9, .037), o3.c, dk, V(AT.cam.x, AT.cam.y, AT.cam.z)];

      /* shock cord from the corner of the daggerboard to the deck: the board stays with the boat in a capsize */
      const eye = AT.hole.clone().add(this.board.position);
      R.hold.set(reeve([{ p: knot(eye.add(V(0, 0, .0140)), 1.8), sag: .010 }, knot(AT.base.clone(), 1.6)]));
    }
    /** A point of the cloth, and which way it faces there. u along the foot, h up the luff. */
    onSail(u, h) {
      const i = Math.min(NU - 1, Math.floor(u * NU)), j = Math.min(NV - 1, Math.floor(h * NV)), a = this.at(i, j), b = this.at(i + 1, j),
        c = this.at(i, j + 1), d = this.at(i + 1, j + 1), x = u * NU - i, y = h * NV - j;
      return { n: b.clone().sub(a).cross(c.clone().sub(a)).normalize(), p: a.lerp(b, x).lerp(c.lerp(d, x), y) };
    }
    /** Brighten the line being worked. */
    glow(id, too) {
      const m = { sheet: ['sheet'], vang: ['vang1', 'vang2'], cunningham: ['cun1', 'cun2'], outhaul: ['out1', 'out2'] };
      for (const k in m) for (const r of m[k]) this.rope[r].mesh.material.emissive.setHex(k === id || k === too ? LINES[k] : 0);
    }
    shapeSail(b, dt, t, bs, rise) {
      const A = this.arr, sh = b.shape, k = 1 - Math.exp(-dt * 9), n = b.rig.strips.length, p = V(), lim = P.leeLimit(sh.leech), loose = this.loose ? this.loose.swing : 0;      // loose: not tied to the boom yet (js/rigup.js)
      this.shake += (smooth(lim - 9, lim - 3, b.past) - this.shake) * k;      // too far by the lee: the wind gets behind the leech and it shakes
      for (let j = 0; j <= NV; j++) {
        const h = j / NV, f = clamp(h * n - .5, 0, n - 1), i0 = Math.floor(f), i1 = Math.min(n - 1, i0 + 1), w = f - i0, s0 = b.st[i0], s1 = b.st[i1];
        const fill = lerp(s0.fill, s1.fill, w), dir = lerp(s0.dir || bs, s1.dir || bs, w) * Math.max(fill, .12);
        this.belly[j] += (dir - this.belly[j]) * k; this.flut[j] += ((1 - fill) - this.flut[j]) * k;
        const th = b.boom + loose + bs * P.twistAt(sh, h), c = b.rig.chordAt(h) * (1 - .02 * (1 - b.ctl.outhaul) * (1 - h)), ct = Math.cos(th), st = Math.sin(th),
          cam = P.camberAt(sh, h) * c, dp = sh.draft;
        this.mastAt(SAIL + h * b.rig.luff * .999, b, p);
        const fl = this.flut[j] * c * .085 * Math.min(1.5, .4 + b.aws / 8) * (1 - .55 * (sh.taut || 0)), foot = Math.exp(-h * 28), y0 = p.y;
        for (let i = 0; i <= NU; i++) {
          const u = i / NU, flick = this.shake * u ** 5 * Math.sin(Math.PI * Math.min(1, h * .82 + .12)),
            z = u < dp ? (2 * dp * u - u * u) / (dp * dp) : (1 - 2 * dp + 2 * dp * u - u * u) / ((1 - dp) * (1 - dp));
          const flap = fl * u * (1 - foot * u) * (Math.sin(u * 7.5 - t * 15 + h * 5) + .5 * Math.sin(u * 13 - t * 23 + h * 11)),
            off = cam * z * this.belly[j] + flap + flick * .16 * Math.sin(t * 23 - h * 15),
            cu = c * u - flick * .10 * (1 + Math.sin(t * 23 - h * 15 + 1));      // the leech flicks to and fro, and curls in as it does
          const o = (j * (NU + 1) + i) * 3, shelf = h < .03 ? Math.sin(Math.PI * u) * .03 : 0;
          A[o] = p.x - ct * cu + st * off;
          A[o + 1] = y0 + (u * c * Math.sin(rise) - this.bow * (u * c / 2.6) ** 2) * (1 - h) + shelf - foot * (.016 * u + .030 * b.ctl.cunningham * Math.max(0, 1 - 2.2 * u) ** 2);
          A[o + 2] = p.z + st * cu + ct * off;
        }
      }
      this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
      this.sleeve.set(Array.from({ length: 24 }, (_, i) => this.mastAt(SAIL - .030 * b.ctl.cunningham * (1 - i / 23) ** 6 + (b.rig.luff - .006) * i / 23, b)));
      /* telltales: stream aft when attached, and forward to the mast by the lee; lift on the windward side when luffing, droop to leeward when stalled */
      if (!this.few?.on) for (const q of this.tales) {
        const u0 = Math.round(.27 * NU) / NU, h0 = q.h + q.e * .045 / b.rig.luff, nx = this.onSail(u0, h0).n.multiplyScalar(-q.e);      // each keeps to its own face, also with the boom right out. The green one sits 9 cm above the red one, so neither hides the other
        const st = b.st[clamp(Math.round(q.h * n - .5), 0, n - 1)], leeward = q.e === (st.dir || bs),
          bad = leeward ? st.sep : clamp((1 - st.fill) * 1.6, 0, 1);
        q.lift += (bad - q.lift) * k; q.way += ((st.rev > .4 ? -1 : 1) - q.way) * k;
        const a = q.m.geometry.attributes.position.array, up = leeward ? -.7 : .9, L = q.lift, chord = b.rig.chordAt(q.h);
        /* Seen through the sail: its shape on the other face of the cloth, stronger with the sun behind it, fainter where it has lifted off. */
        const thru = q.thru.visible = this.small.visible, g = q.thru.geometry.attributes, G = g.position.array, K = g.color.array,
          show = thru && lerp(.38, .60, P.smooth(-.1, .5, nx.clone().transformDirection(this.g.matrixWorld).dot(this.world.sun)));
        for (let m = 0; m < 7; m++) {
          const l = m / 6 * .25, wob = Math.sin(m * 1.3 - t * (18 + 8 * L)) * (.008 + .055 * L) * m / 6,
            { p: c, n: f } = this.onSail(Math.max(.02, u0 + q.way * l * (1 - .55 * L) / chord), h0 + (up * L * l + wob) / b.rig.luff);
          if (f.dot(nx) < 0) f.negate();
          if (thru) {
            const x = c.x - f.x * .005, y = c.y - f.y * .005, z = c.z - f.z * .005; G.set([x, y + .007, z, x, y - .007, z], m * 6);
            K[m * 8 + 3] = K[m * 8 + 7] = show * (1 - .55 * L * m / 6);
          }
          c.addScaledVector(f, .012 + .05 * L * m / 6 + Math.abs(wob) * .5); a.set([c.x, c.y + .007, c.z, c.x, c.y - .007, c.z], m * 6);
        }
        q.m.geometry.attributes.position.needsUpdate = true; if (thru) g.position.needsUpdate = g.color.needsUpdate = true;
      }
      this.rope.leech.set(Array.from({ length: 14 }, (_, i) => this.at(NU, Math.round(i / 13 * NV))));
    }
  }
  window.BoatView = BoatView; window.LINE_COLORS = LINES;
})();
