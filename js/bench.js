/* The boathouse, where the player looks after the boat by hand: the hull lies keel up on two trestles, the foils on a padded cradle, the blocks and lines hang on a board, and a book keeps count of the hours and the work.
 * Every hand's breadth of the surface has its own dirt (a small map, js/grime.js draws it), and the tool takes it off where it is rubbed. What the work does to the boat is counted in js/care.js.
 * The same three things stand in the 3D club (js/marina.js builds the house around them) and, with the simple menu, on a plain floor. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), D = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
    RM = matchMedia('(prefers-reduced-motion:reduce)').matches, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Care = window.Care,
    Grime = window.Grime;
  const NX = 192, NY = 96, N = NX * NY, CHAN = { mud: 0, film: 1, scr: 2, dull: 3, edge: 2, haze: 3, grit: 0 }, YARD = 1.07;

  /* ---------- the surfaces, each with a map of what is still on it ---------- */
  /** uv: where a point of the surface lies in the map, and how large a metre is there. */
  const UV = {
    hull: p => {
      const r = Math.max(.15, Math.hypot(p.z, .30 - p.y));
      return [p.x / Grime.L + .5, Math.atan2(p.z, .30 - p.y) / Grime.SPAN + .5, 1 / Grime.L, 1 / r / Grime.SPAN, 0, 1];
    },
    board: p => [p.x / 2.5, (p.z / .5 + .5) * .5 + (p.y > 0 ? .5 : 0), 1 / 2.5, 1, p.y > 0 ? .5 : 0, p.y > 0 ? 1 : .5], rudder: p => {
      const q = UV.board(p); q[0] += .6;
      return q;
    },
    rig: p => [p.x / 1.6 + .5, p.y / 1.24 + .5, 1 / 1.6, 1 / 1.24, 0, 1]
  };
  class Field {
    constructor() {
      this.mask = new Uint8Array(N * 4).fill(255); this.fx = new Uint8Array(N * 4);
      const t = a => { const q = new THREE.DataTexture(a, NX, NY); q.magFilter = q.minFilter = THREE.LinearFilter; q.needsUpdate = true; return q; };
      this.t = t(this.mask); this.tf = t(this.fx); this.base = new THREE.Vector4(); this.W = new Float32Array(N);
      this.P = new Float32Array(N * 3); this.Q = new Float32Array(N * 3); this.wet = new Float32Array(N);
      this.foam = new Float32Array(N); this.parts = [];
    }
    /** Learns which places of the map lie on this mesh, how large they are, and where. skip: what no hand can reach. */
    learn(mesh, uv, skip) {
      const g = mesh.geometry, A = g.attributes.position, I = g.index, a = V(), b = V(), c = V(), n = V(), p = V(), k = this.parts.push(mesh) - 1;
      let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647; this.of ??= new Uint8Array(N);
      mesh.userData.uv = uv; mesh.userData.field = this;
      for (let t = 0; t < I.count; t += 3) {
        a.fromBufferAttribute(A, I.getX(t)); b.fromBufferAttribute(A, I.getX(t + 1)); c.fromBufferAttribute(A, I.getX(t + 2));
        b.sub(a); c.sub(a); n.crossVectors(b, c); const area = n.length() / 2;
        if (area < 1e-9) continue;
        n.normalize();
        if (skip?.(n)) continue;
        const m = Math.ceil(area / 1.2e-4);
        for (let i = 0; i < m; i++) {
          let u = r(), v = r();
          if (u + v > 1) { u = 1 - u; v = 1 - v; }
          p.copy(a).addScaledVector(b, u).addScaledVector(c, v); const q = this.cell(uv(p));
          if (q < 0) continue;
          const w = area / m, W = this.W[q] += w, f = w / W; this.of[q] = k;
          for (const [T, e] of [[this.P, p], [this.Q, n]]) {
            T[q * 3] += (e.x - T[q * 3]) * f; T[q * 3 + 1] += (e.y - T[q * 3 + 1]) * f; T[q * 3 + 2] += (e.z - T[q * 3 + 2]) * f;
          }
        }
      }
    }
    cell(q) { const i = Math.floor(q[0] * NX), j = Math.floor(q[1] * NY); return i < 0 || j < 0 || i >= NX || j >= NY ? -1 : j * NX + i; }
    at(i, o = V()) { return o.fromArray(this.P, i * 3); }
    /** Everywhere the same again. */
    even() { this.mask.fill(255); this.t.needsUpdate = true; }
    /** One touch at a point of the surface: r metres wide, f(place in the map, how much of the touch it gets). */
    dab(q, r, f) {
      const [u, v, su, sv, lo, hi] = q, ru = r * su * NX, rv = r * sv * NY, x = u * NX - .5, y = v * NY - .5;
      for (let j = Math.max(Math.ceil(lo * NY), Math.floor(y - rv)); j <= Math.min(hi * NY - 1, Math.ceil(y + rv)); j++)
        for (let i = Math.max(0, Math.floor(x - ru)); i <= Math.min(NX - 1, Math.ceil(x + ru)); i++) {
          const d = ((i - x) / ru) ** 2 + ((j - y) / rv) ** 2;
          if (d < 1) f(j * NX + i, 1 - d * d);
        }
    }
  }

  /* ---------- the boat, taken apart ---------- */
  const PLACES = { hangar_hull: [35.30, 2.29, -9.28], hangar_foils: [35.58, 2.04, -5.97], hangar_rig: [39.823, 2.53, -6.64] };
  /** The lines on the board: name, colour, height, and the blocks that are drawn at their ends. */
  const LINES = [
    { id: 'vang', c: 0xb8301c, y: .33, a: 'BlockDouble', b: 'BlockBecket' },
    { id: 'cunningham', c: 0x2f8a4e, y: -.02, a: 'BlockMicroBecket', b: 'BlockSmall' },
    { id: 'outhaul', c: 0x1f62b0, y: -.37, a: 'BlockMicroBecket', b: 'BlockSmall' }
  ],
    BLOCKS = LINES.flatMap(L => [[-.50, L.y], [.20, L.y], [.50, L.y - .047]]);
  /** Where the lamps hang (blender/club/hangar.py), and how bright they are. The last one stands for the light from the window, which falls on the board with the lines. */
  const LAMPS = [
    [35.20, 3.37, -9.28, 1.25], [35.20, 3.31, -6.06, .8], [35.20, 3.41, -11.98, .7], [37.70, 3.49, -9.50, .9], [38.60, 3.69, -6.64, .8],
    [32.70, 3.49, -9.28, .7], [38.35, 3.05, -6.45, 1.5]
  ];
  let lit = null;
  const NICKS = [[0, .93], [1, .47], [0, .55], [0, 1.16], [1, .22], [0, .74]];      // which foil, and how far from its top
  class Outfit {
    constructor(game, env, own) {
      this.game = game; this.env = env; this.own = own; this.mats = new Map(); const g = this.g = new THREE.Group();
      this.hull(); this.foils(); this.rig(); this.tools(); g.add(this.H, this.F, this.R, this.T);
      g.updateMatrixWorld(true); this.inv.value.copy(this.R.matrixWorld).invert(); this.seen = ''; this.dress();
      if (own) { const all = new Set(); g.traverse(o => o.isMesh && all.add(o.material)); for (const m of [...all, ...own]) this.lamps(m); }
    }
    /** The light of the workshop's lamps, for what the hands move: everything else in the room has it in a picture. */
    lamps(m) {
      if (m.userData.lamps || !m.isMeshStandardMaterial) return;
      m.userData.lamps = true; lit ||= { value: LAMPS.map(q => new THREE.Vector4(q[0], q[1], q[2], q[3] * 3.4)) };
      const was = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (s, r) => {
        was.call(m, s, r); s.uniforms.uLamp = lit;
        s.fragmentShader = `uniform vec4 uLamp[${LAMPS.length}];\n` + s.fragmentShader.replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
        for (int i = 0; i < ${LAMPS.length}; i++) { vec3 d = (viewMatrix * vec4(uLamp[i].xyz, 1.0)).xyz + vViewPosition; float r2 = dot(d, d); directLight.direction = d / sqrt(r2); directLight.visible = true; directLight.color = vec3(1.0, .80, .58) * uLamp[i].w * smoothstep(.05, .5, inverseTransformDirection(directLight.direction, viewMatrix).y) / (r2 + .12); RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`); };
      m.customProgramCacheKey = () => key + 'lamps';
    }
    mat(m) { let q = this.mats.get(m); if (!q) { q = m.clone(); q.userData = {}; this.mine(q); this.mats.set(m, q); } return q; }
    mine(m) { m.envMap = this.env; if (this.own) { m.envMapIntensity = 1.6; this.own.add(m); } return m; }
    copy(src, to, each = () => {}) {
      src.traverse(o => {
        if (!o.isMesh) return;
        const q = new THREE.Mesh(o.geometry, this.mat(o.material)); q.name = o.material.name;
        q.castShadow = q.receiveShadow = true; each(q, o); to.add(q);
      });
      return to;
    }
    hull() {
      const H = this.H = new THREE.Group(), F = this.fh = new Field(); H.position.set(...PLACES.hangar_hull);
      H.rotation.z = Math.PI; this.copy(this.game.models.Boat.getObjectByName('HullMesh'), H);
      const m = H.children.find(o => o.name === 'Gelcoat'); this.shell = m; this.white = m.material.color.clone();
      this.stripe = H.children.find(o => o.name === 'Stripe').material; this.uh = Grime.coat(m.material);
      this.uh.uGr.value = F.t; this.uh.uFx.value = F.tf; this.uh.uGv.value = F.base;
      F.learn(m, UV.hull, n => n.y > .45); this.chips = Grime.HULL.map(c => ({ m, p: V(...c), r: c[3], u: this.uh }));
    }
    foils() {
      const g = this.F = new THREE.Group(), F = this.ff = new Field(); g.position.set(...PLACES.hangar_foils); this.nicks = []; this.uf = [];
      [['Daggerboard', .379, .455, -.105, -.62, 'board'], ['Rudder', .333, .335, .205, -.40, 'rudder']].forEach(([n, a, top, z, x, uv], i) => {
        // stood upright, then laid down: x from the top to the tip, z from the front edge to the back one
        const o = new THREE.Group(), M = new THREE.Matrix4().makeRotationZ(a); o.position.set(x, .004, z); g.add(o);
        const src = this.game.models.Boat.getObjectByName(n), lay = new THREE.Matrix4().set(0, -1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0, 0, 0, 0, 1),
          box = new THREE.Box3(), geos = [];
        src.traverse(q => {
          if (!q.isMesh || n === 'Rudder' && !/Foil/.test(q.material.name)) return;
          const e = q.geometry.clone().applyMatrix4(M).applyMatrix4(lay); geos.push([e, q.material]);
          if (q.material.name === 'Foil') { e.computeBoundingBox(); box.copy(e.boundingBox); }
        });
        const c = [box.min.x, (box.min.z + box.max.z) / 2];
        for (const [e, m] of geos) {
          e.translate(-c[0], 0, -c[1]); const q = new THREE.Mesh(e, m.name === 'Foil' ? this.mine(m.clone()) : this.mat(m));
          q.castShadow = q.receiveShadow = true; o.add(q);
          if (m.name === 'Foil') {
            const u = Grime.coat(q.material, i + 1); u.uGr.value = F.t; u.uFx.value = F.tf; u.uGv.value = F.base; this.uf.push(u);
            F.learn(q, UV[uv]); o.userData.foil = q;
          }
        }
        o.userData.y = o.position.y;
      });
      for (const [i, x] of NICKS) {
        const m = g.children[i].userData.foil; let best = -1, z = 9;
        for (let k = 0; k < N; k++) if (F.W[k] && F.of[k] === i && Math.abs(F.P[k * 3] - x) < .02 && F.P[k * 3 + 2] < z) { z = F.P[k * 3 + 2]; best = k; }
        this.nicks.push({ m, p: best < 0 ? V(x, 0, 0) : F.at(best).add(V(0, 0, .002)), r: .022, u: this.uf[i] });
      }
    }
    /** Blocks and lines on the board, each line once worn and once new. */
    rig() {
      const g = this.R = new THREE.Group(), F = this.fr = new Field(), models = this.game.models.Boat, k = 2.5;
      g.position.set(...PLACES.hangar_rig); g.rotation.y = -Math.PI / 2; this.inv = { value: new THREE.Matrix4() };
      const u = this.ur = {
        uM: { value: F.t }, uN: { value: Grime.shared().n }, uV: { value: F.base },
        uB: { value: BLOCKS.map(b => new THREE.Vector3(b[0], b[1], 0)) }, uInv: this.inv, uTodo: { value: 0 }, uFx: { value: F.tf }
      },
        dusty = m => {
        m.onBeforeCompile = s => {
          Object.assign(s.uniforms, u);
          s.vertexShader = 'varying vec3 vB; uniform mat4 uInv;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vB = (uInv * modelMatrix * vec4(position, 1.0)).xyz;');
          s.fragmentShader = 'varying vec3 vB; uniform sampler2D uM, uN, uFx; uniform vec4 uV; uniform vec3 uB[9]; uniform float uTodo; float gR = 0.0, gD = 0.0;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 gu = vB.xy / vec2(1.6, 1.24) + .5; float g = texture2D(uM, gu).r * uV.x, a = texture2D(uN, vB.xy * 3.1 + vB.z * 5.0).r, b = texture2D(uN, vB.xy * 11.0 + vB.zx * 9.0).g, st = 0.0; for (int i = 0; i < 9; i++) st = max(st, uB[i].z * (1.0 - smoothstep(.068, .088, distance(vB.xy, uB[i].xy))));
            float r = smoothstep(1.0 - st, 1.25 - st, a * .5 + b * .5 + .12) * step(.01, st); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .15, .06) * (.6 + b), r * .8); float d = smoothstep(1.0 - .75 * g, 1.35 - .75 * g, a * .45 + b * .5 + .18) * step(.01, g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .59, .50), d * .72); gR = max(d, r) * .7; gD = max(d, r); diffuseColor.rgb *= 1.0 - .2 * texture2D(uFx, gu).g; }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + gR, .04, 1.0);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= 1.0 - gD;'); }; m.customProgramCacheKey = () => 'dusty'; return m; };
      const put = (n, x, y, turn, s) => {
        const o = this.copy(models.getObjectByName(n), new THREE.Group()), b = new THREE.Box3();
        for (const q of o.children) {
          q.material = this['d' + q.name] ??= dusty(this.mine(q.material.clone())); q.geometry.computeBoundingBox();
          b.union(q.geometry.boundingBox);
        }
        const c = b.getCenter(V()), w = new THREE.Group(); o.position.copy(c).multiplyScalar(-1);
        const e = b.getSize(V()), a = new THREE.Group(); a.add(o);
        if (e.x < Math.min(e.y, e.z)) a.rotation.y = Math.PI / 2; else if (e.y < e.z) a.rotation.x = Math.PI / 2;
        w.add(a); w.rotation.z = turn; w.scale.setScalar(s); w.position.set(x, y, .034); g.add(w);
        return w;
      };
      const plastic = dusty(this.mine(new THREE.MeshStandardMaterial({ color: 0x1b1d1e, roughness: .5 }))), box = (x, y, z, w, h, d, m = plastic) => {
        const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z);
        o.castShadow = o.receiveShadow = true; g.add(o);
        return o;
      }, braid = this.braid();
      this.ropes = [];
      for (const L of LINES) {
        put(L.a, -.52, L.y, Math.PI / 2, k); put(L.b, .22, L.y, -Math.PI / 2, k);
        for (const x of [-.615, .315]) {
          const m = this.dSteel, p = box(x, L.y, .004, .030, .066, .005, m), e = new THREE.Mesh(new THREE.TorusGeometry(.019, .0042, 8, 18, Math.PI), m);
          e.rotation.set(0, Math.PI / 2, Math.PI / 2); e.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'ZYX');
          e.position.set(x, L.y, .006); e.castShadow = true; g.add(e);
          for (const y of [-.024, .024]) {
            const n = new THREE.Mesh(new THREE.CylinderGeometry(.0052, .0058, .003, 12).rotateX(Math.PI / 2), m);
            n.position.set(x, L.y + y, .0075); g.add(n);
          }
        }
        box(.50, L.y - .019, .018, .100, .016, .036); box(.50, L.y - .075, .018, .100, .016, .036); box(.50, L.y - .047, .006, .100, .06, .012);
        const p = [
          [-.46, .046], [-.30, .047], [0, .047], [.17, .046], [.238, .022], [.17, -.001], [0, 0], [-.30, 0], [-.46, -.001], [-.528, -.024],
          [-.46, -.046], [-.2, -.047], [.1, -.047], [.42, -.047], [.54, -.048], [.60, -.060], [.625, -.10], [.620, -.16],
          [.626, -.21]
        ].map(([x, y], i) => V(x, L.y + y, i > 14 ? .028 - .004 * (i - 14) : .034)),
          C = new THREE.CatmullRomCurve3(p, false, 'centripetal'), len = C.getLength(), S = 260,
          geo = new THREE.TubeGeometry(C, S, .0085, 8), R = new THREE.Group();
        const tex = braid.clone(); tex.repeat.set(len / .038, 1); tex.needsUpdate = true;
        const mk = (color, worn) => {
          const m = dusty(this.mine(new THREE.MeshStandardMaterial({ color, map: tex, roughness: worn ? 1 : .8 }))), e = geo.clone(), o = new THREE.Mesh(e, m);
          if (worn) {
            const A = e.attributes.position, Q = e.attributes.normal; let s = 3;
            for (let i = 0; i < A.count; i++) {
              s = s * 16807 % 2147483647; const f = (s / 2147483647) ** 3 * .0034 - .0006;
              A.setXYZ(i, A.getX(i) + Q.getX(i) * f, A.getY(i) + Q.getY(i) * f, A.getZ(i) + Q.getZ(i) * f);
            }
          }
          o.castShadow = o.receiveShadow = true; R.add(o);
          return o;
        };
        const fresh = mk(L.c, 0), old = mk(L.c, 1); g.add(R); this.ropes.push({ ...L, C, len, S, fresh, old, k: 0, path: C.getSpacedPoints(120) });
      }
      const c = document.createElement('canvas'); c.width = 1024; c.height = 794;
      this.plate = { c, t: new THREE.CanvasTexture(c) }; this.plate.t.colorSpace = THREE.SRGBColorSpace;
      this.plate.t.anisotropy = 8;
      const s = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 1.132), this.mine(new THREE.MeshStandardMaterial({ map: this.plate.t, transparent: true, roughness: .6, depthWrite: false })));
      s.position.z = .0035; s.receiveShadow = true; g.add(s);
      const pad = this.pad = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.24), new THREE.MeshBasicMaterial({ visible: false }));
      pad.position.z = .03; g.add(pad); pad.geometry = pad.geometry.toNonIndexed();
      pad.geometry.setIndex([0, 1, 2, 3, 4, 5]); F.learn(pad, UV.rig, null);
      for (let i = 0; i < N; i++) {
        const x = F.P[i * 3], y = F.P[i * 3 + 1];
        if (!LINES.some(L => Math.abs(y - L.y + .01) < .085 && x > -.66 && x < .66)) F.W[i] = 0;
      }      // only where something hangs
    }
    steel() { return this.game.models.Boat.getObjectByName('BlockMain').children.find(o => o.material?.name === 'Steel').material; }
    braid() {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff';
      g.fillRect(0, 0, 64, 64); g.lineWidth = 5;
      for (let i = -64; i < 128; i += 16) {
        g.strokeStyle = 'rgba(0,0,0,.30)'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 32, 64); g.stroke();
        g.strokeStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.moveTo(i + 32, 0); g.lineTo(i, 64); g.stroke();
      }
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      return t;
    }
    /** The names of the lines, burnt into the board. */
    names() {
      const { c, t } = this.plate, g = c.getContext('2d'), L = [tr`Vang`, tr`Cunningham`, tr`Outhaul`];
      g.clearRect(0, 0, 1024, 794); g.fillStyle = 'rgba(38,20,8,.82)'; g.textBaseline = 'alphabetic';
      g.font = '700 46px "Barlow Semi Condensed","Arial Narrow",sans-serif'; g.letterSpacing = '2px';
      LINES.forEach((q, i) => g.fillText(L[i].toUpperCase(), (-.62 + .73) / 1.46 * 1024, (.566 - q.y - .100) / 1.132 * 794));
      t.needsUpdate = true;
    }
    /** What is held in the hand. */
    tools() {
      const T = this.T = new THREE.Group(),
        m = (color, roughness = .8, metalness = 0) => this.mine(new THREE.MeshStandardMaterial({ color, roughness, metalness })),
        wood = m(0xa8743e, .55), steel = m(0xc8ccce, .3, 1), black = m(0x17191a, .5),
        tool = (n, ...p) => {
        const g = this['t_' + n] = new THREE.Group();
        for (const [geo, mat, x = 0, y = 0, z = 0, rx = 0, rz = 0] of p) {
          const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); o.castShadow = true; g.add(o);
        }
        g.visible = false; T.add(g);
      }, B = (w, h, d) => new THREE.BoxGeometry(w, h, d, 1, 1, 1), Y = (a, b, h, n = 20) => new THREE.CylinderGeometry(a, b, h, n);
      tool('sponge', [B(.155, .050, .100), m(0xe8b62c, 1), 0, .025], [B(.155, .014, .100), m(0x2f7a4a, 1), 0, .057]);
      tool('brush', [B(.23, .026, .075), wood, 0, .058], [B(.215, .046, .062), m(0xe9dfc4, 1), 0, .023], [Y(.016, .013, .16, 12), wood, .17, .075, 0, 0, Math.PI / 2 + .25]);
      tool('sheet', [B(.115, .012, .080), m(0x3a3f42, 1), 0, .008], [B(.112, .010, .078), m(0x8d7f68, 1), 0, .018]);
      tool('block', [B(.165, .040, .072), wood, 0, .030], [B(.167, .010, .074), m(0x3a3f42, 1), 0, .006]);
      tool('cloth', [B(.125, .022, .095), m(0xf0ece0, 1), 0, .012], [B(.085, .020, .07), m(0xe4dfd0, 1), .008, .030]);
      tool('machine', [Y(.088, .092, .026, 28), m(0xf2e9d2, 1), 0, .014], [Y(.080, .086, .014, 28), black, 0, .033], [Y(.050, .058, .10, 20), m(0xd0541f, .45), 0, .088], [Y(.036, .044, .24, 18), m(0xd0541f, .45), .13, .135, 0, 0, Math.PI / 2], [Y(.034, .036, .10, 18), black, .29, .135, 0, 0, Math.PI / 2], [Y(.015, .015, .12, 12), black, 0, .10, .09, Math.PI / 2]);
      tool('knife', [B(.090, .0025, .055), steel, .035, .012, 0, 0, .30], [Y(.013, .016, .12, 12), wood, .125, .040, 0, 0, Math.PI / 2 + .30]);
      tool('can', [Y(.026, .026, .150, 22), m(0x1d5a78, .35, .4), .085, .13, 0, 0, -.7], [Y(.010, .012, .022, 12), black, .030, .195, 0, 0, -.7], [Y(.0018, .0018, .11, 6), m(0xd04020, .5), .012, .125, 0, 0, -.1]);
      tool('nozzle', [Y(.010, .020, .17, 16), m(0xc89a3c, .28, 1), 0, 0, 0, Math.PI / 2], [Y(.020, .022, .05, 16), m(0x2d6a3a, .6), 0, 0, .10, Math.PI / 2]);
      tool('end', [new THREE.SphereGeometry(.013, 12, 8), m(0xf2efe4, .8)]);
      const n = 150, g = new THREE.BufferGeometry(), dot = document.createElement('canvas'); dot.width = dot.height = 32;
      const q = dot.getContext('2d'), k = q.createRadialGradient(16, 16, 1, 16, 16, 15);
      k.addColorStop(0, 'rgba(255,255,255,1)'); k.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = k;
      q.fillRect(0, 0, 32, 32);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-50), 3));
      const w = this.drops = new THREE.Points(g, new THREE.PointsMaterial({
        map: new THREE.CanvasTexture(dot), color: 0xdfeef4, size: .024, transparent: true, opacity: .55, depthWrite: false
      }));
      w.frustumCulled = false; w.userData.v = Array.from({ length: n }, () => ({ p: V(0, -50, 0), v: V(), t: 0 }));
      this.T.add(w);
    }
    /** The colours the player has chosen, and the names in the language of now. */
    dress() {
      const k = window.Shop.look(window.Shop.kit(this.game)), a = [k.hull, this.game.view.opt.accent, LANG.now].join();
      if (a === this.seen) return;
      this.seen = a;
      k.hull === undefined ? this.shell.material.color.copy(this.white) : this.shell.material.color.set(k.hull);
      this.stripe.color.set(this.game.view.opt.accent); this.names();
    }
    /** Everything as dirty and worn as the boat is now. */
    settle() {
      this.dress(); const p = this.game.care.p; this.fh.base.set(p.mud, p.film, p.scr, p.dull);
      this.ff.base.set(0, 0, p.edge, p.haze); this.fr.base.set(p.grit, 0, 0, 0);
      for (const F of [this.fh, this.ff, this.fr]) { F.even(); F.wet.fill(0); F.foam.fill(0); F.fx.fill(0); F.tf.needsUpdate = true; }
      const some = (L, v) => L.forEach((c, i) => { const k = clamp(v * L.length * 1.05 - i, 0, 1); c.k = k > .02 ? Math.max(.5, k) : 0; c.full = false; });
      some(this.chips, p.chip); some(this.nicks, p.nick); this.mark();
      BLOCKS.forEach((b, i) => { this.ur.uB.value[i].z = p.block * (.75 + .25 * ((i * 7) % 5) / 4); });
      for (const r of this.ropes) r.k = 0;
      this.lines();
    }
    mark() {
      for (const L of [this.chips, this.nicks]) {
        const n = new Map();
        for (const c of L) { const i = n.get(c.u) || 0; n.set(c.u, i + 1); c.u.uChip.value[i].set(c.p.x, c.p.y, c.p.z, c.r * c.k * (c.full ? -1 : 1)); }
      }
    }
    /** How far each new line has been pulled through. */
    lines() {
      const w = this.game.care.p.rope, q = new THREE.Color(0x8a8068);
      for (const r of this.ropes) {
        const seg = 8 * 6, i = Math.round(r.k * r.S), all = w < Care.WORTH && !r.k;
        r.fresh.geometry.setDrawRange(0, all ? Infinity : i * seg); r.old.geometry.setDrawRange(i * seg, Infinity);
        r.old.visible = !all && i < r.S; r.old.material.color.set(r.c).lerp(q, .15 + .65 * w);
      }
    }
  }

  /* ---------- where one stands ---------- */
  /** ways: from where one looks. az: 0 from the windows, 90 from the back wall, 180 from the shelves, 270 from the door; T: what one looks at; w, h: how much of it, in metres. */
  const HULL_T = [35.30, 2.32, -9.28], STAND = {
    hull: {
      at: PLACES.hangar_hull, el: [6, 58], turn: 180, slide: 1.9,
      wide: [
        { az: -8, el: 27, w: 4.5, h: 1.7 }, { az: 66, el: 27, w: 3.0, h: 1.8, T: [35.9, 2.32, -9.28] }, { az: 172, el: 27, w: 4.5, h: 1.7 },
        { az: 292, el: 27, w: 3.0, h: 1.8, T: [34.6, 2.32, -9.28] }
      ],
      tall: [
        { az: 0, el: 27, w: 2.3, h: 2.0, T: [34.3, 2.32, -9.28] }, { az: 0, el: 27, w: 2.3, h: 2.0, T: [36.3, 2.32, -9.28] },
        { az: 78, el: 27, w: 1.9, h: 2.0, T: [36.4, 2.32, -9.28] }, { az: 180, el: 27, w: 2.3, h: 2.0, T: [36.3, 2.32, -9.28] },
        { az: 180, el: 27, w: 2.3, h: 2.0, T: [34.3, 2.32, -9.28] }, { az: 282, el: 27, w: 1.9, h: 2.0, T: [34.2, 2.32, -9.28] }
      ]
    },
    foil: {
      at: PLACES.hangar_foils, el: [22, 74], turn: 40, slide: .5, wide: [{ az: 180, el: 52, w: 1.80, h: .92, T: [35.58, 2.06, -6.0] }],
      tall: [{ az: 270, el: 44, w: .92, h: 1.12, T: [35.50, 2.06, -5.97] }]
    },
    rig: {
      at: PLACES.hangar_rig, el: [-12, 32], turn: 40, slide: .5, wide: [{ az: 270, el: 3, w: 1.62, h: 1.24, T: [39.80, 2.53, -6.64] }],
      tall: [{ az: 270, el: 3, w: 1.50, h: 1.24, T: [39.80, 2.53, -6.64] }]
    },
    book: {
      at: [39.0, 2.1, -9.48], el: [30, 60], turn: 10, slide: 0, wide: [{ az: 270, el: 48, w: .95, h: .62, T: [39.34, 2.09, -9.48] }],
      tall: [{ az: 270, el: 48, w: .8, h: .62, T: [39.34, 2.09, -9.48] }]
    }
  }, ROOM = { lo: [31.4, 1.5, -12.3], hi: [39.3, 3.74, -6.42] };
  const TABS = [['hull', tr`Hull`], ['foil', tr`Foils`], ['rig', tr`Rigging`], ['book', tr`Logbook#tab`]];

  // O: the outfit in use, S: the scene of the simple menu
  let G, O = null, S = null, on = false, club = false, tab = 'hull', job = null, was = null, steps = [], tip = '', trip = null;
  const cam = { az: 0, el: 0, w: 1, h: 1, T: null, wide: 1, to: null, way: 0, off: [0, 0], free: [1, 1] },
    hand = { p: null, n: null, show: 0, speed: 0 }, F = new Map(), keys = {};
  const field = () => ({ hull: O.fh, foil: O.ff, rig: O.fr })[tab], p = () => G.care.p;

  /* ---------- the work ---------- */
  const TOOL = {
    rinse: 'nozzle', flush: 'nozzle', wash: ['sponge', 'brush'], sand: ['sheet', 'block'], fsand: ['sheet', 'block'],
    polish: ['cloth', 'machine'], fpolish: ['cloth', 'machine'], wax: ['cloth', 'machine'], fill: 'knife', epoxy: 'knife', spray: 'can',
    rope: 'end'
  },
    better = J => !!J.wide && Care.have(G, J.wide), toolOf = J => 'string' === typeof TOOL[J.id] ? TOOL[J.id] : TOOL[J.id][+better(J)];
  /** r: how wide a touch is, in metres; k: how much one pass takes off. */
  const REACH = {
    rinse: [.23, 1.6], wash: [.15, 1.45], sand: [.135, 1.45], polish: [.14, 1.45], wax: [.15, 1.7], fsand: [.060, 1.4], fpolish: [.065, 1.5],
    flush: [.10, 1.5]
  };
  const JOBTEXT = {
    rinse: tr`Rinse off the mud and the salt with fresh water.`, wash: tr`Rub the whole hull with the wet sponge, both sides.`, fill: tr`Tap each chip and press the filler flush.`, sand: tr`Sand wet, in long strokes, until the scratches are gone.`, polish: tr`Rub the paste in until the gelcoat shines.`, wax: tr`Spread a thin coat of wax over the clean hull.`,
    epoxy: tr`Tap each nick in the front edges and fill it.`, fsand: tr`Sand the edges fair, then turn the foils over.`, fpolish: tr`Polish both sides until they are smooth.`, flush: tr`Rinse the salt and grit out of the blocks and lines.`, spray: tr`Tap each block and cleat for one short burst.`, rope: tr`Take the end of each new line and pull it along the old one.`
  }, DONE = {
    rinse: tr`Rinsed`, wash: tr`Washed`, fill: tr`Chips filled`, sand: tr`Wet sanded`, polish: tr`Polished`, wax: tr`Waxed`,
    epoxy: tr`Nicks filled`, fsand: tr`Foils sanded`, fpolish: tr`Foils polished`, flush: tr`Rigging rinsed`, spray: tr`Blocks sprayed`,
    rope: tr`New control lines`
  };
  const WAIT = {
    dirty: tr`Wash the hull first`, chip: tr`Fill the chips first`, scr: tr`Sand the hull first`, dull: tr`Polish the hull first`,
    nick: tr`Fill the nicks first`, edge: tr`Sand the foils first`, grit: tr`Rinse the rigging first`, done: tr`Done`,
    none: tr`None left. The shop has more.`
  };
  const jobs = () => Care.JOBS.filter(J => J.at === tab), next = () => jobs().find(J => J.id !== 'rinse' && J.id !== 'wax' && !Care.bar(G, J)) || null;
  /** The next thing to do that only wants something from the shop. */
  const want = () => jobs().find(J => J.id !== 'rinse' && J.id !== 'wax' && Care.bar(G, J) === 'none') || null;
  /** Takes up a tool. */
  function begin(id) {
    if (job?.J.id === id) return;
    drop(); const J = Care.JOB[id], b = Care.bar(G, J);
    if (b) { tip = WAIT[b]; draw(); if (b === 'none') $('hbuy').classList.add('hot'); return false; }
    tip = '';
    job = { J, begun: false, soap: J.id !== 'wash' || Care.left(G, 'soap') > 0, from: { ...p() }, done: 0, end: 0, tool: toolOf(J), still: 0 };
    const f = field();
    if (J.spots)
      job.spots = id === 'spray' ? BLOCKS.map((c, i) => ({ i, k: O.ur.uB.value[i].z })) : (id === 'fill' ? O.chips : O.nicks).filter(c => c.k && !c.full);
    else if (id !== 'rope') {
      const ch = J.does.map(k => CHAN[k]), M = job.M = new Float32Array(N); let s = 0;
      for (let i = 0; i < N; i++) if (f.W[i]) { M[i] = ch.length ? Math.max(...ch.map(c => f.mask[i * 4 + c])) / 255 : 1; s += M[i] * f.W[i]; }
      job.sum = s || 1; job.f = f;
    }
    for (const u of [O.uh, ...O.uf, O.ur]) u.uTodo.value = 0; draw(); return true;
  }
  /** The first touch: now a dose is used up. */
  function touch() {
    if (job.begun) return true;
    const J = job.J;
    if (J.uses && job.soap && !Care.take(G, J.uses)) return false;
    job.begun = true; was ||= Care.score(G); draw();
    return true;
  }
  const share = () => {
    if (job.spots) return job.spots.length ? job.hit / job.spots.length || 0 : 1;
    if (job.J.id === 'rope') return O.ropes.reduce((s, r) => s + r.k, 0) / O.ropes.length;
    let s = 0; const { M, f } = job;
    for (let i = 0; i < N; i++) s += M[i] * f.W[i];
    return 1 - s / job.sum;
  };
  /** What the map says goes onto the boat, and into its numbers. */
  function count() {
    if (!job?.begun) return;
    const { J, M, f } = job; job.done = share();
    if (M && J.id !== 'wax') {
      const L = J.does.map(k => [CHAN[k], J.id === 'wash' && k === 'film' && !job.soap ? Math.min(1, Care.FILM / Math.max(job.from.film, .01)) : 0]);
      for (let i = 0; i < N; i++) if (f.W[i]) for (const [c, lo] of L) f.mask[i * 4 + c] = Math.min(f.mask[i * 4 + c], 255 * (lo + (1 - lo) * M[i]));
      f.t.needsUpdate = true;
    }
    Care.work(G, J, job.done, job.from, job.soap); if (!job.end && job.done > (M ? .94 : .995)) finish();
  }
  function finish() { job.end = 1e-3; job.rest = job.M && job.M.slice(); chime(); }
  /** The last bits go by themselves, then the tool is put down. */
  function ending(dt) {
    job.end += dt / (RM ? .05 : .7); const k = Math.max(0, 1 - job.end);
    if (job.M) for (let i = 0; i < N; i++) job.M[i] = Math.min(job.M[i], job.rest[i] * k);
    count();
    if (job.end < 1) return;
    const { J } = job, f = field(); Care.work(G, J, 1, job.from, job.soap);
    if (job.M) {
      const v = f.base, q = p();
      tab === 'hull' ? v.set(q.mud, q.film, q.scr, q.dull) : tab === 'foil' ? v.set(0, 0, q.edge, q.haze) : v.set(q.grit, 0, 0, 0);
      f.even();
    }
    if (J.id === 'sand') for (const c of O.chips) c.full && (c.k = 0, c.full = false);
    if (J.id === 'fsand') for (const c of O.nicks) c.full && (c.k = 0, c.full = false);
    O.mark();
    if (J.id === 'rope') { for (const r of O.ropes) r.k = 0; O.lines(); }
    steps.push(J.id); job = null; const n = next(), o = n ? null : want();
    tip = `${DONE[J.id]}. ${n ? tr`Next: ${n.name}` : o ? tr`Next: ${o.name}. The shop sells what you need.` : tab === 'hull' && !Care.bar(G, Care.JOB.wax) ? tr`A coat of wax keeps her clean for longer.` : ({ hull: tr`The hull is in order.`, foil: tr`The foils are in order.`, rig: tr`The rigging is in order.` })[tab]}`;
    Care.fit(G); draw();
    if (o) $('hbuy').classList.add('hot');
  }
  /** Puts the tool down. What has been done so far counts. */
  function drop() {
    if (!job) return;
    const { J, begun, done, end } = job;
    if (begun) { count(); if (job && (done > .15 || end) && !steps.includes(J.id)) steps.push(J.id); }
    job = null;
    for (const u of [O.uh, ...O.uf, O.ur]) u.uTodo.value = 0;
  }
  /** One stroke from the last place to this one. */
  function rub(m, at, dt, least = 0) {
    if (!touch()) return;
    const J = job.J, [r0, k] = REACH[J.id], r = r0 * (better(J) ? 1.6 : 1), uv = m.userData.uv,
      from = hand.was && hand.on === m && hand.was.distanceTo(at) < .5 ? hand.was : at, d = from.distanceTo(at),
      n = Math.max(1, Math.ceil(d / (r * .35))), M = job.M, f = job.f, q = V(),
      pour = J.id === 'rinse' || J.id === 'flush' || job.tool === 'machine',
      a = 1 - Math.exp(-k * (Math.max(d, least * r) / n / r + (pour ? dt / n * 3.2 : 0)));
    for (let i = 1; i <= n; i++) {
      q.lerpVectors(from, at, i / n);
      f.dab(uv(q), r, (c, w) => {
        M[c] *= 1 - a * w;
        if (/rinse|wash|sand|flush/.test(J.id)) f.wet[c] = Math.max(f.wet[c], w);
        if (J.id === 'wash' && job.soap) f.foam[c] = Math.max(f.foam[c], .92 * w * Math.min(1, 1.6 * (1 - M[c])));
        if (J.id === 'rinse') f.foam[c] *= 1 - w;
      });
    }
    hand.was = at.clone(); hand.on = m; job.stale = 1; hand.speed += (d / Math.max(dt, .008) - hand.speed) * .35;
  }
  /** One tap on a chip, a nick or a block. */
  function tap(m, at) {
    let best = null, bd = tab === 'rig' ? .10 : .13;
    for (const s of job.spots) {
      if (s.hit) continue;
      const q = tab === 'rig' ? V(...BLOCKS[s.i], at.z) : s.p, d = tab !== 'rig' && s.m !== m ? 9 : q.distanceTo(at);
      if (d < bd) { bd = d; best = s; }
    }
    if (!best || !touch()) return !!best;
    best.hit = 1; job.hit = (job.hit || 0) + 1; hand.press = .5;
    if (tab === 'rig') { best.go = 1; burst(at); } else { best.full = true; O.mark(); }
    click(); count();
    if (job) progress();
    return true;
  }
  /** The end of a new line follows the finger along the old one. */
  function pull(at) {
    const r = job.r;
    if (!r) return;
    let k = r.k; const n = r.path.length - 1;
    for (let i = Math.round(r.k * n); i <= Math.min(n, Math.round(r.k * n) + 7); i++)
      if (Math.hypot(r.path[i].x - at.x, r.path[i].y - at.y) < .085) k = Math.max(k, i / n);
    if (k > r.k) { hand.speed = 1.2; r.k = k > .985 ? 1 : k; O.lines(); job.stale = 1; if (r.k === 1) { job.r = null; click(); } }
  }
  const hold = at => {
    let b = null, d = .13;
    for (const r of O.ropes) {
      if (r.k >= 1) continue;
      const q = r.path[Math.round(r.k * 120)], e = Math.hypot(q.x - at.x, q.y - at.y);
      if (e < d) { d = e; b = r; }
    }
    if (b && !touch()) return false;
    job.r = b;
    return !!b;
  };
  /** With the space bar the hands work by themselves: always at the nearest place that is not done. */
  function auto(dt) {
    if (!job || job.end) return;
    hand.hold = .2;
    if (job.spots) {
      if ((job.next = (job.next || 0) - dt) > 0) return;
      job.next = .45; const s = job.spots.find(s => !s.hit);
      if (!s) return;
      const m = tab === 'rig' ? O.pad : s.m, q = tab === 'rig' ? V(BLOCKS[s.i][0], BLOCKS[s.i][1], 0) : s.p.clone();
      show(m, q); tap(m, q);
      return;
    }
    if (job.J.id === 'rope') {
      const r = O.ropes.find(r => r.k < 1);
      if (!r || !touch()) return;
      r.k = Math.min(1, r.k + dt * .28); O.lines(); job.stale = 1; show(O.pad, r.path[Math.round(r.k * 120)].clone());
      return;
    }
    const { M, f } = job; let go = dt * 1.7;
    for (let g = 0; g < 14 && go > 0; g++) {
      let b = -1, d = 1e9; const c = hand.was || (job.a0 ??= f.at(f.W.findIndex(w => w > 0)));
      for (let i = 0; i < N; i++)
        if (f.W[i] && M[i] > .30) {
          const j = i * 3, e = (f.P[j] - c.x) ** 2 + (f.P[j + 1] - c.y) ** 2 + (f.P[j + 2] - c.z) ** 2 + (f.of[i] !== (hand.part ?? f.of[i]) ? 9 : 0);
          if (e < d) { d = e; b = i; }
        }
      if (b < 0) { finish(); return; }
      const at = f.at(b), m = f.parts[f.of[b]]; hand.part = f.of[b]; go -= Math.max(.07, Math.sqrt(d));
      if (g === 0 || go <= 0) show(m, at);
      rub(m, at, dt / 6, .9);
    }
    if (job.other && !hand.wait) { hand.wait = 1; setTimeout(() => { hand.wait = 0; }, 1500); tab === 'foil' ? flip() : turn(1); job.other = false; }
  }

  /* ---------- hands ---------- */
  const eye = () => club ? window.Marina.S.cam : S.eye;
  /** What lies under this point of the screen: the mesh, the place in its own space, and which way it faces. */
  function under(x, y) {
    const r = O.ray ??= new THREE.Raycaster(); r.layers.enable(1);
    r.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), eye());
    const L = tab === 'hull' ? [O.shell] : tab === 'foil' ? O.ff.parts : tab === 'rig' ? [O.pad] : [], h = r.intersectObjects(L, false)[0];
    if (!h) return null;
    return { m: h.object, p: h.object.worldToLocal(h.point.clone()), n: h.face.normal.clone().transformDirection(h.object.matrixWorld), w: h.point };
  }
  /** Puts the tool where the hand is. */
  function show(m, at, n) {
    const f = m.userData.field;
    if (!n) {
      const c = f.cell(m.userData.uv(at)); n = c >= 0 && f.W[c] ? V().fromArray(f.Q, c * 3) : V(0, 1, 0);
      if (m === O.pad) n = V(0, 0, 1);
      n.transformDirection(m.matrixWorld);
    }
    const w = m.localToWorld(at.clone());
    if (hand.p) { const d = w.clone().sub(hand.p); if (d.length() > .004) hand.d = (hand.d || d.clone()).lerp(d.normalize(), .3); }
    hand.p = w; hand.n = n; hand.show = .25;
  }
  function hands() {
    const v = $('hview'), wide = () => {
      const [a, b] = [...F.values()];
      return [Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    let gap = null;
    v.addEventListener('pointerdown', e => {
      if (!on || e.button) return;
      v.setPointerCapture(e.pointerId); F.set(e.pointerId, [e.clientX, e.clientY]);
      if (F.size > 1) { hand.id = null; hand.was = null; gap = wide(); return; }
      hand.id = null; hand.was = null; const h = job && !job.end && under(e.clientX, e.clientY);
      if (!h) return;
      show(h.m, h.p, h.n);
      if (job.spots) {
        if (tap(h.m, h.p)) hand.id = e.pointerId;
      } else if (job.J.id === 'rope') { if (hold(h.p)) hand.id = e.pointerId; } else { hand.id = e.pointerId; hand.mv = [e.clientX, e.clientY]; hand.down = h; }
    });
    v.addEventListener('pointermove', e => {
      if (!on) return;
      const f = F.get(e.pointerId);
      if (!f) {
        if (e.pointerType === 'mouse' && job) {
          const h = under(e.clientX, e.clientY);
          if (h) show(h.m, h.p, h.n);
          v.style.cursor = h ? 'none' : ''; hand.hover = !!h;
        } else { v.style.cursor = ''; }
        return;
      }
      const dx = e.clientX - f[0], dy = e.clientY - f[1]; F.set(e.pointerId, [e.clientX, e.clientY]);
      if (F.size > 1) { const w = wide(); if (gap) { cam.wide = clamp(cam.wide * gap[0] / w[0], .35, 1.5); slide(-(w[1] - gap[1])); } gap = w; return; }
      if (hand.id === e.pointerId) {
        const h = under(e.clientX, e.clientY);
        if (h) {
          show(h.m, h.p, h.n); hand.down = h;
          if (job && !job.end) job.J.id === 'rope' ? pull(h.p) : job.spots || rub(h.m, h.p, .016);
        } else hand.was = null;
        return;
      }
      const Q = STAND[tab]; cam.to = null; cam.az -= dx * .32; cam.el = clamp(cam.el + dy * .22, ...Q.el);
      if (Q.turn < 180) { const a = view().az; cam.az = clamp(cam.az, a - Q.turn, a + Q.turn); }
    });
    const up = e => {
      F.delete(e.pointerId); gap = null;
      if (hand.id === e.pointerId) { hand.id = null; hand.was = null; hand.down = null; if (job) job.r = null; }
    };
    v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up);
    v.addEventListener('contextmenu', e => e.preventDefault());
    v.addEventListener('wheel', e => { e.preventDefault(); cam.wide = clamp(cam.wide * Math.exp(e.deltaY * .0012), .35, 1.5); }, { passive: false });
    $('hback').onclick = () => close(); $('hleft').onclick = () => turn(-1); $('hright').onclick = () => turn(1);
    $('hbuy').onclick = () => { drop(); window.Shop.open(G, 'care'); };
    $('hflip').onclick = () => flip();
    $('htabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) go(b.dataset.tab); };
    $('htabs').addEventListener('keydown', e => {
      const B = [...$('htabs').children], i = B.indexOf(e.target), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: B.length - 1 }[e.key];
      if (i < 0 || n === undefined) return;
      e.preventDefault(); e.stopPropagation(); const t = B[(n + B.length) % B.length].dataset.tab; go(t);
      $('ht-' + t).focus();
    });
    $('hjobs').onclick = e => {
      const b = e.target.closest('[data-job]');
      if (!b) return;
      if (job?.J.id === b.dataset.job) { drop(); tip = ''; draw(); return; }
      begin(b.dataset.job);
    };
    addEventListener('keyup', e => { delete keys[e.code]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
  }
  const list = () => {
    const Q = STAND[tab];
    return innerWidth / innerHeight < .9 ? Q.tall : Q.wide;
  }, view = () => { const L = list(); return L[(cam.way % L.length + L.length) % L.length]; };
  /** Goes to where one sees the next side. */
  function turn(d) { cam.way += d; look(d); draw(); }
  function look(d = 0) {
    const q = view(), T = V(...(q.T || HULL_T)); let az = q.az;
    if (cam.T) { az += Math.round((cam.az - az) / 360) * 360; if (d && (az - cam.az) * d < -1) az += 360 * d; }
    cam.to = { az, el: q.el, T }; cam.w = q.w; cam.h = q.h; cam.wide = 1; hand.was = null;
  }
  function slide(px) {
    const a = cam.az * D, s = STAND[tab].slide, k = cam.w * cam.wide / innerWidth; cam.to = null;
    const x = px * k * Math.cos(a), z = -px * k * Math.sin(a), c = STAND[tab].at;
    cam.T.x = clamp(cam.T.x + x, c[0] - s, c[0] + s);
    if (tab === 'rig') cam.T.z = clamp(cam.T.z + z, c[2] - s, c[2] + s);
  }
  /** The foils lie on one side; the other one is underneath. */
  function flip() { hand.was = null; O.turned = !O.turned; O.spin = 1; draw(); }

  /* ---------- the camera ---------- */
  function aim(dt, C) {
    const k = RM || cam.jump ? 1 : 1 - Math.exp(-dt * 4.6), Q = view(); cam.jump = false;
    if (cam.to) { cam.T ||= cam.to.T.clone(); cam.T.lerp(cam.to.T, k); cam.az += (cam.to.az - cam.az) * k; cam.el += (cam.to.el - cam.el) * k; }
    const s = cam.sw ??= [cam.w * cam.wide, cam.h * cam.wide]; s[0] += (cam.w * cam.wide - s[0]) * k;
    s[1] += (cam.h * cam.wide - s[1]) * k;
    const W = innerWidth, H = innerHeight, P = (tab === 'book' ? $('hbook') : $('hpanel')).getBoundingClientRect(),
      top = $('hhead').getBoundingClientRect().bottom, side = P.width < W * .7, low = side ? H - Math.min(96, H * .2) : P.top - 92,
      free = tab === 'book' ? [1, 1] : [side ? P.left / W : 1, (low - top) / H],
      // above the panel, or beside it, and above the line that says what to do
      off = tab === 'book' ? [0, 0] : [side ? (W - P.left) / 2 : 0, (H - low - top) / 2];
    for (const i of [0, 1]) { cam.free[i] += (free[i] - cam.free[i]) * k; cam.off[i] += (off[i] - cam.off[i]) * k; }
    const h = Math.max(s[1] / cam.free[1], s[0] / cam.free[0] * H / W), a = cam.az * D, e = cam.el * D,
      q = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
    let d = h / 2 / Math.tan(20 * D);
    for (let i = 0; i < 3; i++)
      if (Math.abs(q[i]) > 1e-3) { const l = ((q[i] > 0 ? ROOM.hi : ROOM.lo)[i] - cam.T.getComponent(i)) / q[i]; if (l > .3) d = Math.min(d, l); }
    C.up.set(0, 1, 0);
    const pos = V(cam.T.x + q[0] * d, cam.T.y + q[1] * d, cam.T.z + q[2] * d), fov = clamp(2 * Math.atan(h / 2 / d) / D, 12, 74);
    return { pos, T: cam.T, fov, off: cam.off };
  }
  const m4 = () => new THREE.Matrix4();
  /** In the club: the camera of the walker goes to the bench and back. */
  function steer(dt) {
    const C = window.Marina.S.cam, W = innerWidth, H = innerHeight;
    if (!trip) return;
    if (trip.way > 0 || !trip.last) trip.last = aim(dt, C);
    const { pos, T, fov, off } = trip.last; trip.k = clamp(trip.k + trip.way * dt / .9, 0, 1);
    const k = trip.k * trip.k * (3 - 2 * trip.k), q = new THREE.Quaternion().setFromRotationMatrix(m4().lookAt(pos, T, V(0, 1, 0)));
    C.position.lerpVectors(trip.pos, pos, k); C.quaternion.slerpQuaternions(trip.q, q, k);
    C.fov = trip.fov + (fov - trip.fov) * k; C.aspect = W / H;
    k ? C.setViewOffset(W, H, off[0] * k, off[1] * k, W, H) : C.clearViewOffset(); C.updateProjectionMatrix();
    C.updateMatrixWorld();
    if (trip.way < 0 && trip.k <= 0) { C.clearViewOffset(); C.rotation.order = 'YXZ'; C.fov = trip.fov; C.updateProjectionMatrix(); trip = null; }
  }

  /* ---------- one frame ---------- */
  const flat = (o, k, y) => { o.rotation.x = Math.PI * k; o.position.y = y + Math.sin(Math.PI * k) * .16; };
  function tick(dt) {
    const f = tab === 'book' ? null : field();
    if (keys.Space) auto(dt); else hand.part = undefined;
    if (hand.id !== null && hand.id !== undefined && hand.down && job && !job.end && job.M && (/rinse|flush/.test(job.J.id) || job.tool === 'machine'))
      rub(hand.down.m, hand.down.p, dt);      // water keeps running, the machine keeps turning
    hand.speed *= Math.exp(-dt * 7);
    if (job?.stale) { job.stale = 0; count(); if (job) progress(); }
    if (job?.end) ending(dt); else if (job?.begun && job.done > .5) nudge(dt);
    if (job?.spots && tab === 'rig') for (const s of job.spots) if (s.go) { const v = O.ur.uB.value[s.i]; v.z *= Math.exp(-dt * 5); }
    if (f) {
      let any = 0;
      const M = job?.f === f ? job.M : null, id = job?.J.id, paste = M && /sand|polish|wax/.test(id) ? 1 : 0, glow = M && job.begun && job.done > .55;
      const dry = Math.exp(-dt / 14), fade = Math.exp(-dt / (id === 'wash' ? 60 : .9));
      for (let i = 0; i < N; i++) {
        if (!f.W[i]) continue;
        const w = f.wet[i] *= dry, o = f.foam[i] *= fade, a = f.fx, j = i * 4;
        if (w > .02 || o > .02 || M || a[j + 1] || a[j] || a[j + 2]) {
          any = 1; a[j] = o * 255; a[j + 1] = w > .02 ? w * 255 : 0;
          a[j + 2] = paste ? 255 * Math.min(1, 3.4 * M[i] * (1 - M[i])) : 0; a[j + 3] = glow && M[i] > .3 ? 255 : 0;
        }
      }
      if (any) f.tf.needsUpdate = true;
      f.foam.any = any;
    }
    const g = job && job.done > .55 && !job.end ? .10 + .07 * Math.sin(performance.now() / 260) : 0;
    for (const u of [O.uh, ...O.uf]) u.uTodo.value += (g - u.uTodo.value) * .15;
    if (O.spin !== undefined) {
      const to = +!!O.turned; O.fk = (O.fk ?? 0) + clamp(to - (O.fk ?? 0), -dt * 2.4, dt * 2.4);
      if (RM) O.fk = to;
      for (const o of O.F.children) flat(o, O.fk, o.userData.y);
    }
    tools(dt); noise(dt);
  }
  /** When this side is done, says that there is another one. */
  function nudge(dt) {
    if ((job.look = (job.look || 0) + dt) < .6 || !job.M) return;
    job.look = 0; const C = eye().getWorldPosition(V()), { M, f } = job, a = V(), n = V(); let here = 0, there = 0;
    for (let i = 0; i < N; i += 3)
      if (f.W[i] && M[i] > .3) {
        const m = f.parts[f.of[i]]; f.at(i, a); m.localToWorld(a); n.fromArray(f.Q, i * 3).transformDirection(m.matrixWorld);
        n.dot(a.sub(C)) < 0 ? here += f.W[i] : there += f.W[i];
      }
    const t = there > here * 3;
    if (t !== job.other) { job.other = t; say(); $(tab === 'foil' ? 'hflip' : 'hright').classList.toggle('hot', t); }
  }
  function tools(dt) {
    hand.show = Math.max(0, hand.show - (hand.hover || hand.id !== null && hand.id !== undefined ? 0 : dt));
    const n = job && !job.end && hand.show > 0 && hand.p ? job.tool : null;
    for (const o of O.T.children) if (o !== O.drops) o.visible = o === O['t_' + n];
    const o = n && O['t_' + n], C = eye(); let pour = false;
    if (o) {
      if (n === 'nozzle') {
        const e = C.getWorldPosition(V()), q = C.getWorldQuaternion(new THREE.Quaternion()), R = V(1, 0, 0).applyQuaternion(q),
          U = V(0, 1, 0).applyQuaternion(q), l = e.distanceTo(hand.p);
        o.position.copy(hand.p).lerp(e, .52).addScaledVector(R, l * .13).addScaledVector(U, -l * .10);
        o.lookAt(hand.p.clone().multiplyScalar(-1).add(o.position.clone().multiplyScalar(2)));
        pour = hand.id !== null && hand.id !== undefined || hand.hold > 0;
      }
      else {
        const d = (hand.d || V(1, 0, 0)).clone().addScaledVector(hand.n, -(hand.d || V(1, 0, 0)).dot(hand.n));
        if (d.lengthSq() < 1e-4) d.set(1, 0, 0).addScaledVector(hand.n, -hand.n.x);
        d.normalize();
        const z = V().crossVectors(d, hand.n).normalize(), q = new THREE.Quaternion().setFromRotationMatrix(m4().makeBasis(d, hand.n, z));
        hand.press = Math.max(0, (hand.press || 0) - dt);
        o.quaternion.slerp(q, hand.still ? 1 : 1 - Math.exp(-dt * (n === 'machine' ? 5 : 9)));
        o.position.copy(hand.p).addScaledVector(hand.n, n === 'end'
          ? .012
          : .003 + .05 * (hand.id === null || hand.id === undefined ? hand.hold > 0 ? 0 : .5 : 0));
        if (n === 'machine') { o.children[0].rotation.y += dt * 30; }
      }
    } hand.hold = Math.max(0, (hand.hold || 0) - dt); hand.pour = pour; const L = O.drops.userData.v, A = O.drops.geometry.attributes.position; let some = false;
    for (let i = 0; i < L.length; i++) {
      const q = L[i]; q.t -= dt;
      if (q.t <= 0) {
        if (pour) {
          const a = o.position, b = hand.p, w = V(Math.random() - .5, Math.random() - .5, Math.random() - .5);
          if (i % 3) {
            q.p.copy(a); q.v.copy(b).sub(a).addScaledVector(w, .16).multiplyScalar(5.2); q.t = .19 * (.6 + .4 * Math.random());
          } else { q.p.copy(b); q.v.copy(hand.n).multiplyScalar(.5 + Math.random() * .7).addScaledVector(w, 1.5); q.t = .16 + Math.random() * .22; }
        } else { q.p.y = -50; q.v.set(0, 0, 0); }
      }
      if (q.p.y > -40) { some = true; q.v.y -= 6 * dt; q.p.addScaledVector(q.v, dt); }
      A.setXYZ(i, q.p.x, q.p.y, q.p.z);
    }
    O.drops.visible = some; A.needsUpdate = true;
  }
  /** A short puff of spray. */
  function burst(at) {
    const w = O.pad.localToWorld(at.clone()), L = O.drops.userData.v;
    for (let i = 0; i < 45; i++) {
      const q = L[i]; q.p.copy(w); q.v.set(-.5 - Math.random() * .5, (Math.random() - .5) * 1.0, (Math.random() - .5) * 1.0);
      q.t = .15 + Math.random() * .25;
    }
  }

  /* ---------- sounds: only when the player has sound on ---------- */
  let hiss = null;
  function noise(dt) {
    const A = G.sound.on && G.sound.ac;
    if (!A) { if (hiss) hiss.g.gain.value = 0; return; }
    if (!hiss) {
      const b = A.createBuffer(1, A.sampleRate * 2, A.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = b; s.loop = true;
      f.type = 'bandpass'; g.gain.value = 0; s.connect(f).connect(g).connect(G.sound.bus.shore); s.start();
      hiss = { f, g };
    }
    const id = job?.J.id, rubbing = Math.min(1, hand.speed / 1.6),
      [fr, q, v] = hand.pour
        ? [2600, .4, .05]
        : job?.tool === 'machine' && (hand.id || hand.hold > 0)
          ? [310, 5, .16]
          : id === 'rope' ? [900, 1.5, .05 * rubbing] : /sand/.test(id) ? [3400, 1.1, .07 * rubbing] : [1300, .8, .06 * rubbing];
    hiss.f.frequency.value = fr; hiss.f.Q.value = q;
    hiss.g.gain.value += ((on && job ? v : 0) - hiss.g.gain.value) * Math.min(1, dt * 14);
  }
  const tone = (f, g, len, at = 0) => G.sound.tone('shore', f, g, len, { at, rise: .005 });
  const chime = () => { tone(784, .06, .5); tone(1175, .05, .8, .11); }, click = () => tone(1500, .035, .09);

  /* ---------- what is written ---------- */
  const NEED = n => n > .55 ? tr`Badly needed` : n > .2 ? tr`Needed` : tr`A little`;
  const ICON = {
    soap: '<path d="M8 10h8v11H8zM10 10V7h4v3M10 7V4h6M8 14h8M8 18h8"/>',
    hose: '<path d="M4 17h7a4 4 0 0 0 0-8H7M4 9h3M14 7l6-3M15 10h6M14 13l6 3"/>',
    sponge: '<path d="M4 10h16v7H4zM4 13h16"/><circle cx="8" cy="6" r="1.6"/><circle cx="13" cy="5" r="2"/><circle cx="17.5" cy="7" r="1.2"/>',
    brush: '<path d="M3 9h12v4H3zM15 11l6-3M5 13v5M8 13v5M11 13v5M14 13v4"/>', gelcoat: '<path d="M8 4h8l1 5H7zM8 9v11h8V9M8 14h8"/>',
    epoxy: '<path d="M5 8h5v12H5zM14 8h5v12h-5zM6.5 8V5h2v3M15.5 8V5h2v3"/>',
    paper: '<path d="M4 7l11-3 5 3-11 3zM4 7v8l5 3v-8M9 18l11-3V7"/><path d="M12 12h.01M15 11h.01M14 14h.01M17 12.500h.01"/>',
    block: '<path d="M4 9h16v6H4zM4 18h16"/>',
    polish: '<circle cx="9" cy="14" r="6"/><path d="M17 3v5M14.5 5.500h5M20 11v3M18.5 12.500h3"/>',
    machine: '<path d="M3 18h11M4 18v-3h9v3M6 15v-4h5v4M11 12h9v-3h-9"/>',
    wax: '<ellipse cx="12" cy="8" rx="8" ry="3"/><path d="M4 8v7c0 1.7 3.6 3 8 3s8-1.3 8-3V8"/>',
    spray: '<path d="M8 10h6v11H8zM9 10V7h4v3M15 6h.01M17.5 4.500h.01M17.5 7.500h.01M20 3h.01M20 6h.01M20 9h.01"/>',
    rope: '<path d="M5 9a7 4 0 1 1 14 0 7 4 0 1 1-14 0M5 9v3a7 4 0 0 0 14 0V9M5 12v3a7 4 0 0 0 14 0v-3M12 19v3"/>'
  };
  const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id] || ''}</svg>`,
    meter = (A, n) => `<li class="${Care.grade(n)}"><span>${A.name}</span><b>${n}</b><i style="--v:${n}%"></i><small>${Care.word(n)}</small></li>`;
  const shown = { hull: [0, 1], foil: [2], rig: [3] };
  function go(t) { if (tab !== t) { drop(); tip = ''; tab = t; cam.way = 0; } look(); draw(); hand.show = 0; hand.p = null; }
  function draw() {
    if (!on) return;
    const s = Care.score(G), sl = Care.slower(G), W = $('bench'); W.dataset.tab = tab;
    TABS.forEach(([id]) => {
      const b = $('ht-' + id), y = id === tab; b.setAttribute('aria-selected', y); b.tabIndex = y ? 0 : -1;
      b.classList.toggle('low', id !== 'book' && shown[id].some(i => s[i] < 70));
    });
    $('hbook').hidden = tab !== 'book'; $('hpanel').hidden = tab === 'book';
    for (const id of ['hleft', 'hright', 'hflip']) $(id).hidden = true;
    if (tab === 'book') return book();
    $('hmeter').innerHTML = shown[tab].map(i => meter(Care.ASPECTS[i], s[i])).join('');
    $('hslow').textContent = sl < .75 ? tr`She sails as fast as a new boat.` : tr`Worn and dirty as she is, the boat is about ${Math.round(sl)}% slower.`;
    const rec = next(), foc = document.activeElement?.dataset?.job;
    $('hjobs').innerHTML = jobs().map(J => {
      const b = Care.bar(G, J), act = job?.J === J, n = J.uses ? Care.left(G, J.uses) : 0,
        txt = act
          ? tr`At work`
          : b ? WAIT[b] : J.id === 'wash' && !n ? tr`Without soap some film stays` : J.id === 'wax' ? tr`Keeps dirt off` : NEED(Care.need(G, J)),
        t = J.wide && Care.have(G, J.wide) ? J.wide : J.uses === 'soap' ? 'sponge' : J.uses || J.tool;
      return `<button data-job="${J.id}" aria-pressed="${act}" class="${b ? 'off ' + b : ''}${J === rec && !job ? ' rec' : ''}">${icon(t)}<b>${J.name}</b><small>${txt}</small>${J.uses ? `<em aria-label="${tr`${n} left`}">×${n}</em>` : ''}</button>`;
    }).join('');
    if (foc) $('hjobs').querySelector(`[data-job="${foc}"]`)?.focus({ preventScroll: true });
    $('hflip').hidden = tab !== 'foil'; $('hflip').setAttribute('aria-pressed', !!O.turned);
    $('hflip').classList.remove('hot'); $('hright').classList.remove('hot'); const L = list().length > 1;
    $('hleft').hidden = $('hright').hidden = !L; progress(); say();
  }
  function say() {
    const e = $('htell'),
      t = job
        ? job.other && !job.end
          ? tab === 'foil' ? tr`This side is done. Turn the foils over.` : tr`This side is done. Turn to the other side.`
          : JOBTEXT[job.J.id]
        : tip || (next() ? tr`Next: ${next().name}` : want() ? tr`Next: ${want().name}. The shop sells what you need.` : '');
    if (e.firstElementChild.textContent !== t) e.firstElementChild.textContent = t;
    e.hidden = !t || tab === 'book'; $('hbar').hidden = !job;
  }
  function progress() {
    if (!job) return;
    const v = job.end ? 100 : Math.min(99, Math.round(job.done / (job.M ? .94 : 1) * 100));
    $('hbar').style.setProperty('--v', v + '%'); $('hbar').setAttribute('aria-valuenow', v);
    const s = Care.score(G), L = $('hmeter').children;
    shown[tab].forEach((i, k) => {
      const e = L[k];
      if (!e) return;
      e.className = Care.grade(s[i]); e.children[1].textContent = s[i];
      e.children[2].style.setProperty('--v', s[i] + '%'); e.children[3].textContent = Care.word(s[i]);
    });
  }

  /* ---------- the book ---------- */
  const day = (d, o = { day: 'numeric', month: 'short', year: 'numeric' }) => new Date(d).toLocaleDateString(LANG.now === 'sk' ? 'sk-SK' : 'en-GB', o),
    hours = s => {
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
    return h ? tr`${h} h ${m} min` : tr`${m} min`;
  };
  const place = id => { try { return window.Places.ALL?.find(q => q.id === id)?.name || ''; } catch (e) { return ''; } };
  /** One line of the history in words: what was done, and what it changed. */
  function entry(e, g = G) {
    G = g;
    const at = e.p && place(e.p),
      txt = e.k === 'new'
        ? e.h ? tr`The book was opened. She had sailed ${hours(e.h)} by then.` : tr`The book was opened with a new boat.`
        : e.k === 'care'
          ? (e.s || []).map(s => DONE[s]).join(', ')
          : e.k === 'ground' ? tr`Touched the bottom with the daggerboard` : e.k === 'boat' ? tr`Hit another boat` : tr`Hit something hard`;
    const ch = e.a && e.b ? Care.ASPECTS.map((A, i) => e.b[i] - e.a[i] ? `${A.name} ${e.a[i]} → ${e.b[i]}` : '').filter(Boolean) : [];
    return { day: day(e.d), txt: txt + (at ? ` (${at})` : ''), ch };
  }
  const totals = (g = G) => {
    G = g; const w = Care.last(G, 'wash', 'rinse'), any = [...G.care.log].reverse().find(e => e.k === 'care');
    return [
      [tr`Hours sailed`, hours(Care.seconds(G))],
      [
        tr`Distance sailed`,
        tr`${((G.trip?.m || 0) / 1852).toLocaleString(LANG.now === 'sk' ? 'sk-SK' : 'en-GB', { maximumFractionDigits: 1 })} nautical miles`
      ],
      [tr`Races`, String(Care.races(G))], [tr`Last cleaning`, w ? day(w.d) : tr`never`],
      [tr`Last work`, any ? day(any.d) : tr`none yet`]
    ];
  };
  function book() {
    const s = Care.score(G), sl = Care.slower(G), q = G.profile, L = [...G.care.log].reverse();
    $('hbook').innerHTML = `<div class="sheet"><h3>${tr`Logbook`}</h3><p class="whose">${q.nat ? q.nat + ' ' : ''}${G.view.opt.number}${q.name ? ' · ' : ''}<span></span></p><dl>${totals().map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><h4>${tr`Condition today`}</h4><ul class="hmeter">${Care.ASPECTS.map((A, i) => meter(A, s[i])).join('')}</ul><p class="slow">${sl < .75 ? tr`She sails as fast as a new boat.` : tr`Worn and dirty as she is, the boat is about ${Math.round(sl)}% slower.`}</p></div><div class="sheet hist"><h3>${tr`Maintenance history`}</h3><ol tabindex="0" aria-label="${tr`Maintenance history`}">${L.map(e => { const t = entry(e); return `<li class="${e.k}"><time>${t.day}</time><b>${t.txt}</b>${t.ch.length ? `<small>${t.ch.join('<br>')}</small>` : ''}</li>`; }).join('')}</ol></div>`;
    if (q.name) $('hbook').querySelector('.whose span').textContent = q.name;
    say();
  }

  /** What to do next, for the slate on the wall. */
  function advice(g) {
    const w = Care.worst(g),
      J = w
        && Care.JOBS.find(J => J.at === ({ dirt: 'hull', hull: 'hull', foil: 'foil', rig: 'rig' })[w.id] && J.id !== 'rinse' && J.id !== 'wax'
          && Care.need(g, J) > Care.WORTH && (w.id !== 'hull' || J.id !== 'wash' || Care.bar(g, Care.JOB.fill) === 'dirty'));
    return J ? `${J.name} (${TABS.find(t => t[0] === J.at)[1]})` : '';
  }

  /* ---------- the simple menu's workshop: the same things on a plain floor ---------- */
  function simple(game) {
    const scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(40, 1, .05, 60), c = document.createElement('canvas');
    c.width = 8; c.height = 256; const g = c.getContext('2d'), f = g.createLinearGradient(0, 0, 0, 256);
    [[0, '#2b2018'], [.5, '#8a684a'], [.72, '#5f452e'], [1, '#21170f']].forEach(q => f.addColorStop(...q));
    g.fillStyle = f; g.fillRect(0, 0, 8, 256); const bg = new THREE.CanvasTexture(c);
    bg.colorSpace = THREE.SRGBColorSpace; scene.background = bg; scene.environment = game.world.env;
    scene.environmentIntensity = .75;
    const L = new THREE.DirectionalLight(0xfff0dc, 2.6); L.position.set(31, 9.5, -4.5);
    L.target.position.set(35.6, 2, -8.4); L.castShadow = true; L.shadow.mapSize.set(2048, 2048); L.shadow.bias = -.0005;
    L.shadow.normalBias = .02;
    Object.assign(L.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 24 });
    scene.add(L, L.target);
    const m = (color, roughness = .8) => new THREE.MeshStandardMaterial({ color, roughness }), wood = m(0x9a6f45, .7), pad = m(0x24506b, .95),
      box = (w, h, d, x, y, z, q, rz = 0) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), q); o.position.set(x, y, z); o.rotation.z = rz;
      o.castShadow = o.receiveShadow = true; scene.add(o);
      return o;
    };
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2).translate(35, YARD, -9), m(0x8a6a48, .9));
    floor.receiveShadow = true; scene.add(floor); scene.fog = new THREE.Fog(0x5f452e, 6, 16);
    for (const x of [34.12, 36.42]) {
      box(.10, .11, 1.34, x, 1.925, -9.28, wood); box(.115, .04, 1.2, x, 1.995, -9.28, pad);
      for (const s of [-1, 1]) for (const t of [-1, 1]) box(.05, .86, .08, x + t * .12, 1.49, -9.28 + s * .48, wood, t * .24);
    }
    box(1.9, .07, .80, 35.58, 1.945, -5.95, wood); box(1.56, .024, .5, 35.58, 1.992, -5.97, pad);
    for (const x of [-.52, 0, .5]) box(.075, .036, .5, 35.58 + x, 2.02, -5.97, pad);
    for (const x of [34.75, 36.41]) for (const z of [-6.25, -5.65]) box(.09, .85, .09, x, 1.49, z, wood);
    const b = box(.04, 1.26, 1.62, 39.846, 2.53, -6.64, m(0xb98c5a, .65)); b.receiveShadow = true;
    for (const z of [-7.35, -5.93]) box(.06, 1.6, .06, 39.9, 1.85, z, wood);
    const s = { scene, eye, L }; s.outfit = new Outfit(game, null, null); scene.add(s.outfit.g);
    return s;
  }

  /* ---------- coming and going ---------- */
  let made = false, mine = null;
  function first() {
    if (made) return;
    made = true;
    $('htabs').innerHTML = TABS.map(([id, n]) => `<button role="tab" id="ht-${id}" data-tab="${id}" aria-controls="${id === 'book' ? 'hbook' : 'hpanel'}">${n}</button>`).join('');
    hands();
  }
  /** where: hull, foil, rig or book. In the club the camera walks over; without it the work is done on the plain floor. */
  function open(game, where) {
    G = game; first(); club = !!(window.Ashore?.on && mine); O = club ? mine : (S ||= simple(game)).outfit;
    if (S) S.L.castShadow = game.world.light.castShadow;
    steps = []; was = Care.score(G); job = null; tip = ''; on = true; O.settle(); O.turned = false; O.fk = 0;
    for (const o of O.F.children) flat(o, 0, o.userData.y);
    F.clear(); Object.assign(hand, { p: null, id: null, was: null, show: 0, speed: 0, hover: false });
    const w = Care.worst(G); tab = where || ({ dirt: 'hull', hull: 'hull', foil: 'foil', rig: 'rig' })[w?.id] || 'hull';
    cam.way = 0; cam.T = null; cam.sw = null; $('bench').hidden = false; $('bench').classList.toggle('inclub', club);
    document.body.classList.add('benching');
    if (!club) G.sound.update({ aws: 0, u: 0, flap: 0 }, 0);
    look(); cam.jump = true;
    if (club) {
      const C = window.Marina.S.cam;
      if (!trip) trip = { pos: C.position.clone(), q: C.quaternion.clone(), fov: C.fov, k: 0 };
      trip.way = 1; const near = window.Marina.roomAt(C.position.x, C.position.z) === 3;
      if (RM || !near) trip.k = 1;
    }
    window.Ashore?.sync(); draw(); $('ht-' + tab).focus({ preventScroll: true });
  }
  function close() {
    if (!on) return;
    drop();
    if (steps.length) Care.note(G, [...new Set(steps)], was); else { Care.fit(G); G.save?.(true); }
    steps = []; on = false; hand.pour = false;
    if (hiss) hiss.g.gain.value = 0;
    $('bench').hidden = true; document.body.classList.remove('benching');
    for (const o of O.T.children) o.visible = false;
    if (trip) { trip.way = -1; if (RM || window.Marina.roomAt(trip.pos.x, trip.pos.z) !== 3) trip.k = 0; }
    window.Shop.show(G); window.Ashore?.after?.(); window.Ashore?.sync();
  }
  /** A frame of the plain workshop. In the club js/ashore.js calls step() and draws. */
  function frame(dt) {
    const C = S.eye, W = innerWidth, H = innerHeight, a = aim(dt, C); C.position.copy(a.pos); C.lookAt(a.T); C.fov = a.fov;
    C.aspect = W / H; C.setViewOffset(W, H, a.off[0], a.off[1], W, H); C.updateMatrixWorld(); tick(dt);
    const r = G.renderer; r.shadowMap.needsUpdate = true; r.render(S.scene, C);
  }
  function step(dt) { if (on) tick(dt); steer(dt); }
  function key(e) {
    if (e.code === 'Escape') { if (job) { drop(); tip = ''; draw(); return; } return close(); }
    if (e.target.closest?.('button') && (e.code === 'Enter' || e.code === 'Space')) return;
    if (e.code === 'Space') { e.preventDefault(); keys.Space = 1; return; }
    if (e.target.closest?.('#htabs')) return;
    if (e.code === 'ArrowLeft' || e.code === 'KeyQ')
      turn(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyE') turn(1); else if (/^Digit[1-6]$/.test(e.code)) {
      const J = jobs()[+e.code[5] - 1];
      if (J) begin(J.id);
    } else return;
    e.preventDefault();
  }
  /** Takes the boat into the boathouse of the club, while it is being built. */
  async function move(M, rest) {
    const o = new Outfit(M.game, M.env, M.rooms.works.own); await rest(); o.g.traverse(q => q.layers.set(1)); o.settle();
    for (const x of [...o.g.children]) { x.visible = false; M.scene.add(x); }
    o.H.updateMatrixWorld(true); o.R.updateMatrixWorld(true); o.inv.value.copy(o.R.matrixWorld).invert();
    for (const x of [o.H, o.F, o.R, o.T]) {
      x.traverse(q => { if (q !== o.T && q.parent === o.T) q.visible = true; });
      M.go(() => M.R.compile(x, M.cam, M.scene)); await rest();
    }
    for (const t of [o.fh.t, o.fh.tf, o.ff.t, o.ff.tf, o.fr.t, o.fr.tf, o.plate.t]) M.R.initTexture(t);
    for (const q of o.T.children) q.visible = false;
    mine = o;
    return o;
  }
  /** The boat in the boathouse as she is now: after sailing, or with new colours. */
  function fresh() { if (mine && !on) mine.settle(); }

  window.Bench = { open, close, draw: () => {
    $('hbuy').classList.remove('hot'); tip = ''; draw();
  }, frame, step, key, move, fresh, go, begin, turn, flip, entry, totals, advice, hours, DONE, icon, LINES, get on() {
    return on;
  }, get club() {
    return club;
  }, get away() {
    return !!trip;
  }, get outfit() { return club ? mine : S?.outfit; }, get built() { return mine; }, state: () => ({ job, tab, cam, hand, steps, trip, O, S, tip }) };
})();
