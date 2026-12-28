// Squeezes geometry so that it loads fast; js/unpack.js is the other direction and says how it works.
//   node blender/squeeze.mjs            blender/models.glb -> js/models.bin and js/models.js (the same for a page opened straight from disk)
// blender/club/pack.mjs uses it for the club.
import fs from 'node:fs'; import path from 'node:path'; import { gzipSync } from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), Unpack = createRequire(import.meta.url)('../js/unpack.js'), zz = (d, w) => { const s = 32 - w * 8; d = d << s >> s; return (d << 1 ^ d >> 31) >>> 0 & (w === 4 ? 0xffffffff : 2 ** (w * 8) - 1); };
export function writer(kinds) {
  const S = Object.fromEntries(kinds.map(k => [k, []])), put = (k, a) => S[k].push(Buffer.from(a.buffer, a.byteOffset, a.byteLength)), walk = Unpack.reader(new Uint8Array(0), {}).walk;
  return {
    put, walk,
    index(I) { let hi = 0; const nt = I.length / 3, c = [0, 1, 2].map(() => new Uint8Array(nt)), f = []; for (let t = 0; t < nt; t++) for (let k = 0; k < 3; k++) { const v = I[t * 3 + k]; if (v > hi) throw new Error('points must be numbered as they first appear'); const d = v === hi ? (hi++, 0) : hi - v; if (d < 255) c[k][t] = d; else { c[k][t] = 255; f.push(d & 255, d >> 8 & 255, d >> 16); } } c.forEach(q => put('i', q)); put('f', Uint8Array.from(f)); return hi; },
    twins(X, s, nv) { const of = new Int32Array(nv).fill(-1), seen = new Map(), l = new Uint8Array(nv), h = new Uint8Array(nv); let fresh = 0; for (let v = 0; v < nv; v++) { const k = X[v * s] + ',' + X[v * s + 1] + ',' + X[v * s + 2], a = seen.get(k), d = v - a; seen.set(k, v); if (a !== undefined && d < 65536) { of[v] = a; l[v] = d; h[v] = d >> 8; } else fresh++; } put('r', l); put('r', h); return { of, fresh }; },
    grid(k, X, s, n, w, W, nv, same) { const pl = Array.from({ length: n * w }, () => []); for (let j = 0; j < n; j++) for (let v = 0; v < nv; v++) { if (same && same.of[v] >= 0) continue; const c = W.C ? W.C[v] : -1, a = W.A[v], p = c >= 0 ? X[a * s + j] + X[W.B[v] * s + j] - X[c * s + j] : a >= 0 ? X[a * s + j] : 0, z = w === 3 ? zz(X[v * s + j] - p, 4) : zz(X[v * s + j] - p, w); if (w === 3 && z >= 1 << 24) throw new Error('too far apart'); for (let q = 0; q < w; q++) pl[q * n + j].push(z >>> q * 8 & 255); } pl.forEach(q => put(k, Uint8Array.from(q))); },
    bytes(k, X, s, n, W, nv, of) { for (let j = 0; j < n; j++) { const l = new Uint8Array(nv); for (let v = 0; v < nv; v++) { const e = of && of[v] >= 0 ? of[v] : W.A[v]; l[v] = zz(X[v * s + j] - (e >= 0 ? X[e * s + j] : 0), 1); } put(k, l); } },
    done(head = 0) { const at = {}, all = []; let o = head; for (const k of kinds) { at[k] = o; for (const b of S[k]) { all.push(b); o += b.length; } } return { at, bin: Buffer.concat(all) }; }
  };
}
/** The club: list of { m, A: { p (u16 x4), n (i8 x4), u (u16 x2), c, l (u8 x4), v (u16 x2) }, I }. m gets no places in the file: the order says it all. */
export function club(list) {
  const S = writer(['i', 'f', 'r', 'p', 'n', 'u', 'c', 'l', 'v']); for (const { m, A, I } of list) {
    const N = m.nv; if (S.index(I) !== N) throw new Error(m.name + ': points that nobody uses'); const W = S.walk(I, N), flat = { A: W.A, B: W.B }, u16 = a => new Uint16Array(a.buffer, a.byteOffset, a.byteLength / 2), p = u16(A.p), T = S.twins(p, 4, N); S.grid('p', p, 4, 3, 2, W, N, T); S.bytes('n', new Int8Array(A.n.buffer, A.n.byteOffset, A.n.byteLength), 4, 3, W, N); if (m.mat !== 'ground') S.grid('u', u16(A.u), 2, 2, 2, W, N); S.bytes('c', A.c, 4, 4, W, N);
    if (m.lm) S.grid('v', u16(A.v), 2, 2, 2, W, N); else { const L = Uint8Array.from(A.l); for (let i = 0; i < N * 4; i += 4) { L[i] -= L[i + 1]; L[i + 2] -= L[i + 1]; } S.bytes('l', L, 4, 4, W, N, T.of); }
  }
  return S.done();
}
/** The boats. Points are renumbered as the triangles use them (the triangles and their order stay). Places go to a grid of 1/16384 m, directions to 16 bits. */
export function boats(src) {
  const nj = src.readUInt32LE(12), G = JSON.parse(src.subarray(20, 20 + nj)), bin = src.subarray(28 + nj), step = 1 / 16384, TY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const read = i => { const a = G.accessors[i], v = G.bufferViews[a.bufferView], T = TY[a.componentType], n = NC[a.type], w = n * T.BYTES_PER_ELEMENT, st = v.byteStride || w, o = (v.byteOffset || 0) + (a.byteOffset || 0), b = Buffer.alloc(a.count * w); for (let k = 0; k < a.count; k++) bin.copy(b, k * w, o + k * st, o + k * st + w); return new T(b.buffer, b.byteOffset, a.count * n); };
  const S = writer(['w', 'i', 'f', 'r', 'p', 'n', 'u', 'j', 'g']), prims = [], used = new Set(), acc = [], views = [], whole = [], keep = v => { const q = G.bufferViews[v]; whole.push({ view: views.push(0) - 1, size: q.byteLength }); S.put('w', bin.subarray(q.byteOffset || 0, (q.byteOffset || 0) + q.byteLength)); return views.length - 1; };
  for (const im of G.images || []) im.bufferView = keep(im.bufferView); const add = a => acc.push(a) - 1, done = new Map();
  for (const sk of G.skins || []) { const a = G.accessors[sk.inverseBindMatrices]; sk.inverseBindMatrices = add({ ...a, byteOffset: 0, bufferView: keep(a.bufferView) }); }
  for (const m of G.meshes) for (const q of m.primitives) {
    const key = JSON.stringify([q.attributes, q.indices]); if (done.has(key)) { Object.assign(q, JSON.parse(done.get(key))); continue; } const at = q.attributes, bad = Object.keys(at).filter(k => !['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].includes(k)); if (bad.length || q.targets || (q.mode ?? 4) !== 4) throw new Error(m.name + ': ' + bad);
    const I0 = read(q.indices), n0 = G.accessors[at.POSITION].count, to = new Int32Array(n0).fill(-1), from = [], I = I0.map(v => { if (to[v] < 0) to[v] = from.push(v) - 1; return to[v]; }), N = from.length, pick = (i, n, T, f = x => x) => { const X = read(i), o = new T(N * n); from.forEach((v, k) => { for (let j = 0; j < n; j++) o[k * n + j] = f(X[v * n + j]); }); return o; };
    if (S.index(I) !== N) throw new Error('?'); const W = S.walk(I, N), p = pick(at.POSITION, 3, Int32Array, x => Math.round(x / step)), T = S.twins(p, 3, N); S.grid('p', p, 3, 3, 3, W, N, T); S.grid('n', pick(at.NORMAL, 3, Int32Array, x => Math.round(x * 32767)), 3, 3, 2, { A: W.A }, N);
    const d = { nv: N, nt: I.length / 3 }, lo = [0, 1, 2].map(k => { let a = 1e9; for (let i = k; i < N * 3; i += 3) a = Math.min(a, p[i] * step); return a; }), hi = [0, 1, 2].map(k => { let a = -1e9; for (let i = k; i < N * 3; i += 3) a = Math.max(a, p[i] * step); return a; }), na = {};
    na.POSITION = d.P = add({ componentType: 5126, count: N, type: 'VEC3', min: lo, max: hi }); na.NORMAL = d.N = add({ componentType: 5126, count: N, type: 'VEC3' });
    const small = (k, name, f, ct, n, type) => { if (at[name] === undefined) return; const a = G.accessors[at[name]]; if (a.componentType !== ct) throw new Error(m.name + ' ' + name + ' ' + a.componentType); f(pick(at[name], n, TY[ct])); na[name] = d[k] = add({ componentType: ct, count: N, type, ...(a.normalized ? { normalized: true } : {}) }); };
    small('T', 'TEXCOORD_0', x => S.grid('u', x, 2, 2, 2, W, N), 5123, 2, 'VEC2'); small('J', 'JOINTS_0', x => S.bytes('j', x, 4, 4, W, N, T.of), 5121, 4, 'VEC4'); small('W', 'WEIGHTS_0', x => S.bytes('g', x, 4, 4, W, N, T.of), 5121, 4, 'VEC4');
    const ix = d.I = add({ componentType: N > 65535 ? 5125 : 5123, count: I.length, type: 'SCALAR' }); prims.push(d); done.set(key, JSON.stringify({ attributes: na, indices: ix })); q.attributes = na; q.indices = ix;
  }
  if (G.animations) throw new Error('no animations expected'); Object.assign(G, { accessors: acc, bufferViews: views, buffers: [] }); let js; { const at0 = S.done().at; const head = at => Buffer.from(JSON.stringify({ at, step, whole, prims, gltf: G })); let n = head(at0).length + 64; const { at, bin: B } = S.done(4 + n); js = Buffer.concat([head(at), Buffer.alloc(n)]).fill(' ', head(at).length).subarray(0, n); const o = Buffer.concat([Buffer.alloc(4), js, B]); o.writeUInt32LE(n); return o; }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const src = fs.readFileSync(path.join(HERE, 'models.glb')), b = boats(src), z = gzipSync(b, { level: 9 }); fs.writeFileSync(path.join(HERE, '../js/models.bin'), z); console.log('js/models.bin', z.length);
  fs.writeFileSync(path.join(HERE, '../js/models.js'), '// js/models.bin once more, for a page opened straight from disk. Written by blender/squeeze.mjs\nwindow.MODELS_BIN="' + z.toString('base64') + '";\n');
}
