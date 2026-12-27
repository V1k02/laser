"""The clubhouse, inside and out. Local axes: x 0..12 along the front, y 0..7.5 to the back, z = 0 the floor."""
import math
import numpy as np
from kit import *
from site_ import *

L, W, H = 12.0, 7.5, 2.75
PITCH = .90                                                  # rise per metre
RIDGE = H + PITCH*W/2
T0 = .16                                                     # thickness of the walls
OX, OY = -9.0, 8.5
VER = 2.6                                                    # depth of the veranda
DOOR = (5.05, 6.95, 0.0, 2.25)


def cuts(n0, n1, holes):
    """The stretches of n0..n1 that no hole covers."""
    o, a = [], n0
    for h0, h1 in sorted(holes):
        if h0 > a:
            o.append((a, min(h0, n1)))
        a = max(a, h1)
    if a < n1:
        o.append((a, n1))
    return [(p, q) for p, q in o if q - p > 1e-4]


def wall(L, H, holes, gable=None, inside="plaster", T=.16, col=CREAM):
    """Outside faces -y at y = 0. holes: (x0, x1, z0, z1). gable: height of the point over H."""
    top = H + (gable or 0)
    z, h = -.32, .148
    while z < top - .01:
        z1 = min(z + h, top)
        def span(q):
            if q <= H or not gable:
                return 0, L
            k = (q - H)/gable*L/2
            return k, L - k
        a0, b0 = span(z)
        a1, b1 = span(z1)
        zc = (z + z1)/2
        for p, q in cuts(a0, b0, [(o[0], o[1]) for o in holes if o[2] < zc < o[3]]):
            pt = max(p, a1) if p == a0 else p
            qt = min(q, b1) if q == b0 else q
            if qt < pt:
                pt = qt = (pt + qt)/2
            g = rng.uniform(.95, 1.02)
            n = max(1, round((q - p)/1.0))                  # in pieces of a metre, for the baked light
            V, F = [], []
            for i in range(n+1):
                a, b = p + (q - p)*i/n, pt + (qt - pt)*i/n
                V += [(a, -.024, z), (b, -.006, z1), (a, 0, z)]
                if i:
                    k = 3*i
                    F += [(k-3, k, k+1, k-2), (k-1, k+2, k, k-3)]
            add("clad", V, F, tuple(np.array(lin(col))*g), grain=(1, 0, 0), smooth=0)
        z = z1
    if not inside:
        return
    xs = sorted({0, L} | {v for o in holes for v in o[:2]})
    zs = sorted({0, H} | {max(0, v) for o in holes for v in o[2:]})
    V, F = [], []
    for x0, x1 in zip(xs, xs[1:]):
        for z0, z1 in zip(zs, zs[1:]):
            if any(o[0] <= x0 and o[1] >= x1 and o[2] <= z0 and o[3] >= z1 for o in holes):
                continue
            k = len(V)
            V += [(x0, T, z0), (x0, T, z1), (x1, T, z1), (x1, T, z0)]
            F.append((k, k+1, k+2, k+3))
    if gable:
        k = len(V)
        V += [(0, T, H), (L/2, T, H + gable), (L, T, H)]
        F.append((k, k+1, k+2))
    with zone("inside"):
        add(inside, V, F, 0xf3ecdc, smooth=0)
        wains(L, holes, T)


def wains(L, holes, T, h=1.02, col=0x7f9aa0):
    """Painted boards to waist height with a rail on top, and a skirting board."""
    for a, b in cuts(T, L - T, [(o[0] - .09, o[1] + .09) for o in holes if o[2] < .5]):
        n = max(1, round((b - a)/.115))
        w = (b - a)/n
        X = [a]
        Y = [T + .014]
        for i in range(n):
            x = a + i*w
            X += [x + .004, x + w - .004, x + w]
            Y += [T + .022, T + .022, T + .014]
        P = [[(x, y, z) for x, y in zip(X, Y)] for z in (.10, h)]
        sheet(P, "wains", col, flip=True, smooth=0, grain=(0, 0, 1))
        box(((a+b)/2, T + .022, h + .018), (b - a, .048, .036), "paint", col, .008)
        box(((a+b)/2, T + .018, .055), (b - a, .036, .11), "paint", col, .008)


