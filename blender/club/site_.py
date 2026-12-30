"""Ground, quay, slipway, jetty, fence, flagpole."""
import math
import numpy as np
from kit import *

YARD, DECK, FLOOR = .95, .80, 1.40                           # heights over the water: yard, jetty, clubhouse floor
QX0, QX1 = -19.0, 23.0                                       # the quay runs between these
SX0, SX1, SY = 10.4, 14.8, 4.6                               # slipway: sides, and where it starts
WOODGREY, NAVY, WHITE, CREAM, RED = 0xb9b1a4, 0x1c3850, 0xf0ede4, 0xe9e4d6, 0xa62a1c


def shore(x):
    """Where the natural bank meets the water, on either side of the quay."""
    return 1.2*math.sin(x*.13 + 1) + .7*math.sin(x*.37) - (1.5 if x < 0 else .5) + .16*max(0, -42 - x, x - 44)**1.6      # far out it bends away: a bay on either side


def swell(x, y):
    """The land outside the yard is not flat: low mounds to the west, a rise with trees to the north."""
    d = max(-20.5 - x, x - 33, 0)
    s = shore(x)
    a = min(1, d/12)**1.4*max(0, min(1, (y - s - 3)/6))
    h = a*(.34 + .42*math.sin(x*.31 + .8*math.sin(y*.19))*math.cos(y*.27 + 1) + .20*math.sin(x*.71 + y*.47))
    n = max(0, min(1, (y - 27)/26))
    return h*(1 - .5*n) + n*n*(3 - 2*n)*(2.6 + .8*math.sin(x*.11 + 2)) + min(1, max(0, y - 26)/6)*.16*math.sin(x*.5 + y*.3)


HX0, HX1, HY0, HY1 = 31.0, 40.0, 5.4, 13.0                    # the boathouse: west, east, south, north
HG = YARD + .07                                              # the ground is level under it


def housed(x, y, m=.0):
    """Under the boathouse, or closer to it than m."""
    return HX0 - m < x < HX1 + m and HY0 - m < y < HY1 + m


def ground(x, y):
    h = ground0(x, y)
    d = math.hypot(max(HX0 - x, x - HX1, 0), max(HY0 - y, y - HY1, 0))
    if d >= 2.4:
        return h
    k = d/2.4
    k = k*k*(3 - 2*k)
    return HG + (h - HG)*k


def ground0(x, y):
    rise = swell(x, y) + 1.0*max(0, min(1, (y - 19)/20))**1.5 + .10*math.sin(x*.21 + 1)*math.sin(y*.17)*min(1, max(0, (y - 5)/5))*(1 if y > 17 or x > 17 or x < -12 else .0)
    if QX0 <= x <= QX1:
        return YARD + rise
    d = min(abs(x - QX0), abs(x - QX1))
    s = shore(x)*min(1, d/4)
    t = (y - s)/3.2
    h = YARD + rise if t >= 1 else -.9 + (YARD + .9)*max(0, t + .55)/1.55 if t > -.55 else -.9
    return h


def bank(x, y):
    """Beside the ends of the quay the shore falls away under water."""
    return ground(x, y) if not QX0 <= x <= QX1 else -.9 + max(0, .75 + y)*2.4


