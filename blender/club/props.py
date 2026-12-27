"""Furniture, equipment and small things. Models from Poly Haven (CC0) are thinned out; everything else is built here."""
import glob, json, math, os
import numpy as np
from kit import *
import kit
from site_ import *
from house import OX, OY, L, W, H, VER, RIDGE, PITCH, ring, disc
import boats

_PH = {}


def ph(i, tris, parts=None):
    """Loads a downloaded model once: a list of (material, points, faces, uv)."""
    key = (i, tris, parts)
    if key in _PH:
        return _PH[key]
    old = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{SRC}/mod/{i}/{i}.gltf")
    bpy.context.view_layer.update()
    new = [o for o in bpy.data.objects if o not in old]
    ms = [o for o in new if o.type == "MESH" and (not parts or any(p in o.name for p in parts))]
    total = sum(len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons) for o in ms)
    out = []
    for o in ms:
        me = o.data
        if tris < total:
            md = o.modifiers.new("d", "DECIMATE")
            md.ratio = tris/total
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        me = ev.to_mesh()
        mw = np.array(o.matrix_world)
        V = np.array([v.co for v in me.vertices]) @ mw[:3, :3].T + mw[:3, 3]
        uv = np.empty(len(me.loops)*2)
        me.uv_layers.active.data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2)
        for mi, m in enumerate(o.data.materials):
            F, U = [], []
            for p in me.polygons:
                if p.material_index == mi:
                    F.append(tuple(p.vertices))
                    U.append(uv[list(p.loop_indices)])
            if not F:
                continue
            n = "p." + m.name.split(".")[0]
            if n not in MATS:
                b = f"{SRC}/mod/{i}/textures/"
                f = {}
                stem = m.name.split(".")[0]
                for k in ("diff", "nor_gl", "arm"):
                    c = [q for q in glob.glob(b + "*") if q.endswith(f"_{k}_1k.jpg")]
                    pick = [q for q in c if os.path.basename(q).startswith(stem + "_" + k)] or [q for q in c if os.path.basename(q).startswith(i + "_" + k)] or c
                    f[k] = pick[0] if pick else None
                MATS[n] = dict(maps=(f["diff"], f["nor_gl"], f["arm"]), rough=1.0, bump=1.0, tint=0xffffff, prop=1)
            used = sorted({q for g in F for q in g})
            k = {q: j for j, q in enumerate(used)}
            out.append((n, V[used], [tuple(k[q] for q in g) for g in F], U))
        ev.to_mesh_clear()
    for o in new:
        bpy.data.objects.remove(o)
    _PH[key] = out
    return out


def put(i, tris, x=0, y=0, z=0, turn=0, scale=1, tilt=None, col=None, parts=None, swap=None):
    with at(x, y, z, turn, tilt, scale):
        for n, V, F, U in ph(i, tris, parts):
            if swap and n in swap:
                with zone(swap[n][2] if len(swap[n]) > 2 else kit._Z[-1]):
                    add(swap[n][0], V, F, swap[n][1], uv=U, smooth=45)
            else:
                add(n, V, F, col, uv=U, smooth=45)


# ---------------------------------------------------------------- inside
def desk():
    """The race office: computer, radio, papers."""
    x0, x1, y0, y1, z = 11.02, 11.80, 3.35, 5.75, .745
    box(((x0+x1)/2, (y0+y1)/2, z - .018), (x1 - x0, y1 - y0, .036), "oak", 0xd9b083, .008, grain=(0, 1, 0))
    for y in (y0 + .24, y1 - .24):
        box(((x0+x1)/2, y, z/2 - .02), (x1 - x0 - .08, .42, z - .05), "paint", 0x2f4e63, .006)
        for k in range(3):
            box((x0 + .032, y, .15 + k*.21), (.022, .38, .19), "paint", 0x3a5d74, .005)
            tube([(x0 + .02, y - .06, .17 + k*.21), (x0 - .005, y - .05, .17 + k*.21), (x0 - .005, y + .05, .17 + k*.21), (x0 + .02, y + .06, .17 + k*.21)], .005, "brass", 0xd9ae5a, 6)
    box((x1 - .03, (y0+y1)/2, z/2), (.02, y1 - y0 - .9, z - .2), "paint", 0x2f4e63)
    # screen, keyboard, mouse
    with at(11.50, 4.30, z, 0):
        box((.03, 0, .012), (.20, .26, .022), "satin", 0x2a2d30, .008)
        box((.06, 0, .12), (.05, .07, .20), "satin", 0x2a2d30, .01)
        with at(0, 0, .30, 0, R("Y", 7)):
            box((.02, 0, 0), (.055, .56, .40), "satin", 0x25282b, .012)
            box((.055, 0, -.01), (.05, .36, .26), "satin", 0x25282b, .02)
            plate("Screen", [(-.0085, .255, -.165), (-.0085, -.255, -.165), (-.0085, -.255, .175), (-.0085, .255, .175)], "inside")
            with zone("glow"):
                box((-.009, -.24, -.184), (.004, .010, .005), "glow", 0x7dff9a, .001)
        box((-.26, -.02, .010), (.15, .44, .018), "satin", 0x2c3034, .005)
        for r in range(5):
            for c in range(15):
                box((-.32 + r*.028, -.215 + c*.0278, .022), (.022, .0225, .008), "satin", 0x3d4347 if (r, c) != (2, 0) else 0xc2481c, .002)
        box((-.27, -.33, .004), (.20, .20, .004), "canvas", 0x1f4e86, .001)
        lathe([(0, 0), (.028, .002), (.031, .014), (.022, .030), (0, .036)], "satin", 0x2c3034, 14, (-.27, -.33, .006))
    # marine radio with its microphone on a hook
    with at(11.62, 5.36, z, 0):
        box((.0, 0, .115), (.17, .27, .15), "satin", 0x1b1e21, .012)
        box((0, 0, .02), (.12, .22, .04), "satin", 0x2a2d30, .004)
        plate("Radio", [(-.087, .115, .06), (-.087, -.055, .06), (-.087, -.055, .165), (-.087, .115, .165)], "inside")
        for q, r in ((.145, .017), (.092, .014)):
            lathe([(r, 0), (r, .018), (r*.8, .022), (0, .022)], "satin", 0x34393d, 14, (-.085, -.095, q), R("Y", -90))
        box((-.02, .19, .12), (.045, .062, .095), "satin", 0x1b1e21, .012)
        tube([(-.02, .19, .075), (-.05, .19, .02), (-.12, .17, .012), (-.13, .08, .012), (-.10, .03, .05)], .0045, "matt", 0x15171a, 6)
    # a stack of entry forms, a mug, a pencil cup, a desk lamp
    for k in range(4):
        box((11.24, 3.72 + .004*k, z + .003 + k*.004), (.21, .297, .003), "matt", 0xf4f1e8, .0005, R("Z", -8 + 7*k))
    box((11.24, 3.72, z + .021), (.225, .31, .006), "satin", 0x9a4a22, .002, R("Z", 14))
    with at(11.60, 3.78, z):
        lathe([(0, .002), (.036, .003), (.040, .01), (.040, .092), (.037, .092), (.036, .02), (0, .018)], "gel", 0xf2efe6, 20)
        lathe([(.0405, .03), (.0405, .055)], "gel", NAVY, 20)
        tube([(.038, 0, .075), (.066, 0, .070), (.068, 0, .035), (.038, 0, .022)], .0055, "gel", 0xf2efe6, 7)
    with at(11.68, 5.0, z):
        lathe([(0, .002), (.034, .002), (.036, .10), (.033, .10), (.031, .01), (0, .01)], "brass", 0xd9ae5a, 16)
        for k, c in enumerate((0xd8a21c, 0xb03a22, 0x24506b, 0x2f7a46, 0xd8a21c)):
            w = k*1.25
            cyl((.012*math.cos(w), .012*math.sin(w), .01), (.03*math.cos(w), .03*math.sin(w), .175 + .01*(k % 3)), .0036, "satin", c, seg=6)
    with at(11.66, 4.78, z):
        lathe([(0, 0), (.075, 0), (.078, .012), (.03, .022), (0, .024)], "brass", 0xd9ae5a, 20)
        tube([(0, 0, .02), (0, 0, .30), (-.04, 0, .38), (-.13, 0, .40)], .007, "brass", 0xd9ae5a, 8)
        lathe([(.085, 0), (.075, .05), (.035, .085), (0, .09)], "satin", 0x1e4a3a, 22, (-.15, 0, .335))
        lathe([(.083, .001), (.073, .049), (.034, .083), (0, .088)][::-1], "satin", 0xf6e8c8, 22, (-.15, 0, .335))
        with zone("glow"):
            lathe([(0, 0), (.022, .008), (.026, .028), (.014, .05), (0, .055)], "glow", 0xffc884, 12, (-.15, 0, .345))
    chair(10.62, 4.32, 5)