def window(x0, x1, z0, z1, nx=2, nz=3, T=.16, shut=True, col=WHITE, room="inside"):
    """Casing, sill, sashes with glazing bars, glass. Shutters on the outside."""
    w, h, cx, cz = x1 - x0, z1 - z0, (x0+x1)/2, (z0+z1)/2
    for x in (x0 - .045, x1 + .045):
        box((x, -.028, cz), (.09, .04, h + .02), "paint", col)
        with zone(room):
            box((x, T + .014, cz), (.09, .028, h), "paint", col)
    box((cx, -.030, z1 + .055), (w + .24, .046, .11), "paint", col)
    box((cx, -.055, z1 + .118), (w + .30, .10, .022), "paint", col)
    box((cx, -.05, z0 - .025), (w + .26, .15, .05), "paint", col, .01)
    with zone(room):
        box((cx, T + .014, z1 + .045), (w + .18, .028, .09), "paint", col)
        box((cx, T + .05, z0 - .018), (w + .22, .16, .036), "paint", col, .01)
    for x in (x0 + .012, x1 - .012):                         # reveals
        box((x, T/2, cz), (.024, T, h), "paint", col, .002)
    for z in (z0 + .012, z1 - .012):
        box((cx, T/2, z), (w, T, .024), "paint", col, .002)
    y = T*.45
    for x in (x0 + .05, x1 - .05, cx):
        box((x, y, cz), (.055, .045, h - .04), "paint", col)
    for z in (z0 + .05, z1 - .05):
        box((cx, y, z), (w - .04, .045, .055), "paint", col)
    half = w/2
    for k in range(2):
        for i in range(1, nx):
            box((x0 + k*half + half*i/nx, y, cz), (.022, .03, h - .1), "paint", col, .004)
    for j in range(1, nz):
        box((cx, y, z0 + h*j/nz), (w - .1, .03, .022), "paint", col, .004)
    with zone("glass"):
        add("glass", [(x0 + .03, y, z0 + .03), (x1 - .03, y, z0 + .03), (x1 - .03, y, z1 - .03), (x0 + .03, y, z1 - .03)], [(0, 1, 2, 3)], smooth=0)
    if shut:
        sw = w/2*.92
        for s in (-1, 1):
            c = cx + s*(w/2 + .10 + sw/2)
            for q in (-sw/2 + .035, sw/2 - .035):
                box((c + q, -.052, cz), (.07, .034, h + .02), "paint", NAVY)
            for z in (z0 + .03, cz, z1 - .03):
                box((c, -.052, z), (sw - .1, .034, .075), "paint", NAVY)
            for z in np.arange(z0 + .095, z1 - .07, .052):
                if abs(z - cz) > .055:
                    box((c, -.052, z), (sw - .135, .008, .052), "paint", NAVY, .002, R("X", -32))


def slope(e0, e1, up, rows, T=.05, clip=None):
    """A tiled slope. e0 to e1: along the eaves, left to right as seen from outside. up: from the eaves to the top."""
    e0, e1, up = Vector(e0), Vector(e1), Vector(up)
    n = (e1 - e0).cross(up).normalized()
    t = MATS["roof"]["tile"]
    for r in range(rows):
        a, b = up*(r/rows), up*((r+1)/rows)
        lo, hi = n*.034, n*.006
        p = [e0 + a, e1 + a, e1 + b, e0 + b]
        if clip:
            p = clip(r/rows, (r+1)/rows)
            if not p:
                continue
        ax = (e1 - e0).normalized()
        U = lambda q, v: ((q - e0).dot(ax)/t, v)
        v0, v1 = r/8, (r+1)/8
        m = max(1, round((p[1] - p[0]).length/1.2))
        V, F, uv = [], [], []
        for i in range(m+1):
            V += [p[0].lerp(p[1], i/m) + lo, p[3].lerp(p[2], i/m) + hi, p[0].lerp(p[1], i/m)]
            if i:
                k = 3*i
                F += [(k-3, k, k+1, k-2), (k-1, k+2, k, k-3)]
                a, b, c, d = V[k-3], V[k], V[k+1], V[k-2]
                uv += [[U(a, v0), U(b, v0), U(c, v1), U(d, v1)], [U(a, v0), U(b, v0), U(b, v0 + .02), U(a, v0 + .02)]]
        add("roof", V, F, uv=uv, smooth=0)


