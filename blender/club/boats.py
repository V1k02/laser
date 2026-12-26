"""Boats. Local axes: +X bow, +Y port, z = 0 the waterline."""
import math, os
import numpy as np
from kit import *
import kit
from site_ import *

MATS["hull"] = dict(rough=.20, coat=1)                       # topsides, coloured by the game for each boat
here = os.path.dirname(os.path.abspath(__file__))


def herm(xs, ys, x):
    xs, ys = np.array(xs, float), np.array(ys, float)
    d = np.gradient(ys, xs)
    i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)
    h = xs[i+1] - xs[i]
    t = np.clip((x - xs[i])/h, 0, 1)
    return (2*t**3 - 3*t**2 + 1)*ys[i] + (t**3 - 2*t**2 + t)*h*d[i] + (-2*t**3 + 3*t**2)*ys[i+1] + (t**3 - t**2)*h*d[i+1]


class Hull:
    def __init__(self, X, B, S, K, e=(.8, 1.15)):
        self.X, self.B, self.S, self.K, self.e = X, B, S, K, e

    def b(self, x): return max(0.0, float(herm(self.X, self.B, x)))
    def s(self, x): return float(herm(self.X, self.S, x))
    def k(self, x): return float(herm(self.X, self.K, x))

    def p(self, x, t, side=1, out=0.0):
        """t: 0 at the keel .. 1 at the sheer"""
        w = t*math.pi/2
        b, s, k = self.b(x), self.s(x), self.k(x)
        return (x, side*(b*math.sin(w)**self.e[0] + out*math.sin(w)), k + (s - k)*(1 - math.cos(w))**self.e[1] - out*math.cos(w))


def skin(h, xs, ts, mat, col=None, out=0.0, inside=False):
    for sd in (1, -1):
        sheet([[h.p(x, t, sd, out) for t in ts] for x in xs], mat, col, flip=(sd > 0) == inside, smooth=70, grain=(1, 0, 0))