def chair(x, y, turn, col=0x2f4e63):
    """A bentwood kitchen chair looking along +x."""
    with at(x, y, 0, turn):
        lathe([(0, 0), (.20, .0), (.215, .012), (.205, .03), (0, .024)], "oak", 0xb98a5c, 24, (0, 0, .44))
        for a in (45, 135, 225, 315):
            w = math.radians(a)
            tube([(.14*math.cos(w), .14*math.sin(w), .445), (.20*math.cos(w), .20*math.sin(w), 0)], [.015, .012], "varnish", 0xffd8ae, 8)
        ring((0, 0, .22), .172, .008, "varnish", 0xffd8ae)
        P = [(-.18 - .07*math.sin(t*math.pi) - .02, .185*math.cos(t*math.pi), .45 + .43*math.sin(t*math.pi)**.55) for t in np.linspace(0.02, .98, 15)]
        tube(P, .013, "varnish", 0xffd8ae, 8)
        P = [(-.18 - .045*math.sin(t*math.pi) - .02, .12*math.cos(t*math.pi), .45 + .31*math.sin(t*math.pi)**.6) for t in np.linspace(0.02, .98, 13)]
        tube(P, .009, "varnish", 0xffd8ae, 7)


def club_table(x, y):
    """A long table where the crews sit: cups, a chart, a vase with a small flag."""
    with at(x, y, 0, 0):
        for k in range(5):
            box((0, -.36 + k*.18, .745), (2.1, .176, .04), "oak", 0xd9ac78, .008, grain=(1, 0, 0))
        for s in (-.8, .8):
            box((s, 0, .37), (.09, .12, .70), "timber", 0xd8b48c, .012)
            box((s, 0, .70), (.08, .80, .07), "timber", 0xd8b48c, .012)
            box((s, 0, .035), (.10, .74, .07), "timber", 0xd8b48c, .012)
        box((0, 0, .22), (1.55, .05, .11), "timber", 0xd8b48c, .01)
        for px, py, c in ((-.55, .22, 0xf2efe6), (.35, -.26, 0x2f4e63), (.78, .20, 0xf2efe6)):
            with at(px, py, .766):
                lathe([(0, .002), (.036, .003), (.040, .01), (.040, .092), (.037, .092), (.036, .02), (0, .018)], "gel", c, 18)
                tube([(.038, 0, .075), (.066, 0, .070), (.068, 0, .035), (.038, 0, .022)], .0055, "gel", c, 6)
        put("brass_goblets", 2400, .02, .05, .766, 20, 1.0)
        for k, a in enumerate((-12, 8)):
            box((-.42 + k*.03, -.16, .769 + k*.004), (.297, .21, .003), "matt", 0xf4f1e8, .0005, R("Z", a))
    chair(x - .55, y - .68, 90, 0); chair(x + .5, y - .70, 84, 0); chair(x - .35, y + .72, -96, 0); chair(x + .62, y + .66, -84, 0)


def framed(name, x, z, w, h, mat="varnish", col=0xffe2c0, t=.055, y=None, z_="inside"):
    """A framed board on the north wall."""
    y = W - .16 - .012 if y is None else y
    for s in (-1, 1):
        box((x + s*(w/2 + t/2), y - .012, z), (t, .035, h + 2*t), mat, col, .008)
        box((x, y - .012, z + s*(h/2 + t/2)), (w, .035, t), mat, col, .008)
    plate(name, [(x + w/2, y, z - h/2), (x - w/2, y, z - h/2), (x - w/2, y, z + h/2), (x + w/2, y, z + h/2)][1:2] + [(x + w/2, y, z - h/2), (x + w/2, y, z + h/2), (x - w/2, y, z + h/2)], z_)


def pendant(x, y, z0, z):
    cyl((x, y, z + .20), (x, y, z0), .004, "matt", 0x1a1c1e, seg=6)
    lathe([(.0, 0), (.05, 0), (.05, .02), (.012, .035), (0, .035)], "brass", 0xd9ae5a, 16, (x, y, z0 - .035))
    lathe([(.215, 0), (.21, .012), (.14, .09), (.055, .15), (.04, .20), (.022, .23), (0, .235)], "gel", NAVY, 32, (x, y, z))
    lathe([(0, .195), (.036, .19), (.052, .145), (.136, .085), (.206, .008), (.213, .001)], "satin", 0xfaf2e0, 32, (x, y, z))
    lathe([(0, .19), (.03, .17), (.03, .13)], "brass", 0xd9ae5a, 14, (x, y, z))
    with zone("glow"):
        lathe([(0, 0), (.026, .008), (.042, .035), (.040, .065), (.022, .10), (.018, .12), (0, .12)], "glow", 0xffc47c, 16, (x, y, z + .03))
    LIGHTS.append(("spot", world((x, y, z + .03)), 150, (1, .74, .46), .035)); LIGHTS.append(("point", world((x, y, z + .45)), 42, (1, .76, .5), .12))


LIGHTS = []                                                  # kind, place, watts, colour, size: only for the baked light