def roof():
    o, eave = .42, .46
    zc = lambda y: H + PITCH*y                               # height of the slope over the front wall line
    s = math.hypot(1, PITCH)
    for f in (1, -1):
        if f > 0:                                            # front: starts at the wall, the veranda roof carries on below
            e0, e1, up = (-o, 0.0, H + .16), (L + o, 0.0, H + .16), (0, W/2, PITCH*W/2)
            slope(e0, e1, up, round(W/2*s/.2375))
        else:
            e0, e1, up = (L + o, W + eave, H + .16 - PITCH*eave), (-o, W + eave, H + .16 - PITCH*eave), (0, -W/2 - eave, PITCH*(W/2 + eave))
            slope(e0, e1, up, round((W/2 + eave)*s/.2375))
    z = RIDGE + .19
    for x in np.arange(-o, L + o - .1, .40):                 # ridge tiles
        prof = [(x0, W/2 + .15*math.sin(w), z - .05 + .13*math.cos(w)) for x0 in (x, x + .43) for w in np.linspace(-1.35, 1.35, 7)]
        P = np.array(prof).reshape(2, 7, 3)
        P[0, :, 2] += .016
        g = rng.uniform(.75, 1.0)
        sheet(P, "satin", (.42*g, .125*g, .055*g), flip=False, smooth=80)
    # veranda roof
    vy, vz = -VER - .35, .16 + H - .44
    slope((-o, vy, vz), (L + o, vy, vz), (0, -vy, H + .16 - vz), 12)
    # the porch gable in the middle
    cx, hw, gy, gz = L/2, 2.35, vy - .16, H + 1.62
    pk = (gz - vz - .02)/hw
    yb = (gz - H - .16)/PITCH
    for sg in (1, -1):
        n = Vector((sg*pk, 0, 1)).normalized()
        top, bot = [(cx, gy, gz), (cx, yb, gz)], [(cx + sg*hw, gy, gz - pk*hw), (cx + sg*hw, vy + .02, gz - pk*hw)]
        rows = 12
        def cl(a, b):
            q = []
            for t, e in ((a, 0), (b, 1)):
                d = hw*(1 - t)
                zz = gz - pk*d
                y1 = (zz - H - .16)/PITCH if zz > H + .16 else (zz - vz)/((H + .16 - vz)/-vy) + vy
                q.append((Vector((cx + sg*d, gy, zz)), Vector((cx + sg*d, y1 + .03, zz))))
            (a0, a1), (b0, b1) = q
            return [a0, a1, b1, b0] if sg > 0 else [a1, a0, b0, b1]
        e0, e1 = (cx + sg*hw, gy, gz - pk*hw), (cx + sg*hw, yb, gz - pk*hw)
        if sg < 0:
            e0, e1 = e1, e0
        slope(e0, e1, (-sg*hw, 0, pk*hw), rows, clip=cl)
        beam((cx - sg*.02, gy - .02, gz - .02), (cx + sg*(hw + .05), gy - .02, gz - pk*(hw + .05) - .02), .035, .19, "paint", WHITE, up=(-sg*pk, 0, 1))
        beam((cx, gy + .1, gz - .09), (cx + sg*hw, gy + .1, gz - pk*hw - .09), .02, .2, "paint", CREAM, up=(-sg*pk, 0, 1))
        add("clad", [(cx, gy + .02, gz - .035), (cx + sg*hw, gy + .02, gz - pk*hw - .035), (cx + sg*hw, vy + .1, gz - pk*hw - .035), (cx, yb, gz - .035)], [(3, 2, 1, 0) if sg < 0 else (0, 1, 2, 3)], WHITE, smooth=0)
    for y in np.arange(gy, yb - .2, .4):
        prof = [(cx + .13*math.sin(w), y0, gz - .02 + .11*math.cos(w)) for y0 in (y, min(y + .42, yb)) for w in np.linspace(-1.35, 1.35, 7)]
        sheet(np.array(prof).reshape(2, 7, 3), "satin", (.36, .11, .05), flip=True, smooth=80)
    # gable of the porch: boards, a round window and the name of the club
    ty = vy + .06
    zb = vz + .06
    z = zb
    while z < gz - .2:
        k0, k1 = (gz - .08 - z)/pk, max(0, (gz - .08 - z - .148)/pk)
        g = rng.uniform(.95, 1.02)
        add("clad", [(cx - k0, ty - .024, z), (cx + k0, ty - .024, z), (cx + k1, ty - .006, z + .148), (cx - k1, ty - .006, z + .148), (cx - k0, ty, z), (cx + k0, ty, z)], [(0, 1, 2, 3), (4, 5, 1, 0)], tuple(np.array(lin(WHITE))*g), grain=(1, 0, 0), smooth=0)
        z += .148
    box((cx, ty - .02, zb - .06), (2*hw - .2, .12, .16), "paint", WHITE)
    ring((cx, ty - .05, zb + .92), .30, .035, "paint", NAVY, R("X", 90), 28)
    with zone("boards"):
        pass
    disc("Emblem", (cx, ty - .045, zb + .92), .295)
    box((cx, ty - .05, zb + .32), (2.9, .03, .34), "paint", NAVY, .01)
    plate("Sign_house", [(cx - 1.42, ty - .068, zb + .165), (cx + 1.42, ty - .068, zb + .165), (cx + 1.42, ty - .068, zb + .475), (cx - 1.42, ty - .068, zb + .475)])
    # barge boards, fascia, gutters
    for x, f in ((-o, -1), (L + o, 1)):
        for a, b in (((x, vy, vz), (x, 0, H + .16)), ((x, 0, H + .16), (x, W/2, RIDGE + .16)), ((x, W + eave, H + .16 - PITCH*eave), (x, W/2, RIDGE + .16))):
            d = Vector(b) - Vector(a)
            beam(Vector(a) + Vector((0, 0, -.07)), Vector(b) + Vector((0, 0, -.07)), .035, .20, "paint", WHITE, up=(0, -d.z, d.y) if d.y > 0 else (0, d.z, -d.y))
    for y, zz, segs in ((vy, vz, ((-o, cx - hw), (cx + hw, L + o))), (W + eave, H + .16 - PITCH*eave, ((-o, L + o),))):
        sy = -1 if y < 0 else 1
        for a, b in segs:
            box(((a+b)/2, y - sy*.0, zz - .09), (b - a, .03, .17), "paint", WHITE)
            Q = [[(x, y + sy*(.075 + .058*math.cos(w)), zz - .02 + .058*math.sin(w)) for w in np.linspace(math.pi, 2*math.pi, 7)] for x in (a, b)]
            sheet(Q, "satin", 0x8f8a80, smooth=80)
            sheet(Q, "satin", 0x8f8a80, smooth=80, flip=True)
    for x in (-o + .1, L + o - .1):
        tube([(x, vy - .075, vz - .06), (x, vy - .04, vz - .2), (x + (.32 if x < 0 else -.32), -VER + .12, vz - .42), (x + (.32 if x < 0 else -.32), -VER + .12, -.42)], .032, "satin", 0x8f8a80, 10)
    # soffit of the veranda and its rafters
    add("clad", [(-o, vy, vz - .03), (L + o, vy, vz - .03), (L + o, 0, H + .13), (-o, 0, H + .13)], [(3, 2, 1, 0)], WHITE, grain=(1, 0, 0), smooth=0)
    for x in np.arange(.1, L, .59):
        beam((x, vy + .03, vz - .10), (x, 0, H + .055), .05, .12, "paint", WHITE)
    # back overhang
    add("clad", [(-o, W + eave, H + .13 - PITCH*eave), (L + o, W + eave, H + .13 - PITCH*eave), (L + o, W, H + .13), (-o, W, H + .13)], [(0, 1, 2, 3)], WHITE, smooth=0)
    for f, x0, x1 in ((0, -o, 0), (1, L, L + o)):
        for y0, z0, y1, z1 in ((0, H + .13, W/2, RIDGE + .13), (W, H + .13, W/2, RIDGE + .13)):
            q = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)]
            add("clad", q, [(3, 2, 1, 0) if y0 == 0 else (0, 1, 2, 3)], WHITE, smooth=0)
    cupola(cx, W/2, RIDGE)
    # chimney of the stove
    box((1.15, 5.9, 5.55), (.52, .52, 2.3), "stone", 0xe2c4b0, .01)
    box((1.15, 5.9, 6.74), (.64, .64, .10), "pave", 0xe0dcd2, .015)
    lathe([(.11, 0), (.10, .22), (.12, .24)], "satin", 0x8a3a20, 14, (1.15, 5.9, 6.79))


