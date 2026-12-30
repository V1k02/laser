"""Makes js/looks.bin and js/looks.webp: the other people who can sail the boat.

    python3 blender/make_sailor_looks.py anny/anny/data/mpfb2 package/assets/textures [shapes]      (where these come from: make_sailor_base.py; shapes: leave the picture as it is)

Every one of them is the same figure as in js/models.bin with its points moved, so kit, atlas, weights, animation and the light version for far
off stay as they are. The shapes come from MakeHuman (CC0). They are fitted to the joints of the first sailor, so hands and feet still reach.
A face is one picture of the head: skin of an even tone, which the game tints, and hair, whose place is the alpha channel.
Axes as in sailor.py. Run it again after sailor.py or models.bin has changed.
"""
import json, os, struct, subprocess, sys, tempfile
import bpy                                                                  # noqa: F401  sailor.py needs its modules
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import make_sailor_base as base
import sailor as S

MEN = base.SHAPE[:8]
WOMAN = dict(muscle=.70, weight=.44, height=.60, ideal=.55)
WOMAN_SHAPE = [("legs/{s}-upperleg-muscle-incr", .25), ("arms/{s}-lowerarm-muscle-incr", .10), ("torso/torso-muscle-dorsi-incr", .10), ("breast/breast-point-decr", .3),
               ("neck/neck-scale-horiz-incr", .08)]
# The first is the sailor of models.bin. photo: the skin the picture starts from; paint: see paint_head in sailor.py
LOOKS = {
    "m1": dict(sex="male", kin="caucasian", photo="young_caucasian_male", paint={}, face=base.SHAPE[8:]),
    "m2": dict(sex="male", kin=dict(african=.72, caucasian=.28), photo="young_african_male", deep=.42, paint=dict(beard=.6, brow=1.05, curl=1, lip=.35), face=[
        ("head/head-oval", .30), ("head/head-fat-decr", .25), ("cheek/{s}-cheek-bones-incr", .35), ("chin/chin-width-incr", .25), ("chin/chin-prominent-incr", .15)]),
    "m3": dict(sex="male", kin=dict(asian=.85, caucasian=.15), photo="young_asian_male", paint=dict(beard=.35, brow=.95), face=[
        ("head/head-oval", .25), ("head/head-fat-decr", .30), ("cheek/{s}-cheek-bones-incr", .40), ("chin/chin-width-incr", .15), ("chin/chin-prominent-incr", .20), ("nose/nose-greek-incr", .15)]),
    "w1": dict(sex="female", kin="caucasian", photo="young_caucasian_female", paint=dict(beard=0, brow=.68, lip=.62, tied=True), face=[
        ("head/head-oval", .35), ("head/head-fat-decr", .20), ("cheek/{s}-cheek-bones-incr", .35), ("mouth/mouth-angles-up", .15), ("nose/nose-point-up", .15)]),
    "w2": dict(sex="female", kin=dict(african=.72, caucasian=.28), photo="young_african_female", deep=.42, paint=dict(beard=0, brow=.75, lip=.45, curl=1, tied=True), face=[
        ("head/head-oval", .30), ("head/head-fat-decr", .15), ("cheek/{s}-cheek-bones-incr", .40), ("mouth/mouth-angles-up", .12)]),
    "w3": dict(sex="female", kin=dict(asian=.85, caucasian=.15), photo="young_asian_female", paint=dict(beard=0, brow=.70, lip=.55, tied=True), face=[
        ("head/head-oval", .30), ("head/head-fat-decr", .20), ("cheek/{s}-cheek-bones-incr", .30), ("mouth/mouth-angles-up", .12)]),
}
CELL, GRID, SHEET = 1104, (3, 2), (1536, 2048)      # texels of one head as the atlas has them (half as wide), heads across and down, and the picture with all six


