"""Trees, hedges, reeds and grass from photographed leaves (ambientCG, CC0): first a picture with clusters of leaves, then branches that carry them."""
import math, os
import numpy as np
import bpy
from kit import *
import kit, shop
from site_ import *
from plants import PCELL

MATS["leaf"] = MATS["plant"] = dict(rough=.72, leaf=1, bump=0)
CELL = {n: (i % 4, i//4) for i, n in enumerate(("linden", "linden2", "birch", "hedge", "grass", "reed", "tall", "flower"))}   # 4 x 2 cells


def alpha_mat(name, col, op, tint=(1, 1, 1), trans=.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out, mix, tr, em = (nt.nodes.new(t) for t in ("ShaderNodeOutputMaterial", "ShaderNodeMixShader", "ShaderNodeBsdfTransparent", "ShaderNodeEmission"))
    a, o, at_, mx = nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeTexImage"), nt.nodes.new("ShaderNodeAttribute"), nt.nodes.new("ShaderNodeMix")
    at_.attribute_name = "tint"
    a.image = bpy.data.images.load(col, check_existing=True)
    o.image = bpy.data.images.load(op, check_existing=True)
    o.image.colorspace_settings.name = "Non-Color"
    mx.data_type, mx.blend_type = "RGBA", "MULTIPLY"
    mx.inputs[0].default_value = 1
    L = nt.links.new
    L(a.outputs["Color"], mx.inputs[6]); L(at_.outputs["Color"], mx.inputs[7]); L(mx.outputs[2], em.inputs["Color"])
    L(o.outputs["Color"], mix.inputs[0]); L(tr.outputs[0], mix.inputs[1]); L(em.outputs[0], mix.inputs[2]); L(mix.outputs[0], out.inputs[0])
    return m


def atlas(path, S=512):
    """Renders the eight clusters."""
    q = np.random.default_rng(11)
    sc = bpy.data.scenes.new("atlas")
    old = bpy.context.window.scene if bpy.context.window else None
    t = f"{SRC}/tex/"
    f9 = (t + "LeafSet009/LeafSet009_1K-JPG_Color.jpg", t + "LeafSet009/LeafSet009_1K-JPG_Opacity.jpg")
    g1 = (t + "Foliage001/Foliage001_1K-JPG_Color.jpg", t + "Foliage001/Foliage001_1K-JPG_Opacity.jpg")
    g2 = (t + "Foliage002/Foliage002_1K-JPG_Color.jpg", t + "Foliage002/Foliage002_1K-JPG_Opacity.jpg")
    mats = [alpha_mat("al", *f9), alpha_mat("ag", *g1), alpha_mat("ap", *g2)]
    stem = bpy.data.materials.new("stem")
    stem.use_nodes = True
    stem.node_tree.nodes.clear()
    e, o = stem.node_tree.nodes.new("ShaderNodeEmission"), stem.node_tree.nodes.new("ShaderNodeOutputMaterial")
    e.inputs[0].default_value = (.055, .045, .02, 1)
    stem.node_tree.links.new(e.outputs[0], o.inputs[0])
    mats.append(stem)
    V, F, U, C, M = [], [], [], [], []

    def quad(p, u, v, uv, c, m):
        k = len(V)
        p, u, v = map(np.asarray, (p, u, v))
        V.extend([p - u, p + u, p + u + v, p - u + v])
        F.append((k, k+1, k+2, k+3))
        a, b, x, y = uv
        U.extend([(a, b), (x, b), (x, y), (a, y)])
        C.extend([(*c, 1)]*4)
        M.append(m)

    def leaf(p, d, s, c, roll):
        i, j = q.integers(3), q.integers(2)
        d = np.array(d, float); d /= np.linalg.norm(d)
        n = np.cross(d, [0, -1, 0]); n /= max(np.linalg.norm(n), 1e-6)
        n = n*math.cos(roll) + np.array([0, -1., 0])*math.sin(roll)*.9
        quad(np.array(p), n*s*.5*.66*1.55/2*1.3, d*s, (i/3 + .01, j/2 + .01, (i+1)/3 - .01, (j+1)/2 - .01), c, 0)

    def twig(a, b, w, c=(1, 1, 1)):
        a, b = np.array(a, float), np.array(b, float)
        d = b - a
        n = np.cross(d, [0, 1, 0]); n = n/np.linalg.norm(n)*w
        quad(a, n, d, (0, 0, 1, 1), c, 3)

    def cluster(cx, cz, kind):
        depth = lambda: q.uniform(-.2, .2)
        if kind in ("linden", "linden2", "hedge"):
            n, s = dict(linden=(330, .088), linden2=(290, .094), hedge=(420, .062))[kind]
            for b in range(15 if kind != "hedge" else 18):
                a = q.uniform(-1.15, 1.15) if kind != "hedge" else q.uniform(-1.4, 1.4)
                l = q.uniform(.38, .84)*(1 - .22*abs(a))
                p0 = np.array([cx, 0, cz - .46])
                p1 = p0 + np.array([math.sin(a)*l*.62, 0, .10 + math.cos(a)*l])
                twig(p0, p1, .0035)
                for k in range(n//15 if kind != "hedge" else n//18):
                    t = q.uniform(.12, 1.02)
                    p = p0 + (p1 - p0)*t + np.array([q.normal(0, .035), depth(), q.normal(0, .035)])
                    side = q.choice([-1, 1])*q.uniform(.4, 1.3)
                    g = q.uniform(.55, 1.05)
                    leaf(p, (math.sin(a + side), 0, math.cos(a + side) - .2), s*q.uniform(.75, 1.15), (g*q.uniform(.62, .80), g*.80, g*.62), q.uniform(-.9, .9))
        if kind == "birch":
            for b in range(8):
                x = cx + q.uniform(-.34, .34)
                pts = [np.array([x*.4 + cx*.6, 0, cz + .48])]
                dx = q.uniform(-.05, .05)
                for k in range(9):
                    pts.append(pts[-1] + np.array([(x - pts[-1][0])*.35 + dx*.3, 0, -.10]))
                e_ = q.integers(6, 10)
                for k in range(e_):
                    twig(pts[k], pts[k+1], .0028)
                    for _ in range(5):
                        g = q.uniform(.6, 1.1)
                        leaf(pts[k] + np.array([0, depth(), -q.uniform(0, .1)]), (q.uniform(-1, 1), 0, -q.uniform(.3, 1.2)), .058*q.uniform(.8, 1.2), (g*.80, g*.86, g*.55), q.uniform(-1, 1))
        if kind in ("grass", "reed", "tall"):
            n, h, w = dict(grass=(120, .72, .026), reed=(46, .98, .030), tall=(90, .92, .018))[kind]
            for b in range(n):
                i = q.integers(8)
                x = cx + q.uniform(-.36, .36)*(1 if kind != "reed" else 1.1)
                l = h*q.uniform(.5, 1)
                a = q.normal(0, .13) + (x - cx)*.55
                g = q.uniform(.55, 1.15)
                c = (g*q.uniform(1.0, 1.6), g*1.25, g*.6)
                if kind == "tall" and b % 3 == 0:
                    quad((x, depth(), cz - .495), np.array([math.cos(a), 0, -math.sin(a)])*l*.13, np.array([math.sin(a), 0, math.cos(a)])*l, (i % 4/4 + .02, .02, i % 4/4 + .23, .92), (g*1.1, g*.95, g*.75), 2)
                    continue
                if kind == "reed" and b % 5 == 0:
                    quad((x, depth(), cz - .495), np.array([math.cos(a), 0, -math.sin(a)])*l*.12, np.array([math.sin(a), 0, math.cos(a)])*l, (i % 4/4 + .02, .02, i % 4/4 + .23, .92), (g*.75, g*.6, g*.5), 2)
                    continue
                x0 = .02 + i*.121
                quad((x, depth(), cz - .495), np.array([math.cos(a), 0, -math.sin(a)])*w, np.array([math.sin(a), 0, math.cos(a)])*l, (x0, .08, x0 + .105, .90), c, 1)
        if kind == "flower":
            for b in range(190):
                a = q.uniform(-1.3, 1.3); l = q.uniform(.2, .8)
                g = q.uniform(.5, 1.0)
                leaf((cx + math.sin(a)*l*.5, depth(), cz - .45 + math.cos(a)*l), (math.sin(a*1.4), 0, math.cos(a)), .075*q.uniform(.7, 1.1), (g*.6, g*.8, g*.6), q.uniform(-.9, .9))
            for b in range(34):
                a = q.uniform(-1.2, 1.2); l = q.uniform(.45, .92)
                p = np.array([cx + math.sin(a)*l*.5, -.3, cz - .45 + math.cos(a)*l])
                cc = [(9, 9, 8), (10, .5, .35), (10, 9, 8)][b % 3]
                for k in range(6):
                    w = k*math.pi/3 + b
                    d = np.array([math.cos(w), 0, math.sin(w)])
                    leaf(p, d, .045, tuple(np.array(cc)*.45), 0)

    for n, (i, j) in CELL.items():
        cluster(i + .5, j + .5, n)
    me = bpy.data.meshes.new("cl")
    me.from_pydata([tuple(v) for v in V], [], F)
    me.uv_layers.new(name="uv").data.foreach_set("uv", np.array(U, float).ravel())
    me.attributes.new("tint", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.array(C, float).ravel())
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", M)
    ob = bpy.data.objects.new("cl", me)
    sc.collection.objects.link(ob)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 4
    cam.location, cam.rotation_euler = (2, -5, 1), (math.pi/2, 0, 0)
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.transparent_max_bounces = 48, False, 64
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x, sc.render.resolution_y = 4*S, 2*S
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "PNG", "RGBA"
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True, scene=sc.name)
    bpy.data.scenes.remove(sc)
    bleed(path)


def bleed(path):
    """Spreads the colour outside the leaves, so that small sizes do not get dark edges."""
    from PIL import Image
    im = Image.open(path).convert("RGBA")
    a = np.asarray(im).astype(float)
    acc, wgt = a[..., :3]*(a[..., 3:] > 128), (a[..., 3:] > 128).astype(float)
    res = acc.copy()
    done = wgt.copy()
    for r in (1, 2, 4, 8, 16, 32, 64):
        f = lambda z: box_blur(z, r)
        A, B = f(acc), f(wgt)
        m = (done == 0) & (B > 1e-3)
        res = np.where(m, A/np.maximum(B, 1e-3), res)
        done = np.where(m, 1, done)
    a[..., :3] = np.where(done > 0, res, 60)
    Image.fromarray(a.clip(0, 255).astype("uint8")).save(path)


def box_blur(z, r):
    for ax in (0, 1):
        c = np.cumsum(np.pad(z, [(r+1, r) if k == ax else (0, 0) for k in range(z.ndim)]), ax)
        n = z.shape[ax]
        z = np.take(c, np.arange(2*r+1, 2*r+1+n), ax) - np.take(c, np.arange(n), ax)
    return z


def cards(items, zone_name="trees", mat="leaf"):
    """items: (place, right, up, cell, shade 0..1, sway, normal). Leaves are lit as one soft body, by normals that point out of the crown."""
    V, F, U, C, Nn = [], [], [], [], []
    for p, r, u, cell, sh, sw, n in items:
        k = len(V)
        p, r, u = np.asarray(p, float), np.asarray(r, float), np.asarray(u, float)
        V += [p - r, p + r, p + r + u, p - r + u]
        F.append((k, k+1, k+2, k+3))
        (i, j), n_ = (CELL[cell], 2) if mat == "leaf" else (PCELL[cell], 4)
        e = .004
        U.append(np.array([((i + e)/4, (j + e)/n_), ((i + 1 - e)/4, (j + e)/n_), ((i + 1 - e)/4, (j + 1 - e)/n_), ((i + e)/4, (j + 1 - e)/n_)]))
        C += [(sh, sw*b, 0) for b in (0, 0, 1, 1)] if sw >= 0 else [(sh, -sw, 0)]*4
        Nn += [n]*4
    LEAVES.setdefault((zone_name, mat), []).append((np.array(V), F, U, np.array(C, float), np.array(Nn, float)))


LEAVES = {}


def indoors(p):
    """Is this point in the shop? A birch behind it would else grow through the wall."""
    x, y, z = p[0] - shop.OX, p[1] - shop.OY, p[2] - shop.FLOOR
    return -.05 < x < shop.L + .05 and -.05 < y < shop.W + .05 and -.2 < z < shop.H + shop.PITCH*min(x, shop.L - x) + .1


def tree(x, y, h, kind="linden", seed=1, lean=0, far=False, zone_name="trees"):
    """A trunk that divides three times; leaf cards sit on the thin branches."""
    q = np.random.default_rng(seed)
    z = ground(x, y) - .1
    B, tips = [], []
    birch = kind in ("birch", "willow")
    white = kind == "birch"

    def grow(p, d, l, r, lev):
        n = 6 if lev == 0 else 4
        P, R_ = [np.array(p, float)], [r]
        d = np.array(d, float)
        for i in range(n):
            d = d + q.normal(0, .075 + .05*lev, 3) + np.array([0, 0, .06 if lev < 2 else (-.05 if birch else .02)])
            d /= np.linalg.norm(d)
            P.append(P[-1] + d*l/n)
            R_.append(r*(1 - (.62 if lev == 0 else .72)*(i+1)/n))
        B.append((P, R_, lev))
        if lev == 3:
            tips.append((P[-1], d)); tips.append((P[2], d))
            return
        k = (9 if birch else 8, 5, 4)[lev]
        for i in range(k):
            t = q.uniform(.30 if lev == 0 else .25, 1) if lev else .30 + .70*(i + .5)/k
            j = min(int(t*n), n-1)
            b = P[j] + (P[j+1] - P[j])*(t*n - j)
            w = i*2.4 + q.uniform(-.4, .4)
            ax = P[j+1] - P[j]
            ax /= np.linalg.norm(ax)
            u = np.cross(ax, [0, 0, 1] if abs(ax[2]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u)
            v = np.cross(ax, u)
            a = q.uniform(.65, 1.0) if lev == 0 else q.uniform(.5, .95)
            dd = ax*math.cos(a) + (u*math.cos(w) + v*math.sin(w))*math.sin(a)
            ll = l*(.62 - .34*(t - .3) if lev == 0 else .60)*q.uniform(.85, 1.1)
            grow(b, dd, ll, max(.004, R_[j]*(.52 if lev == 0 else .6)), lev+1)
        tips.append((P[-1], d))

    grow((x, y, z), (lean, .02, 1), h*.62, h*(.017 if white else .034 if birch else .024), 0)
    for P, R_, lev in B:
        if lev < (2 if far else 3) and not any(indoors(p) for p in P):
            c = None
            if white and lev < 2:
                c = np.tile([2.3, 2.3, 2.2], (len(P)*((6, 4, 3) if far else (9, 6, 4))[lev], 1))
            if lev == 0:
                P = [P[0] + np.array([0, 0, -.1]), P[0] + (P[1] - P[0])*.12] + P[1:]
                R_ = [R_[0]*1.55, R_[0]*1.12] + R_[1:]
                if white:
                    c = np.tile([2.3, 2.3, 2.2], (len(P)*(6 if far else 9), 1))
            tube(P, R_, "bark", c if c is not None else 0xd8d2c8, ((6, 4, 3) if far else (9, 6, 4))[lev], caps=False)
    T = np.array([t[0] for t in tips])
    ctr = np.r_[T.mean(0)[:2], np.percentile(T[:, 2], 35)]
    rad = np.percentile(np.linalg.norm((T - ctr)*[1, 1, .8], axis=1), 92)
    I = []
    s = h*(.105 if not birch else .10 if white else .135)
    for p, d in tips:
        for _ in range(1):
            c = p + q.normal(0, .12*s, 3)
            o = c - ctr
            f = np.linalg.norm(o*[1, 1, .8])/rad
            n = o/max(np.linalg.norm(o), 1e-6) + np.array([0, 0, .25])
            n /= np.linalg.norm(n)
            w = q.uniform(0, 2*math.pi)
            k = s*q.uniform(.8, 1.25)
            rt = np.array([math.cos(w), math.sin(w), q.normal(0, .15)])
            up = np.array([q.normal(0, .3), q.normal(0, .3), 1.0]) if not birch else np.array([q.normal(0, .08), q.normal(0, .08), 1.0])
            if not birch:
                up += d*.5
            up -= rt*(up @ rt)/(rt @ rt)
            up *= 2*k/np.linalg.norm(up)
            sh = np.clip(.30 + .62*f**1.6 + .16*(o[2]/rad), .22, 1.0)
            I.append((c - up*(.30 if not birch else .85), rt*k, up, "birch" if birch else q.choice(["linden", "linden2"]), sh, -.35 - .5*f, n))
    I = [c for c in I if not any(indoors(c[0] + c[1]*a + c[2]*b) for a in (-1, -.5, 0, .5, 1) for b in (0, .25, .5, .75, 1))]
    I = [c for c in I if not (c[0][2] < z + 2.5 and off(c[0][0], c[0][1], PATHS) < 1.0 or c[0][2] < z + 1.95 and kind != "willow")]      # nothing in the face of who walks by
    cards(I, zone_name)
    return len(I)


def hedge(a, b, h, w, seed=3, cell="hedge"):
    q = np.random.default_rng(seed)
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    d = (b - a)/L
    n = np.array([-d[1], d[0]])
    I = []
    for i in range(int(L*h*64)):
        t, zz, s = q.random(), q.random(), q.choice([-1, 1])
        top = zz > .82
        e = w/2*(q.uniform(-1, 1) if top else s*q.uniform(.62, 1.05))
        p = a + (b - a)*t + n*e
        z = ground(*p) + h*(zz if not top else q.uniform(.86, .97))
        k = q.uniform(.24, .36)
        r = np.array([*(d*k*math.cos(.5*q.normal()) + n*k*.35*q.normal()), .05*q.normal()])
        nn = np.array([*(n*(0 if top else s)), .35 if not top else 1.2]); nn /= np.linalg.norm(nn)
        I.append(((p[0], p[1], z - k*.8), r, (0, 0, 2*k*.9), cell, (.28 + .72*min(1, zz*1.1))*q.uniform(.72, 1.05), -.12, nn))
    cards(I)
    # the dark inside, so that nobody looks through it
    c = (a + b)/2
    z = ground(*c)
    with zone("trees"):
        box((c[0], c[1], z + h*.44), (L - 1.3, w*.42, h*.76), "matt", 0x2b3a17, .02, R("Z", math.degrees(math.atan2(d[1], d[0]))))


def tufts(P, cell, h, seed=5, sway=1.0, per=2, wide=.5, sh=(.55, .95)):
    """Grass standing at the points P."""
    q = np.random.default_rng(seed)
    I = []
    for x, y, z in P:
        for k in range(per):
            w = q.uniform(0, math.pi) + k*math.pi/per
            s = h*q.uniform(.7, 1.2)
            I.append(((x, y, z - .03*h), np.array([math.cos(w), math.sin(w), 0])*s*wide, (q.normal(0, .06)*s, q.normal(0, .06)*s, s), cell, q.uniform(*sh), sway, (0, 0, 1)))
    return I


def flat(p):
    return (*p, ground(*p))


def planting():
    q = np.random.default_rng(21)
    n = 0
    with zone("trees"):
        for x, y, h, k, s in TREES:
            n += tree(x, y, h, k, s)
        for x, y, h, k, s in ((-30, 24, 11, "linden", 31), (-20, 33, 13, "linden", 32), (-8, 36, 12, "birch", 33), (3, 39, 14, "linden", 34), (20, 37, 12, "linden", 35), (30, 34, 13, "birch", 36), (39, 27, 12, "linden", 37), (44.5, 18.5, 11, "linden", 38)):
            n += tree(x, y, h, k, s, far=True)
        hedge((3.8, 16.9), (-9.4, 17.1), 1.3, .8, 3)
        hedge((31.5, 14.6), (31.6, 24.6), 1.5, .9, 6)        # from the boathouse to the back fence
        hedge((-17.6, 25.4), (-18.1, 20.4), 1.4, .9, 7)
        # flowers in the boxes and low shrubs against the house
        for x in (-15.94, -13.66):                           # and in front of the shop
            cards([((x + u, 9.22 + v, ground(x, 9.2) + .22), np.array([math.cos(w), math.sin(w), 0])*.19, (0, 0, .36), "flower", .95, -.10, (0, -.5, .85)) for u, v, w in ((-.26, 0, .2), (-.12, .03, 1.4), (0, -.02, 2.6), (.13, .02, .8), (.26, 0, 2.2))])
        for x in (-8.0, -6.35, -.25, 1.4):
            cards([((x + u, 5.55 + v, YARD + .36), np.array([math.cos(w), math.sin(w), 0])*.24, (0, 0, .46), "flower", .95, -.10, (0, -.5, .85)) for u, v, w in ((-.42, 0, .2), (-.2, .05, 1.4), (0, -.04, 2.6), (.2, .03, .8), (.42, 0, 2.2), (.1, .06, 1.8), (-.3, -.05, 2.9))])
        for x0, x1, y in ((3.45, 3.8, 15.6),):
            pass
        # reeds along the natural banks
        R_ = []
        for x in np.r_[np.arange(-38, QX0 - .6, .17), np.arange(QX1 + .7, 40, .17)]:
            d = min(abs(x - QX0), abs(x - QX1))
            s = shore(x)*min(1, d/4)
            for _ in range(2 if d < 14 else 1):
                y = s + q.normal(-.35, .55)
                if q.random() < .5 + .5*math.sin(x*.9) + .25:
                    R_.append((x + q.uniform(-.1, .1), y, max(-.35, ground(x, y))))
        cards(tufts(R_, "reed", 1.65, 5, .55))
        G = []
        for x in np.r_[np.arange(-40, QX0, .3), np.arange(QX1, 42, .3)]:
            for _ in range(5):
                d = min(abs(x - QX0), abs(x - QX1))
                y = shore(x)*min(1, d/4) + q.uniform(.7, 4.0)
                G.append((x, y, ground(x, y)))
        cards(tufts(G, "tall", .62, 6, .6))
        # longer grass where no mower reaches: fence, walls, posts, edges of the paths
        E = []
        for x in np.arange(-17, 31, .16):
            if not 10.7 < x < 14.3:
                E.append(flat((x, 25.2 + q.normal(0, .14))))
        for x in np.arange(-9, 3.1, .2):
            E.append(flat((x, 16.22 + abs(q.normal(0, .12)))))
        for y in np.arange(9, 16, .2):
            E.append(flat((3.22 + abs(q.normal(0, .1)), y))); E.append(flat((-9.2 - abs(q.normal(0, .1)), y)))
        for t in np.arange(0, 1, .03):                       # and round the shop
            E += [flat((-18.4 - .18 - abs(q.normal(0, .1)), 10 + 6.4*t)), flat((-11.2 + .18 + abs(q.normal(0, .1)), 10 + 6.4*t)), flat((-18.4 + 7.2*t, 16.4 + .18 + abs(q.normal(0, .1))))]
        cards(tufts(E, "tall", .38, 8, .5))
        # the lawn: many low tufts, thick near the paths where the player walks
        X = np.c_[q.uniform(-18.5, 30.8, 26000), q.uniform(3.25, 25, 26000)]
        m = path_mask(X[:, 0], X[:, 1])
        edge = path_mask(X[:, 0] + .0, X[:, 1])
        keep = []
        for (x, y), k in zip(X, m):
            if k > .35 or (-9.2 < x < 3.2 and 5.7 < y < 16.2) or (-18.5 < x < -11.1 and 9.5 < y < 16.5) or SX0 - .3 < x < SX1 + .3 and y < SY + .3:
                continue
            near = path_mask(np.array([x, x+.35, x-.35, x, x]), np.array([y, y, y, y+.35, y-.35])).max() > .3
            if near or q.random() < .5:
                keep.append(flat((x, y)))
        cards(tufts(keep, "grass", .12, 9, .2, per=1, wide=1.25, sh=(1.1, 1.6)), "lawn")
    print("tree cards", n, "lawn", len(keep))