PATHS = [                                                    # centre lines and half widths of the gravel
    ([(12.5, 27), (12.2, 20), (10.5, 14), (7.6, 9.6), (4.6, 6.9), (1.2, 5.4), (-2, 5.0), (-3, 4.6), (-5, 4.2)], 1.05),
    ([(7.6, 9.6), (9.6, 7.6), (12.4, 5.6), (12.6, 4.2)], 1.25),
    ([(-1.6, 4.9), (-.4, 3.6), (0, 2.6)], 1.0),
    ([(15.5, 9.5), (29.5, 9.8)], 3.0),
    ([(10.5, 9.4), (15.5, 9.5)], 1.3),
    ([(-8, 4.4), (-11.5, 5.0), (-13.8, 6.4), (-14.8, 8.2), (-14.8, 9.8)], .85),
    ([(-17.4, 8.9), (-12.2, 8.9)], .70),
    # the walk along the shore to the fire place, and the garden walk behind the houses
    ([(-18.4, 2.7), (-21.4, 3.9), (-24.8, 6.0), (-29, 5.6), (-32.6, 6.9), (-36.4, 6.9)], .66),
    ([(-17.4, 8.9), (-20.3, 8.6), (-22.6, 7.5), (-24.8, 6.0)], .62),
    ([(-20.8, 8.4), (-21.6, 11.4), (-21.3, 15.4), (-19.3, 18.0), (-15.6, 18.15), (-10.6, 19.5), (-4, 19.9), (2, 19.3), (5.6, 17.3), (10.7, 15.2)], .58),
    ([(-38.2, 7.0), (-38.2, 7.05)], 2.35),
]
FIRE = (-38.2, 7.0)
# flower beds: a line and its half width
BEDS = dict(pole=([(6.6, 3.9), (6.6, 3.91)], 1.22), shop_w=([(-19.0, 10.7), (-19.0, 16.0)], .42), shop_n=([(-17.8, 16.95), (-11.8, 16.95)], .36), walk_a=([(-8.6, 21.1), (-5.2, 21.35)], .62), walk_b=([(-1.4, 21.1), (3.0, 20.5)], .60),
            gate_l=([(8.3, 24.45), (10.4, 24.45)], .46), gate_r=([(14.7, 24.45), (17.4, 24.45)], .46), bend=([(-22.9, 10.2), (-23.1, 12.0)], .55), turn=([(-26.9, 7.6), (-29.4, 7.5)], .60))
TREES = ((-15.9, 19.3, 8.6, "birch", 4), (-23.6, 14.2, 7.4, "birch", 9), (-13.0, 21.6, 11.5, "linden", 2), (6.2, 20.8, 10.4, "linden", 5), (17.0, 21.9, 12.0, "linden", 8), (26.4, 20.6, 10.8, "linden", 12), (31.3, 17.6, 8.2, "birch", 14), (-27.0, 13.5, 9.8, "linden", 17), (-3.2, 23.0, 9.4, "linden", 23))
GROVE = ((-31.6, 2.2, 8.4, "willow", 41), (-42.6, 12.4, 8.6, "linden", 42), (-43.6, 19.6, 11.0, "birch", 43), (-34.6, 23.2, 9.6, "birch", 45), (-28.4, 21.4, 9.0, "birch", 46), (-44.6, 4.6, 7.6, "birch", 47))
HAMMOCK = ((-27.0, 13.5), (-23.6, 14.2))
MOWN = ((-25.3, 13.7, 2.5), (-38.2, 7.0, 3.2), (-24.6, 2.6, 1.6))      # short grass: under the hammock, at the fire, by the boat


def off(x, y, lines):
    """How far from the nearest of these strips, for arrays; less than nothing inside."""
    d = np.full(np.shape(x), 99.0)
    for pts, w in lines:
        for a, b in zip(pts, pts[1:]):
            a, b = np.array(a, float), np.array(b, float)
            ab = b - a
            t = np.clip(((x - a[0])*ab[0] + (y - a[1])*ab[1])/(ab @ ab), 0, 1)
            d = np.minimum(d, np.hypot(x - a[0] - t*ab[0], y - a[1] - t*ab[1]) - w)
    return d


def bed_mask(x, y):
    return np.clip(.5 - off(x, y, BEDS.values())/.10, 0, 1)


def wild(x, y):
    """0 lawn .. 1 long grass, for arrays."""
    wob = .28*np.sin(x*1.3 + 1.1*np.sin(y*.9)) + .16*np.sin(y*2.3 + x*.7)
    m = np.clip(np.maximum.reduce([-20.3 - x, x - 31.8, y - 25.5, -.5 - y])/.8 + wob*.5, 0, 1)      # west, east, behind the fence
    m = np.minimum(m, np.clip((off(x, y, PATHS) - .55 + wob*.8)/.45, 0, 1))
    for a, b, r in MOWN:
        m = np.minimum(m, np.clip((np.hypot(x - a, y - b) - r + wob)/.6, 0, 1))
    for a, b, h, *_ in TREES:                                # and round the trunks, where the mower turns
        if a > -19 and b < 25:
            m = np.maximum(m, np.clip((.55 + .055*h + wob*.5 - np.hypot(x - a, y - b))/.35, 0, 1)*(off(x, y, PATHS) > .15))
    return np.where(bed_mask(x, y) > .3, 0, m)