def disc(name, c, r, n=40):
    m = np.array(_M[-1]) if False else None
    from kit import DATA, _M as MM
    m = np.array(MM[-1])
    V = np.array([(c[0] + r*math.cos(2*math.pi*k/n), c[1], c[2] + r*math.sin(2*math.pi*k/n)) for k in range(n)]) @ m[:3, :3].T + m[:3, 3]
    U = np.array([(.5 + .5*math.cos(2*math.pi*k/n), .5 + .5*math.sin(2*math.pi*k/n)) for k in range(n)])
    DATA.setdefault(("boards", "@" + name), []).append((V, [tuple(range(n))], [U], np.ones((n, 3)), 0))


def cupola(x, y, z):
    s = .52
    with at(x, y, z - .35):
        box((0, 0, .32), (2*s + .16, 2*s + .16, .66), "paint", WHITE, .012)
        box((0, 0, .68), (2*s + .26, 2*s + .26, .05), "paint", WHITE, .01)
        for sx in (-1, 1):
            for sy in (-1, 1):
                box((sx*(s - .05), sy*(s - .05), 1.05), (.10, .10, .72), "paint", WHITE)
        for k in range(4):
            with at(0, 0, 0, 90*k):
                for q in np.arange(.74, 1.36, .072):
                    box((0, -s + .05, q), (2*s - .18, .012, .078), "paint", WHITE, .003, R("X", -35))
                box((0, -s + .12, 1.05), (2*s - .18, .01, .72), "matt", 0x1b2226, .001)
        box((0, 0, 1.42), (2*s + .24, 2*s + .24, .06), "paint", WHITE, .012)
        a = s + .17
        P = lambda t: a*(1 - t)**1.25
        T = [0, .15, .35, .6, .85, 1]
        for k in range(4):
            with at(0, 0, 1.45, 90*k):
                sheet([[(-P(t), -P(t), .82*t), (P(t), -P(t), .82*t)] for t in T], "satin", 0x5f7f78, smooth=50, flip=True)
        # weather vane: a dinghy
        cyl((0, 0, 2.2), (0, 0, 3.0), .012, "iron", 0x22282c, seg=8)
        lathe([(0, 0), (.045, .03), (.045, .06), (0, .09)], "brass", 0xe0b04a, 12, (0, 0, 2.42))
        for w, t in ((0, "x"), (90, "y")):
            with at(0, 0, 2.62, w):
                cyl((-.22, 0, 0), (.22, 0, 0), .006, "iron", 0x22282c, seg=6)
        PL["vane"] = world((0, 0, 3.0))


