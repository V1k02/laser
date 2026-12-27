// Squeezes what pack.py wrote: geometry into one meshopt stream, pictures into WebP in two sizes. NODE_PATH-free: CLUB_NPM is a folder with sharp and meshoptimizer installed.
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { gzipSync } from 'node:zlib'; import { pathToFileURL } from 'node:url';
const req = createRequire(path.join(process.env.CLUB_NPM, 'x.js')), sharp = req('sharp'), { MeshoptEncoder } = await import(pathToFileURL(req.resolve('meshoptimizer')).href);
const RAW = path.join(process.env.CLUB_OUT, 'raw'), L = JSON.parse(fs.readFileSync(path.join(RAW, 'list.json'))), D = L.dest, only = process.argv[2];
fs.mkdirSync(path.join(D, 'hi'), { recursive: true }); fs.mkdirSync(path.join(D, 'lo'), { recursive: true });

if (!only || only === 'mesh') {
  await MeshoptEncoder.ready; for (const [man, name] of [[L.man, 'club'], [L.store, 'shop']]) { const out = []; let at = 0; const SZ = { p: 8, n: 4, u: 4, c: 4, l: 4, v: 4 }, sum = {}, tot = [0, 0];
  const put = (b, k) => { const o = at; out.push(b); at += b.length; sum[k] = (sum[k] || 0) + b.length; return [o, b.length]; };
  for (const m of man.meshes) {
    const b = fs.readFileSync(path.join(RAW, m.name + '.bin')); let o = 0; const A = {}; for (const k of ['p', 'n', 'u', 'c', 'l', ...(m.lm ? ['v'] : [])]) { A[k] = new Uint8Array(b.subarray(o, o + m.nv * SZ[k])); o += m.nv * SZ[k]; }
    let I = new Uint32Array(b.buffer.slice(b.byteOffset + o, b.byteOffset + o + m.nt * 12)); m.at = {};
    const coarse = (a, w, n, size, step) => { const q = new Uint16Array(a.buffer, 0, a.length / 2); for (let k = 0; k < n; k++) if (size[k] / 65535 < step) { for (let i = k; i < q.length; i += w) q[i] = Math.round(q[i] / 65535 * size[k] / step); size[k] = 65535 * step; } };
    coarse(A.p, 4, 3, m.size, .0006); if (m.us) coarse(A.u, 2, 2, m.us, m.mat.startsWith('props') ? 1 / 12000 : 1 / 1800);      // finer than this cannot be seen, and small numbers pack better
    if (m.lm) delete A.l; if (m.mat === 'ground') delete A.u;
    for (let i = 0; i < A.n.length; i++) { const v = (A.n[i] << 24 >> 24); A.n[i] = Math.max(-127, Math.min(127, Math.round(v / 5) * 5)); }
    const same = new Map(), all = Object.values(A).map(a => [a, a.length / m.nv]); I = I.map(i => { const key = all.map(([a, w]) => String.fromCharCode(...a.subarray(i * w, i * w + w))).join(''); let j = same.get(key); if (j === undefined) same.set(key, j = i); return j; });      // points that became equal are one point
    { const T = []; for (let i = 0; i < I.length; i += 3) if (I[i] !== I[i + 1] && I[i + 1] !== I[i + 2] && I[i] !== I[i + 2]) T.push(I[i], I[i + 1], I[i + 2]); I = Uint32Array.from(T); m.nt = I.length / 3; }
    const [map, n] = MeshoptEncoder.reorderMesh(I, true, true); m.nv = n; tot[0] += n; tot[1] += m.nt;
    for (const k in A) { const s = SZ[k], q = new Uint8Array(n * s); for (let i = 0; i < map.length; i++) if (map[i] < n) q.set(A[k].subarray(i * s, i * s + s), map[i] * s); m.at[k] = put(MeshoptEncoder.encodeGltfBuffer(q, n, s, 'ATTRIBUTES'), k); }
    const w = n > 65535 ? 4 : 2, ix = w === 2 ? new Uint8Array(Uint16Array.from(I).buffer) : new Uint8Array(I.buffer); m.w = w; m.at.i = put(MeshoptEncoder.encodeGltfBuffer(ix, m.nt * 3, w, 'TRIANGLES'), 'i');
  }
  fs.writeFileSync(path.join(D, name + '.bin.gz'), gzipSync(Buffer.concat(out), { level: 9 })); fs.writeFileSync(path.join(D, name + '.json'), JSON.stringify(man)); console.log(name + '.bin', at, tot, sum, name + '.json', JSON.stringify(man).length); }
}
if (!only || only === 'tex') {
  const BIG = new Set(['Grass004', 'gravel_floor_02', 'concrete_floor_02', 'rough_wood', 'clay_roof_tiles_03', 'large_sandstone_blocks_01', 'wood_floor', 'wood_planks', 'weathered_brown_planks', 'shop_cabinet']), webp = (q, x = {}) => ({ quality: q, effort: 6, smartSubsample: true, ...x });
  const save = async (img, name, size, q, x, h) => Promise.all([['hi', 1], ['lo', .5]].map(async ([d, k]) => fs.promises.writeFile(path.join(D, d, name + '.webp'), await sharp(img, { raw: undefined }).resize(Math.round(size * k), Math.round((h || size) * k), { kernel: 'lanczos3' }).webp(webp(q, x)).toBuffer())));
  const nr = async (n, r, ch, S) => {                                 // two slopes and the roughness in one picture
    const N = await sharp(n).resize(S, S).removeAlpha().raw().toBuffer(), R = await sharp(r).resize(S, S).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true }), c = R.info.channels, o = Buffer.alloc(S * S * 3);
    for (let i = 0; i < S * S; i++) { o[i * 3] = N[i * 3]; o[i * 3 + 1] = N[i * 3 + 1]; o[i * 3 + 2] = R.data[i * c + (c > 1 ? ch : 0)]; } return sharp(o, { raw: { width: S, height: S, channels: 3 } }).png().toBuffer();
  };
  await Promise.all(Object.entries(L.tex).map(async ([t, q]) => {
    const S = BIG.has(t) ? 1024 : 512;
    if (t === 'shop_art') return save(q.src.c, t + '_c', 2048, 80, {}, 1024);
    if (q.c !== undefined) await save(await sharp(q.src.c).modulate({ saturation: q.c }).png().toBuffer(), t + '_c', S, 74);
    if (q.n) await save(await nr(q.src.n, q.src.r, q.src.ch, S), t + '_n', S, 74);
  }));
  for (const [list, name, C, cells] of [[L.props, 'props', 512, L.cells], [L.props2, 'props2', 384, L.cells], [L.props3, 'props3', 512, L.cells3]]) {
    const cx = cells[0], cy = Math.ceil(list.length / cx), W = cx * C, H = cells[1] * C, A = [], B = []; if (cy > cells[1]) throw new Error('too many scans');
    await Promise.all(list.map(async p => { const at = { left: p.i % cx * C, top: Math.floor(p.i / cx) * C }; A.push({ input: await sharp(p.diff).resize(C, C).toBuffer(), ...at }); if (fs.existsSync(p.nor)) B.push({ input: await (fs.existsSync(p.arm) ? nr(p.nor, p.arm, 1, C) : nr(p.nor, p.arm.replace('_arm_', '_rough_'), 0, C)), ...at }); }));
    const base = bg => sharp({ create: { width: W, height: H, channels: 3, background: bg } });
    await save(await base('#777').composite(A).png().toBuffer(), name + '_c', W, 76, {}, H); await save(await base({ r: 128, g: 128, b: 200 }).composite(B).png().toBuffer(), name + '_n', W, 72, {}, H);
  }
  await save(fs.readFileSync(L.leaves), 'leaves', 2048, 78, { alphaQuality: 80 }, 1024); await save(fs.readFileSync(L.plants), 'plants', 2048, 76, { alphaQuality: 75 });
  for (const k of ['in', 'out', 'store']) { const f = path.join(RAW, `lm_${k}.png`), b = await sharp(f).webp({ quality: 92, effort: 6, smartSubsample: true }).toBuffer(); fs.writeFileSync(path.join(D, `light_${k}.webp`), b); }
  fs.writeFileSync(path.join(D, 'paths.webp'), await sharp(L.mask).webp({ quality: 88, smartSubsample: true }).toBuffer());
  for (const d of ['hi', 'lo']) { let s = 0; for (const f of fs.readdirSync(path.join(D, d))) s += fs.statSync(path.join(D, d, f)).size; console.log(d, s); }
}
{                                                                     // how much there is to load, for the progress bar
  const f = path.join(D, 'club.json'), man = JSON.parse(fs.readFileSync(f)), size = q => fs.statSync(path.join(D, q)).size, late = new Set(['props2_c', 'props2_n', ...Object.values(L.store.mats).flatMap(m => [m.map && m.map + '_c', m.nor && m.nor + '_n'])]);
  const all = d => fs.readdirSync(path.join(D, d)).filter(q => !late.has(q.slice(0, -5))).reduce((s, q) => s + size(d + '/' + q), 0); console.log('the shop adds', size('shop.bin.gz') + size('light_store.webp') + [...late].filter(Boolean).reduce((s, q) => s + size('hi/' + q + '.webp'), 0));
  man.sizes = { mesh: ['club.bin.gz', 'light_in.webp', 'light_out.webp', 'paths.webp'].reduce((s, q) => s + size(q), 0), hi: all('hi'), lo: all('lo') }; fs.writeFileSync(f, JSON.stringify(man)); console.log(man.sizes);
}