def fit(v, J, B):
    """Moves a standing body bone by bone onto the joints of the first sailor. Limbs get longer or shorter, not thicker."""
    O0, N0, _, _ = S.pose(J, S.seated())
    R0 = lambda b: N0[b] if b in N0 else None
    kid = {"Hips": "Spine", "Spine": "Chest", "Chest": "Neck", "Neck": "Head"}
    for s in "LR":
        kid.update({"Clav" + s: "UpperArm" + s, "UpperArm" + s: "Forearm" + s, "Forearm" + s: "Hand" + s, "Twist" + s: "Hand" + s, "Thigh" + s: "Shin" + s, "Shin" + s: "Foot" + s})
        for d in "12345":
            for i in "12":
                kid[f"f{d}{i}{s}"] = f"f{d}{int(i) + 1}{s}"
    out = np.zeros_like(v)
    for k, b in enumerate(B.names):
        a0, a1 = O0[b], B.O[b]
        if R0(b) is not None:
            M = B.N[b] @ R0(b).T
        elif b[0] == "f":
            M = B.N["Hand" + b[-1]] @ N0["Hand" + b[-1]].T
        else:
            M = np.eye(3)
        if b in kid:                                                    # as long as it has to be, in its own direction
            d0, d1 = O0[kid[b]] - a0, B.O[kid[b]] - a1
            u = S.unit(d1)
            M = (np.eye(3) + (np.linalg.norm(d1)/np.linalg.norm(d0) - 1)*np.outer(u, u)) @ M
        out += B.m.W[:, k:k + 1]*((v - a0) @ M.T + a1)
    return out


def smooth(B, D, n):
    """A field over the skin with the small forms taken out."""
    E = B.m.edges()
    a, b = np.concatenate([E, E[:, ::-1]]).T
    c = np.bincount(a, minlength=len(D))[:, None]
    for _ in range(n):
        D = D*.4 + .6*np.stack([np.bincount(a, D[b, k], len(D)) for k in range(3)], 1)/c
    return D


def shapes(mp, B):
    """How far every point of the skin moves for each look, standing."""
    raw, _, f, _, groups = base.read(mp)
    n = len(B.m.Q)
    head = np.clip(B.w(B.m, "Head") + .55*B.w(B.m, "Neck"), 0, 1)[:, None]
    out = {}
    first, _ = base.shape(mp, raw, n)
    assert abs(first[:n] - B.m.Q).max() < 1e-4, "sailor_base.npz is another body"
    for k, l in LOOKS.items():
        if k == "m1":
            continue
        woman = l["sex"] == "female"
        v, J = base.shape(mp, raw, n, WOMAN if woman else base.MACRO, (WOMAN_SHAPE if woman else MEN) + l["face"], l["sex"], l["kin"])
        D = fit(v[:n], J, B) - B.m.Q
        out[k] = D if k == "w1" else out["w1"]*(1 - head) + D*head if woman else D*head      # one body for all women, one for all men
        eyes = np.array([J["l-eye"], J["r-eye"]]) - J["head"] + B.O["Head"] - np.array([B.J["l-eye"], B.J["r-eye"]])
        out[k + " eyes"] = eyes
        print(k, "moves up to", round(float(np.linalg.norm(out[k], axis=1).max())*1000), "mm")
    return out


class Field:
    """Carries movements of the skin over to the kit."""

    def __init__(self, B):
        from mathutils.geometry import barycentric_transform             # noqa: F401
        self.B = B

    def touch(self, Q):
        """The three or four corners of the skin under each point and their shares."""
        ix, w = np.zeros((len(Q), 4), int), np.zeros((len(Q), 4))
        for i, q in enumerate(Q):
            co, _, f, _ = self.B.tree.find_nearest(q.tolist())
            v = self.B.m.F[f]
            P = self.B.m.Q[v]
            A = np.vstack([P.T, np.ones(len(v))*1e-2])
            x = np.linalg.lstsq(A, np.append(np.array(co), 1e-2), rcond=None)[0]
            x = np.clip(x, 0, None)
            ix[i, :len(v)], w[i, :len(v)] = v, x/x.sum()
        return ix, w

    def on(self, D, t):
        return (D[t[0]]*t[1][..., None]).sum(1)

    def stiff(self, D, Q, near):
        """For things that keep their form: shifted and stretched along the three axes as the skin around them is on average."""
        A, d = self.B.m.Q[near], D[near]
        out = np.zeros_like(Q)
        for k in range(3):
            M = np.stack([A[:, k], np.ones(len(A))], 1)
            a, b = np.linalg.lstsq(M, d[:, k], rcond=None)[0]
            out[:, k] = a*Q[:, k] + b
        return out


