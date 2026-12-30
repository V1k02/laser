"""Makes blender/sailor_base.npz and sailor_skin.jpg, the anatomy under the sailor's kit. Only needed to change the build or the face.

    pip download --no-deps anny && unzip anny-*.whl -d anny            (MakeHuman/MPFB base mesh and shapes, CC0)
    npm pack ara3d-data && tar xzf ara3d-data-*.tgz                    (MakeHuman skins, CC0)
    python3 blender/make_sailor_base.py anny/anny/data/mpfb2 package/assets/textures

The mesh, shapes, weights and skin come from MakeHuman, released into the public domain (CC0 1.0) by Data Collection AB, Joel Palmius and
Jonas Hauquier. Everything worn, the pose, the hands' grip and the painting are made in sailor.py.
Axes as in Blender here: +X the way the sailor faces, +Y left, +Z up, metres.
"""
import gzip, json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))

# The build: tall, lean and strong in legs and back, as hiking makes them; no bodybuilder. (target, weight)
MACRO = dict(muscle=.70, weight=.42, height=.535, ideal=.55)
SHAPE = [("torso/torso-vshape-incr", .25), ("torso/torso-muscle-dorsi-incr", .15), ("torso/measure-waist-circ-decr", .10),
         ("legs/{s}-upperleg-muscle-incr", .35), ("legs/{s}-lowerleg-muscle-incr", .10), ("arms/{s}-lowerarm-muscle-incr", .15),
         ("neck/neck-scale-horiz-incr", .10), ("neck/measure-neck-height-incr", .10),
         # the face: longer, with a firm jaw, cheekbones, a straight nose and a fairly full lower lip
         ("head/head-oval", .35), ("head/head-rectangular", .25), ("head/head-fat-decr", .35), ("head/head-age-incr", .12),
         ("cheek/{s}-cheek-bones-incr", .45), ("cheek/{s}-cheek-volume-decr", .30), ("chin/chin-width-incr", .18), ("chin/chin-prominent-incr", .22),
         ("chin/chin-bones-incr", .30), ("chin/chin-height-incr", .10), ("nose/nose-greek-incr", .22), ("nose/nose-width2-decr", .20), ("nose/nose-point-width-decr", .15),
         ("nose/nose-hump-incr", .12), ("mouth/mouth-scale-horiz-incr", .15), ("mouth/mouth-lowerlip-volume-incr", .15), ("mouth/mouth-angles-up", .10),
         ("eyebrows/eyebrows-trans-down", .30), ("forehead/forehead-temple-decr", .10), ("ears/{s}-ear-scale-decr", .15)]

# which of my bones each MakeHuman bone moves with; fingers stay apart until the hands are closed
def bone(n):
    s = n[-1] if n[-2:] in (".L", ".R") else ""
    b = n[:-2] if s else n
    if b.startswith("finger"):
        return "f" + b[6:].replace("-", "") + s
    for pre, to in (("metacarpal", "Hand"), ("wrist", "Hand"), ("lowerarm02", "Twist"), ("lowerarm", "Forearm"), ("upperarm", "UpperArm"), ("shoulder", "Clav"), ("clavicle", "Clav"),
                    ("upperleg", "Thigh"), ("lowerleg", "Shin"), ("foot", "Foot"), ("toe", "Foot"), ("breast", "Chest"), ("pelvis", "Hips")):
        if b.startswith(pre):
            return to + ("" if to in ("Chest", "Hips") else s)
    return {"root": "Hips", "spine05": "Hips", "spine04": "Spine", "spine03": "Spine", "spine02": "Chest", "spine01": "Chest",
            "neck01": "Neck", "neck02": "Neck", "neck03": "Head"}.get(b, "Head")


def read(mp):
    """The base mesh: corners, texture coordinates, faces of body and eyes."""
    vs, vt, f, ft, g, groups = [], [], [], [], None, {}
    for ln in open(f"{mp}/3dobjs/base.obj"):
        a = ln.split()
        if not a:
            continue
        if a[0] == "v":
            vs.append([float(x) for x in a[1:4]])
        elif a[0] == "vt":
            vt.append([float(x) for x in a[1:3]])
        elif a[0] == "g":
            g = a[1]
        elif a[0] == "f" and g in ("body", "helper-l-eye", "helper-r-eye"):
            q = [p.split("/") for p in a[1:]]
            groups.setdefault(g, []).append(len(f))
            f.append([int(p[0]) - 1 for p in q])
            ft.append([int(p[1]) - 1 for p in q])
    return np.array(vs), np.array(vt), f, ft, groups