def path_mask(x, y):
    """0 grass .. 1 gravel, for arrays."""
    d = np.minimum(off(x, y, PATHS), 9.0)
    wob = .10*np.sin(x*2.1 + 1.7*np.sin(y*1.3)) + .07*np.sin(y*3.7 + x*1.1) + .05*np.sin(x*7.3 - y*5.1)
    return np.clip(.5 - (d + wob)/.36, 0, 1)


def terrain():
    xs = np.unique(np.round(np.r_[np.arange(-66, -50, 2.0), np.arange(-50, -24, 1.0), np.arange(-24, QX0, .5), np.arange(QX0, QX1, 1.0), QX1, np.arange(QX1, 32, .5), np.arange(32, 66, 2.0), SX0, SX1], 3))
    ys = np.unique(np.round(np.r_[np.arange(-6, 0, .75), 0, .42, np.arange(1, 6, .6), SY, np.arange(6, 26, 1.2), np.arange(26, 62, 2.0)], 3))
    V, F, id_ = [], [], {}
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            id_[i, j] = len(V)
            V.append((x, y, bank(x, y) if y < 0 else ground(x, y) if not (QX0 <= x <= QX1 and y < .5) else YARD))
    for i in range(len(xs)-1):
        for j in range(len(ys)-1):
            cx, cy = (xs[i]+xs[i+1])/2, (ys[j]+ys[j+1])/2
            if QX0 < cx < QX1 and cy < .42 or SX0 < cx < SX1 and cy < SY:
                continue
            F.append((id_[i, j], id_[i+1, j], id_[i+1, j+1], id_[i, j+1]))
    used = sorted({k for f in F for k in f})
    m = {k: n for n, k in enumerate(used)}
    add("ground", [V[k] for k in used], [[m[k] for k in f] for f in F], smooth=80)
    # lake bed near the shore, so shallow water has something under it
    X, Y = np.meshgrid(np.r_[np.arange(-64, 66, 6.0)], np.array([-30, -14, -6, -5.9, .2]), indexing="ij")
    Z = np.where(Y < -20, -3.2, np.where(Y < -10, -2.4, -1.4))
    sheet(np.stack([X, Y, Z], -1), "slip", 0x6d7058, flip=True)


def quay():
    # facing wall, with the opening of the slipway
    for x0, x1 in ((QX0, SX0), (SX1, QX1)):
        n = max(1, round((x1 - x0)/2))
        P = [[(x0 + (x1 - x0)*i/n, 0, z) for i in range(n+1)] for z in (-1.6, -.05, .12, .74)]
        sheet(P, "stone", np.array([[c]*3 for c in np.repeat((.30, .42, .72, 1), n+1)]), smooth=0)
        # capping stones
        x = x0
        while x < x1 - .05:
            w = min(rng.uniform(1.05, 1.5), x1 - x)
            w = x1 - x if x1 - x - w < .5 else w
            box((x + w/2, .22, .85), (w - .012, .52, .225), "pave", int(rng.choice([0xf4efe4, 0xe6e2d8, 0xfffaf0])), .018)
            x += w
    for x in (QX0, QX1):                                    # returns
        sg = -1 if x == QX0 else 1
        P = [[(x, (-.0 if sg > 0 else 3.5) + sg*3.5*i/3, z) for i in range(4)] for z in (-1.4, .1, .95)]
        sheet(P, "stone", 0xb0aa9c, smooth=0)
    # paved strip behind the edge
    y = .5
    for row, d in enumerate((.86, .86, .86)):
        x = QX0 + (row % 2)*.4
        while x < QX1:
            w = rng.uniform(.9, 1.5)
            if not (SX0 - .2 < x + w and x < SX1 + .2):
                g = .86 + rng.random()*.2
                box((x + w/2, y + d/2, .935), (w - .014, d - .014, .06), "pave", (g, g*.985, g*.95), .008)
            x += w
        y += d
    # mooring rings and iron bollards
    for x in (-16, -11.5, -6, 4.2, 8, 17.5, 21):
        lathe([(.13, 0), (.13, .03), (.075, .05), (.065, .20), (.10, .25), (.115, .29), (.09, .34), (0, .36)], "iron", 0x2a2d30, 18, (x, .26, .96))
    for x in (-13.5, -8.5, 6, 19.5):
        ring((x, -.03, .52), .085, .013, "iron", 0x4a443e, rot=R("X", 80))
    # a ladder down from the quay
    with at(-7.6, -.05, 0):
        for sx in (-.2, .2):
            tube([(sx, .3, 1.0), (sx, .22, 1.18), (sx, .05, 1.2), (sx, -.04, 1.1), (sx, -.04, -1)], .019, "steel", 0xb8bcbc)
        for z in np.arange(-.6, 1.0, .28):
            cyl((-.2, -.04, z), (.2, -.04, z), .015, "steel", 0xb8bcbc, seg=8)


