/* The land around the boat at a destination (js/places.js), from the same real heights and pictures as the map (atlas/, js/globe.js).
 * The course is laid in the open water of the place and turned so that its usual wind comes from the top. Everything is as far away and as high as it is there;
 * a small lake is drawn larger (grow), so that a course fits in. The far mountains are 50 km away: they are drawn near and small, in exactly the same place in the picture. */
(function () {
  'use strict';
  const D = Math.PI / 180, C = 40075016.686, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const my = lat => .5 - Math.log(Math.tan(Math.PI / 4 + lat * D / 2)) / (2 * Math.PI), NEAR = 2600, SMALL = Math.min(screen.width, screen.height) < 700;

  /* ---------- reading ---------- */
  const kept = new Map();
  async function part(man, name) {
    const F = window.Sheets, m = man[name],
      draw = () => F.file(name + (SMALL ? '-s' : '') + '.webp').then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })),
      [pic, bin] = await Promise.all([
        draw(),
        F.file(name + '.bin').then(async b => F.ungzip(new Uint8Array(await b.arrayBuffer())))
      ]);
    return { m, pic, draw, ...F.numbers(m, bin) };
  }
  /** The picture goes to whoever builds the place, and off when the graphics card has it (Files.lean). For the next time it is unpacked again. */
  async function taken(L) { const pic = L.pic || await L.draw(); L.pic = null; return { ...L, pic }; }
  /** Fetches what a place needs. The last two stay in memory. */
  function read(p) {
    let q = kept.get(p.id);
    if (q) return q;
    q = window.Sheets.list().then(man => Promise.all([part(man, p.id), part(man, p.id + '-w')])).then(([near, wide]) => ({ near, wide }));
    kept.set(p.id, q); q.catch(() => kept.delete(p.id));
    for (const k of [...kept.keys()].slice(0, -2)) { kept.get(k).then(A => { A.near.pic?.close?.(); A.wide.pic?.close?.(); }, () => {}); kept.delete(k); }
    return q;
  }

  /* ---------- where things are ---------- */
  /** From metres on the game's water (x to the right, z down the wind) to the map and back. */
  function frame(p) {
    const y0 = my(p.at[1]), x0 = p.at[0] / 360 + .5, g = p.grow || 1, k = Math.cosh((.5 - y0) * 2 * Math.PI) / C / g, c = Math.cos(p.from * D),
      s = Math.sin(p.from * D);
    return { g, k, c, s, x0, y0, map: (x, z) => [x0 + (c * x - s * z) * k, y0 + (s * x + c * z) * k], sea: (lon, lat) => {
      const a = (lon / 360 + .5 - x0) / k, b = (my(lat) - y0) / k;
      return [c * a + s * b, c * b - s * a];
    } };
  }
  const uv = (L, X, Y) => { const [a, b, c, d] = L.m.box; return [(X - a) / (c - a), (Y - b) / (d - b)]; };
  const pick = (a, [nx, ny], u, v) => {
    const i = clamp(u * nx - .5, 0, nx - 1.001), j = clamp(v * ny - .5, 0, ny - 1.001), p = i | 0, q = j | 0, f = i - p, g = j - q, o = q * nx + p;
    return (a[o] * (1 - f) + a[o + 1] * f) * (1 - g) + (a[o + nx] * (1 - f) + a[o + nx + 1] * f) * g;
  };
  const rim = (u, v) => Math.min(u, v, 1 - u, 1 - v);

  /** What the rest of the game asks about the land: how far the shore is, in metres, less than 0 on land; and which way the open water lies. */
  function chart(p, A) {
    const F = frame(p), L = A.near, px = L.m.km * 1000 / L.m.w * F.g;
    const dist = (x, z) => { const [u, v] = uv(L, ...F.map(x, z)); if (rim(u, v) < 0) return 300; return (pick(L.sd, L.m.s, u, v) - 128) / 4 * px; };
    const away = (x, z) => {
      const e = 8, a = dist(x + e, z) - dist(x - e, z), b = dist(x, z + e) - dist(x, z - e), l = Math.hypot(a, b) || 1;
      return [a / l, b / l];
    };
    const height = (x, z) => {
      const M = F.map(x, z), n = uv(L, ...M), w = uv(A.wide, ...M), k = smooth(0, .07, rim(...n)); let h = 0;
      if (k > 0) h += k * pick(L.h, L.m.g, ...n);
      if (k < 1) h += (1 - k) * pick(A.wide.h, A.wide.m.g, ...w);
      return (h - level) * F.g;
    }, level = pick(L.h, L.m.g, ...uv(L, F.x0, F.y0));
    return { F, dist, away, height, px };
  }

  /* ---------- drawing ---------- */
  const VERT = `attribute float s; uniform vec4 uTurn, uNear, uWide; varying vec2 vN, vW; varying vec3 vP, vS; varying float vD;
    void main(){ vec3 p = position; vP = p; vS = normal; vD = length(p.xz - cameraPosition.xz); vec2 m = vec2(uTurn.x * p.x - uTurn.y * p.z, uTurn.y * p.x + uTurn.x * p.z); vN = uNear.xy + m * uNear.zw; vW = uWide.xy + m * uWide.zw;
      gl_Position = projectionMatrix * viewMatrix * vec4(mix(cameraPosition, p, s), 1.); }`;      // s: how much nearer the point is drawn, straight on the line from the eye to it
  const FRAG = `uniform sampler2D uNC, uND, uWC, uWD, uDetail; uniform vec3 uSun, uHaze; uniform float uGrow, uNpx, uWpx; varying vec2 vN, vW; varying vec3 vP, vS; varying float vD;
    float edge(vec2 q){ vec2 e = min(q, 1. - q); return min(e.x, e.y); }
    void main(){
      float n = smoothstep(0., .06, edge(vN)); if (edge(vW) < 0.) discard; float ds = n > .5 ? (texture2D(uND, vN).r * 255. - 128.) * .25 * uNpx : (texture2D(uWD, vW).r * 255. - 128.) * .25 * uWpx;
      bool wet = ds > -.2; if (wet && vP.y < 1.5 + vD * .0012 || length(vP.xz - vec2(0., -90.)) < 60.) discard;      // a slope that starts a little too far out is drawn as wood, else the sky shows below the hill
      vec3 c = vec3(0.); if (n > 0.) c += n * texture2D(uNC, vN).rgb; if (n < 1.) c += (1. - n) * texture2D(uWC, vW).rgb;
      float hue = c.g / (c.r + .004), hi = max(c.r, c.g), cyan = smoothstep(1.15, 1.6, hue) * smoothstep(.62, .85, c.b / (c.g + .004));      // turquoise stripes along a shore are a fault of the picture
      float wood = max(cyan, smoothstep(.185, .115, dot(c, vec3(.3333))) * smoothstep(.16, .34, (hi - c.b) / (hi + .004)) * smoothstep(.90, 1.02, hue) * smoothstep(2., 1.6, hue)); c = mix(c, vec3(.050, .062, .024), cyan);      // the same rule as in plants()
      float mint = smoothstep(1.15, 1.5, hue); c.r = max(c.r, .60 * c.g * mint); c.b = min(c.b, mix(1., .46, mint) * c.g + (1. - mint)); vec3 leaf = c;      // meadows are not mint green
      float d1 = texture2D(uDetail, vP.xz / 61.).r, d2 = texture2D(uDetail, vP.xz / 9.7 + .3).a, close = smoothstep(2600., 250., vD), green = smoothstep(0., .03, c.g - max(c.r, c.b)), d3 = texture2D(uDetail, vP.xz / 410. + .6).r;
      c = max(mix(vec3(dot(c, vec3(.30, .60, .10))), c, 1.25), 0.) * .62 + vec3(.010, .014, .006); if (wet) c = vec3(.040, .062, .030); vec3 nn = normalize(vS); { float up = clamp(nn.y, 0., 1.), v = texture2D(uDetail, vP.xz / 190. + .2).r, rock = smoothstep(.80, .55, up + (d1 - .5) * .16 + (v - .5) * .26) * .62; c = mix(c, vec3(.150, .145, .132) * (.45 + .75 * v + .35 * d2), rock); } c *= .55 + .75 * max(0., dot(nn, uSun)) + .12 * nn.y; c *= .72 + .56 * d3; c *= mix(1., .50 + .62 * d1 + .38 * d2, close * .9); c = mix(c, c * vec3(.86, 1.02, .74), green * close * .6);
      float field = smoothstep(.06, .22, (hi - c.b) / (hi + .004)) * smoothstep(.80, .95, hue) * (1. - smoothstep(4000., 7000., vD / uGrow)); if (max(wood, field) > .01 && !wet) {                                               // tree beside tree: every crown has a light and a dark side, and kinds of trees stand together
        vec3 q = vP / (300. * uGrow), w = pow(abs(nn), vec3(3.)); w /= w.x + w.y + w.z; vec2 lit = uSun.xz * .012;
        float t0 = w.y * texture2D(uDetail, q.xz).a + w.x * texture2D(uDetail, q.zy).a + w.z * texture2D(uDetail, q.xy).a, t1 = w.y * texture2D(uDetail, q.xz + lit).a + w.x * texture2D(uDetail, q.zy + vec2(lit.y, .010)).a + w.z * texture2D(uDetail, q.xy + vec2(lit.x, .010)).a;
        float kind = smoothstep(.36, .64, texture2D(uDetail, vP.xz / (1500. * uGrow) + .13).r), side = clamp(.5 + (t0 - t1) * 2.6, 0., 1.), gap = smoothstep(.24, .50, t0), cliff = smoothstep(.62, .44, nn.y + (d1 - .5) * .2);
        vec3 tree = (max(mix(vec3(dot(leaf, vec3(.30, .60, .10))), leaf, 1.2), 0.) * .60 + vec3(.004, .007, .002)) * (.45 + .85 * max(0., dot(nn, uSun))); tree *= mix(.58, 1.45, side) * mix(.62, 1.08, gap) * mix(vec3(.84, .94, .90), vec3(1.16, 1.08, .86), kind);
        wood = max(wood, field * .85 * smoothstep(.61, .67, texture2D(uDetail, vP.xz / (115. * uGrow) + .4).a)); tree = mix(tree, min(tree, vec3(.050, .060, .026)), .7);      // and single trees stand about in the fields
        c = mix(c, tree, wood * (1. - .72 * cliff * smoothstep(.62, .40, t0)));      // on a cliff the rock looks out between the trees
      }
      /* grass and leaves where the picture is too coarse */
      float bank = smoothstep(-9., -1., ds + (d1 - .5) * 9.); c = mix(c, vec3(.115, .10, .070) * (.55 + .9 * d2), bank * .72 * smoothstep(3000., 900., vD));
      float d = vD / uGrow, haze = 1. - exp(-d / 24000. * mix(1., .72, smoothstep(300., 1800., vP.y))); c = mix(c, uHaze, clamp(haze + .03 * smoothstep(300., 2500., d), 0., .97)); gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  let last = 0, slice = 6;
  /** The land grows in small pieces between the pictures. Where a picture takes long the pieces grow too, or a slow computer would do nothing but wait. */
  const rest = () => {
    const a = performance.now(); if (a - last < slice) return null;
    return new Promise(r => setTimeout(() => { last = performance.now(); slice = clamp((last - a - 16) * .5, 6, 40); r(); }, 2));
  };
  /** Small copies of the two pictures, to ask what grows at a place on the game's water: wood is 0 to 1. */
  function plants(A, K) {
    const look = (L, n) => {
      const c = document.createElement('canvas'); c.width = c.height = n;
      const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(L.pic, 0, 0, n, n);
      return [L, n, q.getImageData(0, 0, n, n).data];
    }, N = look(A.near, 768), W = look(A.wide, 384);
    const at = ([L, n, px], x, z) => {
      const [u, v] = uv(L, ...K.F.map(x, z));
      if (rim(u, v) < .01) return null;
      const o = ((v * n | 0) * n + (u * n | 0)) * 4;
      return [px[o] / 255, px[o + 1] / 255, px[o + 2] / 255];
    };
    const lin = Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); });
    /* dark, coloured, and neither red like a field nor bright green like a meadow; the same rule as in FRAG */
    const wood = q => {
      const [r, g, b] = q.map(v => lin[Math.round(v * 255)]), hi = Math.max(r, g), hue = g / (r + .004);
      return Math.max(smooth(1.15, 1.6, hue) * smooth(.62, .85, b / (g + .004)), smooth(.185, .115, (r + g + b) / 3) * smooth(.16, .34, (hi - b) / (hi + .004)) * smooth(.90, 1.02, hue) * smooth(2, 1.6, hue));
    };
    /** How high the tops of the trees stand above the ground, for the shape of the hills. */
    const tops = (x, z, r) => {
      if (r > 9000) return 0;
      const c = at(N, x, z) || at(W, x, z), k = c ? wood(c) : 0;
      return k ? k * smooth(6, 42, -K.dist(x, z)) * smooth(140, 420, r) * (4.5 + 11 * window.Phys.noise(x / 8.3 + 40, z / 8.3 + 40)) * K.F.g : 0;
    };
    return { at: (x, z) => at(N, x, z), wood, tops };
  }
  /* Materials are used again at the next place. If the last one were thrown away the graphics card would forget its program, and working it out again takes seconds on some computers. */
  const ground = [], leafage = new Map(), brick = new Map();
  async function land(world, p, A, K, bag, G) {
    const F = K.F, half = (A.wide.m.box[2] - A.wide.m.box[0]) / 2 / F.k, far = Math.min(half * .9, 58000 * F.g), N = SMALL ? 384 : 640, first = 46,
      step = SMALL ? 1.072 : 1.052, R = [];
    for (let r = first; r < far; r *= step) R.push(r);
    R.push(far);
    const pos = new Float32Array((N + 1) * R.length * 3), s = new Float32Array((N + 1) * R.length), top = new Float32Array(s.length),
      id = new Uint32Array(N * (R.length - 1) * 6);
    let o = 0;
    for (const r of R) {
      await rest();
      const real = r / F.g, drop = real * real / 14.6e6 * F.g, k = r < NEAR ? 1 : (NEAR + (5300 - NEAR) * (r - NEAR) / (far - NEAR)) / r;
      for (let i = 0; i <= N; i++, o++) {
        const a = i / N * 2 * Math.PI, x = Math.sin(a) * r, z = -Math.cos(a) * r; pos[o * 3] = x;
        pos[o * 3 + 1] = K.height(x, z) - drop; pos[o * 3 + 2] = z; s[o] = k;
        top[o] = i === N ? top[o - N] : G.tops(x, z, r);
      }
    }      // the earth is round: beyond 20 km a flat coast is below the horizon
    o = 0;
    for (let j = 0; j < R.length - 1; j++)
      for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i, b = a + N + 1; id[o++] = a; id[o++] = a + 1; id[o++] = b; id[o++] = a + 1; id[o++] = b + 1;
        id[o++] = b;
      }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('s', new THREE.BufferAttribute(s, 1)); g.setIndex(new THREE.BufferAttribute(id, 1));
    g.computeVertexNormals();
    {
      const q = g.attributes.normal;
      for (let j = 0; j < R.length; j++) {
        const a = j * (N + 1), b = a + N, v = [0, 1, 2].map(i => q.array[a * 3 + i] + q.array[b * 3 + i]), l = Math.hypot(...v) || 1;
        q.setXYZ(a, ...v.map(t => t / l)); q.setXYZ(b, ...v.map(t => t / l));
      }
      if (q.getY(N * 40) < 0) for (let i = 0; i < q.array.length; i++) q.array[i] *= -1;
    }
    for (let i = 0; i < top.length; i++)
      pos[i * 3 + 1] += top[i];      // the woods stand on the hills, but the light falls on the hills as they are: the crowns have their own (FRAG)
    const pic = L => {
      const t = new THREE.Texture(L.pic); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = SMALL ? 4 : 16;
      window.Files.lean(t, L.draw); t.needsUpdate = true; bag.push(t);
      return { value: t };
    }, sd = L => {
      const t = new THREE.DataTexture(L.sd, L.m.s[0], L.m.s[1], THREE.RedFormat);
      t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; bag.push(t);
      return { value: t };
    }, box = L => {
      const [a, b, c, d] = L.m.box, w = c - a, h = d - b;
      return { value: new THREE.Vector4((F.x0 - a) / w, (F.y0 - b) / h, F.k / w, F.k / h) };
    };
    const m = ground.pop() || new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: {} });
    {
      const U = {
        uTurn: { value: new THREE.Vector4(F.c, F.s, 0, 0) }, uNear: box(A.near), uWide: box(A.wide), uNC: pic(A.near), uWC: pic(A.wide),
        uND: sd(A.near), uWD: sd(A.wide), uDetail: world.u.uDetail, uSun: world.u.uSun, uHaze: world.u.uHaze, uGrow: { value: F.g },
        uNpx: { value: K.px }, uWpx: { value: A.wide.m.km * 1000 / A.wide.m.w * F.g }
      };
      for (const k in U) if (m.uniforms[k]) m.uniforms[k].value = U[k].value; else m.uniforms[k] = U[k];
    }
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.own = 1; mesh.userData.ground = m; return mesh;
  }
  /** Woods and houses where the picture shows them, thick along the near shore and thinner behind. */
  async function dress(world, p, A, K, G) {
    const out = [], at = G.at, wood = c => G.wood(c) > .35; let s = 77; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const town = ([r, g, b]) => { const m = Math.max(r, g, b), k = Math.min(r, g, b); return (r + g + b) / 3 > .36 && (m - k) / m < .34; };
    /* far: beyond so many metres and out to 2600, on the hillsides too. Without it along the shore, up to 38 m high */
    const put = async (parts, most, size, test, tint, far) => {
      const T = [], slope = [], m4 = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), quat = new THREE.Quaternion();
      for (let t = 0; T.length < most && t < most * 40; t++) {
        if (t % 256 === 0) await rest();
        const a = rnd() * 6.2832, r = far ? Math.sqrt(lerp(far * far, 2600 * 2600, rnd())) : 60 * Math.pow(2600 / 60, Math.sqrt(rnd())),
          x = Math.sin(a) * r, z = -Math.cos(a) * r, d = -K.dist(x, z);
        if (d < 4) continue;
        const col = at(x, z);
        if (!col) continue;
        const k = test(col, d, r);
        if (!(k > rnd())) continue;
        const h = K.height(x, z), w = size();
        if (h > (far ? 420 * K.F.g : 38)) continue;
        if (far) {
          const e = 20, nx = K.height(x - e, z) - K.height(x + e, z), nz = K.height(x, z - e) - K.height(x, z + e), l = Math.hypot(nx, 2 * e, nz);
          slope.push(nx / l, 2 * e / l, nz / l);
        }
        T.push(m4.compose(new THREE.Vector3(x, h - .5 + (far ? G.tops(x, z, r) * .75 : 0), z), quat.setFromAxisAngle(up, rnd() * 6.28), new THREE.Vector3(w, w * (.8 + .4 * rnd()), w)).clone());
      }
      if (!T.length) return;
      const c = new THREE.Color();
      for (const [g, M] of parts) {
        const im = new THREE.InstancedMesh(g, M, T.length);
        T.forEach((q, i) => im.setMatrixAt(i, q));
        const paint = S => {      // on a hillside as dark as the slope they stand on
          for (let i = 0; i < T.length; i++) {
            const v = (.78 + .44 * ((i * 7919) % 101) / 101) * (far ? .34 + .92 * Math.max(0, slope[i * 3] * S.x + slope[i * 3 + 1] * S.y + slope[i * 3 + 2] * S.z) : 1);
            im.setColorAt(i, c.setRGB(v * (.92 + .16 * ((i * 31) % 17) / 17), v, v * .94));
          }
          im.instanceColor.needsUpdate = true;
        };
        if (tint) { paint(world.sun); if (far) im.userData.paint = paint; }
        im.frustumCulled = false; out.push(im);
      }
    };
    const k = SMALL ? .5 : 1, mix = p.trees || { leaf: 1 }, all = Object.values(mix).reduce((a, b) => a + b, 0),
      thick = d => d < 45 ? 1 : d < 150 ? .5 : 0, leaves = leafage.get(K.F.g) || leafage.set(K.F.g, foliage(world, K.F.g)).get(K.F.g);
    for (const n in mix)
      await put([[tree(n), leaves]], 3600 * k * mix[n] / all, () => (.8 + rnd() * .55) * (n === 'palm' ? .8 : 1), (col, d) => wood(col)
        ? thick(d)
        : d > 260 ? 0 : !town(col) ? d < 40 ? .16 : .015 : n === 'palm' || n === 'cypress' ? .04 : .015, true);
    /* up the hills, a tree that is only a few pixels high: conifers where the country has them, else round ones */
    const dark = ((mix.fir || 0) + (mix.cypress || 0) * .5 + (mix.pine || 0) * .3) / all;
    for (const [n, q] of [['spire', dark], ['tuft', 1 - dark]])
      if (q > .05) await put([[tree(n), leaves]], 9000 * k * q, () => .75 + rnd() * .7, col => wood(col) ? 1 : 0, true, 420);
    await put([[tree('bush'), leaves]], 1500 * k, () => .6 + rnd() * .9, (col, d) => d < 16 ? wood(col) ? 1 : town(col) ? .06 : .4 : 0, true);
    const walls = [];
    world.coastModels.House.traverse(o => { if (o.isMesh) { let M = brick.get(o); if (!M) { brick.set(o, M = o.material.clone()); M.fog = false; } walls.push([o.geometry, M]); } });
    await put(walls, 420 * k, () => .8 + rnd() * .6, (col, d) => town(col) && d > 14 ? d < 400 ? .9 : .2 : 0);
    return out;
  }
  /** Leaves let some light through, and what stands far off is paler. */
  function foliage(world, grow) {
    const M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, fog: false, side: THREE.DoubleSide });
    M.customProgramCacheKey = () => 'foliage';
    M.onBeforeCompile = S => {
      S.uniforms.uHaze = world.u.uHaze; S.uniforms.uGrow = { value: grow };
      S.fragmentShader = 'uniform vec3 uHaze; uniform float uGrow;\n' + S.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * .42; outgoingLight = mix(outgoingLight, uHaze, 1. - exp(-length(vViewPosition) / uGrow / 24000.) + .03 * smoothstep(300., 2500., length(vViewPosition)));\n#include <opaque_fragment>');
    };
    return M;
  }
  /** Trees of the country, about 10 m high: leaf, poplar, cypress, fir, pine (an umbrella on a bare trunk) and palm. */
  const forest = {};
  function tree(kind) {
    if (forest[kind]) return forest[kind];
    const P = [], N = [], C = [], c = new THREE.Color(); let s = 9;
    const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const tri = (a, b, d, na, nb, nd, ca, cb, cd) => {
      for (const [p, n, q] of [[a, na, ca], [b, nb, cb], [d, nd, cd]]) { P.push(...p); N.push(...n); C.push(q[0], q[1], q[2]); }
    }, bark = [.085, .062, .045];
    const trunk = (h, w) => {
      for (let i = 0; i < 5; i++) {
        const a = i * 1.2566, b = a + 1.2566, p = (t, y, k) => [Math.cos(t) * w * k, y, Math.sin(t) * w * k], n = t => [Math.cos(t), 0, Math.sin(t)];
        tri(p(a, 0, 1), p(a, h, .6), p(b, 0, 1), n(a), n(a), n(b), bark, bark, bark);
        tri(p(b, 0, 1), p(a, h, .6), p(b, h, .6), n(b), n(a), n(b), bark, bark, bark);
      }
    };
    const blob = (x, y, z, rx, ry, fine, col) => {
      const g = new THREE.IcosahedronGeometry(1, fine), q = g.attributes.position, seen = new Map(), at = i => {
        const v = [q.getX(i), q.getY(i), q.getZ(i)], k = v.map(t => t.toFixed(3)).join();
        if (!seen.has(k)) seen.set(k, .80 + .42 * rnd());
        const j = seen.get(k), n = [v[0], v[1] * .8 + .25, v[2]], l = Math.hypot(...n), up = .42 + .58 * clamp(v[1] * .5 + .55, 0, 1);
        return [[x + v[0] * rx * j, y + v[1] * ry * j, z + v[2] * rx * j], n.map(t => t / l), col.map(t => t * up * (.85 + .3 * rnd()))];
      };
      for (let i = 0; i < q.count; i += 3) { const [a, b, d] = [at(i), at(i + 1), at(i + 2)]; tri(a[0], b[0], d[0], a[1], b[1], d[1], a[2], b[2], d[2]); }
      g.dispose();
    };
    const small = (h, w, foot, col) => {
      const n = 5, ring = i => {
        const a = (i % n) / n * 6.2832, j = .82 + .36 * ((i % n * 7) % 5) / 5;
        return [Math.cos(a) * w * j, h * foot, Math.sin(a) * w * j];
      }, out = v => [v[0] / w * .8, .55, v[2] / w * .8], low = col.map(t => t * .62), high = col.map(t => t * 1.28);
      for (let i = 0; i < n; i++) {
        const a = ring(i), b = ring(i + 1); tri(a, [0, h, 0], b, out(a), [0, 1, 0], out(b), col, high, col);
        tri([a[0] * .55, 0, a[2] * .55], a, b, out(a), out(a), out(b), low, col, col);
      }
    };
    if (kind === 'tuft') small(9.4, 3.5, .46, [.028, .047, .014]); else if (kind === 'spire') small(12.5, 2.3, .16, [.017, .035, .015]);
    else if (kind === 'fir') {
      trunk(1.6, .22);
      for (let k = 0; k < 4; k++) {
        const y0 = 1.1 + k * 2.3, y1 = y0 + 4.1 - k * .35, w = 2.5 - k * .55;
        for (let i = 0; i < 7; i++) {
          const a = i * .8976 + k * .5, b = a + .8976, j = .85 + .3 * rnd(), p = t => [Math.cos(t) * w * j, y0, Math.sin(t) * w * j],
            n = t => [Math.cos(t) * .85, .5, Math.sin(t) * .85];
          tri(p(a), [0, y1, 0], p(b), n(a), [0, 1, 0], n(b), [.013, .034, .018], [.030, .066, .034], [.013, .034, .018]);
        }
      }
    }
    else if (kind === 'bush') { blob(0, .7, 0, 1.6, 1.3, 1, [.050, .088, .026]); blob(1.3, .5, .5, 1.1, .9, 0, [.062, .096, .030]); }
    else if (kind === 'palm') {
      trunk(8.2, .20);
      for (let i = 0; i < 9; i++) {
        const a = i * .698 + rnd() * .3, x = Math.cos(a), z = Math.sin(a), d = .9 + .5 * rnd(), w = .42,
          l = [[0, 8.2, 0], [x * 1.7, 8.9, z * 1.7], [x * 3.3, 8.2 - d * .6, z * 3.3], [x * 4.0, 7.2 - d, z * 4.0]], g0 = [.045, .085, .025],
          g1 = [.075, .125, .040];
        for (let k = 0; k < 3; k++) {
          const [p, q] = [l[k], l[k + 1]], w0 = [.1, w, w][k], w1 = [w, w, .05][k], S = (v, t) => [v[0] - z * t, v[1] - Math.abs(t) * .35, v[2] + x * t],
            up = [x * .2, .95, z * .2];
          tri(S(p, -w0), S(q, -w1), S(p, w0), up, up, up, g0, g1, g0);
          tri(S(p, w0), S(q, -w1), S(q, w1), up, up, up, g0, g1, g1);
        }
      }
    }
    else if (kind === 'pine') {
      trunk(6.6, .22); blob(0, 7.7, 0, 3.0, 1.25, 1, [.040, .075, .026]); blob(1.6, 7.0, .8, 1.7, .9, 0, [.036, .068, .024]);
      blob(-1.5, 7.2, -1.0, 1.7, .9, 0, [.036, .068, .024]);
    }
    else if (kind === 'cypress' || kind === 'poplar') {
      trunk(1.2, .18); const c1 = kind === 'poplar' ? [.052, .092, .026] : [.020, .044, .020];
      blob(0, 6.0, 0, kind === 'poplar' ? 1.5 : .95, 6.0, 1, c1);
    }
    else {
      trunk(3.2, .26); const c1 = kind === 'gum' ? [.066, .084, .042] : [.046, .086, .024]; blob(0, 5.9, 0, 2.9, 3.1, 1, c1);
      blob(1.8, 4.7, .9, 1.8, 1.6, 0, c1); blob(-1.7, 5.0, -1.1, 1.9, 1.7, 0, c1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    return forest[kind] = g;
  }
  /** Tall buildings of a city, plain boxes with lit and dark glass; a lighthouse where there is one. */
  function marks(world, p, K, bag) {
    const out = [], F = K.F, put = (o, x, z, y) => {
      const r = Math.hypot(x, z), k = r < NEAR ? 1 : (NEAR + (5300 - NEAR) * Math.min(1, (r - NEAR) / 60000)) / r;
      o.userData.far = [x, y, z, k];
    };
    if (p.towers) {
      let s = 5; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647, cv = document.createElement('canvas');
      cv.width = 64; cv.height = 128; const q = cv.getContext('2d'); q.fillStyle = '#9fb2bd'; q.fillRect(0, 0, 64, 128);
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 8; x++) {
          const b = 70 + rnd() * 80; q.fillStyle = `rgb(${b * .7},${b * .9},${b * 1.05})`;
          q.fillRect(x * 8 + 1, y * 4 + 1, 6, 2.4);
        }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; bag.push(t);
      const T = [];
      for (const [lon, lat, wide, n, lo, hi] of p.towers) {
        const [X, Z] = F.sea(lon, lat);
        for (let i = 0; i < n; i++) {
          const a = rnd() * 6.283, r = wide * F.g * Math.sqrt(rnd()) * .6, x = X + Math.cos(a) * r, z = Z + Math.sin(a) * r * 1.5;
          if (K.dist(x, z) > -10 && Math.hypot(x, z) < 12000 && K.dist(x, z) < 300) continue;
          T.push([x, z, 24 + rnd() * 26, lerp(lo, hi, Math.pow(rnd(), 1.8) * (1 - .4 * r / (wide * F.g)))]);
        }
      }
      const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0);
      const M = new THREE.ShaderMaterial({ uniforms: { uC: { value: t }, uSun: world.u.uSun, uHaze: world.u.uHaze, uGrow: { value: F.g } }, vertexShader: 'varying vec2 vUv; varying vec3 vN; varying float vD; void main(){ vUv = uv * vec2(1., 1.); vN = normalize(mat3(instanceMatrix) * normal); vec4 w = instanceMatrix * vec4(position, 1.); vD = length(w.xz - cameraPosition.xz); float s = min(1., 2600. / vD + .02); gl_Position = projectionMatrix * viewMatrix * vec4(mix(cameraPosition, w.xyz, s), 1.); }',
        fragmentShader: 'uniform sampler2D uC; uniform vec3 uSun, uHaze; uniform float uGrow; varying vec2 vUv; varying vec3 vN; varying float vD; void main(){ vec3 c = texture2D(uC, vUv).rgb * (.42 + .95 * max(0., dot(vN, uSun))); c = mix(c, uHaze, 1. - exp(-vD / uGrow / 16000.)); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
      const im = new THREE.InstancedMesh(g, M, T.length), m4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      T.forEach(([x, z, w, h], i) => im.setMatrixAt(i, m4.compose(new THREE.Vector3(x, Math.max(0, K.height(x, z)) - 2, z), quat.setFromAxisAngle(up, F.s), new THREE.Vector3(w * F.g, h * F.g, w * F.g * .9))));
      im.frustumCulled = false; im.userData.own = 1; im.userData.mat = M; out.push(im);
    }
    if (p.light) {
      const [x, z] = F.sea(...p.light), o = world.coastModels.Lighthouse.clone();
      if (Math.hypot(x, z) < 9000) {
        o.visible = true;
        o.traverse(q => { if (q.isMesh) { q.material = q.material.clone(); q.material.fog = false; bag.push(q.material); } });
        put(o, x, z, K.height(x, z) - .5); o.scale.setScalar(1.6 * F.g); o.userData.size = 1.6 * F.g; out.push(o);
      }
    }
    return out;
  }

  /** Builds the land of a place: { group, dist, away, tick, dispose }. */
  async function make(world, p) {
    const B = await read(p), [near, wide] = await Promise.all([taken(B.near), taken(B.wide)]), A = { near, wide }, K = chart(p, A), G = plants(A, K), group = new THREE.Group(), bag = []; await rest();
    group.add(await land(world, p, A, K, bag, G)); await rest(); const woods = await dress(world, p, A, K, G);
    await rest();
    for (const o of [...woods, ...marks(world, p, K, bag)]) group.add(o);
    const afar = group.children.filter(o => o.userData.far); let lit = world.sun.clone();
    return { p, group, dist: K.dist, away: K.away, F: K.F, /** What stands far off is drawn near and small. */ tick(eye) {
      for (const o of afar) {
        const [x, y, z, k] = o.userData.far; o.position.set(lerp(eye.x, x, k), lerp(eye.y, y, k), lerp(eye.z, z, k));
        o.scale.setScalar(o.userData.size * k);
      }
    },
      /** The weather may have changed since it was built: the light on the trees goes with the sun. */ light(sun) {
        if (sun.distanceTo(lit) < .02) return;
        lit = sun.clone(); for (const o of group.children) o.userData.paint?.(sun);
      },
      dispose() {
        for (const t of bag) t.dispose();
        group.traverse(o => {
          if (o.userData.own) o.geometry.dispose();
          if (o.isInstancedMesh) o.dispose();
          const m = o.userData.ground; if (m) { for (const k of ['uNC', 'uWC', 'uND', 'uWD']) m.uniforms[k].value = null; ground.push(m); } else if (o.userData.own || o.userData.mat) o.material.dispose();
        });
      } };
  }
  window.Shores = { read, make, chart, tree };
})();
