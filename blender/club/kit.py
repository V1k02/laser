"""Building blocks for the sailing club: primitives in metres, texture coordinates along the grain, tints per vertex.

Everything is collected in DATA under (zone, material) and turned into one Blender object each by finish().
Axes: +X east, +Y north (land), +Z up, water at z = 0.
"""
import bpy, math, os
import numpy as np
from mathutils import Matrix, Vector

SRC = os.environ.get("CLUB_SRC", "/tmp/club_src")          # downloaded by fetch.py
rng = np.random.default_rng(7)

# name: texture folder, metres per tile, colour over the texture, roughness factor, metal, bump, flags. No folder: a plain colour
MATS = {
    "wood":    dict(tex="rough_wood", tile=1.5, tint=(1.75, 1.70, 1.62), sat=.42, rough=1.0, bump=1.0),
    "timber":  dict(tex="Wood051", turn=1, tile=1.2, tint=(1.5, 1.45, 1.35), rough=.75, bump=.6),
    "paint":   dict(nor="rough_wood", tile=1.2, rough=.52, bump=.22),
    "clad":    dict(nor="rough_wood", tile=1.6, rough=.62, bump=.35),
    "roof":    dict(tex="clay_roof_tiles_03", tile=1.9, tint=0xf2ddd2, rough=1.0, bump=1.2),
    "stone":   dict(tex="large_sandstone_blocks_01", tile=2.2, tint=0xf0ece4, rough=1.0, bump=1.0),
    "pave":    dict(tex="concrete_floor_02", tile=2.6, tint=(1.75, 1.72, 1.66), sat=.7, rough=1.0, bump=.8),
    "slip":    dict(tex="brushed_concrete", tile=2.6, tint=(2.3, 2.45, 2.75), rough=1.0, bump=1.0),
    "ground":  dict(tex="Grass004", tile=1.7, tint=(1.15, 1.12, 1.0), mix="gravel_floor_02", mixtile=1.5, mixtint=(.62, .53, .41), rough=1.0, bump=1.0),
    "floor":   dict(tex="wood_floor", tile=2.2, tint=0xffffff, rough=.8, bump=.6),
    "oak":     dict(tex="oak_wood_planks", turn=1, tile=1.6, tint=0xffffff, rough=.9, bump=.6),
    "varnish": dict(tex="dark_wood", turn=1, tile=1.1, tint=(1.75, 1.85, 1.5), sat=.8, rough=.32, bump=.25, coat=1),
    "plaster": dict(nor="white_plaster_02", tile=2.4, rough=.92, bump=.5),
    "wains":   dict(nor="rough_wood", tile=1.2, rough=.52, bump=.22),
    "cork":    dict(tex="Cork002", tile=.8, tint=0xffffff, rough=1.0, bump=.6),
    "canvas":  dict(nor="denim_fabric_03", tile=.45, rough=.92, bump=.8, two=1),
    "hue":     dict(nor="denim_fabric_03", tile=.45, rough=.92, bump=.8, two=1),        # canvas, coloured by the game for each boat
    "rope":    dict(tex="Rope001", tile=1.0, tint=0xffffff, rough=1.0, bump=1.0),
    "gel":     dict(rough=.20, coat=1),
    "satin":   dict(rough=.45),
    "matt":    dict(rough=.88),
    "steel":   dict(rough=.28, metal=1.0),
    "brass":   dict(rough=.17, metal=1.0),
    "iron":    dict(nor="brushed_concrete", tile=.7, rough=.62, metal=.55, bump=.3),
    "glass":   dict(rough=.04, glass=1),
    "glow":    dict(rough=.6, glow=1),
    "bark":    dict(tex="bark_brown_02", tile=1.3, tint=0xffffff, rough=1.0, bump=1.2),
}
GRAINED = {"wood", "timber", "paint", "clad", "oak", "varnish", "wains"}
DATA = {}
_M = [Matrix.Identity(4)]


def lin(h):
    if h is None:
        return (1.0, 1.0, 1.0)
    if isinstance(h, tuple):
        return h
    c = [((h >> s) & 255)/255 for s in (16, 8, 0)]
    return tuple(x/12.92 if x <= .04045 else ((x + .055)/1.055)**2.4 for x in c)