def stove(x, y):
    with at(x, y, 0):
        box((0, 0, .015), (1.0, 1.0, .03), "stone", 0xc8beb0, .01)
        for sx in (-.2, .2):
            for sy in (-.17, .17):
                tube([(sx, sy, .03), (sx*.92, sy*.92, .12), (sx*.8, sy*.8, .17)], [.016, .020, .028], "iron", 0x24272a, 8)
        box((0, 0, .47), (.50, .42, .62), "iron", 0x24272a, .018)
        box((0, 0, .80), (.58, .50, .035), "iron", 0x24272a, .012)
        box((0, 0, .165), (.56, .48, .03), "iron", 0x24272a, .012)
        for s in (-1, 1):
            box((s*.155, -.218, .47), (.05, .02, .44), "iron", 0x2d3135, .008)
        for z in (.275, .665):
            box((0, -.218, z), (.36, .02, .05), "iron", 0x2d3135, .008)
        box((0, -.10, .47), (.27, .20, .35), "matt", 0x120c09, .001)
        with zone("glow"):
            add("glow", [(-.13, -.203, .31), (.13, -.203, .31), (.13, -.203, .635), (-.13, -.203, .635)], [(0, 1, 2, 3)], 0xff5a14, uv=[[(0, 0), (1, 0), (1, 1), (0, 1)]], smooth=0)
        for q in (-.07, .0, .07):
            box((q, -.216, .47), (.012, .01, .35), "iron", 0x2d3135, .003)
        tube([(.21, -.235, .50), (.21, -.27, .50), (.21, -.27, .42)], .007, "brass", 0xd9ae5a, 8)
        tube([(0, .05, .81), (0, .05, 1.8), (0, .05, 3.1), (0, .0, 4.6)], .068, "iron", 0x24272a, 18)
        lathe([(.075, 0), (.085, .015), (.075, .03)], "iron", 0x2d3135, 18, (0, .05, 1.35))
        LIGHTS.append(("point", world((0, -.42, .46)), 34, (1, .36, .09), .12))
    with at(x + .78, y + .12, 0):                            # basket of logs
        k = 0
        for r in range(3):
            for c in range(4 - r % 2):
                a = rng.uniform(.045, .06)
                q = (-.17 + c*.115 + (r % 2)*.055, rng.uniform(-.02, .02), .06 + r*.098)
                tube([(q[0], q[1] - .16, q[2]), (q[0] + rng.uniform(-.01, .01), q[1] + .16, q[2])], a, "bark", 0xd8c8b4, 9, caps=False)
                for s, f in ((-.161, 1), (.161, 0)):
                    lathe([(0, 0), (a, 0)] if f else [(a, 0), (0, 0)], "oak", 0xf0cf9c, 9, (q[0], q[1] + s, q[2]), R("X", 90))


def trophies(x0, x1):
    """A glazed cupboard on the north wall."""
    y1, d, h = W - .185, .34, 1.98
    xm, w = (x0+x1)/2, x1 - x0
    for x in (x0 + .02, x1 - .02):
        box((x, y1 - d/2, h/2), (.04, d, h), "varnish", 0xffdcb2, .006)
    for z in (.05, .74, 1.96):
        box((xm, y1 - d/2, z), (w, d + (.03 if z != .05 else 0), .04), "varnish", 0xffdcb2, .006)
    box((xm, y1 - .008, h/2), (w - .06, .015, h - .06), "paint", 0x22485e, .001)
    for s in (-1, 1):
        box((xm + s*w/4, y1 - d + .012, .40), (w/2 - .05, .024, .62), "varnish", 0xffe2c0, .006)
        lathe([(0, 0), (.014, .004), (.008, .016), (.015, .026), (0, .034)], "brass", 0xe0b04a, 10, (xm + s*.05, y1 - d, .44), R("X", 90))
        for x in (xm + s*.022, xm + s*(w/2 - .045)):
            box((x, y1 - d + .012, 1.35), (.04, .024, 1.18), "varnish", 0xffe2c0, .005)
        for z in (.785, 1.915):
            box((xm + s*w/4, y1 - d + .012, z), (w/2 - .06, .024, .045), "varnish", 0xffe2c0, .005)
    with zone("glass"):
        add("glass", [(x0 + .04, y1 - d + .012, .8), (x1 - .04, y1 - d + .012, .8), (x1 - .04, y1 - d + .012, 1.9), (x0 + .04, y1 - d + .012, 1.9)], [(0, 1, 2, 3)], smooth=0)
    for z in (1.14, 1.53):
        box((xm, y1 - d/2 + .02, z), (w - .08, d - .08, .012), "gel", 0xbcd0d2, .002)
    cup = lambda s: [(0, 0), (.052*s, 0), (.054*s, .012*s), (.03*s, .03*s), (.012*s, .055*s), (.012*s, .10*s), (.02*s, .115*s), (.05*s, .14*s), (.066*s, .19*s), (.072*s, .25*s), (.069*s, .25*s), (.06*s, .19*s), (.04*s, .14*s), (0, .13*s)]
    row = [(.76, [(1.05, 0), (1.32, 1), (.98, 0), (1.25, 2)]), (1.146, [(1.1, 1), (.9, 0), (1.15, 2), (.95, 1), (1.05, 0)]), (1.536, [(1.0, 2), (1.2, 0), (.9, 1), (1.1, 0)])]
    for z, cs in row:
        for i, (s, k) in enumerate(cs):
            x = x0 + .13 + (w - .26)*(i + .5)/len(cs)
            y = y1 - d/2 + .03*(i % 2)
            box((x, y, z + .022), (.12*s, .12*s, .044), "satin", 0x1c1512, .006)
            m, c = (("steel", 0xe4e2dc), ("brass", 0xe8b850), ("steel", 0xd8d4c8))[k]
            lathe(cup(s*(1.12 if k == 1 else 1)), m, c, 24, (x, y, z + .044))
            if k != 2:
                q = s*(1.12 if k == 1 else 1)
                for e in (-1, 1):
                    tube([(x + e*.058*q, y, z + .044 + .165*q), (x + e*.098*q, y, z + .044 + .18*q), (x + e*.102*q, y, z + .044 + .225*q), (x + e*.068*q, y, z + .044 + .235*q)], .0045*q, m, c, 7)


def half_model(x, y, z, l, col, turn):
    """Half a hull on a varnished board."""
    with at(x, y, z, turn):
        box((0, .012, 0), (l*1.22, .022, l*.34), "varnish", 0xffd8ae, .008)
        h = boats.Hull([-1, -.6, 0, .5, 1], [.10, .24, .28, .19, .004], [.17, .15, .15, .18, .24], [-.02, -.16, -.24, -.20, .16], (.85, 1.1))
        k = l/2
        for t0, t1, c in ((0, .62, 0x7a1d14), (.62, .66, 0xf0ede4), (.66, 1, col)):
            sheet([[(q[0]*k, -.001 - q[1]*k, q[2]*k) for q in (h.p(a, t) for t in np.linspace(t0, t1, 4 if t1 - t0 > .1 else 2))] for a in np.linspace(-1, 1, 17)], "gel", c, smooth=60, flip=True)
        add("varnish", [(a*k, -h.b(a)*k, h.s(a)*k) for a in np.linspace(-1, 1, 17)] + [(1*k, 0, h.s(1)*k), (-1*k, 0, h.s(-1)*k)], [tuple(range(19))], 0xffe2c0, smooth=0)
        prism([(-.10*k, -.40*k), (.12*k, -.42*k), (.16*k, -.2*k), (-.12*k, -.2*k)], -.02, 0, "gel", 0x7a1d14, R("X", 90))