def ring(c, r, t, mat, col=None, rot=None, seg=16):
    P = [Vector((r*math.cos(2*math.pi*k/seg), r*math.sin(2*math.pi*k/seg), 0)) for k in range(seg)]
    if rot is not None:
        P = [rot @ p for p in P]
    tube([p + Vector(c) for p in P], t, mat, col, 6, closed=True)


def slipway():
    y0, y1, z0, z1 = SY, -8.0, YARD, -1.0
    f = lambda y: z0 + (z1 - z0)*(y0 - y)/(y0 - y1)
    ys = np.linspace(y0, y1, 15)
    P = [[(x, y, f(y)) for x in np.linspace(SX0, SX1, 5)] for y in ys]
    zz = np.repeat([f(y) for y in ys], 5)
    c = np.clip((zz - .02)/.3, 0, 1)[:, None]
    sheet(P, "slip", (1-c)*np.array([.10, .13, .07]) + c*np.array([.92, .90, .86]), smooth=80, flip=True)
    for x, s in ((SX0, 1), (SX1, -1)):
        q = [[(x, y, max(f(y), -1.3) - .3) for y in ys], [(x, y, YARD if y > 0 else max(f(y) + .16, -.2)) for y in ys]]
        sheet(q, "stone", 0xc8c2b4, flip=s > 0, smooth=0)
        for y in np.arange(4.1, -3, -.93):                  # curb
            box((x - s*.092, y, max(YARD if y > 0 else 0, f(y) + .12) - .03), (.22, .91, .22), "pave", 0xe8e4da, .015, R("X", 0 if y > .4 else 8.7))
    for y in np.arange(3.9, -1.4, -.55):                     # cleats for the feet
        box(((SX0 + SX1)/2, y, f(y) + .012), (SX1 - SX0 - .7, .07, .03), "wood", 0x8b8378, .006, R("X", 8.8))


def planks(x0, x1, y0, y1, z, along="x", w=.142, gap=.009, t=.038, col=WOODGREY, mat="wood", over=.0, h=None):
    """Boards lying across. h(x, y): height instead of z."""
    a0, a1, b0, b1 = (y0, y1, x0, x1) if along == "x" else (x0, x1, y0, y1)
    n = int(round((a1 - a0)/(w + gap)))
    p = (a1 - a0)/n
    for i in range(n):
        a = a0 + (i+.5)*p
        g = rng.uniform(.80, 1.12)
        c = np.array(lin(col))*g*np.array([1, rng.uniform(.96, 1.0), rng.uniform(.90, 1.0)])
        o0, o1 = rng.uniform(-over, over, 2)
        s = (b1 - b0 + o1 - o0, p - gap, t) if along == "x" else (p - gap, b1 - b0 + o1 - o0, t)
        ce = ((b0+b1+o0+o1)/2, a, z) if along == "x" else (a, (b0+b1+o0+o1)/2, z)
        zz = (h(*ce[:2]) if h else z) - t/2 + rng.uniform(-.0015, .0015)
        box((ce[0], ce[1], zz), s, mat, tuple(c), .005, R("Y" if along == "x" else "X", rng.uniform(-.12, .12)))