class at:
    """with at(x, y, z, turn): everything inside is placed there. turn in degrees about the vertical; more by tilt=Matrix"""
    def __init__(self, x=0, y=0, z=0, turn=0, tilt=None, scale=1):
        self.m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(turn), 4, "Z") @ (tilt.to_4x4() if tilt else Matrix.Identity(4)) @ Matrix.Scale(scale, 4)

    def __enter__(self):
        _M.append(_M[-1] @ self.m)

    def __exit__(self, *a):
        _M.pop()


def R(axis, deg):
    return Matrix.Rotation(math.radians(deg), 3, axis)


_Z = ["site"]


class zone:
    def __init__(self, z):
        self.z = z

    def __enter__(self):
        _Z.append(self.z)

    def __exit__(self, *a):
        _Z.pop()


def add(mat, V, F, col=None, uv=None, grain=None, smooth=35, jitter=True, off=None):
    """V: points. F: faces as index lists. uv: per face a list of (u, v), or None to project it in metres. col: one tint, or one per point."""
    V = np.asarray(V, float)
    md = MATS.get(mat, {})
    t = md.get("tile", 1.0)
    if uv is None:
        o = off if off is not None else (rng.random(2)*7 if jitter and mat in GRAINED else (0, 0))
        uv = []
        g = None if grain is None else np.asarray(grain, float)/np.linalg.norm(grain)
        for f in F:
            p = V[list(f)]
            n = np.zeros(3)
            for i in range(len(p)):
                a, b = p[i], p[(i+1) % len(p)]
                n += np.cross(a, b)
            n /= max(np.linalg.norm(n), 1e-12)
            if g is not None and abs(n @ g) < .9:
                vv = g - n*(g @ n)
                vv /= np.linalg.norm(vv)
                uu = np.cross(vv, n)
            elif abs(n[2]) > .75:
                uu, vv = np.array([1., 0, 0]), np.array([0, 1., 0])
            else:
                uu = np.array([-n[1], n[0], 0.])
                uu /= max(np.linalg.norm(uu), 1e-9)
                vv = np.cross(n, uu)
            uv.append(np.c_[p @ uu/t + o[0], p @ vv/t + o[1]])
    if md.get("turn"):                                       # grain runs along v; in these pictures it lies across
        uv = [[(q[1], -q[0]) for q in f] for f in uv]
    m = np.array(_M[-1])
    W = V @ m[:3, :3].T + m[:3, 3]
    c = np.asarray(col, float) if isinstance(col, np.ndarray) else np.tile(lin(col), (len(V), 1))
    DATA.setdefault((_Z[-1], mat), []).append((W, [tuple(int(i) for i in f) for f in F], uv, c, smooth))


# ---------------------------------------------------------------- primitives
def box(c, s, mat, col=None, bev=.006, rot=None, grain=None):
    """A box with its edges broken, so they catch the light."""
    hx, hy, hz = (max(x, 1e-4)/2 for x in s)
    b = min(bev, hx*.9, hy*.9, hz*.9)
    V, idx = [], {}
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                for ax in range(3):
                    p = [sx*(hx - b), sy*(hy - b), sz*(hz - b)]
                    p[ax] = (sx*hx, sy*hy, sz*hz)[ax]
                    idx[sx, sy, sz, ax] = len(V)
                    V.append(p)
    F = []
    for ax in range(3):
        u, v = [(1, 2), (2, 0), (0, 1)][ax]
        for s_ in (-1, 1):
            q = []
            for a, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                k = [0, 0, 0]
                k[ax], k[u], k[v] = s_, a, b_
                q.append(idx[(*k, ax)])
            F.append(q if s_ > 0 else q[::-1])
    if b > 1e-5:
        V_ = np.array(V)
        for ax in range(3):
            u, v = [(1, 2), (2, 0), (0, 1)][ax]
            for a in (-1, 1):
                for b_ in (-1, 1):
                    k0, k1 = [0]*3, [0]*3
                    k0[u] = k1[u] = a
                    k0[v] = k1[v] = b_
                    k0[ax], k1[ax] = -1, 1
                    q = [idx[(*k0, u)], idx[(*k1, u)], idx[(*k1, v)], idx[(*k0, v)]]
                    n = np.cross(V_[q[1]] - V_[q[0]], V_[q[2]] - V_[q[0]])
                    d = np.zeros(3)
                    d[u], d[v] = a, b_
                    F.append(q if n @ d > 0 else q[::-1])
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    q = [idx[sx, sy, sz, i] for i in range(3)]
                    F.append(q if sx*sy*sz > 0 else q[::-1])
    V = np.array(V)
    if grain is None and mat in GRAINED:
        grain = np.eye(3)[int(np.argmax(s))]
    if rot is not None:
        Rm = np.array(rot)[:3, :3]
        V = V @ Rm.T
        grain = Rm @ np.asarray(grain, float) if grain is not None else None
    add(mat, V + np.array(c, float), F, col, grain=grain, smooth=0)


