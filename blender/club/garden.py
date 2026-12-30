"""What grows and stands round the yard: the meadow by the lake with its walk, fire place and old boat, flower beds, the garden walk behind the houses, the edge of the wood.
Called last, in zones of its own, so that everything built before stays as it was."""
import math
import numpy as np
from mathutils import Matrix
import kit, props, boats
from kit import *
from site_ import *
from trees import cards, tree, tufts, flat

SUNWARD = np.array([math.cos(math.radians(218)), math.sin(math.radians(218)), 0])
BLOCK = []                                                   # x, y, radius: too dense to walk through
STONES = (0xb9b2a4, 0xa7a196, 0xcac2b2, 0x978f82, 0xb0a99e)


def upward(k=.55):
    """Blades stand upright and catch a low sun: their light comes from the side as well as from above."""
    n = np.array([0, 0, 1.0]) + SUNWARD*k
    return n/np.linalg.norm(n)


def clump(q, x, y, h, cell, n=2, sh=1.0, sway=.5, wide=.5, spread=0, z=None, nrm=None):
    """A plant on n cards that cross each other."""
    out, z = [], ground(x, y) if z is None else z
    w0 = q.uniform(0, math.pi)
    for k in range(n):
        w, s = w0 + k*math.pi/n + q.uniform(-.2, .2), h*q.uniform(.86, 1.12)
        dx, dy = q.uniform(-spread, spread, 2)
        out.append(((x + dx, y + dy, z - .02*h), np.array([math.cos(w), math.sin(w), 0])*s*wide*q.choice([-1, 1]), (q.normal(0, .05)*s, q.normal(0, .05)*s, s), cell, sh*q.uniform(.86, 1.10), sway, upward() if nrm is None else nrm))
    return out


def patch(x, y, s):
    """Slow noise for groups of the same flower, 0..1."""
    return .5 + .25*(math.sin(x*.55 + s) * math.cos(y*.62 - s*1.7) + math.sin(x*.23 - y*.31 + s*2.3) + .5*math.sin(x*1.3 + y*1.1 + s))


def grow(q, box_, n, dens, h, out, edge=False):
    """Meadow in a rectangle: n tries, kept where wild() says so."""
    x0, x1, y0, y1 = box_
    X = np.c_[q.uniform(x0, x1, n), q.uniform(y0, y1, n)]
    m = wild(X[:, 0], X[:, 1])
    p = off(X[:, 0], X[:, 1], PATHS)
    for (x, y), k, d in zip(X, m, p):
        g = ground(x, y)
        if q.random() > k*dens(x, y, d) or g < .30 or housed(x, y, .35) or any((x - a)**2 + (y - b)**2 < r*r for a, b, r in BLOCK):
            continue
        a, b, c = patch(x, y, 1), patch(x, y, 4), patch(x, y, 9)
        near = d < 3.2
        cell = "daisy" if a > (.60 if near else .68) else "poppy" if b > (.60 if near else .70) else "breeze" if c > .68 else "gold" if c < .30 else "wild"
        if near and cell == "wild" and q.random() < .22:
            cell = ("daisy", "breeze", "cover")[int(q.integers(3))]
        s = h*q.uniform(.75, 1.2)*(.62 + .38*min(1, max(0, d)/1.6))*(.7 if cell == "cover" else 1)*(.55 + .45*min(1, k))
        out += clump(q, x, y, s, cell, 2, q.uniform(.80, 1.12), .55)


def meadow():
    q = np.random.default_rng(81)
    M, F = [], []
    grow(q, (-47, -18.8, -2.6, 25.5), 5600, lambda x, y, d: 1.0 if d < 4 else .62, .62, M)
    grow(q, (-18, 34, 25.6, 31), 1100, lambda x, y, d: .8, .72, M)
    grow(q, (31.6, 42, -1.5, 26), 900, lambda x, y, d: .8, .72, M)
    for a, b, h, *_ in TREES:                                # the unmown rings round the trunks in the yard
        if a > -19 and b < 25:
            grow(q, (a - 1.4, a + 1.4, b - 1.4, b + 1.4), 60, lambda x, y, d: 1, .36, M)
    # farther out, where nobody walks: fewer and larger
    for bx, n in (((-66, -47, -3, 40), 420), ((-47, 60, 30, 46), 900), ((42, 62, -2, 34), 260)):
        X = np.c_[q.uniform(bx[0], bx[1], n), q.uniform(bx[2], bx[3], n)]
        for x, y in X:
            if ground(x, y) > .4:
                F += clump(q, x, y, q.uniform(.9, 1.4), ("wild", "gold", "wild", "daisy", "breeze")[int(q.integers(5))], 2, q.uniform(.75, 1.05), .5)
    cards(M, "meadow", "plant"); cards(F, "meadow", "plant")
    # daisies and clover in the lawn
    L_ = []
    X = np.c_[q.uniform(-19.5, 30.5, 9000), q.uniform(3.6, 24.8, 9000)]
    p, w = off(X[:, 0], X[:, 1], PATHS), wild(X[:, 0], X[:, 1])
    bd = off(X[:, 0], X[:, 1], BEDS.values())
    for (x, y), d, k, e in zip(X, p, w, bd):
        if d < .25 or k > .3 or e < .1 or -9.4 < x < 3.6 and 5.4 < y < 16.4 or -18.7 < x < -10.9 and 9.2 < y < 16.7 or SX0 - .3 < x < SX1 + .3 and y < SY + .3 or patch(x*1.6, y*1.6, 6) < .60 or q.random() < .35:
            continue
        L_ += clump(q, x, y, q.uniform(.13, .20), "daisy" if patch(x, y, 3) > .42 else "breeze", 2, 1.05, .12, .62)
    cards(L_, "meadow", "plant")
    print("meadow", len(M), "far", len(F), "in the lawn", len(L_))


