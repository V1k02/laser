/* The sailing club behind the main menu: how it is loaded, lit and drawn. Built in Blender by blender/club; js/ashore.js lets the player walk around in it.
 * Light from the sky, the lamps and the walls is baked. The sun is drawn here with a shadow map, so it can also light the player's own boat.
 * Sizes in metres. x east, y up, z south; the water is at y = 0. */
window.Marina = { load(game, tell) {
  const { start, wanted, pictures } = this; window.Marina = Object.assign(start(), { wanted, pictures });
  return window.Marina.load(game, tell);
}, start() {      // started when it is first wanted: Three.js is there by then
  'use strict';
  const P = window.Phys, D = Math.PI / 180, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
    clamp = (v, a, b) => Math.min(b, Math.max(a, v)), RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const AZ = 218 * D, EL = 13 * D, SUN = V(Math.cos(EL) * Math.cos(AZ), Math.sin(EL), -Math.cos(EL) * Math.sin(AZ)),
    SUNLIGHT = [7 * 1, 7 * .78, 7 * .52], WIND = 62 * D;     // the wind blows toward WIND, anticlockwise from east
  const SKY = 6;                                                        // the brightest value in the picture of the sky
  /* the buildings one can walk into, and the door of each: from, to, top; in its south wall, or in the west one. up: how much the eye opens up in there */
  const HOUSE = { x0: -9, x1: 3, z0: -16, z1: -8.5, door: [-3.95, -2.05, 3.65], up: 1.15 },
    STORE = { x0: -18.4, x1: -11.2, z0: -16.4, z1: -10, door: [-15.34, -14.26, 3.28], up: 1.9 },
    WORKS = { x0: 31, x1: 40, z0: -13, z1: -5.4, door: [-10.85, -7.55, 3.69], west: 1, up: 1.5 }, ROOMS = [HOUSE, STORE, WORKS];
  /** In which building: 0 outside, 1 the clubhouse, 2 the shop, 3 the boathouse. */
  const roomAt = (x, z) => ROOMS.findIndex(H => x > H.x0 && x < H.x1 && z > H.z0 && z < H.z1) + 1;

  /* ---------- shared by all shaders ---------- */
  const u = {
    uT: { value: 0 }, uSunD: { value: SUN }, uGo: { value: 1 }, uWind: { value: .35 }, uSky: { value: null }, uShore: { value: null },
    uOut: { value: null }, uIn: { value: null }, uPaths: { value: null }, uField: { value: new THREE.Vector4(-20, -26, 52, 26) },
    uMask: { value: null }, uMix: { value: null }, uMixN: { value: null }, uMixT: { value: V(1, 1, 1) }
  };
  const AIR = `uniform vec3 uSunD;
    vec3 airlight(vec3 d){ float s = max(dot(d, uSunD), 0.0); return vec3(.50, .58, .68) + vec3(1.0, .62, .30) * (.55 * pow(s, 5.0) + .5 * pow(s, 24.0)); }
    vec3 inAir(vec3 c, vec3 d, float far){ return mix(c, airlight(d), (1.0 - exp(-max(far - 6.0, 0.0) * .0015)) * .85); }`;
  const HEAVEN = `uniform sampler2D uSky, uShore; ${AIR}
    vec3 heaven(vec3 d, float shore){
      vec2 a = vec2(atan(d.z, d.x) * .159154943 + .5, asin(clamp(d.y, -1.0, 1.0)) * 57.2957795);
      vec3 c = texture2D(uSky, vec2(a.x, clamp((90.0 - a.y) / 95.625, .001, .999))).rgb; c *= c * ${SKY.toFixed(1)};
      float s = max(dot(d, uSunD), 0.0); c += vec3(1.0, .74, .45) * (.38 * pow(s, 30.0) + .9 * pow(s, 260.0) + 3.0 * pow(s, 1600.0)) + vec3(1.0, .82, .58) * 22.0 * smoothstep(.99984, .99997, s);
      if (shore > .5) { vec4 h = texture2D(uShore, vec2(a.x, clamp((6.8 - a.y) / 8.0, .002, .998))); h.rgb *= h.rgb * ${SKY.toFixed(1)}; c = mix(c, h.rgb, h.a * step(a.y, 6.75)); }
      return c; }`;

  /* ---------- materials ---------- */
  const patch = (m, key, f) => {
    m.onBeforeCompile = s => { Object.assign(s.uniforms, u, m.userData.u || {}); f(s); };
    m.customProgramCacheKey = () => key;
    return m;
  };
  const swap = (s, where, a, b) => { if (!s[where].includes(a)) console.warn('shader part missing:', a); s[where] = s[where].replace(a, b); };
  /** Baked light instead of the light of the surroundings, and only as much reflection as light gets there. kind: vertex, in, out (which light map) */
  function lit(m, o) {
    const { bake, nor, plain, ground, leaf, plant, glow, flag, inside, lawn, flat } = o, ref = inside ? .30 : .85;
    m.userData.u = { ...(o.u || {}) };
    return patch(m, 'club' + JSON.stringify({ ...o, u: 0 }), s => {
      swap(s, 'vertexShader', '#include <common>', `#include <common>
        ${flat ? 'uniform vec3 uFlat;' : 'attribute vec4 aC;'} ${bake === 'vertex' && !flat ? 'attribute vec4 aL;' : ''} ${bake === 'in' ? 'attribute vec2 aV;' : ''} uniform float uT, uGo, uWind; uniform vec4 uField; varying vec3 vT; varying vec2 vRM; varying vec3 vE; varying vec2 vLM; varying vec3 vW;`);
      swap(s, 'vertexShader', '#include <begin_vertex>', `vec3 transformed = position;
        ${flat ? 'vT = vec3(1.0); vRM = vec2(1.0, 0.0); vE = uFlat;' : `vT = aC.rgb * aC.rgb * 2.5; vRM = vec2(aC.a, ${bake === 'vertex' ? 'aL.a' : '0.0'}); vE = ${bake === 'vertex' ? 'aL.rgb * aL.rgb * 4.0' : 'vec3(1.0)'};`}
        vec4 pw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          pw = instanceMatrix * pw;
        #endif
        vW = (modelMatrix * pw).xyz;
        ${leaf ? `{ float a = aC.g, q = uT * 1.7 + vW.x * .35 + vW.z * .5; vec2 w = vec2(sin(q) + .5 * sin(q * 2.7 + vW.y * 1.7), cos(q * .8) + .5 * sin(q * 3.1 + vW.x)) * a * (.03 + .09 * uWind); transformed.xz += w; transformed.y += w.x * .3; vT = vec3(aC.r * 2.0, a, 0.0); }` : ''}
        ${flag ? `{ float a = uv.x, q = uT * (3.2 + 5.0 * uWind) - a * (7.0 - 2.0 * uWind) + uv.y * .9; float am = a * (.05 + .07 * uWind); transformed.z += sin(q) * am + sin(q * 1.9 + 1.0) * am * .35; float sag = (1.0 - smoothstep(.1, .75, uWind)) * .75; transformed.y -= a * a * sag * .8; transformed.x -= a * a * sag * .35; }` : ''}
        ${bake === 'in' ? 'vLM = vec2(aV.x, 1.0 - aV.y);' : bake === 'out' || lawn ? 'vLM = (vW.xz - uField.xy) / uField.zw;' : ''}`);
      swap(s, 'fragmentShader', '#include <common>', `#include <common>
        ${AIR} uniform float uT; uniform sampler2D uIn, uOut, uPaths, uMix, uMixN; uniform vec3 uMixT; varying vec3 vT; varying vec2 vRM; varying vec3 vE; varying vec2 vLM; varying vec3 vW; float gMask = 0.0;`);
      let map = '#include <map_fragment>\n';
      if (ground)
        map = `{ vec2 g = vW.xz; vec4 a = texture2D(map, vMapUv); a.rgb *= .82 + .36 * texture2D(map, g * .043).g / .2 * .5; vec3 b = texture2D(uMix, g / 1.5).rgb; vec3 cover = texture2D(uPaths, clamp(vLM, .001, .999)).rgb; gMask = smoothstep(.30, .70, cover.r + (b.g - .32) * .9);
        float slow = texture2D(map, g * .0117).g / .2 * .5, soil = smoothstep(.35, .65, cover.b + (b.g - .32) * .7); vec3 lawn = diffuseColor.rgb * a.rgb * mix(vec3(.92, 1.10, .50), vec3(1.16, 1.12, .46), clamp(slow * 1.6 - .3, 0.0, 1.0));      // greener here, drier there
        lawn = mix(lawn, lawn * vec3(.80, .82, .62), cover.g); diffuseColor.rgb = mix(mix(lawn, b * uMixT, gMask), b * vec3(.20, .135, .085), soil); gMask = max(gMask, soil); }\n`;
      if (leaf)
        map = `{ vec4 a = texture2D(map, vMapUv); a.a *= 1.0 + max(0.0, log2(length(fwidth(vMapUv) * vec2(2048.0, ${plant ? '2048.0' : '1024.0'}))) * .13); diffuseColor.a = a.a; diffuseColor.rgb *= a.rgb${lawn ? ' * vec3(1.0, .96, .62)' : ''}; }\n`;
      swap(s, 'fragmentShader', '#include <map_fragment>', map + (leaf ? '' : 'diffuseColor.rgb *= vT;'));
      swap(s, 'fragmentShader', '#include <roughnessmap_fragment>', `float roughnessFactor = roughness * vRM.x; ${nor ? 'vec3 tN = texture2D(normalMap, vNormalMapUv).xyz;' + (ground ? ' vec3 tM = texture2D(uMixN, vW.xz / 1.5).xyz; tN = mix(tN, tM, gMask);' : '') + ' roughnessFactor *= tN.z;' : ''}`);
      swap(s, 'fragmentShader', '#include <metalnessmap_fragment>', 'float metalnessFactor = max(metalness, vRM.y);');
      if (nor)
        swap(s, 'fragmentShader', '#include <normal_fragment_maps>', ground
          ? 'normal = normalize(normal + (viewMatrix * vec4((tN.x * 2.0 - 1.0) * .8, 0.0, (1.0 - tN.y * 2.0) * .8, 0.0)).xyz);'
          : 'vec3 mN = vec3(tN.xy * 2.0 - 1.0, 0.0); mN.z = sqrt(max(0.0, 1.0 - dot(mN.xy, mN.xy))); mN.xy *= normalScale; normal = normalize(tbn * mN);');
      if (leaf) swap(s, 'fragmentShader', '#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
      if (leaf || ground)
        swap(s, 'fragmentShader', '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= ' + (leaf ? '0.0; material.specularF90 = 0.0;' : '.35; material.specularF90 = .35;'));
      const light = bake === 'in' ? 'texture2D(uIn, vLM).rgb' : bake === 'out' || lawn ? 'texture2D(uOut, clamp(vLM, .002, .998)).rgb' : null;
      swap(s, 'fragmentShader', '#include <lights_fragment_maps>', `
        vec3 bk = ${light ? light : 'vE'}; ${light ? 'bk *= bk * 4.0;' : ''} ${leaf ? (lawn ? 'bk *= .55 + .45 * vT.r;' : `bk = vec3(.60, .66, .62) * ${plant ? '(.40 + .60 * vT.r)' : '(.26 + .74 * vT.r)'};`) : ''}
        #if defined( RE_IndirectDiffuse )
          ${nor ? '{ vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; bk *= clamp(1.0 + 1.1 * (dot(normal, up) - dot(nonPerturbedNormal, up)), .55, 1.5); }' : ''}
          iblIrradiance += bk * PI;
        #endif
        #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
          radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * ${leaf ? '0.0' : ground ? '.25' : `min(1.0, dot(bk, vec3(.3333)) / ${ref.toFixed(2)})`};
        #endif`);
      if (leaf) swap(s, 'fragmentShader', '#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float back = pow(max(dot(-geometryViewDir, (viewMatrix * vec4(uSunD, 0.0)).xyz), 0.0), 3.0); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, .86, .45) * back * vT.r * vT.r * ${lawn ? '.22' : plant ? '.34' : '.6'}; }`);
      if (ground)
        // grass and gravel do not shine like a wet road when one looks toward the sun
        swap(s, 'fragmentShader', '#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= .06;');
      if (glow) swap(s, 'fragmentShader', '#include <emissivemap_fragment>', `
        if (vT.g < .35 * vT.r) { vec2 q = vMapUv; float n = texture2D(map, vec2(q.x * .55, q.y * .35 + uT * .32)).g * .6 + texture2D(map, vec2(q.x * 1.3 + .4, q.y * .6 + uT * .55)).g * .5; float f = smoothstep(.0, .55, n * 2.1 + .35 - q.y * 1.25 - abs(q.x - .5) * .8); totalEmissiveRadiance = mix(vec3(.5, .05, .0), mix(vec3(3.2, .75, .08), vec3(5.0, 2.6, .8), smoothstep(.6, 1.0, f)), f) * (.85 + .15 * sin(uT * 9.0) * sin(uT * 5.3)); }
        else totalEmissiveRadiance = vT * vT * 3.4;`);
      swap(s, 'fragmentShader', '#include <opaque_fragment>', `outgoingLight = inAir(outgoingLight, normalize(vW - cameraPosition), length(vViewPosition));
        #include <opaque_fragment>`);
    });
  }

  /* ---------- loading ---------- */
  let S = null, busy = null;
  const how = game => {
    const small = window.Files.small || game.renderer.capabilities.maxTextureSize < 8192,
      aniso = Math.min(small ? 4 : 8, game.renderer.capabilities.getMaxAnisotropy());
    return { small, aniso };
  };
  const bitmap = async (f, add, pri) => createImageBitmap(new Blob([await window.Files.get(f, add, pri)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  /** An empty picture, so that the club can be built and its shaders made while the pictures are still on their way. */
  const frame = (aniso, { srgb = false, clampTo = false, mip = true } = {}) => {
    const t = new THREE.Texture(); t.flipY = false; t.premultiplyAlpha = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = clampTo ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.generateMipmaps = mip;
    t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = mip ? aniso : 1;
    return t;
  };
  /** Puts the picture into its frame and on the graphics card. A finer one takes the place of the one that was there. */
  async function fill(R, t, f, add, pri) {
    const b = await bitmap(f, add, pri);
    return turn(() => { if (t.version) t.dispose(); t.source = new THREE.Source(b); window.Files.lean(t, () => bitmap(f)); t.needsUpdate = true; R.initTexture(t); return t; });
  }
  const kindOf = n => ({ srgb: !n.endsWith('_n'), clampTo: n.startsWith('props') });
  /** The geometry of one mesh, as js/unpack.js left it. */
  function shape(q) {
    const g = new THREE.BufferGeometry(), set = (k, a, n, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, n, norm));
    set('position', q.P, 3); set('normal', q.n, 4, true); set('uv', q.U, 2); set('aC', q.c, 4, true);
    if (q.l) set('aL', q.l, 4, true);
    if (q.v) set('aV', q.v, 2, true);
    g.setIndex(new THREE.BufferAttribute(q.I, 1));
    return g;
  }
  const shapes = (man, parts) => new Map(man.meshes.map((m, i) => [m.name, shape(parts[i])]));
  async function load(game, tell = () => {}) {
    const { small, aniso } = how(game), R = game.renderer, F = window.Files, first = F.first.club || F.parcel('club');
    F.first.club = null;
    const man = await first.man, list = await window.Marina.pictures(man, small), tex = {},
      fixed = [
        ['uSky', `${small ? 'lo' : 'hi'}/sky`], ['uShore', `${small ? 'lo' : 'hi'}/shore`], ['uIn', 'light_in'], ['uOut', 'light_out'],
        ['uPaths', 'paths']
      ].map(([k, f]) => [k, `club/${f}.webp`]);
    const all = ['club/club.json', 'club/club.bin', ...fixed.map(q => q[1]), ...list.map(q => q.f)], total = all.reduce((s, f) => s + F.size(f), 0) || 1;
    let got = 0;
    const add = n => { got += n; tell(Math.min(.97, got / total)); };
    first.hear?.(add);
    const base = Promise.all(fixed.map(async ([k, f]) => {
      const t = frame(aniso, { clampTo: k !== 'uSky' && k !== 'uShore', mip: k === 'uPaths' });
      t.wrapT = THREE.ClampToEdgeWrapping; u[k].value = await fill(R, t, f, add);
    }));
    const pics = Promise.all(list.map(q => fill(R, tex[q.n] = frame(aniso, kindOf(q.n)), q.f, add)));
    pics.catch(() => {});
    const [parts] = await Promise.all([first.parts, base]);
    await build(game, man, shapes(man, parts), tex, small, pics); open = true; S.finer = finer(list.filter(q => q.fine)); tell(1); return S;
  }
  /** What stands far from where the player starts came in half size: from there it looks the same. Now that the club is open, the full size follows. */
  async function finer(list) {
    for (const q of list) window.Files.start(q.fine, 'low');
    for (const q of list) try { await fill(S.R, S.tex[q.n], q.fine); } catch (e) { console.warn(q.fine, e); }
  }
  /** What stands in the shop and in the boathouse comes in parcels of their own, once the club can be seen: nobody has to wait for them. props: the scanned things in it, eye: where one looks round for the shine. */
  const STOCK = {
    shop: { props: 'props2', light: 'light_store', eye: [-14.8, 2.75, -12.6] },
    works: { props: 'props4', light: 'light_works', eye: [35.4, 2.95, -7.4] }
  },
    roomOf = z => z === 'store' || z === 'storeglass' ? 'shop' : z === 'works' || z.startsWith('c_') ? 'works' : null;
  async function stock(id) {
    const { small, aniso } = how(S.game), Q = STOCK[id], q = small ? 'lo' : 'hi', P = window.Files.parcel(id), man = await P.man, tex = S.tex, R = S.R,
      all = [...window.Marina.wanted(man.mats), Q.props + '_c', Q.props + '_n'], light = frame(aniso, { clampTo: true, mip: false }),
      room = S.rooms[id];
    const [parts] = await Promise.all([
      P.parts, fill(R, light, `club/${Q.light}.webp`),
      ...all.map(n => tex[n] || fill(R, tex[n] = frame(aniso, kindOf(n)), `club/${q}/${n}.webp`))
    ]);
    const geos = shapes(man, parts), o = []; await rest(); Object.assign(S.man.mats, man.mats); room.light = light;
    for (const m of man.meshes)
      for (const x of S.hang([m], geos)) {
        x.visible = false; o.push(x); S.go(() => R.compile(x, S.cam, S.scene)); await rest();
      }      // not to be seen until its shaders are ready: the picture would wait for them
    try { await S.game.ready([]); } catch (e) { /* when first drawn, then */ }
    if (id === 'works' && window.Bench) await window.Bench.move(S, rest);
    for (const x of o) x.visible = true;
    room.all = o;
    S.sun.shadow.needsUpdate = true; room.env = await glint(...Q.eye); for (const M of room.own) M.envMap = room.env; return S;
  }
  /** A pause between two pieces of work. While the club loads there are few; once it is open the pieces are small and the pictures go first; and nothing is done at all while the player sails. */
  let lastRest = 0, open = false;
  const nap = ms => new Promise(r => setTimeout(r, ms)), rest = async () => {
    if (performance.now() - lastRest >= (open ? 5 : 12)) { await nap(open ? 20 : 0); lastRest = performance.now(); }
    while (open && (!window.Ashore.on || S && !awake())) await nap(400);
  };
  /** Many pictures may arrive together: they go to the graphics card one after the other. */
  let line = Promise.resolve(); const turn = f => { const p = line.then(rest).then(f); line = p.catch(() => {}); return p; };

  /* ---------- the scene ---------- */
  const LIVELY = {
    sloop: [.018, .010, .35, 1.1], day: [.022, .022, .35, 1.6], rib: [.020, .016, .35, 1.9], tender: [.022, .030, .35, 2.2]
  };       // rise, roll, phase, speed
  const HULLS = [0xf4f3ee, 0x24476b, 0xf1efe8, 0xffffff, 0x7d1f1b, 0xffffff, 0xe9e6dc, 0xf4f3ee, 0xffffff, 0x2a5148, 0xf4f3ee, 0x24476b];
  async function build(game, man, geos, tex, small, pics) {
    const R = game.renderer, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(66, 1, .08, 4000), kit = {}; cam.rotation.order = 'YXZ';
    u.uMix.value = tex.gravel_floor_02_c; u.uMixN.value = tex.gravel_floor_02_n; u.uMixT.value.set(...man.mats.ground.mixtint); u.uField.value.set(...man.mask);
    const sun = new THREE.DirectionalLight(new THREE.Color(1, SUNLIGHT[1] / 7, SUNLIGHT[2] / 7), 7); scene.add(sun, sun.target);
    sun.castShadow = true; const N = small ? 2048 : 4096; sun.shadow.mapSize.set(N, N / 2);
    Object.assign(sun.shadow.camera, { left: -38, right: 38, bottom: -13, top: 15, near: 10, far: 175 });
    sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; sun.shadow.radius = 1.4; sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
    S = {
      game, man, R, scene, cam, sun, small, kit, boats: [], flags: [], boards: {}, exposure: .62, t: 0, inside: 0, tex, own: new Set(),
      rooms: { shop: { own: new Set(), all: null }, works: { own: new Set(), all: null } }, room: []
    };
    shade(5);
    /* sky */
    const sky = S.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.ShaderMaterial({
      uniforms: { ...u, uShow: { value: 1 } }, side: THREE.BackSide, depthWrite: false, depthTest: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `${HEAVEN} uniform float uShow; varying vec3 vD; void main(){ gl_FragColor = vec4(heaven(normalize(vD), uShow), 1.0); #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }`.replace(/ #include/g, '\n#include')
    }));
    sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
    /* the light of the sky, for reflections */
    const pm = new THREE.PMREMGenerator(R), quad = S.quad = new Quad(),
      em = () => new THREE.ShaderMaterial({
        uniforms: u, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `${HEAVEN} varying vec2 vU; void main(){ float a = (vU.x - .5) * 6.2831853, e = (vU.y - .5) * 3.14159265; vec3 d = vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)); vec3 c = min(heaven(d, 1.0), vec3(9.0)); gl_FragColor = vec4(mix(vec3(.16, .17, .15), c, smoothstep(-.03, .01, d.y)), 1.0); }`
      });
    S.heaven = () => {
      const eq = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType }), m = em(), old = R.getRenderTarget();
      R.setRenderTarget(eq); quad.draw(R, m); R.setRenderTarget(old); eq.texture.mapping = THREE.EquirectangularReflectionMapping;
      const t = pm.fromEquirectangular(eq.texture).texture; eq.dispose(); m.dispose(); return t;
    };
    S.env = S.heaven(); scene.environment = S.env;
    /* materials */
    const cache = new Map(), mat = (m, inst) => {
      const store = roomOf(m.zone), inside = !!store || m.zone === 'inside', kind = m.mat.replace(/props[234]/, 'props'),
        bake = m.lm ? 'in' : ['ground', 'pave', 'slip'].includes(kind) && !inside ? 'out' : 'vertex',
        key = [kind, bake, inside, m.mat, store, inst, m.zone === 'lawn' || kind === 'plain' && m.zone === 'house' && m.zone].join();
      if (cache.has(key)) return cache.get(key);
      const d = man.mats[kind] || {},
        o = {
          bake, inside, nor: !!(d.nor || kind === 'props'), ground: kind === 'ground', leaf: kind === 'leaf' || kind === 'plant',
          plant: kind === 'plant', lawn: m.zone === 'lawn', glow: kind === 'glow',
          ...(store && m.lm ? { u: { uIn: { value: S.rooms[store].light } } } : {})
        },
        p2 = m.mat;
      let M;
      if (kind === 'glass')
        M = new THREE.MeshStandardMaterial({ color: 0x9fb4b4, roughness: .06, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
      else {
        M = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
        if (kind === 'props') { M.side = THREE.DoubleSide; M.map = tex[p2 + '_c']; M.normalMap = tex[p2 + '_n']; M.normalScale.set(.9, -.9); }
        if (d.map) M.map = tex[d.map + '_c'];
        if (d.nor) { M.normalMap = tex[d.nor + '_n']; M.normalScale.set(d.bump, -d.bump); }
        if (d.tint) M.color.setRGB(...d.tint);
        if (o.leaf) { M.map = kind === 'plant' ? tex.plants : tex.leaves; M.alphaTest = .42; M.side = THREE.DoubleSide; M.alphaToCoverage = true; }
        if (kind === 'glow') { M.map = tex.gravel_floor_02_c; M.color.set(0); }
        if (d.two) M.side = THREE.DoubleSide;
        if (kind === 'plain' && m.zone === 'house') M.side = THREE.DoubleSide;
        lit(M, o);
      }
      if (!o.leaf) M.shadowSide = THREE.DoubleSide; M.envMap = S.env; if (inside) (store ? S.rooms[store].own : S.own).add(M); cache.set(key, M); return M;
    };
    const far = o => { o.layers.set(1); };                               // layer 1: not worth a place in the reflection
    S.hang = (meshes, geos) => meshes.filter(m => !m.zone.startsWith('b_')).map(m => {
      const g = geos.get(m.name), kind = m.mat, store = roomOf(m.zone), o = new THREE.Mesh(g, mat(m)); o.name = m.name;
      o.matrixAutoUpdate = false; o.receiveShadow = kind !== 'glow';
      o.castShadow = !['glass', 'glow', 'ground'].includes(kind) && !['lawn', 'meadow', 'wood'].includes(m.zone);
      if (['leaf', 'plant'].includes(kind) && o.castShadow)
        o.customDepthMaterial = new THREE.MeshDepthMaterial({
          depthPacking: THREE.RGBADepthPacking, map: kind === 'plant' ? tex.plants : tex.leaves, alphaTest: .42, side: THREE.DoubleSide
        });
      if (kind === 'glass') o.renderOrder = 5;
      if (store || m.zone === 'inside' || m.zone === 'lawn'
        || /rope|yard.props|yard.plain|house.props|house.iron|meadow|wood.bark|garden.(props3|iron|canvas|varnish|oak|steel)/.test(m.name))
        far(o);
      if (m.zone === 'inside') S.room.push(o);
      scene.add(o); S[m.name] = o;
      return o;
    });
    S.hang(man.meshes, geos);
    S['house.plain'].material.shadowSide = THREE.DoubleSide;
    /* boats: every pattern once, drawn at all its places */
    const kinds = {}; man.copies.forEach((c, i) => (kinds[c.kind] ??= []).push({ ...c, i }));
    for (const k in kinds) for (const m of man.meshes.filter(m => m.zone === 'b_' + k)) {
      const L = kinds[k], o = new THREE.InstancedMesh(geos.get(m.name), mat(m, 1), L.length); o.frustumCulled = false;
      o.castShadow = o.receiveShadow = true; o.name = m.name;
      if (m.mat === 'hull' || m.mat === 'hue') { const c = new THREE.Color(); L.forEach((q, j) => o.setColorAt(j, c.set(q.c ?? HULLS[q.i % HULLS.length]))); }
      scene.add(o); S.boats.push({ o, L, live: LIVELY[k] });
    }
    moor(0);
    /* the water */
    water(small);
    shafts(man);
    flags(man);
    gulls(); butterflies();
    await own(game, man);
    S.post = post(small); S.pm = pm; if (window.Ashore) window.Ashore.dress(S);
    const tm = R.toneMapping, go = S.go = (f, plain) => {
      const t = R.getRenderTarget();
      if (!plain) { R.setRenderTarget(S.post.main); R.toneMapping = THREE.NoToneMapping; }
      try { return f(); } finally { R.setRenderTarget(t); R.toneMapping = tm; }
    };
    /* the shaders are made while the last pictures arrive: all at once, side by side. The mirror and the shine of the rooms need them without the colours of the screen, and at low quality the screen draws with them */
    const made = Promise.all([
      go(() => R.compileAsync(scene, cam)), ...(game.ui.gfx === 'low' ? [go(() => R.compileAsync(scene, cam), true)] : [])
    ]).catch(() => { /* they are then made when first drawn */ });
    await Promise.all([made, pics]);
    /* what the lamp-lit room looks like in shiny things */
    S.envIn = await glint(-3, 3.0, -12.2); for (const M of S.own) M.envMap = S.envIn;
  }
  /** The shadows cover 76 m along the shore: the yard, or the meadow west of it, wherever the player is. */
  function shade(x) {
    const { sun } = S;
    if (S.shadeAt === x) return;
    S.shadeAt = x; sun.position.copy(SUN).multiplyScalar(90).add(V(x, 2, x < 0 ? -6 : -2));
    sun.target.position.set(x, 2, x < 0 ? -6 : -2); sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    sun.shadow.needsUpdate = true;
  }
  /** What a room looks like all round, for shiny things in it: six pictures, one at a time. */
  async function glint(x, y, z) {
    const { R, scene, pm } = S, cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false }),
      cc = new THREE.CubeCamera(.1, 200, cube);
    await rest(); cc.position.set(x, y, z); cc.coordinateSystem = R.coordinateSystem; cc.updateCoordinateSystem();
    cc.updateMatrixWorld(true);
    const plain = f => {
      const t = R.getRenderTarget(), tm = R.toneMapping; R.toneMapping = THREE.NoToneMapping;
      try { return f(); } finally { R.setRenderTarget(t); R.toneMapping = tm; }
    };
    for (let i = 0; i < 6; i++) {
      cc.children[i].layers.enable(1);
      plain(() => { R.setRenderTarget(cube, i); R.render(scene, cc.children[i]); });
      if (open) lastRest = 0;
      await rest();
    }
    const t = plain(() => pm.fromCubemap(cube.texture).texture); cube.dispose();
    return t;
  }
  function moor(t) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), one = V(1, 1, 1), p = V();
    for (const { o, L, live } of S.boats) {
      if (!live && t) continue;
      L.forEach((c, j) => {
        const k = c.i * 1.7, a = live && t ? Math.sin(t * live[3] * .8 + k) : 0, b = live && t ? Math.sin(t * live[3] * .53 + k * 2) : 0;
        q.setFromEuler(e.set(a * (live ? live[1] : 0), c.a, b * (live ? live[1] * .35 : 0)));
        o.setMatrixAt(j, M.compose(p.set(c.x, c.y + b * (live ? live[0] : 0), c.z), q, one));
      });
      o.instanceMatrix.needsUpdate = true;
    }
  }

  /* ---------- water: small waves in a picture made here, the mirrored club, the sun in every ripple ---------- */
  function water(small) {
    const N = 256, H = new Float32Array(N * N), rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    for (let k = 0; k < 46; k++) {
      const w = 2 + rnd() * rnd() * 26, a = WIND + (rnd() + rnd() - 1) * 1.5, i = Math.round(w * Math.cos(a)), j = Math.round(-w * Math.sin(a)),
        ph = rnd() * 6.283, am = 1 / Math.max(1, Math.hypot(i, j)) ** 1.15;
      if (!i && !j) continue;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] += am * Math.sin((i * x + j * y) / N * 6.2831853 + ph);
    }
    const d = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const o = (y * N + x) * 4, h = (a, b) => H[((b + N) % N) * N + (a + N) % N];
        d[o] = clamp(128 + (h(x + 1, y) - h(x - 1, y)) * 210, 0, 255);
        d[o + 1] = clamp(128 + (h(x, y + 1) - h(x, y - 1)) * 210, 0, 255);
        d[o + 2] = clamp(128 + H[y * N + x] * 60, 0, 255); d[o + 3] = 255;
      }
    const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
    const rt = S.mirror = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples: small ? 0 : 2 }),
      w = S.w = { uRip: { value: t }, uRef: { value: rt.texture }, uRM: { value: new THREE.Matrix4() }, uMir: { value: 1 } };
    const g = new THREE.PlaneGeometry(8000, 4000, 1, 1).rotateX(-Math.PI / 2).translate(0, 0, 1994),
      m = new THREE.ShaderMaterial({ transparent: true, uniforms: { ...u, ...w }, vertexShader: 'varying vec3 vW; uniform mat4 uRM; varying vec4 vR; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; vR = uRM * p; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: `${HEAVEN} uniform sampler2D uRip, uRef; uniform float uT, uMir, uWind; varying vec3 vW; varying vec4 vR;
      void main(){ vec3 E = vW - cameraPosition; float far = length(E); vec3 d = E / far; vec2 p = vW.xz, w = vec2(${Math.cos(WIND).toFixed(4)}, ${(-Math.sin(WIND)).toFixed(4)});
        vec2 a = texture2D(uRip, p * .19 - w * uT * .040).xy, b = texture2D(uRip, p.yx * .083 + vec2(.3, .7) - w.yx * uT * .022).yx, c = texture2D(uRip, p * .021 - w * uT * .008).xy, f = texture2D(uRip, p * .57 + w.yx * uT * .06).xy;
        float puff = .55 + .75 * smoothstep(.35, .75, texture2D(uRip, p * .0042 - w * uT * .0022).z), lee = mix(.55, 1.0, smoothstep(2.0, -14.0, -p.y - 14.0)), wd = (.45 + 1.25 * uWind) * puff * lee;
        vec2 n = ((a - .502) * .55 + (b - .502) * .75 + (c - .502) * .6 + (f - .502) * .35 * exp(-far * .05)) * wd * .42; n *= mix(1.0, .55, smoothstep(20.0, 300.0, far));
        vec3 N = normalize(vec3(-n.x, 1.0, -n.y)), I = reflect(d, N); I.y = abs(I.y) + .004; I = normalize(I);
        float cs = max(dot(-d, N), 0.0), F = .02 + .98 * pow(1.0 - max(cs, .02), 5.0); F = min(F, .86 - .28 * smoothstep(30.0, 500.0, far) * uWind);
        vec3 sky = heaven(I, 1.0), R = sky; sky = min(sky, vec3(5.0)); if (uMir > .5) { vec2 q = vR.xy / vR.w + n * vec2(.55, 1.1) * (.35 + 3.0 / (3.0 + far)); vec4 r = texture2D(uRef, q); R = mix(sky, r.rgb, r.a); } else R = sky;
        float shoal = exp(-max(p.y, 0.0) * .16); vec3 deep = mix(vec3(.010, .034, .040), vec3(.052, .085, .062), shoal) * (.8 + .5 * max(N.y, 0.0)); deep += vec3(.10, .10, .045) * pow(max(dot(d, -uSunD) * .5 + .5, 0.0), 2.0) * .22;
        float s = max(dot(reflect(d, normalize(vec3(-n.x * 1.6, 1.0, -n.y * 1.6))), uSunD), 0.0), gl = pow(s, 420.0) * 9.0 + pow(s, 2400.0) * 60.0;
        vec3 col = mix(deep, R, F) + vec3(1.0, .74, .44) * gl * (uMir > .5 ? .45 + .55 * step(.02, F) : 1.0) * .6; col = inAir(col, d, far * .55); float deepness = p.x > 10.42 && p.x < 14.78 ? (p.y - 1.54) * .155 : 9.0; gl_FragColor = vec4(col, mix(smoothstep(-.01, .05, deepness) * .45 + .55 * smoothstep(.05, .55, deepness), 1.0, F));      // over the slipway the water is shallow, and one can see the concrete
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    S.water = new THREE.Mesh(g, m); S.water.frustumCulled = false; S.water.renderOrder = 1; S.rcam = new THREE.PerspectiveCamera(); S.scene.add(S.water);
  }
  const clip = new THREE.Plane(), c4 = new THREE.Vector4(), q4 = new THREE.Vector4();
  function reflect() {
    const { R, cam, rcam, scene, mirror } = S, C = cam.matrixWorld; if (cam.position.y < .1) return;
    const p = V().setFromMatrixPosition(C), f = V(0, 0, -1).transformDirection(C), up = V(0, 1, 0).transformDirection(C); p.y *= -1; f.y *= -1; up.y *= -1;
    rcam.position.copy(p); rcam.up.copy(up); rcam.lookAt(p.clone().add(f)); rcam.updateMatrixWorld();
    rcam.projectionMatrix.copy(cam.projectionMatrix); rcam.matrixWorldInverse.copy(rcam.matrixWorld).invert();
    S.w.uRM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(rcam.projectionMatrix).multiply(rcam.matrixWorldInverse);
    clip.set(V(0, 1, 0), .02).applyMatrix4(rcam.matrixWorldInverse);
    c4.set(clip.normal.x, clip.normal.y, clip.normal.z, clip.constant); const P = rcam.projectionMatrix.elements;
    q4.set((Math.sign(c4.x) + P[8]) / P[0], (Math.sign(c4.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    c4.multiplyScalar(2 / c4.dot(q4)); P[2] = c4.x; P[6] = c4.y; P[10] = c4.z + 1; P[14] = c4.w;
    S.water.visible = S.sky.visible = false; const ca = R.getClearAlpha(), cc = R.getClearColor(new THREE.Color());
    R.setRenderTarget(mirror); R.setClearColor(0, 0); R.clear(); R.render(scene, rcam); R.setClearColor(cc, ca);
    S.water.visible = S.sky.visible = true;
  }

  /* ---------- sunlight that shows in the air of the room ---------- */
  function shafts() {
    const g = new THREE.BufferGeometry(), P = [], U = [], I = [], dir = SUN.clone().multiplyScalar(-1);
    const beam = (H, a, b, z0, z1, n, full) => {
      for (let i = 0; i < n; i++) {
        const t = (i + .5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, k = P.length / 3,
          len = Math.min(full, ((dir.x > 0 ? H.x1 : H.x0) - x) / dir.x - .05, ((dir.z > 0 ? H.z1 : H.z0) - z) / dir.z - .05);      // not through the far wall
      for (const [y, l, v] of [[z0, 0, 0], [z1, 0, 1], [z1, len, 1], [z0, len, 0]]) {
        P.push(x + dir.x * l, y + dir.y * l, z + dir.z * l); U.push(l / len, v, i);
      }
      I.push(k, k + 1, k + 2, k, k + 2, k + 3);
    } };
    beam(HOUSE, [-8.84, -9.8], [-8.84, -11.5], 2.35, 3.5, 9, 4.6);
    beam(HOUSE, [-3.9, -8.66], [-2.1, -8.66], 1.45, 3.0, 9, 4.2);
    for (const x of [-17.78, -13.92]) beam(STORE, [x, -10.06], [x + 2.1, -10.06], 1.75, 3.22, 7, 3.4);
    for (const x of [33.7, 35.7]) beam(WORKS, [x, -5.46], [x + 1.14, -5.46], 2.27, 3.25, 6, 3.6);
    beam(WORKS, [31.06, -7.75], [31.06, -10.65], 1.3, 3.6, 11, 4.4);
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv3', new THREE.Float32BufferAttribute(U, 3)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ uniforms: { ...u, uRip: S.w.uRip }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 uv3; varying vec3 vU, vW; void main(){ vU = uv3; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uT; uniform sampler2D uRip; uniform vec3 uSunD; varying vec3 vU, vW; void main(){ vec2 q = clamp(vU.xy, 0.0, 1.0); /* with smoothed edges the values run a little past the end, and pow() of less than nothing is a black speck */ vec3 d = normalize(vW - cameraPosition); float dust = texture2D(uRip, vU.xy * vec2(.6, .35) + vec2(uT * .006, vU.z * .17 + uT * .004)).z, e = smoothstep(0.0, .12, q.y) * (1.0 - smoothstep(.88, 1.0, q.y)) * pow(max(1.0 - q.x, 0.0), 1.4) * smoothstep(0.0, .03, q.x); float ph = .30 + .55 * pow(max(dot(d, uSunD), 0.0), 3.0); gl_FragColor = vec4(vec3(1.0, .76, .46) * e * ph * (.35 + 1.1 * dust) * .042, 1.0); }` });
    const o = new THREE.Mesh(g, m); o.layers.set(1); o.renderOrder = 6; S.scene.add(o); S.shafts = o;
  }

  /* ---------- flags ---------- */
  function flags(man) {
    const pl = man.places, make = (p, w, h, draw) => {
      const c = document.createElement('canvas'); c.width = 384; c.height = Math.round(384 * h / w);
      draw(c.getContext('2d'), c.width, c.height); const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const g = new THREE.PlaneGeometry(1, 1, 22, 8); g.translate(.5, -.5, 0); g.scale(w, h, 1);
      const m = lit(new THREE.MeshStandardMaterial({ map: t, roughness: .95, side: THREE.DoubleSide }), { bake: 'vertex', flat: true, flag: true, u: { uFlat: { value: V(.62, .70, .82) } } });
      m.envMap = S.env; m.envMapIntensity = .3;
      const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.y = WIND; o.castShadow = false; S.scene.add(o); S.flags.push(o);
    }, wave = (g, w, h, n, y, a) => {
      g.beginPath();
      for (let i = 0; i <= 40; i++) { const x = w * (.5 + (i / 40 - .5) * n); g[i ? 'lineTo' : 'moveTo'](x, h * y + Math.sin(i / 40 * Math.PI * 5) * h * a); }
      g.stroke();
    };
    make(pl.flag_top, 1.45, .92, (g, w, h) => {
      g.fillStyle = '#0d4754'; g.fillRect(0, 0, w, h); g.fillStyle = '#f3f1ea'; g.fillRect(0, h * .44, w, h * .12);
      g.beginPath(); g.arc(w * .42, h * .5, h * .33, 0, 7); g.fill(); g.strokeStyle = '#0f5a68'; g.lineWidth = h * .045;
      g.lineCap = 'round'; g.save(); g.beginPath(); g.arc(w * .42, h * .5, h * .27, 0, 7); g.clip();
      g.translate(-w * .08, 0); wave(g, w, h, .62, .48, .035); wave(g, w, h, .5, .60, .035);
      wave(g, w, h, .4, .71, .03); g.restore(); g.fillStyle = '#c93a16'; g.beginPath();
      g.arc(w * .47, h * .33, h * .07, 0, 7); g.fill();
    });
    make(pl.flag_left, 1.2, .8, (g, w, h) => {
      ['#f7f6f2', '#1f4fa3', '#d2232a'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, h * i / 3, w, h / 3 + 1); });       // Slovakia
      const s = h * .62, x = w * .30, y = h * .5, sh = k => {
        g.beginPath(); g.moveTo(x - s * .4 * k, y - s * .5 * k); g.lineTo(x + s * .4 * k, y - s * .5 * k);
        g.lineTo(x + s * .4 * k, y + s * .02 * k);
        g.quadraticCurveTo(x + s * .36 * k, y + s * .4 * k, x, y + s * .58 * k);
        g.quadraticCurveTo(x - s * .36 * k, y + s * .4 * k, x - s * .4 * k, y + s * .02 * k); g.closePath();
      };
      g.fillStyle = '#fff'; sh(1.12); g.fill(); g.fillStyle = '#d2232a'; sh(1); g.fill(); g.save(); sh(1); g.clip();
      g.fillStyle = '#1f4fa3';
      for (const [dx, r] of [[-.24, .19], [.24, .19], [0, .25]]) { g.beginPath(); g.arc(x + dx * s, y + s * .5, r * s, 0, 7); g.fill(); }
      g.fillStyle = '#fff'; g.fillRect(x - s * .045, y - s * .42, s * .09, s * .72);
      g.fillRect(x - s * .17, y - s * .31, s * .34, s * .08); g.fillRect(x - s * .23, y - s * .13, s * .46, s * .08);
      g.restore(); });
    make(pl.flag_right, 1.2, .8, (g, w, h) => {
      g.fillStyle = '#0b3f9c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd21f';
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6, x = w / 2 + Math.sin(a) * h / 3, y = h / 2 - Math.cos(a) * h / 3; g.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = h / 18 * (k % 2 ? .382 : 1), b = k * Math.PI / 5;
          g[k ? 'lineTo' : 'moveTo'](x + Math.sin(b) * r, y - Math.cos(b) * r);
        }
        g.fill();
      }
    });
  }

  /* ---------- a few gulls ---------- */
  function gulls() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      .26, 0, 0, -.22, 0, 0, .05, .02, .02, .10, 0, .02, -.10, 0, .02, .02, .06, .34, .10, 0, .02, .02, .06, .34, .12, .06, .34, .12, .06,
      .34, .02, .06, .34, -.06, .02, .68, .10, 0, -.02, -.10, 0, -.02, .02, .06, -.34, .10, 0, -.02, .02, .06, -.34, .12, .06, -.34,
      .12, .06, -.34, .02, .06, -.34, -.06, .02, -.68
    ], 3));
    const m = new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide,
      vertexShader: 'uniform float uT; varying float vS; void main(){ vec4 c = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = uT * 5.2 + c.x * .0 + instanceMatrix[1][1] * 40.0 + float(gl_InstanceID) * 2.1, w = abs(position.z); vec3 p = position; float beat = smoothstep(-.2, .5, sin(uT * .5 + float(gl_InstanceID) * 1.9)); p.y += w * sin(k) * .55 * beat + w * .10; vS = .75 + .5 * p.y - .3 * step(.6, w); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }',
      fragmentShader: 'varying float vS; void main(){ gl_FragColor = vec4(vec3(.95, .90, .84) * vS, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
    });
    S.gulls = new THREE.InstancedMesh(g, m, 5); S.gulls.frustumCulled = false; S.gulls.layers.set(1); S.scene.add(S.gulls);
  }
  function fly(t) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
    for (let i = 0; i < 5; i++) {
      const r = 13 + i * 5, w = (.16 + .02 * i) * (i % 2 ? -1 : 1), a = t * w + i * 1.3, k = Math.sign(w);
      q.setFromEuler(e.set(-k * .35, -a - k * Math.PI / 2, 0));
      S.gulls.setMatrixAt(i, M.compose(V(Math.cos(a) * r - 4 + i * 5, 10 + i * 1.6 + Math.sin(t * .3 + i) * 1.2, Math.sin(a) * r + 16 - i * 2), q, V(1, 1, 1)));
    }
    S.gulls.instanceMatrix.needsUpdate = true;
  }

  /* ---------- butterflies over the flowers: each stays near its own bed or patch ---------- */
  const PATCHES = [
    [-28.5, -4.0], [-33, -8.8], [-26.5, -9.2], [-41, -10.4], [6.6, -3.9], [-23.6, -11], [-30.5, -13], [-7, -21], [-21, -8.6], [.8, -20.6],
    [-28, -7.6], [12.5, -24.2]
  ];
  function butterflies() {
    const g = new THREE.BufferGeometry(), P = [], w = [[0, .012], [.026, .030], [.034, .012], [.022, -.002], [.026, -.022], [.010, -.026], [0, -.008]];
    for (const s of [1, -1]) for (let i = 1; i < w.length - 1; i++) P.push(...[w[0], w[i], w[i + 1]].flatMap(([x, z]) => [x * s, 0, -z]));
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide,
      vertexShader: 'uniform float uT; varying vec3 vC; varying vec2 vP; void main(){ vP = position.xz; float i = float(gl_InstanceID), a = sin(uT * (15.0 + mod(i, 3.0) * 2.0) + i * 2.0) * .85 + .45, s = sign(position.x), w = abs(position.x); vec3 p = vec3(s * w * cos(a), w * sin(a), position.z); float k = mod(i, 3.0); vC = (k < .5 ? vec3(.95, .93, .86) : k < 1.5 ? vec3(.95, .78, .16) : vec3(.30, .46, .92)) * (.75 + .35 * sin(a)); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }',
      fragmentShader: 'varying vec3 vC; varying vec2 vP; void main(){ float w = abs(vP.x), edge = smoothstep(.0215, .0275, w + abs(vP.y) * .12), body = 1.0 - smoothstep(.0012, .0024, w), spot = 1.0 - smoothstep(.0022, .0032, length(vec2(w - .0165, vP.y + .010))); gl_FragColor = vec4(mix(vC * 1.3, vec3(.05, .04, .035), clamp(edge * .85 + body + spot * .7, 0.0, 1.0)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'
    });
    S.wings = new THREE.InstancedMesh(g, m, PATCHES.length); S.wings.frustumCulled = false; S.wings.layers.set(1); S.scene.add(S.wings);
  }
  function flutter(t) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), at = (i, t) => {
      const [x, z] = PATCHES[i], k = i * 1.7, r = i === 4 ? .8 : 1.5;
      return V(x + r * (Math.sin(t * .43 + k) + .45 * Math.sin(t * 1.13 + k * 2)), 1.85 + .28 * Math.sin(t * .71 + k) + .13 * Math.sin(t * 2.9 + k) + (z < -18 ? .15 : 0), z + r * (Math.cos(t * .37 + k * 1.3) + .4 * Math.cos(t * 1.31 + k)));
    };
    for (let i = 0; i < PATCHES.length; i++) {
      const p = at(i, t), n = at(i, t + .08); q.setFromEuler(e.set(.25, Math.atan2(p.x - n.x, p.z - n.z), 0));
      S.wings.setMatrixAt(i, M.compose(p, q, V(1.15, 1.15, 1.15)));
    }
    S.wings.instanceMatrix.needsUpdate = true;
  }

  /* ---------- the player's own boat, rigged, on its trolley ---------- */
  async function own(game, man) {
    const [x, y, z, a] = man.places.live, g = S.berth = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = a; S.scene.add(g); g.updateMatrixWorld(true);
    const o = game.view.opt, v = S.boat = new BoatView({ scene: g, sun: SUN, cam: S.cam, u: game.world.u }, game.models, { ...o });
    v.wake.update = () => {};
    v.wake.mesh.visible = false; v.close = true;
    v.g.children[1].visible = false; v.board.visible = v.rudder.visible = v.ext.visible = false;
    v.sailor.pose = function () { this.handA.set(-.12, .43, -.52); this.handF.set(-.22, .25, -.05); };
    v.grime(game.care.p); v.b = new P.Boat({ x: 0, z: 0, heading: Math.PI / 2, rig: o.rig }); v.b.y = 0; S.fit = o.rig;
    const keep = new Set();
    g.traverse(m => { if (m.isMesh) { m.frustumCulled = false; keep.add(m); } });
  }
  function shake(dt) {
    const v = S.boat, b = v.b, G = S.game, w = u.uWind.value, t = S.t, c = b.ctl;
    if (b.rig.id !== G.me.rig.id) { b.rig = P.RIGS[G.me.rig.id]; S.sun.shadow.needsUpdate = true; }
    const o = G.view.opt;
    if (v.opt.number !== o.number || v.opt.nat !== o.nat) v.setNumber(o.number, o.nat);
    if (v.opt.kit !== o.kit) v.wear(o.kit);
    v.crew(o.who);
    Object.assign(c, { sheet: .55, vang: .25, cunningham: .1, outhaul: .4, board: 1, tiller: 0 }); b.load = 0;
    P.sailShape(c, 0, b.shape); b.heel = b.pitch = b.rudder = 0; b.x = b.z = 0; b.heading = Math.PI / 2;
    b.boom = (Math.sin(t * .9) * .6 + Math.sin(t * 2.3 + 1) * .4) * (.05 + .12 * w); b.flap = .25 + .5 * w;
    b.aws = 2 + 5 * w; b.tws = b.aws; b.twa = b.awa = 0; b.sog = b.u = 0; v.update(b, dt, true);
  }

  /* ---------- after the picture: soft glow around bright things, light through the haze ---------- */
  class Quad {
    constructor() {
      this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.m = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)), null);
      this.m.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.m);
    }
    draw(R, m) { this.m.material = m; R.render(this.s, this.cam); }
  }
  function post(small) {
    const half = o => ({ type: THREE.HalfFloatType, depthBuffer: false, ...o }),
      main = new THREE.WebGLRenderTarget(8, 8, half({ depthBuffer: true, samples: small || matchMedia('(pointer:coarse)').matches ? 2 : 4 })),
      down = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, half())),
      up = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, half())), ray = new THREE.WebGLRenderTarget(4, 4, half());
    const vs = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      sm = (fs, x) => new THREE.ShaderMaterial({
        uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...x }, vertexShader: vs,
        fragmentShader: 'uniform sampler2D t; uniform vec2 px; varying vec2 vU; ' + fs, depthTest: false, depthWrite: false,
        toneMapped: true
      });
    const pre = sm('uniform float uX; vec3 g(vec2 o){ vec3 c = min(texture2D(t, vU + o * px).rgb * uX, vec3(24.0)); return c / (1.0 + max(c.r, max(c.g, c.b)) * .25); } void main(){ vec3 c = (g(vec2(-1.0, -1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0, 1.0))) * .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.55, 1.5, l), 1.0); }', { uX: { value: 1 } });
    const dn = sm('void main(){ vec3 c = texture2D(t, vU).rgb * .25; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); c += texture2D(t, vU + o * px * 1.2).rgb * .1875; } gl_FragColor = vec4(c, 1.0); }');
    const us = sm('uniform sampler2D b; uniform float k; void main(){ vec3 c = texture2D(t, vU).rgb * .25; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1.0 : 1.0, (i == 0 || i == 2) ? -1.0 : 1.0); c += texture2D(t, vU + o * px).rgb * .1875; } gl_FragColor = vec4(mix(texture2D(b, vU).rgb, c, k), 1.0); }', { b: { value: null }, k: { value: .62 } });
    const god = sm('uniform vec2 c; void main(){ vec2 d = (c - vU) / 28.0 * .8, p = vU; vec3 s = vec3(0.0); float w = 1.0, a = 0.0; p += d * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); for (int i = 0; i < 28; i++) { s += texture2D(t, p).rgb * w; a += w; w *= .955; p += d; } gl_FragColor = vec4(s / a, 1.0); }', { c: { value: new THREE.Vector2() } });
    const end = sm('uniform sampler2D b, g; uniform float uB, uG, uT; void main(){ vec3 c = texture2D(t, vU).rgb; c = c + texture2D(b, vU).rgb * uB + texture2D(g, vU).rgb * vec3(1.0, .84, .62) * uG; vec2 q = vU - .5; c *= 1.0 - .34 * dot(q, q) * 1.6; gl_FragColor = vec4(c, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uT) * 61.0, vec2(.06711056, .00583715)))) - .5) / 255.0; }', {
      b: { value: null }, g: { value: null }, uB: { value: .10 }, uG: { value: 0 }, uT: u.uT
    });
    return { main, down, up, ray, pre, dn, us, god, end, w: 0, h: 0 };
  }
  /** The graphics card has lost everything, and the pictures are back on it: the lights and reflections are made again. */
  async function revive() {
    if (!S?.env) return;
    if (S.dozing) { S.lost = true; return; }
    const old = S.env, inn = S.envIn; S.env = S.heaven(); S.scene.environment = S.env;
    S.scene.traverse(o => { for (const m of [o.material].flat()) if (m && m.envMap === old) m.envMap = S.env; });
    S.sun.shadow.needsUpdate = true; S.jumped = 1;
    if (inn) { S.envIn = await glint(-3, 3.0, -12.2); for (const M of S.own) M.envMap = S.envIn; }
    for (const [k, r] of Object.entries(S.rooms)) if (r.env) { r.env = await glint(...STOCK[k].eye); for (const M of r.own) M.envMap = r.env; }
  }
  /** A phone has not the room for the club and a race at once. While the player sails, or reads about a race whose boats are being made ready, the pictures of the club are off the graphics card; wake() brings them back. */
  function doze() {
    if (!S?.small) return;
    S.rest = true; if (S.dozing) return;
    if (S.waking) return void S.waking.then(() => { if (S.rest) doze(); });
    const L = [...Object.values(S.tex), ...['uSky', 'uShore', 'uIn', 'uOut', 'uPaths'].map(k => u[k].value), ...Object.values(S.rooms).map(r => r.light)].filter(Boolean),
      back = window.Files.doze(L);
    S.dozing = async () => {
      await back(); let t = performance.now();
      for (const x of L) if (x.source.data) { S.R.initTexture(x); if (performance.now() - t > 12) { await nap(0); t = performance.now(); } }
    };
  }
  const awake = () => !S?.dozing && !S?.waking;
  function wake() {
    if (S) S.rest = false;
    if (!S?.dozing) return S?.waking || Promise.resolve();
    const w = S.dozing; S.dozing = null; return S.waking = w().catch(e => console.warn('club:', e)).then(() => { S.waking = null; if (S.lost) { S.lost = false; revive(); } });
  }
  /** Gives the memory of the pictures in between back while the player sails. */
  function sleep() {
    const p = S?.post;
    if (!p) return;
    doze();
    for (const t of [p.main, p.ray, ...p.down, ...p.up, S.mirror]) t.dispose();
    S.sun.shadow.map?.dispose(); S.sun.shadow.map = null; S.sun.shadow.needsUpdate = true;
  }
  function size(w, h) {
    const p = S.post;
    if (p.w === w && p.h === h) return;
    p.w = w; p.h = h; p.main.setSize(w, h);
    p.down.forEach((t, i) => t.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1)));
    p.up.forEach((t, i) => t.setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1)));
    p.ray.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2));
  }
  function finish() {
    const { R, quad, post: p, cam } = S, run = (m, to, from, w) => {
      m.uniforms.t.value = from.texture; m.uniforms.px.value.set(1 / from.width, 1 / from.height); R.setRenderTarget(to);
      quad.draw(R, m);
    };
    const tm = R.toneMapping; R.toneMapping = THREE.NoToneMapping; p.pre.uniforms.uX.value = S.exposure / .62;
    run(p.pre, p.down[0], p.main);
    for (let i = 1; i < 5; i++) run(p.dn, p.down[i], p.down[i - 1]);
    let last = p.down[4]; for (let i = 3; i >= 0; i--) { p.us.uniforms.b.value = p.down[i].texture; run(p.us, p.up[i], last); last = p.up[i]; }
    const f = V(0, 0, -1).transformDirection(cam.matrixWorld), look = f.dot(SUN), s = SUN.clone().multiplyScalar(500).add(cam.position).project(cam),
      g = look > .15 ? clamp((look - .15) * 1.6, 0, 1) * (1 - S.inside) * .10 : 0;
    if (g) { p.god.uniforms.c.value.set(s.x * .5 + .5, s.y * .5 + .5); run(p.god, p.ray, p.down[1]); }
    R.toneMapping = tm; const e = p.end.uniforms; e.b.value = last.texture; e.g.value = p.ray.texture; e.uG.value = g; run(p.end, null, p.main);
  }

  /* ---------- one frame ---------- */
  function draw(dt) {
    const { R, scene, cam, game } = S, q = game.ui.gfx, mir = game.world.mirror, W = R.domElement.width, H = R.domElement.height, tm = R.toneMapping,
      ex = R.toneMappingExposure, info = R.info.autoReset;
    S.t += dt; u.uT.value = S.t % 3600;
    if (cam.aspect !== W / H) { cam.aspect = W / H; cam.fov = cam.aspect < 1 ? 76 : 64; cam.updateProjectionMatrix(); }
    const p = cam.position, k = n => clamp((n + .6) / 1.8, 0, 1),
      deep = ROOMS.map(H => Math.min(k(p.x - H.x0), k(H.x1 - p.x), k(p.z - H.z0), k(H.z1 - p.z))), into = Math.max(...deep);
    if (into) S.up = ROOMS[deep.indexOf(into)].up;
    S.inside += (into - S.inside) * (1 - Math.exp(-dt * 2.4));
    if (S.jump) { S.inside = into; S.jump = 0; S.jumped = 1; }
    S.exposure = .62 * (1 + (S.up || 1.15) * S.inside);
    u.uWind.value += (clamp((game.wind.mean * 1.94384 - 3) / 18, .1, 1) - u.uWind.value) * (1 - Math.exp(-dt));
    u.uGo.value = RM ? 0 : 1; moor(RM ? 0 : S.t); fly(S.t); flutter(RM ? 40 : S.t); shake(dt); S.live?.(S.t, dt);
    if (p.x < -19) shade(-19); else if (p.x > -15.5) shade(5);
    cam.layers.enable(1); cam.updateMatrixWorld(); R.info.autoReset = false; R.info.reset(); const wet = S.inside < .5 || p.z > -7 && p.x < 20;
    S.w.uMir.value = mir && wet ? 1 : 0; R.toneMapping = THREE.NoToneMapping;
    if (mir && wet) {
      const s = mir > .3 ? .5 : .33, w = Math.max(16, Math.round(W * s)), h = Math.max(16, Math.round(H * s));
      const fit = S.mirror.width === w && S.mirror.height === h;
      if (!fit) S.mirror.setSize(w, h);
      if (!S.small || !fit || S.odd || S.jumped) reflect();
      S.odd = !S.odd; S.jumped = 0;
    }      // a phone draws the mirror image every other frame: it keeps its own matrix, so it stays in place
    const fine = q !== 'low';
    if (fine) {
      size(W, H); R.setRenderTarget(S.post.main); R.clear(); R.render(scene, cam); R.toneMapping = tm;
      R.toneMappingExposure = S.exposure; finish();
    } else { R.toneMapping = tm; R.toneMappingExposure = S.exposure; R.setRenderTarget(null); R.render(scene, cam); }
    S.calls = R.info.render.calls; S.tris = R.info.render.triangles; R.info.autoReset = info; R.setRenderTarget(null);
    R.toneMapping = tm; R.toneMappingExposure = ex;
  }

  const stocked = {};
  return { get S() {
    return S;
  }, u, lit, HOUSE, STORE, WORKS, ROOMS, roomAt, SUN, stock(id) {
    return stocked[id] ||= stock(id).catch(e => { stocked[id] = null; throw e; });
  }, load(game, tell) { return busy ||= load(game, tell).catch(e => { busy = S = null; throw e; }); }, draw, sleep, doze, wake, awake, revive };
},
  /** The pictures that the materials of a parcel need. */
  wanted(mats) {
    const s = new Set();
    for (const m of Object.values(mats)) {
      if (m.map) s.add(m.map + '_c');
      if (m.nor) s.add(m.nor + '_n');
      if (m.mix) { s.add(m.mix + '_c'); s.add(m.mix + '_n'); }
    }
    return s;
  },
  /** The pictures to open the club with. n: name, f: file, fine: the file that takes its place afterwards. Leaves, plants, grass, gravel, paving and planks lie at the player's feet; the big ones of everything else may come in half size first, unless they are here already. */
  async pictures(man, small) {
    const F = window.Files, names = [...window.Marina.wanted(man.mats), 'props_c', 'props_n', 'props3_c', 'props3_n', 'leaves', 'plants'],
      near = /^(leaves|plants|Grass|gravel|concrete|rough_wood)/, out = [];
    for (const n of [...new Set(names)]) {
      const hi = `club/hi/${n}.webp`, lo = `club/lo/${n}.webp`;
      if (small)
        out.push({ n, f: lo });
      else if (near.test(n) || F.size(hi) < 5e4 || await F.has(hi)) out.push({ n, f: hi }); else out.push({ n, f: lo, fine: hi });
    }
    return out;
  }
};
if (window.Files.first.club)
  window.Files.first.club.man.then(async m => {
    const F = window.Files, d = F.small ? 'lo' : 'hi';
    for (const f of [`${d}/sky`, `${d}/shore`, 'light_in', 'light_out', 'paths']) F.start(`club/${f}.webp`);
    for (const q of await window.Marina.pictures(m, F.small)) F.start(q.f, 'low');
  }).catch(() => {});      // on their way before Three.js is there