def beam(a, b, w, h, mat, col=None, up=(0, 0, 1), bev=.006):
    """A straight timber from a to b, w wide and h high."""
    a, b = Vector(a), Vector(b)
    z = (b - a).normalized()
    x = Vector(up).cross(z)
    x = x.normalized() if x.length > 1e-5 else Vector((1, 0, 0))
    y = z.cross(x)
    box((a + b)/2, (w, h, (b - a).length), mat, col, bev, Matrix((x, y, z)).transposed(), (0, 0, 1))


def frame(d):
    d = Vector(d).normalized()
    u = d.cross(Vector((0, 0, 1)))
    u = u.normalized() if u.length > 1e-4 else Vector((1, 0, 0))
    return u, d.cross(u)


def cyl(a, b, r1, mat, col=None, r2=None, seg=14, caps=True):
    tube([a, b], [r1, r1 if r2 is None else r2], mat, col, seg, caps=caps)


def tube(P, r, mat, col=None, seg=8, closed=False, caps=True, ucount=1):
    """A round bar along the points P. r: one radius or one per point."""
    P = [Vector(p) for p in P]
    n = len(P)
    r = [r]*n if np.isscalar(r) else list(r)
    V, u = [], None
    L = [0.0]
    for i in range(1, n):
        L.append(L[-1] + (P[i] - P[i-1]).length)
    for i in range(n):
        d = (P[(i+1) % n] - P[i-1]) if closed or 0 < i < n-1 else (P[1] - P[0] if i == 0 else P[-1] - P[-2])
        d.normalize()
        if u is None:
            u, v = frame(d)
        else:
            u = (u - d*u.dot(d)).normalized()
            v = d.cross(u)
        for k in range(seg):
            w = 2*math.pi*k/seg
            V.append(P[i] + (u*math.cos(w) + v*math.sin(w))*r[i])
    F, U = [], []
    t = MATS.get(mat, {}).get("tile", 1.0)
    rp = max(1, round(2*math.pi*max(r)/t)) if mat != "rope" else ucount
    sc = t if mat != "rope" else 2*math.pi*max(r)*1.6
    for i in range(n if closed else n - 1):
        j = (i+1) % n
        l0, l1 = L[i]/sc, (L[j] if j else L[-1] + (P[0] - P[-1]).length)/sc
        for k in range(seg):
            k1 = (k+1) % seg
            F.append((i*seg+k, i*seg+k1, j*seg+k1, j*seg+k))
            U.append([(k/seg*rp, l0), ((k+1)/seg*rp, l0), ((k+1)/seg*rp, l1), (k/seg*rp, l1)])
    if caps and not closed:
        for c, i in ((0, 0), (1, n-1)):
            if r[i] < 1e-5:
                continue
            q = [i*seg + k for k in range(seg)]
            F.append(q if c else q[::-1])
            U.append([(math.cos(6.283*k/seg)*r[i]/t, math.sin(6.283*k/seg)*r[i]/t) for k in range(seg)])
    add(mat, V, F, col, uv=U, smooth=45)