def outline(a, b, w, step):
    """Round the strip from a to b: places and directions."""
    a, b = np.array(a, float), np.array(b, float)
    L_ = np.linalg.norm(b - a)
    d = (b - a)/L_ if L_ > .1 else np.array([1.0, 0])
    n = np.array([-d[1], d[0]])
    P = [a - n*w + d*t for t in np.linspace(0, L_, max(2, int(L_/step) + 1))] if L_ > .1 else []
    P += [b + (d*math.sin(t) - n*math.cos(t))*w for t in np.linspace(0, math.pi, max(4, int(math.pi*w/step) + 1))]
    P += [b + n*w - d*t for t in np.linspace(0, L_, max(2, int(L_/step) + 1))] if L_ > .1 else []
    P += [a + (-d*math.sin(t) + n*math.cos(t))*w for t in np.linspace(0, math.pi, max(4, int(math.pi*w/step) + 1))]
    Q = [P[0]]
    for p in P[1:]:
        if np.linalg.norm(p - Q[-1]) > step*.55:
            Q.append(p)
    return Q


def beds():
    q = np.random.default_rng(82)
    I = []
    facing = dict(shop_w=(-1, 0), shop_n=(0, 1), walk_a=(0, -1), walk_b=(0, -1), gate_l=(0, -1), gate_r=(0, -1), turn=(0, -1))
    tall = dict(shop_w=("hydrangea", "border", "rose"), shop_n=("hydrangea", "fern", "hydrangea"), walk_a=("border", "rose"), walk_b=("hydrangea", "border"), gate_l=("rose", "border"), gate_r=("border", "rose"), bend=("border", "hydrangea"), turn=("rose", "border"))
    with zone("garden"):
        for n, ((a, b), w) in BEDS.items():
            Q = outline(a, b, w + .03, .215)
            for i, p in enumerate(Q):
                d = Q[(i + 1) % len(Q)] - Q[i - 1]
                if n.startswith("shop") and (p[0] > -18.6 and p[1] < 16.55 and p[1] > 9.8):
                    continue
                box((p[0], p[1], ground(*p) + .03), (q.uniform(.17, .215), q.uniform(.10, .13), q.uniform(.13, .17)), "pave", int(q.choice(STONES)), .028, R("Z", math.degrees(math.atan2(d[1], d[0])) + q.normal(0, 5)) @ R("X", q.normal(0, 5)))
    for n, ((a, b), w) in BEDS.items():
        a, b = np.array(a, float), np.array(b, float)
        L_ = np.linalg.norm(b - a)
        if n == "pole":
            for k, (r, m, cells, h) in enumerate(((.62, 6, ("lavender",), .62), (.98, 13, ("cover", "breeze", "cover"), .34), (.80, 7, ("rose", "lavender"), .56))):
                for i in range(m):
                    t = (i + .5*(k % 2))*2*math.pi/m + q.normal(0, .06)
                    x, y = a[0] + r*math.cos(t), a[1] + r*math.sin(t)
                    out = np.array([math.cos(t), math.sin(t), 1.2]); out /= np.linalg.norm(out)
                    I += clump(q, x, y, h*q.uniform(.85, 1.1), cells[i % len(cells)], 2, 1.0, .22, .55, 0, None, (out + upward())/np.linalg.norm(out + upward()))
            continue
        d = (b - a)/L_
        f = np.array(facing.get(n, (0, 0)), float)
        s = np.array([-d[1], d[0]])
        rows = ((-.55, .62, tall[n], .98), (.10, .46, ("lavender", "border", "lavender"), .60), (.72, .30, ("cover", "breeze", "cover", "daisy"), .34)) if f.any() else ((0, .55, tall[n], .95), (-.7, .32, ("cover", "lavender"), .40), (.7, .32, ("lavender", "cover"), .40))
        for o, gap, cells, h in rows:
            m = max(1, round((L_ + w)/gap))
            for i in range(m):
                p = a + d*((i + .5)/m*(L_ + w) - w/2) + (f if f.any() else s)*o*w + q.normal(0, .05, 2)
                nn = np.array([f[0]*.6, f[1]*.6, .9]) + upward()*.8
                I += clump(q, *p, h*q.uniform(.86, 1.12), cells[i % len(cells)], 3 if h > .8 else 2, q.uniform(.92, 1.08), .20, .5, .04, None, nn/np.linalg.norm(nn))
    # climbing roses: on the walls that nobody looked at, flat against the boards
    def climb(x0, x1, y, z0, h, axis, front, m):
        for i in range(m):
            u = x0 + (x1 - x0)*(i + .5)/m + q.normal(0, .06)
            s = h*q.uniform(.72, 1.05)
            for k in range(2):
                e = .10 + .10*k
                p = (u, y + front*e, z0) if axis == "x" else (y + front*e, u, z0)
                r = np.array([1, .14*q.normal(), 0]) if axis == "x" else np.array([.14*q.normal(), 1, 0])
                nn = np.array([0, front, .5]) if axis == "x" else np.array([front, 0, .5])
                I.append((p, r*s*.5*q.choice([-1, 1]), (0, front*.04, s) if axis == "x" else (front*.04, 0, s), "climber", q.uniform(.80, 1.0), .06, nn/np.linalg.norm(nn)))
    climb(-18.1, -16.9, 16.4, YARD, 2.1, "x", 1, 2)
    climb(14.9, 16.2, -18.4, YARD, 2.3, "y", -1, 2)
    climb(-8.7, -7.0, 16.0, YARD, 2.6, "x", 1, 2); climb(1.2, 2.7, 16.0, YARD, 2.6, "x", 1, 2)
    arch(q, I)
    pots(q, I)
    cards(I, "beds", "plant")
    print("bed cards", len(I))