def sloop():
    """A club keelboat of 6.8 m, white cabin, blue sail cover."""
    h = Hull([-3.3, -2.2, -.6, 1.0, 2.2, 3.0, 3.45], [.86, 1.08, 1.22, 1.10, .74, .34, .015], [.62, .60, .60, .66, .74, .81, .86], [-.02, -.20, -.34, -.32, -.18, .02, .60], (.72, 1.2))
    xs = np.r_[np.linspace(-3.3, 2.6, 22), np.linspace(2.72, 3.45, 7)]
    zs = lambda x, z: next((t for t in np.linspace(0, 1, 60) if h.p(x, t)[2] >= z), 1.0)
    T = np.linspace(.10, 1, 12)
    skin(h, xs, T, "hull")
    skin(h, xs, np.linspace(0, .10, 3), "satin", 0x8c1f16)
    for z0, z1, c in ((.03, .085, NAVY), (.50, .53, NAVY)):   # boot top and cove line
        for sd in (1, -1):
            sheet([[h.p(x, zs(x, z0 + (h.s(x) - .6)*(z0 > .3)), sd, .003), h.p(x, zs(x, z1 + (h.s(x) - .6)*(z0 > .3)), sd, .003)] for x in xs[:-3]], "satin", c, flip=sd < 0)
    # transom
    q = [h.p(-3.3, t, 1) for t in np.linspace(0, 1, 9)] + [h.p(-3.3, t, -1) for t in np.linspace(1, 0, 9)[:-1]]
    add("hull", q, [tuple(range(len(q)))], smooth=0)
    # deck with a hole for the cockpit
    ck = (-2.75, -.95, .56)
    gx = np.unique(np.r_[xs, ck[0], ck[1]])
    V, F = [], []
    for x in gx:
        b, s = h.b(x) - .012, h.s(x)
        for f in (-1, -.55, 0, .55, 1):
            y = f*b if abs(f) != .55 else math.copysign(min(.56, b*.7), f)
            V.append((x, y, s + .05*(1 - (y/max(b, .02))**2)*min(1, b)))
    for i in range(len(gx)-1):
        for j in range(4):
            if ck[0] <= gx[i] and gx[i+1] <= ck[1] + 1e-6 and j in (1, 2):
                continue
            F.append((i*5+j, (i+1)*5+j, (i+1)*5+j+1, i*5+j+1))
    add("satin", V, F, 0xe4e5e0, smooth=50)
    for sd in (1, -1):                                       # toe rail
        tube([(x, sd*(h.b(x) - .02), h.s(x) + .018) for x in xs[:-1]], .016, "varnish", 0xffffff, 6)
    # cockpit
    zf = .20
    x0, x1, w = ck
    for a, b in (((x0, -w), (x1, -w)), ((x1, -w), (x1, w)), ((x1, w), (x0, w)), ((x0, w), (x0, -w))):
        add("satin", [(*a, zf), (*b, zf), (*b, .66), (*a, .66)], [(3, 2, 1, 0)], 0xe9eae6, smooth=0)
    add("satin", [(x0, -w, zf), (x1, -w, zf), (x1, w, zf), (x0, w, zf)], [(0, 1, 2, 3)], 0xc9cdca, smooth=0)
    for sd in (1, -1):
        for i in range(4):
            box(((x0+x1)/2, sd*(w - .05 - i*.082), .47), (x1 - x0 - .02, .076, .022), "oak", 0xd9a468, .004)
        box(((x0+x1)/2, sd*(w - .33), .34), (x1 - x0, .02, .26), "satin", 0xe9eae6, .003)
        box(((x0+x1)/2 + .1, sd*(w + .03), .70), (x1 - x0 + .3, .05, .13), "satin", 0xecedea, .015)
        lathe([(.045, 0), (.05, .01), (.032, .03), (.032, .07), (.045, .085), (.03, .10), (0, .10)], "steel", 0xc8cccc, 16, (-1.7, sd*(w + .15), .64))
    # cabin trunk
    P = []
    for x, hw, zt in ((-.95, .70, 1.02), (-.90, .72, 1.06), (.2, .70, 1.06), (1.1, .55, 1.00), (1.62, .40, .90), (1.95, .26, .74)):
        zb = h.s(x) + .02
        P.append([(x, y, z) for y, z in ((-hw - .04, zb), (-hw, zb + (zt - zb)*.8), (-hw*.86, zt - .012), (-hw*.4, zt + .03), (0, zt + .035), (hw*.4, zt + .03), (hw*.86, zt - .012), (hw, zb + (zt - zb)*.8), (hw + .04, zb))])
    sheet(P, "satin", 0xeeefec, smooth=38, flip=True)
    q = P[0]
    add("satin", q, [tuple(range(len(q)))], 0xeeefec, smooth=0)
    for sd in (1, -1):                                       # windows
        for xa, xb in ((-.65, .05), (.25, .85)):
            def on(x, u):
                hw = np.interp(x, [-.9, .2, 1.1], [.72, .70, .55])
                zt = np.interp(x, [-.9, .2, 1.1], [1.06, 1.06, 1.0])
                zb = h.s(x) + .02
                return (x, sd*(hw + .04 - .04*u + .004), zb + (zt - zb)*.8*u)
            sheet([[on(x, .42), on(x, .88)] for x in np.linspace(xa, xb, 5)], "gel", 0x10181d, flip=sd < 0, smooth=30)
    box((-.965, 0, .80), (.03, .50, .52), "varnish", 0xe8c8a0, .005)
    box((-.55, 0, 1.105), (.75, .56, .035), "satin", 0xe4e5e1, .012)
    box((1.25, 0, 1.03), (.42, .42, .05), "gel", 0x2a3b45, .015)
    for sd in (1, -1):
        tube([(-.4, sd*.52, 1.07), (-.35, sd*.52, 1.12), (.5, sd*.50, 1.12), (.55, sd*.50, 1.06)], .012, "varnish", None, 6)
    # mast, boom, rigging
    mh = 8.7
    tube([(.55, 0, 1.05), (.55, 0, 5), (.50, 0, mh)], [.050, .048, .034], "satin", 0xc9cdce, 12)
    tube([(.47, 0, 1.75), (-2.35, 0, 1.68)], .038, "satin", 0xc9cdce, 10)
    n = 15                                                   # the sail flaked on the boom under its cover
    Pc = []
    for i in range(n):
        t = i/(n-1)
        x = .56 - 2.88*t
        r = (.175 - .095*t)*(1 + .05*math.sin(i*2.4))
        Pc.append([(x, r*.62*math.sin(w)*(1 + .06*math.sin(3*w + i)), 1.70 + r*1.05 - .02*t - r*1.12*math.cos(w)) for w in np.linspace(0, 2*math.pi, 13)])
    sheet(Pc, "canvas", 0x1f4e86, smooth=80, flip=True)
    for i in (2, 5, 8, 11):
        x = Pc[i][0][0]
        tube([(x, y*1.02, z) for _, y, z in Pc[i][:-1]], .006, "canvas", 0xe9e9e4, 5, closed=True)
    tube([(.62, 0, 1.55), (.60, 0, 2.5), (.58, 0, 2.62)], [.11, .085, .05], "canvas", 0x1f4e86, 12)
    fst, fsb = (.50, 0, 7.6), (3.28, 0, .90)
    q = [Vector(fsb).lerp(Vector(fst), t) for t in (0, .03, .05, .5, .93, .96, 1)]
    tube(q, [.012, .012, .045, .040, .022, .008, .006], "canvas", np.repeat(np.array([[.4]*3, [.4]*3, [.86, .86, .83], [.86, .86, .83], [.86, .86, .83], [.4]*3, [.4]*3]), 10, 0), 10)
    st = lambda a, b, r=.0042: tube([a, b], r, "steel", 0x8d9294, 5, caps=False)
    for sd in (1, -1):
        sp = (.50, sd*.58, 4.75)
        cyl((.52, sd*.03, 4.70), sp, .014, "satin", 0xc9cdce, r2=.009, seg=8)
        st((.45, sd*(h.b(.45) - .06), .70), sp); st(sp, (.50, sd*.02, 7.6)); st((.30, sd*(h.b(.3) - .10), .70), (.52, sd*.03, 4.65))
    st((-3.2, 0, .72), (.50, 0, mh))
    lathe([(.0, 0), (.02, .01), (.012, .05), (0, .16)], "satin", 0x30363a, 8, (.50, 0, mh))
    tube([(-.95, .12, .74), (-1.5, .05, 1.2), (-2.3, 0, 1.62)], .006, "matt", 0x1f4e86, 5)
    # pulpit, pushpit, lifelines
    for sd in (1, -1):
        s0 = [(x, sd*(h.b(x) - .06), h.s(x)) for x in (2.1, .9, -.4, -1.7)]
        for p in s0[1:]:
            cyl(p, (p[0], p[1], p[2] + .56), .011, "steel", 0xc8cccc, seg=8)
        tube([(2.05, sd*(h.b(2.05) - .06), h.s(2.05)), (2.10, sd*(h.b(2.1) - .06), 1.30), (2.8, sd*.36, 1.38), (3.38, sd*.10, 1.42), (3.42, 0, 1.42)], .012, "steel", 0xc8cccc, 8)
        cyl((2.85, sd*(h.b(2.85) - .05), h.s(2.85)), (2.9, sd*.32, 1.385), .011, "steel", 0xc8cccc, seg=8)
        tube([(-2.35, sd*(h.b(-2.35) - .06), .60), (-2.40, sd*(h.b(-2.4) - .06), 1.20), (-3.2, sd*(h.b(-3.2) - .10), 1.20), (-3.26, sd*.30, 1.20)], .012, "steel", 0xc8cccc, 8)
        cyl((-3.2, sd*(h.b(-3.2) - .10), .62), (-3.2, sd*(h.b(-3.2) - .10), 1.20), .011, "steel", 0xc8cccc, seg=8)
        for dz in (.55, .28):
            st((-2.4, sd*(h.b(-2.4) - .06), .62 + dz), (2.1, sd*(h.b(2.1) - .06), h.s(2.1) + dz), .0035)
        for x in (-1.7, .1, 1.4):                            # fenders
            y = sd*(h.b(x) + .095)
            lathe([(0, 0), (.05, .015), (.085, .06), (.09, .12), (.09, .38), (.085, .44), (.05, .485), (.02, .50), (.02, .54)], "satin", 0xe8e9e6, 14, (x, y, .02))
            lathe([(.088, .435), (.053, .487), (.024, .503), (.024, .545)], "satin", NAVY, 14, (x, y, .021))
            tube([(x, y, .55), (x, sd*(h.b(x) - .03), .70), (x, sd*(h.b(x) - .06), .90)], .005, "matt", 0xe8e2d2, 5)
    # rudder, tiller, outboard
    prism([(-3.36, -.7), (-3.60, -.68), (-3.58, .55), (-3.36, .62)], -.02, .02, "gel", 0xe9eae6, R("X", 90))
    tube([(-3.45, 0, .62), (-3.3, 0, .80), (-2.3, .06, .92)], [.022, .020, .016], "varnish", None, 8)
    with at(-3.36, -.45, .25):
        outboard(.62)
    coil((-1.0, -.45, .92), .10, 5, .006, 0x2458a0)
    coil((2.2, .2, h.s(2.2) + .055), .16, 5, .008, 0xe8e2d2, flat=True)
    cleat(2.75, 0, h.s(2.75) + .05)