def points():
    """The points of the sailor as the game has them, in the axes used here, and their places in the atlas."""
    js = """const fs = require('fs'), U = require(process.argv[1] + '/js/unpack.js'); (async () => { let f = fs.readFileSync(process.argv[1] + '/js/models.bin'); if (f[0] === 31) f = require('zlib').gunzipSync(f);
      const b = Buffer.from((await U.jobs.boats(new Uint8Array(f))).buffer), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n), out = {};
      for (const p of j.meshes[j.nodes.find(x => x.name === 'SailorBody').mesh].primitives) { const R = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5122: Int16Array }[a.componentType], w = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type]; const at = (v.byteOffset || 0) + (a.byteOffset || 0); return [...new T(Uint8Array.from(bin.subarray(at, at + a.count * w * T.BYTES_PER_ELEMENT)).buffer)]; };
        out[j.materials[p.material].name] = { P: R(p.attributes.POSITION), U: R(p.attributes.TEXCOORD_0), I: R(p.indices) }; } fs.writeFileSync(process.argv[2], JSON.stringify(out)); })();"""
    with tempfile.NamedTemporaryFile(suffix=".json") as t:
        subprocess.run(["node", "-e", js, os.path.dirname(HERE), t.name], check=True)
        d = json.load(open(t.name))
    out = {}
    for k, m in d.items():
        p = np.array(m["P"], float).reshape(-1, 3)
        out[k] = np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1), np.array(m["U"], float).reshape(-1, 2)/(65535 if max(m["U"]) > 2 else 1), np.array(m["I"]).reshape(-1, 3)
    return out


STIFF = dict(cap="cap", button="cap", brim="cap", lens="face", frame="face", band="arm", case="arm")
SOFT = ("vest", "belt", "buckle")


def moves(B, parts, pts, D):
    """Which part every point of the game's figure belongs to, and how far it moves for each look, in the game's axes."""
    from scipy.spatial import cKDTree
    names = [k for k in parts if k != "lens"]
    all_ = []
    for k in names + ["lens"]:
        for m in [parts[k], S.mirror(parts[k], B)] if k in S.PAIRED else [parts[k]]:
            all_.append((k, m))
    P, Q, W = (np.concatenate([getattr(m, a) for _, m in all_]) for a in "PQW")
    pid = np.concatenate([np.full(len(m.P), (names + ["lens"]).index(k)) for k, m in all_])
    F, order = Field(B), names + ["lens"]
    R = np.array([B.R[b] for b in B.names])
    qz, bn = B.m.Q, np.array(B.names)[B.m.W.argmax(1)]
    near = dict(cap=(bn == "Head") & (qz[:, 2] > 1.705) & (qz[:, 2] < 1.80), face=(bn == "Head") & (qz[:, 2] > 1.665) & (qz[:, 2] < 1.705) & (qz[:, 0] > -.01),
                arm=(B.wrist(qz) > 0) & (B.wrist(qz) < .06) & (qz[:, 1] > .3))
    res = {}
    for mat, (p, uv, I) in pts.items():
        t = cKDTree(P)
        d, i = t.query(p)
        assert d.max() < 1.5e-3, f"{mat}: the kit has changed, {d.max()*1000:.1f} mm off"
        q, w, k = Q[i], W[i], pid[i]
        under = F.touch(q)
        out = {}
        for look in [x for x in D if " " not in x]:
            f, f2 = D[look], smooth(B, D[look], 70)
            dq = F.on(f, under)
            for j, n in enumerate(order):
                on = k == j
                if not on.any():
                    continue
                if n in SOFT:
                    dq[on] = F.on(f2, (under[0][on], under[1][on]))
                elif n in STIFF:
                    dq[on] = F.stiff(f, q[on], near[STIFF[n]])
                elif n == "eyes":
                    dq[on] = np.where(q[on][:, 1:2] > 0, D[look + " eyes"][0], D[look + " eyes"][1])
            on = k == order.index("head")                                # hair under the cap goes with the cap, so it never comes through
            if on.any():
                b = S.step(-.016, -.002, q[on][:, 2] - S.CAPZ(q[on][:, 0]))[:, None]*(q[on][:, 0:1] < .135)
                dq[on] = dq[on]*(1 - b) + b*F.stiff(f, q[on], near["cap"])
            dp = np.einsum("nb,bij,nj->ni", w, R, dq)
            out[look] = np.stack([dp[:, 0], dp[:, 2], -dp[:, 1]], 1)
        res[mat] = dict(part=k, p=p, q=q, move=out, uv=uv, I=I)
    return res, order