def doors():
    x0, x1, z0, z1 = DOOR
    cx, w = (x0+x1)/2, (x1 - x0)/2
    for x in (x0 - .06, x1 + .06):
        box((x, -.03, z1/2), (.12, .05, z1), "paint", WHITE)
        with zone("inside"):
            box((x, .174, z1/2), (.12, .028, z1), "paint", WHITE)
        box((x + (.075 if x < cx else -.075), .08, z1/2), (.03, .16, z1), "paint", WHITE, .003)
    box((cx, -.035, z1 + .07), (x1 - x0 + .32, .06, .14), "paint", WHITE)
    box((cx, .08, z1 - .015), (x1 - x0, .16, .03), "paint", WHITE, .003)
    with zone("inside"):
        box((cx, .174, z1 + .06), (x1 - x0 + .24, .028, .12), "paint", WHITE)
    box((cx, .06, .012), (x1 - x0, .22, .03), "oak", 0xb08a60, .008)
    for s in (-1, 1):                                        # both leaves stand open against the wall
        with at(x0 - .02 if s < 0 else x1 + .02, -.05, 0, 180 + 12 if s < 0 else -12):
            q = w
            for x in (.055, q - .055):
                box((x, 0, z1/2 + .01), (.11, .045, z1 - .04), "paint", NAVY)
            for z, h in ((.14, .24), (.92, .11), (z1 - .08, .12)):
                box((q/2, 0, z), (q - .2, .045, h), "paint", NAVY)
            box((q/2, 0, .56), (q - .2, .02, .64), "paint", NAVY)
            box((q/2, 0, 1.55), (.028, .03, 1.18), "paint", NAVY, .004)
            for z in (1.36, 1.76):
                box((q/2, 0, z), (q - .2, .03, .028), "paint", NAVY, .004)
            with zone("glass"):
                add("glass", [(.11, 0, .97), (q - .11, 0, .97), (q - .11, 0, z1 - .14), (.11, 0, z1 - .14)], [(0, 1, 2, 3)], smooth=0)
            for sy in (-1, 1):
                tube([(q - .055, sy*.025, 1.04), (q - .055, sy*.07, 1.04), (q - .17, sy*.07, 1.04)], .010, "brass", 0xd9ae5a, 8)