ARCH = (-20.95, 9.35, 97)                                    # over the garden walk: place, and which way one walks through


def arch(q, I):
    x, y, a = ARCH
    z = ground(x, y)
    with zone("garden"), at(x, y, z, a - 90):
        for sx in (-.92, .92):
            for sy in (-.28, .28):
                box((sx, sy, 1.05), (.075, .075, 2.2), "wood", 0xcfc3ae, .01)
            for h in (.35, .75, 1.15, 1.55, 1.95):
                box((sx, 0, h), (.035, .56, .045), "wood", 0xcfc3ae, .006)
        for sy in (-.28, .28):
            P = [(.92*math.cos(t)*-1, sy, 2.12 + .42*math.sin(t)) for t in np.linspace(0, math.pi, 9)]
            for p, r in zip(P, P[1:]):
                beam(p, r, .07, .06, "wood", 0xcfc3ae)
        for t in np.linspace(.12, math.pi - .12, 8):
            box((-.92*math.cos(t), 0, 2.15 + .42*math.sin(t)), (.045, .78, .035), "wood", 0xcfc3ae, .006, R("Y", math.degrees(t) - 90))
    M = np.array(Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(a - 90), 4, "Z"))
    W = lambda v, w=1: M[:3, :3] @ np.array(v, float) + (M[:3, 3] if w else 0)
    for sx in (-1, 1):
        for k in range(5):
            s = q.uniform(.9, 1.15)
            I.append((W((sx*(.96 + .05*k % .16), q.uniform(-.1, .1), .02 + (k % 3)*.52)), W((.05*q.normal(), .5*s*q.choice([-1, 1]), 0), 0), W((-sx*.10*(k % 3), 0, s), 0), "climber", q.uniform(.85, 1.05), .08, W((sx*.8, 0, .6), 0)))
        for k in range(3):                                   # seen from the path
            s = q.uniform(.7, .95)
            I.append((W((sx*(1.0 + .06*k), (-.34, .34, 0)[k], .02 + .7*(k % 2))), W((.42*s, .1*q.normal(), 0), 0), W((-sx*.06, 0, s*1.25), 0), "climber", q.uniform(.85, 1.05), .08, W((sx*.3, (-1, 1, 0)[k]*.8, .5), 0)))
    for i, t in enumerate(np.linspace(.1, math.pi - .1, 9)):
        c = np.array([-.92*math.cos(t), 0, 2.16 + .44*math.sin(t)])
        out = np.array([-math.cos(t), 0, math.sin(t)])
        tan = np.array([math.sin(t), 0, math.cos(t)])
        for k in range(2):
            s = q.uniform(.55, .75)
            side = np.array([0, (-.3, .3)[k], 0])
            I.append((W(c + side - out*.24), W(tan*s*.5, 0), W(out*s*.72 + np.array([0, (-1, 1)[k]*.16, 0]), 0), "climber", q.uniform(.9, 1.1), .10, W(out + np.array([0, (-1, 1)[k]*.5, .3]), 0)))
        I.append((W(c - np.array([0, .42, 0]) + out*.02), W((0, .5, 0), 0) + W(tan*.1, 0), W(tan*.55, 0), "climber", q.uniform(.8, 1.0), .06, W(out, 0)))