FLAGS = [((0xf4f1e6, 0x1f4e96), "v"), ((0xc9291c, 0), ""), ((0xf2c21c, 0), ""), ((0x1f4e96, 0xf4f1e6), "p"), ((0x1c1e20, 0xf2c21c), "h"), ((0xf4f1e6, 0xc9291c), "q"), ((0xf2c21c, 0x1f4e96), "v"), ((0x1f4e96, 0), ""), ((0xc9291c, 0xf4f1e6), "p"), ((0xf2c21c, 0xc9291c), "d")]


def bunting(a, b, n, s=.21, sag=.16):
    """Signal flags on a line under the beams."""
    a, b = Vector(a), Vector(b)
    f = lambda t: a.lerp(b, t) - Vector((0, 0, sag*4*t*(1-t)))
    tube([f(t) for t in np.linspace(0, 1, 13)], .0035, "matt", 0xe8e2d2, 5)
    d = (b - a).normalized()
    for i in range(n):
        (c1, c2), k = FLAGS[i % len(FLAGS)]
        p = f((i + .5)/n)
        sw = .03*math.sin(i*1.9)
        side = d.cross(Vector((0, 0, 1)))
        m = 6
        G = [[p + d*(u - .5)*s*1.25 - Vector((0, 0, v*s)) + side*(sw*v + .012*math.sin(u*5 + i)*v) for u in np.linspace(0, 1, m + 1)] for v in np.linspace(0, 1, m + 1)]
        V, F, C = [], [], []

        def face(pts, two):
            F.append(tuple(range(len(V), len(V) + len(pts))))
            V.extend(pts)
            C.extend([lin(c2 if two else c1)]*len(pts))
        for vi in range(m):
            for ui in range(m):
                U, Q = (ui + .5)/m, (vi + .5)/m
                q = [G[vi][ui], G[vi][ui+1], G[vi+1][ui+1], G[vi+1][ui]]
                if k == "d" and ui + vi == m - 1:            # the diagonal runs through this one
                    face([q[0], q[1], q[3]], False)
                    face([q[1], q[2], q[3]], True)
                else:
                    face(q, dict(v=U > .5, h=Q > .5, p=1/3 < U < 2/3 and 1/3 < Q < 2/3, q=(U > .5) != (Q > .5), d=U + Q > 1).get(k, False))
        add("canvas", V, F, np.array(C), smooth=60, jitter=False)