def places(h):
    """The head lies in pieces all over the atlas. Here they are put together: the face as large as it was, what the collar or the mouth hides smaller.
    Gives the new places of the corners of every face, in one square cell of which the left half is used."""
    out, to, x, y = [None]*len(h.F), {}, 0, 6.
    isl = sorted(np.unique(h.isl), key=lambda i: -(h.isl == i).sum())
    W, col, row = S.SIZE, 0, 0
    for n, i in enumerate(isl):
        on = np.flatnonzero(h.isl == i)
        c = np.concatenate([h.uv[j] for j in on])*[W, -W] + [0, W]
        lo, hi, k = c.min(0), c.max(0), 1 if n == 0 else .4
        w, t = (hi - lo)*k
        if n == 0:
            at, col = np.array([6., 6.]), 6 + w + 6
        else:
            if col + x + w > CELL/2 - 4:
                x, y, row = 0, y + row + 6, 0
            at, x, row = np.array([col + x, y]), x + w + 6, max(row, t)
        assert at[0] + w < CELL/2 and at[1] + t < CELL, "the pieces of the head do not fit"
        for j in on:
            p = ((h.uv[j]*[W, -W] + [0, W]) - lo)*k + at
            out[j] = np.stack([p[:, 0]/CELL, 1 - p[:, 1]/CELL], 1)
    return out