POTS = ((1.85, .98, 1.75, "lavender", .62), (-1.85, .98, 1.75, "lavender", .62), (-18.35, 1.0, 1.5, "hydrangea", .55), (-16.0, 8.55, 1.35, "rose", .5), (-9.75, 6.3, 1.5, "hydrangea", .55), (3.7, 6.1, 1.5, "border", .62), (3.95, 6.75, 1.1, "lavender", .5), (22.3, 1.0, 1.6, "hydrangea", .6))


def pots(q, I):
    for x, y, s, cell, h in POTS:
        z = ground(x, y) if y > 3 else YARD + .015
        with zone("garden"):
            props.put("planter_pot_clay", 260, x, y, z, q.uniform(0, 360), s)
        I.extend(clump(q, x, y, h, cell, 3, 1.05, .14, .5, .02, z + .17*s))
        I.extend(clump(q, x, y, h*.5, "cover", 2, 1.0, .10, .62, .03, z + .19*s))


def scan(i, part, tris, x, y, s, turn=0, sink=.1, tilt=None):
    """One piece of a scan with several in it, put down where it is wanted."""
    L_ = props.ph(i, tris, (part,))
    P = np.concatenate([v for _, v, _, _ in L_])
    lo, hi = P.min(0), P.max(0)
    c = np.array([(lo[0] + hi[0])/2, (lo[1] + hi[1])/2, lo[2]])
    with at(x, y, ground(x, y) - sink*s, turn, tilt, s):
        for n, V, F, U in L_:
            add(n, V - c, F, (1.5, 1.45, 1.38) if "rock" in i else None, uv=U, smooth=60)
    BLOCK.append((x, y, .42*s*max(hi[0] - lo[0], hi[1] - lo[1])))


def bank_y(x, d=0):
    """The waterline on the natural shore."""
    return shore(x)*min(1, min(abs(x - QX0), abs(x - QX1))/4) + .65 + d


def rocks():
    q = np.random.default_rng(83)
    set1 = [("rock_moss_set_01", f"rock0{k}") for k in range(1, 7)]
    set2 = [("rock_moss_set_02", f"rock{k:02d}") for k in range(7, 14)]
    n = 0
    for x, m, s in ((-20.6, 4, .42), (-27.6, 3, .5), (-31.2, 2, .4), (-35.6, 3, .46), (-41.3, 4, .6), (-45.2, 2, .7), (24.6, 4, .42), (29.4, 3, .5), (35.2, 3, .6)):
        for k in range(m):
            i, p = (set1 + set2)[int(q.integers(13))]
            xx = x + q.uniform(-1.3, 1.3)
            scan(i, p, 760, xx, bank_y(xx, q.uniform(-.5, 1.1)), s*q.uniform(.6, 1.25), q.uniform(0, 360), .28)
            n += 1
    for x, y, s in ((-29.7, 12.2, .42), (-28.9, 12.7, .28), (-40.6, 9.9, .5), (-35.5, 9.8, .34), (-23.4, 9.4, .22), (-44.8, 15.4, .55), (-9.7, 21.7, .26), (3.9, 21.2, .24)):
        i, p = set2[int(q.integers(7))]
        scan(i, p, 760, x, y, s, q.uniform(0, 360), .10)
    scan("tree_stump_02", "tree_stump_02", 900, -30.9, 9.6, .72, 40, .24)
    scan("dead_tree_trunk", "dead_tree_trunk", 900, -34.3, 13.4, 1.15, 24, .03)
    scan("garden_gnome", "garden_gnome", 1300, 3.55, 20.05, .72, 200, 0)
    scan("watering_can_metal_01", "watering_can", 900, -17.55, 17.55, 1.35, 65, 0)


