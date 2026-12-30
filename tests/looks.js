// node tests/looks.js   The sailors one can choose from: that js/looks.bin belongs to js/models.bin, that the shapes and pictures are sound, and that only what exists is believed.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'); globalThis.window = globalThis; let bad = 0;
const ok = (what, v, ...x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what, ...(v ? [] : x)); }, Unpack = require('../js/unpack.js'), read = f => new Uint8Array(fs.readFileSync(path.join(root, f)));
globalThis.THREE = { Vector3: class {}, Quaternion: class {} }; require('../js/looks.js'); const L = window.Looks;

/* who */
ok('nothing chosen is the first sailor', L.same(L.clean(undefined), L.FIRST) && L.plain(null) && !L.plain(L.usual('w1')));
ok('what comes from others is checked', L.same(L.clean({ face: '<b>', skin: 1 }), L.FIRST) && L.same(L.clean({ face: 'w2', skin: 99, hair: 'x', tied: 3, own: 1 }), L.usual('w2')) && L.clean({ face: 'constructor' }).face === 'm1' && !('own' in L.clean({ face: 'w1', own: true })) && L.clean({ face: 'm2', skin: 0, hair: 5, tied: true }).skin === 0);
{ const R = Array.from({ length: 20 }, (_, i) => L.rival(i)), n = f => R.filter(f).length; ok('a fleet has all kinds of people in it', n(r => r.face[0] === 'w') === 10 && new Set(R.map(r => r.face)).size === 6 && new Set(R.map(r => r.skin)).size > 4 && new Set(R.slice(0, 3).map(r => r.face)).size === 3 && R.every(r => L.same(r, L.clean(r))), R.map(r => Object.values(r).join())); }

(async () => {
  const b = Buffer.from((await Unpack.jobs.boats(read('js/models.bin'))).buffer), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), node = j.nodes.find(x => x.name === 'SailorBody'), base = {};
  const acc = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType], c = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], at = (v.byteOffset || 0) + (a.byteOffset || 0); return new T(Uint8Array.from(bin.subarray(at, at + c * T.BYTES_PER_ELEMENT)).buffer); };
  for (const p of j.meshes[node.mesh].primitives) base[j.materials[p.material].name] = { P: acc(p.attributes.POSITION), N: acc(p.attributes.NORMAL), I: acc(p.indices), J: acc(p.attributes.JOINTS_0), W: acc(p.attributes.WEIGHTS_0) };
  const out = await Unpack.jobs.looks(read('js/looks.bin'), base), all = out.pop(), H = JSON.parse(new TextDecoder().decode(all.list)), S = base.Sailor, count = S.P.length / 3;
  ok('looks.bin belongs to models.bin (else run blender/make_sailor_looks.py)', H.parts.Sailor === count && H.parts.Lens === base.Lens.P.length / 3 && out.length === 5 && H.looks.length === L.FACES.length && L.FACES.every(f => H.looks.includes(f)));
  const rig = fs.readFileSync(path.join(root, 'js/rig.js'), 'utf8'), m = rig.match(/BODY = \{ tips: \[(\d+), (\d+)\], head: \[(\d+), (\d+)\], end: (\d+) \}/).slice(1).map(Number); ok('head and fingertips are where rig.js looks for them', m.join() === [...H.tips, ...H.head, count].join(), m, H.tips, H.head, count);
  const joints = j.skins[node.skin ?? j.nodes.find(x => x.skin !== undefined).skin].joints.map(i => j.nodes[i].name), main = i => joints[S.J[i * 4 + [0, 1, 2, 3].reduce((a, k) => S.W[i * 4 + k] > S.W[i * 4 + a] ? k : a, 0)]];
  let far = 0, wild = 0, hands = 0, long = 0, torn = 0; const twin = new Map(); for (let i = 0; i < count; i++) { const k = S.P.slice(i * 3, i * 3 + 3).join(); twin.has(k) ? twin.get(k).push(i) : twin.set(k, [i]); }
  for (const [q, name] of out.map((q, i) => [q, H.looks[i + 1]])) {
    for (let i = 0; i < count; i++) { const d = Math.hypot(q.P[i * 3] - S.P[i * 3], q.P[i * 3 + 1] - S.P[i * 3 + 1], q.P[i * 3 + 2] - S.P[i * 3 + 2]), l = Math.hypot(q.N[i * 3], q.N[i * 3 + 1], q.N[i * 3 + 2]); far = Math.max(far, d); if (!Number.isFinite(d + l)) wild++; if (l < .9 || l > 1.1) long++; if (/^Hand/.test(main(i))) hands = Math.max(hands, d); }
    for (const T of twin.values()) for (const i of T) if (Math.hypot(q.P[i * 3] - q.P[T[0] * 3], q.P[i * 3 + 1] - q.P[T[0] * 3 + 1], q.P[i * 3 + 2] - q.P[T[0] * 3 + 2]) > .0011) torn++;
    if (name[0] === 'm') { let body = 0; for (let i = 0; i < count; i++) if (/Thigh|Shin|Foot|Hand|Forearm/.test(main(i))) body = Math.max(body, Math.abs(q.P[i * 3] - S.P[i * 3])); ok(`${name} has the first sailor's body`, body < .001, body); }
  }
  ok('no point moves further than another build needs', far > .04 && far < .11 && !wild, far, wild); ok('the hands still close round tiller and sheet', hands < .02, hands); ok('normals stay as long as they were', !long, long); ok('nothing tears along the seams', !torn, torn);
  let out1 = 0; for (const v of all.face) if (!(v >= 0 && v <= 1)) out1++; ok('every point of the head has its place in the picture', !out1 && all.face.length === (H.head[1] - H.head[0] + 1) * 2, out1);
  for (const k of ['hang', 'puff']) { const T = H.tails[k]; ok(`tied hair: ${k}`, all[k + 'P'].length === T.n * 3 && all[k + 'F'].every(i => i < T.n) && T.first < T.f && T.n + count < 65536 && all[k + 'U'].every(v => v >= 0 && v <= 1) && all[k + 'V'].every(v => v >= 0 && v <= 1)); }
  { const w = fs.readFileSync(path.join(root, 'js/looks.webp')), i = w.indexOf('VP8X'); ok('the picture is as big as the places say', w[i + 8] & 16 && w.readUIntLE(i + 12, 3) + 1 === 1536 && w.readUIntLE(i + 15, 3) + 1 === 2048); }
  console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;
})();