def pile(x, y, top=1.42, r=.115, cap=True):
    tube([(x, y, -2.4), (x, y, -.05), (x, y, .18), (x, y, top)], [r*1.04, r*1.03, r, r*.97], "wood", np.repeat(np.array([[.16, .17, .11], [.20, .22, .13], [.62, .58, .50], [.80, .76, .70]]), 14, 0), 14)
    if cap:
        lathe([(r*1.10, 0), (r*1.10, .035), (r*.5, .085), (0, .10)], "satin", 0xe9e7df, 16, (x, y, top - .02))


def cleat(x, y, z, turn=0):
    with at(x, y, z, turn):
        tube([(-.15, 0, .075), (-.09, 0, .066), (0, 0, .06), (.09, 0, .066), (.15, 0, .075)], [.010, .015, .018, .015, .010], "steel", 0x9ea3a5, 8)
        for s in (-.045, .045):
            cyl((s, 0, 0), (s, 0, .06), .014, "steel", 0x9ea3a5, seg=8)
        box((0, 0, .004), (.17, .06, .008), "steel", 0x9ea3a5, .002)


JX = 1.25                                                    # half the width of the jetty
JY = -27.0
FING = [(-9.6, 1), (-9.6, -1), (-17.2, 1), (-17.2, -1)]       # finger piers: y, side
FLEN = 6.4
HEAD = (-7.2, 7.2, JY, JY + 2.6)


def jh(x, y):
    return DECK if y < -1.6 else DECK + (YARD + .02 - DECK)*min(1, (y + 1.6)/1.55)


def jetty():
    planks(-JX, JX, JY + 2.6, .0, DECK, "x", over=.012, h=jh)
    planks(HEAD[0], HEAD[1], HEAD[2], HEAD[3], DECK, "y", over=.012)
    for y, s in FING:
        planks(min(s*JX, s*(JX+FLEN)), max(s*JX, s*(JX+FLEN)), y - .42, y + .42, DECK, "y", over=.006)
        for q in (-.33, .33):
            beam((s*JX, y+q, DECK-.12), (s*(JX+FLEN), y+q, DECK-.12), .09, .16, "wood", 0x9b9184)
        pile(s*(JX + FLEN - .2), y - .55, 1.5)
        pile(s*(JX + FLEN*.5), y - .55, 1.35)
    for x in (-JX + .12, 0, JX - .12):                       # stringers, and a kerb along the edge
        beam((x, JY + 2.6, DECK - .13), (x, -.1, DECK - .11), .10, .18, "wood", 0x8d8377)
    for y in (JY + .15, JY + 1.3, JY + 2.45):
        beam((HEAD[0], y, DECK - .13), (HEAD[1], y, DECK - .13), .10, .18, "wood", 0x8d8377)
    kerb = lambda a, b: beam(a, b, .10, .075, "wood", 0xa79d8f, bev=.012)
    zk = DECK + .07
    for s in (-1, 1):
        ys = [-1.7] + sum([[y + .5, y - .5] for y, q in FING if q == s], []) + [JY + 2.7]
        for a, b in zip(ys[::2], ys[1::2]):
            kerb((s*(JX - .06), a, zk), (s*(JX - .06), b, zk))
            for y in np.arange(a - .3, b, -1.6):
                box((s*(JX - .06), y, DECK + .018), (.09, .16, .036), "wood", 0x9b9184)
    for a, b in (((HEAD[0] + .06, JY + .06, zk), (HEAD[1] - .06, JY + .06, zk)), ((HEAD[0] + .06, JY + .1, zk), (HEAD[0] + .06, JY + 2.5, zk)), ((HEAD[1] - .06, JY + .1, zk), (HEAD[1] - .06, JY + 2.5, zk)),
                 ((HEAD[0] + .06, JY + 2.54, zk), (-JX - .1, JY + 2.54, zk)), ((JX + .1, JY + 2.54, zk), (HEAD[1] - .06, JY + 2.54, zk))):
        kerb(a, b)
    for y in (-3.4, -6.4, -12.6, -15.0, -20.4, -23.2):
        for s in (-1, 1):
            pile(s*(JX + .10), y, 1.42 if y != -6.4 else 1.62)
    for x in (-7.3, -3.6, 3.6, 7.3):
        pile(x, JY - .1, 1.5)
        if abs(x) > 5:
            pile(x, JY + 2.7, 1.5)
    for y, s in ((-4.5, -1), (-7.8, -1), (-11, -1), (-14, -1), (-4.5, 1), (-7.8, 1), (-11, 1), (-14, 1), (-19, 1), (-19, -1), (-22, 1)):
        cleat(s*(JX - .22), y, DECK, 90)
    for y, s in FING:
        for d in (1.6, 5.2):
            for q in (-.3, .3):
                cleat(s*(JX + d), y + q, DECK)
    for x in (-5, -2.5, 2.5, 5):
        cleat(x, JY + .32, DECK)
    # swimming ladder at the head
    with at(5.9, JY - .04, 0):
        for sx in (-.2, .2):
            tube([(sx, .45, DECK + .0), (sx, .42, DECK + .62), (sx, .15, DECK + .78), (sx, -.03, DECK + .6), (sx, -.05, -1.1)], .019, "steel", 0xc4c8c8)
        for z in np.arange(-.8, DECK, .27):
            box((0, -.05, z), (.4, .07, .02), "steel", 0xb8bcbc, .004)
    # service pillar: water and power
    for y in (-8.9, -21.6):
        with at(-JX + .28, y, DECK):
            box((0, 0, .46), (.17, .17, .92), "satin", 0xe8eaea, .02)
            box((0, 0, .95), (.21, .21, .05), "satin", NAVY, .015)
            box((.09, 0, .62), (.02, .11, .15), "matt", 0x2b4a66, .004)
            with zone("glow"):
                box((0, 0, .895), (.174, .174, .05), "glow", 0xffd9a0, .004)
    for y in LAMPS_JETTY:
        s = 1 if y in (-5.4, -16.4) else -1
        with at(s*(JX - .10), y, DECK):
            bollard_lamp()
    for x in (-4.2, 4.2):
        with at(x, JY + .14, DECK):
            bollard_lamp()