def fire():
    """A ring of stones by the lake, seats of split logs, a string of lamps on four poles."""
    x, y = FIRE
    z = ground(x, y)
    with at(x, y, z):
        props.put("stone_fire_pit", 1500, 0, 0, .12, 25, .92)
        for k in range(5):                                   # logs laid ready
            w = k*1.26
            cyl((.30*math.cos(w), .30*math.sin(w), .05), (-.05*math.cos(w), -.05*math.sin(w), .40), .042, "bark", 0xd8cbb8, seg=8)
        for a in (68, 160, 252):
            t = math.radians(a)
            with at(1.62*math.cos(t), 1.62*math.sin(t), 0, a + 90):
                n, r = 9, .185
                P = [(r*math.cos(w), r*math.sin(w)) for w in np.linspace(math.pi, 2*math.pi, n)]
                for sx in (-.46, .46):
                    cyl((sx, 0, -.05), (sx, 0, .26), .12, "bark", 0xd6cab8, seg=10)
                rows = [[(xx, p[0], .43 + p[1]) for p in P] for xx in (-.80, .80)]
                sheet(rows, "bark", 0xe2d6c2, smooth=60)
                add("wood", [(-.80, -r, .43), (.80, -r, .43), (.80, r, .43), (-.80, r, .43)], [(0, 1, 2, 3)], 0xf0d9b4, grain=(1, 0, 0))
                for sx, o in ((-.80, 1), (.80, -1)):
                    add("wood", [(sx, p[0], .43 + p[1]) for p in P], [tuple(range(n))[::o]], 0xf3dcb8, grain=(0, 1, 0))
    BLOCK.append((x, y, .82))
    for a in (68, 160, 252):
        t = math.radians(a)
        for k in (-.5, 0, .5):
            BLOCK.append((x + 1.62*math.cos(t) - k*math.sin(t), y + 1.62*math.sin(t) + k*math.cos(t), .34))
    T = []
    for a in (30, 118, 204, 292):
        t = math.radians(a)
        px, py = x + 3.05*math.cos(t), y + 3.05*math.sin(t)
        pz = ground(px, py)
        tube([(px, py, pz - .2), (px, py, pz + 2.75)], [.052, .042], "wood", 0xb9a98e, 10)
        T.append(np.array([px, py, pz + 2.66]))
        BLOCK.append((px, py, .16))
    for a, b in zip(T, T[1:] + T[:1]):
        P = [a + (b - a)*t - np.array([0, 0, .46*4*t*(1 - t)]) for t in np.linspace(0, 1, 15)]
        tube(P, .0075, "matt", 0x20262a, 5)
        for p in P[1:-1:2]:
            cyl(p - [0, 0, .005], p - [0, 0, .06], .013, "matt", 0x20262a, seg=6)
            with zone("glow"):
                lathe([(0, 0), (.026, .016), (.031, .038), (.018, .070)], "glow", 0xffb866, 8, tuple(p - [0, 0, .125]))


def hammock():
    (ax, ay), (bx, by) = HAMMOCK
    def trunk(x, y, h):
        """Where the trunk of the tree at x, y is at this height, and how thick."""
        P = np.concatenate([p[0] for p in kit.DATA[("trees", "bark")]])
        P = P[(np.hypot(P[:, 0] - x, P[:, 1] - y) < .75) & (abs(P[:, 2] - h) < 1.3)]
        zs = np.unique(np.round(P[:, 2], 1))
        c = np.array([np.polyval(np.polyfit(P[:, 2], P[:, k], 1), h) for k in (0, 1)])
        d = np.array([np.linalg.norm(P[abs(P[:, 2] - q) < .08, :2] - P[abs(P[:, 2] - q) < .08, :2].mean(0), axis=1).mean() for q in zs])
        return np.array([*c, h]), float(np.median(d))
    (a, ra), (b, rb) = trunk(ax, ay, ground(ax, ay) + 1.45), trunk(bx, by, ground(bx, by) + 1.40)
    d = b - a; L_ = np.linalg.norm(d); d /= L_
    s = np.array([-d[1], d[0], 0])
    f = lambda t: a + (b - a)*t - np.array([0, 0, .78*4*t*(1 - t)])
    rows = []
    T = np.linspace(.17, .83, 15)
    for t in T:
        w = .52*math.sin(math.pi*(t - .17)/.66*.86 + .22)**.6
        rows.append([f(t) + s*w*u + np.array([0, 0, .30*w*u*u/.52]) for u in np.linspace(-1, 1, 7)])
    P = np.array(rows)
    col = np.array([[lin(0xf2ead8) if (j % 3) else lin(0x2f6f86) for j in range(7)] for _ in T]).reshape(-1, 3)
    sheet(P, "canvas", col, smooth=80)
    for e, row in ((a, P[0]), (b, P[-1])):
        k = e + (d if e is a else -d)*.42 - np.array([0, 0, .20])
        for p in row:
            tube([k, p], .0045, "matt", 0xe8dfca, 4)
        tube([e, k], .009, "matt", 0xe8dfca, 6)
        r = (rb if e is b else ra)*1.10
        tube([e + np.array([r*math.cos(w), r*math.sin(w), .02*math.sin(2*w)]) for w in np.linspace(0, 2*math.pi, 15)[:-1]], .012, "matt", 0xa79a7e, 5, closed=True)
    m = f(.5)
    BLOCK.append((m[0], m[1], .62)); BLOCK.append((*(f(.3)[:2]), .5)); BLOCK.append((*(f(.7)[:2]), .5))