def inside():
    with zone("inside"):
        put("sofa_02", 2700, .72, 3.15, 0, 90, 1.12)
        put("mid_century_lounge_chair", 3600, 3.15, 4.55, 0, -55, .92)
        club_table(6.55, 4.35)
        with at(6.0, 3.75, 3.42, 90, R("X", 180)):          # a varnished rowing boat hangs under the roof
            boats.tender(varn=True)
        for y in (2.75, 4.75):
            for x in (5.55, 6.45):
                tube([(x, y, 3.1), (x + (.1 if x > 6 else -.1), y, 3.4), (x + (.1 if x > 6 else -.1), y, 4.4)], .009, "matt", 0xe8e2d2, 6)
            tube([(5.55, y, 3.1), (5.8, y, 2.95), (6.2, y, 2.95), (6.45, y, 3.1)], .014, "canvas", 0x24506b, 6)
        # rug
        P = [[(.95 + 2.9*i/12, 1.75 + 3.3*j/8, .006 + .002*math.sin(i*1.3 + j)) for j in range(9)] for i in range(13)]
        c = np.array([lin(0x24465c if min(i, 12-i) in (0,) or min(j, 8-j) in (0,) else 0xd8ccb0 if min(i, 12-i) == 1 or min(j, 8-j) == 1 else 0x8c2c20 if min(i, 12-i, j, 8-j) == 2 else 0x2a5068) for i in range(13) for j in range(9)])
        V, F, C = [], [], []
        for i in range(12):
            for j in range(8):
                m = len(V)
                V += [P[i][j], P[i+1][j], P[i+1][j+1], P[i][j+1]]
                e = min(i, 11-i, j, 7-j)
                C += [lin((0x1d3a50, 0xd6c9ab, 0x8c2c20, 0x234a62)[min(e, 3)])]*4
                F.append((m, m+1, m+2, m+3))
        add("canvas", V, F, np.array(C), smooth=0)
        # low table: planks on a trestle, with magazines and a mug
        for k in range(4):
            box((1.98, 2.75 + k*.0 + 0, 0), (.001, .001, .001), "oak", None, .0001) if False else None
            box((1.75 + k*.145, 3.2, .40), (.14, 1.05, .035), "oak", 0xcf9f6c, .008, grain=(0, 1, 0))
        for y in (2.85, 3.55):
            beam((1.72, y, 0), (1.84, y, .385), .05, .05, "timber", 0xd8b48c)
            beam((2.21, y, 0), (2.09, y, .385), .05, .05, "timber", 0xd8b48c)
            beam((1.75, y, .36), (2.18, y, .36), .05, .05, "timber", 0xd8b48c)
        beam((1.965, 2.85, .30), (1.965, 3.55, .30), .04, .06, "timber", 0xd8b48c)
        for k, (cc, a) in enumerate(((0x24506b, 12), (0xd8a21c, -9), (0xb03a22, 22))):
            box((1.93 + .02*k, 3.42 - .02*k, .422 + k*.007), (.21, .285, .006), "gel", cc, .001, R("Z", a))
        lathe([(0, .002), (.036, .003), (.040, .01), (.040, .092), (.037, .092), (.036, .02), (0, .018)], "gel", 0x9a3a22, 20, (2.02, 2.90, .418))
        for s, (x, y) in enumerate(((.62, 2.66), (.60, 3.72))):      # cushions
            for w in (1, -1):
                q = lambda a: math.copysign(abs(a)**.8, a)
                f = lambda u, v: (x + .10 + (v*.045) + w*.085*max(0, (1 - u**4)*(1 - v**4))**.45, y + u*.215*(1 - .10*(1 - v*v)), .56 + v*.20*(1 - .10*(1 - u*u)))
                sheet([[f(q(u), q(v)) for v in np.linspace(-1, 1, 9)] for u in np.linspace(-1, 1, 9)], "canvas", (0x9c3a24, 0xe6dcc4)[s], smooth=80, flip=w < 0)
        stove(1.15, 5.9)
        trophies(2.55, 4.05)
        framed("Board_notice", 5.35, 1.62, 1.75, 1.18)
        framed("Board_calendar", 7.55, 1.62, 1.75, 1.18, "paint", 0xf0ede4, .035)
        framed("Board_training", 9.70, 1.62, 1.55, 1.10, "timber", 0xe0b88c)
        box((9.70, W - .215, 1.015), (1.5, .07, .022), "timber", 0xe0b88c, .005)
        for k, c in enumerate((0xf6f4ee, 0xf2d24a, 0xf6f4ee, 0xe07a5a)):
            cyl((9.3 + k*.13, W - .215, 1.033), (9.37 + k*.13, W - .218, 1.033), .006, "matt", c, seg=8)
        box((10.2, W - .215, 1.045), (.13, .045, .035), "timber", 0xffffff, .008)
        desk()
        # wall over the desk: wind instruments, a chart
        with at(L - .172, 4.62, 1.62, -90):
            box((0, .010, 0), (.98, .022, .46), "varnish", 0xffd8ae, .01)
            for k, x in enumerate((-.31, 0, .31)):
                lathe([(.128, 0), (.140, .008), (.140, .026), (.126, .036)], "brass", 0xe0b04a, 32, (x, -.004, 0), R("X", 90))
                disc(("Dial_speed", "Dial_dir", "Dial_baro")[k], (x, -.020, 0), .127)
        box((L - .19, 6.35, 1.60), (.03, .92, .70), "varnish", 0xffdcb2, .008)
        plate("Chart", [(L - .207, 6.35 + .42, 1.29), (L - .207, 6.35 - .42, 1.29), (L - .207, 6.35 - .42, 1.91), (L - .207, 6.35 + .42, 1.91)], "inside")
        # chart table by the window
        with at(9.9, 1.35, 0):
            box((0, 0, .77), (1.55, .86, .035), "oak", 0xcf9f6c, .008)
            for sx in (-.68, .68):
                for sy in (-.34, .34):
                    box((sx, sy, .375), (.06, .06, .75), "paint", 0xf0ede4, .008)
                box((sx, 0, .68), (.03, .62, .10), "paint", 0xf0ede4)
            for sy in (-.36, .36):
                box((0, sy, .68), (1.3, .03, .10), "paint", 0xf0ede4)
            add("matt", [(-.5, -.3, .7895), (.42, -.33, .7895), (.44, .27, .7895), (-.48, .30, .7895)], [(0, 1, 2, 3)], 0xf2eedd, smooth=0)
            plate("Table_map", [(-.46, -.27, .7905), (.39, -.295, .7905), (.41, .24, .7905), (-.44, .265, .7905)], "inside")
            tube([(-.60, -.31, .81), (-.60, .33, .81)], .022, "matt", 0xefe9d8, 12)
        put("binoculars", 2600, 10.42, 1.12, .79, 35)
        # half hulls over the sofa, a shelf of books by the door
        for k, (y, z, l, c) in enumerate(((3.72, 1.62, .78, 0xf0ede4), (4.62, 1.62, .62, 0x1f4e86), (3.72, 2.12, .62, 0x2f6a4a), (4.62, 2.12, .72, 0xe8e2d0))):
            half_model(.175, y, z, l, c, 90)
        shelf(3.42, 4.62)
        coats(7.52, 8.62)
        box((7.30, .178, 1.42), (.24, .035, .30), "satin", 0xe6e8e7, .012)
        plate("Board_settings", [(7.40, .1968, 1.29), (7.20, .1968, 1.29), (7.20, .1968, 1.55), (7.40, .1968, 1.55)], "inside")
        # clock
        lathe([(.17, 0), (.185, .01), (.185, .035), (.165, .045)], "brass", 0xe0b04a, 36, (6.45, W - .165, 2.45), R("X", 90))
        disc("Clock", (6.45, W - .195, 2.45), .168)
        PL["clock"] = world((6.45, W - .2, 2.45))
        # oars crossed high on the north wall
        for s in (-1, 1):
            boats.oar((9.7 - s*.95, W - .20 - .02*s, 2.33), (9.7 + s*1.05, W - .20 - .02*s, 2.63), 0xffd8ae)
        for x, y in ((2.6, 3.75), (6.0, 3.75), (9.7, 3.9)):
            pendant(x, y, RIDGE - .32, 2.28)
        for x in (4.725, 7.275):
            bunting((x, .35, H - .14), (x, W - .35, H - .14), 18)
        potted(10.95, 6.95)
        # a round lifebuoy with the club's name, a sail bag, a crate
        for x, y, l, c in ((7.55, .62, 1.55, 0x1f4e86), (7.75, .345, 1.30, 0xd8d2c2)):        # rolled sails in their bags
            r = .125
            lathe([(0, 0), (.03, .004), (.045, .03), (.085, .07), (r, .15), (r*1.03, .3), (r*.97, l*.5), (r*1.03, l - .3), (r, l - .12), (r*.92, l - .03), (r*.6, l), (0, l)], "canvas", c, 18, (x, y, r), R("Y", 90))
            for q in (.36, .62):
                tube([(x + l*q, y + r*1.05*math.cos(w), r + r*1.05*math.sin(w)) for w in np.linspace(-.6, math.pi + .6, 13)], .009, "canvas", 0x20242a, 6)
            tube([(x + l*.36, y, 2*r + .006), (x + l*.40, y + .01, 2*r + .05), (x + l*.49, y + .03, 2*r + .075), (x + l*.58, y + .01, 2*r + .05), (x + l*.62, y, 2*r + .006)], .010, "canvas", 0x20242a, 6)


def potted(x, y):
    for n, V, F, U in ph("potted_plant_02", 9000, ("leaves", "_pot")):
        with at(x, y, 0, 40):
            add(n, V, F, None, uv=U, smooth=45)


def shelf(x0, x1):
    y0, d = .185, .26
    xm, w = (x0+x1)/2, x1 - x0
    for x in (x0 + .015, x1 - .015):
        box((x, y0 + d/2, .86), (.03, d, 1.72), "paint", 0xf0ede4, .005)
    box((xm, y0 + .008, .86), (w, .012, 1.70), "paint", 0xd8d6cc, .002)
    cols = [0x24506b, 0x8c2c20, 0xd8a21c, 0x2f6a4a, 0xe8e0cc, 0x3a3230, 0x6b2f4a, 0x1f7a8c, 0xc96a2c, 0xb8b2a4]
    for k, z in enumerate((.05, .42, .79, 1.16, 1.53)):
        box((xm, y0 + d/2, z), (w - .06, d, .026), "paint", 0xf0ede4, .005)
        if k == 4:
            continue
        x = x0 + .05
        while x < x1 - .10:
            b = rng.uniform(.018, .05)
            h = rng.uniform(.20, .29)
            if rng.random() < .1:
                x += rng.uniform(.05, .14)
                continue
            c = np.array(lin(int(rng.choice(cols))))*rng.uniform(.8, 1.1)
            box((x + b/2, y0 + .02 + .09, z + .013 + h/2), (b - .002, .18, h), "satin", tuple(c), .003, R("Y", 0 if rng.random() < .85 else 5))
            x += b
    box((xm, y0 + d/2, 1.72), (w + .03, d + .03, .03), "paint", 0xf0ede4, .008)
    # a ship's bell on top, brass
    lathe([(.105, 0), (.10, .012), (.075, .06), (.062, .12), (.045, .155), (0, .165)], "brass", 0xe8b850, 28, (xm + .28, y0 + .14, 1.735))
    lathe([(0, 0), (.02, .012), (0, .03)], "brass", 0xe8b850, 10, (xm + .28, y0 + .14, 1.90))


