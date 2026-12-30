/* The people who can sail the boat: a woman's and a man's build, three faces each, skin, hair, and hair tied back or short.
 * All of them are the sailor of js/models.bin with his points moved (js/looks.bin) and another picture on the head (js/looks.webp), both made by blender/make_sailor_looks.py.
 * So kit, weights, movements and the light version for far off are the same for everybody. The first sailor needs neither file.
 * who = { face, skin, hair, tied }: this is what is saved, sent to the others in a room, and given to the rivals. */
(function () {
  'use strict';
  const FACES = ['w1', 'w2', 'w3', 'm1', 'm2', 'm3'], V = (x, y, z) => new THREE.Vector3(x, y, z);
  /* Colours as they look in daylight, sRGB. The picture is painted in SKIN0 and HAIR0; everything else is laid over it. */
  const SKIN = ['#deb396', '#cc9c7e', '#b58665', '#99704f', '#7d583f', '#5c3f2f'],
    HAIR = ['#15110f', '#35251a', '#604832', '#7c4022', '#b4915d', '#8d8a86'], SKIN0 = 1, HAIR0 = 2;
  const FIRST = { face: 'm1', skin: SKIN0, hair: HAIR0, tied: false },
    USUAL = {
      m1: FIRST, m2: { skin: 4, hair: 0, tied: false }, m3: { skin: 1, hair: 0, tied: false }, w1: { skin: 0, hair: 4, tied: true },
      w2: { skin: 4, hair: 0, tied: true }, w3: { skin: 1, hair: 0, tied: true }
    };
  /** What somebody with this face usually looks like. */
  const usual = face => ({ face, ...USUAL[face] });
  /** Whatever comes from a file or from others: only what there is. */
  function clean(w) {
    if (!w || typeof w !== 'object' || !FACES.includes(w.face)) return { ...FIRST };
    const n = (v, list, or) => Number.isInteger(v) && v >= 0 && v < list.length ? v : or, U = usual(w.face);
    return { face: w.face, skin: n(w.skin, SKIN, U.skin), hair: n(w.hair, HAIR, U.hair), tied: typeof w.tied === 'boolean' ? w.tied : U.tied };
  }
  const same = (a, b) => a.face === b.face && a.skin === b.skin && a.hair === b.hair && a.tied === b.tied, plain = w => same(clean(w), FIRST);
  /** Somebody for a rival: always the same one for the same name, and all kinds of people in a fleet. */
  function rival(i) {
    const face = ['w1', 'm3', 'm1', 'w2', 'm2', 'w3'][i % 6], U = usual(face), k = Math.floor(i / 6);
    return {
      ...U, skin: Math.min(5, Math.max(0, U.skin + [0, 1, -1][(i + k) % 3])), hair: U.hair === 0 ? (i + k) % 2 : [4, 2, 3, 1][(i + k) % 4],
      tied: U.tied && (i + k) % 4 !== 3
    };
  }

  let DATA = null, going = null, H = null, GAME = null; const made = new Map(), wait = new Set();
  const u = { uPic: { value: null } };
  const lin = hex => new THREE.Color(hex), over = (list, i, zero) => {
    const a = lin(list[i]), b = lin(list[zero]);
    return V(a.r / b.r, a.g / b.g, a.b / b.b);
  };
  const mesh = (models, name) => { let m = null; models.Sailor.traverse(o => { if (o.isSkinnedMesh && o.material.name === name) m = o; }); return m; };

  /** Fetches the two files and works out the shapes, in the background. Once only; afterwards every boat that waits is told. */
  function load(game) {
    return going ||= (async () => {
      const F = window.Files, base = {};
      for (const n of ['Sailor', 'Lens']) {
        const g = mesh(game.models, n).geometry;
        base[n] = { P: g.attributes.position.array, N: g.attributes.normal.array, I: g.index.array };
      }
      const draw = () => F.get('js/looks.webp').then(b => createImageBitmap(new Blob([b], { type: 'image/webp' }), {
        premultiplyAlpha: 'none', colorSpaceConversion: 'none',
        ...(F.small ? { resizeWidth: 768, resizeHeight: 1024, resizeQuality: 'high' } : {})
      })), pic = draw();
      const [L, P] = await Promise.all([F.get('js/looks.bin').then(b => window.Unpack.looks(b, base)), pic]);
      const t = new THREE.Texture(P); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4; F.lean(t, draw); t.needsUpdate = true; game.renderer.initTexture(t); u.uPic.value = t;
      const all = L.pop(); H = JSON.parse(new TextDecoder().decode(all.list));
      DATA = { all, look: Object.fromEntries(H.looks.slice(1).map((n, i) => [n, L[i]])), models: game.models }; share();
      for (const f of wait) f(); wait.clear(); return true;
    })().catch(e => { console.warn('sailors:', e); going = null; return false; });
  }

  /** What all shapes have in common: weights, places in the pictures, and the locks of hair behind the last point of the body. */
  function share() {
    const { all, models } = DATA, m = mesh(models, 'Sailor'), g = m.geometry, n = g.attributes.position.count, T = ['hang', 'puff'],
      more = T.reduce((s, k) => s + H.tails[k].n, 0), N = n + more, S = DATA.S = { n, N, start: {}, attr: {} };
    const longer = (a, put) => {
      const b = new a.array.constructor(N * a.itemSize); b.set(a.array.subarray(0, n * a.itemSize)); let at = n;
      for (const k of T) { put(b, at, H.tails[k].n, k); at += H.tails[k].n; }
      return new THREE.BufferAttribute(b, a.itemSize, a.normalized);
    };
    let at = n; for (const k of T) { S.start[k] = at; at += H.tails[k].n; }
    const uv = g.attributes.uv, big = uv.normalized ? { Uint8Array: 255, Uint16Array: 65535 }[uv.array.constructor.name] : 1;
    S.attr.uv = longer(uv, (b, o, c, k) => { const U = all[k + 'U']; for (let i = 0; i < c * 2; i++) b[o * 2 + i] = U[i] * big; });
    const head = m.skeleton.bones.findIndex(b => b.name === 'Head'), w = g.attributes.skinWeight,
      one = w.normalized ? { Uint8Array: 255, Uint16Array: 65535 }[w.array.constructor.name] : 1;
    S.attr.skinIndex = longer(g.attributes.skinIndex, (b, o, c) => { for (let i = 0; i < c; i++) b[(o + i) * 4] = head; });
    S.attr.skinWeight = longer(w, (b, o, c) => { for (let i = 0; i < c; i++) b[(o + i) * 4] = one; });
    const f = new Float32Array(N * 3);
    for (let i = 0; i < all.face.length / 2; i++) {
      const o = (H.head[0] + i) * 3; f[o] = all.face[i * 2]; f[o + 1] = all.face[i * 2 + 1];
    }      // x, y: place in the picture of the head; z: how far down a lock
    for (const k of T)
      for (let i = 0; i < H.tails[k].n; i++) {
        const o = (S.start[k] + i) * 3; f[o] = all[k + 'V'][i * 2]; f[o + 1] = all[k + 'V'][i * 2 + 1];
        f[o + 2] = all[k + 'T'][i];
      }
    S.attr.aFace = new THREE.BufferAttribute(f, 3);
    S.turn = new THREE.Quaternion().setFromRotationMatrix(m.skeleton.boneInverses[head]).invert();      // from the head bone's own axes to those of the points
  }
  /** The points for one face, with or without the locks. few: the list of triangles for a boat far off. */
  function shape(face, name, tail, few) {
    const key = [face, name, tail, few ? 1 : 0].join(), was = made.get(key); if (was) return was;
    const { S, all, look, models } = DATA, base = mesh(models, name).geometry, L = look[face], g = new THREE.BufferGeometry();
    if (name === 'Lens') {
      for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
      if (L) { g.setAttribute('position', new THREE.BufferAttribute(L.LP, 3)); g.setAttribute('normal', new THREE.BufferAttribute(L.LN, 3)); }
      g.setIndex(base.index);
    }
    else {
      const pn = made.get(face) || {}; if (!pn.position) {
        for (const [k, a, t] of [['position', L ? L.P : base.attributes.position.array, 'P'], ['normal', L ? L.N : base.attributes.normal.array, 'N']]) {
          const b = new Float32Array(S.N * 3); b.set(a);
          for (const q in S.start) b.set(all[q + t], S.start[q] * 3);
          pn[k] = new THREE.BufferAttribute(b, 3);
        }
        made.set(face, pn); if (L) L.P = L.N = null;                 // kept once
      }
      for (const k in S.attr) g.setAttribute(k, S.attr[k]); g.setAttribute('position', pn.position); g.setAttribute('normal', pn.normal);
      const I = few || base.index.array, F = tail ? all[tail + 'F'].subarray(0, few ? H.tails[tail].first * 3 : undefined) : [],
        x = new Uint16Array(I.length + F.length);
      x.set(I);
      for (let i = 0; i < F.length; i++) x[I.length + i] = F[i] + S.start[tail];
      g.setIndex(new THREE.BufferAttribute(x, 1));
    }
    made.set(key, g); return g;
  }

  /** The numbers for the shader of one boat (js/rig.js, dress). */
  const uniforms = () => ({
    uPic: u.uPic, uCell: { value: new THREE.Vector4() }, uSkin: { value: V(1, 1, 1) }, uHair: { value: V(1, 1, 1) }, uFine: { value: 1 },
    uSway: { value: V(0, 0, 0) }
  });
  const VERTEX = [
    'attribute vec3 aFace; uniform vec3 uSway; varying vec3 vWho;\n',
    n => `\n transformed += uSway * aFace.z * aFace.z; vWho = vec3(aFace.xy, gl_VertexID >= ${n.head[0]} && gl_VertexID <= ${n.head[1]} || gl_VertexID >= ${n.end} ? 2.0 : gl_VertexID >= ${n.tips[0]} && gl_VertexID <= ${n.tips[1]} ? 1.0 : 0.0);`
  ];
  const FRAGMENT = ['uniform sampler2D uPic; uniform vec4 uCell; uniform vec3 uSkin, uHair; uniform float uFine; varying vec3 vWho; float fineK = 1.0;\n', `
        if (uCell.z > 0.0) { vec4 f = texture2D(uPic, uCell.xy + vWho.xy * uCell.zw); float hair = clamp((1.0 - f.a) * 1.3334, 0.0, 1.0); if (vWho.z > 1.5) { diffuseColor.rgb = f.rgb * mix(uSkin, uHair, hair); fineK = mix(uFine, 1.0, hair); } else if (vWho.z > .5) diffuseColor.rgb *= uSkin; }`];

  /** Puts somebody into a boat: skins = her two meshes by name, n = the uniforms from above, swaps = [mesh, full, few] of a boat that is also drawn simply. Before the files are there it is the first sailor. */
  function seat(view, who) {
    const w = clean(who), n = view.whoU, { Sailor, Lens } = view.skins; view.who = w;
    if (!DATA && plain(w)) return; if (!DATA) { const again = view.whoWait ||= () => seat(view, view.who); wait.add(again); if (GAME) load(GAME); return; }
    const first = plain(w), tail = !w.tied ? '' : w.face[1] === '2' ? 'puff' : 'hang', i = H.looks.indexOf(w.face), [gx, gy] = H.grid;
    n.uCell.value.set((i % gx) / gx, Math.floor(i / gx) / gy, first ? 0 : 1 / gx, H.cut / gy);
    if (!first) n.uCell.value.y = Math.floor(i / gx) * H.cut / gy;
    n.uSkin.value.copy(over(SKIN, w.skin, SKIN0)); n.uHair.value.copy(over(HAIR, w.hair, HAIR0));
    n.uFine.value = w.face === 'm1' ? 1 : .4; n.uSway.value.set(0, 0, 0);
    view.tail = tail; view.sway = null; const base = o => mesh(DATA.models, o.material.name).geometry, few = view.few;
    for (const [o, name] of [[Sailor, 'Sailor'], [Lens, 'Lens']]) {
      if (!o) continue; const full = first ? base(o) : shape(w.face, name, tail), q = few && few.swaps.find(s => s[0] === o);
      if (q) { q[1] = full; const all = q[3] ||= q[2]; q[2] = first ? all : shape(w.face, name, tail, all.index.array); }
      o.geometry = few && few.on && q ? q[2] : full;
    }
  }
  /** Hair that is tied back hangs down, whichever way the head leans, and drifts with the wind. */
  function sway(view, b, dt) {
    if (!view.tail || !DATA) return;
    const q = view.sailor.b.Head.Q, S = view.sway ||= { p: V(0, 0, 0), v: V(0, 0, 0), t: 0 }, k = view.tail === 'puff' ? .25 : 1;
    S.t += dt;
    const back = q.clone().invert(), down = V(0, -1, 0).applyQuaternion(view.g.quaternion.clone().invert()), a = b.awa,
      blow = Math.min(.55, (b.aws || 0) * .045),
      w = V(-Math.cos(a), 0, -Math.sin(a)).multiplyScalar(blow * (1 + .25 * Math.sin(S.t * 5.1) + .15 * Math.sin(S.t * 8.7)));
    const to = down.add(w).normalize().applyQuaternion(back).sub(V(0, -1, 0)).multiplyScalar(.19 * k); to.x = Math.min(to.x, .012); to.clampLength(0, .15 * k);
    for (let left = Math.min(dt, .1); left > 1e-6; left -= 1 / 60) {
      const h = Math.min(left, 1 / 60); S.v.addScaledVector(to.clone().sub(S.p), 90 * h).multiplyScalar(Math.exp(-7 * h));
      S.p.addScaledVector(S.v, h);
    }
    if (!(S.p.length() < .4)) { S.p.copy(to); S.v.set(0, 0, 0); } view.whoU.uSway.value.copy(S.p).applyQuaternion(DATA.S.turn);
  }
  window.Looks = { begin(game) {
    GAME = game;
  }, FACES, SKIN, HAIR, FIRST, usual, clean, same, plain, rival, load, seat, sway, uniforms, VERTEX, FRAGMENT, get ready() { return !!DATA; } };
})();
