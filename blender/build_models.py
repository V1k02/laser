"""Builds every model used by the sailing sim and exports models.glb.

Run:  blender --background --factory-startup --python build_models.py -- <out_dir>

Axes (Blender): +X bow, +Y port, +Z up, metres, origin at the waterline amidships.
After glTF export (Y up) that becomes: +X bow, +Y up, +Z starboard.
"""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Vector, Matrix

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
    webbing=mat("Webbing", (0.03, 0.04, 0.05), 0.9),
    rope=mat("Rope", (0.80, 0.78, 0.70), 0.85),
    suit=mat("Wetsuit", (0.022, 0.026, 0.034), 0.72),
    suitpanel=mat("WetsuitPanel", (0.03, 0.13, 0.17), 0.7),
    pfd=mat("Lifejacket", (0.85, 0.12, 0.03), 0.75),
    boot=mat("Boots", (0.02, 0.02, 0.02), 0.8),
    glove=mat("Gloves", (0.08, 0.09, 0.10), 0.85),
    skin=mat("Skin", (0.60, 0.33, 0.21), 0.5),
    cap=mat("Cap", (0.86, 0.87, 0.88), 0.8),
    lens=mat("Lens", (0.02, 0.03, 0.05), 0.06, 0.4),
    hair=mat("Hair", (0.06, 0.035, 0.02), 0.8),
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


def block(name, c, r=0.028, w=0.022, axis=(0, 1, 0)):
    """A pulley block: two cheeks and a sheave."""
    c, ax = Vector(c), Vector(axis).normalized()
    a = cyl(name + "a", c - ax*w/2, c + ax*w/2, r*0.72, r*0.72, "steel", 16)
    b = cyl(name + "b", c - ax*w*0.75, c - ax*w*0.42, r, r, "black", 16)
    d = cyl(name + "c", c + ax*w*0.42, c + ax*w*0.75, r, r, "black", 16)
    return [a, b, d]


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
                side = -1.38 < c.x < 0.02 and .54 < w < .93
                fore = 0.62 < c.x < 1.02 and w < .72
                f.material_index = 3 if (side or fore) else 1
            else:
                f.material_index = 0
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return from_bm("Hull", bm, ["gel", "deck", "stripe", "grip"])


CP_X0, CP_X1, CP_FLOOR = -1.36, -0.06, 0.085


def cockpit_outline(grow=0.0, n=10):
    """Rounded cockpit well: wider forward, narrower aft."""
    c = [(CP_X1, .335), (CP_X1, -.335), (CP_X0, -.285), (CP_X0, .285)]
    r, pts = .10, []
    for i in range(4):
        p, a, b = Vector(c[i]), Vector(c[i-1]), Vector(c[(i+1) % 4])
        d1, d2 = (a - p).normalized(), (b - p).normalized()
        s, e = p + d1*r, p + d2*r
        for k in range(n + 1):
            t = k/n
            pts.append((1-t)**2*s + 2*t*(1-t)*p + t*t*e)
    cen = Vector((sum(p.x for p in pts), sum(p.y for p in pts)))/len(pts)
    return [p + (p - cen).normalized()*grow for p in pts]