def outboard(s=1.0, col=0x23282c):
    """An outboard engine on its bracket, leg down. The origin is on the transom."""
    k = s
    box((-.05*k, 0, .28*k), (.12*k, .22*k, .30*k), "satin", 0x3a4045, .01)
    P = []
    for z, l, w in ((.34, .40, .24), (.40, .50, .30), (.58, .54, .32), (.74, .48, .28), (.80, .34, .20)):
        P.append([(-.20*k + l*k/2*math.copysign(abs(math.cos(a))**.6, math.cos(a)) - .05*k, w*k/2*math.copysign(abs(math.sin(a))**.6, math.sin(a)), z*k + .1*k) for a in np.linspace(0, 2*math.pi, 21)])
    sheet(P, "gel", col, smooth=50)
    add("gel", P[-1][:-1], [tuple(range(20))], col, smooth=0)
    add("gel", P[0][:-1], [tuple(range(20))[::-1]], col, smooth=0)
    box((-.22*k, 0, .15*k), (.16*k, .11*k, .62*k), "satin", 0x31373b, .03*k)
    prism([(-.33*k, -.62*k), (-.12*k, -.62*k), (-.12*k, .1*k), (-.32*k, .1*k)], -.02*k, .02*k, "satin", 0x31373b, R("X", 90))
    lathe([(0, 0), (.045*k, .06*k), (.055*k, .16*k), (.05*k, .34*k), (0, .42*k)], "satin", 0x31373b, 12, (-.02*k, 0, -.52*k), R("Y", -90))