def veranda():
    for a, b in zip((0, 2.4, 4.8, 7.2, 9.6), (2.4, 4.8, 7.2, 9.6, 12)):
        planks(a + .003, b - .003, -VER, .0, -.02, "x", w=.135, col=0xc2a98c)
    for y in (-VER + .05, -VER/2, -.08):
        beam((0, y, -.13), (L, y, -.13), .08, .15, "wood", 0x8b7f70)
    box((L/2, -VER - .015, -.16), (L + .04, .03, .26), "paint", WHITE)
    for x, w in ((0, -.015), (L, .015)):
        box((x + w, -VER/2, -.16), (.03, VER, .26), "paint", WHITE)
    post = [.08, 2.45, 4.02, 7.98, 9.55, L - .08]
    for x in post:
        zt = H - .44 + .02
        box((x, -VER + .09, zt/2 - .02), (.13, .13, zt), "paint", WHITE, .012)
        box((x, -VER + .09, .08), (.18, .18, .20), "paint", WHITE, .012)
        box((x, -VER + .09, zt - .14), (.18, .18, .05), "paint", WHITE, .01)
        for s in (-1, 1):
            if 0 < x + s*.5 < L:
                beam((x + s*.06, -VER + .09, zt - .52), (x + s*.46, -VER + .09, zt - .10), .06, .07, "paint", WHITE, up=(0, 1, 0))
    beam((0, -VER + .09, H - .38), (L, -VER + .09, H - .38), .13, .16, "paint", WHITE)
    for a, b in zip(post, post[1:]):
        if a == 4.02:
            continue
        rail(a + .065, b - .065, -VER + .09)
    with at(.08, 0, 0, -90):
        rail(.02, VER - .16, 0)
    with at(L - .08, 0, 0, -90):
        rail(.02, VER - .16, 0)
    # three broad steps
    for k in range(2):
        zz = -.02 - (k+1)*.155
        planks(4.15, 7.85, -VER - (k+1)*.31, -VER - k*.31, zz, "x", w=.145, col=0xc2a98c)
        box((6, -VER - (k+1)*.31 + .03, zz - .10), (3.62, .025, .13), "paint", WHITE)
    for x in (4.13, 7.87):
        prism([(-VER - .68, -.47), (-VER, -.47), (-VER, -.02), (-VER - .33, -.18), (-VER - .66, -.335)], -.02, .02, "paint", WHITE, Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0))), (x, 0, 0), smooth=0)
    # foundations
    for y in (-.03, W):
        box((L/2, y + (.05 if y < 0 else -.03), -.35), (L, .10, .5), "stone", 0xc9c2b2, .01)
    for x in (.02, L - .02):
        box((x, W/2, -.35), (.10, W, .5), "stone", 0xc9c2b2, .01)


def rail(a, b, y):
    box(((a+b)/2, y, .93), (b - a, .09, .045), "paint", WHITE, .012)
    box(((a+b)/2, y, .17), (b - a, .05, .06), "paint", WHITE)
    n = max(1, round((b - a)/.115))
    for i in range(1, n):
        box((a + (b - a)*i/n, y, .55), (.032, .032, .72), "paint", WHITE, .004)