LAMPS_JETTY = (-2.2, -5.4, -12.9, -16.4, -22.6)


def bollard_lamp():
    box((0, 0, .30), (.085, .085, .60), "paint", NAVY, .008)
    with zone("glow"):
        cyl((0, 0, .61), (0, 0, .70), .036, "glow", 0xffc27a, seg=12)
    for k in range(4):
        w = math.pi/4 + k*math.pi/2
        cyl((.05*math.cos(w), .05*math.sin(w), .60), (.05*math.cos(w), .05*math.sin(w), .72), .005, "iron", 0x20303c, seg=6)
    lathe([(.075, 0), (.075, .012), (.02, .05), (0, .055)], "satin", NAVY, 16, (0, 0, .715))


def fence():
    """White pickets along the back, with a gate."""
    y0 = 25.2
    def pickets(a, b):
        L = math.dist(a, b)
        n = int(L/.135)
        ang = math.degrees(math.atan2(b[1]-a[1], b[0]-a[0]))
        with at(a[0], a[1], 0, ang):
            pass
        for i in range(n+1):
            t = i/n
            x, y = a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t
            z = ground(x, y)
            with at(x, y, z, ang):
                if i % 14 == 0:
                    box((0, .06, .55), (.10, .10, 1.22), "paint", WHITE, .008)
                    lathe([(.075, 0), (.075, .02), (.0, .07)], "paint", WHITE, 4, (0, .06, 1.16), R("Z", 45))
                prism([(-.041, .10), (.041, .10), (.041, .95), (0, 1.02), (-.041, .95)], -.011, .011, "paint", WHITE, R("X", 90), smooth=0)
        for z in (.30, .78):
            for k in range(0, int(L), 4):
                p, q = min(1, k/L), min(1, (k+4)/L)
                xa, ya, xb, yb = a[0]+(b[0]-a[0])*p, a[1]+(b[1]-a[1])*p, a[0]+(b[0]-a[0])*q, a[1]+(b[1]-a[1])*q
                beam((xa, ya+.03, ground(xa, ya)+z), (xb, yb+.03, ground(xb, yb)+z), .07, .032, "paint", WHITE)
    pickets((-17, y0), (10.9, y0))
    pickets((14.1, y0), (31, y0))
    pickets((11.02, y0 - .05), (12.48, y0 - .05)); pickets((12.52, y0 - .05), (13.98, y0 - .05))      # the gate, closed
    for x in (10.9, 14.1):
        z = ground(x, y0)
        box((x, y0, z + 1.35), (.16, .16, 2.75), "paint", NAVY, .012)
    z = ground(12.5, y0)
    beam((10.6, y0, z + 2.62), (14.4, y0, z + 2.62), .12, .16, "paint", NAVY)
    box((12.5, y0, z + 2.25), (2.7, .05, .46), "paint", WHITE, .01)
    plate("Sign_gate", [(11.2, y0 - .032, z + 2.05), (13.8, y0 - .032, z + 2.05), (13.8, y0 - .032, z + 2.45), (11.2, y0 - .032, z + 2.45)])