def faces(B, parts, skins):
    """The picture with six heads side by side: colour, and in the alpha channel where hair grows. Also a strip of plain hair for whatever is tied back."""
    from PIL import Image
    h = parts["head"]
    B.skin = np.asarray(Image.open(os.path.join(HERE, "sailor_skin.jpg")).convert("RGB"), np.float32)/255
    ao = S.bake_ao(parts, [k for k in parts if k != "lens"], B)
    a, b = h.copy(), h.copy()
    a.uv = b.uv = places(h)
    b.cuv, a.isl, b.isl = h.uv, h.isl, h.isl
    on, _, _, A, C = S.raster({"head": a}, ["head"], CELL)
    C2 = S.raster({"head": b}, ["head"], CELL)[4]
    n = ao.shape[0]
    light = np.clip(ao[np.clip(((1 - C2[:, 1])*n).astype(int), 0, n - 1), np.clip((C2[:, 0]*n).astype(int), 0, n - 1)], 0, 1)
    even = lambda im: np.median(im[620:900, 330:620].reshape(-1, 3), 0)
    sheet, first = Image.new("RGBA", SHEET, (120, 90, 74, 255)), None
    cw, ch = 512, 1016
    for i, (k, l) in enumerate(LOOKS.items()):
        im = np.asarray(Image.open(f"{skins}/skin_{l['photo']}.jpg").convert("RGB").crop((1300, 360, 2048, 1752)), np.float32)/255
        if k != "m1":                                                   # the light and shade of this skin, over the tone of the first one
            r = np.maximum(im, .02)/even(im)
            g = np.clip(r @ [.3, .59, .11], .45, 1.5)[..., None]
            im = np.clip(even(B.skin)*g**l.get("deep", .8)*(r/np.maximum(r.mean(2, keepdims=True), .05))**.35, 0, 1).astype(np.float32)
        p = S.Paint(A[:, :3], A[:, 3:6], S.unit(A[:, 6:9]), S.unit(A[:, 9:12]), C)
        S.paint_head(p, B, im, **l["paint"])
        lit = (.30 + .70*light**.9)*np.clip(1 + 60*np.minimum(p.h, 0), .75, 1)
        c = np.concatenate([np.clip(p.col, 0, 1)*lit[:, None]**.62, 1 - .75*p.hair[:, None]], 1).astype(np.float32)
        full = np.zeros((CELL, CELL, 4), np.float32)
        full[on] = c
        full = S.spread(full, on, 24)
        full[~S.spread(on[..., None].astype(np.float32), on, 24)[..., 0].astype(bool)] = np.array([.47, .35, .29, 1])
        pic = Image.fromarray((np.clip(full, 0, 1)*255 + .5).astype(np.uint8)).crop((0, 0, CELL//2, CELL)).resize((cw, ch), Image.LANCZOS)
        sheet.paste(pic, (i % GRID[0]*cw, i//GRID[0]*ch))
    return sheet


def lock(path, wide, flat, uv, turn=0., K=10):
    """One lock of hair along a line. wide: half its width at each point, uv: the piece of the picture it is cut from (left, top, right, bottom)."""
    n, V, N, U, F = len(path), [], [], [], []
    d = S.unit(np.gradient(path, axis=0))
    for i in range(n):
        side = S.unit(np.cross(d[i], [0, 0, 1.]) if abs(d[i][2]) < .9 else np.cross(d[i], [-1., 0, 0]))
        out = np.cross(side, d[i])
        for k in range(K + 1):
            a = 2*np.pi*k/K + turn
            e = side*np.cos(a) + out*np.sin(a)*flat
            V.append(path[i] + e*wide[i])
            N.append(S.unit(side*np.cos(a)*flat + out*np.sin(a)))
            U.append([uv[0] + (uv[2] - uv[0])*i/(n - 1), uv[1] + (uv[3] - uv[1])*abs(1 - 2*k/K)])
    for i in range(n - 1):
        for k in range(K):
            a = i*(K + 1) + k
            F += [[a, a + K + 1, a + 1], [a + 1, a + K + 1, a + K + 2]]
    return np.array(V), np.array(N), np.array(U), np.array(F)


def tails(B, parts):
    """Hair tied back, out of the opening of the cap: one that hangs and one of curls. Points, normals and how far down each point is; the first lock alone does for boats far off."""
    q = parts["cap"].Q
    back = q[(np.abs(q[:, 1]) < .02) & (q[:, 0] < 0)]
    z0 = back[:, 2].min() + .022
    x0 = back[np.abs(back[:, 2] - z0) < .012][:, 0].mean()
    print("opening of the cap", round(x0, 3), round(z0, 3))
    t = np.linspace(0, 1, 11)[:, None]
    line = lambda dx, dy, dz, l: np.concatenate([x0 + .014 - (.020 + dx)*np.minimum(t*4, 1)**.7 - .014*t - .028*np.sin(t*np.pi*.8), dy*t**1.5, z0 + dz - l*t**1.25], 1)
    fat = lambda w: np.interp(t[:, 0], [0, .08, .30, .62, .86, 1], [.55, .62, 1, .92, .52, .04])*w
    hang = [lock(line(.034, .0, 0, .215), fat(.0235), .80, (0, 0, 1, 1)), lock(line(.043, .012, -.003, .190), fat(.0155), .8, (0, .3, 1, 1), .5, 8),
            lock(line(.040, -.014, .001, .200), fat(.0150), .8, (0, 0, 1, .7), .9, 8), lock(line(.050, -.002, -.004, .160), fat(.0140), .8, (0, .2, 1, .9), .2, 8)]
    puff, u = [], np.linspace(0, 1, 12)
    for dx, dy, dz, r in [(.050, 0, -.004, .046), (.072, .020, .006, .030), (.066, -.024, -.012, .031), (.060, .004, -.038, .030), (.056, .006, .026, .028)]:
        c = np.array([x0 + .014 - dx, dy, z0 + dz])
        a = np.stack([c[0] + r - 2*r*(1 - np.cos(np.pi*u))/2, np.full(12, c[1]), np.full(12, c[2])], 1)
        puff.append(lock(a, np.maximum(np.sin(np.pi*u), .02)*r, .95, (0, 0, 1, 1), 0, 16))
    out = {}
    for name, L in dict(hang=hang, puff=puff).items():
        n, V, N, U, F = 0, [], [], [], []
        for v, m, w, f in L:
            V.append(v), N.append(m), U.append(w), F.append(f + n)
            n += len(v)
        V, N, U, F = map(np.concatenate, (V, N, U, F))
        T = np.clip((z0 - V[:, 2])/.20, 0, 1) if name == "hang" else np.clip((x0 - V[:, 0])/.09, 0, 1)*.35
        P, M = V @ B.R["Head"].T + (B.T["Head"] - B.O["Head"] @ B.R["Head"].T), N @ B.R["Head"].T
        out[name] = dict(P=P, N=M, U=U, F=F, T=T, first=len(L[0][3]))
    return out


def pack(res, order, parts, cells, tail, out):
    """looks.bin: a list of what is inside (JSON, its length in front), then the numbers, low bytes and high bytes apart, each as the difference from the one before."""
    import gzip
    head, body = dict(step=1e-4, looks=[k for k in LOOKS], parts={}, tails={}), []

    def put(a):
        a = np.asarray(a).round().astype(np.int64)
        d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int64)).T.reshape(-1)
        z = np.where(d < 0, -2*d - 1, 2*d)
        assert z.max() < 65536
        body.append((z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes())

    from scipy.spatial import cKDTree
    for mat, r in res.items():                                          # women after the first: what differs from her
        n = len(r["q"])
        head["parts"][mat] = n
        for k in LOOKS:
            if k != "m1":
                put((r["move"][k] - (r["move"]["w1"] if k in ("w2", "w3") else 0))/1e-4)
    r, h = res["Sailor"], parts["head"]
    who = np.flatnonzero(r["part"] == order.index("head"))
    a, b = int(who.min()), int(who.max())
    assert b - a + 1 == len(who)
    tips = np.flatnonzero(r["part"] == order.index("tips"))
    assert tips.max() - tips.min() + 1 == len(tips)
    corner = np.concatenate([np.concatenate([h.P[f], u*[1, -1] + [0, 1]], 1) for f, u in zip(h.F, h.uv)])
    d, i = cKDTree(corner*[1, 1, 1, .2, .2]).query(np.concatenate([r["p"][who], r["uv"][who]], 1)*[1, 1, 1, .2, .2])
    assert np.abs(corner[i, 3:] - r["uv"][who]).max() < 1e-3, "the atlas has changed"
    c = np.concatenate(cells)[i]*[2, -1] + [0, 1]                         # across the half of the cell that is used, and down
    put(c*32767)
    head.update(head=[a, b], tips=[int(tips.min()), int(tips.max())], grid=GRID, cut=1016/1024)
    # the locks take their strands from the back of the head
    q = r["q"][who]
    on = (np.abs(q[:, 1]) < .05) & (q[:, 0] < .0) & (q[:, 2] > 1.655) & (q[:, 2] < 1.70)
    box = lambda v: (np.percentile(v[on], 12, axis=0), np.percentile(v[on], 88, axis=0))
    left = on & (r["uv"][who][:, 1] < np.median(r["uv"][who][on][:, 1]))                # the back seam cuts it in two: take one side
    on = left
    (l0, h0), (l1, h1) = box(r["uv"][who]), box(c)
    print("hair for the locks", l0.round(3), h0.round(3), l1.round(3), h1.round(3))
    for k, t in tail.items():
        head["tails"][k] = dict(n=len(t["P"]), f=len(t["F"]), first=t["first"])
        put(np.stack([t["P"][:, 0], t["P"][:, 2], -t["P"][:, 1]], 1)/1e-4)
        put(np.stack([t["N"][:, 0], t["N"][:, 2], -t["N"][:, 1]], 1)*127)
        put((l0 + t["U"]*(h0 - l0))*32767)
        put((l1 + t["U"]*(h1 - l1))*32767)
        put(t["T"][:, None]*255)
        put(t["F"])
    j = json.dumps(head, separators=(",", ":")).encode()
    raw = struct.pack("<I", len(j)) + j + b"".join(body)
    with open(out, "wb") as f:
        f.write(gzip.compress(raw, 9, mtime=0))
    print("looks.bin", len(raw)//1024, "->", os.path.getsize(out)//1024, "kB")


def main(mp, skins):
    B = S.Body()
    parts = S.seen(S.dress(B), B)
    for k, q in dict(vest=.36, belt=.45, glove=.62, tips=.36, head=.58, bstrap=.6).items():
        parts[k] = S.thin(parts[k], q)
    S.unwrap(parts, B)
    js = os.path.join(HERE, "..", "js")
    if "shapes" not in sys.argv:
        sheet = faces(B, parts, skins)
        sheet.save(os.path.join(js, "looks.webp"), quality=82, method=6, alpha_quality=70, exact=True)
        print("looks.webp", os.path.getsize(os.path.join(js, "looks.webp"))//1024, "kB")
    res, order = moves(B, parts, points(), shapes(mp, B))
    pack(res, order, parts, places(parts["head"]), tails(B, parts), os.path.join(js, "looks.bin"))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