def coats(x0, x1):
    box(((x0+x1)/2, .185, 1.72), (x1 - x0, .025, .11), "varnish", 0xffd8ae, .006)
    n = 5
    for i in range(n):
        x = x0 + .12 + (x1 - x0 - .24)*i/(n-1)
        tube([(x, .19, 1.72), (x, .25, 1.715), (x, .265, 1.755)], .007, "brass", 0xd9ae5a, 8)
    for i, a in ((0, 4), (1, -5), (3, 3)):
        x = x0 + .12 + (x1 - x0 - .24)*i/(n-1)
        put("life_jacket", 2600, x, .285, 1.28, 180 + a, .80, R("X", -4))


# ---------------------------------------------------------------- outside
LIVE = (11.6, 7.3, -118)                                     # the rigged ILCA the player sails: place, and where its bow points (into the wind)
WINDTO = 62                                                  # the wind blows toward this, degrees from east


DINGHIES = []


def wall_lamp(x, y, z, turn):
    with at(x, y, z, turn):
        for n, V, F, U in ph("industrial_wall_lamp", 2600):
            if n.endswith("glass"):
                with zone("glow"):
                    add("glow", V, F, 0xffc27a, uv=[np.asarray(u) for u in U], smooth=60)
            else:
                add(n, V, F, None, uv=U, smooth=45)
        LIGHTS.append(("point", world((0, -.24, 0)), 20, (1, .70, .40), .06))


def buoy(x, y, col, h=.95, r=.36, lying=False):
    q = R("Y", 90) if lying else None
    with at(x, y, r + .02 if lying else 0, rng.uniform(0, 360), q):
        lathe([(0, 0), (r*.8, .0), (r*.97, .04), (r, .10), (r*1.0, h*.5), (r, h - .10), (r*.97, h - .04), (r*.8, h), (0, h)], "satin", col, 26)
        for z in (.12, h - .12):
            lathe([(r*1.004, z - .02), (r*1.012, z), (r*1.004, z + .02)], "satin", 0x2a2e31, 26)
        ring((0, 0, h + .02), .05, .010, "matt", 0x2a2e31, R("X", 90), 12)


def bench(x, y, turn):
    with at(x, y, YARD + .005, turn):
        for sx in (-.72, .72):
            tube([(sx, .26, 0), (sx, .22, .25), (sx, .20, .42), (sx, -.20, .42), (sx, -.27, .22), (sx, -.24, 0)], .019, "iron", 0x1f2a30, 8)
            tube([(sx, .20, .42), (sx, .30, .86)], .019, "iron", 0x1f2a30, 8)
            tube([(sx, .27, .64), (sx, .0, .66), (sx, -.22, .62), (sx, -.20, .42)], .016, "iron", 0x1f2a30, 8)
        for k in range(5):
            box((0, -.19 + k*.092, .45), (1.68, .078, .028), "wood", 0xd8b890, .007)
        for k in range(3):
            box((0, .235 + k*.035, .56 + k*.115), (1.68, .025, .085), "wood", 0xd8b890, .007, R("X", -16))


def bike(x, y, turn, col, lean=7):
    with at(x, y, YARD + .02, turn, R("X", lean)):
        r = .335
        a, b = (-.52, 0, r), (.53, 0, r)
        for c in (a, b):
            ring(c, r - .012, .017, "matt", 0x191b1d, R("X", 90), 30)
            ring(c, r - .040, .008, "steel", 0xc4c8c8, R("X", 90), 30)
            for k in range(14):
                w = 2*math.pi*k/14
                tube([(c[0], (.02 if k % 2 else -.02), c[2]), (c[0] + (r-.04)*math.cos(w), 0, c[2] + (r-.04)*math.sin(w))], .0016, "steel", 0xc4c8c8, 4, caps=False)
            cyl((c[0], -.05, c[2]), (c[0], .05, c[2]), .016, "steel", 0xc4c8c8, seg=8)
        bb, seat, head, fork = (-.08, 0, .29), (-.22, 0, .80), (.36, 0, .80), (.40, 0, .66)
        T = lambda *p, q=.014: tube(p, q, "gel", col, 8)
        T(bb, seat); T(bb, fork, q=.017); T((-.215, 0, .76), head, q=.013); T(head, fork, q=.017)
        for s in (-.05, .05):
            T((a[0], s, a[2]), (bb[0], s*.6, bb[2]), q=.009); T((a[0], s, a[2]), (-.21, s*.4, .74), q=.008)
            tube([(.395, s*.8, .66), (.44, s, .5), (b[0], s, b[2])], .010, "gel", col, 7)
        T(head, (.335, 0, .92), q=.011)
        tube([(.12, -.29, .98), (.24, -.27, .99), (.35, -.12, .955), (.345, 0, .94), (.35, .12, .955), (.24, .27, .99), (.12, .29, .98)], .010, "steel", 0xc4c8c8, 8)
        for s in (-1, 1):
            tube([(.10, s*.293, .978), (.20, s*.278, .987)], .016, "matt", 0x4a2c1a, 8)
        cyl((-.22, 0, .80), (-.235, 0, .92), .011, "steel", 0xc4c8c8, seg=8)
        P = [[(-.37 + .28*t, s*(.085*(1 - t)**.8 + .018), .935 + .02*(1 - 2*abs(t - .5)) - .025*abs(s)**2 + .02*(1-t)) for s in np.linspace(-1, 1, 7)] for t in np.linspace(0, 1, 7)]
        sheet(P, "matt", 0x4a2c1a, smooth=80, flip=True); sheet([[(p[0], p[1], p[2] - .03) for p in q] for q in P], "matt", 0x2a1a10, smooth=80)
        lathe([(.095, -.004), (.10, 0), (.095, .004)], "steel", 0x9ea3a5, 24, (bb[0], -.055, bb[2]), R("X", 90)); ring((bb[0], -.055, bb[2]), .078, .006, "steel", 0x9ea3a5, R("X", 90), 22)
        for s, w in ((-1, 40), (1, 220)):
            e = (bb[0] + .165*math.cos(math.radians(w)), s*.085, bb[2] + .165*math.sin(math.radians(w)))
            tube([(bb[0], s*.065, bb[2]), (e[0], s*.075, e[2])], .008, "steel", 0xb0b4b6, 6)
            box((e[0], s*.125, e[2]), (.09, .075, .018), "matt", 0x1a1c1e, .004)
        for c, a0, a1 in ((a, 20, 200), (b, 40, 190)):       # mudguards
            q = [(c[0] + (r+.022)*math.cos(math.radians(w)), 0, c[2] + (r+.022)*math.sin(math.radians(w))) for w in np.linspace(a0, a1, 14)]
            sheet([[(p[0], -.026, p[2] - .004), (p[0], 0, p[2] + .004), (p[0], .026, p[2] - .004)] for p in q], "gel", col, smooth=80)
            sheet([[(p[0], -.026, p[2] - .006), (p[0], 0, p[2] + .002), (p[0], .026, p[2] - .006)] for p in q], "gel", col, smooth=80, flip=True)
        # a wicker basket and a carrier
        for s in (-.05, .05):
            tube([(-.24, s, .70), (-.62, s, .70), (a[0], s, a[2])], .005, "steel", 0x9ea3a5, 6)
        tube([(-.10, .02, .28), (-.14, .17, .012)], .007, "steel", 0x9ea3a5, 6)