POLE = (6.6, 3.9)
MAST = 9.2


def flagpole():
    x, y = POLE
    with at(x, y, YARD):
        lathe([(.32, 0), (.32, .10), (.22, .16)], "pave", 0xe8e4da, 24)
        tube([(0, 0, .1), (0, 0, 3), (0, 0, 6), (0, 0, MAST)], [.066, .062, .050, .034], "satin", WHITE, 16)
        lathe([(0, 0), (.05, .02), (.066, .066), (.05, .11), (0, .132)], "brass", 0xe0b04a, 16, (0, 0, MAST))
        # yard, across the wind so that the flags stand clear
        a = math.radians(-28)
        d = Vector((math.cos(a), math.sin(a), 0))
        tube([-d*1.75 + Vector((0, 0, 6.5)), Vector((0, 0, 6.5)), d*1.75 + Vector((0, 0, 6.5))], [.018, .032, .018], "satin", WHITE, 12)
        for s in (-1, 1):
            tube([d*s*1.7 + Vector((0, 0, 6.5)), (0, 0, 7.6)], .006, "steel", 0xaab0b2, 6)
            tube([d*s*1.62 + Vector((0, 0, 6.48)), d*s*.9 + Vector((0, 0, 3.6)), d*s*.10 + Vector((0, 0, 1.25))], .0042, "matt", 0xe8e2d2, 5)
        tube([(.05, 0, MAST - .05), (.075, .02, 4), (.066, 0, 1.3)], .0042, "matt", 0xe8e2d2, 5)
        cleat_v = [(.066, 0, 1.1), (.10, 0, 1.13), (.10, 0, 1.30), (.066, 0, 1.27)]
        tube([(.10, 0, 1.06), (.09, 0, 1.2), (.10, 0, 1.34)], .010, "steel", 0x9ea3a5, 8)
        coil((.105, 0, 1.13), .085, 7, .0045, 0xe8e2d2)
    PL["flag_top"] = (x, y, YARD + MAST - .12)
    for n, s in (("flag_left", -1), ("flag_right", 1)):
        PL[n] = (x + d.x*s*1.62, y + d.y*s*1.62, YARD + 6.42)


PL = {}                                                      # places the game needs to know


def coil(c, r, n, t, col=None, flat=False, mat="matt", seed=0):
    """A coiled rope: hanging, or flat on the ground."""
    q = np.random.default_rng(abs(seed) + 3)
    P = []
    for k in range(n*14 + 1):
        w = 2*math.pi*k/14
        rr = r*(1 + .05*math.sin(w*.37 + seed) + .03*q.random())
        if flat:
            rr = r*(1 - .72*(k/(n*14)))
            P.append((c[0] + rr*math.cos(w), c[1] + rr*math.sin(w), c[2] + t + (.25*t*math.sin(w*3))))
        else:
            P.append((c[0] + t*2.0*math.sin(w*.21 + seed), c[1] + rr*.62*math.cos(w), c[2] - rr*(1 - math.sin(w)*1.0)))
    tube(P, t, mat, col, 6)


def build():
    with zone("site"):
        terrain()
        quay()
        slipway()
    with zone("dock"):
        jetty()
    with zone("yard"):
        fence()
        flagpole()
