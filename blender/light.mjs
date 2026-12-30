// Distant boats are drawn with fewer triangles over the same points (js/rig.js, BoatView.plain). This picks them.
//   CLUB_NPM=folder/with/node_modules node blender/light.mjs            js/models.bin -> js/light.js   (needs `npm install meshoptimizer` in that folder; after squeeze.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const Unpack = createRequire(import.meta.url)('../js/unpack.js');
const { MeshoptSimplifier: M } = await import(pathToFileURL(path.join(process.env.CLUB_NPM || '.', 'node_modules/meshoptimizer/index.js')));
await M.ready;

// how many triangles may stay, how far the shape may move (metres), and what a distant boat goes without
const PLAN = {
  HullMesh: { keep: 3600, error: .02, skip: ['Steel', 'Webbing', 'Rope'] },
  Rudder: { keep: 420, error: .02, skip: ['Steel', 'Rope'] },
  Daggerboard: { keep: 160, error: .02, skip: [] },
  Mast: { keep: 420, error: .008, skip: ['BlackPlastic', 'Steel'] },
  Boom: { keep: 260, error: .008, skip: ['BlackPlastic', 'Steel'] },
  SailorBody: { keep: 3400, error: .02, skip: [] },
};

const glb = Buffer.from(await Unpack.jobs.boats(new Uint8Array(gunzipSync(fs.readFileSync(path.join(ROOT, 'js/models.bin'))))));
const nj = glb.readUInt32LE(12), G = JSON.parse(glb.subarray(20, 20 + nj)), bin = glb.subarray(28 + nj);
const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
function read(i) {
  const a = G.accessors[i], v = G.bufferViews[a.bufferView], T = TYPES[a.componentType], n = a.count * WIDTH[a.type];
  if (v.byteStride && v.byteStride !== WIDTH[a.type] * T.BYTES_PER_ELEMENT) throw new Error('packed attributes expected');
  const from = (v.byteOffset || 0) + (a.byteOffset || 0);
  return new T(Uint8Array.from(bin.subarray(from, from + n * T.BYTES_PER_ELEMENT)).buffer);
}

/** Differences from the number before, zigzag, seven bits a byte. */
function squeeze(list) {
  const out = []; let last = 0;
  for (const v of list) {
    const d = v - last; last = v;
    let z = d < 0 ? -d * 2 - 1 : d * 2;
    while (z > 127) { out.push(z & 127 | 128); z >>= 7; }
    out.push(z);
  }
  return Buffer.from(out).toString('base64');
}

const all = {};
for (const [name, plan] of Object.entries(PLAN)) {
  const prims = G.meshes.find(m => m.name === name).primitives.map(q => ({
    mat: G.materials[q.material], P: read(q.attributes.POSITION), N: read(q.attributes.NORMAL), I: read(q.indices),
    U: q.attributes.TEXCOORD_0 !== undefined ? read(q.attributes.TEXCOORD_0) : null,
  })).filter(q => !plan.skip.includes(q.mat.name));
  const nv = prims.reduce((s, q) => s + q.P.length / 3, 0), pos = new Float32Array(nv * 3), attr = new Float32Array(nv * 8), idx = [];
  let base = 0;
  for (const q of prims) {
    const n = q.P.length / 3, c = q.mat.pbrMetallicRoughness?.baseColorFactor || [.8, .8, .8];
    q.base = base; q.n = n; pos.set(q.P, base * 3);
    for (let v = 0; v < n; v++) attr.set([q.N[v * 3], q.N[v * 3 + 1], q.N[v * 3 + 2], c[0], c[1], c[2], q.U ? q.U[v * 2] / 65535 : 0, q.U ? q.U[v * 2 + 1] / 65535 : 0], (base + v) * 8);
    for (const i of q.I) idx.push(base + i);
    base += n;
  }
  const scale = M.getScale(pos, 3), [I, err] = M.simplifyWithAttributes(Uint32Array.from(idx), pos, 3, attr, 8, [.25, .25, .25, .6, .6, .6, 1.2, 1.2], null, plan.keep * 3, plan.error / scale, ['Prune']);
  const out = {};
  for (const q of prims) {
    const mine = []; for (let t = 0; t < I.length; t += 3) if (I[t] >= q.base && I[t] < q.base + q.n) mine.push(I[t] - q.base, I[t + 1] - q.base, I[t + 2] - q.base);
    if (mine.some(i => i < 0 || i >= q.n)) throw new Error(name + ': a triangle across two materials');
    if (mine.length) out[q.mat.name] = squeeze(mine);
  }
  all[name] = out;
  console.log(name.padEnd(12), idx.length / 3, '->', I.length / 3, 'triangles, off by', (err * scale * 1000).toFixed(1), 'mm');
}
const text = `/* Triangles of a boat seen from far off, over the points of js/models.bin. Written by blender/light.mjs; tests/coins.js checks that both belong together. */\nwindow.LIGHT = ${JSON.stringify(all, null, 1)};\n`;
fs.writeFileSync(path.join(ROOT, 'js/light.js'), text);
console.log('js/light.js', text.length);