def clinker(L, B, D, n=8, varn=True, col=None, nx=30, sheer=.30):
    """A lapstrake boat. Returns its Hull."""
    a = L/2
    h = Hull([-a, -.72*a, -.2*a, .3*a, .7*a, .92*a, a], [B*.30, B*.42, B*.5, B*.46, B*.27, B*.09, .012], [D*1.02, D*.90, D*.80, D*.84, D*.98, D*1.12, D*1.18], [-D*.16, -D*.26, -D*.30, -D*.28, -D*.20, -D*.02, D*.55], (.74, 1.12))
    xs = np.r_[np.linspace(-a, .7*a, nx - 8), np.linspace(.74*a, a, 8)]
    mat = "varnish" if varn else "paint"
    ts = np.linspace(.03, 1, n + 1)
    for i in range(n):
        g = rng.uniform(.82, 1.12)
        c = (g, g*.97, g*.93) if varn else tuple(np.array(lin(col))*rng.uniform(.97, 1.02))
        t0, t1 = ts[i], ts[i+1]
        for sd in (1, -1):
            lap = lambda x: .012*min(1, (a - x)/(.25*a) + .05)
            sheet([[h.p(x, t0, sd, 0), h.p(x, t0, sd, lap(x)), h.p(x, (t0+t1)/2, sd, lap(x)*.55), h.p(x, t1, sd, 0.001)] for x in xs], mat, c, flip=sd < 0, smooth=25, grain=(1, 0, 0))
    skin(h, xs, np.linspace(.03, .985, 9), mat, (.62, .58, .54) if varn else 0xc9a880, out=-.012, inside=True)
    for i, x in enumerate(np.linspace(-.9*a, .82*a, int(L/.26))):   # steamed ribs
        tube([h.p(x, t, 1, -.018) for t in np.linspace(.98, .05, 8)] + [h.p(x, t, -1, -.018) for t in np.linspace(.05, .98, 8)], .010, "varnish", 0xffe2c0, 5, caps=False)
    for sd in (1, -1):                                       # gunwale and rubbing strake
        tube([Vector(h.p(x, 1, sd, .010)) + Vector((0, 0, .006)) for x in xs], .021, "varnish", 0xffe9cc, 7)
        tube([Vector(h.p(x, .93, sd, -.028)) for x in xs[:-3]], .013, "varnish", 0xffe9cc, 6)
    q = [h.p(-a, t, 1) for t in np.linspace(.03, 1, 9)] + [h.p(-a, t, -1) for t in np.linspace(1, .03, 9)]
    for dx, fl in ((-.012, True), (.012, False)):
        qq = [(x + dx, y, z) for x, y, z in q]
        add("varnish", qq, [tuple(range(len(q)))[::-1 if fl else 1]], 0xffe0bd, smooth=0, grain=(0, 1, 0))
    tube([(-a, 0, h.k(-a) + .0), (0, 0, h.k(0) - .02), (.7*a, 0, h.k(.7*a) - .015), (.92*a, 0, h.k(.92*a)), (.985*a, 0, h.k(a)), (a + .015, 0, h.s(a) + .03)], .024, "varnish", 0xd9b48c, 8)
    return h