def build_cockpit_cut(hull):
    bm = bmesh.new()
    levels = [(CP_FLOOR, -.055), (CP_FLOOR + .008, -.036), (CP_FLOOR + .03, -.02), (.24, -.004), (.60, .006)]
    rs = [[bm.verts.new((p.x, p.y, z)) for p in cockpit_outline(g)] for z, g in levels]
    n = len(rs[0])
    for a, b in zip(rs, rs[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i+1) % n], b[(i+1) % n], b[i]))
    bm.faces.new(rs[0][::-1])
    bm.faces.new(rs[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    cut = from_bm("CockpitCut", bm, ["deck"])
    md = hull.modifiers.new("cockpit", "BOOLEAN")
    md.operation, md.object, md.solver = "DIFFERENCE", cut, "EXACT"
    apply_mods(hull)
    bpy.data.objects.remove(cut)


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


def cut_planes(o, planes):
    """Split faces along planes so material seams come out straight."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for co, no in planes:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, dist=1e-5)
    bm.to_mesh(o.data)
    bm.free()


def build_boat():
    root = link(bpy.data.objects.new("Boat", None))
    hull = build_hull()
    build_cockpit_cut(hull)
    sharp(hull, 32)
    parts = [hull]
    parts += [build_stripe(-1), build_stripe(1)]
    # rolled gunwale, right round the bow
    ss = list(np.linspace(0, 1, 44))
    rail = [(X(s), -beam(s) - .004, sheer(s) - .004) for s in ss] + \
           [(X(s), beam(s) + .004, sheer(s) - .004) for s in ss[::-1]]
    parts.append(tube("Gunwale", rail, .021, "gel", 8))
    parts.append(tube("TransomLip", [(X(0), y, deck_z(0, y) - .004) for y in np.linspace(-.5, .5, 12)], .016, "gel", 8))
    # rolled cockpit coaming
    rim = [(p.x, p.y, deck_z((p.x + 2.1)/LOA, p.y) + .001) for p in cockpit_outline(0.004)]
    parts.append(tube("Coaming", rim + rim[:1], .013, "deck", 8))
    # moulded cockpit sole grip, bailer, hiking strap
    parts.append(box("Sole", (-.70, 0, CP_FLOOR + .002), (1.02, .40, .006), "grip", .002))
    parts.append(box("Bailer", (-1.17, 0, CP_FLOOR + .008), (.10, .06, .014), "steel", .005))
    strap = [(-1.30, 0, .20), (-1.18, 0, .175), (-.9, 0, .185), (-.55, 0, .185), (-.22, 0, .18), (-.09, 0, .21)]
    o = tube("Strap", strap, .025, "webbing", 6)
    for v in o.data.vertices:
        v.co.z = .185 + (v.co.z - .185)*.35
    parts.append(o)
    # daggerboard trunk cap (dark slot with a rolled lip)
    parts.append(box("Slot", (.325, 0, deck_z(.577, 0) + .0015), (.40, .042, .007), "black", .003))
    # mast step collar
    zc = deck_z((1.12 + 2.1)/LOA, 0)
    parts.append(cyl("MastCollar", (1.12, 0, zc - .01), (1.12, 0, zc + .018), .052, .044, "black", 28))
    # control-line deck block plate and cam cleats aft of the mast
    parts.append(box("CleatPlate", (.80, 0, deck_z(.69, 0) + .008), (.10, .20, .012), "steel", .004))
    for y in (-.065, .065):
        parts.append(box("Cam", (.775, y, deck_z(.69, 0) + .026), (.05, .035, .028), "black", .008))
        parts += block("TurnBlock", (.845, y, deck_z(.69, 0) + .03), .020, .016, (0, 0, 1))
    # mainsheet ratchet block on its stand at the front of the cockpit
    parts.append(cyl("RatchetPost", (-.02, 0, .27), (-.02, 0, .37), .016, .012, "steel", 14))
    parts += block("Ratchet", (-.02, 0, .40), .036, .026)
    # traveller: fairleads, cleat, and the rope triangle over the tiller
    for y in (-.40, .40):
        parts.append(tube("Fairlead", [(-1.93, y - .022, .262), (-1.93, y - .016, .300), (-1.93, y + .016, .300), (-1.93, y + .022, .262)], .006, "steel", 6))
    parts.append(box("Clam", (-1.62, 0, deck_z(.114, 0) + .012), (.06, .03, .022), "black", .006))
    # grab handles and bow eye, gudgeons
    for y in (-.56, .56):
        parts.append(tube("Grab", [(-.62, y, .27), (-.60, y, .305), (-.42, y, .307), (-.40, y, .272)], .008, "black", 6))
    parts.append(tube("BowEye", [(1.90, -.02, .385), (1.90, -.014, .415), (1.90, .014, .415), (1.90, .02, .385)], .005, "steel", 6))
    for z in (.03, .20):
        parts.append(box("Gudgeon", (-2.118, 0, z), (.05, .05, .018), "steel", .004))
    boat = join(parts, "HullMesh")
    boat.parent = root

    # ---- foils: lofted sections, origin on the pivot
    def foil(name, sections, origin, m="foil"):
        bm = bmesh.new()
        prof = []
        N = 14
        for i in range(N + 1):
            c = (1 - math.cos(math.pi*i/N))/2
            t = 5*.11*(.2969*math.sqrt(c) - .126*c - .3516*c*c + .2843*c**3 - .1036*c**4)
            prof.append((c, t))
        loop = [(c, t) for c, t in prof] + [(c, -t) for c, t in prof[-2:0:-1]]
        prev = None
        for z, le, ch, th in sections:
            ring = [bm.verts.new((le - c*ch, t*ch*th, z)) for c, t in loop]
            if prev:
                for k in range(len(loop)):
                    bm.faces.new((prev[k], prev[(k+1) % len(loop)], ring[(k+1) % len(loop)], ring[k]))
            else:
                bm.faces.new(ring)
            prev = ring
        bm.faces.new(prev[::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        o = from_bm(name, bm, [m], parent=root, loc=origin)
        sharp(o, 40)
        return o

    dag = foil("Daggerboard", [(.30, .165, .33, 1), (.0, .165, .33, 1), (-.45, .150, .315, 1), (-.85, .115, .285, 1),
                               (-1.06, .085, .25, .95), (-1.10, .06, .20, .7)], (.325, 0, .30))
    h = box("BoardStop", (0, 0, .10), (.36, .055, .035), "black", .01)
    g = tube("BoardHandle", [(-.10, 0, .29), (-.09, 0, .35), (.07, 0, .35), (.08, 0, .29)], .010, "rope", 6)
    dag.location = (0, 0, 0)
    dag = join([dag, h, g], "Daggerboard")
    dag.location = (.325, 0, .30)
    dag.parent = root

    rud = foil("Rudder", [(-.02, .02, .19, 1.0), (-.30, .015, .225, 1), (-.60, -.02, .215, 1), (-.80, -.055, .175, .95),
                          (-.84, -.085, .12, .7)], (0, 0, 0))
    pr = [rud]
    for y in (-.022, .022):
        pr.append(box("Cheek", (-.045, y, .17), (.13, .008, .42), "alu", .003))
    pr.append(cyl("Pintle", (.012, 0, -.08), (.012, 0, .30), .007, .007, "steel", 12))
    pr.append(box("Tiller", (.47, 0, .352), (1.06, .030, .030), "carbon", .007))
    pr.append(cyl("Universal", (.985, 0, .362), (.985, 0, .395), .011, .009, "black", 12))
    rud = join(pr, "Rudder")
    rud.location = (-2.145, 0, 0)
    rud.parent = root

    # tiller extension: origin at the universal joint, pointing along +X
    e = [cyl("TillerExt", (0, 0, 0), (1.18, 0, 0), .0105, .0105, "carbon", 14),
         cyl("ExtGrip", (.62, 0, 0), (1.20, 0, 0), .0145, .0145, "black", 14)]
    ext = join(e, "TillerExt")
    ext.location = (-1.16, 0, .395)
    ext.parent = root

    # ---- spars. The mast is ringed finely because the game bends it.
    m1 = cyl("Mast", (0, 0, 0), (0, 0, 2.90), .0318, .0318, "alu", 20, 24)
    m2 = cyl("MastTop", (0, 0, 2.86), (0, 0, 6.12), .0254, .0215, "alu", 20, 30)
    col = cyl("MastJoint", (0, 0, 2.82), (0, 0, 2.90), .034, .034, "black", 20)
    cap = cyl("MastCap", (0, 0, 6.10), (0, 0, 6.14), .025, .022, "black", 20)
    mast = join([m1, m2, col, cap], "Mast")
    mast.location = (1.12, 0, .02)
    mast.parent = root

    b = [cyl("Boom", (0, 0, 0), (-2.74, 0, 0), .0285, .0285, "alu", 20),
         cyl("BoomEnd", (-2.73, 0, 0), (-2.765, 0, 0), .031, .029, "black", 20),
         box("Gooseneck", (.015, 0, 0), (.09, .036, .03), "steel", .006),
         box("VangKey", (-.60, 0, -.034), (.07, .024, .018), "steel", .004),
         box("OuthaulCleat", (-1.05, 0, .035), (.055, .03, .02), "black", .006)]
    b += block("BoomAft", (-2.60, 0, -.066), .026, .02)
    b += block("BoomMid", (-1.16, 0, -.066), .026, .02)
    b += block("OuthaulBlk", (-2.70, 0, .045), .018, .014)
    boom = join(b, "Boom")
    boom.location = (1.10, 0, .97)
    boom.parent = root
    return root


# ---------------------------------------------------------------- sailor
J = {  # joint positions in a relaxed A-pose, facing +X; L is +Y
    "hips": (0, 0, .95), "spine": (-.01, 0, 1.12), "chest": (-.005, 0, 1.28), "neck": (-.005, 0, 1.50),
    "head": (.012, 0, 1.58), "headtop": (.015, 0, 1.80),
}
for sd, y in (("L", 1), ("R", -1)):
    J.update({
        f"shoulder{sd}": (-.005, .185*y, 1.435), f"elbow{sd}": (-.015, .355*y, 1.205), f"wrist{sd}": (.03, .515*y, 1.00),
        f"palm{sd}": (.045, .565*y, .935),
        f"hip{sd}": (0, .098*y, .93), f"knee{sd}": (.02, .125*y, .50), f"ankle{sd}": (-.02, .14*y, .085),
        f"toe{sd}": (.15, .155*y, .03)})
BONES = [("Hips", "hips", "spine", None), ("Spine", "spine", "chest", "Hips"), ("Chest", "chest", "neck", "Spine"),
         ("Neck", "neck", "head", "Chest"), ("Head", "head", "headtop", "Neck")]
for sd in "LR":
    BONES += [(f"UpperArm{sd}", f"shoulder{sd}", f"elbow{sd}", "Chest"), (f"Forearm{sd}", f"elbow{sd}", f"wrist{sd}", f"UpperArm{sd}"),
              (f"Hand{sd}", f"wrist{sd}", f"palm{sd}", f"Forearm{sd}"), (f"Thigh{sd}", f"hip{sd}", f"knee{sd}", "Hips"),
              (f"Shin{sd}", f"knee{sd}", f"ankle{sd}", f"Thigh{sd}"), (f"Foot{sd}", f"ankle{sd}", f"toe{sd}", f"Shin{sd}")]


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


def build_sailor():
    V = lambda k: Vector(J[k])
    body = [("e", (0, 0, .97), (.112, .158, .11)), ("e", (-.035, .065, .915), (.092, .082, .09)), ("e", (-.035, -.065, .915), (.092, .082, .09)),
            ("e", (-.003, 0, 1.10), (.098, .138, .13)), ("e", (0, 0, 1.28), (.112, .165, .15)), ("e", (0, 0, 1.385), (.095, .168, .085)),
            ("c", (-.008, 0, 1.44), (.005, 0, 1.56), .062, .054)]
    for sd, y in (("L", 1), ("R", -1)):
        body += [("e", V("shoulder" + sd), (.064, .064, .068)), ("c", (-.01, .06*y, 1.47), V("shoulder" + sd), .05, .052),
                 ("c", V("shoulder" + sd), V("elbow" + sd), .052, .040, .006), ("c", V("elbow" + sd), V("wrist" + sd), .041, .027, .005),
                 ("e", V("wrist" + sd).lerp(V("palm" + sd), .75), (.040, .034, .046)), ("c", V("wrist" + sd), V("palm" + sd), .027, .032),
                 ("e", V("palm" + sd) + Vector((.028, -.012*y, .012)), (.022, .018, .026)),
                 ("c", V("hip" + sd), V("knee" + sd), .083, .054, .006), ("e", V("knee" + sd) + Vector((.012, 0, 0)), (.054, .052, .058)),
                 ("c", V("knee" + sd), V("ankle" + sd), .050, .036, .006), ("e", V("knee" + sd) + Vector((-.022, 0, -.13)), (.050, .048, .095)),
                 ("c", V("ankle" + sd) + Vector((-.03, 0, -.03)), V("toe" + sd), .042, .033), ("e", V("ankle" + sd), (.045, .041, .055))]
    b = volume("SailorBody", body, .011, 5, .30, ["suit", "suitpanel", "glove", "boot", "skin"])
    cut_planes(b, [((0, 0, z), (0, 0, 1)) for z in (.15, .40, .60, 1.50)] + [((0, y, 0), (0, 1, 0)) for y in (-.505, -.36, -.235, .235, .36, .505)])
    for p in b.data.polygons:
        c = p.center
        if abs(c.y) > .505 and c.z < 1.02:
            p.material_index = 2
        elif c.z < .15:
            p.material_index = 3
        elif c.z > 1.50 and abs(c.y) < .1:
            p.material_index = 4
        elif .235 < abs(c.y) < .36 or .40 < c.z < .60:
            p.material_index = 1
    vest = [("e", (.0, 0, z), (.142, .182, .10)) for z in np.linspace(1.17, 1.36, 7)]
    vest += [("e", (.012, 0, z), (.142, .150, .08)) for z in np.linspace(1.17, 1.38, 7)]
    vest += [("c", (.075, y, 1.38), (-.07, y*1.02, 1.475), .042, .040) for y in (-.105, .105)]
    vest += [("c", (-.07, y*1.02, 1.475), (-.10, y*.9, 1.36), .040, .044) for y in (-.105, .105)]
    v = volume("SailorVest", vest, .012, 8, .35, ["pfd", "webbing"])
    cut_planes(v, [((0, 0, z), (0, 0, 1)) for z in (1.165, 1.195)])
    for p in v.data.polygons:
        if 1.165 < p.center.z < 1.195:
            p.material_index = 1
    hd = [("e", (.004, 0, 1.70), (.098, .077, .105)), ("e", (.030, 0, 1.635), (.068, .058, .062)), ("e", (.060, 0, 1.600), (.030, .030, .024)),
          ("c", (.098, 0, 1.690), (.116, 0, 1.655), .009, .014), ("e", (.0, .076, 1.665), (.018, .010, .030)), ("e", (.0, -.076, 1.665), (.018, .010, .030)),
          ("e", (.088, 0, 1.622), (.014, .024, .010))]
    h = volume("SailorHead", hd, .0062, 4, .5, ["skin", "hair"])
    for p in h.data.polygons:
        c = p.center
        if c.z > 1.66 and c.x < -.012 and not (abs(c.y) > .072 and c.z < 1.70):
            p.material_index = 1
    # cap with a brim, wraparound glasses
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=1, matrix=Matrix.Translation((.003, 0, 1.713)) @ Matrix.Diagonal((.107, .087, .108, 1)))
    bmesh.ops.delete(bm, geom=[q for q in bm.verts if q.co.z < 1.722], context="VERTS")
    c1 = from_bm("CapDome", bm, ["cap"])
    bm = bmesh.new()
    rows = []
    for j in range(5):
        u = j/4
        rows.append([bm.verts.new((.055 + u*.115*math.cos(a)**.7 + .045*math.cos(a), math.sin(a)*(.084 - .012*u), 1.727 - .020*u - .018*(math.sin(a)**2)*u))
                     for a in np.linspace(-1.35, 1.35, 15)])
    for a, d in zip(rows, rows[1:]):
        for k in range(14):
            bm.faces.new((a[k], a[k+1], d[k+1], d[k]))
    c2 = from_bm("CapBrim", bm, ["cap"])
    so = c2.modifiers.new("s", "SOLIDIFY")
    so.thickness = .005
    apply_mods(c2)
    bm = bmesh.new()
    rows = [[bm.verts.new((.012 + (.099 if z == 1 else .096)*math.cos(a), .083*math.sin(a), 1.682 + z*.015 - .006*abs(math.sin(a)))) for a in np.linspace(-1.45, 1.45, 21)] for z in (-1, 0, 1)]
    for a, d in zip(rows, rows[1:]):
        for k in range(20):
            bm.faces.new((a[k], a[k+1], d[k+1], d[k]))
    gl = from_bm("Glasses", bm, ["lens"])
    so = gl.modifiers.new("s", "SOLIDIFY")
    so.thickness = .004
    apply_mods(gl)
    h = join([h, c1, c2, gl], "SailorHead")

    ad = bpy.data.armatures.new("SailorRig")
    rig = link(bpy.data.objects.new("Sailor", ad))
    activate(rig)
    bpy.ops.object.mode_set(mode="EDIT")
    for n, a, t, p in BONES:
        e = ad.edit_bones.new(n)
        e.head, e.tail = J[a], J[t]
        if p:
            e.parent = ad.edit_bones[p]
    bpy.ops.object.mode_set(mode="OBJECT")

    segs = [(n, V(a), V(t)) for n, a, t, _ in BONES]
    rad = {"Hips": 1.25, "Spine": 1.35, "Chest": 1.5, "Neck": .75, "Head": 1.2, "Thigh": 1.0, "Shin": .8, "Foot": .75, "UpperArm": .72, "Forearm": .6, "Hand": .6}

    def dist(p, a, b):
        d = b - a
        t = max(0, min(1, (p - a).dot(d)/d.length_squared))
        return (p - a - d*t).length

    def weigh(o, only=None):
        for n, *_ in BONES:
            o.vertex_groups.new(name=n)
        for vtx in o.data.vertices:
            p = vtx.co
            ws = []
            for n, a, t in segs:
                if only and n not in only:
                    continue
                side = n[-1] if n[-1] in "LR" else None
                if side == "L" and p.y < -.004 or side == "R" and p.y > .004:
                    continue
                if n.startswith("Hand") and p.z > 1.06 or n.startswith(("Forearm", "Hand", "UpperArm")) and abs(p.y) < .13:
                    continue
                k = rad[n.rstrip("LR")] if side else rad[n]
                ws.append((1/(dist(p, a, t)/k + .004)**6, n))
            ws.sort(reverse=True)
            ws = ws[:4]
            tot = sum(w for w, _ in ws)
            for w, n in ws:
                if w/tot > .01:
                    o.vertex_groups[n].add([vtx.index], w/tot, "REPLACE")
        o.parent = rig
        o.modifiers.new("Armature", "ARMATURE").object = rig

    weigh(b)
    weigh(v, {"Spine", "Chest"})
    weigh(h, {"Head"})
    return rig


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
build_sailor()
build_world()

tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in scene.objects if o.type == "MESH"}
print("TRIS", tris, sum(tris.values()))
for o in scene.objects:
    if o.type == "MESH":
        lo = [min(v.co[i] for v in o.data.vertices) for i in range(3)]
        hi = [max(v.co[i] for v in o.data.vertices) for i in range(3)]
        print("BB", o.name, [round(x, 2) for x in lo], [round(x, 2) for x in hi])

bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "models.glb"), export_format="GLB", export_yup=True,
                          export_apply=False, export_animations=False, export_skins=True, export_texcoords=False)

# lay the scenery out beside the boat so the .blend is pleasant to open
for n, p in dict(Mark=(7, 5, 0), Launch=(0, 12, 0), Lighthouse=(-20, 40, 0), House=(5, 40, 0), Tree=(20, 40, 0)).items():
    bpy.data.objects[n].location = p
bpy.data.objects["Sailor"].location = (0, 3, 0)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "sailing_models.blend"))