def lathe(prof, mat, col=None, seg=24, c=(0, 0, 0), rot=None):
    """prof: (radius, height) from the bottom up, turned about the vertical."""
    V, F, U = [], [], []
    t = MATS.get(mat, {}).get("tile", 1.0)
    n = len(prof)
    l = [0]
    for i in range(1, n):
        l.append(l[-1] + math.hypot(prof[i][0]-prof[i-1][0], prof[i][1]-prof[i-1][1]))
    for q, (r, z) in enumerate(prof):
        for k in range(seg):
            w = 2*math.pi*k/seg
            V.append((r*math.cos(w), r*math.sin(w), z))
    rp = max(1, round(2*math.pi*max(p[0] for p in prof)/t))
    for i in range(n-1):
        for k in range(seg):
            k1 = (k+1) % seg
            F.append((i*seg+k, i*seg+k1, (i+1)*seg+k1, (i+1)*seg+k))
            U.append([(k/seg*rp, l[i]/t), ((k+1)/seg*rp, l[i]/t), ((k+1)/seg*rp, l[i+1]/t), (k/seg*rp, l[i+1]/t)])
    V = np.array(V, float)
    if rot is not None:
        V = V @ np.array(rot)[:3, :3].T
    add(mat, V + np.array(c, float), F, col, uv=U, smooth=40)


def prism(outline, z0, z1, mat, col=None, rot=None, c=(0, 0, 0), grain=None, smooth=35):
    """An outline in the plane (counter-clockwise) with a thickness."""
    n = len(outline)
    V = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    F = [list(range(n))[::-1], list(range(n, 2*n))] + [(i, (i+1) % n, n + (i+1) % n, n + i) for i in range(n)]
    V = np.array(V, float)
    if rot is not None:
        V = V @ np.array(rot)[:3, :3].T
    add(mat, V + np.array(c, float), F, col, grain=grain, smooth=smooth)


def sheet(P, mat, col=None, uv=None, flip=False, smooth=60, grain=None):
    """A grid of points P[i][j] as a surface. uv: 'unit' for 0..1 over the whole of it."""
    P = np.asarray(P, float)
    a, b = P.shape[:2]
    V = P.reshape(-1, 3)
    F, U = [], []
    for i in range(a-1):
        for j in range(b-1):
            q = [(i, j), (i, j+1), (i+1, j+1), (i+1, j)]
            if flip:
                q = q[::-1]
            F.append([x*b+y for x, y in q])
            U.append([(y/(b-1), x/(a-1)) for x, y in q])
    if uv is None and grain is not None:                     # grain that follows the surface: lengths along the two directions of the grid
        t = MATS.get(mat, {}).get("tile", 1.0)
        o = rng.random(2)*7 if mat in GRAINED else (0, 0)
        li = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))]/t
        lj = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))]/t
        g = np.asarray(grain, float)
        along = abs((P[-1] - P[0]).mean(0) @ g) >= abs((P[:, -1] - P[:, 0]).mean(0) @ g)
        U = [[(o[0] + lj[y], o[1] + li[x]) if along else (o[0] + li[x], o[1] + lj[y]) for x, y in (divmod(k, b) for k in f)] for f in F]
        add(mat, V, F, col, uv=U, smooth=smooth)
        return
    add(mat, V, F, col, uv=U if uv == "unit" else None, smooth=smooth, grain=grain)


def plate(name, corners, zone_name="boards"):
    """A named picture area: four corners from bottom left, anticlockwise as seen; the game draws on it."""
    m = np.array(_M[-1])
    V = np.array(corners, float) @ m[:3, :3].T + m[:3, 3]
    DATA.setdefault((zone_name, "@" + name), []).append((V, [(0, 1, 2, 3)], [np.array([(0, 0), (1, 0), (1, 1), (0, 1)], float)], np.ones((4, 3)), 0))


def thin(V, F, ratio):
    """Fewer triangles for things seen from a distance."""
    me = bpy.data.meshes.new("t")
    me.from_pydata(np.asarray(V).tolist(), [], [tuple(f) for f in F])
    o = bpy.data.objects.new("t", me)
    bpy.context.scene.collection.objects.link(o)
    w = o.modifiers.new("w", "WELD")
    w.merge_threshold = .0004
    o.modifiers.new("d", "DECIMATE").ratio = ratio
    bpy.context.view_layer.update()
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    m = e.to_mesh()
    r = np.array([v.co for v in m.vertices]), [tuple(p.vertices) for p in m.polygons]
    e.to_mesh_clear()
    bpy.data.objects.remove(o)
    return r


def world(p):
    return tuple(_M[-1] @ Vector(p))


