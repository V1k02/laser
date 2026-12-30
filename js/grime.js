/* What a neglected boat looks like: mud, a greasy green film, scratches, chalky gelcoat and chips, drawn over the plain colour of the hull and the foils. The same picture on the water, in the yard and in the boathouse;
 * there (js/bench.js) every hand's breadth of the surface has its own dirt, in a small map that the sponge wipes. */
(function () {
  'use strict';
  const P = window.Phys, CHIPS = 10, L = 4.3, SPAN = 3.6, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let T = null; const dot = v => { const t = new THREE.DataTexture(new Uint8Array([v, v, v, v]), 1, 1); t.needsUpdate = true; return t; };
  /** Shared by all boats: clouds of noise, a map that says "everywhere", and one that says "nowhere". */
  function shared() {
    if (T) return T;
    const N = P.NOISE_N, d = new Uint8Array(N * N * 4), at = (i, j) => P.noiseData[(j % N) * N + i % N];
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const o = (j * N + i) * 4; d[o] = at(i, j) * 255; d[o + 1] = at(i + 37, j + 71) * 255;
        d[o + 2] = at(j + 13, i + 5) * 255; d[o + 3] = 255;
      }
    const n = new THREE.DataTexture(d, N, N); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.magFilter = THREE.LinearFilter;
    n.minFilter = THREE.LinearMipmapLinearFilter; n.generateMipmaps = true; n.anisotropy = 4; n.needsUpdate = true;
    return T = { n, all: dot(255), none: dot(0) };
  }
  /** Where the chips are, on the hull (in boat space, metres) and how large, and on the foils (in the frame of js/bench.js). In the order in which they come. */
  const HULL = [
    [1.627, .023, .116, .034], [-.62, -.101, -.337, .026], [2.037, .217, .021, .030], [-1.715, .088, .514, .028], [.527, -.098, .239, .024],
    [1.122, -.009, -.319, .030], [-2.049, .044, -.412, .030], [-.191, .095, .641, .026], [.305, -.117, -.108, .024],
    [-1.186, .105, -.594, .028]
  ];
  /** Puts the grime on a material. foil: 0 the hull, 1 the daggerboard, 2 the rudder. Gives back the numbers that steer it. */
  function coat(m, foil = 0) {
    const s = shared(),
      u = m.userData.grime = {
        uGr: { value: s.all }, uFx: { value: s.none }, uGn: { value: s.n }, uGv: { value: new THREE.Vector4() },
        uChip: { value: Array.from({ length: CHIPS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uTodo: { value: 0 }, uOn: { value: 1 }
      };
    m.onBeforeCompile = q => {
      Object.assign(q.uniforms, u);
      q.vertexShader = 'varying vec3 vG;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vG = position;');
      q.fragmentShader = `varying vec3 vG; uniform sampler2D uGr, uFx, uGn; uniform vec4 uGv, uChip[${CHIPS}]; uniform float uTodo, uOn; float gRough = 0.0, gWet = 0.0, gGlow = 0.0;\n` + q.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        if (uOn > .5) { ${foil ? `vec2 gu = vec2(vG.x / 2.5 + ${foil === 2 ? '.6' : '0.0'}, (vG.z / .5 + .5) * .5 + (vG.y > 0.0 ? .5 : 0.0)), q = vG.xz * 1.6 + vec2(0.0, vG.y > 0.0 ? .4 : 0.0); float low = .5;` : `float an = atan(vG.z, .30 - vG.y); vec2 gu = vec2(vG.x / ${L.toFixed(2)} + .5, an / ${SPAN.toFixed(2)} + .5), q = abs(normalize(cross(dFdx(vG), dFdy(vG))).x) > .85 ? vG.zy * 1.1 + .37 : vec2(vG.x, an * .55); float low = 1.0 - smoothstep(-.02, .20, vG.y);`}
          vec4 w = texture2D(uGr, gu) * uGv, fx = texture2D(uFx, gu); vec2 qr = vec2(q.x * .80 - q.y * .60, q.x * .60 + q.y * .80); vec3 big = texture2D(uGn, q * .31).rgb, mid = texture2D(uGn, q * 1.27 + .37).rgb, fine = texture2D(uGn, qr * 5.3 + .11).rgb * .6 + texture2D(uGn, q.yx * 3.37 + .7).gbr * .4, c = diffuseColor.rgb;
          float lum = dot(c, vec3(.3333)); c = mix(c, mix(vec3(lum), vec3(.72, .71, .62), .45), w.w * .55);                       // chalky
          float s1 = texture2D(uGn, vec2(q.x * .47 + q.y * .3, q.y * 16.0 + q.x * .45 + big.g * .30)).r, s2 = texture2D(uGn, vec2(q.x * .61 - q.y * .9 + .4, q.y * 9.0 - q.x * 1.7 + big.r * .45)).g, some = smoothstep(.62 - .42 * w.z, .80 - .42 * w.z, big.b * .55 + mid.b * .45), sc = max(smoothstep(.71, .77, s1), smoothstep(.73, .79, s2)) * some; c = mix(c, vec3(.30, .30, .28), sc * w.z * .75);
          vec2 run = vec2(q.x * .42, q.y * 1.9); float st = texture2D(uGn, run * .9 + .21).g * .55 + texture2D(uGn, run * 3.7).r * .3 + fine.b * .15, f = clamp(w.y * (.25 + .95 * smoothstep(.25, .75, st)) * (.45 + .65 * low), 0.0, 1.0); c = mix(c, c * vec3(.62, .60, .33) + vec3(.010, .014, .0), f * .90);      // film
          for (int i = 0; i < ${CHIPS}; i++) { vec4 k = uChip[i]; if (k.w == 0.0) continue; float d = distance(vG, k.xyz) / abs(k.w) * (.78 + .5 * fine.r); if (k.w > 0.0) { c = mix(c, vec3(.34, .29, .19), smoothstep(1.0, .90, d)); c = mix(c, vec3(.085, .10, .075), smoothstep(.72, .55, d)); gRough = max(gRough, .5 * step(d, 1.0)); } else { c = mix(c, vec3(.80, .74, .56), smoothstep(1.35, 1.2, d) * .9); gRough = max(gRough, .6 * step(d, 1.3)); } }
          float mn = texture2D(uGn, run * .55 + .6).b * .40 + texture2D(uGn, vec2(q.x * .9, q.y * 2.3) + .3).g * .30 + texture2D(uGn, q * 3.1).r * .16 + texture2D(uGn, q * 11.0).b * .14 + .10 * low, lim = 1.0 - .56 * w.x, md = smoothstep(lim - .06, lim + .16, mn + .16) * smoothstep(0.0, .06, w.x); c = mix(c, vec3(.175, .128, .074) * (.62 + .8 * fine.g), md * (.55 + .4 * smoothstep(.2, .8, mn)));                       // mud
          c = mix(c, vec3(.66, .63, .54), fx.b * .66 * (.45 + .8 * fine.b));                                                       // paste, or the milk of wet sanding
          float fo = smoothstep(1.0 - fx.r, 1.22 - fx.r, mid.b * .3 + fine.g * .55 + .22) * smoothstep(0.0, .08, fx.r), bub = texture2D(uGn, qr * 9.1).r * .55 + texture2D(uGn, vec2(q.x * .5 + q.y * .87, q.y * .5 - q.x * .87) * 14.7).g * .45; c = mix(c, vec3(.88, .92, .94) * (.62 + .55 * bub) * (.86 + .28 * fine.r), fo * .93);      // soap
          gRough += md * .75 + f * .30 + w.z * .22 + w.w * .45 + fx.b * .3 + fo * .4; gWet = fx.g * (1.0 - md * .5); c *= 1.0 - .13 * gWet; gGlow = fx.a * uTodo; diffuseColor.rgb = c; }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(clamp(roughnessFactor + gRough, .04, 1.0), .07, gWet * .85);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, .42, .08) * gGlow;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n #ifdef USE_CLEARCOAT\n material.clearcoat *= 1.0 - clamp(gRough * 1.5, 0.0, 1.0) * (1.0 - gWet);\n #endif');
    }; m.customProgramCacheKey = () => 'grime' + foil; return u;
  }
  /** The whole boat as dirty and as worn as the numbers of js/care.js say. */
  function show(u, p, foil, spots = HULL) {
    foil ? u.uGv.value.set(0, 0, p.edge, p.haze) : u.uGv.value.set(p.mud, p.film, p.scr, p.dull);
    // a clean boat costs nothing
    u.uOn.value = +(u.uGr.value !== T.all || (foil ? ['nick', 'edge', 'haze'] : ['mud', 'film', 'scr', 'dull', 'chip']).some(k => p[k] > .004));
    spots.forEach((c, i) => u.uChip.value[i].set(c[0], c[1], c[2], c[3] * clamp((foil ? p.nick : p.chip) * spots.length * 1.05 - i, 0, 1)));
  }
  window.Grime = { coat, show, CLEAN: { mud: 0, film: 0, scr: 0, dull: 0, chip: 0 }, HULL, L, SPAN, shared };
})();
