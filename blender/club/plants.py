"""The garden and the meadow as one picture of sixteen clumps: scanned plants (Poly Haven, CC0), photographed leaves (ambientCG, CC0) and flowers modelled here.
Rendered once, under an even sky; the game shows them on crossed cards, as it does with the leaves of the trees."""
import glob, math, os
import numpy as np
import bpy
from mathutils import Matrix, Vector
from kit import SRC, lin

NAMES = ("wild", "gold", "daisy", "poppy", "lavender", "hydrangea", "rose", "border", "fern", "shrub", "bush", "evergreen", "cattail", "cover", "climber", "breeze")
PCELL = {n: (i % 4, i//4) for i, n in enumerate(NAMES)}      # 4 x 4 cells, from the bottom left
WHITE, YELLOW, RED, BLUE, PINK, GREEN = 0xf6f3ea, 0xf0bd16, 0xd8230f, 0x3c55c8, 0xe58aa8, 0x3f6a22


class Heap:
    """Coloured faces, gathered into one mesh."""
    def __init__(self):
        self.V, self.F, self.C = [], [], []

    def add(self, V, F, c):
        k = len(self.V)
        self.V += [tuple(v) for v in V]
        self.F += [tuple(i + k for i in f) for f in F]
        self.C += [(*c, 1)]*len(V)

    def petal(self, p, d, side, l, w, c, cup=.25):
        """A pointed oval from p along d."""
        p, d, side = np.asarray(p, float), np.asarray(d, float), np.asarray(side, float)
        d, side = d/np.linalg.norm(d), side/np.linalg.norm(side)
        n = np.cross(side, d)
        q = [p, p + d*l*.35 + side*w*.42 + n*l*cup*.3, p + d*l*.75 + side*w*.5 + n*l*cup*.6, p + d*l + n*l*cup, p + d*l*.75 - side*w*.5 + n*l*cup*.6, p + d*l*.35 - side*w*.42 + n*l*cup*.3]
        self.add(q, [(0, 1, 2, 3, 4, 5)], c)

    def stem(self, a, b, r, c, bend=0):
        a, b = np.asarray(a, float), np.asarray(b, float)
        P = [a + (b - a)*t + np.array([bend*math.sin(t*math.pi), 0, 0]) for t in np.linspace(0, 1, 5)]
        for p, q in zip(P, P[1:]):
            for u in (np.array([r, 0, 0]), np.array([0, r, 0])):
                self.add([p - u, p + u, q + u*.8, q - u*.8], [(0, 1, 2, 3)], c)

    def ball(self, p, r, c, n=6):
        V = [np.asarray(p) + r*np.array([math.sin(a)*math.cos(b), math.sin(a)*math.sin(b), math.cos(a)]) for a in np.linspace(0, math.pi, n) for b in np.linspace(0, 2*math.pi, n + 2)[:-1]]
        m = n + 1
        self.add(V, [(i*m + j, i*m + (j + 1) % m, (i + 1)*m + (j + 1) % m, (i + 1)*m + j) for i in range(n - 1) for j in range(m)], c)


def shade(c, q, s=.18):
    return tuple(np.clip(np.array(lin(c))*q.uniform(1 - s, 1 + s)*np.array([q.uniform(.94, 1.06), 1, q.uniform(.94, 1.06)]), 0, 1))


def flower(H, q, p, kind, s=1.0):
    """One bloom at p, turned a little toward the viewer (who stands at -y)."""
    p = np.asarray(p, float)
    f = np.array([q.normal(0, .5), -1, q.uniform(.3, 1.2)]); f /= np.linalg.norm(f)
    u = np.cross(f, [0, 0, 1]); u /= np.linalg.norm(u)
    v = np.cross(u, f)
    ring = lambda n, l, w, c, cup=.1, o=0., back=0.: [H.petal(p - f*back, u*math.cos(a) + v*math.sin(a), -u*math.sin(a) + v*math.cos(a), l*s*q.uniform(.9, 1.1), w*s, shade(c, q, .1), cup) for a in np.arange(n)*2*math.pi/n + o]
    if kind == "daisy":
        ring(15, .034, .011, WHITE, .05, q.random())
        H.ball(p + f*.003, .010*s, shade(YELLOW, q))
    elif kind == "butter":
        ring(5, .016, .017, YELLOW, .5, q.random())
        H.ball(p + f*.003, .005*s, shade(0xb9860c, q))
    elif kind == "poppy":
        ring(4, .036, .052, RED, .45, q.random()); ring(3, .028, .04, 0xb8180a, .8, q.random())
        H.ball(p + f*.006, .009*s, shade(0x1a1712, q))
    elif kind == "corn":
        ring(10, .026, .013, BLUE, .5, q.random()); ring(7, .016, .009, 0x5a3fb0, .9, q.random())
    elif kind == "rose":
        c = (0xe07f9c, 0xf3d9d4, 0xd14f73)[int(q.integers(3))]
        for n, l, cup in ((7, .034, .25), (6, .027, .6), (5, .019, 1.0), (4, .011, 1.6)):
            ring(n, l, l*1.05, c, cup, q.random())
    elif kind == "iris":
        for a in (-2.2, -1.57, -.9):
            H.petal(p, u*math.cos(a) + v*math.sin(a), -u*math.sin(a) + v*math.cos(a), .055*s, .034*s, shade(YELLOW, q), -.3)
        for a in (1.1, 1.57, 2.0):
            H.petal(p, u*math.cos(a) + v*math.sin(a), -u*math.sin(a) + v*math.cos(a), .045*s, .02*s, shade(0xf4cf3a, q), .2)


def materials():
    def principled(name, col, trans=.25):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        N, L = nt.nodes.new, nt.links.new
        o, d, t, mi = N("ShaderNodeOutputMaterial"), N("ShaderNodeBsdfDiffuse"), N("ShaderNodeBsdfTranslucent"), N("ShaderNodeMixShader")
        mi.inputs[0].default_value = trans
        c = col(nt)
        L(c, d.inputs[0]); L(c, t.inputs[0]); L(d.outputs[0], mi.inputs[1]); L(t.outputs[0], mi.inputs[2]); L(mi.outputs[0], o.inputs[0])
        return m

    def attr(nt):
        a = nt.nodes.new("ShaderNodeAttribute"); a.attribute_name = "tint"
        return a.outputs["Color"]
    return principled("petals", attr), principled


SCANS, GAP = {}, 1.6


def scan(i, parts=None, gain=(1, 1, 1)):
    """The pieces of a scanned plant, each standing on its own foot, with an even material."""
    if i not in SCANS:
        old = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=f"{SRC}/mod/{i}/{i}.gltf")
        bpy.context.view_layer.update()
        new = [o for o in bpy.data.objects if o not in old]
        for m in {m for o in new if o.type == "MESH" for m in o.data.materials}:
            nt = m.node_tree
            im = next(n for n in nt.nodes if n.type == "TEX_IMAGE" and "_diff" in os.path.basename(n.image.filepath))
            N, L = nt.nodes.new, nt.links.new
            mu, d, t, mi, o = N("ShaderNodeVectorMath"), N("ShaderNodeBsdfDiffuse"), N("ShaderNodeBsdfTranslucent"), N("ShaderNodeMixShader"), next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
            mu.operation, mu.inputs[1].default_value, mi.inputs[0].default_value = "MULTIPLY", gain, .25
            L(im.outputs["Color"], mu.inputs[0]); L(mu.outputs[0], d.inputs[0]); L(mu.outputs[0], t.inputs[0]); L(d.outputs[0], mi.inputs[1]); L(t.outputs[0], mi.inputs[2])
            mask = [f for f in glob.glob(f"{SRC}/mod/{i}/textures/{i}_*_1k.jpg") if f.endswith(("_alpha_1k.jpg", "_opacity_1k.jpg"))]
            al, tr, cut = N("ShaderNodeTexImage"), N("ShaderNodeBsdfTransparent"), N("ShaderNodeMixShader")
            al.image = bpy.data.images.load(mask[0], check_existing=True)
            al.image.colorspace_settings.name = "Non-Color"
            L(al.outputs[0], cut.inputs[0]); L(tr.outputs[0], cut.inputs[1]); L(mi.outputs[0], cut.inputs[2]); L(cut.outputs[0], o.inputs[0])
        out = {}
        for o in new:
            if o.type != "MESH":
                continue
            me = o.data
            P = np.array([o.matrix_world @ v.co for v in me.vertices])
            foot = P[P[:, 2] < P[:, 2].min() + .12*np.ptp(P[:, 2])].mean(0)
            P -= [foot[0], foot[1], P[:, 2].min()]
            me.vertices.foreach_set("co", P.ravel())
            me.update()
            out[o.name] = (me, P.min(0), P.max(0))
        for o in new:
            bpy.data.objects.remove(o)
        SCANS[i] = out
    return [v for k, v in SCANS[i].items() if not parts or any(p in k for p in parts)]


def atlas(path, S=512, spp=64):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    q = np.random.default_rng(5)
    petals, make = materials()
    f9 = f"{SRC}/tex/LeafSet009/LeafSet009_1K-JPG_"
    leafy = bpy.data.materials.new("leafy")                  # single photographed leaves with holes
    leafy.use_nodes = True
    nt = leafy.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    a, o, at_, mu, d, tr, mi, out = N("ShaderNodeTexImage"), N("ShaderNodeTexImage"), N("ShaderNodeAttribute"), N("ShaderNodeVectorMath"), N("ShaderNodeBsdfDiffuse"), N("ShaderNodeBsdfTransparent"), N("ShaderNodeMixShader"), N("ShaderNodeOutputMaterial")
    a.image, o.image = bpy.data.images.load(f9 + "Color.jpg"), bpy.data.images.load(f9 + "Opacity.jpg")
    o.image.colorspace_settings.name = "Non-Color"
    at_.attribute_name, mu.operation = "tint", "MULTIPLY"
    L(a.outputs[0], mu.inputs[0]); L(at_.outputs["Color"], mu.inputs[1]); L(mu.outputs[0], d.inputs[0]); L(o.outputs[0], mi.inputs[0]); L(tr.outputs[0], mi.inputs[1]); L(d.outputs[0], mi.inputs[2]); L(mi.outputs[0], out.inputs[0])

    def stand(i, parts, cx, cz, xs, h, turn=None, lean=0, y=None, gain=(1, 1, 1)):
        """Scanned pieces at the places xs, h high."""
        L_ = scan(i, parts, gain)
        for k, x in enumerate(xs):
            me, lo, hi = L_[int(q.integers(len(L_)))]
            s = h*q.uniform(.8, 1.0)/hi[2]
            ob = bpy.data.objects.new("p", me)
            ob.matrix_world = Matrix.Translation((cx + x, q.uniform(-.12, .12) if y is None else y, cz - .495)) @ Matrix.Rotation(lean*x + q.normal(0, .06), 4, "Y") @ Matrix.Rotation(q.uniform(0, 6.28) if turn is None else turn, 4, "Z") @ Matrix.Scale(s, 4)
            sc.collection.objects.link(ob)

    LV, LF, LU, LC = [], [], [], []

    def leaf(p, d, s, c):
        """A leaf that shows its face to the viewer."""
        i, j, k = q.integers(3), q.integers(2), len(LV)
        d = np.array(d, float); d /= np.linalg.norm(d)
        n = np.cross(d, [q.normal(0, .5), -1, q.normal(0, .5)]); n /= np.linalg.norm(n)
        p = np.asarray(p, float)
        LV.extend([p - n*s*.34, p + n*s*.34, p + n*s*.34 + d*s, p - n*s*.34 + d*s])
        LF.append((k, k+1, k+2, k+3))
        x0, x1, y0, y1 = i/3 + .01, (i+1)/3 - .01, j/2 + .01, (j+1)/2 - .01
        LU.extend([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
        LC.extend([(*c, 1)]*4)

    H = Heap()

    def blades(cx, cz, n, w, h, cols, fan=.5, wide=.011):
        """Grass that bends over at the tip."""
        for k in range(n):
            x = q.uniform(-w, w); l = h*q.uniform(.45, 1)*(1 - .25*abs(x)/w); a = x*fan + q.normal(0, .14); y = q.uniform(-.2, .2); b = q.normal(0, .35) + a*.6
            c = shade(cols[k % len(cols)], q, .22); r = wide*q.uniform(.7, 1.2); P = []
            for t in np.linspace(0, 1, 6):
                P.append((np.array([cx + x + math.sin(a)*l*t + b*l*.45*t*t, y, cz - .495 + l*(t - .12*abs(b)*t*t)]), r*(1 - t**1.8) + .0008))
            for (p0, r0), (p1, r1) in zip(P, P[1:]):
                f = .55 + .45*min(1, (p1[2] - cz + .5)/.35)      # darker at the foot, where little light gets
                H.add([p0 - [r0, 0, 0], p0 + [r0, 0, 0], p1 + [r1, 0, 0], p1 - [r1, 0, 0]], [(0, 1, 2, 3)], tuple(v*f for v in c))

    FRESH, DRY = (0x7c9a3a, 0x6b8c30, 0x93a94a, 0x5b7d2c, 0xa5b05c), (0xc2ab6a, 0xb0a058, 0xd3bd80, 0x98984e, 0x8a9a48)
    G = lambda lo=.7, hi=1.1: shade(GREEN, q, .25)

    def mound(cx, cz, w, h, n, s, c, blooms=0, kind=None, fs=1.0, r=None):
        """A round bush of leaves with its flowers on the outside."""
        for k in range(n):
            t, e = q.uniform(-1, 1), q.random()**.55
            b = math.sqrt(1 - t*t)
            x, z = t*w*e, b*h*e*q.uniform(.55, 1)
            y = -math.sqrt(max(0, 1 - e*e*.9))*.16 + q.uniform(-.05, .1)
            g = q.uniform(.6, 1.1)*(.55 + .45*e)
            leaf((cx + x, y, cz - .49 + z), (t + q.normal(0, .5), 0, .5 + q.normal(0, .5)), s*q.uniform(.75, 1.2), tuple(np.array(c)*g))
        for k in range(blooms):
            t, e = q.uniform(-.95, .95), q.uniform(.45, .98)
            z = math.sqrt(1 - t*t)*h*e
            p = (cx + t*w*.97, -.24 - .05*q.random(), cz - .49 + max(z, .1))
            if kind == "globe":
                col = (0x7f93cc, 0x9aa5d8, 0xd9a3c0, 0xe6e6dd, 0xb3a0d0)[int(q.integers(5))]
                R = .062*fs*q.uniform(.75, 1.2); sq = np.array([q.uniform(.95, 1.2), 1, q.uniform(.72, .95)])
                for j in range(130):
                    v = q.normal(0, 1, 3); v /= np.linalg.norm(v); v[1] = -abs(v[1]); v = v*sq*q.uniform(.86, 1.08)
                    u = np.cross(v, [0, 0, 1]); u /= np.linalg.norm(u); w_ = np.cross(u, v)
                    cc = tuple(np.array(shade(col, q, .14))*(.55 + .45*min(1, .75 + v[2]*.6)))
                    for m in range(4):
                        g = m*math.pi/2 + j
                        H.petal(np.array(p) + v*R, u*math.cos(g) + w_*math.sin(g), -u*math.sin(g) + w_*math.cos(g), .016*fs, .015*fs, cc, .1)
            else:
                flower(H, q, p, kind, fs)

    for n, (i, j) in PCELL.items():
        cx, cz = GAP*(i + .5), GAP*(j + .5)                  # apart, so that none reaches into its neighbour
        sp = lambda k, w: np.linspace(-w, w, k) + q.normal(0, w*.6/k, k)
        g0 = cz - .495
        if n == "wild":
            blades(cx, cz, 230, .34, .92, FRESH); stand("grass_medium_01", ("tall",), cx, cz, sp(12, .28), .8, lean=.4, gain=(1.6, 1.5, 1.0)); stand("grass_medium_01", ("mid",), cx, cz, sp(8, .28), .32, lean=.3, gain=(1.6, 1.5, 1.0))
            for k in range(22):                              # some in ear
                x = q.uniform(-.34, .34); t = np.array([cx + x*1.2, -.1, g0 + q.uniform(.7, .95)]); H.stem((cx + x*.8, -.1, g0), t, .0016, shade(DRY[1], q))
                for m in range(12):
                    H.petal(t - [0, 0, .10*(1 - m/11)], (q.normal(0, .5), -.2, 1), (1, 0, 0), .026, .007, shade(DRY[m % 3], q))
        elif n == "gold":
            blades(cx, cz, 170, .33, .9, DRY, .6, .008); blades(cx, cz, 70, .33, .55, FRESH); stand("grass_medium_02", ("_d", "_e"), cx, cz, sp(8, .26), .8, lean=.4, gain=(1.5, 1.45, 1.2))
            for k in range(46):
                x = q.uniform(-.34, .34); t = np.array([cx + x*1.25, -.1, g0 + q.uniform(.6, .96)]); H.stem((cx + x*.8, -.1, g0), t, .0016, shade(DRY[0], q))
                for m in range(16):
                    H.petal(t - [0, 0, .15*(1 - m/15)], (q.normal(0, .6), -.2, 1), (1, 0, 0), .030, .008, shade(DRY[m % 3], q))
        elif n in ("daisy", "poppy", "breeze"):
            blades(cx, cz, 170, .35, .74, FRESH); blades(cx, cz, 90, .36, .42, FRESH[1:4]); stand("grass_medium_01", ("tall", "mid"), cx, cz, sp(8, .28), .45, lean=.4, gain=(1.6, 1.5, 1.0))
            if n == "breeze":
                stand("flower_heliophila", ("medium", "small"), cx, cz, sp(5, .22), .8, lean=.3, gain=(1.2, 1.2, 1.2))
            for k in range(30 if n == "daisy" else 26 if n == "poppy" else 12):
                x = q.uniform(-.38, .38); h = q.uniform(.42, .88)*(1 - .3*abs(x)); y = q.uniform(-.3, -.1); b = q.normal(0, .02)
                top = np.array([cx + x*1.08, y, g0 + h])
                H.stem((cx + x*.8, y, g0), top, .0022, G(), b)
                flower(H, q, top, dict(daisy=("daisy", "daisy", "butter"), poppy=("poppy", "poppy", "corn", "daisy"), breeze=("corn", "butter"))[n][k % dict(daisy=3, poppy=4, breeze=2)[n]], 1.25)
        elif n == "lavender":
            for k in range(150):
                x = q.normal(0, .15); h = q.uniform(.5, .95)*(1 - .6*abs(x)**1.4); y = q.uniform(-.2, .1)
                a, b = np.array([cx + x*.35, y, g0]), np.array([cx + x*1.9*.95, y, g0 + h])
                b[0] = min(max(b[0], cx - .46), cx + .46)
                H.stem(a, b, .0022, shade(0x7d8f63, q)); d = (b - a)/np.linalg.norm(b - a)
                for m in range(13):
                    t = m/12
                    p = b - d*(1 - t)*.17
                    for w in range(4):
                        g = w*1.57 + m
                        H.petal(p, d*.8 + np.array([math.cos(g), math.sin(g), 0])*.8, np.cross(d, [math.cos(g), math.sin(g), 0]), .020*(1.1 - .5*t), .012, shade((0x7a5cc0, 0x6a4fb4, 0x9478d2)[(m + k) % 3], q, .16))
            for k in range(260):
                x = q.normal(0, .17); z = q.uniform(0, .42)
                H.petal((cx + x, q.uniform(-.2, .1), g0 + z), (x*2 + q.normal(0, .3), 0, 1), (0.6, -1, 0), .11, .008, shade(0x8a9c70, q, .25), .1)
        elif n == "hydrangea":
            mound(cx, cz, .42, .84, 760, .11, (.50, .78, .52), 24, "globe", .86)
        elif n == "rose":
            mound(cx, cz, .43, .88, 900, .085, (.55, .75, .5), 34, "rose", 1.2)
        elif n == "climber":
            for k in range(1300):
                x, z = q.uniform(-.46, .46), q.uniform(.0, .97)
                if abs(x) > .40 - .12*math.sin(z*9 + 1) - .1*z + .1 and q.random() < .8 or z > .85 + .1*math.sin(x*14):
                    continue
                g = q.uniform(.5, 1.05)
                leaf((cx + x, q.uniform(-.1, .1), g0 + z*.9), (q.normal(0, 1), 0, q.normal(.2, .6)), .085*q.uniform(.8, 1.2), (g*.55, g*.78, g*.5))
            for k in range(30):
                flower(H, q, (cx + q.uniform(-.33, .33), -.25, g0 + q.uniform(.12, .84)), "rose", 1.25)
        elif n == "border":
            mound(cx, cz, .45, .36, 420, .11, (.7, .95, .55))
            for k in range(26):                              # larkspur, foxglove, yarrow
                x = q.uniform(-.40, .40); h = q.uniform(.55, .95); y = q.uniform(-.25, .05); kind = k % 3
                a, b = np.array([cx + x*.9, y, g0]), np.array([cx + x*1.05, y, g0 + h*(1 if kind < 2 else .66)])
                H.stem(a, b, .0034, G())
                if kind == 2:
                    c = (0xf0c63a, 0xf3efe2)[k % 2]
                    for m in range(150):
                        w, r = q.uniform(0, 6.28), .07*math.sqrt(q.random())
                        H.ball(b + np.array([math.cos(w)*r, math.sin(w)*r*.6, .010 - r*r*2]), .0062, shade(c, q), 4)
                    continue
                c = ((0x4a58c4, 0x7d62c8, 0xe9e6f2), (0xc95c94, 0xe9a9c4, 0xf2e8ea))[kind][k//3 % 3]
                for m in range(46):
                    t = m/45; w = m*2.4
                    p = b + np.array([0, 0, -.42*h*(1 - t)]) + np.array([math.cos(w), math.sin(w)*.8, 0])*.017*(1.1 - .6*t)*q.uniform(.6, 1.3)
                    for z in range(4):
                        g = z*1.57 + m
                        H.petal(p, (math.cos(w) + .8*math.cos(g), math.sin(w) - .3, .8*math.sin(g)), (-math.sin(g), .3, math.cos(g)), .021*(1.15 - .65*t), .016*(1.15 - .6*t), shade(c, q, .2), .3)
        elif n == "fern":
            stand("fern_02", ("_b", "_c"), cx, cz, (-.03, .04), .52, gain=(1.1, 1.15, .9)); stand("fern_02", ("_a", "_d"), cx, cz, (-.12, .13), .30, y=-.2, gain=(1.1, 1.15, .9))
        elif n == "shrub":
            stand("didelta_spinosa", ("medium",), cx, cz, (0,), .98, y=0); stand("didelta_spinosa", ("small",), cx, cz, (-.24, .25), .55, y=-.1)
        elif n == "bush":
            stand("searsia_lucida", ("_b_", "_c_"), cx, cz, (-.12, .13), .97, y=0, gain=(1.5, 1.5, 1.3)); stand("searsia_lucida", ("_e_", "_f_"), cx, cz, (-.3, 0, .3), .6, y=-.1, gain=(1.5, 1.5, 1.3))
        elif n == "evergreen":
            stand("othonna_cerarioides", ("_b", "_c"), cx, cz, (-.10, .13), .97, y=0, gain=(1.5, 1.6, 1.4)); stand("othonna_cerarioides", ("_d", "_e"), cx, cz, (-.29, 0, .30), .6, y=-.1, gain=(1.5, 1.6, 1.4))
        elif n == "cattail":
            for k in range(80):
                x = q.uniform(-.33, .33); h = q.uniform(.55, .97); y = q.uniform(-.15, .15); l = q.normal(0, .05) + x*.35
                H.petal((cx + x, y, g0), (l, 0, 1), (1, q.normal(0, .5), 0), h, .017, shade((0x6f8a3c, 0x86984a, 0x5a7a34)[k % 3], q, .2), .02)
            for k in range(11):
                x = q.uniform(-.34, .34); h = q.uniform(.66, .9); t = np.array([cx + x*1.15, -.16, g0 + h])
                H.stem((cx + x, -.16, g0), t, .0032, shade(0x8c9a55, q)); H.stem(t + [0, 0, .0], t + [0, 0, .06], .0018, shade(0xa99a62, q))
                for m in range(9):
                    H.ball(t - [0, 0, .010 + m*.0125], .0135, shade(0x5a3418, q, .1), 6)
            for k in range(7):
                x = q.uniform(-.36, .36); t = np.array([cx + x, -.2, g0 + q.uniform(.40, .62)])
                H.stem((cx + x*.9, -.2, g0), t, .0032, G()); flower(H, q, t, "iris", 1.15)
        elif n == "cover":
            stand("celandine_01", None, cx, cz, sp(15, .32), .42, gain=(1.2, 1.2, 1.1)); stand("periwinkle_plant", None, cx, cz, sp(12, .32), .60, gain=(1.25, 1.25, 1.25)); stand("dandelion_01", ("_a_",), cx, cz, sp(4, .28), .42, y=-.2)
    for name, V, F, C, U, m in (("flowers", H.V, H.F, H.C, None, petals), ("leaves", LV, LF, LC, LU, leafy)):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in V], [], F)
        if U:
            me.uv_layers.new(name="uv").data.foreach_set("uv", np.array(U, float).ravel())
        me.attributes.new("tint", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.array(C, float).ravel())
        me.materials.append(m)
        sc.collection.objects.link(bpy.data.objects.new(name, me))
    w = bpy.data.worlds.new("even")
    sc.world = w
    w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (1.15, 1.15, 1.15, 1)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.type, cam.data.ortho_scale = "ORTHO", 4*GAP
    cam.location, cam.rotation_euler = (2*GAP, -6, 2*GAP), (math.pi/2, 0, 0)
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = "CYCLES"
    c = sc.cycles
    c.samples, c.use_denoising, c.transparent_max_bounces, c.max_bounces, c.diffuse_bounces = spp, False, 48, 4, 3
    sc.render.film_transparent = True
    sc.view_settings.view_transform = "Standard"
    sc.render.resolution_x = sc.render.resolution_y = round(4*S*GAP)
    sc.render.image_settings.file_format, sc.render.image_settings.color_mode = "PNG", "RGBA"
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    from PIL import Image
    im = np.asarray(Image.open(path).convert("RGBA")).astype(float)
    n, out = im.shape[0], np.zeros((4*S, 4*S, 4))
    e = np.clip(np.minimum(np.arange(S) + .5, S - .5 - np.arange(S))/(S*.03), 0, 1)
    top = np.clip((np.arange(S) + .5)/(S*.03), 0, 1)[:, None]
    for i in range(4):
        for j in range(4):
            x, y = round((GAP*(i + .5) - .5)*S), n - round((GAP*(j + .5) + .5)*S)
            c = im[y:y + S, x:x + S].copy()
            c[..., 3] *= e*top
            out[(3 - j)*S:(4 - j)*S, i*S:(i + 1)*S] = c
    Image.fromarray(out.clip(0, 255).astype("uint8")).save(path)
    from trees import bleed
    bleed(path)
