/* The world of the destinations map: real heights, coasts and sea beds (tools/atlas makes them), drawn as a model that lies on a table.
 * It is made of sheets, each a closer picture of a part of the one before: the world, a region, the surroundings of a place, the place itself.
 * Positions on the map are Mercator, 0..1 from the date line to the date line and from north to south. The picture is always drawn around the point
 * that is looked at, ten units wide, whatever the scale: that way a lake is as exact as an ocean. js/atlas.js holds the page around it. */
/** Reads the files of atlas/: a picture and, packed, the heights, the depths and the distance to the shore. js/shores.js uses them too. */
window.Sheets = (() => {
  'use strict';
  let man = null;
  const ungzip = async b => b[0] === 31 && b[1] === 139
    ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    : b;
  const file = async (f, priority) => new Blob([await window.Files.get('atlas/' + f, null, priority)]);
  /** The numbers of a sheet: heights in metres, depths in metres, and the distance to the shore in pixels of the picture times four, plus 128. */
  function numbers(m, b) {
    const [gw, gh] = m.g, [sw, sh] = m.s, n = gw * gh, h = new Float32Array(n), d = new Float32Array(n), sd = new Uint8Array(sw * sh);
    for (let y = 0, i = 0; y < gh; y++)
      for (let x = 0, v = 0, e = 0; x < gw; x++, i++) {
        v = v + (b[i] << 8 | b[n + i]) & 65535; e = e + b[2 * n + i] & 255; h[i] = m.lo + v * m.q; const k = e / 255;
        d[i] = k * k * m.d;
      }
    for (let y = 0, i = 0, o = 3 * n; y < sh; y++) for (let x = 0, v = 0; x < sw; x++, i++) { v = v + b[o + i] & 255; sd[i] = v; }
    return { h, d, sd };
  }
  const list = () => man ||= file('atlas.json').then(b => b.text()).then(JSON.parse).catch(e => { man = null; throw e; });
  return { file, ungzip, numbers, list };
})();
window.Globe = { start() {
  'use strict';
  const D = Math.PI / 180, C = 40075016.686, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k,
    RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const mx = lon => lon / 360 + .5, my = lat => .5 - Math.log(Math.tan(Math.PI / 4 + lat * D / 2)) / (2 * Math.PI),
    cosAt = y => 1 / Math.cosh((.5 - y) * 2 * Math.PI);
  // what is looked at: the point, how much of the map ten units show, how far from straight down, turned by
  const FOV = 34, V = { x: mx(12), y: my(30), s: 1.1, tilt: 0, yaw: 0, up: 0 };
  let S = null, man = null;

  /* ---------- shaders ---------- */
  const NOISE = `uniform sampler2D uN; uniform float uT; uniform vec4 uCl;
    float puffs(vec2 p){ return texture2D(uN, p).r * .56 + texture2D(uN, p * 3.07 + vec2(.31, .7)).r * .29 + texture2D(uN, p * 9.3 + .13).r * .15; }
    float heap(vec2 p){ return puffs(p + (texture2D(uN, p * .37 + .2).rg - .5) * .22) + (texture2D(uN, vec2(p.y, -p.x) * .19 + .6).g - .5) * .42; }
    float cloud(vec2 m, float f){ return smoothstep(.60, .78, heap(m * f + vec2(uT * .0011, -uT * .0004))); }`;
  const LAND_V = `uniform sampler2D uH, uPH; uniform vec4 uAt, uMe, uUp; uniform float uEx, uBase, uRim; varying vec2 vUv; varying vec3 vP; varying vec2 vM;
    void main(){ vUv = position.xy; float h = texture2D(uH, vUv).r;
      if (uRim > 0.) { vec2 e = min(vUv, 1. - vUv); h = mix(texture2D(uPH, uUp.xy + vUv * uUp.zw).r, h, smoothstep(.004, uRim, min(e.x, e.y))); }
      vP = vec3(uAt.x + vUv.x * uAt.z, (h - uBase) * uEx, uAt.y + vUv.y * uAt.w); vM = uMe.xy + vUv * uMe.zw; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
  const LAND_F = `#define LAYERS ${Math.min(screen.width, screen.height) < 700 ? 6 : 10}
    uniform sampler2D uC, uH, uSd, uHz, uL; uniform vec4 uMd, uMi; uniform vec2 uGh; uniform vec3 uGl, uGlC; uniform vec4 uAt, uHole, uRa, uRb; uniform vec2 uWh; uniform float uEx, uRim, uShow, uD, uRf, uBed, uBlur, uSoft, uFog, uGo, uLive, uFrame, uFoam, uTint; uniform vec3 uSunD, uHue; varying vec2 vUv; varying vec3 vP; varying vec2 vM; ${NOISE} ${window.Wonder.GL.LIGHT}
    float depth(vec2 q){ return texture2D(uH, q).g; }
    vec3 rip(vec4 r, vec2 q){ vec2 p = r.xy + q * r.zw; vec4 a = texture2D(uN, p + uT * vec2(.011, .017)), b = texture2D(uN, p * 1.31 + vec2(.4, .1) - uT * vec2(.013, -.006)); return vec3(a.ba + b.ba - 1., a.g * b.r); }
    /* single glints that light up and go out, a few in every step of the ripples */
    float glint(vec2 p){ vec2 i = floor(p), f = fract(p) - .5; float a = fract(sin(dot(mod(i, 512.), vec2(12.98, 78.23))) * 4375.85), b = fract(a * 57.31); float d = length(f - (vec2(a, b) - .5) * .55); return smoothstep(.24, .02, d) * pow(max(0., .5 + .5 * sin(uT * (1.2 + a * 2.6) + b * 40.)), 22.); }
    void main(){
      vec2 h0 = (vUv - uHole.xy) / uHole.zw; if (uHole.z > 0. && min(min(h0.x, 1. - h0.x), min(h0.y, 1. - h0.y)) > .125) discard;
      float al = uShow; if (uRim > 0.) { vec2 e = min(vUv, 1. - vUv); al *= smoothstep(.0, uRim, min(e.x, e.y)); if (al < .004) discard; }
      vec3 v = normalize(vP - cameraPosition); float off = length(vP.xz) , px = max(length(fwidth(vUv) * uWh) * .7, .30), bias = uBlur * smoothstep(4.5, 11., off);
      float sd = (texture2D(uSd, vUv).r * 255. - 128.) / 4., wet = smoothstep(-.6, .6, sd / px);
      vec3 c = texture2D(uC, vUv, bias).rgb; float fine = smoothstep(1.6, .45, px);
      if (fine > 0.) { float g = texture2D(uN, vM * uRa.z * 2.3 / uAt.z * 10.).g; c *= 1. + (g - .5) * .20 * fine * (1. - wet); }      /* a little grain where the picture is stretched */
      float sun = 1., town = 0.; vec3 light = vec3(1.);
      if (uA > 0.) {
        vec2 e = 1.3 / uGh; vec3 T = normalize(vec3((texture2D(uH, vUv - vec2(e.x, 0.)).r - texture2D(uH, vUv + vec2(e.x, 0.)).r) * uEx / (2. * e.x * uAt.z), 1., (texture2D(uH, vUv - vec2(0., e.y)).r - texture2D(uH, vUv + vec2(0., e.y)).r) * uEx / (2. * e.y * uAt.w)));
        sun = sunny(texture2D(uHz, vUv)) * drift(vP.xz); light = mix(vec3(1.), uAmb * (.62 + .38 * T.y) + uSunC * sun * min(1.9, max(0., dot(T, uSunS)) * uLam), uA); town = texture2D(uL, vUv, 1.5).g * .6 + texture2D(uL, vUv, 4.).g * .8;
      }
      float raw = dot(c, vec3(.4, .4, .2)); raw *= raw * 2.4; c *= 1. - .24 * uA * min(town, 1.); c *= mix(light, vec3(1.), wet);
      if (wet > .002) {
        float d = depth(vUv), top = d; vec2 q = vUv;
        if (uBed > 0.) { vec2 st = v.xz / max(.25, -v.y) / uAt.zw; float z = 0., dz = d * uBed / 7., was = 0., wd = d * uBed; for (int i = 0; i < 9; i++) { z += dz; q = vUv + st * z; float b = depth(q) * uBed; if (b <= z) { float k = (wd - was) / max(1e-5, wd - was + z - b); q = vUv + st * mix(was, z, k); break; } was = z; wd = b; } d = max(depth(q), .0); }
        vec3 bed = texture2D(uC, q, bias + .4).rgb; float sh = smoothstep(0., 10., sd / px), k = d / uD + uTint * smoothstep(-1., 14., sd / px);
        vec3 n = rip(uRa, vUv) * (1. - uRf) + rip(uRb, vUv) * uRf; float gust = smoothstep(.50, .74, texture2D(uN, uRa.xy * .06 + vUv * uRa.zw * .06 + uT * vec2(.0036, .0062)).g) * uLive, rough = (.30 + .75 * gust) * mix(.4, 1., sh) * mix(.35, 1., uLive);
        vec3 N = normalize(vec3(n.x * rough, 1.9, n.y * rough));
        vec3 through = exp(-k * vec3(4.4, 1.05, .74)), deep = mix(vec3(.010, .155, .215), vec3(.004, .036, .092), 1. - exp(-k * .62)) * uHue;
        vec3 w = bed * through * vec3(.86, 1.02, 1.0) + deep * (1. - through) * (1. + n.x * .16 * uLive);
        w *= mix(vec3(1.), uAmb * 1.32 + uSunC * (.06 + .16 * sun), uA);
        float fr = .025 + .55 * pow(1. - clamp(dot(-v, N), 0., 1.), 4.); vec3 r = reflect(v, N), air = mix(vec3(.50, .66, .78), vec3(.86, .90, .90), smoothstep(.2, 1., r.x * -.45 + r.z * -.5 + .3)); if (uA > 0.) air = mix(air, mix(uSkyLo, uSkyHi, smoothstep(.0, .50, r.y)) + uGlC * .32 * pow(max(0., dot(r, uGl)), 18.), uA); w = mix(w, air, fr * mix(.62, 1.15, uA) * mix(.45, 1., uLive));
        w *= 1. - .20 * gust; float sp = pow(max(0., dot(N, normalize(uSunD - v))), 420.) * (.35 + 1.4 * gust), wide = pow(max(0., dot(N, normalize(uSunD - v))), 26.);
        w += vec3(1., .93, .78) * (sp * 1.5 * uLive + wide * .07 * uLive) * (1. - uA);
        if (uA > 0.) {      // the path of the sun, or of the moon: a glow, and glints in it
          vec3 h = normalize(uGl - v); vec2 s = h.xz / h.y; vec2 f = normalize(v.xz); float al = dot(s, f), ac = s.x * f.y - s.y * f.x, wide1 = 1. + 1.2 * smoothstep(-.3, .3, al), path = exp(-ac * ac / (.0030 * wide1) - al * al / .055), all = exp(-abs(ac) / (.075 * wide1) - al * al / .14), g = glint(uRa.xy * 34. + vUv * uRa.zw * 34.) * (1. - uRf) + glint(uRb.xy * 34. + vUv * uRb.zw * 34.) * uRf; float near = smoothstep(-.2, .7, n.x * h.x + n.y * h.z + n.z * .7);
          w = mix(w, pow(uGlC, vec3(1.25)) * .62, uA * min(.86, path * (.10 + .78 * near) + all * .05) * (.4 + .6 * sun)); w += uGlC * uA * g * (path * 4.0 + all * 1.0 + .014) * (.35 + .65 * sun); w += uLamp * uNight * uA * town * (.30 + .9 * n.z);
        }
        float m = sd / px, beat = .5 + .5 * sin(uT * .9 * uGo + n.z * 11.), foam = smoothstep(1.6 + beat * 1.5, .1, m) * (.24 + .30 * beat) * smoothstep(.16, .40, n.z) * uFoam + smoothstep(1.4, .1, abs(m - 4.5 - beat * 2.2)) * .07 * uLive * uLive;
        w = mix(w, mix(vec3(.88, .94, .93), vec3(.88, .94, .93) * (uAmb + uSunC * .5) * .95 + vec3(.0, .34, .40) * uNight, uA), clamp(foam, 0., .7)); c = mix(c, w, wet);      /* at night the edge of the water glows a little */
      }
      float sha = 0.; vec2 to = vec2(.0, .0); if (uCl.x > 0.) sha = cloud(vM + uCl.zw, uCl.y) * uCl.x; c *= 1. - .46 * sha;
      if (uFrame > 0.) { vec2 e = min(vUv * vec2(1.87, 1.), (1. - vUv) * vec2(1.87, 1.)); c *= mix(.42, 1., smoothstep(0., .055, min(vUv.x * 1.87, vUv.y))) * mix(.72, 1., smoothstep(0., .016, min(e.x, e.y))); }
      if (uA > 0.) {
        c += uLamp * (.010 + raw * .42) * smoothstep(.34, .72, texture2D(uN, vUv * 19.).r * .5 + texture2D(uN, vUv * 47.).g * .5) * uNight * uA * min(town, .8) * (1. - wet);
        float top = uMl * 1.45, L = top - max(vP.y, -.25);
        if (L > 0. && v.y < -.02 && (uMist > .01 || length(uMd.xy + vUv * uMd.zw) > uRing - .45)) {      // mist and clouds: down along the view until the top of them is met
          vec2 q = uMd.xy + vUv * uMd.zw, p = uMi.xy + vUv * uMi.zw, up = v.xz / v.y / uAt.zw, o; float sea = smoothstep(-.004, .014, (textureLod(uSd, vUv + up * (top * .4 - vP.y), 0.).r * 255. - 128.) / 4. / uWh.x * uMd.z), st = L / float(LAYERS), y = top, was = top, H = 0., over = top; bool met = false;
          for (int i = 1; i <= LAYERS; i++) { y = top - st * float(i); o = up * (y - vP.y); H = shell(q + o * uMd.zw, p + o * uMi.zw, sea); if (H > y) { float k = over / max(1e-4, over + H - y); y = mix(was, y, k); met = true; break; } was = y; over = y - H; }
          if (met) { o = up * (y - vP.y); vec2 t = uSunS.xz / max(.2, length(uSunS.xz)) * .34 / uAt.zw; float rise = shell(q + (o + t) * uMd.zw, p + (o + t) * uMi.zw, sea) - y, a = 1. - exp(-max(0., y - vP.y) * 4.6 / max(.35, -v.y)), l = clamp(.46 + y / max(.2, uMl) * .55 - rise * 2.6, 0., 1.); c = mix(c, mix(uMs, uMc, l), a * uA); }
        }
      }
      c = mix(c, uAir, max(uFog, uHaze) * smoothstep(5., 24., length(vP))); gl_FragColor = vec4(c, al);
      #include <colorspace_fragment>
    }`;
  const CLOUD_V = `uniform vec4 uAt, uMe; uniform float uY; varying vec2 vM; varying vec3 vP; void main(){ vP = vec3(uAt.x + position.x * uAt.z, uY, uAt.y + position.y * uAt.w); vM = uMe.xy + position.xy * uMe.zw; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
  const CLOUD_F = `varying vec2 vM; varying vec3 vP; uniform float uA, uF; ${NOISE}
    void main(){ vec2 p = vM * uF + vec2(uT * .0011, -uT * .0004); float n = heap(p), a = smoothstep(.60, .78, n); if (a < .01) discard; float b = heap(p + vec2(-.030, -.026)), l = clamp(.80 + (n - b) * 1.9, .45, 1.);
      float near = smoothstep(1.4, 5., distance(vP, cameraPosition)), rim = smoothstep(16., 8., length(vP.xz)); gl_FragColor = vec4(mix(vec3(.50, .60, .72), vec3(1., .985, .955), l), a * uA * near * rim * .90);
      #include <colorspace_fragment>
    }`;

  /* ---------- what never changes ---------- */
  /** Tiling noise. Red: puffs of cloud, green: patches of wind, blue and alpha: the slopes of the ripples. */
  function noise() {
    const n = 256, o = new Uint8Array(n * n * 4); let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    const puff = (base, oct, keep) => {
      const a = new Float32Array(n * n); let g = 1, sum = 0;
      for (let k = 0; k < oct; k++) {
        const m = base << k, t = Float32Array.from({ length: m * m }, r); sum += g;
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            const u = x / n * m, v = y / n * m, i = u | 0, j = v | 0; let f = u - i, h = v - j; f = f * f * (3 - 2 * f);
            h = h * h * (3 - 2 * h); const i1 = (i + 1) % m, j1 = (j + 1) % m;
            a[y * n + x] += g * ((t[j * m + i] * (1 - f) + t[j * m + i1] * f) * (1 - h) + (t[j1 * m + i] * (1 - f) + t[j1 * m + i1] * f) * h);
          }
        g *= keep;
      }
      for (let i = 0; i < a.length; i++) a[i] /= sum;
      return a;
    };
    const A = puff(4, 6, .56), B = puff(5, 4, .5), gx = new Float32Array(n * n), gy = new Float32Array(n * n);
    for (let k = 0; k < 34; k++) {
      const a = (r() - .5) * 1.9 + .9, l = 5 + r() * r() * 26, i = Math.round(Math.sin(a) * l), j = Math.round(Math.cos(a) * l),
        q = Math.hypot(i, j) || 1, h = 1.5 / Math.sqrt(q), p = r() * 6.283;
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) { const c = Math.cos((i * x + j * y) / n * 6.283185 + p) * h; gx[y * n + x] += c * i / q; gy[y * n + x] += c * j / q; }
    }
    for (let i = 0; i < n * n; i++) {
      o[i * 4] = clamp((A[i] - .5) * 1.5 + .5, 0, 1) * 255; o[i * 4 + 1] = clamp((B[i] - .5) * 1.6 + .5, 0, 1) * 255;
      o[i * 4 + 2] = clamp(gx[i] * .13 + .5, 0, 1) * 255; o[i * 4 + 3] = clamp(gy[i] * .13 + .5, 0, 1) * 255;
    }
    const t = new THREE.DataTexture(o, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }
  const grids = {};
  function grid(nx, ny) {
    const k = nx + 'x' + ny; if (grids[k]) return grids[k]; const p = new Float32Array((nx + 1) * (ny + 1) * 3), id = new Uint32Array(nx * ny * 6); let o = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { p[o++] = i / nx; p[o++] = j / ny; p[o++] = 0; }
    o = 0;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + nx + 1; id[o++] = a; id[o++] = b; id[o++] = a + 1; id[o++] = b; id[o++] = b + 1;
        id[o++] = a + 1;
      }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setIndex(new THREE.BufferAttribute(id, 1));
    return grids[k] = g;
  }

  /* ---------- sheets ---------- */
  const LEVEL = { world: 0, region: 1, wide: 2, near: 3 },
    kind = n => n === 'world' ? 'world' : n === 'europe' || n.endsWith('-r') ? 'region' : n.endsWith('-w') ? 'wide' : 'near';
  const { file, ungzip, numbers } = window.Sheets;
  const sheets = new Map();
  /** Fetches a sheet, once. */
  function sheet(name) {
    let L = sheets.get(name);
    if (L) { L.used = S.t; return L; }
    const m = man[name], k = kind(name); L = { name, m, k, level: LEVEL[k], show: 0, used: S.t, ready: false };
    sheets.set(name, L);
    L.wait = (async () => {
      const only = S.small && k !== 'near', quick = only || !await window.Files.has(`atlas/${name}.webp`);      // a picture of half the size is here sooner; the sharp one takes its place when it has come
      if (k === 'near') window.Files.ahead(`atlas/${name}-l.webp`, 'auto').catch(() => {});
      const picture = (f, priority) => file(f, priority).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
      const [pic, bin] = await Promise.all([
        picture(name + (quick ? '-s' : '') + '.webp'),
        file(name + '.bin').then(async b => ungzip(new Uint8Array(await b.arrayBuffer())))
      ]);
      if (L.gone) return;
      const q = numbers(m, bin), [gw, gh] = m.g, half = new Uint16Array(gw * gh * 2), H = THREE.DataUtils.toHalfFloat;
      for (let i = 0; i < gw * gh; i++) { half[i * 2] = H(q.h[i]); half[i * 2 + 1] = H(q.d[i]); }
      Object.assign(L, q);
      const tex = (t, mip) => {
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter;
        t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mip;
        t.flipY = false; t.needsUpdate = true;
        return t;
      };
      const paper = b => { const t = tex(new THREE.Texture(b), true); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = S.small ? 4 : 8; return t; }, c = paper(pic);
      const hd = tex(new THREE.DataTexture(half, gw, gh, THREE.RGFormat, THREE.HalfFloatType), false),
        sd = tex(new THREE.DataTexture(q.sd, m.s[0], m.s[1], THREE.RedFormat), true);
      sd.unpackAlignment = 1;
      L.tex = [c, hd, sd]; for (const t of L.tex) { S.R.initTexture(t); await new Promise(r => setTimeout(r)); if (L.gone) return drop(L); } pic.close?.();
      const u = {
        ...S.u, uC: { value: c }, uH: { value: hd }, uSd: { value: sd }, uPH: { value: hd }, uAt: { value: new THREE.Vector4() },
        uMe: { value: new THREE.Vector4(m.box[0], m.box[1], m.box[2] - m.box[0], m.box[3] - m.box[1]) },
        uUp: { value: new THREE.Vector4(0, 0, 1, 1) }, uHole: { value: new THREE.Vector4(0, 0, 0, 0) },
        uHz: { value: S.wonder.black }, uL: { value: S.wonder.black }, uMd: { value: new THREE.Vector4() },
        uMi: { value: new THREE.Vector4() }, uGh: { value: new THREE.Vector2(...m.g) }, uRa: { value: new THREE.Vector4() },
        uRb: { value: new THREE.Vector4() }, uWh: { value: new THREE.Vector2(m.w, m.h) }, uRim: { value: L.level ? .12 : 0 },
        uShow: { value: 0 }, uFrame: { value: L.level ? 0 : 1 }
      };
      const M = new THREE.ShaderMaterial({
        uniforms: u, vertexShader: LAND_V, fragmentShader: LAND_F, transparent: L.level > 0, polygonOffset: L.level > 0,
        polygonOffsetFactor: -L.level * 1.5, polygonOffsetUnits: -L.level * 60
      }),
        w = { world: 480, region: 400, wide: 320, near: 384 }[k] * (S.small ? .55 : 1) | 0;
      L.o = new THREE.Mesh(grid(w, Math.round(w * m.h / m.w)), M); L.o.frustumCulled = false; L.o.renderOrder = L.level;
      L.o.visible = false; S.scene.add(L.o); L.ready = true;
      if (k === 'near' || k === 'region') L.fleet = fleet(L);
      if (L.level > 1) S.wonder.sheet(L);
      L.half = quick && !only;
      if (L.half) L.sharp = picture(name + '.webp', 'low').then(b => {
        if (L.gone) return b.close?.();
        const t = paper(b); S.R.initTexture(t); b.close?.(); u.uC.value = L.tex[0] = t; L.half = false; c.dispose();
      }).catch(e => console.warn('map:', name, e.message)).then(() => { L.sharp = null; });
    })(); L.wait.catch(e => { console.warn('map:', name, e.message); sheets.delete(name); }); return L;
  }
  /** Fetches what the first look at a place needs. True when all of it is here. */
  function ahead(id, priority) {
    const F = window.Files, A = [id, id + '-w', id + '-r'].filter(n => man[n]);
    return Promise.all([F.ahead(`atlas/${id}-l.webp`, priority), ...A.flatMap(n => [F.ahead(`atlas/${n}.bin`, priority), F.has(`atlas/${n}.webp`).then(y => y || F.ahead(`atlas/${n}-s.webp`, priority))])]).then(() => true, () => false);
  }
  function drop(L) {
    L.gone = true; S.wonder.drop(L); sheets.delete(L.name);
    if (L.o) { S.scene.remove(L.o); L.o.material.dispose(); }
    if (L.fleet) { S.scene.remove(L.fleet.o); L.fleet.o.dispose(); }
    for (const t of L.tex || []) { t.dispose(); t.image?.close?.(); }
  }
  /** Forgets the sheets that were not looked at for the longest time. */
  function tidy(most) {
    const A = [...sheets.values()].filter(L => L.ready && L.level && !L.o.visible && S.t - L.used > 4).sort((a, b) => a.used - b.used);
    while (A.length && sheets.size > most) drop(A.shift());
  }
  const inside = (L, x, y, k = 0) => {
    const [a, b, c, d] = L.m.box, w = (c - a) * k, h = (d - b) * k;
    return x > a + w && x < c - w && y > b + h && y < d - h;
  };
  const cellOf = (L, x, y, n) => {
    const [a, b, c, d] = L.m.box, i = clamp((x - a) / (c - a) * n[0] - .5, 0, n[0] - 1.001), j = clamp((y - b) / (d - b) * n[1] - .5, 0, n[1] - 1.001);
    return [i, j];
  };
  const read = (a, L, n, x, y) => {
    const [i, j] = cellOf(L, x, y, n), p = i | 0, q = j | 0, f = i - p, g = j - q, o = q * n[0] + p;
    return (a[o] * (1 - f) + a[o + 1] * f) * (1 - g) + (a[o + n[0]] * (1 - f) + a[o + n[0] + 1] * f) * g;
  };
  /** The finest sheet that is there for a point. */
  const best = (x, y) => {
    let b = null;
    for (const L of sheets.values()) if (L.ready && inside(L, x, y, .03) && (!b || L.level > b.level) && (L.show > .3 || L.level === 0)) b = L;
    return b;
  };
  const height = (x, y) => { const L = best(x, y); return L ? read(L.h, L, L.m.g, x, y) : 0; };
  /** Pixels of the picture to the shore: more than 0 on the water. */
  const shore = (L, x, y) => (read(L.sd, L, L.m.s, x, y) - 128) / 4;

  /* ---------- small boats under sail ---------- */
  function sailboat() {
    const p = [], c = [], f = (a, b, d, k) => {
      p.push(...a, ...b, ...d);
      for (let i = 0; i < 3; i++) c.push(...k);
    }, W = [.95, .95, .93], B = [.30, .20, .13], H = [.88, .30, .12], s = [0, .06, -.5], bow = .10;
    f(s, [-.17, bow, .02], [.17, bow, .02], B); f([-.17, bow, .02], [-.13, bow, .46], [.17, bow, .02], B);
    f([.17, bow, .02], [-.13, bow, .46], [.13, bow, .46], B); f(s, [-.17, 0, .02], [-.17, bow, .02], H);
    f(s, [.17, bow, .02], [.17, 0, .02], H); f([-.17, bow, .02], [-.17, 0, .02], [-.13, 0, .46], H);
    f([-.17, bow, .02], [-.13, 0, .46], [-.13, bow, .46], H); f([.17, bow, .02], [.13, 0, .46], [.17, 0, .02], H);
    f([.17, bow, .02], [.13, bow, .46], [.13, 0, .46], H); f([-.13, bow, .46], [-.13, 0, .46], [.13, 0, .46], H);
    f([-.13, bow, .46], [.13, 0, .46], [.13, bow, .46], H);
    const m = [0, .22, -.14], t = [.05, 1.42, -.06], e = [.24, .24, .46], g = [.17, .75, .20]; f(m, g, t, W);
    f(m, e, g, [.88, .90, .90]); f(m, t, g, W); f(m, g, e, [.88, .90, .90]);
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    q.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); q.computeVertexNormals();
    return q;
  }
  /** They sail by themselves and turn away before the shore. */
  function fleet(L) {
    const n = L.k === 'near' ? 13 : 9, B = [], [a, b, c, d] = L.m.box; let s = 11;
    const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let k = 0; k < 6000 && B.length < n; k++) {
      const x = lerp(a, c, .16 + r() * .68), y = lerp(b, d, .16 + r() * .68);
      if (shore(L, x, y) > (L.k === 'near' ? 12 : 14)) B.push({ x, y, h: r() * 6.283, v: .7 + r() * .6, k: r() * 6 });
    }
    const o = new THREE.InstancedMesh(S.sail, S.sailM, Math.max(1, B.length)); o.count = B.length; o.frustumCulled = false;
    o.renderOrder = 6;
    for (let i = 0; i < B.length; i++) o.setColorAt(i, new THREE.Color([0xffffff, 0xffe9c8, 0xffffff, 0xf2f6ff, 0xffd8c8][i % 5]));
    o.visible = false; S.scene.add(o);
    return { o, B };
  }
  const mat = { m: null, q: null, e: null, p: null, s: null };
  function sail(L, dt) {
    const F = L.fleet, k = 10 / V.s, w = L.m.box[2] - L.m.box[0], full = L.k === 'near' ? 1 : .8, size = w * k,
      z = clamp((size - 4) / 5, 0, 1) * clamp((L.k === 'near' ? 90 : 60) / size, 0, 1) * L.show;
    F.o.visible = z > .02 && L.o.visible;
    if (!F.o.visible) return;
    if (!mat.m) {
      mat.m = new THREE.Matrix4(); mat.q = new THREE.Quaternion(); mat.e = new THREE.Euler(0, 0, 0, 'YXZ');
      mat.p = new THREE.Vector3(); mat.s = new THREE.Vector3();
    }
    F.B.forEach((b, i) => {
      const v = w * .0032 * b.v, sx = Math.sin(b.h), sy = -Math.cos(b.h);
      if (dt) {
        const at = q => shore(L, b.x + Math.sin(b.h + q) * w * .035, b.y - Math.cos(b.h + q) * w * .035), f = at(0), room = 12;
        let t = Math.sin(S.t * .11 + b.k) * .10;
        if (f < room || !inside(L, b.x + sx * w * .05, b.y + sy * w * .05, .13)) t = at(.8) > at(-.8) ? 1.1 : -1.1;
        b.h += t * dt; const nx = b.x + sx * v * dt, ny = b.y + sy * v * dt;
        if (shore(L, nx, ny) > 3) { b.x = nx; b.y = ny; } else b.h += dt * 2;
      }
      const heel = .20 * Math.sign(Math.sin(b.h - .7)) * Math.abs(Math.sin(b.h - .7));
      mat.p.set((b.x - V.x) * k, (read(L.h, L, L.m.g, b.x, b.y) - S.u.uBase.value) * S.u.uEx.value + .004, (b.y - V.y) * k);
      mat.e.set(0, -b.h, heel + Math.sin(S.t * 1.7 + b.k) * .04); mat.q.setFromEuler(mat.e);
      mat.s.setScalar(.125 * full * z); mat.s.x *= Math.sin(b.h - .7) > 0 ? 1 : -1;
      F.o.setMatrixAt(i, mat.m.compose(mat.p, mat.q, mat.s));
      if (L === S.sheets.get(S.at?.id)) {
        mat.e.set(0, -b.h, 0); mat.q.setFromEuler(mat.e); mat.s.setScalar(.125 * z); mat.p.y += .002;
        S.wonder.boat(i, F.B.length, mat.m.compose(mat.p, mat.q, mat.s), mat.p);
      }
    }); F.o.instanceMatrix.needsUpdate = true;
  }

  /* ---------- the frame it lies in ---------- */
  async function frame3() {
    const g = S.frame = new THREE.Group(), [a, b, c, d] = man.world.box, w = c - a, h = d - b, T = .021, U = .016;
    S.scene.add(g);
    const tex = async (f, sr, rx, ry) => {
      const draw = async () => createImageBitmap(new Blob([await window.Files.get(`club/${S.small ? 'lo' : 'hi'}/${f}.webp`)]), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
        t = new THREE.Texture(await draw()); window.Files.lean(t, draw);
      t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
      if (sr) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    const oak = new THREE.MeshStandardMaterial({ color: 0x9a6238, roughness: .42 }),
      table = new THREE.MeshStandardMaterial({ color: 0x5b3d28, roughness: .6 }),
      brass = new THREE.MeshStandardMaterial({ color: 0xc79a4a, roughness: .30, metalness: .85, envMap: S.game.world.env, envMapIntensity: .9 });
    Promise.all([tex('oak_wood_planks_c', true, 1, 1), tex('dark_wood_c', true, 3, 2)]).then(([o, t]) => {
      oak.map = o; oak.color.set(0xc08a5a); oak.needsUpdate = true; table.map = t; table.color.set(0xa89080);
      table.needsUpdate = true;
    }).catch(() => {});
    const beam = (x, z, l, turn) => {
      const s = new THREE.Shape(); s.moveTo(0, -.03); s.lineTo(0, U * .62); s.lineTo(T * .16, U); s.lineTo(T * .84, U);
      s.lineTo(T, U * .62); s.lineTo(T, -.03);
      const e = new THREE.ExtrudeGeometry(s, { depth: l, bevelEnabled: false });
      const p = e.attributes.position, uv = e.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const k = p.getZ(i) / l, m = k < .5 ? T - p.getX(i) : -(T - p.getX(i)); void m; const cut = p.getX(i);
        p.setZ(i, k < .5 ? T - cut : l - T + cut); uv.setXY(i, (p.getX(i) + p.getY(i)) * 9, p.getZ(i) * 2.2);
      }
      e.computeVertexNormals(); const o = new THREE.Mesh(e, oak); o.position.set(x, 0, z); o.rotation.y = turn;
      g.add(o);
      return o;
    };
    beam(w, -T, h + 2 * T, 0); beam(0, h + T, h + 2 * T, Math.PI); beam(-T, 0, w + 2 * T, Math.PI / 2); beam(w + T, h, w + 2 * T, -Math.PI / 2);
    for (const [x, z, sx, sz] of [[0, 0, -1, -1], [w, 0, 1, -1], [0, h, -1, 1], [w, h, 1, 1]]) {
      const q = new THREE.Mesh(new THREE.BoxGeometry(T * 1.12, .0015, T * 1.12), brass);
      q.position.set(x + sx * T * .5, U + .0002, z + sz * T * .5); g.add(q);
      for (const [i, j] of [[-.3, -.3], [.3, .3]]) {
        const n = new THREE.Mesh(new THREE.CylinderGeometry(.0014, .0016, .0012, 12), brass);
        n.position.set(q.position.x + i * T, U + .0014, q.position.z + j * T); g.add(n);
      }
    }
    const t = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), table); t.rotation.x = -Math.PI / 2; t.position.set(w / 2, -.03, h / 2); g.add(t);
    const soft = document.createElement('canvas'); soft.width = soft.height = 64;
    const x = soft.getContext('2d'), G2 = x.createLinearGradient(0, 0, 0, 64); G2.addColorStop(0, 'rgba(10,5,2,.75)');
    G2.addColorStop(1, 'rgba(10,5,2,0)'); x.fillStyle = G2; x.fillRect(0, 0, 64, 64);
    const st = new THREE.CanvasTexture(soft), sm = new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false });
    for (const [px, pz, l, r] of [[w / 2 + .01, h + T + .05, w + 2 * T + .05, 0], [w + T + .05, h / 2 + .01, h + 2 * T + .05, Math.PI / 2]]) {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(l, .10), sm); o.rotation.set(-Math.PI / 2, 0, r);
      o.position.set(px, -.0295, pz); g.add(o);
    }
  }

  /* ---------- start ---------- */
  async function load(game) {
    const R = game.renderer,
      small = Math.min(screen.width, screen.height) < 700 || (navigator.deviceMemory || 8) < 4 || R.capabilities.maxTextureSize < 4096,
      scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(FOV, 1, .1, 400), n = noise();
    scene.background = new THREE.Color(0x140d08);
    S = {
      game, R, small, scene, cam, t: 0, chain: [], want: null,
      u: {
        uN: { value: n }, uT: { value: 0 }, uCl: { value: new THREE.Vector4() }, uEx: { value: 1 }, uBase: { value: 0 }, uD: { value: 100 },
        uRf: { value: 0 }, uBed: { value: 0 }, uBlur: { value: 1.2 }, uFog: { value: 0 }, uGo: { value: RM ? 0 : 1 },
        uLive: { value: 1 }, uFoam: { value: 1 }, uTint: { value: 0 },
        uSunD: { value: new THREE.Vector3(-.50, .72, -.46).normalize() }, uAir: { value: new THREE.Color(.62, .74, .82) },
        uHue: { value: new THREE.Vector3(1, 1, 1) }
      }
    };
    S.sheets = sheets; S.sail = sailboat();
    S.sailM = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(-5, 7, -4.6);
    scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe2f2, 0x6a5138, 1.5));
    S.clouds = [[4.6, 1.0], [21, .8]].map(([f], i) => {
      const o = new THREE.Mesh(grid(1, 1), new THREE.ShaderMaterial({
        uniforms: {
          uN: S.u.uN, uT: S.u.uT, uCl: S.u.uCl, uAt: { value: new THREE.Vector4() }, uMe: { value: new THREE.Vector4() }, uY: { value: 1 },
          uA: { value: 0 }, uF: { value: f }
        },
        vertexShader: CLOUD_V, fragmentShader: CLOUD_F, transparent: true, depthWrite: false
      }));
      o.frustumCulled = false; o.renderOrder = 20 + i; scene.add(o);
      return o;
    });
    S.wonder = window.Wonder.make(S, V, { shore, read, mx, my }); man = await window.Sheets.list(); S.man = man;
    await Promise.all([sheet('world').wait, sheet('europe').wait, frame3()]); await S.wonder.brew(cam);
    return S;
  }

  /* ---------- how things change with the scale ---------- */
  /** A value between stops, each given for a scale; in between it goes by the logarithm. */
  const stops = (T, s) => {
    const l = Math.log(s);
    if (l >= T[0][0]) return T[0][1];
    for (let i = 1; i < T.length; i++)
      if (l >= T[i][0]) { const k = (l - T[i][0]) / (T[i - 1][0] - T[i][0]); return Math.exp(lerp(Math.log(T[i][1]), Math.log(T[i - 1][1]), k)); }
    return T[T.length - 1][1];
  }, table = T => T.map(([s, v]) => [Math.log(s), v]);
  const EX = table([[.85, 58], [.11, 15], [.0045, 3.0], [.0008, 1.55]]), DEEP = table([[.85, 2100], [.11, 620], [.0045, 90], [.0008, 34]]),
    TILT = table([[.9, .20], [.25, .34], [.07, .52], [.0045, .82], [.001, 1.03]]);
  const lean = s => stops(TILT, s);

  /** Which sheets belong to what is looked at. */
  function follow(P, dt) {
    const want = ['world'];
    if (V.s < .62) {
      if (inside({ m: man.europe }, V.x, V.y, -.06))
        want.push('europe');
      else { const p = P.find(q => man[q.id + '-r'] && inside({ m: man[q.id + '-r'] }, V.x, V.y, .04)); if (p && V.s < .3) want.push(p.id + '-r'); }
    }
    let p = S.want; if (!p && V.s < .03) p = P.map(q => [Math.hypot(q.x - V.x, q.y - V.y), q]).sort((a, b) => a[0] - b[0])[0][1]; S.at = null;
    if (p) {
      const w = man[p.id + '-w'], d = Math.max(Math.abs(p.x - V.x), Math.abs(p.y - V.y));
      if (S.want) { sheet(p.id + '-w'); sheet(p.id); if (man[p.id + '-r']) sheet(p.id + '-r'); }
      if (V.s < .05 && d < (w.box[2] - w.box[0]) * .75) {
        want.push(p.id + '-w');
        if (V.s < .0085 && d < (w.box[2] - w.box[0]) * .4) { want.push(p.id); S.at = p; }
      }
    }
    const chain = want.map(sheet);
    for (const L of sheets.values()) {
      const y = L.ready && (chain.includes(L) || L.show > 0 && L.level > 0);
      L.show = clamp(L.show + (chain.includes(L) && y ? dt * 2.2 : -dt * 3), 0, 1);
      if (L.level === 0) L.show = 1;
      if (L.o) L.o.visible = L.show > 0;
    }
    if (V.s < .012 && chain[1]?.show >= 1) sheets.get('world').o.visible = false;
    S.chain = [...sheets.values()].filter(L => L.o?.visible).sort((a, b) => a.level - b.level); tidy(S.small ? 7 : 12);
  }
  const vec = { a: null, b: null };
  /** The camera: ten units of the ground fill the free part of the screen, as a square of the same area would. */
  function aim([fx, fy, fw, fh], [W, H]) {
    const { cam } = S, a = fw / fh, hv = 10 / Math.sqrt(a) * H / fh, dist = hv / 2 / Math.tan(FOV * D / 2), e = V.tilt;
    cam.aspect = W / H;
    cam.position.set(Math.sin(V.yaw) * Math.sin(e) * dist, Math.cos(e) * dist, Math.cos(V.yaw) * Math.sin(e) * dist);
    cam.up.set(-Math.sin(V.yaw) * Math.cos(e), Math.sin(e), -Math.cos(V.yaw) * Math.cos(e)); cam.lookAt(0, 0, 0);
    cam.near = dist * .02; cam.far = dist * 14;
    cam.setViewOffset(W, H, W / 2 - (fx + fw / 2), H / 2 - (fy + fh / 2), W, H); cam.updateMatrixWorld();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  }
  /** One picture. free: the part of the screen that no panel covers, as [left, top, width, height] in pixels. */
  function draw(dt, P, free, size) {
    const { R, u, cam } = S, W = size[0], H = size[1], [fx, fy, fw, fh] = free, tm = R.toneMapping; S.t += dt; u.uT.value = RM ? 40 : S.t % 7200; follow(P, dt);
    const k = 10 / V.s, m = V.s / 10 * C * cosAt(V.y), ex = stops(EX, V.s) * (S.at?.ex || 1); u.uEx.value = ex / m;
    const L = best(V.x, V.y), h = L ? read(L.h, L, L.m.g, V.x, V.y) : 0;
    V.up += (h - V.up) * (S.jump ? 1 : 1 - Math.exp(-dt * 4)); S.jump = 0; u.uBase.value = V.up;
    const p = S.at || S.want, deep = p?.clear && V.s < .016 ? p.clear : stops(DEEP, V.s);
    S.deep = Math.exp(lerp(Math.log(S.deep || deep), Math.log(deep), 1 - Math.exp(-dt * 3))); u.uD.value = S.deep;
    {
      const q = u.uHue.value, t = p?.hue && V.s < .016 ? p.hue : [1, 1, 1], j = 1 - Math.exp(-dt * 3);
      q.set(lerp(q.x, t[0], j), lerp(q.y, t[1], j), lerp(q.z, t[2], j));
    }
    u.uBed.value = V.s < .03 ? Math.min(ex * 1.15, 2.6) / m * clamp((.03 - V.s) / .02, 0, 1) : 0;
    u.uLive.value = clamp((.05 - V.s) / .045, .12, 1); u.uFoam.value = clamp((.05 - V.s) / .045, .30, 1);
    u.uTint.value = clamp((V.s - .004) / .04, 0, 1) * .34;
    // ripples keep their size on the screen: two octaves, one fading into the next
    const l = Math.log2(1 / V.s) + .4, o = Math.floor(l), T = [2 ** -o * .24, 2 ** -(o + 1) * .24]; u.uRf.value = l - o;
    for (const q of S.chain) {
      const [a, b, c, d] = q.m.box, U = q.o.material.uniforms;
      T.forEach((t, i) => U[i ? 'uRb' : 'uRa'].value.set((a / t) % 1, (b / t) % 1, (c - a) / t, (d - b) / t));
      U.uAt.value.set((a - V.x) * k, (b - V.y) * k, (c - a) * k, (d - b) * k);
      U.uShow.value = q.show * q.show * (3 - 2 * q.show); U.uHole.value.set(0, 0, 0, 0);
      if (S.at) {
        const [e, f, g, i] = man[S.at.id].box, w = g - e, j = w * .62;
        U.uMd.value.set((a - (e + g) / 2) / w * 2, (b - (f + i) / 2) / w * 2, (c - a) / w * 2, (d - b) / w * 2);
        U.uMi.value.set((a - e) / j, (b - f) / j, (c - a) / j, (d - b) / j);
      }
    }
    S.chain.forEach((q, i) => {
      const up = S.chain[i - 1];
      if (!up) return;
      const A = up.m.box, B = q.m.box, w = A[2] - A[0], g = A[3] - A[1], x = (B[0] - A[0]) / w, y = (B[1] - A[1]) / g, sw = (B[2] - B[0]) / w,
        sh = (B[3] - B[1]) / g, U = q.o.material.uniforms;
      U.uUp.value.set(x, y, sw, sh); U.uPH.value = up.tex[1];
      if (q.show >= 1) up.o.material.uniforms.uHole.value.set(x, y, sw, sh);
    });
    // clouds, high over everything: whoever flies down goes through them
    const wide = man.world.box;
    S.clouds.forEach((c, i) => {
      const U = c.material.uniforms, s = i ? clamp((.21 - V.s) / .06, 0, 1) * clamp((V.s - .012) / .02, 0, 1) : clamp((V.s - .13) / .12, 0, 1),
        B = i ? [V.x - V.s * 1.8, V.y - V.s * 1.8, V.x + V.s * 1.8, V.y + V.s * 1.8] : wide;
      c.visible = s > 0; U.uA.value = s * .94; U.uY.value = i ? Math.min(3, .055 / V.s) : .34 * .85 / V.s;
      U.uMe.value.set(B[0], B[1], B[2] - B[0], B[3] - B[1]);
      U.uAt.value.set((B[0] - V.x) * k, (B[1] - V.y) * k, (B[2] - B[0]) * k, (B[3] - B[1]) * k);
      if (s > 0) { const y = U.uY.value; u.uCl.value.set(s, U.uF.value, -.62 * y / k, -.52 * y / k); }
    });
    if (!S.clouds.some(c => c.visible)) u.uCl.value.x = 0;
    u.uFog.value = clamp((.05 - V.s) / .04, 0, 1) * .72;
    S.scene.background.setRGB(...(V.s > .3
      ? [.020, .012, .007]
      : [.62, .74, .82].map((q, i) => lerp([.020, .012, .007][i], q * .9, clamp((.3 - V.s) / .2, 0, 1)))), THREE.LinearSRGBColorSpace);
    if (S.frame) { S.frame.visible = V.s > .12; S.frame.position.set((wide[0] - V.x) * k, 0, (wide[1] - V.y) * k); S.frame.scale.setScalar(k); }
    for (const q of sheets.values()) if (q.fleet) sail(q, RM ? 0 : dt);
    aim(free, size); S.wonder.tick(dt, k, ex);
    {
      const A = u.uA.value, q = u.uAir.value;
      if (A > 0)
        S.scene.background.setRGB(lerp(S.scene.background.r, q.r, A), lerp(S.scene.background.g, q.g, A), lerp(S.scene.background.b, q.b, A), THREE.LinearSRGBColorSpace);
    }
    const sh = R.shadowMap.enabled; R.shadowMap.enabled = false; R.toneMapping = THREE.NoToneMapping;
    [S.calls, S.tris] = S.wonder.render(cam, [fx / W, 1 - (fy + fh) / H, fw / W, fh / H]); R.toneMapping = tm;
    R.shadowMap.enabled = sh;
  }
  /** Where a point of the map is on the screen, in pixels, and how far it is. */
  function spot(x, y, size, lift = 0) {
    const v = vec.a ??= new THREE.Vector3(), k = 10 / V.s;
    v.set((x - V.x) * k, (height(x, y) - S.u.uBase.value) * S.u.uEx.value + lift, (y - V.y) * k);
    const d = v.distanceTo(S.cam.position); v.project(S.cam);
    return [(v.x + 1) / 2 * size[0], (1 - v.y) / 2 * size[1], v.z < 1 && d > 0];
  }
  /** The point of the map under a place on the screen, on a flat ground. */
  function under(px, py, size) {
    const v = vec.b ??= new THREE.Vector3(), c = S.cam.position;
    v.set(px / size[0] * 2 - 1, 1 - py / size[1] * 2, .5).unproject(S.cam).sub(c);
    if (v.y > -1e-4) v.y = -1e-4;
    const t = -c.y / v.y, k = V.s / 10;
    return [V.x + (c.x + v.x * t) * k, V.y + (c.z + v.z * t) * k];
  }

  /** The way from one view to another that feels shortest: out, across and in again (van Wijk and Nuij, 2003). Gives its length and a place on it for 0..1. */
  function way(A, B) {
    const q = 1.35, w0 = A.s, w1 = B.s, dx = B.x - A.x, dy = B.y - A.y, u1 = Math.hypot(dx, dy);
    if (u1 < 1e-9 || u1 < Math.min(w0, w1) * .01) {
      const n = Math.log(w1 / w0);
      return { n: Math.abs(n) / q, at: k => [lerp(A.x, B.x, k), lerp(A.y, B.y, k), w0 * Math.exp(n * k)] };
    }
    const b = (w, o, z) => (w1 * w1 - w0 * w0 + z * q ** 4 * u1 * u1) / (2 * o * q * q * u1), r = v => Math.log(-v + Math.sqrt(v * v + 1)),
      b0 = b(0, w0, 1), b1 = b(0, w1, -1), r0 = r(b0), r1 = r(b1), n = (r1 - r0) / q;
    return { n: Math.abs(n), at: k => {
      const s = k * n, u = w0 / (q * q) * (Math.cosh(r0) * Math.tanh(q * s + r0) - Math.sinh(r0)), f = u / u1;
      return [A.x + dx * f, A.y + dy * f, w0 * Math.cosh(r0) / Math.cosh(q * s + r0)];
    } };
  }
  /** Gives the memory of the graphics card back; the world itself stays for the next time. */
  function sleep() { S.want = null; S.wonder.sleep(); for (const L of [...sheets.values()]) if (L.level > 1) drop(L); }
  return { get S() {
    return S;
  }, V, load, draw, aim, spot, under, way, lean, sheet, ahead, sheets, height, shore, read, inside, mx, my, cosAt, sleep, C, get man() { return man; } };
} };