def outside():
    with zone("yard"):
        # the player's boat stands on this; the game puts the boat itself there
        with at(LIVE[0], LIVE[1], ground(*LIVE[:2]) + .01, LIVE[2]):
            boats.trolley()
        PL["live"] = (LIVE[0], LIVE[1], ground(*LIVE[:2]) + .53, LIVE[2])
        # covered ILCAs
        for i, (x, c, s) in enumerate(((18.6, 0x2a5a8a, 0xc2281c), (20.9, 0x8f979b, 0x1b5fa8), (23.2, 0x2a5a8a, 0x2c7a46), (25.5, 0xa8322a, 0xc2281c), (27.8, 0x3f6b58, 0xd9a514))):
            z = ground(x, 13.6)
            DINGHIES.append(("dinghy", x, round(13.6 + .15*math.sin(i*2), 3), 90 + (-4, 3, -2, 5, 0)[i], round(z, 3), c))
        # one without its cover on trestles, for looking at the parts
        with at(7.1, 13.0, ground(7.1, 13), 96):
            for x in (-1.15, 1.05):
                for sy in (-.42, .42):
                    for sx in (-.20, .20):
                        beam((x + sx, sy, 0), (x + sx*.12, sy*.93, .74), .045, .07, "wood", 0xe0c090)
                    beam((x - .14, sy*.97, .28), (x + .14, sy*.97, .28), .03, .06, "wood", 0xe0c090)
                box((x, 0, .775), (.07, 1.25, .10), "wood", 0xe0c090)
                box((x, 0, .832), (.09, 1.0, .022), "canvas", 0x22384a, .008)
            with at(0, 0, 1.02):
                boats.ilca(stripe=0x1b5fa8, ratio=.55)
            PL["parts"] = world((0, 0, 1.15))
        # masts on brackets along the east wall
        for k, y in enumerate((10.4, 12.6, 14.8)):
            for z in (1.35, 1.75, 2.15):
                box((3.22, y, YARD + z - .06), (.42, .05, .05), "wood", 0xb9a68c)
                box((3.40, y, YARD + z - .005), (.05, .05, .10), "wood", 0xb9a68c)
            box((3.05, y, YARD + 1.78), (.05, .09, 1.1), "wood", 0xb9a68c)
        for z, x, r, c in ((1.35, 3.14, .032, 0xc4c8ca), (1.35, 3.24, .032, 0xc4c8ca), (1.35, 3.33, .026, 0x1c1f22), (1.75, 3.15, .026, 0x1c1f22), (1.75, 3.25, .032, 0xc4c8ca), (2.15, 3.17, .03, 0xc4c8ca), (2.15, 3.28, .03, 0xc4c8ca)):
            y = 9.7 + rng.random()*.5
            cyl((x, y, YARD + z + r), (x, y + 5.4, YARD + z + r), r, "steel" if c != 0x1c1f22 else "satin", c, seg=10)
            for e in (y, y + 5.4):
                cyl((x, e - .02, YARD + z + r), (x, e + .02, YARD + z + r), r*1.05, "satin", 0x17191b, seg=10)
        # Optimists on a rack
        with at(20.4, 5.7, ground(20.4, 5.7), 8):
            for x in (-1.55, 0, 1.55):
                for y in (-.75, .75):
                    box((x, y, .95), (.09, .09, 1.9), "wood", 0xcdb491)
                for z in (.42, 1.22):
                    box((x, 0, z), (.07, 1.6, .10), "wood", 0xcdb491)
            for y in (-.75, .75):
                box((0, y, 1.86), (3.3, .07, .09), "wood", 0xcdb491)
        PL["opti"] = []
        for i, (dx, z, c) in enumerate(((-.0, .62, 0xf2f2ee), (0, 1.42, 0xd8a21c), (0, 2.08, 0x2f7f8e))):
            with at(20.4, 5.7, ground(20.4, 5.7) + z, 8 + (2, -3, 4)[i]):
                boats.optimist(c)
        for x, y, c, l in ((17.6, 2.1, 0xf0641c, False), (18.55, 1.75, 0xf0641c, False), (18.1, 2.95, 0xf2c21c, False), (19.6, 2.5, 0xf2c21c, True)):
            with at(0, 0, YARD + .0):
                buoy(x, y, c, lying=l)
        for x, y, a in ((-17.0, 5.3, 12), (16.9, 18.0, -30)):
            put("wooden_picnic_table", 4200, x, y, ground(x, y), a)
        bench(-6.6, 2.35, 180); bench(2.2, 2.6, 180) if False else None
        bench(-15.2, 2.3, 180)
        with at(0, JY + .62, DECK - YARD):
            bench(0, 1.35, 180) if False else None
        # lifebuoys
        for x, y, z, a, h in ((4.6, 1.15, YARD, 0, 1.5), (JX + .22, -6.4, .4, 90, 1.5)):
            with at(x, y, z, a):
                if z == YARD:
                    box((0, .06, .85), (.10, .10, 1.7), "paint", WHITE, .01)
                    box((0, .02, 1.22), (.62, .035, .72), "paint", 0xc9291c, .01)
                    box((0, .02, 1.63), (.76, .22, .04), "paint", WHITE, .01, R("X", 12))
                put("lifebuoy", 3600, 0, -.06 if z == YARD else -.02, 1.22 if z == YARD else .66, 0, .72)
        bike(4.05, 8.6, 96, 0x24506b)
        bike(4.75, 8.75, 88, 0x9c2f22, -6)
        # the board with today's wind
        put("standing_chalkboard_01", 1100, .35, 5.35, ground(.35, 5.35), 22, .86, swap={"p.standing_chalkboard_01_board": ("matt", 0x20262a)})
        chalk()
        for x in (-8.0, -6.35, -.25, 1.4):
            put("planter_box_02", 1500, x, 5.55, YARD, 0, .98)
        crates()
        put("garden_hose_wall_mounted_01", 3200, 3.12, 9.35, YARD + 1.25, 90, .9)
        # a hand cart of fenders and rope by the jetty, coils on the quay
        for x, y, r, c, m in ((2.3, .85, .20, 0xffffff, "rope"), (-1.95, 1.25, .17, 0x2458a0, "matt"), (16.4, .95, .24, 0xffffff, "rope")):
            coil((x, y, YARD + .02), r, 8, .011, c, True, m, seed=int(x*3))
    with zone("house"):
        for x in (OX + 4.55, OX + 7.45):
            wall_lamp(x, OY - .03, FLOOR + 1.98, 0)
        wall_lamp(3.03, 11.95, FLOOR + 2.0, 90)
        # a hanging sign for the ship's bell at the steps and boots by the door
        put("rubber_boots", 5200, OX + 8.1, OY - .42, FLOOR, 160, .95)
        for x in (OX + 1.1, ):
            pass
        for x, y, a in ((OX + 1.45, OY - .95, -65), (OX + 2.75, OY - .95, 245)):
            deckchair(x, y, FLOOR, a)
        with at(OX + 2.1, OY - .85, FLOOR):
            lathe([(0, 0), (.16, 0), (.16, .02), (.025, .04), (.022, .52), (.10, .54), (.28, .55), (.28, .575), (0, .575)], "paint", WHITE, 24)
            lathe([(0, .002), (.032, .003), (.035, .11), (.032, .11), (.03, .01), (0, .012)], "gel", 0xf2efe6, 16, (.08, .05, .575))
        for x in (OX + 9.9,):                                # a second bench under the east window
            with at(x, OY - .42, FLOOR - YARD - .005):
                bench(0, 0, 0)
    with zone("dock"):
        put("wooden_bucket_01", 1700, 1.0, -8.95, DECK, 30, .9)
        for x, y, r, c, m in ((-.92, -4.55, .15, 0xe8e2d2, "matt"), (.95, -11.1, .16, 0x2458a0, "matt"), (-.9, -14.1, .15, 0xffffff, "rope"), (-5.6, JY + 1.95, .2, 0xffffff, "rope")):
            coil((x, y, DECK + .01), r, 7, .009, c, True, m, seed=int(y*3))
        put("metal_jerrycan", 1500, -.95, -10.3, DECK, 70)
        with at(-3.4, JY + 2.10, DECK - YARD - .005):          # beside the way out to the head, not across it
            bench(0, 0, 0)
        ropes()


