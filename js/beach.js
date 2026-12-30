/* The beach of the lesson about leaving and landing: a stretch of shore to the east of the boat, with the wind from the north blowing along it.
 * Sand that goes on under the water, a grass bank, trees, two huts, a jetty and a trolley. depth() is what the daggerboard meets. Built when the lesson opens. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, smooth } = P, SLOPE = .09, WET = 13;
  const LONG = 105, DEEP = 150;                                     // half the length of the shore, and how far the land goes back

  /** Where the water ends, metres to the right of the lesson's middle. The ends of the shore turn away. */
  const edge = z => 1.7 * Math.sin(z * .045 + .6) + .7 * Math.sin(z * .13 + 2) + 26 * Math.pow(Math.abs(z) / LONG, 4);
  /** Height of the ground d metres in from the water's edge. */
  const rise = (d, z) => d < 0
    ? d * SLOPE
    : d < 13 ? d * .075 : .975 + 1.1 * smooth(13, 20, d) + (d > 20 ? 6.5 * smooth(20, 95, d) * (.75 + .35 * P.noise(z / 34, d / 40)) : 0);
  const ends = z => 1 - smooth(LONG * .72, LONG, Math.abs(z));      // it sinks into the water at both ends
  const height = (x, z) => { const d = x - edge(z), h = rise(d, z); return h > 0 ? h * ends(z) - .4 * (1 - ends(z)) : h; };
  /** Water under the boat, in metres. */
  const depth = (x, z) => Math.max(0, -height(x, z));

  const ground = () => {
    const NZ = 110, D = [], pos = [], col = [], uv = [], idx = [], c = new THREE.Color();
    for (let d = -9; d < 24; d += 1.1) D.push(d); for (let d = 24; d <= DEEP; d *= 1.16) D.push(d);
    for (let i = 0; i <= NZ; i++) for (const d of D) {
      const z = -LONG + 2 * LONG * i / NZ, x = edge(z) + d, n = P.noise(x / 7, z / 7), m = P.noise(x / 2.3 + 9, z / 2.3);
      pos.push(x, height(x, z), z); uv.push(x / 3.2, z / 3.2);
      const grass = smooth(11.5, 15.5, d + (n - .5) * 5); c.setRGB(.56 + .07 * m, .47 + .06 * m, .33 + .05 * m);
      if (d < 1.6)
        // wet sand is darker
        c.multiplyScalar(.62 + .38 * smooth(-.4, 1.6, d + (n - .5) * 1.2));
      c.lerp(new THREE.Color(.13 + .06 * m, .20 + .06 * n, .055), grass); col.push(c.r, c.g, c.b);
    }
    const w = D.length;
    for (let i = 0; i < NZ; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  /** Fine grain for sand and grass. */
  const grain = () => {
    const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = c.height = 128;
    const I = q.createImageData(128, 128); let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 128 * 128; i++) { const v = 205 + 50 * rnd() - (rnd() > .985 ? 70 : 0); I.data.set([v, v, v, 255], i * 4); } q.putImageData(I, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  };

  /** Cards that stand upright and cross each other. cells: which pictures of the 4 by 4 sheet. */
  const tuft = (cells, size, n) => {
    const B = cards(); for (let i = 0; i < n; i++) {
      const a = Math.PI * i / n + .3, k = cells[i % cells.length], c = Math.cos(a) * size / 2, s = Math.sin(a) * size / 2;
      B.quad([[-c, 0, -s], [c, 0, s], [c, size, s], [-c, size, -s]], [k % 4 / 4, (k >> 2) / 4, .25, .25], () => [0, 1, 0], y => .55 + .45 * y / size);
    } return B.done();
  };
  /** A leafy tree about 8 m high: sprays of leaves around a few boughs, light outside and dark inside. */
  const tree = seed => {
    let s = seed * 7919; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, B = cards(), balls = [[0, 5.6, 0, 2.3]];
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + rnd() * .5, r = 1.5 + .7 * rnd();
      balls.push([Math.cos(a) * r, 3.7 + 2 * rnd(), Math.sin(a) * r, 1.4 + .5 * rnd()]);
    }
    for (const [x, y, z, r] of balls) for (let i = 0; i < 15 * r; i++) {
      const u = rnd() * 2 - 1, a = rnd() * 6.283, w = Math.sqrt(1 - u * u), o = new THREE.Vector3(w * Math.cos(a), u, w * Math.sin(a)),
        c = new THREE.Vector3(x, y, z).addScaledVector(o, r * (.55 + .45 * rnd()));
      const side = new THREE.Vector3(rnd() - .5, .3 * (rnd() - .5), rnd() - .5).normalize(),
        top = o.clone().multiplyScalar(.8).add(new THREE.Vector3(0, .8, 0)).addScaledVector(side, -.2).normalize(), k = .95 + .4 * rnd(),
        n = 4 + (rnd() * 4 | 0);
      const p = (i, j) => c.clone().addScaledVector(side, i * k).addScaledVector(top, j * k).toArray(),
        out = c.clone().sub(new THREE.Vector3(0, 4.3, 0)).normalize().toArray(), deep = .42 + .58 * clamp((c.y - 2.6) / 4.6, 0, 1);
      B.quad([p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], [n % 4 / 4, .5, .25, .5], () => out, () => deep);
    }
    const trunk = new THREE.CylinderGeometry(.11, .24, 4.6, 7); trunk.translate(0, 2.2, 0); return { crown: B.done(), trunk };
  };
  /** Collects four-cornered cards. uv: left, top, width, height in the picture. */
  const cards = () => {
    const pos = [], nor = [], uv = [], col = [], idx = []; return {
      quad(P4, [u, v, w, h], n, shade) {
        const k = pos.length / 3;
        P4.forEach((p, i) => {
          const l = shade(p[1]); pos.push(...p); nor.push(...n(p)); col.push(l, l, l);
          uv.push(u + (i === 1 || i === 2 ? w - .002 : .002), v + (i < 2 ? h - .003 : .003));
        });
        idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
      },
      done() {
        const g = new THREE.BufferGeometry();
        for (const [a, L, n] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]])
          g.setAttribute(a, new THREE.Float32BufferAttribute(L, n));
        g.setIndex(idx);
        return g;
      } };
  };

  /** A launching trolley: a long tube, an axle with two wheels, and two arms that hold the hull. It stands on y = 0, the handle toward -x. */
  const trolley = (metal, rubber) => {
    const g = new THREE.Group(), P3 = a => new THREE.Vector3(...a), wheel = new THREE.TorusGeometry(.17, .065, 10, 20);
    const tube = (a, b, r = .024) => {
      const v = P3(b).sub(P3(a)), o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, v.length(), 8), metal);
      o.position.copy(P3(a)).addScaledVector(v, .5);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); o.castShadow = true; g.add(o);
    };
    tube([-1.9, .32, 0], [1.1, .34, 0]); tube([.3, .30, -.62], [.3, .30, .62]); tube([.3, .30, -.45], [.3, .52, -.60]);
    tube([.3, .30, .45], [.3, .52, .60]); tube([-1.9, .32, 0], [-1.9, .02, 0]); tube([-1.9, .32, -.3], [-1.9, .32, .3]);
    for (const s of [-.7, .7]) { const o = new THREE.Mesh(wheel, rubber); o.position.set(.3, .235, s); o.castShadow = true; g.add(o); } return g;
  };

  class Beach {
    constructor(world) {
      this.group = new THREE.Group(); this.own = [];
      const keep = o => {
        this.own.push(o);
        return o;
      }, wood = keep(new THREE.MeshStandardMaterial({ color: 0x8b7355, roughness: .9 })), steel = keep(new THREE.MeshStandardMaterial({ color: 0x9fa6a8, roughness: .45, metalness: .6 }));
      const land = new THREE.Mesh(keep(ground()), keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: keep(grain()) })));
      land.receiveShadow = true; this.group.add(land);
      this.plant(world, keep); this.jetty(-34, wood, keep); this.trolley(7.5, 13, steel, keep); this.shallows(keep);
    }
    plant(world, keep) {
      let s = 31;
      const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0),
        tint = new THREE.Color();
      /** The same thing at many places: [x, z, size]. */
      const set = (g, m, places, colours, shade = true) => {
        const im = new THREE.InstancedMesh(g, m, places.length);
        places.forEach(([x, z, k], i) => {
          im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, height(x, z) - .08, z), q.setFromAxisAngle(up, i * 2.4), new THREE.Vector3(k, k, k)));
          if (colours) { const v = .78 + .4 * rnd(); im.setColorAt(i, tint.setRGB(v * (.92 + .16 * rnd()), v, v * .92)); }
        });
        im.castShadow = shade; im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im); keep({ dispose: () => im.dispose() }); return im;
      };
      const some = (n, near, far, size) => {
        const L = []; for (let t = 0; L.length < n && t < n * 20; t++) {
          const z = (rnd() * 2 - 1) * LONG * .8, d = near + (far - near) * rnd() ** 1.4;
          if (!huts.some(h => Math.hypot(edge(z) + d - h[0], z - h[1]) < 8)) L.push([edge(z) + d, z, size * (.75 + .5 * rnd())]);
        } return L;
      };
      const huts = [[edge(26) + 30, 26, 1], [edge(-14) + 36, -14, 1.1]];
      world.coastModels.House.traverse(o => { if (o.isMesh) set(o.geometry, o.material, huts); });
      /* The plants of the club garden: pictures of leaves and grasses on crossed cards. They come a moment later; the beach is there without them. */
      const load = async f => {
        const draw = async () => createImageBitmap(new Blob([await window.Files.get(f)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
          t = new THREE.Texture(await draw()); window.Files.lean(t, draw);
        t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t;
      };
      this.ready = Promise.all([load('club/lo/leaves.webp'), load('club/lo/plants.webp')]).then(([leaves, plants]) => {
        if (this.gone) return; const card = map => {
          const m = keep(new THREE.MeshStandardMaterial({ map: keep(map), alphaTest: .32, vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
          m.onBeforeCompile = s => {
            s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
          };
          return m;      // a card is lit the same from both sides
        }, L = card(leaves), G = card(plants);
        const bark = keep(new THREE.MeshStandardMaterial({ color: 0x54473a, roughness: 1 }));
        for (const [seed, n] of [[3, 17], [8, 15]]) {
          const T = tree(seed), at = some(n, 25, 105, 1); set(keep(T.crown), L, at, true); set(keep(T.trunk), bark, at);
        }
        set(keep(tuft([5, 6, 7], 2.6, 3)), G, some(30, 17, 60, 1), true);
        set(keep(tuft([12, 13], 1.1, 3)), G, some(210, 12.5, 34, .8), true, false);
        set(keep(tuft([14, 15], .9, 2)), G, some(60, 14, 30, .75), true, false);
        set(keep(tuft([0], 1.7, 3)), G, [...Array(26)].map(() => {
          const z = -58 + 14 * rnd();
          return [edge(z) - 1.4 + 2.2 * rnd(), z, .8 + .4 * rnd()];
        }), true, false);
      }).catch(() => { /* a beach without trees will do */ });
    }
    box(m, keep, x, y, z, a, b, c, ry = 0) {
      const o = new THREE.Mesh(keep(new THREE.BoxGeometry(a, b, c)), m); o.position.set(x, y, z); o.rotation.y = ry;
      o.castShadow = o.receiveShadow = true; this.group.add(o);
      return o;
    }
    /** A small wooden jetty for the club's rescue boat, clear of the boats that land. */
    jetty(z, m, keep) {
      const x0 = edge(z) + 5, n = 30, planks = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(.46, .06, 1.9)), m, n), M = new THREE.Matrix4(),
        c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        planks.setMatrixAt(i, M.makeTranslation(x0 - i * .5, .72 + .004 * (i * 7 % 5), z));
        const v = .8 + .35 * (i * 37 % 11) / 11; planks.setColorAt(i, c.setRGB(v, v, v * .97));
      }
      planks.castShadow = planks.receiveShadow = true; this.group.add(planks);
      keep({ dispose: () => planks.dispose() });
      for (const s of [-.85, .85]) {
        this.box(m, keep, x0 - 7.2, .62, z + s, 15, .14, .12);
        for (let i = 0; i < 5; i++) this.box(m, keep, x0 - 1.5 - i * 3.2, 0, z + s, .16, 2.4, .16);
      }
    }
    /** The trolley waits above the waterline. */
    trolley(d, z, m, keep) {
      const x = edge(z) + d, g = trolley(m, keep(new THREE.MeshStandardMaterial({ color: 0x1d2022, roughness: .9 })));
      g.traverse(o => { if (o.isMesh) keep(o.geometry); });
      g.position.set(x, height(x, z), z); g.rotation.set(0, .35, 0); this.group.add(g);
    }
    /** Sand showing through where it is shallow, and foam along the edge. Both lie on the waves. */
    shallows(keep) {
      const N = this.N = 84, rows = this.rows = [-WET, -9, -6, -3.6, -1.8, -.7, .15, .9], g = keep(new THREE.BufferGeometry()), col = [], idx = [];
      for (let i = 0; i <= N; i++)
        for (const d of rows) {
          const k = smooth(-WET, -.5, d), f = smooth(-1.5, -.2, d) * (1 - smooth(.3, .9, d));
          col.push(.30 + .55 * f, .40 + .45 * f, .32 + .5 * f, Math.max(.62 * k, .85 * f) * (d > .5 ? 0 : 1));
        }
      const w = rows.length;
      for (let i = 0; i < N; i++) for (let j = 0; j < w - 1; j++) { const a = i * w + j; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * w * 3), 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
      const m = this.water = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5,
        polygonOffsetUnits: -300
      })));
      m.frustumCulled = false; m.renderOrder = 2; this.group.add(m);
    }
    /** The small waves run up the sand and back. */
    tick(t, sea) {
      const p = this.water.geometry.attributes.position; let k = 0;
      for (let i = 0; i <= this.N; i++) {
        const z = -LONG * .74 + 1.48 * LONG * i / this.N, run = .55 * Math.sin(t * 1.1 + z * .21) + .3 * Math.sin(t * .73 + z * .5);
        for (const d of this.rows) {
          const x = edge(z) + d + (d > -2 ? run : 0);
          p.setXYZ(k++, x, Math.max(sea.height(x, z) * clamp(-d / 6, .12, 1), height(x, z)) + .05, z);
        }
      }
      p.needsUpdate = true;
    }
    dispose() { this.gone = true; for (const o of this.own) o.dispose(); }
  }
  window.Beach = Object.assign(Beach, { edge, depth, height, trolley });
})();
