/* What makes the destinations map come alive close up (js/globe.js draws the land itself). Near a place it turns into a small world of its own: the sun sinks, the lamps
 * come on, the moon rises, and the morning comes with mist. Trees and houses grow out of the ground where they really stand (atlas/<name>-l.webp), clouds lie all around,
 * and boats, birds, balloons, dolphins and lanterns move about. A place that is still locked sleeps in the morning mist until it is opened.
 * Lengths here are in steps of the stage: the close picture of a place is WIDE of them across, and lies around the point 0, 0. */
window.Wonder = (() => {
  'use strict';
  const D = Math.PI / 180, WIDE = 17.9, PUFFS = 6, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, k) => a + (b - a) * k,
    smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }, RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const dice = s => () => (s = s * 16807 % 2147483647) / 2147483647;

  /* ---------- shared by all shaders ---------- */
  /** uA: how much of all this there is, 0 far out. The light of the hour, the shadows of the hills, and the mist. */
  const LIGHT = `uniform float uA, uNight, uAz, uSunT, uLam, uXg, uRing, uMist, uMl, uHaze; uniform vec3 uSunS, uSunC, uAmb, uMc, uMs, uAir, uLamp, uSkyLo, uSkyHi, uShade[${PUFFS}];
    float heave(vec2 p){ return textureLod(uN, p + uT * vec2(.0030, -.0014), 0.).r * .56 + textureLod(uN, p * 2.7 + .37 + uT * vec2(-.0018, .0042), 0.).r * .30 + textureLod(uN, p * 7.1 + .11 + uT * vec2(.0050, .0021), 1.).r * .14; }
    float shell(vec2 q, vec2 p, float sea){ float n = heave(p), ring = smoothstep(uRing, uRing + .62, length(q) + (n - .5) * .75); return ring * uMl * max(0., .20 + 1.6 * n - .95 * sea) + uMist * smoothstep(.49, .77, n - .11 * sea) * .30 * (1. - ring) - .04; }      /* how high the mist stands: a sea of clouds around the place, patches inside. sea: 0 on land, 1 out on the water, where it is broken up so that the water can be seen */
    float sunny(vec4 hz){ float t = mix(hz.r / (1.004 - hz.r), hz.g / (1.004 - hz.g), uAz) * uXg; return smoothstep(-.035, .075, uSunT - t); }
    float drift(vec2 P){ float s = 0.; for (int i = 0; i < ${PUFFS}; i++) { vec2 d = P - uShade[i].xy; s += uShade[i].z * exp(-dot(d, d) * .9); } return 1. - min(s, .62); }
    vec3 far(vec3 c, vec3 P){ return mix(c, uAir, uHaze * smoothstep(5., 24., length(P))); }`;
  /** Small things that stand on the land: aSpot is where (on the picture, 0..1), how high the ground is in metres, and how large it is; aWay is chance and turn. */
  const STAND = `uniform sampler2D uN, uHz; uniform float uT, uEx, uBase, uUnit, uGrow; uniform vec4 uAt, uMd, uMi; attribute vec4 aSpot; attribute vec2 aWay; ${LIGHT}
    float risen(){ vec2 q = uMd.xy + aSpot.xy * uMd.zw; float g = clamp(uGrow * 2.3 - length(q) * 1.0 - aWay.x * .30, 0., 1.); g = g <= 0. ? 0. : 1. - exp(-7. * g) * cos(g * 9.); return g * (1. - smoothstep(uRing + .02, uRing + .30, length(q))); }
    vec3 ground(){ return vec3(uAt.x + aSpot.x * uAt.z, (aSpot.z - uBase) * uEx, uAt.y + aSpot.y * uAt.w); }
    float murk(float y){ return smoothstep(-.04, .22, shell(uMd.xy + aSpot.xy * uMd.zw, uMi.xy + aSpot.xy * uMi.zw, 0.) - y) * .85; }`;
  const TREE_V = `attribute vec3 color; attribute vec3 aTint; centroid varying vec3 vC; ${STAND}
    void main(){ float g = risen() * aSpot.w * uUnit, c = cos(aWay.y), s = sin(aWay.y); vec3 p = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c), n = vec3(normal.x * c - normal.z * s, normal.y, normal.x * s + normal.z * c), w = ground() + p * g; w.x += sin(uT * 1.3 + aSpot.x * 90. + aSpot.y * 60.) * position.y * g * .035;
      float sh = sunny(texture2D(uHz, aSpot.xy)) * drift(w.xz); vec3 l = uAmb * (.55 + .45 * n.y) * 1.05 + uSunC * sh * max(0., dot(n, uSunS) * .75 + .35) * 1.25; vC = color * aTint * l; vC = mix(vC, mix(uMs, uMc, .6), murk(w.y)); vC = far(vC, w); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); gl_Position.z -= .0003 * gl_Position.w; }`;      // the land is drawn a little towards the eye (its sheets lie on each other), and so must be what stands on it
  const PLAIN_F = `centroid varying vec3 vC; void main(){ gl_FragColor = vec4(max(vC, vec3(0.)), 1.);      /* centroid: at the rim of a tiny triangle the colour would be guessed beyond it */
    #include <colorspace_fragment>
    }`;
  const HOUSE_V = `attribute vec3 color; attribute vec4 aSize; centroid varying vec3 vC, vL, vW; ${STAND}
    void main(){ float g = risen() * aSpot.w * uUnit, c = cos(aWay.y), s = sin(aWay.y); vec3 k = position * vec3(aSize.x, aSize.y, aSize.z), p = vec3(k.x * c - k.z * s, k.y, k.x * s + k.z * c), n = normalize(normal / aSize.xyz); n = vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c); vec3 w = ground() + p * g; w.y -= .004;
      float sh = sunny(texture2D(uHz, aSpot.xy)) * drift(w.xz), roof = color.b; vec3 tile = mix(mix(vec3(.56, .20, .10), vec3(.44, .25, .15), fract(aWay.x * 7.)), vec3(.24, .27, .32), step(.5, aSize.w)) * (.7 + .5 * aWay.x), wall = mix(vec3(.80, .72, .60), vec3(.70, .74, .78), step(.5, aSize.w)), a = mix(wall, tile, roof);
      vec3 l = uAmb * (.70 + .40 * n.y) * 1.15 + uSunC * sh * max(0., dot(n, uSunS) * .80 + .26) * 1.2; float m = murk(w.y); vC = far(mix(a * l, mix(uMs, uMc, .6), m), w); float on = smoothstep(aWay.x * .8, aWay.x * .8 + .12, uNight * 1.1); vL = uLamp * on * (1. - roof) * (1. - m) * uA; vW = vec3(position.xz * aSize.xz, position.y * aSize.y); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); gl_Position.z -= .0003 * gl_Position.w; }`;
  const HOUSE_F = `centroid varying vec3 vC, vL, vW; void main(){ vec2 f = fract(vec2((vW.x + vW.y) * 3.1, vW.z * 3.4 + .1)); float px = fwidth(vW.z) * 3.4, pane = mix(step(.30, f.x) * step(f.x, .74) * step(.28, f.y) * step(f.y, .72), .26, smoothstep(.25, .7, px)); gl_FragColor = vec4(max(vC + vL * pane * 1.9, vec3(0.)), 1.);
    #include <colorspace_fragment>
    }`;
  /** The lamps of the houses, seen as sparks. */
  const LAMP_V = `uniform float uPx; varying vec3 vC; ${STAND}
    void main(){ vec3 w = ground(); float g = risen(); w.y += .035 * uUnit; float on = smoothstep(aWay.x * .8, aWay.x * .8 + .10, uNight * 1.1), tw = .72 + .28 * sin(uT * (1. + aWay.x * 3.) + aWay.y * 20.); vC = mix(uLamp, uLamp * vec3(.9, 1.1, 1.7), step(.86, fract(aWay.y * 7.))) * on * tw * g * uA * (1. - murk(w.y)) * mix(.35, 1.25, aWay.x * aWay.x); vec4 e = viewMatrix * vec4(w, 1.); gl_Position = projectionMatrix * e; gl_Position.z -= .0006 * gl_Position.w; gl_PointSize = on * g < .01 ? 0. : clamp(uPx * (.10 + .10 * aWay.x) * uUnit / -e.z, 2.2, 26.); }`;
  const SPARK_F = `varying vec3 vC; void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d, d) * 4.; if (r > 1.) discard; gl_FragColor = vec4(vC * (exp(-r * 5.) + .8 * exp(-r * 40.)) * (1. - r), 1.);
    #include <colorspace_fragment>
    }`;
  /** Things that move about by themselves, lit like the rest: color.a lights up at night. */
  const TOY_V = `attribute vec4 color; centroid varying vec3 vC; uniform sampler2D uN; uniform float uT; ${LIGHT}
    attribute vec4 aOwn; void main(){ mat4 m = modelMatrix * instanceMatrix; vec3 p = position, n = normal;
      #ifdef WINGS
        float f = sin(uT * 7. + aOwn.w * 20.) * (.4 + .6 * smoothstep(-.3, .5, sin(uT * .9 + aOwn.w * 9.))); p.y += abs(p.x) * f * .55;
      #endif
      vec4 w = m * vec4(p, 1.); n = normalize(mat3(m) * n); vec3 l = uAmb * (.6 + .4 * n.y) * 1.15 + uSunC * max(0., dot(n, uSunS) * .8 + .28) * 1.1 * drift(w.xz); vec3 a = color.rgb * mix(vec3(1.), aOwn.rgb, step(.01, aOwn.r + aOwn.g + aOwn.b)); vC = far(a * l + a * color.a * uNight * .62 * (.45 + .55 * smoothstep(1.3, .3, p.y)) * (.75 + .5 * sin(uT * 2.3 + aOwn.w * 30.) * sin(uT * .7 + aOwn.w * 11.)), w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`;
  const GL = { LIGHT };

  /* ---------- small models: [x, y, z] triangles with colours ---------- */
  function model() {
    const P = [], N = [], C = []; return {
      tri(a, b, c, k, n) {
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
          m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1;
        P.push(...a, ...b, ...c);
        if (n) for (const q of n) N.push(...q); else for (let i = 0; i < 3; i++) N.push(m[0] / l, m[1] / l, m[2] / l);
        for (let i = 0; i < 3; i++) C.push(...(Array.isArray(k[0]) ? k[i] : k));
      },
      /** A body of rings: [height, radius, colour] from the bottom to the top. */
      turn(R, n, x = 0, z = 0) {
        for (let r = 0; r + 1 < R.length; r++) {
          const [y0, r0, c0] = R[r], [y1, r1, c1] = R[r + 1], up = (r0 - r1) / Math.max(.001, Math.hypot(y1 - y0, r0 - r1)),
            out = (y1 - y0) / Math.max(.001, Math.hypot(y1 - y0, r0 - r1));
          for (let i = 0; i < n; i++) {
            const a = i / n * 6.28319, b = (i + 1) / n * 6.28319, p = (t, y, q) => [x + Math.cos(t) * q, y, z + Math.sin(t) * q],
              m = t => [Math.cos(t) * out, up, Math.sin(t) * out], k = (c, j) => typeof c === 'function' ? c(j, n) : c;
            if (r1 > .0001 || r0 > .0001) {
              if (r0 > .0001) this.tri(p(a, y0, r0), p(a, y1, r1), p(b, y0, r0), [k(c0, i), k(c1, i), k(c0, i)], [m(a), m(a), m(b)]);
              if (r1 > .0001) this.tri(p(b, y0, r0), p(a, y1, r1), p(b, y1, r1), [k(c0, i), k(c1, i), k(c1, i)], [m(b), m(a), m(b)]);
            }
          }
        }
        return this;
      },
      geo(size = 3) {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(C, size));
        return g;
      } };
  }
  const forest = {}, BARK = [.10, .07, .05];
  /** The trees of js/shores.js, but only a finger's nail high: some ten triangles each, one step tall. */
  function tree(kind) {
    if (forest[kind]) return forest[kind]; const m = model(), n = 5, two = (a, k = 1.5) => [a, a.map(v => v * k)];
    if (kind === 'fir') { const [a, b] = two([.030, .072, .036], 1.7); m.turn([[.0, .34, a], [.60, .06, b]], n).turn([[.45, .24, a], [1, 0, b]], n); }
    else if (kind === 'cypress' || kind === 'poplar') {
      const [a, b] = two(kind === 'poplar' ? [.060, .115, .030] : [.028, .062, .028]);
      m.turn([[0, .10, a], [.35, .16, a], [1, 0, b]], n);
    }
    else if (kind === 'pine') {
      const [a, b] = two([.045, .092, .034]);
      m.turn([[0, .04, BARK], [.55, .03, BARK]], 3).turn([[.50, .12, a], [.66, .42, a], [.92, 0, b]], n);
    }
    else if (kind === 'palm') {
      m.turn([[0, .035, BARK], [.8, .025, BARK]], 3);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.0472, x = Math.cos(a), z = Math.sin(a), k = [[.050, .110, .032], [.085, .160, .050], [.050, .110, .032]],
          up = [[0, 1, 0], [x * .4, .9, z * .4], [0, 1, 0]];
        m.tri([x * .06 - z * .1, .80, z * .06 + x * .1], [x * .52, .68, z * .52], [x * .06 + z * .1, .80, z * .06 - x * .1], k, up);
      }
    }
    else { const [a, b] = two(kind === 'gum' ? [.078, .105, .055] : [.055, .110, .030]); m.turn([[0, .05, BARK], [.2, .22, a], [.55, .40, a], [1, 0, b]], n); }
    return forest[kind] = m.geo();
  }
  /** A house with a gable, or a block with a flat roof. The colour says which part it is: blue is the roof. */
  function house(gable) {
    const m = model(), W = [0, 0, 0], T = [0, 0, 1], q = (a, b, c, d, k) => {
      m.tri(a, b, c, k); m.tri(a, c, d, k);
    }, x = .5, z = .5, y = gable ? .62 : 1, A = [-x, 0, z], B = [x, 0, z], C = [x, 0, -z], E = [-x, 0, -z], up = p => [p[0], y, p[2]];
    q(A, B, up(B), up(A), W); q(B, C, up(C), up(B), W); q(C, E, up(E), up(C), W); q(E, A, up(A), up(E), W);
    if (gable) {
      const o = .08, l = [-x - o, 1.15, 0], r = [x + o, 1.15, 0], a = [-x - o, y - .06, z + o], b = [x + o, y - .06, z + o],
        c = [x + o, y - .06, -z - o], d = [-x - o, y - .06, -z - o];
      q(a, b, r, l, T); q(c, d, l, r, T); m.tri(up(B), up(C), [x, 1.12, 0], W); m.tri(up(E), up(A), [-x, 1.12, 0], W);
    } else q(up(A), up(B), up(C), up(E), T);
    return m.geo();
  }
  /** A hot-air balloon: colours in turns around it, lit from inside at night. */
  function balloon() {
    const m = model(), a = [1, 1, 1, 1], b = [.92, .86, .72, 1], s = (i, n) => i % 4 < 2 ? a : b, w = [.30, .17, .08, .1];
    const R = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9, y = .34 + t * .92, r = t < .5 ? lerp(.10, .43, Math.sin(t * Math.PI) ** .85) : .43 * Math.sqrt(Math.max(0, 1 - ((t - .5) * 2) ** 2.4));
      R.push([y, i === 9 ? 0 : r, s]);
    }
    m.turn(R, 16).turn([[.08, .07, w], [.20, .085, w]], 6);
    for (let i = 0; i < 4; i++) {
      const t = i * 1.5708 + .78, x = Math.cos(t), z = Math.sin(t), k = [.2, .15, .1, 0];
      m.tri([x * .08, .19, z * .08], [x * .10, .36, z * .10], [x * .08 - z * .008, .19, z * .08 + x * .008], k);
    }
    return m.geo(4);
  }
  function gull() {
    const m = model(), w = [1, 1, 1, 0], t = [.35, .38, .42, 0], up = [[0, 1, 0], [0, 1, 0], [0, 1, 0]];
    for (const s of [-1, 1]) {
      m.tri([0, 0, -.16], [s * .55, 0, -.02], [0, 0, .14], w, up);
      m.tri([s * .55, 0, -.02], [s * 1, 0, .20], [s * .30, 0, .06], t, up);
    }
    m.tri([-.07, .02, .05], [0, .02, -.36], [.07, .02, .05], w, up);
    m.tri([-.07, .02, .05], [.07, .02, .05], [0, .02, .32], w, up);
    return m.geo(4);
  }
  function dolphin() {
    const m = model(), a = [.20, .27, .33, 0], b = [.62, .68, .70, 0],
      S = [[-.5, .015, 0], [-.34, .07, .03], [-.12, .115, .055], [.12, .10, .05], [.34, .045, .01], [.48, .015, -.03]], n = 7;
    for (let i = 0; i + 1 < S.length; i++)
      for (let j = 0; j < n; j++) {
        const f = (q, t) => {
          const [z, r, y] = S[q], w = t / n * 6.28319;
          return [Math.sin(w) * r * .85, y + Math.cos(w) * r, z];
        }, nn = t => { const w = t / n * 6.28319; return [Math.sin(w), Math.cos(w), 0]; }, c = Math.cos((j + .5) / n * 6.28319) < -.35 ? b : a;
        m.tri(f(i, j), f(i + 1, j), f(i, j + 1), c, [nn(j), nn(j), nn(j + 1)]);
        m.tri(f(i, j + 1), f(i + 1, j), f(i + 1, j + 1), c, [nn(j + 1), nn(j), nn(j + 1)]);
      }
    m.tri([0, .14, -.08], [0, .29, .07], [0, .14, .10], a, [[.7, .7, 0], [.7, .7, 0], [.7, .7, 0]]);
    m.tri([-.17, -.03, .56], [0, -.02, .40], [.17, -.03, .56], a, [[0, 1, 0], [0, 1, 0], [0, 1, 0]]);
    return m.geo(4);
  }
  function lighthouse() {
    const m = model(), w = [.92, .90, .86, .25], r = [.72, .10, .07, .25], k = [.10, .11, .12, 0], l = [1, .82, .45, 2.4];
    return m.turn([[-.1, .085, w], [.12, .078, w]], 10).turn([[.12, .078, r], [.24, .070, r]], 10).turn([[.24, .070, w], [.36, .062, w]], 10).turn([[.36, .062, r], [.46, .056, r]], 10).turn([[.46, .080, k], [.475, .080, k]], 10).turn([[.475, .045, l], [.54, .045, l]], 8).turn([[.54, .062, r], [.60, 0, r]], 10).geo(4);
  }

  /* ---------- the hours ---------- */
  /** hour, height of the sun in degrees, where it stands (0 west-north-west, 1 east-north-east), its colour, the light of the sky, the mist where it is lit and where not, the sky low and high, night, mist */
  const DAY = [
    [0.00, 17, 0, [1.62, 1.10, .58], [.52, .58, .78], [1.02, .84, .62], [.50, .50, .62], [1.02, .78, .54], [.34, .52, .78], 0, .04],
    [0.15, 10, 0, [1.80, .96, .42], [.47, .49, .72], [1.05, .74, .50], [.44, .40, .56], [1.10, .66, .40], [.32, .42, .72], .04, .06],
    [0.27, 4.5, 0, [1.75, .62, .26], [.40, .37, .62], [1.04, .52, .42], [.34, .27, .48], [1.12, .46, .30], [.28, .28, .60], .45, .15],
    [0.36, 1.0, 0, [.62, .16, .14], [.26, .27, .54], [.50, .32, .50], [.17, .16, .36], [.70, .30, .38], [.12, .15, .42], .90, .28],
    [0.45, 22, 1, [.17, .25, .44], [.105, .150, .320], [.20, .27, .46], [.060, .080, .190], [.12, .17, .36], [.025, .045, .140], 1, .45],
    [0.66, 34, 1, [.20, .29, .48], [.105, .150, .320], [.22, .29, .48], [.060, .080, .190], [.12, .17, .36], [.025, .045, .140], 1, .55],
    [0.75, 2.0, 1, [.50, .20, .20], [.27, .30, .55], [.56, .42, .56], [.22, .22, .42], [.76, .42, .44], [.18, .24, .52], .70, .95],
    [0.83, 9, 1, [1.55, .92, .64], [.50, .53, .76], [1.06, .82, .74], [.50, .50, .68], [1.06, .74, .60], [.40, .54, .82], .06, .85],
    [0.92, 32, .55, [1.10, .98, .80], [.44, .52, .68], [.98, .95, .90], [.55, .60, .70], [.72, .80, .88], [.34, .54, .82], 0, .30],
    [1.00, 17, 0, [1.62, 1.10, .58], [.52, .58, .78], [1.02, .84, .62], [.50, .50, .62], [1.02, .78, .54], [.34, .52, .78], 0, .04]
  ];
  const at = h => {
    h -= Math.floor(h); let i = 1;
    while (DAY[i][0] < h) i++;
    const a = DAY[i - 1], b = DAY[i], k = smooth(0, 1, (h - a[0]) / (b[0] - a[0]));
    return a.map((v, j) => Array.isArray(v) ? v.map((q, n) => lerp(q, b[j][n], k)) : lerp(v, b[j], k));
  };
  // the hour of arriving, the hour of a locked place, how many seconds a day has, and the one that rushes by when a place opens
  const FIRST = .03, SLEEP = .81, LASTS = 118, RUSH = 6;

  /* ---------- the picture as a whole: soft light around bright things, and the edges out of focus as in a photograph of a model ---------- */
  function glass(R) {
    const T = n => new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: n > 0,
      samples: n, generateMipmaps: false
    }),
      V2 = () => ({ value: new THREE.Vector2() });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), one = new THREE.Scene(),
      v = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    quad.frustumCulled = false; one.add(quad);
    const M = (f, u) => new THREE.ShaderMaterial({ vertexShader: v, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    const down = M('uniform sampler2D uC; uniform vec2 uP; varying vec2 vUv; vec3 s(vec2 o){ return min(texture2D(uC, vUv + o * uP).rgb, vec3(9.)); } void main(){ gl_FragColor = vec4((s(vec2(0.)) * 4. + s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.))) / 8., 1.); }', { uC: { value: null }, uP: V2() });
    const up = M('uniform sampler2D uC, uB; uniform vec2 uP; uniform float uK; varying vec2 vUv; vec3 s(vec2 o){ return texture2D(uC, vUv + o * uP).rgb; } void main(){ vec3 a = (s(vec2(-1., 0.)) + s(vec2(1., 0.)) + s(vec2(0., -1.)) + s(vec2(0., 1.))) * 2. + s(vec2(-.5, -.5)) + s(vec2(.5, -.5)) + s(vec2(-.5, .5)) + s(vec2(.5, .5)); gl_FragColor = vec4(mix(texture2D(uB, vUv).rgb, a / 12., uK), 1.); }', { uC: { value: null }, uB: { value: null }, uP: V2(), uK: { value: .55 } });
    const last = M(`uniform sampler2D uC, uS, uG; uniform vec2 uP; uniform vec4 uFree; uniform float uK, uFocus, uT; varying vec2 vUv;
      void main(){ vec3 c = texture2D(uC, vUv).rgb; vec2 q = (vUv - uFree.xy) / uFree.zw; float f = smoothstep(.20, .62, abs(q.y - uFocus)) * uK; vec3 s = (texture2D(uS, vUv + uP * vec2(.7, .3)).rgb + texture2D(uS, vUv + uP * vec2(-.3, .7)).rgb + texture2D(uS, vUv + uP * vec2(-.7, -.3)).rgb + texture2D(uS, vUv + uP * vec2(.3, -.7)).rgb) * .25, g = texture2D(uG, vUv).rgb;
        c = mix(c, s, f * .92); c = mix(c, c * .88 + g * .22, uK); float y = dot(c, vec3(.3, .6, .1)); c = max(vec3(0.), mix(vec3(y), c, 1. + .16 * uK)); c *= mix(1., .80 + .34 * smoothstep(0., .42, y), uK); vec3 h = max(c - .62, 0.); c = min(c, .62) + .38 * (1. - exp(-h / .50)); vec2 e = q - .5; c *= 1. - uK * .30 * smoothstep(.25, .95, dot(e, e) * 1.7);
        c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(vec3(.0031308), c)); c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uT) * 43758.5453) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`, {
          uC: { value: null }, uS: { value: null }, uG: { value: null }, uP: V2(), uFree: { value: new THREE.Vector4(0, 0, 1, 1) },
          uK: { value: 0 }, uFocus: { value: .5 }, uT: { value: 0 }
        });
    let main = null, d = null, g = null, key = '';
    const size = new THREE.Vector2(), pass = (m, to) => { quad.material = m; R.setRenderTarget(to); R.render(one, cam); };
    return { /** Its own three shaders, before they are needed. */ brew(go, T) {
      const L = []; for (const [m, to] of [[down, T], [up, T], [last, null]]) { quad.material = m; L.push(...go(to, [one, cam])); }
      return L;
    }, draw(scene, camera, k, free, focus, small, t) {
      R.getDrawingBufferSize(size); const W = size.x, H = size.y;
      if (!main) { main = T(small ? 2 : 4); d = [0, 1, 2, 3, 4].map(() => T(0)); g = [0, 1, 2].map(() => T(0)); }
      if (key !== W + 'x' + H) {
        key = W + 'x' + H; main.setSize(W, H); d.forEach((q, i) => q.setSize(Math.max(2, W >> i + 1), Math.max(2, H >> i + 1)));
        g.forEach((q, i) => q.setSize(Math.max(2, W >> i + 2), Math.max(2, H >> i + 2)));
      }
      R.setRenderTarget(main); R.render(scene, camera); const calls = R.info.render.calls, tris = R.info.render.triangles;
      let a = main;
      for (const q of d) { down.uniforms.uC.value = a.texture; down.uniforms.uP.value.set(1 / a.width, 1 / a.height); pass(down, q); a = q; }
      for (let i = 2; i >= 0; i--) {
        const U = up.uniforms; U.uC.value = a.texture; U.uB.value = d[i + 1].texture; U.uP.value.set(1 / a.width, 1 / a.height);
        U.uK.value = [.62, .58, .5][i]; pass(up, g[i]); a = g[i];
      }
      const U = last.uniforms; U.uC.value = main.texture; U.uS.value = d[1].texture; U.uG.value = g[0].texture;
      U.uP.value.set(1 / d[1].width, 1 / d[1].height); U.uK.value = k; U.uFree.value.set(...free);
      U.uFocus.value = focus; U.uT.value = t % 10; pass(last, null);
      return [calls, tris];
    }, free() { for (const q of [main, ...(d || []), ...(g || [])]) q?.dispose(); main = d = g = null; key = ''; } };
  }

  /* ---------- it all ---------- */
  /** S: the state of js/globe.js. api: what it can tell about the land. */
  function make(S, V, api) {
    const { R, scene, small } = S, u = S.u, X = v => ({ value: v }), v3 = (...a) => X(new THREE.Vector3(...a)),
      black = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
    black.needsUpdate = true;
    Object.assign(u, {
      uA: X(0), uNight: X(0), uAz: X(0), uSunT: X(.3), uLam: X(1), uXg: X(1), uRing: X(.8), uMist: X(0), uMl: X(.6), uHaze: X(0),
      uSunS: v3(0, 1, 0), uSunC: v3(1, 1, 1), uAmb: v3(1, 1, 1), uMc: v3(1, 1, 1), uMs: v3(1, 1, 1), uLamp: v3(1.9, 1.0, .36),
      uSkyLo: v3(1, 1, 1), uSkyHi: v3(1, 1, 1), uShade: X(Array.from({ length: PUFFS }, () => new THREE.Vector3())), uGl: v3(0, 1, 0),
      uGlC: v3(1, 1, 1), uUnit: X(1), uGrow: X(0), uPx: X(600)
    });
    const night = { hour: FIRST, open: 0, grow: 0, at: null, sun: null, state: null, wake: 0, spread: 0 }, stage = new THREE.Group();
    stage.visible = false; scene.add(stage); let post = null;

    /* how high the hills stand towards the two places of the sun, so that they can throw shadows at any hour: worked out once for each sheet */
    const march = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { uH: X(null), uC: X(1), uG: X(512) }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `uniform sampler2D uH; uniform float uC, uG; varying vec2 vUv;
      float far(vec2 d, float h){ float m = 0., s = 1.2; for (int i = 0; i < 44; i++) { vec2 q = vUv + d * s / uG; if (min(min(q.x, 1. - q.x), min(q.y, 1. - q.y)) < 0.) break; m = max(m, (texture2D(uH, q).r - h) / (s * uC)); s = s * 1.07 + .5; } return m / (1. + m); }
      void main(){ float h = texture2D(uH, vUv).r; gl_FragColor = vec4(far(vec2(${Math.sin(304 * D).toFixed(4)}, ${(-Math.cos(304 * D)).toFixed(4)}), h), far(vec2(${Math.sin(65 * D).toFixed(4)}, ${(-Math.cos(65 * D)).toFixed(4)}), h), 0., 1.); }` });
    const flat = new THREE.Scene(), flatC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    { const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), march); o.frustumCulled = false; flat.add(o); }
    function horizon(L) {
      const T = new THREE.WebGLRenderTarget(L.m.g[0], L.m.g[1], { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }),
        was = R.getRenderTarget();
      march.uniforms.uH.value = L.tex[1]; march.uniforms.uC.value = L.m.km * 1000 / L.m.g[0];
      march.uniforms.uG.value = L.m.g[0]; R.setRenderTarget(T); R.render(flat, flatC); R.setRenderTarget(was);
      return T;
    }

    /* ---- woods and towns ---- */
    const shade = {
      tree: uniforms => new THREE.ShaderMaterial({ uniforms, vertexShader: TREE_V, fragmentShader: PLAIN_F, side: THREE.DoubleSide }),
      house: uniforms => new THREE.ShaderMaterial({ uniforms, vertexShader: HOUSE_V, fragmentShader: HOUSE_F, side: THREE.DoubleSide }),
      lamp: uniforms => new THREE.ShaderMaterial({ uniforms, vertexShader: LAMP_V, fragmentShader: SPARK_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    };
    async function cover(L) {
      const b = await createImageBitmap(await window.Sheets.file(L.name + '-l.webp'), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }),
        n = b.width, c = document.createElement('canvas');
      c.width = n; c.height = b.height; const q = c.getContext('2d', { willReadFrequently: true });
      q.drawImage(b, 0, 0); b.close(); const d = q.getImageData(0, 0, n, c.height).data, o = new Uint8Array(n * n * 4);
      for (let i = 0; i < n * n; i++) { o[i * 4] = d[i * 4]; o[i * 4 + 1] = d[(i + n * n) * 4]; o[i * 4 + 3] = 255; }
      const t = new THREE.DataTexture(o, n, n, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
      return { n, o, t, wood: (x, y) => o[((y * n | 0) * n + (x * n | 0)) * 4] / 255, town: (x, y) => o[((y * n | 0) * n + (x * n | 0)) * 4 + 1] / 255 };
    }
    /** Sets out the trees, houses and lamps of a place. */
    async function plant(L, p) {
      const K = await cover(L);
      if (L.gone) return K.t.dispose();
      L.o.material.uniforms.uL.value = K.t;
      const [x0, y0, x1, y1] = L.m.box, r = dice(4711), objs = [], bag = [K.t], sea = (a, b) => api.shore(L, lerp(x0, x1, a), lerp(y0, y1, b)),
        ground = (a, b) => api.read(L.h, L, L.m.g, lerp(x0, x1, a), lerp(y0, y1, b));
      const mine = { ...u, uHz: X(L.hz.texture), uAt: L.o.material.uniforms.uAt, uMd: L.o.material.uniforms.uMd, uMi: L.o.material.uniforms.uMi },
        put = (g, A, n, M) => {
        const q = new THREE.InstancedBufferGeometry(); q.index = g.index;
        for (const k in g.attributes) q.setAttribute(k, g.attributes[k]);
        for (const [k, [a, s]] of Object.entries(A)) q.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(a), s));
        q.instanceCount = n; const o = new THREE.Mesh(q, M); o.frustumCulled = false; o.visible = false; scene.add(o);
        objs.push(o); bag.push(q);
        return o;
      };
      let t0 = performance.now(), slice = 6;
      const rest = async () => {
        const a = performance.now(); if (a - t0 < slice) return;
        await new Promise(f => setTimeout(f)); t0 = performance.now(); slice = clamp((t0 - a - 16) * .5, 6, 40);
      };      // in small steps: the map is in flight meanwhile. Larger ones where a picture takes long
      const spots = async (n, chance, take) => {
        for (let j = 0; j < n && !L.gone; j++, await rest())
          for (let i = 0; i < n; i++) {
            const a = (i + r()) / n, b = (j + r()) / n, q = Math.hypot(a - .5, b - .5) * 2, k = r();
            if (q > 1.02 || k > chance(a, b, q)) continue;
            const s = sea(a, b);
            if (s < -1.2) take(a, b, s, q);
          }
      };
      const guess = async (n, chance) => {
        let s = 0;
        for (let j = 0; j < 64; j++, await rest())
          for (let i = 0; i < 64; i++) { const a = (i + .5) / 64, b = (j + .5) / 64, q = Math.hypot(a - .5, b - .5) * 2; if (q < 1.02) s += chance(a, b, q); }
        return s * (n / 64) ** 2;
      };
      // woods: the kinds of trees that grow there, thinner towards the edge
      const mix = p.trees || { leaf: 1 }, all = Object.values(mix).reduce((a, b) => a + b, 0), kinds = Object.keys(mix),
        T = Object.fromEntries(kinds.map(k => [k, { s: [], w: [], c: [], n: 0 }])), nT = small ? 150 : 250,
        thin = q => 1 - .55 * smooth(.45, 1, q), wood = (a, b, q) => Math.max(K.wood(a, b), K.town(a, b) * .05, .012) * thin(q),
        kT = Math.min(1, (small ? 7500 : 28000) / Math.max(1, await guess(nT, wood))),
        TALL = { fir: .19, leaf: .135, poplar: .20, cypress: .19, pine: .15, palm: .17, gum: .15 };
      const kind = () => { let k = r() * all; for (const n of kinds) if ((k -= mix[n]) < 0) return n; return kinds[0]; };
      await spots(nT, (a, b, q) => wood(a, b, q) * kT, (a, b) => {
        const k = kind(), t = T[k], v = .72 + .56 * r(), f = r(),
          e = p.bloom && k === 'leaf' && f < p.bloom[3] ? p.bloom.map(c => c * (.7 + .6 * v)) : f > .975 ? [2.6, 1.35, .7] : [v * (.9 + .25 * r()), v, v * .9];
        t.s.push(a, b, ground(a, b), (TALL[k] || .14) * (.75 + .5 * r())); t.w.push(r(), r() * 6.283);
        t.c.push(e[0], e[1], e[2]); t.n++;
      });
      const TM = shade.tree(mine);
      bag.push(TM);
      for (const k of kinds) if (T[k].n) put(tree(k), { aSpot: [T[k].s, 4], aWay: [T[k].w, 2], aTint: [T[k].c, 3] }, T[k].n, TM);
      // towns: houses, and blocks where the towers stand
      const H = [{ s: [], w: [], z: [], n: 0 }, { s: [], w: [], z: [], n: 0 }], all2 = { s: [], w: [] }, nH = small ? 135 : 235,
        town = (a, b, q) => K.town(a, b) ** 1.5 * .8 * thin(q),
        kH = Math.min(1, (small ? 3600 : 15000) / Math.max(1, await guess(nH, town))), slate = p.roof ?? .22, k = L.m.km * 1000 / WIDE,
        tw = (p.towers || []).map(([lon, lat, w, , , hi]) => [(api.mx(lon) - x0) / (x1 - x0), (api.my(lat) - y0) / (y1 - y0), w * 1.1 / (L.m.km * 1000), hi]);
      const add = (g, a, b, size, dims, on) => {
        const h = ground(a, b), way = [on ?? r(), Math.round(r() * 2) * .8 + (a * 9 | 0) * .7 + (r() - .5) * .3];
        H[g].s.push(a, b, h, size); H[g].w.push(...way); H[g].z.push(...dims, r() < slate ? 1 : 0); H[g].n++;
        all2.s.push(a, b, h, size); all2.w.push(...way);
      };
      await spots(nH, (a, b, q) => town(a, b, q) * kH, (a, b, s, q) => {
        const near = tw.reduce((m, [x, y, w, hi]) => Math.max(m, Math.exp(-(((a - x) / w) ** 2 + ((b - y) / w) ** 2)) * hi), 0);
        if (near > 40 && r() < near / 160)
          add(1, a, b, .058, [.9 + r() * .5, 1.6 + near / 26 * (.3 + r()), .9 + r() * .5]);
        else add(0, a, b, .066 * (.8 + .5 * r()), [1.1 + r() * .7, .75 + .3 * r(), .85 + .3 * r()]);
      });
      const HM = shade.house(mine), LM = shade.lamp(mine);
      bag.push(HM, LM);
      if (L.gone) { for (const o of objs) scene.remove(o); for (const b of bag) b.dispose(); return; }
      H.forEach((q, i) => { if (q.n) put(house(!i), { aSpot: [q.s, 4], aWay: [q.w, 2], aSize: [q.z, 4] }, q.n, HM); });
      if (all2.w.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(all2.w.length / 2 * 3), 3));
        g.setAttribute('aSpot', new THREE.Float32BufferAttribute(all2.s, 4));
        g.setAttribute('aWay', new THREE.Float32BufferAttribute(all2.w, 2)); const o = new THREE.Points(g, LM);
        o.frustumCulled = false; o.visible = false; o.renderOrder = 8; o.userData.lamps = 1; scene.add(o); objs.push(o);
        bag.push(g);
      }
      void k;
      L.town = { objs, dispose() { for (const o of objs) scene.remove(o); for (const b of bag) b.dispose(); } };
    }
    /** Called when a sheet is ready: what the land needs for its light, and what grows on it. */
    function sheet(L) {
      L.hz = horizon(L); L.o.material.uniforms.uHz.value = L.hz.texture;
      if (L.k === 'near') { L.greens = plant(L, window.Places.BY[L.name] || {}).catch(e => console.warn('map:', L.name, e.message)); }
    }
    function drop(L) { L.hz?.dispose(); L.town?.dispose(); if (night.at === L.name) night.at = null; }

    /* ---- what moves ---- */
    const toy = (g, n, wings) => {
      const M = new THREE.ShaderMaterial({
        uniforms: u, vertexShader: TOY_V, fragmentShader: PLAIN_F, side: THREE.DoubleSide, defines: wings ? { WINGS: 1 } : {}
      }),
        o = new THREE.InstancedMesh(g, M, n), a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      g.setAttribute('aOwn', a); o.frustumCulled = false; stage.add(o); o.own = a;
      return o;
    };
    const birds = toy(gull(), 18, true), air = toy(balloon(), 4), pod = toy(dolphin(), 3), tower = toy(lighthouse(), 1), m4 = new THREE.Matrix4(),
      q4 = new THREE.Quaternion(), e3 = new THREE.Euler(0, 0, 0, 'YXZ'), P3 = new THREE.Vector3(), S3 = new THREE.Vector3(),
      set = (o, i, x, y, z, ry, s, rx = 0, rz = 0) => {
      e3.set(rx, ry, rz); o.setMatrixAt(i, m4.compose(P3.set(x, y, z), q4.setFromEuler(e3), S3.setScalar(s)));
    };
    for (let i = 0; i < 18; i++) birds.own.setXYZW(i, 0, 0, 0, (i * .37) % 1);
    [[1.0, .20, .10], [1.0, .62, .10], [.12, .42, .62], [.62, .16, .40]].forEach((c, i) => air.own.setXYZW(i, ...c, i * .23));
    for (const o of [pod, tower]) for (let i = 0; i < o.count; i++) o.own.setXYZW(i, 0, 0, 0, i * .3);
    // the beam of the lighthouse: two long blades of light that turn. At the edges the graphics card may count a little past 1: pow of less than 0 is no number, and shows as a cross at each end
    const beam = (() => {
      const g = new THREE.BufferGeometry(), p = [], k = [];
      for (const s of [1, -1])
        for (const t of [0, 1]) {
          const w = t ? .42 : .75, a = [0, 0, 0], b = t ? [s * 3.4, w, 0] : [s * 3.4, 0, w], c = t ? [s * 3.4, -w, 0] : [s * 3.4, 0, -w];
          p.push(...a, ...b, ...c); k.push(0, 0, 1, 1, 1, -1);
        }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(k, 2));
      const o = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: { uK: X(0) },
        vertexShader: 'varying vec2 vK; void main(){ vK = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: 'varying vec2 vK; uniform float uK; void main(){ float l = max(vK.x, .02), a = 1. - abs(vK.y) / l; gl_FragColor = vec4(vec3(1., .86, .55) * pow(max(a, 0.), 1.8) * pow(max(1. - vK.x, 0.), 1.5) * uK, 1.); }',
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      }));
      o.renderOrder = 9; o.frustumCulled = false; stage.add(o);
      return o;
    })();
    // clouds one could touch: pictures of heaps of balls, on heaps of balls, with their light and shade; each always faces the eye
    const puffs = (() => {
      const w = 256, h = 150, KIND = 3, o = new Uint8Array(w * h * KIND * 4), r = dice(99), l = [-.42, .74, .52];
      for (let k = 0; k < KIND; k++) {
        const B = [];
        for (let i = 0; i < 9; i++) {
          const x = (i / 8 - .5) * 1.7 * (.72 + k * .14), t = 1 - Math.abs(x) / 1.05, q = .17 + .20 * t * (.6 + .6 * r());
          B.push([x + (r() - .5) * .1, q * .62 + t * t * (.06 + .26 * r()), (r() - .5) * .3, q]);
        }
        for (const [n, f, from, to] of [[60, .46, 0, 9], [230, .42, 9, 69]])
          for (let i = 0; i < n; i++) {
            const p = B[from + (r() * (to - from) | 0)], a = r() * 6.283, y = r() * 1.5 - .5, c = Math.sqrt(Math.max(0, 1 - y * y)), z = Math.sin(a) * c;
            B.push([p[0] + Math.cos(a) * c * p[3] * .92, p[1] + y * p[3] * .92, p[2] + Math.abs(z) * p[3] * .92, p[3] * f * (.7 + .6 * r())]);
          }
        for (let j = 0; j < h; j++)
          for (let i = 0; i < w; i++) {
            const x = (i / w - .5) * 2.3, y = 1.02 - j / h * 1.35; let z = -9, n = null, soft = 0;
            for (const s of B) {
              const dx = x - s[0], dy = y - s[1], d = dx * dx + dy * dy, q = s[3] * s[3];
              if (d >= q) continue;
              const e = 1 - Math.sqrt(d) / s[3];
              if (e * s[3] > soft) soft = e * s[3];
              const t = s[2] + Math.sqrt(q - d);
              if (t > z) { z = t; n = [dx / s[3], dy / s[3], Math.sqrt(q - d) / s[3]]; }
            }
          const c = ((KIND - 1 - k) * h + (h - 1 - j)) * w * 4 + i * 4;
          if (!n) continue;
          const lit = .5 + .5 * (n[0] * l[0] + n[1] * l[1] + n[2] * l[2]);
          o[c] = clamp(.10 + .62 * lit + .42 * smooth(-.05, .75, y), 0, 1) * 255;
          o[c + 3] = smooth(.0, .075, soft) * smooth(-.16, .10, y) * 255;
        }
      }
      const t = new THREE.DataTexture(o, w, h * KIND, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setIndex([0, 1, 2, 0, 2, 3]); const A = [];
      for (let c = 0; c < PUFFS; c++) for (let i = 0; i < 3; i++) A.push(c, (c + i) % KIND, [0, -.62, .66][i] * (c % 2 ? 1 : -1), i);
      g.setAttribute('aOf', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.instanceCount = PUFFS * 3;
      const M = new THREE.ShaderMaterial({ uniforms: { ...u, uC: X(t), uPuff: X(Array.from({ length: PUFFS }, () => new THREE.Vector4())) }, transparent: true, depthWrite: false, vertexShader: `uniform sampler2D uN; uniform float uT; attribute vec4 aOf; uniform vec4 uPuff[${PUFFS}]; uniform float uUnit; varying vec2 vK, vQ; varying float vO; varying vec3 vP; ${LIGHT}
          void main(){ vec4 c = uPuff[int(aOf.x + .5)]; float small = aOf.w < .5 ? 1. : .62, s = (1.05 + .22 * fract(aOf.x * .37)) * small * uUnit; vec4 e = viewMatrix * vec4(c.xyz, 1.); e.x += aOf.z * 1.25 * uUnit; e.y -= (1. - small) * .42 * uUnit; e.z += aOf.w * .02; vQ = position.xy; e.xy += position.xy * vec2(1.15, .67) * s; vK = vec2(position.x * .5 + .5, (position.y * .5 + .5 + aOf.y) / ${KIND}.); vO = c.w; vP = c.xyz; gl_Position = projectionMatrix * e; }`,
        fragmentShader: `uniform sampler2D uN, uC; uniform float uT; varying vec2 vK, vQ; varying float vO; varying vec3 vP; ${LIGHT} void main(){ vec2 w = (texture2D(uN, vK * vec2(.5, 1.2) + uT * .0035).rg - .5) * .030; vec4 c = texture2D(uC, vK + w * vec2(1., .33)); float a = c.a * vO * smoothstep(1., .9, max(abs(vQ.x), abs(vQ.y))); if (a < .01) discard; gl_FragColor = vec4(far(mix(uMs * 1.12, uMc * 1.28, c.r * c.r * 1.05), vP * .8), a * .93);
        #include <colorspace_fragment>
        }` }), m = new THREE.Mesh(g, M); m.frustumCulled = false; m.renderOrder = 24; scene.add(m); return m;
    })();
    // sparks: paper lanterns that rise over the water at night, and gold dust in the low sun
    const RISE_V = `attribute vec4 aSpot; attribute vec2 aWay; uniform sampler2D uN; uniform float uT, uPx, uUnit, uGlow; varying vec3 vC; ${LIGHT}`;
    const dots = (n, f, vert, frag, order) => {
      const s = [], w = [], r = dice(31 + n);
      for (let i = 0; i < n; i++) { s.push(...f(r)); w.push(r(), r()); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('aSpot', new THREE.Float32BufferAttribute(s, 4));
      g.setAttribute('aWay', new THREE.Float32BufferAttribute(w, 2));
      const o = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: { ...u, uGlow: X(0) }, vertexShader: RISE_V + vert, fragmentShader: frag, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending
      }));
      o.frustumCulled = false; o.renderOrder = order; stage.add(o);
      return o;
    };
    const lanterns = dots(small ? 26 : 44, r => {
      const a = r() * 6.283, d = Math.sqrt(r()) * 1.5;
      return [Math.cos(a) * d, 0, Math.sin(a) * d, r()];
    }, `void main(){ float t = fract(uT / 26. + aSpot.w), e = smoothstep(0., .06, t) * smoothstep(1., .62, t); vec3 p = vec3(aSpot.x + sin(uT * .21 + aWay.x * 9.) * .22 + t * 1.1, .05 + t * 4.6, aSpot.z + cos(uT * .17 + aWay.y * 9.) * .22 - t * .5); vec4 v = modelViewMatrix * vec4(p, 1.); vC = vec3(2.1, .92, .28) * e * uGlow * (.8 + .2 * sin(uT * 5. + aWay.x * 40.)); gl_Position = projectionMatrix * v; gl_PointSize = e * uGlow < .01 ? 0. : clamp(uPx * .30 * uUnit / -v.z, 5., 60.); }`,
      `varying vec3 vC; void main(){ vec2 d = (gl_PointCoord - .5) * 2.; float r = length(d), box = smoothstep(.20, .13, abs(d.x) + d.y * .05) * smoothstep(.27, .20, abs(d.y)); gl_FragColor = vec4(vC * (box * (.75 + d.y * 1.3) + .30 * exp(-r * r * 7.) * (1. - r * r)) * step(r, 1.), 1.);
        #include <colorspace_fragment>
        }`, 26);
    const dust = dots(small ? 40 : 90, r => [(r() - .5) * 11, r() * 3.4 + .2, (r() - .5) * 9, r()], `void main(){ vec3 p = aSpot.xyz + vec3(sin(uT * .13 + aWay.x * 30.) * .7, sin(uT * .19 + aWay.y * 30.) * .35, cos(uT * .11 + aSpot.w * 30.) * .7); float b = pow(max(0., .5 + .5 * sin(uT * (.5 + aWay.y) + aSpot.w * 40.)), 5.); vec4 v = modelViewMatrix * vec4(p, 1.); vC = mix(vec3(1.7, 1.05, .42), vec3(.55, 1.25, .45), uNight) * b * uGlow; gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPx * .055 * uUnit / -v.z, 2., 12.); }`, SPARK_F, 27);
    // fireworks: when a place opens, and at night where the player has won
    const BURST = 7, TAIL = 9, EACH = (small ? 26 : 56) * TAIL, fire = (() => {
      const n = BURST * EACH, s = [], w = [], r = dice(5);
      for (let i = 0; i < n; i += TAIL) {
        const a = r() * 6.283, y = r() * 2 - 1, q = Math.sqrt(1 - y * y), k = .8 + r() * .3, b = r(), c = r() * .99;
        for (let j = 0; j < TAIL; j++) { s.push(Math.cos(a) * q * k, y * k, Math.sin(a) * q * k, i / EACH | 0); w.push(b, c + j); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('aSpot', new THREE.Float32BufferAttribute(s, 4));
      g.setAttribute('aWay', new THREE.Float32BufferAttribute(w, 2));
      const o = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: {
          ...u, uGlow: X(1), uFire: X(Array.from({ length: BURST }, () => new THREE.Vector4(0, 0, 0, -9))),
          uHue2: X(Array.from({ length: BURST }, () => new THREE.Vector3(1, 1, 1)))
        },
        vertexShader: RISE_V + `uniform vec4 uFire[${BURST}]; uniform vec3 uHue2[${BURST}]; void main(){ int i = int(aSpot.w + .5); vec4 f = uFire[i]; float late = floor(aWay.y), own = fract(aWay.y), t = f.w; if (t > 0.) t = max(1e-3, t - late * .020 * (1. + t)); float k = 1. - exp(-t * 2.6); vec3 p = t < 0. ? vec3(f.x, f.y * (1. + t / .8) - (aWay.x + late) * .035, f.z) : f.xyz + aSpot.xyz * k * 1.05 + vec3(0., -.22 * t * t, 0.); float on = t < 0. ? step(-.8, t) * step(own, .12) : smoothstep(2.5, .7, t + aWay.x * .5) * (.55 + .45 * sin(t * 30. + own * 60.)) * (1. - late * .105) * .75; vec4 v = modelViewMatrix * vec4(p, 1.); vC = mix(uHue2[i], vec3(1.6, 1.3, .9), step(.85, own) + step(t, 0.) + exp(-max(t, 0.) * 9.)) * on * 2.2; gl_Position = projectionMatrix * v; gl_PointSize = on < .01 ? 0. : clamp(uPx * .075 * uUnit / -v.z, 2., 18.); }`,
        fragmentShader: SPARK_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      o.frustumCulled = false; o.renderOrder = 28; o.visible = false; stage.add(o);
      return o; })(), rockets = Array.from({ length: BURST }, () => -99);
    const HUES = [[2.2, .55, .25], [.4, 1.2, 2.2], [2.0, 1.4, .35], [1.7, .4, 1.5], [.5, 1.9, .8]]; let next = 0;
    function shoot(i, wait) {
      rockets[i] = -.8 - wait;
      fire.material.uniforms.uFire.value[i].set((Math.random() - .5) * 3.4, 2.1 + Math.random() * 1.2, (Math.random() - .7) * 2.6, rockets[i]);
      fire.material.uniforms.uHue2.value[i].set(...HUES[Math.random() * HUES.length | 0]);
    }
    /** Opens a place in front of the player: the mist lifts, a whole day rushes by, and at night the rockets go up over the lamps. */
    function awake() { if (RM) { night.hour = FIRST; return; } night.wake = 1e-3; night.show = 8; next = 0; }
    // boats: the wake behind each, and a lamp at night
    const wakes = (() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-.12, 0, .1, .12, 0, .1, .75, 0, 3.4, -.75, 0, 3.4], 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute([-1, 0, 1, 0, 1, 1, -1, 1], 2));
      g.setIndex([0, 2, 1, 0, 3, 2]);
      const o = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ uniforms: u, vertexShader: 'varying vec2 vK; varying float vD; void main(){ vK = uv; vec4 w = instanceMatrix * vec4(position, 1.); vD = length(w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: `uniform sampler2D uN; uniform float uT; varying vec2 vK; varying float vD; ${LIGHT} void main(){ float x = abs(vK.x), a = (smoothstep(.55, .95, x) * smoothstep(1., .93, x) * .9 + smoothstep(.35, 0., x) * .35) * (1. - vK.y) * (1. - vK.y) * smoothstep(0., .05, vK.y); gl_FragColor = vec4((uAmb + uSunC * .5) * .95 + vec3(.02, .22, .26) * uNight, a * uA * .75 * smoothstep(20., 8., vD));
      #include <colorspace_fragment>
      }`, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -400 }), 16); o.count = 0; o.frustumCulled = false; o.renderOrder = 5; scene.add(o); return o; })();
    const lamps = (() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(48), 3));
      const o = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: 'uniform float uPx, uUnit, uNight, uA; uniform vec3 uLamp; varying vec3 vC; void main(){ vec4 v = viewMatrix * vec4(position, 1.); vC = uLamp * uNight * uA * 1.1; gl_Position = projectionMatrix * v; gl_PointSize = clamp(uPx * .26 * uUnit / -v.z, 4., 40.); }',
        fragmentShader: SPARK_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      o.frustumCulled = false; o.renderOrder = 9; scene.add(o);
      return o;
    })();
    /** js/globe.js moves the boats; here each gets its wake and its lamp. */
    function boat(i, n, M, p) {
      wakes.count = lamps.geometry.drawRange.count = n; wakes.setMatrixAt(i, M);
      lamps.geometry.attributes.position.setXYZ(i, p.x, p.y + .09 * u.uUnit.value, p.z);
      if (i === n - 1) wakes.instanceMatrix.needsUpdate = lamps.geometry.attributes.position.needsUpdate = true;
    }
    // the sky, for those who look up
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){ vec4 w = inverse(projectionMatrix * mat4(mat3(viewMatrix))) * vec4(position.xy, 1., 1.); vD = w.xyz / w.w; gl_Position = vec4(position.xy, 1., 1.); }', fragmentShader: `uniform sampler2D uN; uniform float uT; varying vec3 vD; uniform vec3 uGl, uGlC; ${LIGHT} void main(){ vec3 d = normalize(vD); vec3 c = mix(uAir, mix(uSkyLo, uSkyHi, smoothstep(.0, .42, d.y)), smoothstep(-.06, .05, d.y)); vec2 s = normalize(uSunS.xz); float g = max(0., dot(normalize(d.xz), s)); c += uSunC * pow(g, 6.) * .22 * smoothstep(.35, .0, abs(d.y)); vec2 p = d.xz / (1. + d.y) * 60.; vec2 i = floor(p), f = fract(p) - .5; float h = fract(sin(dot(i, vec2(12.98, 78.23))) * 43758.5); c += vec3(.9, .95, 1.) * step(.90, h) * smoothstep(.16, .0, length(f)) * uNight * smoothstep(.0, .15, d.y) * (.6 + .4 * sin(uT * 2. + h * 90.)); gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
      }` })); sky.frustumCulled = false; sky.renderOrder = -10; sky.visible = false; scene.add(sky);

    /** How much water a cloud would hide that is seen before this point of the map: 0 none, 1 much. */
    function hides(L, x, y, r) {
      if (!L?.ready) return 0; let s = 0;
      for (let i = 0; i < 7; i++) s += smooth(0, 6, api.shore(L, x + (i && Math.cos(i * 1.047) * r), y + (i && Math.sin(i * 1.047) * r)));
      return smooth(0, .4, s / 7);
    }

    /* ---- every picture ---- */
    const vec = new THREE.Vector3(), mixTo = (o, c, k) => o.set(lerp(1, c[0], k), lerp(1, c[1], k), lerp(1, c[2], k));
    /** k: steps of the picture for the whole map. ex: how much too high hills are drawn. */
    function tick(dt, k, ex) {
      const p = S.at, L = p && S.sheets.get(p.id), w = L?.ready ? L.m.box[2] - L.m.box[0] : 0, A = w ? smooth(4.4, 1.5, V.s / w) * L.show : 0;
      u.uA.value = A; stage.visible = A > .01; const t = u.uT.value, N = night; u.uUnit.value = w ? w * k / WIDE : 1;
      if (N.at !== (p?.id || null) && L?.ready) {
        N.at = p.id; N.grow = 0; N.spread = 0; N.state = S.look?.(p.id) || 'open'; N.hour = N.state === 'shut' ? SLEEP : FIRST;
        N.wake = N.show = 0; settle(p, L);
      }
      if (!w) N.at = null;
      if (p && N.fresh) { N.fresh = false; const s = S.look?.(p.id) || 'open'; if (N.state === 'shut' && s !== 'shut') awake(); N.state = s; }
      if (N.wake > 0) {
        N.wake += dt; const q = clamp(N.wake / RUSH, 0, 1); N.hour = lerp(SLEEP, 1.46, q * (1.6 - .6 * q));
        if (q >= 1) { N.hour = .46; N.wake = 0; }
      } else if (N.state !== 'shut' && !RM && A > .5) N.hour = (N.hour + dt / LASTS) % 1;
      if (A > .35) {
        N.spread = RM ? 1 : Math.min(1, N.spread + dt / 1.9);
        if (L.town) N.grow = RM ? 1.4 : Math.min(1.4, N.grow + dt / 1.9);
      } else if (A < .05) { N.spread = 0; N.grow = 0; }
      const [, el, az, sun, amb, mc, ms, lo, hi, dark, mist] = at(N.hour), a = lerp(304 - 360, 65, az) * D, e = el * D, shut = N.state === 'shut',
        want = shut ? .52 : .80;
      N.ring = N.ring === undefined ? want : N.ring + (want - N.ring) * (1 - Math.exp(-dt * .9));
      const open = 1 - (1 - N.spread) ** 3;
      u.uSunS.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); u.uSunT.value = Math.tan(e);
      u.uLam.value = 1 / (Math.sin(e) + .40); u.uAz.value = az; u.uXg.value = ex; u.uSunC.value.set(...sun);
      u.uAmb.value.set(...amb); u.uMc.value.set(...mc); u.uMs.value.set(...ms); u.uSkyLo.value.set(...lo);
      u.uSkyHi.value.set(...hi); u.uNight.value = dark; u.uMist.value = mist * A * (shut ? 1.25 : 1);
      u.uRing.value = lerp(-.55, N.ring, open);
      u.uMl.value = .66 * smooth(0, .5, A) * Math.min(1.2, u.uUnit.value ** .5); u.uGrow.value = N.grow;
      const haze = u.uAir.value, day = [.62, .74, .82];
      haze.setRGB(...day.map((v, i) => lerp(v, lerp(lo[i], mc[i], .4) * .95, A)), THREE.LinearSRGBColorSpace);
      u.uHaze.value = lerp(u.uFog.value, .97, A);
      // the path of light on the water lies up and to the left of the middle, where the lake is
      const c = S.cam.position, x = -1.5, z = -.8, cy = Math.cos(V.yaw), sy = Math.sin(V.yaw), gx = x * cy + z * sy - c.x, gz = z * cy - x * sy - c.z;
      u.uGl.value.set(gx, c.y, gz).normalize(); u.uGlC.value.set(...sun).multiplyScalar(lerp(.85, 1.6, dark));
      u.uPx.value = (S.R.domElement.height || 600) / 2 / Math.tan(S.cam.fov * D / 2) * (S.cam.view?.enabled ? 1 : 1);
      S.sailM.color.setRGB(...[0, 1, 2].map(i => lerp(1, amb[i] * .9 + sun[i] * .42, A)), THREE.LinearSRGBColorSpace);
      sky.visible = A > .4; puffs.visible = A > .02; wakes.visible = lamps.visible = A > .05 && !!L?.fleet?.o.visible;
      if (lamps.visible) lamps.visible = dark > .02;
      for (const q of S.sheets.values())
        if (q.town) for (const o of q.town.objs) o.visible = q === L && A > .02 && N.grow > 0 && (!o.userData.lamps || dark > .02);
      if (!stage.visible) return;
      const U = u.uUnit.value, bx = (N.x - V.x) * k, bz = (N.y - V.y) * k, by = (N.h - u.uBase.value) * u.uEx.value;
      stage.position.set(bx, by, bz); stage.scale.setScalar(U); stage.updateMatrixWorld();
      for (let i = 0; i < PUFFS; i++) {
        const o = N.puff[i], X0 = ((o[0] + t * .055 + 11) % 22 + 22) % 22 - 11, Z0 = o[1] + Math.sin(t * .02 + i) * .5, wx = bx + X0 * U, wz = bz + Z0 * U,
          wy = by + (o[2] + N.peak) * U, j = c.y / Math.max(.5, c.y - wy), off = Math.hypot(c.x + (wx - c.x) * j, c.z + (wz - c.z) * j),
          sea = i % 2 || !N.salt ? hides(L, V.x + (c.x + (wx - c.x) * j) / k, V.y + (c.z + (wz - c.z) * j) / k, 1.2 * U * j / k) : 0,      // over a lake a cloud dissolves, at the coast every other one
          edge = smooth(11, 8.5, Math.abs(X0)) * (1 - sea), see = smooth(2.2, 4.6, off) * edge * open * A * smooth(2.5, 1.5, U);
        puffs.material.uniforms.uPuff.value[i].set(wx, wy, wz, see * lerp(.95, .55, dark));
        const f = Math.min(2.2, 1 / Math.max(.2, u.uSunT.value)) * 1.1;
        u.uShade.value[i].set(wx - u.uSunS.value.x * f, wz - u.uSunS.value.z * f, .60 * edge * A * open * (1 - dark));
      }
      const up = open * smooth(0, .8, N.grow || open), light = clamp(1 - dark * 1.4, 0, 1);
      for (let i = 0; i < 18; i++) {
        const f = i < 9 ? 0 : 1, a = t * (f ? .17 : -.21) + f * 2.4, r = 1.5 + .5 * Math.sin(t * .07 + f * 3), j = i % 9, s = j - 4,
          bk = Math.abs(s) * .15, lx = s * .17, x = N.flock[f][0] + Math.cos(a) * r, z = N.flock[f][1] + Math.sin(a) * r,
          dx = -Math.sin(a) * Math.sign(f ? 1 : -1), dz = Math.cos(a) * Math.sign(f ? 1 : -1);
        set(birds, i, x - dx * bk - dz * lx, .95 + f * .35 + .12 * Math.sin(t * .4 + f + j * .2), z - dz * bk + dx * lx, Math.atan2(-dx, -dz), .105 * light * up, 0, (f ? -1 : 1) * .25);
      }
      birds.instanceMatrix.needsUpdate = true; birds.visible = light * up > .02;
      air.visible = !N.salt;
      if (air.visible) {
        for (let i = 0; i < 4; i++) {
          const b = N.drift[i], g = smooth(.2 + i * .12, .7 + i * .12, up);
          set(air, i, b[0] + Math.sin(t * .031 + i * 2) * .9, N.peak * .55 + b[2] + Math.sin(t * .23 + i * 1.7) * .10, b[1] + Math.cos(t * .027 + i) * .6, t * .05 + i, .62 * g);
        }
        air.instanceMatrix.needsUpdate = true;
      }
      pod.visible = N.salt && light > .05;
      if (pod.visible) {
        for (let i = 0; i < 3; i++) {
          const c = (t * .115 + 100 - i * .035) % 1, q = N.leap[Math.floor((t * .115 + 100 - i * .035)) % N.leap.length], j = c / .30, a = q[2],
            y = j < 1 ? Math.sin(j * Math.PI) * .46 - .12 : -1, s = (j - .5) * 1.15;
          set(pod, i, q[0] + Math.sin(a) * s + Math.cos(a) * i * .16, y, q[1] - Math.cos(a) * s + Math.sin(a) * i * .16, -a, .40 * light, -(j - .5) * -2.0);
        }
        pod.instanceMatrix.needsUpdate = true;
      }
      tower.visible = beam.visible = !!N.light;
      if (N.light) {
        set(tower, 0, ...N.light, 0, .85 * up); tower.instanceMatrix.needsUpdate = true;
        beam.position.set(N.light[0], N.light[1] + .43 * up, N.light[2]); beam.rotation.y = t * .55;
        beam.material.uniforms.uK.value = up * smooth(.1, .9, dark) * .42; beam.visible = dark > .05;
      }
      const glow = smooth(.75, 1, dark) * (shut ? 0 : 1) * open; lanterns.visible = glow > .01;
      lanterns.material.uniforms.uGlow.value = glow; dust.material.uniforms.uGlow.value = A * open * .55;
      if (!RM && (N.state === 'gold' || N.show > 0) && dark > .95 && (next -= dt) < 0) {
        next = N.show > 0 ? .28 + Math.random() * .3 : 1.1 + Math.random() * 1.6; const i = rockets.findIndex(q => q < -50);
        if (i >= 0) shoot(i, 0);
      }
      let any = false;
      rockets.forEach((q, i) => {
        if (q < -50) return;
        any = true; rockets[i] = q + dt; fire.material.uniforms.uFire.value[i].w = rockets[i];
        if (rockets[i] > 3) rockets[i] = -99;
      });
      fire.visible = any;
      if (dark > .95 && N.show > 0) N.show -= dt;
    }
    /** Finds the places for what moves: over open water, over land. */
    function settle(p, L) {
      const N = night, b = L.m.box, w = b[2] - b[0], c = w / WIDE, r = dice(p.id.length * 97 + p.id.charCodeAt(1) * 7 + 3);
      N.x = (b[0] + b[2]) / 2; N.y = (b[1] + b[3]) / 2;
      const wet = (x, z) => api.shore(L, N.x + x * c, N.y + z * c), sx = (p.sx - N.x) / c, sz = (p.sy - N.y) / c;
      N.h = api.read(L.h, L, L.m.g, p.sx, p.sy); N.salt = N.h < 1.5 && !['nida', 'murcia', 'parnu', 'stockholm'].includes(p.id);
      const pick = (n, far, ok) => {
        const o = [];
        for (let i = 0; i < 900 && o.length < n; i++) {
          const a = r() * 6.283, d = Math.sqrt(r()) * far, x = sx * .6 + Math.cos(a) * d, z = sz * .6 + Math.sin(a) * d;
          if (Math.hypot(x, z) < WIDE * .36 && ok(x, z) && !o.some(q => Math.hypot(q[0] - x, q[1] - z) < far * .5)) o.push([x, z, r() * 6.283]);
        }
        while (o.length < n) o.push([sx, sz, r() * 6.283]);
        return o;
      };
      N.flock = pick(2, 3, (x, z) => wet(x, z) > 6); N.leap = pick(5, 3.4, (x, z) => wet(x, z) > 26);
      {
        const a = (p.turn || 0) * D, c1 = Math.cos(a), s1 = Math.sin(a);
        N.drift = pick(4, 5, (x, z) => {
          const X = (x - sx) * c1 - (z - sz) * s1, Z = (z - sz) * c1 + (x - sx) * s1;
          return Z < -1.4 || Math.abs(X) > 3 && Z < 1.5;
        }).map((q, i) => [q[0], q[1], .75 + i * .38]);
      }
      let top = 0;
      for (let j = 0; j < 40; j++)
        for (let i = 0; i < 40; i++) top = Math.max(top, api.read(L.h, L, L.m.g, lerp(b[0], b[2], .15 + .7 * i / 39), lerp(b[1], b[3], .15 + .7 * j / 39)));
      N.peak = Math.min(1.6, (top - N.h) * u.uEx.value * .8 / u.uUnit.value);
      N.puff = Array.from({ length: PUFFS }, (_, i) => [(i + r() * .7) / PUFFS * 22 - 11, (i % 2 ? 1 : -1) * (1.8 + r() * 4.6), 1.5 + r() * .9]);
      N.light = null;
      if (p.light) {
        const x = api.mx(p.light[0]), y = api.my(p.light[1]);
        N.light = [(x - N.x) / c, Math.max(0, (api.read(L.h, L, L.m.g, x, y) - N.h) * u.uEx.value / u.uUnit.value), (y - N.y) / c];
      }
      {
        const g = lanterns.geometry.attributes.aSpot, q = dice(8);
        for (let i = 0; i < g.count; i++) {
          let x = 0, z = 0;
          for (let k = 0; k < 30; k++) {
            const a = q() * 6.283, d = Math.sqrt(q()) * 1.9; x = sx + Math.cos(a) * d; z = sz + Math.sin(a) * d;
            if (wet(x, z) > 3) break;
          }
          g.setXYZW(i, x, 0, z, q());
        }
        g.needsUpdate = true;
      }
      N.ring = N.state === 'shut' ? .52 : .80; rockets.fill(-99);
    }
    /** Is there enough strength for the soft picture? The quality of the game decides (Settings, Graphics). */
    const strong = () => { const g = S.game; return g.ui.gfx === 'auto' ? g.auto?.mirror !== false : !!g.ui.mirror; };
    /** free: the part of the screen without a panel, 0..1 from the bottom left. */
    function render(cam, free) {
      const A = u.uA.value;
      if (A < .02 || !strong() || !soft) {
        if (A >= .02 && strong()) brew(cam);
        R.setRenderTarget(null); R.render(scene, cam); return [R.info.render.calls, R.info.render.triangles];
      }
      post ||= glass(R); since ??= S.t;
      return post.draw(scene, cam, smooth(0, .8, A) * clamp((S.t - since) / .8, 0, 1), free, .5, small, S.t);
    }
    /* Every shader exists twice: for the screen, and for the soft picture, which is drawn somewhere else first. They are all worked out side by side in the background as soon as the map opens, and one is used only when it is ready:
       otherwise the picture would stand still, on some computers for many seconds, just when the map flies down to a place. The three kinds that only a place has are held by things nobody sees, so they are never forgotten. */
    let soft = false, brewing = null, since = null;
    const held = new THREE.Group(); held.visible = false; scene.add(held);
    {
      const own = { ...u, uHz: X(black), uAt: X(new THREE.Vector4()), uMd: X(new THREE.Vector4()), uMi: X(new THREE.Vector4()) };
      held.add(new THREE.Mesh(new THREE.BufferGeometry(), shade.tree(own)), new THREE.Mesh(new THREE.BufferGeometry(), shade.house(own)), new THREE.Points(new THREE.BufferGeometry(), shade.lamp(own)));
    }
    /** Resolves when the map can be drawn without waiting for a shader. The soft picture follows when it can. */
    function brew(cam) {
      if (brewing) return brewing;
      const tone = R.toneMapping, was = R.getRenderTarget(), sh = R.shadowMap.enabled, T = new THREE.WebGLRenderTarget(4, 4), end = performance.now() + 20000, A = [];
      const go = (to, ...L) => { const old = new Set(R.info.programs); R.setRenderTarget(to); for (const [s, c] of L) R.compile(s, c); return R.info.programs.filter(p => !old.has(p)); };
      const done = async L => { for (const p of L) while (!p.isReady() && performance.now() < end) await new Promise(r => setTimeout(r, 15)); };
      R.shadowMap.enabled = false; R.toneMapping = THREE.NoToneMapping;
      const plain = go(null, [scene, cam]); A.push(...go(T, [flat, flatC])); if (strong()) { post ||= glass(R); A.push(...go(T, [scene, cam]), ...post.brew(go, T)); }
      R.setRenderTarget(was); R.toneMapping = tone; R.shadowMap.enabled = sh; T.dispose(); const full = strong();
      done(A).then(() => { soft = full; if (!full) brewing = null; });
      return brewing = done(plain);
    }
    return { brew, tick, render, sheet, drop, boat, black, night, awake, /** What the player may do somewhere has changed. */ news() {
      night.fresh = true;
    }, sleep() { post?.free(); night.at = null; } };
  }
  return { GL, make, WIDE };
})();
