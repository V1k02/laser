/* Sky, sea, coast, wakes and spray. Uses the global THREE set by index.html. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, lerp, smooth } = P;

  /* ---------- textures ---------- */
  function gustTexture() {
    const d = new Uint8Array(P.NOISE_N * P.NOISE_N * 4);
    P.noiseData.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v * 255; d[i * 4 + 3] = 255; });
    const t = new THREE.DataTexture(d, P.NOISE_N, P.NOISE_N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  }
  /** Tiling fractal noise: R height, G/B slope, A an independent finer noise. */
  function detailTexture() {
    const N = 512, h = new Float32Array(N * N), h2 = new Float32Array(N * N);
    let s = 4242; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const add = (out, cells, w) => {
      const g = Float32Array.from({ length: cells * cells }, rnd);
      for (let j = 0; j < N; j++) {
        const y = j / N * cells, y0 = y | 0, y1 = (y0 + 1) % cells, fy = y - y0, v = fy * fy * (3 - 2 * fy);
        for (let i = 0; i < N; i++) {
          const x = i / N * cells, x0 = x | 0, x1 = (x0 + 1) % cells, fx = x - x0, u = fx * fx * (3 - 2 * fx);
          const a = g[y0 * cells + x0], b = g[y0 * cells + x1], c = g[y1 * cells + x0], d = g[y1 * cells + x1];
          out[j * N + i] += w * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v);
        }
      }
    };
    [[5, .5], [11, .25], [23, .125], [47, .0625], [97, .035]].forEach(([c, w]) => add(h, c, w));
    [[19, .5], [41, .3], [83, .2]].forEach(([c, w]) => add(h2, c, w));
    const d = new Uint8Array(N * N * 4), at = (i, j) => h[((j + N) % N) * N + (i + N) % N];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 4;
      d[k] = clamp(at(i, j), 0, 1) * 255;
      d[k + 1] = clamp(.5 + (at(i + 1, j) - at(i - 1, j)) * 9, 0, 1) * 255;
      d[k + 2] = clamp(.5 + (at(i, j + 1) - at(i, j - 1)) * 9, 0, 1) * 255;
      d[k + 3] = clamp(h2[j * N + i], 0, 1) * 255;
    }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
    return t;
  }

  /* ---------- shared GLSL ---------- */
  const SKY = /* glsl */`
    uniform vec3 uSun, uHaze, uZen, uGlow, uDark, uLit; uniform sampler2D uDetail; uniform vec2 uCloud; uniform float uOvercast, uFall, uVeil; uniform vec2 uCover;      /* js/skies.js says what they are */
    vec3 sky(vec3 d, float cloudAmt) {
      float h = max(d.y, 0.0);
      vec3 c = mix(uHaze, uZen, 1.0 - exp(-h * uFall));
      float s = max(dot(d, uSun), 0.0);
      c += uGlow * (pow(s, 5.0) * .10 + pow(s, 40.0) * .22);
      if (cloudAmt > 0.0) {
        vec2 q = d.xz / (h + .10) * .085 + uCloud;
        if (uVeil > 0.0) {                                           // ice clouds, drawn out by the wind high up
          vec2 e = mat2(.83, .56, -.56, .83) * (d.xz / (h + .16) * .055 + uCloud * .4); float a = textureLod(uDetail, e * vec2(.42, 2.3), 0.0).r * .66 + textureLod(uDetail, e * vec2(1.5, 7.0) + .4, 0.0).r * .34;
          c = mix(c, uLit + uGlow * pow(s, 14.0) * .30, smoothstep(.40, .80, a) * smoothstep(.02, .22, h) * uVeil * .62 * cloudAmt);
        }
        float n = textureLod(uDetail, q, 0.0).r * .62 + textureLod(uDetail, q * 2.9 + .3, 0.0).r * .26 + textureLod(uDetail, q * 8.1, 0.0).r * .12;
        float m = textureLod(uDetail, q + uSun.xz * .022, 0.0).r * .62 + textureLod(uDetail, q * 2.9 + .3 + uSun.xz * .05, 0.0).r * .26 + .06;
        float cov = smoothstep(uCover.x, uCover.x + uCover.y, n);
        float lit = clamp(.62 + (n - m) * 3.6, 0.0, 1.0);
        vec3 cc = mix(uDark, uLit, lit) + uGlow * vec3(1.0, 1.06, 1.09) * pow(s, 12.0) * .35 * (1.0 - cov);
        c = mix(c, cc, cov * smoothstep(.015, .16, h) * cloudAmt * .92);
      }
      return c;
    }`;
  const WAVES = /* glsl */`
    uniform vec4 uWave[8]; uniform vec2 uWave2[8];
    vec3 waveOffset(vec2 p, float cell) {
      vec3 o = vec3(0.0);
      for (int i = 0; i < 8; i++) {
        vec4 w = uWave[i]; float th = w.z * dot(w.xy, p) - uWave2[i].x;
        float a = w.w * (1.0 - smoothstep(.16, .42, cell * w.z / 6.2832)), h = uWave2[i].y * a * cos(th);
        o.xz += w.xy * h; o.y += a * sin(th);
      }
      return o;
    }`;

  /* ---------- the world ---------- */
  class World {
    constructor(renderer, scene) {
      this.renderer = renderer; this.scene = scene;
      this.sun = new THREE.Vector3(-.62, .50, .60).normalize();
      const detail = detailTexture(), gust = gustTexture();
      this.u = {
        uSun: { value: this.sun }, uDetail: { value: detail }, uGust: { value: gust }, uCloud: { value: new THREE.Vector2(.1, .3) }, uOvercast: { value: 0 }, uFall: { value: 3 }, uVeil: { value: 0 }, uCover: { value: new THREE.Vector2(.52, .20) },
        uHaze: { value: new THREE.Color(.56, .72, .85) }, uZen: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uDark: { value: new THREE.Color() }, uLit: { value: new THREE.Color() },
        uWave: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uWave2: { value: Array.from({ length: 8 }, () => new THREE.Vector2()) },
        uT: { value: 0 }, uCenter: { value: new THREE.Vector2() }, uDrift: { value: new THREE.Vector2() }, uFlow: { value: new THREE.Vector2() }, uWindDir: { value: new THREE.Vector2(0, 1) },
        uWind: { value: 6 }, uHs: { value: .2 }, uRefl: { value: null }, uMirror: { value: 1 }, uReflM: { value: new THREE.Matrix4() }, uGustAmt: { value: 1 }, uSide: { value: 0 }, uEdge: { value: 65 }, uBody: { value: new THREE.Vector3(1, 1, 1) }, uTell: { value: 0 }, uGustAt: { value: new THREE.Vector4() },
        uBoat: { value: Array.from({ length: 5 }, () => new THREE.Vector4(1e5, 1e5, 0, 1)) }, uBoatS: { value: [0, 0, 0, 0, 0] }
      };
      scene.fog = new THREE.Fog(0, 200, 3300); scene.fog.color = this.u.uHaze.value;
      this.makeSky(); this.makeLights(); this.makeWater(); this.makeReflection(); this.makeSpray();
      this.setSky('fair', 11);
    }
    /** Another sky (js/skies.js), at once or within two seconds while somebody is looking. The light it throws on everything that shines is made again when it is there. */
    setSky(name, kn, slow) {
      const to = window.Skies.of(name, kn), was = this.heaven; if (was && !this.dawn && Object.keys(to).every(k => String(to[k]) === String(was[k]))) return;
      this.skyName = name; this.dawn = slow && was ? { from: was, to, k: 0 } : null; if (!this.dawn) { this.paintSky(to); this.bakeEnv(); }
    }
    paintSky(S) {
      const u = this.u, L = this.light; this.heaven = S;
      for (const [q, v] of [['uHaze', S.haze], ['uZen', S.zen], ['uGlow', S.glow], ['uDark', S.dark], ['uLit', S.lit]]) u[q].value.setRGB(...v);
      u.uCover.value.set(S.cover, S.soft); u.uFall.value = S.fall; u.uVeil.value = S.veil; u.uOvercast.value = S.grey;
      this.sun.set(-.62, S.sun, .60).normalize(); L.color.setRGB(...S.lamp); L.intensity = S.power;
    }
    makeSky() {
      const m = new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
        vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
        fragmentShader: SKY + `varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = sky(d, 1.0);
          float s = dot(d, uSun); c += vec3(9.0, 7.6, 5.4) * smoothstep(.99965, .99985, s) * (1.0 - uOvercast);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
      });
      this.sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), m);
      this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
    }
    /** The graphics card has lost everything (a phone, while the page was in the background): what was drawn on it is drawn again, the pictures are fetched again. */
    revive() { this.env = null; this.bakeEnv(); this.light.shadow.needsUpdate = true; }
    /** The light of the sky, for everything that shines. Every wind has its own sky; the tools for it stay, or their shaders would be made again each time. */
    bakeEnv() {
      const B = this.baker ||= { g: new THREE.PMREMGenerator(this.renderer), s: new THREE.Scene().add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), new THREE.ShaderMaterial({
        side: THREE.BackSide, uniforms: this.u, toneMapped: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: SKY + 'varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = d.y > 0.0 ? sky(d, 1.0) : mix(vec3(.30,.44,.50), vec3(.03,.13,.16), smoothstep(0.0, -.35, d.y)); gl_FragColor = vec4(c, 1.0); }'
      }))) }, old = this.env;
      this.env = B.g.fromScene(B.s, .01).texture; this.scene.environment = this.env; this.scene.environmentIntensity = .62; if (old) old.dispose();
    }
    makeLights() {
      const l = this.light = new THREE.DirectionalLight(0xffffff, 3.3);
      l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -.0004; l.shadow.normalBias = .018;
      const c = l.shadow.camera; c.left = c.bottom = -5.2; c.right = c.top = 5.2; c.near = 1; c.far = 40;
      this.scene.add(l, l.target);
    }
    makeWater() {
      const R = 230, S = 224, pos = new Float32Array((R * S + 1) * 3), cell = new Float32Array(R * S + 1), idx = [];
      let r = .22;
      for (let i = 0; i < R; i++) {
        const dr = Math.max(.13, r * .0405);
        for (let j = 0; j < S; j++) {
          const a = (j + (i % 2) * .5) / S * Math.PI * 2, k = i * S + j + 1;
          pos[k * 3] = Math.cos(a) * r; pos[k * 3 + 2] = Math.sin(a) * r; cell[k] = Math.max(dr, r * Math.PI * 2 / S);
        }
        r += dr;
      }
      for (let j = 0; j < S; j++) idx.push(0, 1 + (j + 1) % S, 1 + j);
      for (let i = 0; i < R - 1; i++) for (let j = 0; j < S; j++) {
        const a = 1 + i * S + j, b = 1 + i * S + (j + 1) % S, c = a + S, d = b + S;
        if (i % 2) idx.push(a, b, d, a, d, c); else idx.push(a, b, c, b, d, c);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('cell', new THREE.BufferAttribute(cell, 1)); g.setIndex(idx);
      const m = new THREE.ShaderMaterial({
        uniforms: this.u, fog: false,
        vertexShader: WAVES + /* glsl */`
          attribute float cell; uniform vec2 uCenter; varying vec2 vP; varying vec3 vW; varying float vH;
          void main() {
            vec2 p = position.xz + uCenter; vec3 o = waveOffset(p, cell);
            vP = p; vH = o.y; vW = vec3(p.x + o.x, o.y, p.y + o.z);
            gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
          }`,
        fragmentShader: SKY + /* glsl */`
          uniform vec4 uWave[8]; uniform vec2 uWave2[8]; uniform float uMirror; uniform sampler2D uGust, uRefl; uniform mat4 uReflM;
          uniform vec2 uDrift, uWindDir, uFlow; uniform float uT, uWind, uHs, uGustAmt; uniform vec4 uBoat[5]; uniform float uBoatS[5];
          varying vec2 vP; varying vec3 vW; varying float vH;
          uniform float uSide, uEdge, uTell; uniform vec3 uBody; uniform vec4 uGustAt;
          float puffAt(vec2 p) { float side = uSide * tanh(p.x / uEdge); p -= uDrift; return side + clamp((.68 * texture2D(uGust, p / 420.0).r + .32 * texture2D(uGust, p / 150.0 + vec2(.37, .11)).r - .5) * 2.6, -1.0, 1.0) * uGustAmt; }
          void main() {
            vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
            /* keep the sea out of the cockpit, and gather foam along each hull */
            float hullFoam = 0.0, occl = 0.0;
            for (int i = 0; i < 5; i++) {
              vec2 d = vW.xz - uBoat[i].xy;
              if (dot(d, d) < 16.0) {
                float f = dot(d, uBoat[i].zw), s = abs(dot(d, vec2(-uBoat[i].w, uBoat[i].z))), t = clamp((f + 2.1) / 4.2, 0.0, 1.0);
                float b = .665 * pow(max(0.0, 1.0 - pow(abs(t - .40) / .62, 2.6)), .62), sd = max(s - b, abs(f) - 2.06);
                if (f > -1.42 && f < .0 && s < .37 && uBoatS[i] >= 0.0) discard;
                float sp = max(uBoatS[i], 0.0);
                occl = max(occl, 1.0 - smoothstep(0.0, .55, sd));
                hullFoam = max(hullFoam, (1.0 - smoothstep(.0, .10 + .11 * sp * (1.0 - t * .6), sd)) * smoothstep(.8, 3.5, sp));
              }
            }
            float puff = puffAt(vP); vec2 wP = vP - uFlow;      // wP: a place on the water that moves with the current
            /* cat's paws. A gust shows as dark water, because its small steep ripples face the darker sky overhead instead of mirroring the bright horizon. Its edges run out in streaks along the wind; between gusts the water is smoother and paler */
            vec2 cross = vec2(-uWindDir.y, uWindDir.x), q = vP - uDrift, wq = vec2(dot(q, cross), dot(q, uWindDir)), gp = vP - uGustAt.xy, gw = vec2(dot(gp, cross), -dot(gp, uWindDir));
            float torn = texture2D(uDetail, wq / vec2(47.0, 138.0)).r * .62 + texture2D(uDetail, wq / vec2(13.0, 31.0) + .37).a * .38 - .5;
            float sent = uGustAt.w > 0.0 ? smoothstep(-3.0, 3.0, gw.y - uGustAt.z + torn * 22.0 - gw.x * gw.x * .012) * (1.0 - smoothstep(-6.0, 6.0, gw.y - uGustAt.z - uGustAt.w + torn * 22.0)) * (1.0 - smoothstep(22.0, 38.0, abs(gw.x) + torn * 30.0)) : 0.0;      /* a gust sent by a training level */
            float paw = max(smoothstep(.10, .58, puff + torn * 1.35), sent), calm = smoothstep(.0, .75, -puff - torn * .8) * (1.0 - sent);
            float fine = 1.0 - smoothstep(12.0, 260.0, dist), far = smoothstep(60.0, 900.0, dist);
            vec3 N = vec3(0.0, 1.0, 0.0); float fold = 0.0;
            for (int i = 0; i < 8; i++) {
              vec4 w = uWave[i]; float th = w.z * dot(w.xy, vP) - uWave2[i].x, ka = w.z * w.w * (1.0 - smoothstep(18.0, 60.0, dist * w.z / 14.0));
              N.xz -= w.xy * ka * cos(th); N.y -= uWave2[i].y * ka * sin(th); fold += uWave2[i].y * ka * sin(th);
            }
            float chop = (.16 + .055 * uWind) * (1.0 + .25 * paw - .5 * calm);
            vec2 t1 = uWindDir * uT, side = vec2(-uWindDir.y, uWindDir.x) * uT;
            vec2 d1 = texture2D(uDetail, wP / 3.4 - t1 * .16 + side * .02).gb - .5, d2 = texture2D(uDetail, wP / 1.45 - t1 * .34 - side * .05).gb - .5;
            vec2 d3 = texture2D(uDetail, wP / 13.0 - t1 * .05).gb - .5;
            N.xz -= chop * (d1 * .95 + d2 * .62 * fine + d3 * .9) * mix(1.0, .32, far);
            /* the ripples themselves: a hand's breadth to half a metre, their crests across the wind, running before it */
            float near = 1.0 - smoothstep(25.0, 130.0, dist);
            if (paw * near > .01) {
              float r1 = texture2D(uDetail, wq / vec2(5.2, 1.9) - vec2(0.0, uT * .42)).b - .5, r2 = texture2D(uDetail, wq / vec2(2.3, .93) + vec2(.31, .17 - uT * .8)).b - .5, r3 = texture2D(uDetail, wq.yx / vec2(2.9, 2.1) - vec2(uT * .3, 0.0)).g - .5;
              N.xz -= paw * near * (uWindDir * (r1 * 1.05 + r2 * .95) + cross * r3 * .42);
            }
            N = normalize(N);
            vec3 R = reflect(-V, N); R.y = abs(R.y) + .05 + .16 * far + .22 * paw; R = normalize(R);
            float nv = max(dot(N, V), 0.0), F = .02 + .98 * pow(1.0 - nv, 5.0); F *= mix(.92, .60, far) * (1.0 - .52 * paw) * (1.0 + .10 * calm);
            vec3 refl = sky(R, 1.0 - .55 * far);
            vec4 rp = uReflM * vec4(vW.x, 0.0, vW.z, 1.0); vec2 ruv = rp.xy / rp.w + N.xz * vec2(.10, .16) * mix(1.0, .25, far);
            vec4 pr = texture2D(uRefl, ruv); pr *= uMirror * (1.0 - .55 * paw); refl = mix(refl, pr.rgb / max(pr.a, .001), pr.a);
            /* light scattered back out of the water: greener and brighter through the crests */
            float crest = clamp(vH / max(uHs, .05) * .9 + .45, 0.0, 1.6), back = pow(max(dot(V, -uSun) * .5 + .5, 0.0), 3.0);
            vec3 body = mix(vec3(.004, .040, .060), vec3(.010, .125, .135), crest * .42 + .12) + vec3(.012, .16, .13) * crest * crest * back * .32;
            body *= uBody * (1.0 - .40 * paw + .10 * calm);
            vec3 col = mix(body, refl, F); col = mix(col, vec3(.012, .050, .082), .60 * paw) * (1.0 + .28 * calm); col *= 1.0 - .55 * uTell * sign(uSide) * tanh(vP.x / uEdge);
            float gl = max(dot(R, uSun), 0.0), sharp = mix(900.0, 90.0, smoothstep(0.0, 160.0, dist));
            col += uGlow * vec3(1.0, 1.075, 1.127) * (pow(gl, mix(sharp, 70.0, paw * .7)) * mix(7.0, .35, far) * (1.0 - .55 * paw) + pow(gl, 40.0) * .10) * (1.0 - uOvercast) * (1.0 - pr.a);
            /* foam: breaking crests, wind streaks, hull */
            vec4 fx = texture2D(uDetail, wP / 2.3 - t1 * .03), fy = texture2D(uDetail, wP / .74);
            float cells = smoothstep(.36, .74, fx.a * .6 + fy.a * .55);
            float cap = (1.0 - smoothstep(90.0, 420.0, dist)) * smoothstep(.36, .74, fold + (paw * .10) + (uWind - 8.5) * .045 + (fx.r - .5) * .55) * smoothstep(4.4, 8.0, uWind + paw * 1.5);
            float foam = clamp(cap * (.35 + cells) + hullFoam * (.30 + cells * 1.1), 0.0, 1.0) * mix(1.0, .55, far);
            col = mix(col, vec3(.86, .91, .93) * (.62 + .38 * max(dot(N, uSun), 0.0)), foam * .92);
            col *= 1.0 - .38 * occl * (1.0 - foam);
            col = mix(col, uHaze, smoothstep(500.0, 3300.0, dist) * .92);
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      });
      this.water = new THREE.Mesh(g, m); this.water.frustumCulled = false; this.scene.add(this.water);
    }
    makeReflection() {
      this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      this.u.uRefl.value = this.rt.texture; this.rcam = new THREE.PerspectiveCamera();
      this.clip = [new THREE.Plane(new THREE.Vector3(0, 1, 0), .12)];
    }
    /** Reflections: size of the mirror image as a share of the screen, 0 for none. */
    setQuality(shadow, mirror) { this.light.castShadow = shadow; this.mirror = mirror; this.u.uMirror.value = mirror ? 1 : 0; }
    /** Runs f, which makes shaders, as if the picture were being drawn just then, or the mirror image in the water: that one is cut off at the surface and has no colours of the screen yet, so it needs shaders of its own. shadow: with or without shadows. */
    as(mirror, shadow, f) {
      const r = this.renderer, L = this.light, was = L.castShadow, to = r.getRenderTarget(), tm = r.toneMapping; L.castShadow = shadow;
      if (mirror) {
        this.nook ||= new THREE.WebGLRenderTarget(4, 4); this.void ||= new THREE.Scene(); r.setRenderTarget(this.nook);
        r.toneMapping = THREE.NoToneMapping; r.clippingPlanes = this.clip; r.render(this.void, this.rcam);
      }      // three.js takes notice of the cut only when it draws: it draws nothing, very small
      try {
        f();
      } finally { if (mirror) { r.clippingPlanes = []; r.render(this.void, this.rcam); r.setRenderTarget(to); r.toneMapping = tm; } L.castShadow = was; }
    }
    renderReflection(cam, w, h, hide) {
      const k = this.mirror ?? .5;
      if (!k) return;
      if (this.rt.width !== (w * k | 0) || this.rt.height !== (h * k | 0)) this.rt.setSize(Math.max(4, w * k | 0), Math.max(4, h * k | 0));
      const c = this.rcam, r = this.renderer, dir = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      cam.getWorldDirection(dir);
      c.position.set(cam.position.x, -cam.position.y, cam.position.z);
      c.up.set(up.x, -up.y, up.z).negate();
      c.lookAt(cam.position.x + dir.x, -(cam.position.y + dir.y), cam.position.z + dir.z);
      c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); c.updateMatrixWorld();
      this.u.uReflM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
      const off = [this.water, this.sky, this.spray, ...hide].filter(o => o.visible); off.forEach(o => o.visible = false);
      const fog = this.scene.fog, tm = r.toneMapping, au = r.shadowMap.autoUpdate;
      r.toneMapping = THREE.NoToneMapping; r.clippingPlanes = this.clip; r.shadowMap.autoUpdate = false;
      r.setRenderTarget(this.rt); r.setClearColor(0, 0); r.clear(); r.render(this.scene, c); r.setRenderTarget(null);
      r.toneMapping = tm; r.clippingPlanes = []; r.shadowMap.autoUpdate = au; this.scene.fog = fog; off.forEach(o => o.visible = true);
    }
    makeSpray() {
      const n = this.nSpray = 520, g = new THREE.BufferGeometry();
      this.sp = { p: new Float32Array(n * 3), v: new Float32Array(n * 3), a: new Float32Array(n), i: 0 };
      g.setAttribute('position', new THREE.BufferAttribute(this.sp.p, 3)); g.setAttribute('life', new THREE.BufferAttribute(this.sp.a, 1));
      this.spray = new THREE.Points(g, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uS: { value: 500 } },
        vertexShader: 'attribute float life; varying float vL; uniform float uS; void main(){ vL = life; vec4 m = modelViewMatrix * vec4(position,1.0); gl_PointSize = life <= 0.0 ? 0.0 : clamp(uS * (.012 + .040 * (1.0 - life)) / -m.z, 1.0, 40.0); gl_Position = projectionMatrix * m; }',
        fragmentShader: 'varying float vL; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vec3(.93,.97,1.0), smoothstep(.5,.1,d) * vL * .55); \n#include <colorspace_fragment>\n }'
      }));
      this.spray.frustumCulled = false; this.scene.add(this.spray);
    }
    emit(x, y, z, vx, vy, vz) {
      const s = this.sp, i = s.i = (s.i + 1) % this.nSpray;
      s.p.set([x, y, z], i * 3); s.v.set([vx, vy, vz], i * 3); s.a[i] = 1;
    }
    /** Copy the simulation state into the shaders. */
    sync(dt, wind, sea, focus, boats) {
      const u = this.u;
      u.uT.value = (u.uT.value + dt) % 3600; u.uCenter.value.set(focus.x, focus.z); u.uDrift.value.set(wind.drift[0] % 63000, wind.drift[1] % 63000);
      u.uWindDir.value.set(-Math.sin(wind.from), Math.cos(wind.from)); u.uWind.value = wind.now;
      if (wind.flow) { u.uFlow.value.x = (u.uFlow.value.x + wind.flow.x * dt) % 63000; u.uFlow.value.y = (u.uFlow.value.y + wind.flow.z * dt) % 63000; }
      this.flow = wind.flow; u.uHs.value = sea.hs; u.uGustAmt.value = .35 + .65 * wind.gust;
      u.uSide.value = wind.plan ? wind.plan.side : 0; const sent = wind.sent;
      if (sent) u.uGustAt.value.set(sent[0], sent[1], sent[2], sent[3]); else u.uGustAt.value.w = 0;
      // tell: a training level shows the windy side more plainly than real water does
      u.uEdge.value = wind.plan && wind.plan.edge || 65; u.uTell.value = wind.plan && wind.plan.tell || 0;
      const Q = this.dawn;
      if (Q) {
        Q.k = Math.min(1, Q.k + dt / 2); this.paintSky(Q.k < 1 ? window.Skies.mix(Q.from, Q.to, smooth(0, 1, Q.k)) : Q.to);
        if (Q.k === 1) { this.dawn = null; this.bakeEnv(); }
      }
      u.uCloud.value.x += dt * .00035; u.uCloud.value.y += dt * .0006;
      sea.c.forEach((c, i) => { u.uWave.value[i].set(c.dx, c.dz, c.k, c.a * sea.grown); u.uWave2.value[i].set(c.ph, c.q / sea.grown); });
      for (let i = 0; i < 5; i++) {
        const b = boats[i];
        if (b) {
          u.uBoat.value[i].set(b.x + Math.cos(b.heading) * Math.sin(b.heel) * -.06, b.z + Math.sin(b.heading) * Math.sin(b.heel) * -.06, Math.sin(b.heading), -Math.cos(b.heading));
          u.uBoatS.value[i] = b.capsized ? -1 : Math.abs(b.u);
        }
        else u.uBoat.value[i].set(1e5, 1e5, 0, 1);
      }
      this.light.target.position.set(focus.x, 2.4, focus.z); this.light.position.copy(this.light.target.position).addScaledVector(this.sun, 18);
      const s = this.sp;
      for (let i = 0; i < this.nSpray; i++) if (s.a[i] > 0) {
        s.a[i] = Math.max(0, s.a[i] - dt * 1.5); s.v[i * 3 + 1] -= 9.8 * dt;
        const k = 1 - dt * 1.2; s.v[i * 3] = s.v[i * 3] * k + wind.mean * .25 * u.uWindDir.value.x * dt * 4;
        s.v[i * 3 + 2] = s.v[i * 3 + 2] * k + wind.mean * .25 * u.uWindDir.value.y * dt * 4;
        for (let j = 0; j < 3; j++) s.p[i * 3 + j] += s.v[i * 3 + j] * dt;
        if (s.p[i * 3 + 1] < -.2) s.a[i] = 0;
      }
      this.spray.geometry.attributes.position.needsUpdate = this.spray.geometry.attributes.life.needsUpdate = true;
    }

    /* ---------- coast ---------- */
    coastHeight(a, r) {                                            // a: bearing from north, r: metres
      const n = (x, y) => P.noise(x, y), edge = 980 + 330 * n(a * .31 + .2, .3) + 90 * n(a * 1.7, .7);
      const k = clamp((r - edge) / 620, 0, 1), end = smooth(1.95, 1.45, Math.abs(a));
      if (r < edge) return -6;
      const hill = 34 * n(a * .55 + 1.1, r / 5200) + 175 * Math.pow(n(a * .42, r / 4100 + .4), 1.7) * smooth(.12, 1, k) + 26 * n(a * 2.3, r / 900);
      return -6 + (hill * (this.hill ?? 1) * smooth(0, .55, k) + 9 * smooth(0, .05, k)) * end;
    }
    /** Shore for a venue: hills 1 is home, .1 flat country, 2 and up mountains. */
    setHills(k, light) { this.hill = k; this.shore(); this.coastModels.Lighthouse.visible = light; }
    /** The usual coast shows unless a destination has its own. Built anew only when it is to be seen and the hills are others. */
    shore() {
      const on = !this.land && !this.soon;
      if (on && this.grown !== (this.hill ?? 1)) {
        this.scene.remove(this.coast);
        this.coast.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.isMesh && o.userData.land) o.geometry.dispose(); });
        this.addCoast(this.coastModels);
      }
      this.coast.visible = on;
    }
    addCoast(models) {
      this.coastModels = models; this.grown = this.hill ?? 1; const shore = this.coast = new THREE.Group(); this.scene.add(shore);
      const A = 300, R = 26, pos = [], col = [], idx = [], c = new THREE.Color();
      for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
        const a = lerp(-2, 2, i / A), r = 930 + 1500 * Math.pow(j / R, 1.35), h = this.coastHeight(a, r);
        pos.push(Math.sin(a) * r, h, -Math.cos(a) * r);
        const n = P.noise(a * 3.1, r / 260), m = P.noise(a * 9, r / 90);
        if (h < 2.5)
          c.setRGB(.46, .40, .29);
        else if (n * .7 + m * .3 > .50) c.setRGB(.035 + .03 * m, .085 + .04 * m, .03); else c.setRGB(.17 + .08 * m, .19 + .05 * m, .085);
        if (h > 105) c.lerp(new THREE.Color(.26, .25, .22), smooth(105, 170, h) * .7);
        if (h > 230) c.lerp(new THREE.Color(.42, .42, .41), smooth(230, 330, h) * .6);
        col.push(c.r, c.g, c.b);
      }
      for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; idx.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const land = new THREE.Mesh(g, this.turf ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
      land.userData.land = true; shore.add(land);
      let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      /* The shore is planted in slices, so that only what is in the picture is drawn. */
      const SLICES = 12, tint = new THREE.Color();
      const put = (parts, n, test, colours) => {
        const ms = Array.from({ length: SLICES }, () => []), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0); let count = 0;
        for (let t = 0; count < n && t < n * 60; t++) {
          const a = lerp(-1.7, 1.7, rnd()), r = lerp(1000, 1900, rnd() ** 1.6), h = this.coastHeight(a, r), k = test(a, r, h);
          if (!k) continue; count++;
          const at = new THREE.Vector3(Math.sin(a) * r, h - .4, -Math.cos(a) * r), size = new THREE.Vector3(k, k * (.8 + .4 * rnd()), k);
          ms[Math.min(SLICES - 1, (a + 1.7) / 3.4 * SLICES | 0)].push(new THREE.Matrix4().compose(at, q.setFromAxisAngle(up, rnd() * 6.28), size));
        }
        for (const slice of ms) for (const p of parts) {
          if (!slice.length) continue; const im = new THREE.InstancedMesh(p.geometry, p.material, slice.length);
          slice.forEach((m, i) => {
            im.setMatrixAt(i, m);
            if (colours) { const v = .74 + .42 * ((i * 7919) % 101) / 101; im.setColorAt(i, tint.setRGB(v * (.92 + .16 * ((i * 31) % 17) / 17), v, v * .94)); }
          });
          im.computeBoundingSphere(); shore.add(im);
        }
      };
      const meshes = name => { const parts = []; models[name].traverse(o => { if (o.isMesh) parts.push(o); }); return parts; };
      const town = (a, r) => P.noise(a * 1.9 + .2, r / 2600);
      put(meshes('House'), 130, (a, r, h) => h > 3.5 && h < 42 && town(a, r) > .54 ? 1.15 : 0);
      // the light trees of the destinations: the shore is never nearer than a few hundred metres
      const leaves = this.leaves ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide });
      put([{ geometry: window.Shores.tree('leaf'), material: leaves }], 3600, (a, r, h) => h > 4 && h < 120 && P.noise(a * 3.1, r / 260) > .47 ? 1.4 + rnd() * 1.3 : 0, true);
      const la = -.62; let lr = 950; while (this.coastHeight(la, lr) < 4 && lr < 1500) lr += 6;
      const L = models.Lighthouse; L.position.set(Math.sin(la) * lr, this.coastHeight(la, lr) - .5, -Math.cos(la) * lr); L.scale.setScalar(1.5); shore.add(L);
    }
    /** The real land of a destination (js/shores.js) in place of the usual coast, or null for that one again. soon: the land is on its way, only water until then. */
    setLand(L, soon) {
      this.soon = soon;
      if (this.land) { this.scene.remove(this.land.group); this.land.dispose(); }
      this.land = L || null; this.u.uBody.value.set(...(L?.p.tint || [1, 1, 1]));
      if (L) { L.light(this.sun); this.scene.add(L.group); }
      this.shore();
    }
  }

  /* ---------- wake: a foam ribbon laid along the boat's track and carried by the waves ---------- */
  class Wake {
    constructor(world) {
      this.n = 110; this.s = []; this.world = world;
      const g = this.g = new THREE.BufferGeometry(), idx = [];
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3));
      g.setAttribute('d', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3));
      for (let i = 0; i < this.n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setIndex(idx);
      this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: world.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
        vertexShader: WAVES + 'attribute vec3 d; varying vec3 vD; varying vec2 vP; void main(){ vD = d; vP = position.xz; vec3 o = waveOffset(position.xz, .3); gl_Position = projectionMatrix * viewMatrix * vec4(position.x + o.x, o.y + .025, position.z + o.z, 1.0); }',
        fragmentShader: `uniform sampler2D uDetail; uniform vec2 uFlow; varying vec3 vD; varying vec2 vP;
          void main(){ float x = abs(vD.x), age = vD.y, str = vD.z; vec2 q = vP - uFlow;
            float n = texture2D(uDetail, q / 1.9).a * .6 + texture2D(uDetail, q / .62).a * .5;
            float mid = (1.0 - smoothstep(.10, .55, x)) * exp(-age * .32), arm = smoothstep(.70, .90, x) * (1.0 - smoothstep(.93, 1.0, x)) * exp(-age * .22) * .75;
            float a = clamp((mid + arm) * smoothstep(.34, .80, n + (mid + arm) * .30) * str, 0.0, 1.0);
            gl_FragColor = vec4(vec3(.80, .88, .90), a * .85);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      }));
      this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; world.scene.add(this.mesh);
    }
    clear() { this.s.length = 0; }
    update(dt, b) {
      const sh = Math.sin(b.heading), ch = Math.cos(b.heading), x = b.x - sh * 1.95, z = b.z + ch * 1.95, L = this.s;
      const f = this.world.flow;
      for (const p of L) { p.age += dt; if (f) { p.x += f.x * dt; p.z += f.z * dt; } }      // a wake lies in the water and goes where it goes
      const now = { x, z, nx: ch, nz: sh, age: 0, str: smooth(.7, 3.2, b.u) * (b.capsized ? 0 : 1), sp: Math.abs(b.u) };
      if (L.length < 2 || Math.hypot(L[1].x - x, L[1].z - z) > .55) L.unshift(now); else L[0] = now;
      if (L.length > this.n) L.length = this.n;
      const p = this.g.attributes.position.array, d = this.g.attributes.d.array;
      for (let i = 0; i < this.n; i++) {
        const s = L[Math.min(i, L.length - 1)], w = .46 + s.age * (.16 + .10 * s.sp), live = i < L.length - 1 ? s.str * clamp(1 - s.age / 11, 0, 1) : 0;
        for (let k = 0; k < 2; k++) {
          const e = k ? 1 : -1, j = (i * 2 + k) * 3; p[j] = s.x + s.nx * w * e; p[j + 2] = s.z + s.nz * w * e; d[j] = e;
          d[j + 1] = s.age; d[j + 2] = live;
        }
      }
      this.g.attributes.position.needsUpdate = this.g.attributes.d.needsUpdate = true;
    }
  }
  /** What a current does at everything that is anchored: a small bow wave and a tail of broken water down the stream. That is how one sees from a boat which way the water goes. One mesh for all buoys, on the waves. */
  class Tails {
    constructor(world) {
      this.world = world; this.key = ''; this.g = new THREE.BufferGeometry();
      this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({
        uniforms: { ...world.u, uSpeed: this.speed = { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
        vertexShader: WAVES + 'attribute vec3 d; varying vec3 vD; void main(){ vD = d; vec3 o = waveOffset(position.xz, .3); gl_Position = projectionMatrix * viewMatrix * vec4(position.x + o.x, o.y + .03, position.z + o.z, 1.0); }',
        fragmentShader: `uniform sampler2D uDetail; uniform float uSpeed, uT; varying vec3 vD;
          void main() {      // vD: metres across, metres down the stream, size of the thing
            float t = abs(vD.x), s = vD.y, r = vD.z, run = uT * uSpeed;
            float n = texture2D(uDetail, vec2(vD.x, s - run) / 2.1).a * .6 + texture2D(uDetail, vec2(vD.x, s - run * .8) / .7).a * .5;
            float u = (t - r * .9 - max(s, 0.0) * .20) / (.10 + .035 * max(s, 0.0)), w = (length(vec2(t, min(s, 0.0))) - r * 1.15) / .11;
            float arm = exp(-u * u) * smoothstep(-.1, .5, s) * exp(-s * .13 / r) * 1.25;
            float core = (1.0 - smoothstep(r * .35, r * 1.0 + s * .05, t)) * smoothstep(r * .4, r * 1.4, s) * exp(-s * .16 / r) * 1.05;
            float bow = exp(-w * w) * (1.0 - smoothstep(-.15, .25, s)) * .9;
            float a = arm + core + bow; a *= smoothstep(.36, .74, n + a * .30) * smoothstep(.04, .34, uSpeed);
            gl_FragColor = vec4(vec3(.82, .89, .91), clamp(a, 0.0, 1.0) * .85);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`
      }));
      this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false; world.scene.add(this.mesh);
    }
    /** at: [x, z, radius] of what is anchored, wind: with the current. */
    update(at, wind) {
      const F = wind.flow; this.mesh.visible = !!F && at.length > 0;
      if (!this.mesh.visible) return;
      const v = Math.hypot(F.x, F.z), key = `${F.x},${F.z},${F.side}|${at.join()}`; this.speed.value = v;
      if (key === this.key) return;
      this.key = key;
      const fx = F.x / v, fz = F.z / v, W = 4, L = 22, pos = [], d = [], idx = [];
      for (const [x, z, r] of at) {
        const o = pos.length / 3;
        for (let i = 0; i <= L; i++)
          for (let k = 0; k <= W; k++) {
            const s = (-1.8 + (i / L) ** 1.4 * 13) * r / .5 * .6, t = (k / W * 2 - 1) * (r * 1.4 + Math.max(0, s) * .28 + .25);
            pos.push(x + fx * s - fz * t, 0, z + fz * s + fx * t); d.push(t, s, r);
          }
        for (let i = 0; i < L; i++) for (let k = 0; k < W; k++) { const a = o + i * (W + 1) + k, b = a + W + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
      }
      this.g.dispose(); this.g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      this.g.setAttribute('d', new THREE.Float32BufferAttribute(d, 3)); this.g.setIndex(idx);
    }
  }
  window.World = World; window.Wake = Wake; window.Tails = Tails;
})();