def rails():
    """Split rails: the end of the meadow, for walkers."""
    q = np.random.default_rng(84)
    P = [(-18.7, 25.5), (-46.4, 25.7), (-46.8, 1.0)]
    for a, b in zip(P, P[1:]):
        a, b = np.array(a), np.array(b)
        n = round(np.linalg.norm(b - a)/2.45)
        Q = [a + (b - a)*i/n for i in range(n + 1)]
        for i, p in enumerate(Q):
            z = ground(*p)
            tube([(p[0], p[1], z - .2), (p[0] + q.normal(0, .02), p[1] + q.normal(0, .02), z + 1.02)], [.062, .052], "wood", int(q.choice([0xa39882, 0xb4a891, 0x958a77])), 7)
            if i:
                o = Q[i - 1]
                for h in (.42, .82):
                    e = q.normal(0, .025, 2)
                    cyl((o[0], o[1], ground(*o) + h + e[0]), (p[0], p[1], z + h + e[1]), .043, "wood", int(q.choice([0xa39882, 0xb4a891, 0xc0b49c])), seg=6)


WAYS = (("Way_fire", -1, 1.98, 0x2f5d4a, 28), ("Way_dock", 1, 1.74, 0x1c3850, 28), ("Way_garden", 1, 1.50, 0x7a4a2a, 112))      # which way, height, colour, turn


def signpost():
    x, y = -19.35, 4.55
    with at(x, y, ground(x, y), 28):
        box((0, 0, 1.08), (.09, .09, 2.2), "wood", 0xd6cab4, .012)
        lathe([(.075, 0), (.075, .02), (0, .075)], "wood", 0xd6cab4, 4, (0, 0, 2.18), R("Z", 45))
    for n, s, z, c, t in WAYS:                               # each board points along its way; painted on the side toward the yard
        with at(x, y, ground(x, y), t):
            prism([(p*s, h) for p, h in ((-.10, -.085), (.86, -.085), (.98, 0), (.86, .085), (-.10, .085))][::s], .046, .070, "paint", c, R("X", 90), (0, 0, z), smooth=0)
            u0, u1 = (-.02, .86) if s > 0 else (-.86, .02)
            plate(n, [(u0, -.0715, z - .075), (u1, -.0715, z - .075), (u1, -.0715, z + .075), (u0, -.0715, z + .075)])
    BLOCK.append((x, y, .2))


def shoreline():
    """Cattails, yellow flags and lilies at the water's edge."""
    q = np.random.default_rng(85)
    I = []
    for x in np.r_[np.arange(-47, QX0 - 1.0, .30), np.arange(QX1 + 1.0, 44, .34)]:
        if abs(x - FIRE[0]) < 2.6 or abs(x + 24.6) < 1.5 or abs(x + 33.8) < 1.5 or patch(x*1.7, 0, 2) < .42:      # room to look out over the lake
            continue
        for _ in range(int(q.integers(1, 4))):
            y = bank_y(x, q.normal(-.55, .40))
            g = ground(x, y)
            I += clump(q, x + q.uniform(-.15, .15), y, q.uniform(1.15, 1.75), "cattail", 2, q.uniform(.85, 1.08), .45, .5, 0, max(-.45, g))
    cards(I, "beds", "plant")
    for x0, y0, n in ((-22.4, -4.1, 26), (-28.6, -4.6, 20), (-43.2, -5.0, 16), (26.6, -2.6, 22), (31.8, -3.4, 16)):
        for _ in range(n):
            r, w = 1.5*math.sqrt(q.random()), q.uniform(0, 6.28)
            x, y, s, t = x0 + 1.5*r*math.cos(w), y0 + r*math.sin(w), q.uniform(.10, .19), q.uniform(0, 6.28)
            if min(ground(x, y), 0) > -.25:
                continue
            V = [(x, y, .014)] + [(x + s*math.cos(t + a), y + s*math.sin(t + a), .012 + .004*(k % 2)) for k, a in enumerate(np.linspace(.18, 6.10, 11))]
            g = q.uniform(.75, 1.15)
            add("satin", V, [(0, k, k + 1) for k in range(1, 11)], tuple(np.array(lin(0x4d7a2c))*g), smooth=0)
            if q.random() < .24:
                fx, fy = x + s*.5, y + .02
                for ring_, l, up in ((8, .062, .55), (6, .042, 1.3)):
                    for k in range(ring_):
                        a = k*2*math.pi/ring_ + ring_
                        d = np.array([math.cos(a), math.sin(a), up]); d /= np.linalg.norm(d)
                        u = np.array([-math.sin(a), math.cos(a), 0])
                        o = np.array([fx, fy, .02])
                        add("matt", [o, o + d*l*.6 + u*l*.26, o + d*l, o + d*l*.6 - u*l*.26], [(0, 1, 2, 3)], 0xfaf5f0 if k % 3 else 0xf6dfe6, smooth=0)
                lathe([(.010, 0), (.014, .018), (0, .024)], "matt", 0xf0bc2c, 6, (fx, fy, .02))