def daysailer():
    """An open wooden boat of 5.2 m with a lugsail stowed along its yard."""
    h = clinker(5.2, 1.86, .62, 9)
    W = lambda x, z, t=.985: h.b(x)*.955
    for x, z in ((-1.75, .30), (-.25, .33), (1.05, .36)):    # thwarts
        w = h.b(x)*1.86
        box((x, 0, z), (.26, w, .028), "varnish", 0xffe2c0, .006, grain=(0, 1, 0))
    for sd in (1, -1):                                       # stern benches
        box((-2.0, sd*.52, .30), (1.0, .24, .024), "varnish", 0xffe2c0, .006)
    for i in range(5):
        box((-.2, -.36 + i*.18, -.03), (3.2, .15, .018), "oak", 0xc89a66, .004)
    box((.45, 0, .16), (1.15, .06, .42), "varnish", 0xffe2c0, .008)
    tube([(1.35, 0, -.05), (1.35, 0, 1.6), (1.33, 0, 4.4)], [.050, .048, .030], "varnish", 0xffd9a4, 12)
    lathe([(0, 0), (.03, .01), (.034, .03), (0, .05)], "brass", 0xe0b04a, 10, (1.33, 0, 4.4))
    Pc, n = [], 17                                           # tan sail rolled on the boom
    for i in range(n):
        t = i/(n-1)
        r = (.10 + .035*math.sin(math.pi*t))*(1 + .10*math.sin(i*2.1) + .06*math.sin(i*4.7))
        c = (1.75 - 4.0*t, 0, 1.00 + .30*t)
        Pc.append([(c[0], c[1] + r*.8*math.sin(w)*(1 + .1*math.sin(2*w + i*1.7)), c[2] - r*math.cos(w)) for w in np.linspace(0, 2*math.pi, 13)])
    sheet(Pc, "canvas", 0x9c4a28, smooth=80, flip=True)
    for i in range(2, 16, 2):
        c = np.mean(Pc[i][:-1], 0)
        tube([tuple(c + (np.array(p) - c)*1.05) for p in Pc[i][:-1]], .007, "rope", 0xe9dcc0, 5, closed=True)
    tube([(1.85, .02, 1.12), (-2.4, .02, 1.46)], [.030, .024], "varnish", 0xffd9a4, 8)
    for sd in (1, -1):
        tube([(1.15, sd*(h.b(1.15) - .02), h.s(1.15)), (1.33, 0, 4.2)], .005, "rope", 0xd8cdb4, 5, caps=False)
    tube([(2.56, 0, h.s(2.55) + .03), (1.33, 0, 4.25)], .005, "rope", 0xd8cdb4, 5, caps=False)
    prism([(-2.64, -.45), (-2.92, -.45), (-2.88, .60), (-2.64, .66)], -.018, .018, "varnish", 0xffe0bd, R("X", 90))
    tube([(-2.72, 0, .70), (-2.2, 0, .76), (-1.7, .05, .74)], [.022, .018, .014], "varnish", 0xffd9a4, 8)
    oar(( -1.6, -.42, .40), (1.0, -.52, .44)); oar((-1.6, -.52, .40), (1.0, -.60, .46))
    coil((1.75, 0, .28), .17, 6, .009, 0xffffff, flat=True, mat="rope")
    coil((1.27, .02, 1.45), .11, 6, .006, 0xffffff, mat="rope")


def oar(a, b, col=0xffe2b8):
    a, b = Vector(a), Vector(b)
    d = b - a
    tube([a, a + d*.08, a + d*.10, a + d*.78], [.016, .017, .021, .017], "varnish", col, 8)
    u = d.normalized()
    s = u.cross(Vector((0, 0, 1))).normalized()
    beam(a + d*.76, b, .105, .011, "paint", 0xf0ede4, up=s.cross(u), bev=.004)
    lathe([(.024, 0), (.026, .03), (.024, .22)], "matt", 0x5a3a22, 10, a + d*.28, Vector((0, 0, 1)).rotation_difference(u).to_matrix())


def tender(varn=False):
    h = clinker(2.9, 1.28, .46, 7, varn=varn, col=0xf0ede2, nx=22)
    for x in (-.95, .05, .95):
        box((x, 0, .20), (.22, h.b(x)*1.84, .024), "varnish", 0xffe2c0, .006, grain=(0, 1, 0))
    for i in range(4):
        box((0, -.24 + i*.16, -.06), (1.9, .13, .016), "oak", 0xc89a66, .004)
    for sd in (1, -1):
        cyl((-.35, sd*(h.b(-.35) - .01), h.s(-.35)), (-.35, sd*(h.b(-.35) - .01), h.s(-.35) + .06), .012, "steel", 0x9ea3a5, seg=8)
        ring((-.35, sd*(h.b(-.35) - .01), h.s(-.35) + .10), .042, .008, "steel", 0x9ea3a5, R("X", 90), 12)
        varn or oar((-1.15, sd*.18, .245), (1.05, sd*.34, .27))
    varn or coil((1.2, 0, .16), .10, 5, .007, 0xffffff, flat=True, mat="rope")


