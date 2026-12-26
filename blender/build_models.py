"""Builds every model used by the sailing sim and exports models.glb.

Run:  blender --background --factory-startup --python build_models.py -- <out_dir>

Axes (Blender): +X bow, +Y port, +Z up, metres, origin at the waterline amidships.
After glTF export (Y up) that becomes: +X bow, +Y up, +Z starboard.

The fittings follow the measurement diagrams of the ILCA class rules (pages 33 to 38) and the Laser Rigging Guide.
Where this hull differs from the real one, a fitting keeps its place relative to the part it works with.
"""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import sailor

OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- helpers
def mat(name, color, rough=0.5, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if coat:
        b.inputs["Coat Weight"].default_value = coat
        b.inputs["Coat Roughness"].default_value = 0.08
    return m


M = dict(
    gel=mat("Gelcoat", (0.86, 0.87, 0.86), 0.22, coat=0.6),
    stripe=mat("Stripe", (0.80, 0.09, 0.035), 0.25, coat=0.6),
    deck=mat("Deck", (0.80, 0.82, 0.82), 0.38, coat=0.2),
    grip=mat("Nonskid", (0.60, 0.63, 0.64), 0.85),
    alu=mat("Aluminium", (0.66, 0.68, 0.70), 0.32, 1.0),
    steel=mat("Steel", (0.75, 0.76, 0.78), 0.18, 1.0),
    black=mat("BlackPlastic", (0.018, 0.018, 0.02), 0.45),
    foil=mat("Foil", (0.84, 0.85, 0.84), 0.25, coat=0.5),
    carbon=mat("Carbon", (0.03, 0.03, 0.035), 0.28, 0.0, coat=0.7),
    well=mat("Cockpit", (0.80, 0.82, 0.82), 0.32, coat=0.35),
    rail=mat("RailGrey", (0.36, 0.38, 0.40), 0.5),
    vane=mat("VaneOrange", (0.95, 0.30, 0.01), 0.45),
    trunk=mat("Trunk", (0.42, 0.45, 0.46), 0.5),
    webbing=mat("Webbing", (0.03, 0.04, 0.05), 0.9),
    rope=mat("Rope", (0.80, 0.78, 0.70), 0.85),
    buoy=mat("BuoyOrange", (0.95, 0.17, 0.02), 0.42),
    buoyband=mat("BuoyBand", (0.9, 0.9, 0.88), 0.45),
    launch=mat("LaunchHull", (0.03, 0.09, 0.17), 0.25, coat=0.5),
    teak=mat("Teak", (0.40, 0.22, 0.10), 0.7),
    glass=mat("Glass", (0.04, 0.07, 0.09), 0.08, 0.2),
    white=mat("WhitePaint", (0.82, 0.82, 0.79), 0.6),
    red=mat("RedPaint", (0.62, 0.05, 0.035), 0.55),
    roof=mat("RoofTile", (0.36, 0.13, 0.07), 0.85),
    leaf=mat("Leaf", (0.045, 0.10, 0.03), 0.95),
    bark=mat("Bark", (0.12, 0.08, 0.05), 0.95),
    yellow=mat("FlagYellow", (0.92, 0.62, 0.03), 0.7),
)


def link(o, parent=None):
    scene.collection.objects.link(o)
    if parent:
        o.parent = parent
    return o


def from_bm(name, bm, mats, smooth=True, parent=None, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(M[m])
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    o.location = loc
    return link(o, parent)


def activate(o):
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def apply_mods(o):
    activate(o)
    for m in list(o.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def sharp(o, deg=35):
    activate(o)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(deg))


def join(objs, name):
    for x in bpy.context.selected_objects:
        x.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.name = name
    return o


def hermite(xs, ys):
    xs, ys = np.array(xs, float), np.array(ys, float)
    d = np.gradient(ys, xs)

    def f(x):
        i = int(np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2))
        h = xs[i + 1] - xs[i]
        t = min(max((x - xs[i]) / h, 0), 1)
        return float((2*t**3 - 3*t**2 + 1)*ys[i] + (t**3 - 2*t**2 + t)*h*d[i]
                     + (-2*t**3 + 3*t**2)*ys[i+1] + (t**3 - t**2)*h*d[i+1])
    return f


def tube(name, pts, r, m, res=6, cyclic=False, smooth=True):
    """Swept tube along points, converted to a mesh."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = r
    cu.bevel_resolution = res // 2
    cu.use_fill_caps = True
    sp = cu.splines.new("NURBS" if smooth else "POLY")
    sp.points.add(len(pts) - 1)
    for p, c in zip(sp.points, pts):
        p.co = (*c, 1)
    if smooth:
        sp.order_u = 3
        sp.use_endpoint_u = True
        sp.resolution_u = 3
    sp.use_cyclic_u = cyclic
    o = link(bpy.data.objects.new(name, cu))
    activate(o)
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.view_layer.objects.active
    o.data.materials.clear()
    o.data.materials.append(M[m])
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def box(name, c, s, m, bevel=0.0, rot=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect="EDGES", profile=0.6)
    if rot:
        bmesh.ops.rotate(bm, matrix=rot, verts=bm.verts)
    bmesh.ops.translate(bm, vec=c, verts=bm.verts)
    o = from_bm(name, bm, [m])
    sharp(o, 40)
    return o


def cyl(name, a, b, r1, r2, m, seg=20, rings=1):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    ax = (b - a)
    q = Vector((0, 0, 1)).rotation_difference(ax.normalized())
    prev = None
    for j in range(rings + 1):
        t = j / rings
        c, r = a.lerp(b, t), r1 + (r2 - r1) * t
        ring = [bm.verts.new(c + q @ Vector((math.cos(k*2*math.pi/seg)*r, math.sin(k*2*math.pi/seg)*r, 0)))
                for k in range(seg)]
        if prev:
            for k in range(seg):
                bm.faces.new((prev[k], prev[(k+1) % seg], ring[(k+1) % seg], ring[k]))
        else:
            bm.faces.new(ring[::-1])
        prev = ring
    bm.faces.new(prev)
    o = from_bm(name, bm, [m])
    sharp(o, 50)
    return o


def solid(name, outline, y0, y1, m, bend=None):
    """A flat plate: an outline in (x, z) given a thickness from y0 to y1. bend(z) moves it sideways."""
    bm = bmesh.new()
    a = [bm.verts.new((x, y0, z)) for x, z in outline]
    b = [bm.verts.new((x, y1, z)) for x, z in outline]
    n = len(a)
    bm.faces.new(a)
    bm.faces.new(b[::-1])
    for i in range(n):
        bm.faces.new((a[(i+1) % n], a[i], b[i], b[(i+1) % n]))
    if bend:
        for z in bend[1]:
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1), dist=1e-6)
        for v in bm.verts:
            v.co.y += bend[0](v.co.z)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = from_bm(name, bm, [m])
    sharp(o, 40)
    return o


def ribbon(name, path, z0, z1, t, m):
    """A strip of sheet metal: a path in (x, y), as tall as z0 to z1 and t thick."""
    P = [Vector(p) for p in path]
    left, right = [], []
    for i, p in enumerate(P):
        d = (P[min(i+1, len(P)-1)] - P[max(i-1, 0)]).normalized()
        k = Vector((-d.y, d.x))*t/2
        left.append(p + k)
        right.append(p - k)
    loop = left + right[::-1]
    bm = bmesh.new()
    a, b = ([bm.verts.new((q.x, q.y, z)) for q in loop] for z in (z0, z1))
    n, k = len(loop), len(P)
    for i in range(n):
        bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    for i in range(k - 1):
        for v in (a, b):
            bm.faces.new((v[i], v[i+1], v[n-2-i], v[n-1-i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = from_bm(name, bm, [m])
    sharp(o, 40)
    return o


def pear(c, rb, a, ra, n=9):
    """Outline in (x, z) of the skin round two circles: the cheek of a block. c, a: heights of their centres."""
    d = abs(a - c)
    k = math.asin((rb - ra)/d) if d > rb - ra else math.pi/2
    up = 1 if a > c else -1
    big = [(rb*math.cos(t), c + up*rb*math.sin(t)) for t in np.linspace(k, -math.pi - k, 2*n)]
    small = [(ra*math.cos(t), a + up*ra*math.sin(t)) for t in np.linspace(math.pi - k, k, n)]
    return big + small


def pulley(name, R, reach, gap, sheaves=1, becket=0.0, cheek=.006, hook=.005, parent=None, metal=False):
    """A block hanging from the origin with its load along +Z. R: groove of the wheel, whose axle is the Y axis.
    reach: origin to axle. gap: between the cheeks, for one wheel. becket: axle to the eye at the far end, if it has one."""
    m, t = ("steel" if metal else "black"), .0018
    w = gap*sheaves + t*(sheaves - 1)
    out, o = pear(reach, R + cheek, 0, hook), []
    if becket:
        far = pear(reach, R + cheek, reach + becket, hook*.8)
        low = [p for p in far if p[1] > reach]
        top = [p for p in out if p[1] <= reach]
        out = sorted(top + low, key=lambda p: math.atan2(p[1] - reach, p[0]))
    for k in range(sheaves + 1):
        y = -w/2 - t + k*(gap + t)
        o.append(solid(name + "Cheek", out, y, y + t, m))
    for k in range(sheaves):
        y = -w/2 + k*(gap + t)
        o.append(cyl(name + "Wheel", (0, y + .0004, reach), (0, y + gap - .0004, reach), R, R, "black" if metal else "steel", 18))
    for z, q in [(0, hook*.55), (reach, R*.32)] + ([(reach + becket, hook*.45)] if becket else []):
        o.append(cyl(name + "Pin", (0, -w/2 - t*1.7, z), (0, w/2 + t*1.7, z), q, q, "steel", 10))
    o = join(o, name)
    o.parent = parent
    return o


def saddle(name, c, along, span, rise, r, m="black"):
    """An eye strap: a hoop standing on two feet, `along` being the line through its feet."""
    c, a, u = Vector(c), Vector(along).normalized()*span/2, Vector((0, 0, rise))
    return tube(name, [c - a, c - a*.92 + u*.7, c - a*.45 + u*1.08, c + a*.45 + u*1.08, c + a*.92 + u*.7, c + a], r, m, 6)


def blade(name, outline, le, chord, rake, T, m="foil"):
    """A board or a rudder blade: one section swept along a raked line, then cut to a convex outline in (x, z).
    le: a point (x, z) on the front edge, chord: measured level, T: thickness."""
    def half(c):
        if c < .32:
            return T/2*math.sqrt(max(0, 1 - (1 - c/.32)**2.2))
        return T/2*(1 - .93*max(0, (c - .5)/.5)**1.6)
    N = 13
    cs = [(1 - math.cos(math.pi*i/N))/2 for i in range(N + 1)]
    loop = [(c, half(c)) for c in cs] + [(c, -half(c)) for c in cs[:0:-1]]
    zs = [z for _, z in outline]
    bm, prev, k = bmesh.new(), None, math.tan(rake)
    for z in np.linspace(min(zs) - .05, max(zs) + .05, 5):
        x0 = le[0] + (z - le[1])*k
        ring = [bm.verts.new((x0 - c*chord, y, z)) for c, y in loop]
        if prev:
            for i in range(len(loop)):
                bm.faces.new((prev[i], prev[(i+1) % len(loop)], ring[(i+1) % len(loop)], ring[i]))
        else:
            bm.faces.new(ring)
        prev = ring
    bm.faces.new(prev[::-1])
    mid = Vector((sum(x for x, _ in outline)/len(outline), 0, sum(zs)/len(zs)))
    for a, b in zip(outline, outline[1:] + outline[:1]):
        a, b = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1]))
        no = Vector(((b - a).z, 0, -(b - a).x)).normalized()
        if no.dot(a - mid) < 0:
            no = -no
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=a, plane_no=no, dist=1e-6, clear_outer=True)
        rim = [e for e in bm.edges if e.is_boundary]
        if rim:
            bmesh.ops.holes_fill(bm, edges=rim, sides=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = from_bm(name, bm, [m])
    sharp(o, 32)
    return o


# ---------------------------------------------------------------- hull
LOA = 4.20
S = [0, .15, .3, .45, .6, .75, .87, .95, 1.0]
beam = hermite(S, [.50, .595, .660, .685, .655, .545, .365, .195, .035])
keel = hermite(S, [-.020, -.075, -.110, -.125, -.115, -.078, -.010, .085, .270])
sheer = hermite(S, [.250, .254, .260, .270, .285, .308, .338, .365, .385])
pexp = hermite(S, [.50, .52, .55, .60, .68, .80, .92, 1.0, 1.0])
X = lambda s: -LOA/2 + LOA*s


def deck_z(s, y):
    b = beam(s)
    return sheer(s) + 0.045 * (1 - min(1, abs(y)/max(b, .01))**2.2) * min(1, b/.4)


def build_hull():
    bm = bmesh.new()
    st = list(np.linspace(0, .8, 45)) + list(1 - .2*(1 - np.linspace(0, 1, 19)[1:])**1.7)
    NB, ND = 16, 26
    rings = []
    for s in st:
        b, k, g, p = beam(s), keel(s), sheer(s), pexp(s)
        ring = []
        for i in range(NB + 1):                       # keel -> starboard gunwale
            a = math.pi/2 * i/NB
            ring.append((X(s), -b*math.sin(a)**p, g - (g-k)*math.cos(a)))
        for i in range(1, ND):                        # across the deck
            y = -b + 2*b*i/ND
            ring.append((X(s), y, deck_z(s, y)))
        for i in range(NB, 0, -1):                    # port gunwale -> keel
            a = math.pi/2 * i/NB
            ring.append((X(s), b*math.sin(a)**p, g - (g-k)*math.cos(a)))
        rings.append([bm.verts.new(v) for v in ring])
    n = len(rings[0])
    for j in range(len(rings) - 1):
        s = (st[j] + st[j+1]) / 2
        for i in range(n):
            f = bm.faces.new((rings[j][i], rings[j][(i+1) % n], rings[j+1][(i+1) % n], rings[j+1][i]))
            c = f.calc_center_median()
            if NB <= i < NB + ND:
                w = abs(c.y)/beam(s)
                side = -1.38 < c.x < 0.02 and .54 < w < .90
                fore = 0.62 < c.x < 1.02 and w < .72
                f.material_index = 3 if (side or fore) else 1
            else:
                f.material_index = 0
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return from_bm("Hull", bm, ["gel", "deck", "stripe", "grip"])


CP_X0, CP_X1, CP_FLOOR = -1.36, -.060, .085           # the cockpit: aft wall, front wall, sole
LEDGE_X, LEDGE_Z, TIP_X = -.044, .230, .505           # the deck runs down in a wedge from the front of the daggerboard slot to the cockpit


def ledge_z(x):
    """Height of the slope between the daggerboard and the cockpit."""
    tip = deck_z((TIP_X + 2.1)/LOA, 0) - .010
    return LEDGE_Z + (tip - LEDGE_Z)*(x - LEDGE_X)/(TIP_X - LEDGE_X)


def side_y(x):
    return .285 + .055*(x - CP_X0)/(.06 - CP_X0)


def build_cockpit_cut(hull):
    """The cockpit and the wedge in front of it, cut in one go. Every point of the outline has its own depth: the sole aft, the slope
    in front, and between them the front wall. The cutter also rounds the edge over, so there is no rim standing up from the deck."""
    A, B, C = (CP_X0, .285), (.06, .340), (TIP_X, .035)
    R, F = .016, .040
    wall = [(LEDGE_X - R*math.sin(t), ledge_z(LEDGE_X) - R*(1 - math.cos(t))) for t in np.linspace(0, math.pi/2, 6)] + \
           [(CP_X1 - .008 - F*(1 - math.cos(t)), CP_FLOOR + F*(1 - math.sin(t))) for t in np.linspace(0, math.pi/2, 6)]
    step = dict((round(x, 6), z) for x, z in wall)
    half = corner(A, (CP_X0, 0), B, .10, 10)
    half += [(x, side_y(x)) for x in np.linspace(half[-1][0] + .1, wall[-1][0] - .05, 10)] + [(x, side_y(x)) for x, _ in wall[::-1]]
    half += corner(B, A, C, .16, 8)
    half += [tuple(Vector(half[-1]).lerp(Vector(C), t)) for t in np.linspace(.08, .88, 9)] + corner(C, B, (TIP_X, 0), .030, 6)
    half = [tuple(p)[:2] for p in half]
    n = len(half)
    mid = [(CP_X0, y) for y in (-.12, -.06, 0, .06, .12)]
    loop = half + [(x, -y) for x, y in half[::-1]] + mid
    N = len(loop)
    P = [Vector((x, y, 0)) for x, y in loop]
    bm = bmesh.new()
    cols = []
    for i, p in enumerate(P):
        d = P[(i + 1) % N] - P[i - 1]
        out = Vector((d.y, -d.x, 0)).normalized()
        if out.dot(p - Vector((-.6, 0, 0))) < 0:
            out = -out
        x = p.x
        zb = step.get(round(x, 6), CP_FLOOR if x < CP_X1 else ledge_z(x))
        top = lambda g: deck_z(min(1, (p.x + out.x*g + 2.1)/LOA), p.y + out.y*g)
        deep = top(0) - zb
        q, f = min(.022, .42*deep), min(F, .42*deep)
        dr = .012*min(1, deep/.2)
        D = top(q)
        prof = [(q, .7)] + [(q - q*math.cos(t), D - q + q*math.sin(t)) for t in np.linspace(math.pi/2, 0, 6)] + \
               [(-dr - f + f*math.cos(t), zb + f - f*math.sin(t)) for t in np.linspace(0, math.pi/2, 6)]
        cols.append([bm.verts.new((p.x + out.x*g, p.y + out.y*g, z)) for g, z in prof])
    for i in range(N):
        a, b = cols[i], cols[(i + 1) % N]
        for k in range(len(a) - 1):
            bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
    bm.faces.new([c[0] for c in cols])
    low = [c[-1] for c in cols]
    port = lambda i: low[2*n - 1 - i]
    bm.faces.new([low[0], low[1], port(1), port(0)] + low[2*n:])
    for i in range(1, n - 1):
        bm.faces.new((low[i], low[i + 1], port(i + 1), port(i)))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cut = from_bm("CockpitCut", bm, ["well"])
    md = hull.modifiers.new("cockpit", "BOOLEAN")
    md.operation, md.object, md.solver = "DIFFERENCE", cut, "EXACT"
    md.material_mode = "TRANSFER"
    apply_mods(hull)
    bpy.data.objects.remove(cut)
    global SURFACE
    SURFACE = BVHTree.FromPolygons([v.co.copy() for v in hull.data.vertices], [tuple(p.vertices) for p in hull.data.polygons])


def top_z(x, y):
    """Height of whatever is on top at that spot: deck, slope or cockpit sole."""
    return SURFACE.ray_cast(Vector((x, y, 1)), Vector((0, 0, -1)))[0].z


def build_edge():
    """The deck rolls over the edge of the boat in one curve, all the way round, and ends in a small lip on the topsides."""
    ss = np.linspace(0, 1, 56)
    side = [(X(s), beam(s)) for s in ss]
    port = corner(side[0], (X(0), 0), side[1], .014, 5) + side[1:-1] + corner(side[-1], side[-2], (X(1), 0), .030, 5)
    port = [tuple(p)[:2] for p in port]
    path = port + [(x, -y) for x, y in port[::-1]] + [(X(0), y) for y in np.linspace(-.44, .44, 15)]
    n = len(path)
    bm, cols = bmesh.new(), []
    for i in range(n):
        p, u, v = Vector((*path[i], 0)), Vector((*path[i - 1], 0)), Vector((*path[(i + 1) % n], 0))
        d = v - u
        out = Vector((d.y, -d.x, 0)).normalized()
        if out.dot(p) < 0 and abs(p.x) < 2.05 or p.x < -2.05 and out.dot(Vector((-.3, p.y, 0))) < 0 or p.x > 2.05 and out.dot(Vector((.3, p.y, 0))) < 0:
            out = -out
        bend = (p - u).angle(v - p, 0)/max(1e-6, d.length/2)
        W = min(.055, .5*beam(min(1, max(0, (p.x + 2.1)/LOA))) if p.x > 0 else .055, .9/max(bend, 1e-3) if bend > 8 else 1)
        W = max(W, .0142)
        e = .012*min(1, max(0, (p.x - 1.85)/.25))
        z0 = deck_z(min(1, max(0, (p.x + 2.1)/LOA)), p.y)
        on = lambda g: deck_z(min(1, max(0, (p.x + out.x*g + 2.1)/LOA)), p.y + out.y*g)
        prof = [(-W, on(-W) - .002)] + [(-W + (W - .014)*t, on(-W + (W - .014)*t) + .0012) for t in (.10, .4, .7, .97)] + \
               [(-.014 + .020*math.cos(t) + e*math.cos(t), z0 - .017 + .020*math.sin(t)) for t in np.radians([76, 60, 44, 28, 13, 0])] + \
               [(.006 + e, z0 - .034), (.0045 + e, z0 - .040), (.000 + e, z0 - .043), (-.012, z0 - .044)]
        cols.append([bm.verts.new((p.x + out.x*g, p.y + out.y*g, z)) for g, z in prof])
    for i in range(n):
        a, b = cols[i], cols[(i + 1) % n]
        for k in range(len(a) - 1):
            bm.faces.new((a[k], b[k], b[k + 1], a[k + 1]))
    f = list(bm.faces)
    bm.normal_update()
    up = sum(q.normal.z*q.calc_area() for q in f)
    if up < 0:
        bmesh.ops.reverse_faces(bm, faces=f)
    return from_bm("DeckEdge", bm, ["gel"])


def grab_rails():
    """A grey plastic strip with slanted ends under the edge of the deck on each side of the cockpit, held by five screws."""
    o = []
    x0, x1, T, H = -1.05, -.15, .021, .030
    for k in (-1, 1):
        pt = lambda x, t, h: (x, k*(side_y(x) + .003 - t), deck_z((x + 2.1)/LOA, side_y(x)) - .050 + h)
        bm = bmesh.new()
        rows = []
        for j, x in enumerate(np.linspace(x0, x1, 10)):
            cut = .022 if j == 0 else -.022 if j == 9 else 0
            rows.append([bm.verts.new(pt(x + cut*(1 - h/H), t, h)) for t, h in ((-.004, 0), (T*.70, 0), (T, H*.28), (T, H), (-.004, H))])
        for a, b in zip(rows, rows[1:]):
            for i in range(5):
                bm.faces.new((a[i], a[(i + 1) % 5], b[(i + 1) % 5], b[i]))
        bm.faces.new(rows[0])
        bm.faces.new(rows[-1][::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        long = [e for e in bm.edges if not e.is_boundary and e.calc_face_angle(0) > .4]
        bmesh.ops.bevel(bm, geom=long, offset=.003, segments=2, affect="EDGES", profile=.5)
        g = from_bm("GrabRail", bm, ["rail"])
        sharp(g, 40)
        o.append(g)
        for x in np.linspace(x0 + .055, x1 - .055, 5):
            a, b = pt(x, T - .001, H*.62), pt(x, T + .0016, H*.62)
            o.append(cyl("RailScrew", a, b, .0052, .0044, "steel", 12))
    return o


def build_vane(root):
    """Wind vane as sold for this boat: a clamp round the lower mast, two steel rods forward, and a balanced arrow on a pin between them.
    Origins: the clamp in the middle of the mast, the arrow on its pin, pointing along +X."""
    X1, Z = VANE_X, .030
    o = []
    ring = [(.0390*math.cos(t), .0390*math.sin(t)) for t in np.linspace(math.radians(150), math.radians(-150), 25)]
    o.append(ribbon("VaneClamp", ring, -.030, .030, .013, "black"))
    o.append(box("VaneClampNose", (.053, 0, 0), (.026, .034, .076), "black", .005))
    loop = [(.060, 0, Z), (X1 - .02, 0, Z), (X1 - .005, 0, Z - .002), (X1, 0, Z - .010), (X1, 0, 0), (X1, 0, -Z + .010), (X1 - .005, 0, -Z + .002), (X1 - .02, 0, -Z), (.060, 0, -Z)]
    o.append(tube("VaneRod", loop, .0023, "steel", 6))
    o.append(box("VaneBridge", (.150, 0, 0), (.008, .009, 2*Z + .010), "black", .002))
    m = join(o, "VaneMount")
    m.location = (1.12, 0, .02 + VANE_Z)
    m.parent = root
    v = [cyl("VaneHub", (0, 0, -.015), (0, 0, .015), .0055, .0055, "vane", 12),
         solid("VaneTail", [(-.004, -.010), (-.004, .010), (-.118, .024), (-.132, -.022)], -.0011, .0011, "vane"),
         cyl("VaneShaft", (0, 0, 0), (.120, 0, 0), .0030, .0026, "vane", 8),
         cyl("VaneHead", (.112, 0, 0), (.168, 0, 0), .0110, .0006, "vane", 12)]
    a = join(v, "Vane")
    a.location = (1.12 + X1, 0, .02 + VANE_Z)
    a.parent = root


VANE_X, VANE_Z = .300, .850                           # the pin of the wind vane: in front of the mast, and up the mast from its foot


def build_stripe(side):
    """A clean ribbon sitting 1.5 mm proud of the topsides, a fixed drop below the sheer."""
    bm = bmesh.new()
    rows = []
    for s in np.linspace(.004, .975, 90):
        b, k, g, p = beam(s), keel(s), sheer(s), pexp(s)
        w = .034*min(1, (1 - s)/.25 + .25)
        row = []
        for d in np.linspace(.048, .048 + w, 4):
            a = math.acos(min(1, d*0 + (d/(g - k))))
            row.append(bm.verts.new((X(s), side*(b*math.sin(a)**p + .0022), g - d)))
        rows.append(row)
    for a, c in zip(rows, rows[1:]):
        for i in range(3):
            f = (a[i], a[i+1], c[i+1], c[i])
            bm.faces.new(f if side < 0 else f[::-1])
    return from_bm("StripeRibbon", bm, ["stripe"])


# ---------------------------------------------------------------- foils and fittings, from the measurement diagrams
BOARD_RAKE = math.atan(135/341)                       # 21.6 deg: the bottom is level when the board is right down
RUDDER_RAKE = math.atan(66/203)                       # 18 deg
SLOT_X, SLOT_Z = .275, deck_z(.565, 0)                # middle of the slot, at the deck
BOARD_CHORD, BOARD_T = .341/math.cos(BOARD_RAKE), .033
TILLER_Z, HEAD = .335, (-.103, .216)                  # head: where the blade pivots, from the pintles and the waterline


def stadium(L, W, n=8):
    """Outline in (x, y) of a slot with round ends."""
    r = W/2
    return [(L/2 - r + r*math.cos(t), r*math.sin(t)) for t in np.linspace(-math.pi/2, math.pi/2, n)] + \
           [(-L/2 + r + r*math.cos(t), r*math.sin(t)) for t in np.linspace(math.pi/2, 3*math.pi/2, n)]


def cut_trunk(hull):
    """The daggerboard case: a raked slot right through the boat, just big enough for the board."""
    bm = bmesh.new()
    a, b = ([bm.verts.new((SLOT_X + (z - SLOT_Z)*math.tan(BOARD_RAKE) + x, y, z)) for x, y in stadium(BOARD_CHORD + .012, BOARD_T + .009)] for z in (-.4, .7))
    n = len(a)
    for i in range(n):
        bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    bm.faces.new(a[::-1])
    bm.faces.new(b)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cut = from_bm("TrunkCut", bm, ["trunk"])
    md = hull.modifiers.new("trunk", "BOOLEAN")
    md.operation, md.object, md.solver = "DIFFERENCE", cut, "EXACT"
    md.material_mode = "TRANSFER"
    apply_mods(hull)
    bpy.data.objects.remove(cut)


def clam(name, c, L):
    """A clam cleat along X: a base with two walls that lean together over the rope."""
    x, y, z = c
    o = [box(name, (x, y, z + .003), (L, .020, .006), "black", .002)]
    for k in (-1, 1):
        o.append(solid(name + "Wall", [(x - L*.42, z + .004), (x + L*.42, z + .004), (x + L*.30, z + .017), (x - L*.18, z + .019)], y + k*.0045 - .002, y + k*.0045 + .002, "black"))
    return o


def deck_fittings():
    o = []
    # moulded lip round the daggerboard slot, and the brake that rubs on the back of the board
    ring = [(SLOT_X + x, y) for x, y in stadium(BOARD_CHORD + .026, BOARD_T + .022)]
    o.append(tube("SlotLip", [(x, y, top_z(x, y) - .0010) for x, y in ring + ring[:1]], .0055, "deck", 6))
    bx = SLOT_X - BOARD_CHORD/2 - .025
    o.append(box("Brake", (bx, 0, top_z(bx, 0) + .005), (.020, .046, .012), "black", .003))
    # mast step collar
    zc = deck_z((1.12 + 2.1)/LOA, 0)
    o.append(cyl("MastCollar", (1.12, 0, zc - .01), (1.12, 0, zc + .010), .050, .042, "black", 28))
    # deck block base behind the mast: a steel plate with two small blocks, port for the cunningham, starboard for the outhaul
    x = 1.0
    z = deck_z((x + 2.1)/LOA, 0)
    o.append(box("BlockBase", (x + .004, 0, z + .001), (.046, .082, .004), "steel", .0015))
    for y in (-.024, .024):
        o.append(saddle("BaseLoop", (x + .0140, y, z + .001), (0, 1, 0), .018, .0072, .0016, "steel"))
        for k in (-1, 1):
            o.append(solid("DeckBlockCheek", [(x + (px - pz)*.7071, z + .0225 + (px + pz)*.7071) for px, pz in pear(0, .0099, -.0192, .0045)], y + k*.0040 - .0008, y + k*.0040 + .0008, "steel"))
        o.append(cyl("DeckBlockWheel", (x, y - .0030, z + .0225), (x, y + .0030, z + .0225), .0080, .0080, "black", 16))
        o.append(cyl("DeckBlockPin", (x, y - .0062, z + .0225), (x, y + .0062, z + .0225), .0028, .0028, "steel", 8))
    print("DECKBLOCK", x, z + .0225)
    # cam cleats on their base in front of the board
    x = .665
    z = deck_z((x + 2.1)/LOA, 0)
    o.append(solid("CleatBase", [(x - .045, z - .004), (x + .040, z - .004), (x + .036, z + .008), (x - .036, z + .014)], -.043, .043, "black"))
    for y in (-.024, .024):
        for k in (-1, 1):
            o.append(cyl("Cam", (x - .006, y + k*.0105, z + .010), (x - .006, y + k*.0105, z + .029), .0082, .0072, "black", 12))
            o.append(cyl("CamPin", (x - .006, y + k*.0105, z + .028), (x - .006, y + k*.0105, z + .0315), .0035, .0035, "steel", 8))
        o.append(tube("CamGuide", [(x + .026, y - .012, z + .004), (x + .028, y - .011, z + .026), (x + .028, y, z + .033), (x + .028, y + .011, z + .026), (x + .026, y + .012, z + .004)], .0016, "steel", 4))
    print("CLEAT", x, z + .021)
    # mainsheet block: its eye strap on the edge of the slope, over the end of the hiking strap, and the spring that holds it up
    x = -.028
    z = top_z(x, 0) + .0125
    o.append(box("SheetPlate", (x, 0, z + .001), (.022, .058, .004), "steel", .001))
    o.append(saddle("SheetEye", (x, 0, z + .001), (0, 1, 0), .026, .016, .0024, "steel"))
    o.append(tube("Spring", [(x + .0105*math.cos(t), .0105*math.sin(t), z + .004 + .016*t/(8*math.pi)) for t in np.linspace(0, 8*math.pi, 56)], .0011, "steel", 4, smooth=False))
    print("TAILS", [[q[0], round(top_z(*q) + .003, 4), q[1]] for q in [(.600, .030), (.555, .046), (.515, .062), (.475, .076), (.440, .083), (.400, .088), (.350, .096), (.300, .112), (.262, .138), (.268, .168), (.305, .170), (.338, .140), (.340, .110)]])
    print("SHEETEYE", x, z + .017)
    # traveller: a black eye on each quarter, and a clam cleat behind the cockpit. The line runs aft from the cleat, splits
    # at a bowline, goes to both eyes and straight across between them; that last part is drawn by the game, over the tiller
    # (as on the real boat the eyes are right under the block on the end of the boom)
    tx, ty = -1.70, .475
    dz = lambda x, y: deck_z((x + 2.1)/LOA, y)
    for k in (-1, 1):
        o.append(saddle("TravellerEye", (tx, k*ty, dz(tx, ty) - .001), (0, 1, 0), .034, .018, .0050))
    cx = -1.425
    o += clam("TravellerCleat", (cx, 0, dz(cx, 0) - .001), .068)
    knot = (-1.545, 0, dz(-1.545, 0) + .006)
    for k in (-1, 1):
        leg = [(tx + .006, k*ty, dz(tx, ty) + .009)] + [(tx + (knot[0] - tx)*t, k*ty*(1 - t), dz(tx + (knot[0] - tx)*t, ty*(1 - t)) + .0045) for t in (.05, .2, .4, .6, .8)] + [knot]
        o.append(tube("TravellerLeg", leg, .0025, "rope", 4))
    tail = [knot, (-1.50, 0, dz(-1.50, 0) + .0075), (cx - .03, 0, dz(cx, 0) + .010), (cx + .03, 0, dz(cx, 0) + .010), (cx + .045, .012, dz(cx, 0) + .006), (cx + .030, .045, dz(cx, .05) + .0035), (cx - .010, .085, dz(cx, .09) + .0035)]
    o.append(tube("TravellerTail", tail, .0025, "rope", 4))
    lx, ly = cx - .045, .120
    o.append(tube("TravellerLoop", [(lx + .038*math.cos(t) + .0, ly + .036*math.sin(t), dz(lx, ly) + .0035) for t in np.linspace(-.6, 2*math.pi - .6, 14)], .0025, "rope", 4))
    for q in (knot, (cx - .012, .088, dz(cx, .09) + .005)):
        o.append(tube("TravellerKnot", [(q[0] - .008, q[1] - .003, q[2]), (q[0], q[1] + .003, q[2] + .002), (q[0] + .008, q[1] - .002, q[2])], .0052, "rope", 4))
    print("TRAVEYE", tx, ty, dz(tx, ty) + .009)
    # bow eye
    x = 1.81
    z = deck_z((x + 2.1)/LOA, 0)
    o.append(box("BowPlate", (x, 0, z), (.050, .026, .005), "black", .0015))
    o.append(saddle("BowEye", (x, 0, z), (1, 0, 0), .030, .022, .0050))
    # gudgeons: two plastic brackets on the transom, each a ring for a rudder pin, and the spring clip that keeps the rudder on
    for z in PINTLES:
        o.append(box("Gudgeon", (-2.1025, 0, z - .028), (.008, .040, .058), "black", .002))
        o.append(box("GudgeonArm", (-2.122, 0, z - .0225), (.038, .017, .017), "black", .003))
        o.append(cyl("GudgeonRing", (PIN_X, 0, z - .031), (PIN_X, 0, z - .014), .0115, .0115, "black", 16))
        for q in (z - .008, z - .048):
            o.append(cyl("GudgeonScrew", (-2.105, .0135, q), (-2.1075, .0135, q), .0035, .0035, "steel", 8))
            o.append(cyl("GudgeonScrew", (-2.105, -.0135, q), (-2.1075, -.0135, q), .0035, .0035, "steel", 8))
    z = PINTLES[1] + .0125
    o.append(ribbon("RudderClip", [(-2.1012, .085), (-2.1012, .044), (-2.110, .034), (PIN_X + .004, .004), (PIN_X - .003, -.003)], z, z + .013, .0016, "steel"))
    for y in (.054, .074):
        o.append(cyl("ClipScrew", (-2.101, y, z + .0065), (-2.1040, y, z + .0065), .0036, .0036, "steel", 8))
    return o


PIN_X, PINTLES = -2.145, (.258, .138)                 # the axis the rudder turns on, and the heights of its two straps


def corner(p, a, b, r, n=4):
    """Rounds the corner p between a and b."""
    p, a, b = Vector(p), Vector(a), Vector(b)
    u, v = (a - p).normalized(), (b - p).normalized()
    half = math.acos(max(-1, min(1, u.dot(v))))/2
    c = p + (u + v).normalized()*r/math.sin(half)
    s, e = p + u*r/math.tan(half) - c, p + v*r/math.tan(half) - c
    t0, t1 = math.atan2(s.y, s.x), math.atan2(e.y, e.x)
    d = (t1 - t0 + math.pi) % (2*math.pi) - math.pi
    return [tuple(c + Vector((math.cos(t0 + d*i/n), math.sin(t0 + d*i/n)))*r) for i in range(n + 1)]


def build_board(root):
    """341 mm across, 33 thick, 680 of its back edge below the keel. The top slopes, so the front corner stands highest.
    This hull is deeper than the real one at the case, so the part of the board hidden inside it is longer."""
    k, w = math.tan(BOARD_RAKE), BOARD_CHORD
    front = lambda z: SLOT_X + w/2 + (z - SLOT_Z)*k
    keelz = keel((front(-.12) - w + 2.1)/LOA)
    low = keelz - .680*math.cos(BOARD_RAKE)
    back, high = SLOT_Z + .050, SLOT_Z + .128
    tf = (front(high) - .092, high)
    out = [(front(low) - w, low)] + corner((front(low), low), (front(low) - w, low), (front(0), 0), .060) + \
        corner((front(high), high), (front(0), 0), tf, .010, 3) + [tf] + corner((front(back) - w, back), tf, (front(0) - w, 0), .012, 3)
    o = [blade("Daggerboard", out, (front(0), 0), w, BOARD_RAKE, BOARD_T)]
    x = front(back) - w + .046
    z = top_z(x, 0) + .0045 + .0125
    o.append(cyl("BoardStop", (x, -.034, z), (x, .034, z), .0125, .0125, "black", 18))
    hx, hz = front(high) - .030, high - .026
    o.append(cyl("BoardHole", (hx, -.0145, hz), (hx, .0145, hz), .0060, .0060, "black", 14))
    d = join(o, "Daggerboard")
    print("BOARD low", low, "keel", keelz, "hole", hx, hz, "top front", front(high), high, "slot", SLOT_X, SLOT_Z)
    d.parent = root


def build_rudder(root):
    """Blade 203 mm across, 20 thick, tip 635 from the pivot; it turns up between two aluminium cheeks, which also hold the tiller."""
    px, pz = HEAD
    q = lambda x, z: (px + x, pz + z)
    w, k = .203/math.cos(RUDDER_RAKE), math.tan(RUDDER_RAKE)
    front = lambda z: .080 + (z + .091)*k
    low = -.565
    out = [(front(low) - w, low)] + corner((front(low), low), (front(low) - w, low), (.080, -.091), .060) + [(.080, -.091)] + \
        corner((.080, .071), (.080, -.091), (-.005, .071), .030) + [(-.005, .071), (front(-.064) - w, -.064)]
    o = [blade("Rudder", [q(*p) for p in out], q(.080, -.091), w, RUDDER_RAKE, .020)]
    # cheeks: close against the blade below, a little wider where the tiller goes in, closed over the top
    top = TILLER_Z + .0155 - pz
    rim = [(.089, -.091), (.089, top), (-.022, top)] + [(.025 - .086*math.cos(t), -.010 - .081*math.sin(t)) for t in np.linspace(.06, math.pi/2, 14)]
    wide = lambda z: .0040*min(1, max(0, (z - (pz + .076))/.012))
    for side in (-1, 1):
        o.append(solid("Cheek", [q(*p) for p in rim], side*.0106, side*.0131, "alu", (lambda z, side=side: side*wide(z), (pz + .076, pz + .088))))
    o.append(box("HeadTop", (px + .0335, 0, pz + top), (.111, .0342, .0025), "alu", .0008))
    # pivot bolt
    o.append(cyl("Pivot", (px, -.0185, pz), (px, .0185, pz), .0050, .0050, "steel", 12))
    for y in (-1, 1):
        o.append(cyl("PivotWasher", (px, y*.0131, pz), (px, y*.0150, pz), .0105, .0105, "steel", 16))
    # pintles: a steel strap round each side of the head, meeting on the pin that drops into the gudgeon
    for z in PINTLES:
        y = .0141 + wide(z)
        for side in (-1, 1):
            o.append(ribbon("PintleStrap", [(-.088, side*y), (-.018, side*y), (-.007, side*.0072), (.0050, side*.0062)], z - .0105, z + .0105, .0020, "steel"))
            for x in (-.044, -.074):
                o.append(cyl("Rivet", (x, side*y, z), (x, side*(y + .0025), z), .0038, .0030, "steel", 8))
        o.append(cyl("PintleBarrel", (0, 0, z - .0105), (0, 0, z + .0105), .0072, .0072, "steel", 14))
        o.append(cyl("Pintle", (0, 0, z - .042), (0, 0, z + .0112), .0042, .0042, "steel", 12))
    # tiller, right through the head, and the pin that keeps it there
    o.append(box("Tiller", (.446, 0, TILLER_Z), (1.108, .026, .026), "carbon", .005))
    o.append(cyl("TillerCap", (.996, 0, TILLER_Z), (1.003, 0, TILLER_Z), .0125, .011, "black", 14))
    o.append(cyl("TillerPin", (px + .045, 0, TILLER_Z - .010), (px + .045, 0, TILLER_Z + .024), .0028, .0028, "steel", 8))
    o.append(tube("TillerRing", [(px + .045 + .007*math.cos(t), .007*math.sin(t), TILLER_Z + .0235) for t in np.linspace(0, 2*math.pi, 10)], .0011, "steel", 4))
    o.append(cyl("Universal", (.985, 0, TILLER_Z + .012), (.985, 0, TILLER_Z + .043), .0085, .0070, "black", 12))
    # rudder downhaul: from the blade, out of the front of the head under the tiller, to a cleat on the tiller's side
    cz, cy, cx = TILLER_Z - .001, -.0245, .730
    o.append(box("DownhaulCleatFoot", (cx, -.0165, cz), (.026, .009, .011), "black", .002))
    o.append(tube("DownhaulCleat", [(cx - .036, cy + .001, cz + .003), (cx - .018, cy, cz), (cx + .018, cy, cz), (cx + .036, cy + .001, cz + .003)], .0042, "black", 6))
    r = .0022
    o.append(tube("Downhaul", [(px + .060, 0, pz + .060), (-.020, 0, TILLER_Z - .0215), (.010, -.003, TILLER_Z - .0165), (.060, -.0135, TILLER_Z - .0140), (.120, -.0160, TILLER_Z - .008), (cx - .06, -.0165, cz - .004),
                               (cx - .024, cy + .006, cz - .0062), (cx + .022, cy - .0052, cz - .0055), (cx + .032, cy, cz + .0075), (cx - .022, cy - .0060, cz + .0050), (cx - .032, cy, cz - .0068), (cx + .024, cy - .0066, cz - .0040), (cx + .030, cy + .001, cz + .0080), (cx, cy - .0070, cz + .0045)], r, "rope", 4))
    rud = join(o, "Rudder")
    rud.location = (PIN_X, 0, 0)
    rud.parent = root


def build_blocks(root):
    """Blocks that move. The game copies them, hangs them from their fittings and turns them to the pull of the rope."""
    pulley("BlockMain", .0135, .031, .0088, parent=root)
    pulley("BlockBecket", .0135, .031, .0088, becket=.030, parent=root)
    pulley("BlockSmall", .0085, .030, .0070, cheek=.0065, parent=root)
    pulley("Ratchet", .0245, .044, .0100, cheek=.0065, hook=.008, parent=root)
    pulley("BlockMicro", .0075, .017, .0060, cheek=.0045, hook=.0042, parent=root, metal=True)
    pulley("BlockMicroBecket", .0075, .017, .0060, becket=.018, cheek=.0045, hook=.0042, parent=root, metal=True)
    pulley("BlockDouble", .0075, .017, .0060, sheaves=2, becket=.018, cheek=.0045, hook=.0042, parent=root, metal=True)
    # lower vang fitting: two steel plates on the mast tang. +Z towards the boom, +X down and aft, where its cam cleat sits
    side = [(-.007, -.008), (.006, -.008), (.024, .016), (.052, .028), (.052, .048), (.032, .054), (.036, .090), (.029, .100), (.017, .098), (.006, .064), (-.012, .060), (-.021, .040), (-.021, .010)]
    o = [solid("VangPlate", side, y - .0009, y + .0009, "steel") for y in (-.0100, .0100)]
    for x, z, y0, y1, rr in [(-.004, .044, .0010, .0085, .0080), (-.004, .044, -.0085, -.0010, .0080), (.024, .086, -.0045, .0045, .0085), (-.008, .017, -.0045, .0045, .0070)]:
        o.append(cyl("VangWheel", (x, y0, z), (x, y1, z), rr, rr, "black", 16))
        o.append(cyl("VangPin", (x, -.0120, z), (x, .0120, z), .0028, .0028, "steel", 8))
    o.append(cyl("VangTangPin", (0, -.0150, 0), (0, .0150, 0), .0032, .0032, "steel", 10))
    o.append(box("VangCamBase", (.050, 0, .037), (.026, .034, .007), "black", .002))
    for y in (-.0085, .0085):
        o.append(cyl("VangCam", (.044, y, .040), (.044, y, .056), .0070, .0062, "black", 12))
        o.append(cyl("VangCamPin", (.044, y, .056), (.044, y, .058), .003, .003, "steel", 8))
    v = join(o, "VangFitting")
    v.parent = root


def build_boat():
    root = link(bpy.data.objects.new("Boat", None))
    hull = build_hull()
    build_cockpit_cut(hull)
    cut_trunk(hull)
    sharp(hull, 32)
    parts = [hull]
    parts += [build_stripe(-1), build_stripe(1)]
    parts.append(build_edge())
    parts += grab_rails()
    # moulded cockpit sole grip, bailer, hiking strap
    parts.append(box("Sole", (-.70, 0, CP_FLOOR + .002), (1.02, .40, .006), "grip", .002))
    parts.append(box("Bailer", (-1.17, 0, CP_FLOOR + .008), (.10, .06, .014), "steel", .005))
    lz = ledge_z(LEDGE_X)
    strap = [(-1.29, 0, .192), (-1.18, 0, .183), (-.9, 0, .185), (-.55, 0, .185), (-.24, 0, .189), (-.13, 0, .206), (-.080, 0, lz - .006), (-.058, 0, lz + .0065), (-.040, 0, lz + .0075), (-.006, 0, ledge_z(-.006) + .0070)]
    o = tube("Strap", strap, .025, "webbing", 6)
    for v in o.data.vertices:                         # flat webbing: squeezed towards its middle line
        c = float(np.interp(v.co.x, [p[0] for p in strap], [p[2] for p in strap]))
        v.co.z = c + (v.co.z - c)*.24
    parts.append(o)
    # its two eyes on the aft wall of the cockpit, and the line that holds it up
    for y in (-.022, .022):
        parts.append(tube("StrapEye", [(-1.375, y, .212), (-1.348, y, .212), (-1.348, y, .196), (-1.375, y, .196)], .0025, "steel", 4))
    parts.append(tube("StrapLine", [(-1.35, .022, .204), (-1.285, .012, .197), (-1.285, -.012, .197), (-1.35, -.022, .204)], .0028, "rope", 4))
    parts += deck_fittings()
    boat = join(parts, "HullMesh")
    boat.parent = root

    build_board(root)
    build_rudder(root)
    build_blocks(root)
    build_vane(root)

    # tiller extension: origin at the universal joint, pointing along +X
    e = [cyl("TillerExt", (0, 0, 0), (1.18, 0, 0), .0105, .0105, "carbon", 14),
         cyl("ExtGrip", (.62, 0, 0), (1.20, 0, 0), .0145, .0145, "black", 14)]
    ext = join(e, "TillerExt")
    ext.location = (-1.16, 0, TILLER_Z + .043)
    ext.parent = root

    # ---- spars. The mast is ringed finely because the game bends it.
    m1 = cyl("Mast", (0, 0, 0), (0, 0, 2.90), .0318, .0318, "alu", 20, 24)
    m2 = cyl("MastTop", (0, 0, 2.86), (0, 0, 6.12), .0254, .0215, "alu", 20, 30)
    col = cyl("MastJoint", (0, 0, 2.82), (0, 0, 2.90), .034, .034, "black", 20)
    cap = cyl("MastCap", (0, 0, 6.10), (0, 0, 6.14), .025, .022, "black", 20)
    # gooseneck and vang tang, riveted to the back of the mast: 945 and 445 mm above its foot
    g = [box("GooseneckPlate", (-.0325, 0, .945), (.004, .028, .062), "steel", .001),
         box("VangTang", (-.0325, 0, .445), (.004, .024, .058), "steel", .001)]
    for z in (.945 - .016, .945 + .016):
        g.append(box("GooseneckLug", (-.047, 0, z), (.030, .024, .003), "steel", .001))
    g.append(cyl("GooseneckPin", (-.055, 0, .945 - .021), (-.055, 0, .945 + .022), .0035, .0035, "steel", 10))
    for y in (-.0085, .0085):
        g.append(solid("TangLug", [(-.032, .430), (-.032, .460), (-.050, .456), (-.057, .445), (-.050, .434)], y - .0013, y + .0013, "steel"))
    g.append(cyl("TangPin", (-.048, -.014, .445), (-.048, .014, .445), .0032, .0032, "steel", 10))
    # two lashings round the mast hold small blocks: under the tang for the cunningham, over the gooseneck for the outhaul
    for z in (.392, .966):
        g.append(tube("Lashing", [(.0342*math.cos(t), .0342*math.sin(t), z) for t in np.linspace(0, 2*math.pi, 25)], .0024, "black", 4))
    mast = join([m1, m2, col, cap] + g, "Mast")
    mast.location = (1.12, 0, .02)
    mast.parent = root

    # the boom turns with the mast, so its origin is the middle of the mast. The tube starts 40 mm behind it and is 2740 long
    F, E = -.072, -.072 - 2.740
    up = .0285
    b = [cyl("Boom", (F, 0, 0), (E, 0, 0), .0285, .0285, "alu", 20, 24),
         cyl("BoomFront", (F + .004, 0, 0), (F - .01, 0, 0), .0285, .0292, "black", 20),
         cyl("BoomEnd", (E + .012, 0, 0), (E - .003, 0, 0), .0292, .0275, "black", 20),
         box("GooseneckSwivel", (-.057, 0, 0), (.018, .013, .026), "steel", .003),
         cyl("GooseneckBolt", (-.060, 0, 0), (F - .002, 0, 0), .0055, .0055, "steel", 10),
         box("VangSlot", (F - .482 + .035, 0, -up - .001), (.070, .026, .005), "steel", .0015)]
    # underneath, from the aft end: end block 71 mm, eye strap for the sheet 1047, forward block 1653
    for d in (.071, 1.653):
        b.append(box("BlockPlate", (E + d, 0, -up), (.042, .016, .003), "steel", .001))
        b.append(tube("BlockEye", [(E + d - .010, 0, -up + .002), (E + d - .009, 0, -up - .008), (E + d, 0, -up - .012), (E + d + .009, 0, -up - .008), (E + d + .010, 0, -up + .002)], .0022, "steel", 4))
    b.append(tube("SheetStrap", [(E + 1.047, -.021, -.016), (E + 1.047, -.019, -up - .010), (E + 1.047, -.009, -up - .019), (E + 1.047, .009, -up - .019), (E + 1.047, .019, -up - .010), (E + 1.047, .021, -.016)], .0024, "steel", 4))
    # on top: outhaul fairlead at the very end, clam cleat with its aft edge 1186 mm from it
    b.append(saddle("OuthaulFairlead", (E + .0165, 0, up - .002), (1, 0, 0), .024, .014, .0036))
    b += clam("OuthaulCleat", (E + 1.186 + .034, 0, up - .002), .066)
    boom = join(b, "Boom")
    boom.location = (1.12 - .052*.945, 0, .02 + .945)
    boom.parent = root
    return root


def volume(name, vols, voxel, smooth_it, ratio, mats):
    """Union of ellipsoids and tapered capsules, voxel-remeshed into one skin."""
    bm = bmesh.new()

    def ell(c, r, rot=None):
        t = Matrix.Translation(c) @ (rot.to_4x4() if rot else Matrix()) @ Matrix.Diagonal((*r, 1))
        bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=1, matrix=t)
    for v in vols:
        if v[0] == "e":
            ell(v[1], v[2])
        else:
            a, b, r1, r2 = Vector(v[1]), Vector(v[2]), v[3], v[4]
            n = max(2, int((b - a).length/(min(r1, r2)*.45)))
            for i in range(n + 1):
                t = i/n
                r = r1 + (r2 - r1)*t + (v[5]*math.sin(math.pi*t) if len(v) > 5 else 0)
                ell(a.lerp(b, t), (r, r, r))
    o = from_bm(name, bm, mats)
    md = o.modifiers.new("r", "REMESH")
    md.mode, md.voxel_size, md.use_smooth_shade = "VOXEL", voxel, True
    sm = o.modifiers.new("s", "SMOOTH")
    sm.factor, sm.iterations = .5, smooth_it
    de = o.modifiers.new("d", "DECIMATE")
    de.ratio = ratio
    apply_mods(o)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


# ---------------------------------------------------------------- course and scenery
def lathe(name, prof, mats, seg=36, midx=None):
    bm = bmesh.new()
    rs = [[bm.verts.new((r*math.cos(2*math.pi*k/seg), r*math.sin(2*math.pi*k/seg), z)) for k in range(seg)] for r, z in prof]
    for j, (a, b) in enumerate(zip(rs, rs[1:])):
        for k in range(seg):
            f = bm.faces.new((a[k], a[(k+1) % seg], b[(k+1) % seg], b[k]))
            if midx:
                f.material_index = midx(prof[j][1]*.5 + prof[j+1][1]*.5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = from_bm(name, bm, mats)
    sharp(o, 38)
    return o


def build_world():
    prof = [(.001, -.35), (.50, -.35), (.60, -.30), (.645, -.18)]
    for i in range(1, 14):
        z = -.18 + 1.62*i/14
        prof.append((.645 + .012*math.sin(i*1.35), z))
    prof += [(.60, 1.52), (.48, 1.59), (.2, 1.61), (.001, 1.61)]
    mk = lathe("MarkBody", prof, ["buoy", "buoyband"], 40, lambda z: 1 if .72 < z < 1.02 else 0)
    hs = [tube("MarkLoop", [(.10*math.cos(a), .10*math.sin(a), 1.60 + .06*abs(math.sin(a))) for a in np.linspace(0, math.pi, 9)], .012, "webbing", 6)]
    join([mk] + hs, "Mark")

    # committee launch, 7.5 m
    L = 7.5
    b = hermite([0, .3, .6, .85, 1], [1.08, 1.2, 1.12, .62, .05])
    k = hermite([0, .3, .6, .85, 1], [-.32, -.36, -.34, -.10, .75])
    g = hermite([0, .3, .6, .85, 1], [.70, .72, .84, 1.06, 1.25])
    bm = bmesh.new()
    rings = []
    ss = list(np.linspace(0, 1, 30))
    for s in ss:
        rr = []
        for y0, z0 in [(0, 0), (.55, .16), (.86, .34), (.93, .55), (1.0, .92), (1.0, 1.0), (.93, 1.0), (.92, .80), (0, .80)]:
            rr.append((y0, z0))
        ring = [(-L/2 + L*s, -y*b(s), k(s) + (g(s) - k(s))*z) for y, z in rr] + [(-L/2 + L*s, y*b(s), k(s) + (g(s) - k(s))*z) for y, z in rr[-2:0:-1]]
        rings.append([bm.verts.new(p) for p in ring])
    n = len(rings[0])
    for a, d in zip(rings, rings[1:]):
        for i in range(n):
            f = bm.faces.new((a[i], a[(i+1) % n], d[(i+1) % n], d[i]))
            f.material_index = {3: 1, 12: 1, 4: 1, 11: 1, 7: 2, 8: 2}.get(i, 0)
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    hull = from_bm("LaunchHull", bm, ["launch", "white", "teak"])
    sharp(hull, 28)
    ps = [hull,
          box("Cabin", (.75, 0, 1.12), (2.0, 1.50, .95), "white", .09),
          box("Windows", (.78, 0, 1.33), (2.03, 1.53, .36), "glass", .03),
          box("Post1", (.10, 0, 1.33), (.10, 1.55, .38), "white", .01), box("Post2", (1.0, 0, 1.33), (.10, 1.55, .38), "white", .01),
          box("Roof", (.65, 0, 1.64), (2.4, 1.70, .07), "white", .03),
          box("Bench", (-2.4, 0, .75), (.5, 1.5, .4), "teak", .03),
          cyl("SignalMast", (-.2, 0, 1.6), (-.2, 0, 4.6), .035, .022, "alu", 12),
          cyl("Yard", (-.2, -.7, 3.7), (-.2, .7, 3.7), .015, .015, "alu", 10)]
    ps.append(tube("RailP", [(3.2, .25, 1.75), (2.4, .75, 1.60), (1.9, .92, 1.5)], .014, "steel", 6))
    ps.append(tube("RailS", [(3.2, -.25, 1.75), (2.4, -.75, 1.60), (1.9, -.92, 1.5)], .014, "steel", 6))
    for y in (1, -1):
        for x, w, z in ((3.2, .25, 1.75), (2.4, .75, 1.60)):
            ps.append(cyl("Stanchion", (x, y*w, .85), (x, y*w, z), .012, .012, "steel", 8))
    for fy, m in ((-.5, "yellow"), (.5, "red")):
        bm = bmesh.new()
        gr = [[bm.verts.new((-.2 - .75*i/8, fy + .05*math.sin(i*.9)*i/8, 3.68 - .5*j)) for i in range(9)] for j in range(2)]
        for i in range(8):
            bm.faces.new((gr[0][i], gr[0][i+1], gr[1][i+1], gr[1][i]))
        fl = from_bm("Flag", bm, [m])
        so = fl.modifiers.new("s", "SOLIDIFY")
        so.thickness = .008
        apply_mods(fl)
        ps.append(fl)
    join(ps, "Launch")

    # lighthouse
    pr = [(3.4, -1), (3.4, .6), (2.7, .8)] + [(2.6 - 1.0*i/12, .8 + 15*i/12) for i in range(13)] + [(2.2, 15.9), (2.2, 16.2), (1.2, 16.25), (1.2, 18.2), (1.5, 18.3), (.9, 19.1), (.12, 19.6), (.10, 20.6), (.001, 20.7)]
    lathe("Lighthouse", pr, ["white", "red", "glass"], 32, lambda z: 2 if 16.3 < z < 18.2 else 1 if (z > 18.2 or 4.5 < z < 8.2 or 12 < z < 15.7) else 0)

    # gabled house
    bm = bmesh.new()
    w, d, h, r = 4.2, 3.0, 5.0, 8.0
    vs = [bm.verts.new(p) for p in [(-w, -d, -3), (w, -d, -3), (w, d, -3), (-w, d, -3), (-w, -d, h), (w, -d, h), (w, d, h), (-w, d, h), (-w, 0, r), (w, 0, r)]]
    for f in [(0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 9, 5), (3, 0, 4, 8, 7)]:
        bm.faces.new([vs[i] for i in f])
    body = from_bm("HouseBody", bm, ["white"], smooth=False)
    hs = [body]
    for sgn in (1, -1):
        bm = bmesh.new()
        o = .45
        q = [(-w - o, sgn*(d + o), h - .45), (w + o, sgn*(d + o), h - .45), (w + o, 0, r + .06), (-w - o, 0, r + .06)]
        a = [bm.verts.new(p) for p in q]
        c = [bm.verts.new((p[0], p[1], p[2] + .22)) for p in q]
        for f in [a, c[::-1]] + [[a[i], a[(i+1) % 4], c[(i+1) % 4], c[i]] for i in range(4)]:
            bm.faces.new(f)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        hs.append(from_bm("Roof", bm, ["roof"], smooth=False))
        for x in (-2.6, 0, 2.6):
            for z in (1.2, 3.6):
                hs.append(box("Win", (x, sgn*(d + .01), z), (1.0, .06, 1.25), "glass"))
    hs.append(box("Chimney", (2.2, .8, 7.6), (.7, .7, 1.8), "roof"))
    join(hs, "House")

    # umbrella-ish pine
    rng = np.random.default_rng(4)
    vols = [("e", (rng.uniform(-1.5, 1.5), rng.uniform(-1.5, 1.5), 5.2 + rng.uniform(-.7, 1.7)), (rng.uniform(1.1, 1.8), rng.uniform(1.1, 1.8), rng.uniform(.7, 1.2))) for _ in range(9)]
    cr = volume("Crown", vols, .34, 1, .55, ["leaf"])
    for vv in cr.data.vertices:
        n = math.sin(vv.co.x*5.1)*math.cos(vv.co.y*4.7 + vv.co.z*3.9)
        vv.co += (vv.co - Vector((0, 0, 5.2))).normalized()*n*.16
    join([cr, cyl("Trunk", (0, 0, -2), (.1, 0, 5), .20, .13, "bark", 7)], "Tree")


build_boat()
TEX = os.path.join(OUT, "textures")
sailor.build(TEX)
build_world()

tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects if o.type == "MESH"}
print("TRIS", tris, sum(tris.values()))
for o in scene.objects:
    if o.type == "MESH":
        lo = [min(v.co[i] for v in o.data.vertices) for i in range(3)]
        hi = [max(v.co[i] for v in o.data.vertices) for i in range(3)]
        print("BB", o.name, [round(x, 2) for x in lo], [round(x, 2) for x in hi])

for o in scene.objects:                                                 # only the sailor is textured
    if o.type == "MESH" and o.name != "SailorBody":
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "models.glb"), export_format="GLB", export_yup=True,
                          export_apply=False, export_animations=False, export_skins=True, export_texcoords=True, export_image_format="AUTO")
sailor.slim(os.path.join(OUT, "models.glb"), TEX)

# lay the scenery out beside the boat so the .blend is pleasant to open
for n, p in dict(Mark=(7, 5, 0), Launch=(0, 12, 0), Lighthouse=(-20, 40, 0), House=(5, 40, 0), Tree=(20, 40, 0)).items():
    bpy.data.objects[n].location = p
bpy.data.objects["Sailor"].location = (0, 3, 0)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "sailing_models.blend"))