def shrubs():
    q = np.random.default_rng(86)
    I = []

    def bush(x, y, h, cell, n=4, block=True):
        z = ground(x, y)
        for k in range(n):
            s = h*q.uniform(.75, 1.08)
            w = k*math.pi/n + q.uniform(-.25, .25)
            dx, dy = q.normal(0, .13*h, 2)
            nn = np.array([dx, dy, .5*h]) + SUNWARD*.4*h
            I.append(((x + dx, y + dy, z - .03*h), np.array([math.cos(w), math.sin(w), 0])*s*.56, (0, 0, s), cell, q.uniform(.72, 1.05), .16, nn/np.linalg.norm(nn)))
        if block:
            BLOCK.append((x, y, .36*h))
    # along the rails, and as company for trees and stones
    for i in range(34):
        t = (i + .5)/34
        x, y = (-19.6 - 27*t*1.0 + q.normal(0, .3), 25.0 - abs(q.normal(0, .5)))
        if patch(x*2, y, 7) > .34:
            bush(x, y, q.uniform(1.1, 2.1), ("shrub", "bush", "evergreen", "hydrangea")[int(q.choice(4, p=(.36, .30, .22, .12)))])
    for y in np.arange(2.5, 24, 1.25):
        if patch(3, y*2, 5) > .38:
            bush(-45.9 + q.normal(0, .3), y, q.uniform(1.1, 2.0), ("shrub", "bush", "evergreen")[int(q.integers(3))])
    for x, y, h, c in ((-30.4, 11.6, 1.5, "shrub"), (-41.2, 13.3, 1.7, "bush"), (-40.2, 12.5, 1.2, "hydrangea"), (-35.2, 18.0, 1.7, "bush"), (-32.4, 22.8, 1.9, "shrub"), (-28.2, 14.6, 1.3, "evergreen"), (-24.9, 10.0, 1.3, "bush"), (-25.9, 17.2, 1.6, "shrub"), (-24.7, 18.0, 1.2, "hydrangea"),
                       (-22.7, 19.6, 1.8, "evergreen"), (-21.4, 20.4, 1.5, "bush"), (-11.6, 21.4, 1.2, "bush"), (4.8, 22.2, 1.5, "shrub"), (19.0, 23.6, 1.3, "bush"), (22.4, 24.2, 1.5, "shrub"), (24.0, 23.9, 1.2, "hydrangea"), (28.6, 23.6, 1.7, "bush"), (29.9, 22.4, 1.4, "evergreen"), (31.4, 4.55, 1.1, "bush"), (30.5, 14.2, 1.4, "shrub"), (-43.4, 9.0, 1.4, "shrub")):
        bush(x, y, h, c)
    for x, y in ((-41.2, 10.6), (-42.6, 12.2), (-37.3, 17.4), (-35.9, 16.4), (-34.4, 22.0), (-29.1, 20.9), (-27.7, 19.7), (-30.2, 10.2), (-31.5, 9.0), (-33.4, 14.2), (-35.4, 13.2), (-32.4, 3.4), (-30.9, 3.3), (-10.2, 21.9), (-13.6, 20.8), (-15.2, 19.9), (-18.2, 16.9), (-28.4, 12.6), (-26.3, 14.4), (-40.0, 10.4)):
        for _ in range(2):
            I.extend(clump(q, x + q.normal(0, .2), y + q.normal(0, .2), q.uniform(.7, 1.05), "fern", 3, q.uniform(.85, 1.05), .2, .56, .08))
    # the edge of the wood: bushes in front of the trees
    for i in range(150):
        t = i/150
        if t < .62:
            x = -60 + 118*t/.62; y = 39 + 3*math.sin(x*.21) + q.normal(0, 1.3)
        elif t < .84:
            x = -52.5 + q.normal(0, 1.2); y = 38*(t - .62)/.22 + .5
        else:
            x = 44.5 + q.normal(0, 1.2); y = 38*(t - .84)/.16 + 1
        if ground(x, y) > .5:
            bush(x, y, q.uniform(2.2, 3.8), ("shrub", "bush", "evergreen", "shrub")[int(q.integers(4))], 3, False)
    cards(I, "shrubs", "plant")
    print("shrub cards", len(I))