def rib():
    """The safety boat, 5 m."""
    r = .235
    path = [(-2.45, .80, .30), (-1.6, .82, .30), (0, .82, .31), (1.1, .74, .36), (1.85, .46, .46), (2.18, 0, .52), (1.85, -.46, .46), (1.1, -.74, .36), (0, -.82, .31), (-1.6, -.82, .30), (-2.45, -.80, .30)]
    X = np.array(path)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(X, axis=0), axis=1))]
    q = np.linspace(0, d[-1], 41)
    P = np.c_[[herm(d, X[:, k], v) for v in q for k in range(3)]].reshape(-1, 3)
    rr = [r*min(1, .35 + 1.6*min(i, 40-i)/3) if min(i, 40-i) < 2 else r for i in range(41)]
    tube(P, rr, "satin", 0xe2571d, 18)
    for sd in (1, -1):                                       # grey rubbing strips and grab line
        band = [(p[0], p[1], p[2]) for p in P if p[1]*sd >= -.01]
        out = []
        for p in band:
            n = np.array([max(0, p[0] - .9)*.9, p[1], 0]); n /= max(np.linalg.norm(n), 1e-6)
            out.append(np.array(p) + n*(r + .004) + np.array([0, 0, -.02]))
        tube(out, .018, "matt", 0x2a2e31, 6)
        tube([np.array(p) + np.array([0, 0, .13 + (.0 if i % 4 else .06)]) + (np.array(p) - np.array(band[i]))*0 + np.array([0, 0, 0]) for i, p in enumerate(out)], .008, "matt", 0xe9e9e4, 5)
    h = Hull([-2.35, -1, .3, 1.3, 1.95], [.66, .70, .70, .52, .05], [.22, .22, .24, .30, .42], [-.26, -.28, -.26, -.10, .30], (1.0, 1.0))
    skin(h, np.linspace(-2.35, 1.95, 14), [0, .35, .7, 1], "gel", 0xdfe2e2)
    add("satin", [(-2.35, -.62, .16), (1.2, -.55, .16), (1.7, -.25, .22), (1.7, .25, .22), (1.2, .55, .16), (-2.35, .62, .16)], [tuple(range(6))], 0x8d9698, smooth=0)
    box((-2.32, 0, .32), (.06, 1.24, .52), "gel", 0xdfe2e2, .015)
    # console, wheel, seat, roll bar
    prism([(-.10, .16), (.42, .16), (.40, .70), (.16, 1.02), (-.04, .98)], -.30, .30, "gel", 0xe6e8e7, R("X", 90), smooth=0)
    add("glass", [(.40, -.28, .72), (.40, .28, .72), (.12, .26, 1.28), (.12, -.26, 1.28)], [(0, 1, 2, 3)], smooth=0)
    box((.05, 0, 1.0), (.20, .44, .02), "matt", 0x1a1e21, .004, R("Y", 18))
    ring((-.16, .0, .86), .17, .013, "matt", 0x15181a, R("Y", 70), 20)
    for w in (0, 120, 240):
        tube([(-.14, 0, .86), Vector((-.16, 0, .86)) + R("Y", 70) @ Vector((.165*math.cos(math.radians(w)), .165*math.sin(math.radians(w)), 0))], .008, "steel", 0xb8bcbc, 6)
    box((-.85, 0, .38), (.62, .42, .44), "gel", 0xe6e8e7, .03)
    box((-.85, 0, .64), (.66, .44, .10), "matt", 0x22384a, .03)
    box((-1.16, 0, .82), (.08, .42, .34), "matt", 0x22384a, .03)
    tube([(-2.15, .52, .2), (-2.2, .50, 1.35), (-2.2, .38, 1.52), (-2.2, -.38, 1.52), (-2.2, -.50, 1.35), (-2.15, -.52, .2)], .024, "steel", 0xc4c8c8, 10)
    lathe([(.05, 0), (.05, .07), (.03, .10), (0, .10)], "satin", 0x2458a0, 12, (-2.2, 0, 1.54))
    tube([(-2.2, .3, 1.53), (-2.25, .3, 2.6)], [.006, .003], "satin", 0xe9e9e4, 5)
    with at(-2.36, 0, .15):
        outboard(1.0, 0x1b1f22)
    lathe([(0, 0), (.13, .01), (.15, .10), (.15, .24), (.12, .28), (0, .29)], "satin", 0xc2281c, 16, (-1.75, .36, .17))
    coil((1.1, .0, .19), .16, 6, .009, 0x2458a0, flat=True)
    for sd in (1, -1):
        q = ((-.1, .22), (-1.5, .22), (-1.5, .40), (-.1, .40)) if sd > 0 else ((-1.5, .22), (-.1, .22), (-.1, .40), (-1.5, .40))
        plate("Rib_" + ("port" if sd > 0 else "starboard"), [(x, sd*(.82 + math.sqrt(max(0, r*r - (z - .305)**2)) + .004), z) for x, z in q], "b_rib")