def shape(mp, v, n, macro=MACRO, more=SHAPE, sex="male", kin="caucasian"):
    """A grown-up standing on the floor, and the middle of every joint. v: the base mesh, n: how many of its corners are the body."""
    add = np.zeros_like(v)

    def target(name, w):
        if abs(w) < 1e-6:
            return
        for ln in gzip.open(f"{mp}/targets/{name}.target.gz", "rt"):
            a = ln.split()
            if len(a) == 4 and a[0] != "#":
                add[int(a[0])] += w*np.array([float(x) for x in a[1:]])

    for name, w in ({kin: 1.0} if isinstance(kin, str) else kin).items():
        target(f"macrodetails/{name}-{sex}-young", w)
    m, k = macro["muscle"], macro["weight"]
    mus = {"averagemuscle": 1 - (m - .5)*2, "maxmuscle": (m - .5)*2} if m >= .5 else {"averagemuscle": m*2, "minmuscle": 1 - m*2}
    wei = {"averageweight": 1 - (k - .5)*2, "maxweight": (k - .5)*2} if k >= .5 else {"averageweight": k*2, "minweight": 1 - k*2}
    for a, wa in mus.items():
        for b, wb in wei.items():
            target(f"macrodetails/universal-{sex}-young-{a}-{b}", wa*wb)
            target(f"macrodetails/height/{sex}-young-{a}-{b}-{"max" if macro["height"] > .5 else "min"}height", wa*wb*abs(macro["height"] - .5)*2)
            target(f"macrodetails/proportions/{sex}-young-{a}-{b}-idealproportions", wa*wb*macro["ideal"])
    for name, w in more:
        for s in "lr" if "{s}" in name else " ":
            target(name.replace("{s}", s), w)
    v = (v + add)*.1
    v = np.stack([v[:, 2], v[:, 0], v[:, 1]], 1)
    v[:, 2] -= v[:n, 2].min()
    meta = json.load(open(f"{mp}/mesh_metadata/basemesh_vertex_groups.json"))
    return v, {k[6:]: v[a:b + 1].mean(0) for k, r in meta.items() if k.startswith("joint-") for a, b in [r[0]]}


def main(mp, skins):
    vs, vt, f, ft, groups = read(mp)
    n = np.unique(np.array([f[i] for i in groups["body"]])).max() + 1       # the body comes first, then the two eyes
    v, J = shape(mp, vs, n)
    body = [f[i] for i in groups["body"]]
    W = json.load(open(f"{mp}/rigs/standard/weights.default.json"))["weights"]
    names = sorted({bone(b) for b in W})
    w = np.zeros((n, len(names)), np.float32)
    for b, lst in W.items():
        c = names.index(bone(b))
        for i, x in lst:
            if i < n:
                w[i, c] += x
    w /= np.maximum(w.sum(1, keepdims=True), 1e-6)
    ftb = np.array([ft[i] for i in groups["body"]])
    eyes = np.array([J["l-eye"], J["r-eye"]])
    np.savez_compressed(os.path.join(HERE, "sailor_base.npz"), v=v[:n].astype(np.float32), f=np.array(body, np.int32), uv=vt[ftb].astype(np.float32), w=w.astype(np.float16),
                        bones=np.array(names), jn=np.array(list(J)), jp=np.array(list(J.values()), np.float32), eyes=eyes)
    print("height", v[:n, 2].max(), "verts", n, "quads", len(body), names)

    if skins:
        from PIL import Image
        im = Image.open(f"{skins}/skin_young_caucasian_male.jpg").convert("RGB")
        im = im.crop((1300, 360, 2048, 1752))                           # the head only
        im.save(os.path.join(HERE, "sailor_skin.jpg"), quality=90)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