def wood():
    """Trees that nobody comes near: a trunk and some forty large cards."""
    q = np.random.default_rng(87)
    P = []
    for x in np.arange(-62, 62, 3.3):
        for row in range(2):
            P.append((x + q.normal(0, .9), 41.5 + 3*math.sin(x*.21) + 6.5*row + q.normal(0, 1.1)))
    for y in np.arange(3.5, 40, 3.6):
        for row in range(2):
            P += [(-55.0 - 5.0*row + q.normal(0, .8), y + 1.6*row + q.normal(0, .8)), (47.5 + 5.2*row + q.normal(0, .8), y + 1.4*row + q.normal(0, .8))]
    I = []
    for x, y in P:
        z = ground(x, y)
        if z < .5:
            continue
        birch = q.random() < .26
        h = q.uniform(8.5, 13.5)
        c, rad = np.array([x, y, z + h*.60]), np.array([h*(.25 if birch else .29), h*(.25 if birch else .29), h*(.36 if birch else .40)])
        with zone("wood"):
            tube([(x, y, z - .3), (x + q.normal(0, .1), y, z + h*.35), (x, y, z + h*.7)], [h*.020, h*.014, h*.004], "bark", tuple([2.3, 2.3, 2.2]) if birch else 0xbfb6a8, 5, caps=False)
        for k in range(34):
            v = q.normal(0, 1, 3); v /= np.linalg.norm(v)
            v[1] = v[1] if y < 36 or q.random() < .3 else -abs(v[1])       # more of them on the side one sees
            e = q.uniform(.62, 1.0)
            p = c + v*rad*e
            if p[2] < z + h*.16:
                continue
            w = q.uniform(0, math.pi)
            s = h*q.uniform(.115, .165)
            f = .34 + .50*e*(.5 + .5*v[2]) + .16*max(0, v @ SUNWARD)
            n = v + np.array([0, 0, .3]); n /= np.linalg.norm(n)
            I.append((p - np.array([0, 0, s*(1.4 if birch else 1.0)]), np.array([math.cos(w), math.sin(w), q.normal(0, .1)])*s, (q.normal(0, .15)*s, q.normal(0, .15)*s, 2*s), "birch" if birch else ("linden", "linden2")[int(q.integers(2))], f, -.30, n))
    cards(I, "wood")
    print("trees in the wood", len(P), "cards", len(I))


def lawn_west():
    """Short tufts where the meadow is mown."""
    q = np.random.default_rng(88)
    X = np.c_[q.uniform(-42, -18.4, 9000), q.uniform(-.5, 21, 9000)]
    m, g, b = wild(X[:, 0], X[:, 1]), path_mask(X[:, 0], X[:, 1]), off(X[:, 0], X[:, 1], BEDS.values())
    K = [flat(p) for p, a, c, d in zip(X, m, g, b) if a < .45 and c < .35 and d > .05 and ground(*p) > .5]
    cards(tufts(K, "grass", .12, 9, .2, per=1, wide=1.25, sh=(1.1, 1.6)), "lawn")
    print("lawn west", len(K))


LAMPS = ((-20.6, 2.72), (-26.8, 4.85), (-31.4, 7.45), (-35.4, 7.9), (-22.15, 13.0), (-17.6, 18.95), (-7.4, 18.95), (3.0, 18.45))


HOUSES = ((-9, 3, 8.5, 16), (-18.4, -11.2, 10, 16.4), (HX0, HX1, HY0, HY1))      # clubhouse, shop and boathouse: west, east, south, north


def keep_out(P):
    """Leaves that reach through a wall would show in the room: they are laid flat against the outside."""
    for a, b, c, d in HOUSES:
        D = np.c_[P[:, 0] - a, b - P[:, 0], P[:, 1] - c, d - P[:, 1]]
        k, w = (D.min(1) > 0) & (P[:, 2] < 3.6), D.argmin(1)
        for i, (ax, v) in enumerate(((0, a - .015), (0, b + .015), (1, c - .015), (1, d + .015))):
            P[k & (w == i), ax] = v
    return P


def build():
    with zone("grove"):
        for x, y, h, k, s in GROVE:
            tree(x, y, h, k, s, zone_name="grove")
            BLOCK.append((x, y, .34))
    with zone("garden"):
        rocks()
        fire()
        hammock()
        rails()
        signpost()
        shoreline()
        props.bench(-33.8, 5.62, 180)
        with at(-24.6, .55, ground(-24.6, .55) + .21, 98, R("Y", 7.5) @ R("X", 13)):
            boats.tender()
        BLOCK.append((-24.6, .3, .75)); BLOCK.append((-24.75, 1.2, .6)); BLOCK.append((-24.45, -.6, .7))
        for x, y in LAMPS:
            with at(x, y, ground(x, y)):
                bollard_lamp()
            BLOCK.append((x, y, .10))
    shrubs()
    beds()
    meadow()
    lawn_west()
    wood()
    for z, m in (("beds", "plant"), ("shrubs", "plant"), ("meadow", "plant"), ("lawn", "leaf")):
        for p in kit.DATA[(z, m)] if (z, m) in kit.DATA else ():
            p[0][:] = keep_out(np.array(p[0], float))