def optimist(col):
    """An Optimist hull, 2.36 m, deck up."""
    a = 1.18
    X = [-a, -.5, .1, .7, a]
    b = lambda x: float(herm(X, [.44, .545, .565, .50, .29], x))
    zb = lambda x: float(herm(X, [-.02, -.13, -.15, -.08, .10], x))
    zt = lambda x: float(herm(X, [.26, .235, .235, .27, .33], x))
    xs = np.linspace(-a, a, 13)
    for sd in (1, -1):
        sheet([[(x, 0, zb(x) - .012), (x, sd*b(x)*.80, zb(x))] for x in xs], "hull", None, flip=sd < 0, smooth=30)
        sheet([[(x, sd*b(x)*.80, zb(x)), (x, sd*b(x), zt(x))] for x in xs], "gel", col, flip=sd < 0, smooth=30)
        sheet([[(x, sd*b(x)*.76, zb(x) + .02), (x, sd*b(x)*.95, zt(x))] for x in xs], "gel", 0xe8eae8, flip=sd > 0, smooth=30)
        tube([(x, sd*b(x), zt(x)) for x in xs], .021, "satin", 0x2a2e31 if col == 0xf2f2ee else 0xf0f0ec, 7)
        tube([(x, sd*b(x)*.72, zb(x) + .16) for x in np.linspace(-1.0, -.1, 5)], .085, "satin", 0xe9e6da, 10)
    sheet([[(x, -b(x)*.76, zb(x) + .02), (x, b(x)*.76, zb(x) + .02)] for x in xs], "gel", 0xdfe2e0, smooth=30, flip=True)
    for x, f in ((-a, 1), (a, -1)):
        q = [(x, -b(x), zt(x)), (x, -b(x)*.8, zb(x)), (x, b(x)*.8, zb(x)), (x, b(x), zt(x))]
        for dx, o in ((0, 1), (.015 if f > 0 else -.015, -1)):
            qq = [(p[0] + dx, p[1], p[2]) for p in q]
            add("gel", qq, [tuple(range(4))[::1 if (o*f) < 0 else -1]], col, smooth=0)
        tube([(x, -b(x), zt(x)), (x, b(x), zt(x))], .021, "satin", 0xf0f0ec, 7)
    box((.42, 0, .20), (.24, 1.04, .025), "varnish", 0xffe2c0, .006, grain=(0, 1, 0))
    box((.0, 0, .05), (.36, .05, .34), "gel", 0xe8eae8, .01)
    box((-.05, 0, .19), (.10, 1.06, .02), "gel", 0xe8eae8, .006)


# ---------------------------------------------------------------- the ILCA of the game
_ILCA = {}


def ilca_parts():
    if _ILCA:
        return _ILCA
    old = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(here, "..", "models.glb"))
    new = [o for o in bpy.data.objects if o not in old]
    bpy.context.view_layer.update()
    root = next(o for o in new if o.name.split(".")[0] == "Boat")

    def under(o):
        n = []
        while o:
            n.append(o.name.split(".")[0])
            o = o.parent
        return n
    inv = root.matrix_world.inverted()
    for o in new:
        if o.type != "MESH" or "Boat" not in under(o):
            continue
        me = o.data
        V = np.array([inv @ o.matrix_world @ v.co for v in me.vertices])
        by = {}
        for p in me.polygons:
            m = me.materials[p.material_index].name.split(".")[0]
            by.setdefault(m, []).append(tuple(p.vertices))
        _ILCA[tuple(reversed(under(o)))] = (V, by)
    for o in new:
        bpy.data.objects.remove(o)
    return _ILCA


LOOK = dict(Gelcoat=("gel", 0xeceeec), Stripe=("gel", 0xc2281c), Deck=("satin", 0xe4e7e6), Nonskid=("matt", 0xb9c0c2), Aluminium=("steel", 0xb4b9bc), Steel=("steel", 0xc4c8ca), BlackPlastic=("satin", 0x17191b), Foil=("gel", 0xeceeec),
            Carbon=("satin", 0x16181a), Cockpit=("satin", 0xe4e7e6), RailGrey=("satin", 0x8f9699), VaneOrange=("satin", 0xf08a1c), Trunk=("satin", 0x9aa1a3), Webbing=("matt", 0x202428), Rope=("matt", 0xe6e2d6), Teak=("wood", 0xc99a66))


PARTS = []