def shell():
    win = [(1.05, 3.15, .82, 2.12), (8.85, 10.95, .82, 2.12)]
    with zone("house"):
        wall(L, H, [*win, DOOR])
        for q in win:
            window(*q)
        with at(L, 0, 0, 90):
            wall(W, H, [(1.3, 3.0, .92, 2.12)], RIDGE - H)
            window(1.3, 3.0, .92, 2.12)
        with at(L, W, 0, 180):
            wall(L, H, [])
        with at(0, W, 0, -90):
            wall(W, H, [(4.5, 6.2, .92, 2.12)], RIDGE - H)
            window(4.5, 6.2, .92, 2.12)
        for x in (0, L):                                     # corner boards
            for y in (0, W):
                box((x + (-.018 if x == 0 else .018), y + (.05 if y == 0 else -.05), H/2 - .15), (.036, .14, H + .3), "paint", WHITE)
                box((x + (.05 if x == 0 else -.05), y + (-.018 if y == 0 else .018), H/2 - .15), (.14, .036, H + .3), "paint", WHITE)
        for y in (.08, W - .08):                             # closes the wall up to the roof
            box((L/2, y, H + .07), (L - .02, .13, .18), "paint", CREAM)
        for x, sx in ((0, 1), (L, -1)):                      # and the gables: a board under the roof outside, a filling behind it, a rafter in the room
            for y in (0, W):
                g = lambda o, d: ((x + sx*o, y, H + d), (x + sx*o, W/2, RIDGE + d))
                beam(*g(-.02, .02), .05, .20, "paint", WHITE)
                beam(*g(T0/2, .05), T0, .16, "paint", CREAM)
                with zone("inside"):
                    beam(*g(T0 + .035, -.07), .07, .16, "timber", 0xd8b48c)
        for sx, x in ((-1, 0), (1, L)):                      # small vents high in the gables
            box((x + sx*.03, W/2, H + 1.9), (.05, .62, .62), "paint", WHITE, .01, R("X", 45))
            box((x + sx*.05, W/2, H + 1.9), (.05, .44, .44), "matt", 0x20282c, .01, R("X", 45))
        doors()
        roof()
        veranda()
    with zone("inside"):
        T = .16
        add("floor", [(T, T, 0), (L-T, T, 0), (L-T, W-T, 0), (T, W-T, 0)], [(0, 1, 2, 3)], smooth=0)
        # boarded ceiling under the roof, rafters and tie beams
        for y0, y1 in ((0, W/2), (W, W/2)):
            q = [(T, y0, H + .02), (L-T, y0, H + .02), (L-T, y1, RIDGE + .02), (T, y1, RIDGE + .02)]
            n = 26
            V, F = [], []
            for i in range(n):
                t0, t1 = i/n, (i+1)/n - .0025
                a, b = np.array(q[0]), np.array(q[3])
                c, d = np.array(q[1]), np.array(q[2])
                k = len(V)
                V += [a + (b-a)*t0, c + (d-c)*t0, c + (d-c)*t1, a + (b-a)*t1]
                F.append((k+3, k+2, k+1, k) if y0 == 0 else (k, k+1, k+2, k+3))
            add("clad", V, F, 0xe6dcc8, grain=(1, 0, 0), smooth=0)
            add("matt", [(p[0], p[1], p[2] + .012) for p in q], [(3, 2, 1, 0) if y0 == 0 else (0, 1, 2, 3)], 0x2a2018, smooth=0)      # what shows between the boards
            for x in np.arange(.9, L, 1.275):
                beam((x, y0 + (.05 if y0 == 0 else -.05), H - .04 + .045), (x, y1, RIDGE - .06), .07, .15, "timber", 0xd8b48c)
        beam((T, W/2, RIDGE - .20), (L-T, W/2, RIDGE - .20), .11, .22, "timber", 0xd8b48c)
        for x in (2.175, 4.725, 7.275, 9.825):
            beam((x, .1, H - .02), (x, W - .1, H - .02), .13, .19, "timber", 0xd8b48c, bev=.012)
            beam((x, W/2, H + .05), (x, W/2, RIDGE - .2), .11, .11, "timber", 0xd8b48c, up=(0, 1, 0))
            for s in (-1, 1):
                beam((x, W/2 + s*.06, H + .35), (x, W/2 + s*1.35, H + PITCH*(W/2 - 1.35) - .12), .08, .10, "timber", 0xd8b48c, up=(1, 0, 0))
