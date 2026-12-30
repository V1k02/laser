/* Geometry travels squeezed: the boats and the sailor (js/models.bin), the club and what stands in its shop (club/*.bin).
 * Every number is stored as the difference from what its neighbours in the mesh suggest, one byte plane after the other, and that is gzipped. blender/squeeze.mjs is the other direction.
 * This file is also its own worker, so the page stays smooth meanwhile. No numbers are lost here. */
(function () {
  'use strict';
  // how many triangles back a neighbour is looked for; undoes the folding of the sign into the lowest bit
  const BACK = 12, un = z => z >>> 1 ^ -(z & 1);
  /** Reads the streams of a parcel mesh by mesh. at: where each kind of stream begins. */
  function reader(b, at) {
    const cur = { ...at }, take = (k, n) => { const o = cur[k]; cur[k] = o + n; return b.subarray(o, o + n); };
    /** Triangles: how far each corner lies behind the next new point; 0 is that point. */
    function index(nt, nv) {
      const I = nv > 65535 ? new Uint32Array(nt * 3) : new Uint16Array(nt * 3), c = [take('i', nt), take('i', nt), take('i', nt)]; let hi = 0;
      for (let t = 0, o = 0; t < nt; t++)
        for (let k = 0; k < 3; k++, o++) {
          const d = c[k][t];
          if (!d) I[o] = hi++; else if (d < 255) I[o] = hi - d; else { const f = take('f', 3); I[o] = hi - (f[0] | f[1] << 8 | f[2] << 16); }
        }
      return I;
    }
    /** For every point: a neighbour (A), and where two are known, the third corner of the triangle on the other side of them (a + b - c). */
    function walk(I, nv) {
      const A = new Int32Array(nv), B = new Int32Array(nv), C = new Int32Array(nv).fill(-1); let hi = 0;
      for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) {
        const v = I[t + k]; if (v !== hi) continue; hi++; let a = I[t + (k + 1) % 3], b = I[t + (k + 2) % 3]; if (a < b) { const s = a; a = b; b = s; }
        if (a < v) {
          A[v] = a; B[v] = b;
          for (let q = t - 3; q >= 0 && q >= t - BACK * 3; q -= 3) {
            const x = I[q], y = I[q + 1], z = I[q + 2];
            if ((x === a || y === a || z === a) && (x === b || y === b || z === b)) { C[v] = x + y + z - a - b; break; }
          }
        } else A[v] = b < v ? b : v - 1;
      }
      return { A, B, C };
    }
    /** n whole numbers per point, w bytes each, guessed from the parallelogram. X has s places per point. */
    function grid(k, X, s, n, w, W, nv, same) {
      const { A, B, C } = W, m = same ? same.fresh : nv, bits = 32 - w * 8, pl = Array.from({ length: n * w }, () => take(k, m));
      for (let j = 0; j < n; j++) {
        const l = pl[j], h = w > 1 ? pl[n + j] : null, g = w > 2 ? pl[2 * n + j] : null; let i = 0;
        for (let v = 0; v < nv; v++) {
          if (same && same.of[v] >= 0) { X[v * s + j] = X[same.of[v] * s + j]; continue; }
          const c = C[v], a = A[v], p = c >= 0 ? X[a * s + j] + X[B[v] * s + j] - X[c * s + j] : a >= 0 ? X[a * s + j] : 0,
            z = l[i] | (h ? h[i] << 8 : 0) | (g ? g[i] << 16 : 0);
          i++;
          X[v * s + j] = bits && w < 3 ? p + un(z) & (1 << w * 8) - 1 : p + un(z);
        }
      }
      return X;
    }
    /** Which points lie where an earlier one does: the edges of flat faces and the seams of the pictures. */
    function twins(nv) {
      const l = take('r', nv), h = take('r', nv), of = new Int32Array(nv).fill(-1); let fresh = 0;
      for (let v = 0; v < nv; v++) { const d = l[v] | h[v] << 8; if (d) of[v] = v - d; else fresh++; }
      return { of, fresh };
    }
    /** n bytes per point, guessed from the neighbour, or from the point in the same place. */
    function bytes(k, X, s, n, W, nv, of) {
      const A = W.A;
      for (let j = 0; j < n; j++) {
        const l = take(k, nv);
        for (let v = 0; v < nv; v++) { const e = of && of[v] >= 0 ? of[v] : A[v]; X[v * s + j] = (e >= 0 ? X[e * s + j] : 0) + un(l[v]); }
      }
      return X;
    }
    return { take, index, walk, grid, twins, bytes };
  }
  /** One mesh of the club. Metres and picture places come out as the shaders want them. */
  function part(R, m) {
    const N = m.nv, I = R.index(m.nt, N), W = R.walk(I, N), T = R.twins(N), q = R.grid('p', new Uint16Array(N * 3), 3, 3, 2, W, N, T),
      P = new Float32Array(N * 3), U = new Float32Array(N * 2), o = { I, P, U };
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = m.lo[k] + q[i * 3 + k] / 65535 * m.size[k];
    o.n = R.bytes('n', new Int8Array(N * 4), 4, 3, W, N);
    if (m.mat !== 'ground') {
      const t = R.grid('u', new Uint16Array(N * 2), 2, 2, 2, W, N);
      for (let i = 0; i < N; i++) { U[i * 2] = m.ulo[0] + t[i * 2] / 65535 * m.us[0]; U[i * 2 + 1] = 1 - (m.ulo[1] + t[i * 2 + 1] / 65535 * m.us[1]); }
    } else for (let i = 0; i < N; i++) { U[i * 2] = P[i * 3] / 1.7; U[i * 2 + 1] = P[i * 3 + 2] / 1.7; }
    o.c = R.bytes('c', new Uint8Array(N * 4), 4, 4, W, N);
    if (m.lm)
      o.v = R.grid('v', new Uint16Array(N * 2), 2, 2, 2, W, N);
    else {
      const l = o.l = R.bytes('l', new Uint8Array(N * 4), 4, 4, W, N, T.of);
      for (let i = 0; i < N * 4; i += 4) { const g = l[i + 1]; l[i] += g; l[i + 2] += g; }
    }      // red and blue go with green
    return o;
  }
  /** The boats: a glTF file whose points and triangles are squeezed. What comes out is an ordinary .glb again. */
  function glb(b) {
    const V = new DataView(b.buffer, b.byteOffset), nj = V.getUint32(0, true), j = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + nj))),
      R = reader(b, j.at), G = j.gltf, all = [],
      put = a => {
      const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); all.push(u);
      return u.length;
    };
    let at = 0;
    const view = a => {
      const i = G.bufferViews.length, n = put(a); G.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: n }); at += n;
      if (at & 3) { put(new Uint8Array(4 - (at & 3))); at += 4 - (at & 3); }
      return i;
    };
    for (const f of j.whole) {
      G.bufferViews[f.view] = null; const n = f.size, o = R.take('w', n), k = f.view; put(o);
      G.bufferViews[k] = { buffer: 0, byteOffset: at, byteLength: n }; at += n;
      if (at & 3) { put(new Uint8Array(4 - (at & 3))); at += 4 - (at & 3); }
    }
    for (const m of j.prims) {
      const N = m.nv, I = R.index(m.nt, N), W = R.walk(I, N), T = R.twins(N), set = (k, a) => { G.accessors[k].bufferView = view(a); }; set(m.I, I);
      const p = R.grid('p', new Int32Array(N * 3), 3, 3, 3, W, N, T); set(m.P, Float32Array.from(p, x => x * j.step));
      const n = R.grid('n', new Int32Array(N * 3), 3, 3, 2, { A: W.A, B: W.B, C: new Int32Array(N).fill(-1) }, N), F = new Float32Array(N * 3);
      for (let i = 0; i < N * 3; i++) F[i] = (n[i] << 16 >> 16) / 32767;
      set(m.N, F);
      if (m.T !== undefined) set(m.T, R.grid('u', new Uint16Array(N * 2), 2, 2, 2, W, N));
      if (m.J !== undefined) {
        set(m.J, R.bytes('j', new Uint8Array(N * 4), 4, 4, W, N, T.of));
        set(m.W, R.bytes('g', new Uint8Array(N * 4), 4, 4, W, N, T.of));
      }
    }
    G.buffers = [{ byteLength: at }]; let s = JSON.stringify(G);
    const js = new TextEncoder().encode(s + ' '.repeat(3)), nJ = js.length & ~3, out = new Uint8Array(28 + nJ + at), D = new DataView(out.buffer);
    [0x46546c67, 2, out.length, nJ, 0x4e4f534a].forEach((x, i) => D.setUint32(i * 4, x, true));
    out.set(js.subarray(0, nJ), 20); D.setUint32(20 + nJ, at, true); D.setUint32(24 + nJ, 0x004e4942, true);
    let o = 28 + nJ; for (const a of all) { out.set(a, o); o += a.length; } return out;
  }
  /** Opens the gzip, unless the server did so on the way. */
  const open = async b => b[0] === 31 && b[1] === 139
    ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
    : b;
  const parts = async (b, man) => {
    b = await open(b); const R = reader(b, man.at), out = [];
    for (const m of man.meshes) out.push(part(R, m));
    return out;
  }, boats = async b => glb(await open(b));
  /** The other sailors (js/looks.bin, written by blender/make_sailor_looks.py): how far every point of the first one moves for each of them. man: his points, normals and triangles by material.
   *  Gives for every look { P, N, LP, LN } (body and glasses), and last what they share: where the head finds its picture, the tied-back hair, and the list from the file as bytes. */
  async function looks(b, man) {
    b = await open(b);
    const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), list = b.subarray(4, 4 + n), H = JSON.parse(new TextDecoder().decode(list));
    let at = 4 + n;
    const read = (count, wide, by = 1, was = null) => {
      const m = count * wide, out = new Float32Array(m);
      for (let k = 0; k < wide; k++) {
        let v = 0;
        for (let i = 0; i < count; i++) {
          const z = b[at + k * count + i] | b[at + m + k * count + i] << 8; v += z & 1 ? -(z + 1) / 2 : z / 2;
          out[i * wide + k] = v * by + (was ? was[i * wide + k] : 0);
        }
      }
      at += m * 2; return out;
    };
    const names = H.looks.slice(1), out = names.map(() => ({})), short = { Sailor: ['P', 'N'], Lens: ['LP', 'LN'] };
    for (const mat in H.parts) {
      const { P, N, I } = man[mat], count = H.parts[mat], to = new Int32Array(count), seen = new Map();
      if (P.length !== count * 3) throw new Error('looks.bin belongs to another sailor');
      for (let i = 0; i < count; i++) {
        const key = `${P[i * 3]},${P[i * 3 + 1]},${P[i * 3 + 2]}`, was = seen.get(key);
        if (was === undefined) seen.set(key, i);
        to[i] = was ?? i;
      }      // points in one place are bent as one
      const smooth = X => {
        const S = new Float32Array(count * 3);
        for (let t = 0; t < I.length; t += 3) {
          const a = I[t] * 3, c = I[t + 1] * 3, e = I[t + 2] * 3, x = X[c] - X[a], y = X[c + 1] - X[a + 1], z = X[c + 2] - X[a + 2], p = X[e] - X[a],
            q = X[e + 1] - X[a + 1], r = X[e + 2] - X[a + 2], nx = y * r - z * q, ny = z * p - x * r, nz = x * q - y * p;
          for (let k = 0; k < 3; k++) { const j = to[I[t + k]] * 3; S[j] += nx; S[j + 1] += ny; S[j + 2] += nz; }
        }
        for (let i = 0; i < count; i++) { const j = i * 3, l = Math.hypot(S[j], S[j + 1], S[j + 2]) || 1; S[j] /= l; S[j + 1] /= l; S[j + 2] /= l; } return S;
      };
      const S0 = smooth(P), first = {};
      names.forEach((name, k) => {
        const d = read(count, 3, H.step, name === 'w2' || name === 'w3' ? first.w1 : null); first[name] = d;
        const X = new Float32Array(P.length);
        for (let i = 0; i < X.length; i++) X[i] = P[i] + d[i];
        const S1 = smooth(X), M = new Float32Array(N.length);
        for (let i = 0; i < count; i++) {                              // the normal turns with the skin around it: v + w x v + w x (w x v) / (1 + c)
          const j = i * 3, o = to[i] * 3, a = S0[o], c = S0[o + 1], e = S0[o + 2], p = S1[o], q = S1[o + 1], r = S1[o + 2],
            cs = Math.max(-.9, a * p + c * q + e * r), wx = c * r - e * q, wy = e * p - a * r, wz = a * q - c * p;
          const x = N[j], y = N[j + 1], z = N[j + 2], ux = wy * z - wz * y, uy = wz * x - wx * z, uz = wx * y - wy * x, f = 1 / (1 + cs);
          const X1 = x + ux + (wy * uz - wz * uy) * f, Y1 = y + uy + (wz * ux - wx * uz) * f, Z1 = z + uz + (wx * uy - wy * ux) * f,
            l = Math.hypot(X1, Y1, Z1) || 1;
          M[j] = X1 / l; M[j + 1] = Y1 / l; M[j + 2] = Z1 / l;
        }
        out[k][short[mat][0]] = X; out[k][short[mat][1]] = M;
      });
    }
    const all = { list: list.slice(), face: read(H.head[1] - H.head[0] + 1, 2, 1 / 32767) };
    for (const k in H.tails) {
      const T = H.tails[k];
      for (const [name, wide, by] of [['P', 3, H.step], ['N', 3, 1 / 127], ['U', 2, 1 / 32767], ['V', 2, 1 / 32767], ['T', 1, 1 / 255]])
        all[k + name] = read(T.n, wide, by);
      all[k + 'F'] = Uint16Array.from(read(T.f, 3));
    }
    return [...out, all];
  }
  const jobs = { parts, boats, looks };
  if (typeof document === 'undefined' && typeof postMessage === 'function' && typeof window === 'undefined') {      // as a worker
    onmessage = async e => {
      const { job, b, man } = e.data;
      try {
        const r = await jobs[job](b, man);
        postMessage({ r }, Array.isArray(r) ? r.flatMap(o => Object.values(o).map(a => a.buffer)) : [r.buffer]);
      } catch (x) { postMessage({ bad: String(x) }); }
    };
    return;
  }
  /** Does it in a worker, or here where there is none. */
  function away(job, b, man) {
    return new Promise((yes, no) => {
      let w;
      try { w = new Worker(new URL('js/unpack.js', document.baseURI)); } catch (e) { return no(e); }
      w.onerror = e => { w.terminate(); no(e); };
      w.onmessage = e => { w.terminate(); e.data.bad ? no(new Error(e.data.bad)) : yes(e.data.r); };
      w.postMessage({ job, b, man });
    }).catch(() => jobs[job](b, man));
  }
  const O = {
    reader, jobs, parts: (b, man) => away('parts', b, { at: man.at, meshes: man.meshes }), boats: b => away('boats', b),
    looks: (b, man) => away('looks', b, man)
  };
  if (typeof module === 'object') module.exports = O; else window.Unpack = O;
})();