def ilca(skip=("Boom", "Mast", "Rudder", "Daggerboard", "TillerExt", "VaneMount", "Vane", "Block", "Ratchet", "VangFitting"), stripe=0xc2281c, keep=None, only=None, ratio=1):
    for path, (V, by) in ilca_parts().items():
        if any(n.startswith(s) for n in path for s in skip) or keep and not any(n.startswith(k) for n in path for k in keep):
            continue
        for m, F in by.items():
            if only and m not in only:
                continue
            mt, c = LOOK.get(m, ("satin", 0xcccccc))
            used = sorted({i for f in F for i in f})
            k = {q: i for i, q in enumerate(used)}
            P, F = V[used], [tuple(k[i] for i in f) for f in F]
            if ratio < 1 and len(F) > 300:
                P, F = thin(P, F, ratio)
            add(mt, P, F, stripe if m == "Stripe" else c, uv=[np.zeros((len(f), 2)) for f in F], smooth=40)


def ilca_cover(col=None):
    """A fitted cover, tied under the hull."""
    V = np.concatenate([v for p, (v, b) in ilca_parts().items() if not any(n.startswith(("Boom", "Mast", "Rudder", "Dagger", "Tiller", "Vane", "Block", "Ratchet", "Vang")) for n in p)])
    xs = np.linspace(V[:, 0].min() - .012, V[:, 0].max() + .012, 21)
    P = []
    for i, x in enumerate(xs):
        q = V[np.abs(V[:, 0] - x) < .14]
        b = q[:, 1].max()
        zt = q[np.abs(q[:, 1]) > b*.7][:, 2].max()
        e = min(1, 4*min(i, 20 - i)/20)
        b = b*(.96 if i in (0, 20) else 1) + .012
        top = zt + .03 + .13*e*(.8 + .2*math.sin(i*1.2))
        row = []
        for y, z in ((-1.0, -.17), (-1.015, -.06), (-1, .02), (-.93, .035), (-.5, .0), (-.12, 0), (0, 0), (.12, 0), (.5, 0), (.93, .035), (1, .02), (1.015, -.06), (1.0, -.17)):
            zz = zt + z if abs(y) > .9 else zt + .03 + (top - zt - .03)*(1 - abs(y)**.8)
            row.append((x, y*b, zz + .006*math.sin(i*2.3 + y*9)))
        P.append(row)
    sheet(P, "hue", col, smooth=60, flip=False)
    for k, fl in ((0, False), (-1, True)):
        q = P[k]
        add("hue", q, [tuple(range(len(q)))[::1 if fl else -1]], col, smooth=0)
    for i in (4, 10, 16):
        a, b = P[i][0], P[i][-1]
        tube([a, (a[0], a[1]*.5, a[2] - .16), (b[0], b[1]*.5, b[2] - .16), b], .006, "matt", 0x202428, 5)


def trolley():
    """A launching dolly for an ILCA; z = 0 the ground. The boat sits with its waterline .52 above it."""
    a = 0xb9bec0
    t = lambda P, r=.024: tube(P, r, "steel", a, 10)
    for s in (-1, 1):
        t([(-.35, s*.62, .30), (.4, s*.56, .33), (1.6, s*.18, .42), (2.05, s*.05, .46)])
        t([(-.35, s*.62, .30), (-.35, s*.62, .52)])
        box((-.35, s*.60, .53), (.30, .10, .05), "matt", 0x24282b, .012)
        with at(-.35, s*.74, .20):                           # wheels
            Rm = R("X", 90)
            lathe([(.10, -.055), (.165, -.065), (.195, -.045), (.20, 0), (.195, .045), (.165, .065), (.10, .055)], "matt", 0x1b1d1f, 22, (0, 0, 0), Rm)
            lathe([(0, -.05), (.03, -.055), (.05, -.035), (.10, -.045), (.10, .045), (.05, .035), (.03, .055), (0, .05)], "satin", 0xf2f0e8, 18, (0, 0, 0), Rm)
    t([(-.35, -.74, .20), (-.35, .74, .20)], .020)
    for s in (-1, 1):
        t([(-.35, s*.62, .20), (-.35, s*.62, .32)])
    t([(-.35, -.62, .32), (-.35, .62, .32)])
    t([(2.0, 0, .46), (2.45, 0, .50), (2.75, 0, .74)])
    t([(2.75, -.28, .74), (2.75, .28, .74)], .018)
    box((1.92, 0, .50), (.18, .16, .08), "matt", 0x24282b, .02)
    tube([(-.35, -.62, .50), (-.35, -.3, .345), (-.35, .3, .345), (-.35, .62, .50)], .02, "canvas", 0x24282b, 6)


def build_boats():
    with zone("b_sloop"):
        sloop()
    with zone("b_day"):
        daysailer()
    with zone("b_tender"):
        tender()
    with zone("b_rib"):
        rib()
    with zone("b_dinghy"):                                   # an ILCA on its trolley under a cover
        trolley()
        with at(0, 0, .52, 0, R("Y", -1.2)):
            ilca(only=("Gelcoat", "Stripe"), ratio=.3)
            ilca_cover()