def chalk():
    # the front board of the A-frame leans back a little
    with at(.35, 5.35, ground(.35, 5.35), 22, scale=.86):
        a = math.radians(11.3)
        n = Vector((0, -math.cos(a), math.sin(a)))
        c0 = Vector((.01, -.300, .30)) + n*.016
        u = Vector((0, math.sin(a), math.cos(a)))
        w, h = .37, 1.06
        plate("Board_wind", [c0 + Vector((-w, 0, 0)), c0 + Vector((w, 0, 0)), c0 + Vector((w, 0, 0)) + u*h, c0 + Vector((-w, 0, 0)) + u*h])


def deckchair(x, y, z, turn):
    with at(x, y, z, turn):
        for s in (-.27, .27):
            beam((-.42, s, .02), (.40, s, .92), .022, .042, "varnish", 0xffe2b8, up=(0, 1, 0))
            beam((.36, s*.9, .02), (-.36, s*.9, .52), .022, .042, "varnish", 0xffe2b8, up=(0, 1, 0))
        for p in ((-.36, .52), (.38, .90), (.36, .03), (-.41, .03)):
            cyl((p[0], -.28, p[1]), (p[0], .28, p[1]), .013, "varnish", 0xffe2b8, seg=8)
        n = 9
        V, F, C = [], [], []
        for i in range(12):
            for j in range(n):
                k = len(V)
                for ii, jj in ((i, j), (i, j+1), (i+1, j+1), (i+1, j)):
                    t = ii/12
                    V.append((-.36 + .74*t, -.22 + .44*jj/n, .52 + .38*t - .30*math.sin(math.pi*t)*(1 - .25*t)))
                F.append((k, k+1, k+2, k+3))
                C += [lin(0xf0ede2 if j % 2 else NAVY)]*4
        add("canvas", V, F, np.array(C), smooth=80)
        add("canvas", np.array(V) - [0, 0, .003], [f[::-1] for f in F], np.array(C), smooth=80)


def crates():
    put("wooden_crate_01", 1500, 8.55, 13.9, ground(8.55, 13.9), 75)
    put("plastic_crate_02", 1700, -1.9, 1.9, YARD + .01, 15)
    put("plastic_crate_02", 1700, 5.6, 11.6, ground(5.6, 11.6), 80, 1.0)
    for k in range(3):                                       # fenders in the crate
        with at(-1.9, 1.9 - .10 + k*.10, YARD + .17, 15, R("Y", 90)):
            lathe([(0, -.2), (.05, -.19), (.065, -.12), (.065, .12), (.05, .19), (0, .2)], "satin", (0xe8e9e6, 0x1f4e86, 0xe8e9e6)[k], 12)


def ropes():
    """Mooring lines from the boats to the cleats."""
    def line(a, b, sag=.15, c=0xe8e2d2, r=.009):
        a, b = Vector(a), Vector(b)
        tube([a.lerp(b, t) - Vector((0, 0, sag*4*t*(1-t))) for t in np.linspace(0, 1, 9)], r, "matt", c, 6)
    for (n, x, y, a) in BOATS:
        s = 1 if x > 0 else -1
        z = DECK + .06
        if n == "sloop":
            line((x - s*2.75, y, .84), (s*(JX - .22), y + 1.3, z)); line((x - s*2.75, y, .84), (s*(JX - .22), y - 1.2, z))
            line((x + s*2.4, y - .8, .66), (s*(JX + 5.2), min([f for f, q in FING if q == s], key=lambda f: abs(f - y + 1.5)) + .3, z), .1)
        elif n == "day":
            line((x - s*2.4, y, .66), (s*(JX - .22), y + 1.0, z), c=0xd8c9a4); line((x - s*2.4, y, .66), (s*(JX - .22), y - .9, z), c=0xd8c9a4)
        elif n == "rib":
            line((x + s*.2 - s*2.2, y, .55), (s*(JX - .22), y + 1.0, z), c=0x2458a0)
        elif n == "tender":
            line((x, y + 1.35, .52), (x - .3, JY + 2.3, z), .05)


# name, place, heading of the bow in degrees from east. The bow points at the jetty
BOATS = [("sloop", 5.3, -13.4, 180), ("sloop", -5.3, -13.5, 0), ("day", 4.45, -5.4, 180), ("rib", -4.35, -5.2, 0), ("sloop", -5.3, -20.6, 0), ("tender", 4.0, -22.6, -90)]
AFAR = [("sloop", 26, -46, 205), ("sloop", -33, -38, 212), ("day", -21, -30, 208), ("sloop", 47, -78, 200), ("sloop", -62, -84, 214), ("sloop", 8, -96, 207)]