# ---------------------------------------------------------------- to Blender
def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    d = MATS.get(name, {})
    if d.get("leaf"):
        return leaf_material(name)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = d.get("rough", .6)
    b.inputs["Metallic"].default_value = d.get("metal", 0)
    at_ = nt.nodes.new("ShaderNodeAttribute")
    at_.attribute_name = "tint"
    out = at_.outputs["Color"]
    if d.get("tex") or d.get("maps"):
        im = nt.nodes.new("ShaderNodeTexImage")
        im.image = bpy.data.images.load(diffuse(d["tex"]) if d.get("tex") else d["maps"][0], check_existing=True)
        hs = nt.nodes.new("ShaderNodeHueSaturation")
        hs.inputs["Saturation"].default_value = d.get("sat", 1)
        mu = nt.nodes.new("ShaderNodeVectorMath")
        mu.operation = "MULTIPLY"
        mu.inputs[1].default_value = lin(d["tint"])
        nt.links.new(im.outputs["Color"], hs.inputs["Color"]); nt.links.new(hs.outputs[0], mu.inputs[0])
        src = mu.outputs[0]
        if d.get("mix"):                                    # gravel where the paths are
            g, sc, mk, pos, mp, m2, mt = (nt.nodes.new("ShaderNode" + t) for t in ("TexImage", "VectorMath", "TexImage", "NewGeometry", "Mapping", "Mix", "VectorMath"))
            uvn = nt.nodes.new("ShaderNodeUVMap")
            sc.operation = "SCALE"
            sc.inputs["Scale"].default_value = d["tile"]/d["mixtile"]
            g.image = bpy.data.images.load(diffuse(d["mix"]), check_existing=True)
            mk.image = bpy.data.images.load(MASK_PNG, check_existing=True)
            mk.image.colorspace_settings.name = "Non-Color"
            mk.extension = "EXTEND"
            x0, y0, w, h = MASK
            mp.inputs["Location"].default_value = (-x0/w, -y0/h, 0)
            mp.inputs["Scale"].default_value = (1/w, 1/h, 1)
            mt.operation = "MULTIPLY"
            mt.inputs[1].default_value = lin(d["mixtint"])
            m2.data_type = "RGBA"
            L = nt.links.new
            L(uvn.outputs[0], sc.inputs[0]); L(sc.outputs[0], g.inputs[0]); L(pos.outputs["Position"], mp.inputs[0]); L(mp.outputs[0], mk.inputs[0]); L(g.outputs[0], mt.inputs[0])
            se, m3, m4 = nt.nodes.new("ShaderNodeSeparateColor"), nt.nodes.new("ShaderNodeMix"), nt.nodes.new("ShaderNodeMix")
            m3.data_type = m4.data_type = "RGBA"
            m3.inputs[7].default_value, m4.inputs[7].default_value = (.055, .034, .020, 1), (.075, .105, .028, 1)      # soil; the shade between long stalks
            L(mk.outputs[0], se.inputs[0]); L(se.outputs[1], m4.inputs[0]); L(src, m4.inputs[6]); L(se.outputs[0], m2.inputs[0]); L(m4.outputs[2], m2.inputs[6]); L(mt.outputs[0], m2.inputs[7])
            L(se.outputs[2], m3.inputs[0]); L(m2.outputs[2], m3.inputs[6])
            src = m3.outputs[2]
        mx = nt.nodes.new("ShaderNodeMix")
        mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
        mx.inputs[0].default_value = 1
        nt.links.new(src, mx.inputs[6])
        nt.links.new(out, mx.inputs[7])
        out = mx.outputs[2]
    nt.links.new(out, b.inputs["Base Color"])
    if d.get("glow"):
        nt.links.new(out, b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = 0            # the lamps themselves light the room; this only colours the bulb
    if d.get("glass"):
        b.inputs["Transmission Weight"].default_value = 1
        b.inputs["IOR"].default_value = 1.02
        b.inputs["Base Color"].default_value = (1, 1, 1, 1)
        for l in list(b.inputs["Base Color"].links):
            nt.links.remove(l)
    return m


MASK = (-50, -5, 84, 35)                                      # the paths: x, y, width, depth of the picture
MASK_PNG = os.path.join(os.environ.get("CLUB_OUT", "/tmp/club_out"), "paths.png")
PLANT_PNG = os.path.join(os.environ.get("CLUB_OUT", "/tmp/club_out"), "plants.png")
LEAF_PNG = os.path.join(os.environ.get("CLUB_OUT", "/tmp/club_out"), "leaves.png")


def leaf_material(name):
    """Leaves: the cluster picture with holes; light passes through a little."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    im = N("ShaderNodeTexImage")
    im.image = bpy.data.images.load(LEAF_PNG if name == "leaf" else PLANT_PNG, check_existing=True)
    at_ = N("ShaderNodeAttribute")
    at_.attribute_name = "tint"
    sp, mx = N("ShaderNodeSeparateColor"), N("ShaderNodeVectorMath")
    mx.operation = "SCALE"
    L(at_.outputs["Color"], sp.inputs[0]); L(im.outputs["Color"], mx.inputs[0]); L(sp.outputs[0], mx.inputs["Scale"])
    d, t, a, tr, mi, o, gt = N("ShaderNodeBsdfDiffuse"), N("ShaderNodeBsdfTranslucent"), N("ShaderNodeAddShader"), N("ShaderNodeBsdfTransparent"), N("ShaderNodeMixShader"), N("ShaderNodeOutputMaterial"), N("ShaderNodeMath")
    gt.operation = "GREATER_THAN"
    gt.inputs[1].default_value = .4
    s2 = N("ShaderNodeMixShader")
    s2.inputs[0].default_value = .35
    for b in (d, t):
        L(mx.outputs[0], b.inputs["Color"])
    L(d.outputs[0], s2.inputs[1]); L(t.outputs[0], s2.inputs[2])
    L(im.outputs["Alpha"], gt.inputs[0]); L(gt.outputs[0], mi.inputs[0]); L(tr.outputs[0], mi.inputs[1]); L(s2.outputs[0], mi.inputs[2]); L(mi.outputs[0], o.inputs[0])
    return m


def diffuse(t):
    p = f"{SRC}/tex/{t}/diff.jpg"
    return p if os.path.exists(p) else f"{SRC}/tex/{t}/{t}_1K-JPG_Color.jpg"


def finish():
    """One object for each zone and material."""
    out = []
    for (z, mat), parts in DATA.items():
        V = np.concatenate([p[0] for p in parts])
        F, U, S, o = [], [], [], 0
        for p in parts:
            F += [tuple(i + o for i in f) for f in p[1]]
            U += [np.asarray(u, float) for u in p[2]]
            S += [p[4]]*len(p[1])
            o += len(p[0])
        name = mat[1:] if mat[0] == "@" else f"{z}.{mat}"
        me = bpy.data.meshes.new(name)
        me.from_pydata(V.tolist(), [], F)
        me.uv_layers.new(name="uv").data.foreach_set("uv", np.concatenate(U).ravel())
        c = np.concatenate([p[3] for p in parts])
        ca = me.attributes.new("tint", "FLOAT_COLOR", "POINT")
        ca.data.foreach_set("color", np.c_[c, np.ones(len(c))].ravel())
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob["zone"], ob["mat"] = z, mat
        me.materials.append(material(mat if mat[0] != "@" else "matt"))
        me.validate()
        smooth_by(me, np.array(S, float))
        out.append(ob)
    DATA.clear()
    return out


def smooth_by(me, ang):
    """Edges sharper than the angle of their part stay sharp."""
    me.polygons.foreach_set("use_smooth", ang > 0)
    nE, nL = len(me.edges), len(me.loops)
    le = np.empty(nL, int)
    me.loops.foreach_get("edge_index", le)
    lt = np.empty(len(me.polygons), int)
    me.polygons.foreach_get("loop_total", lt)
    pi = np.repeat(np.arange(len(lt)), lt)
    N = np.empty(len(lt)*3)
    me.polygons.foreach_get("normal", N)
    N = N.reshape(-1, 3)
    o = np.argsort(le, kind="stable")
    e, p = le[o], pi[o]
    first = np.r_[True, e[1:] != e[:-1]]
    i0 = np.flatnonzero(first)
    cnt = np.diff(np.r_[i0, len(e)])
    two = i0[cnt == 2]
    dot = np.einsum("ij,ij->i", N[p[two]], N[p[two+1]])
    sharp = np.zeros(nE, bool)
    sharp[e[two[dot < np.cos(np.radians(ang[p[two]]))]]] = True
    a = me.attributes.get("sharp_edge") or me.attributes.new("sharp_edge", "BOOLEAN", "EDGE")
    a.data.foreach_set("value", sharp)
