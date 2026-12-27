"""The chandlery beside the clubhouse: a weathered timber shop with a painted front. Local axes: x 0..7.2 along the front, y 0..6.4 to the back, z = 0 the floor.
Zones: "shop" is what one sees from outside and comes with the club; "store" is everything in the room and is loaded after it."""
import math, os
import numpy as np
from kit import *
import kit
from site_ import *
from mathutils import Euler, Matrix, Vector
from house import cuts, slope, window
import boats
from props import put, ph, ring, LIGHTS, bunting, FLAGS

L, W, H, T = 7.2, 6.4, 2.6, .14
PITCH = .85
RIDGE = H + PITCH*L/2
OX, OY, FLOOR = -18.4, 10.0, 1.13
GREEN, BONE, GOLD, TAR = 0x1f3f35, 0xe6dcc3, 0xc79a3c, (.62, .43, .29)
DOOR = (3.08, 4.12, 0.0, 2.15)
BAYS = ((.62, 2.72), (4.48, 6.58))                           # the two shop windows
BZ = (.60, 2.12)
CASE = (.95, .72, .52)

MATS.update(
    boards=dict(tex="weathered_brown_planks", turn=1, tile=1.9, tint=(1.75, 1.42, 1.08), rough=.86, bump=.8),
    lining=dict(tex="wood_planks", tile=1.75, tint=(1.12, 1.02, .90), rough=.95, bump=.8),
    cabinet=dict(tex="shop_cabinet", tile=1.5, tint=(1.35, 1.22, 1.05), rough=.72, bump=.7),
    wound=dict(tex="shop_wound", tile=1.0, tint=0xffffff, rough=.90, bump=1.0),
    art=dict(tex="shop_art", tile=1.0, tint=0xffffff, rough=.60, bump=0, pic=1))
GRAINED.add("cabinet")


# ---------------------------------------------------------------- pictures: old photographs, charts, labels
ART = (2048, 1024)
CELL = dict(sea=(0, 0, 994, 416), harbour=(1000, 0, 506, 416), start=(1512, 0, 532, 416),
            close=(0, 422, 404, 298), cruise=(410, 422, 404, 298), tack=(820, 422, 404, 298), kite=(1230, 422, 404, 298), pair=(1640, 422, 404, 298),
            deck=(0, 726, 404, 298), three=(410, 726, 404, 298), beat=(820, 726, 404, 298))
PAINTS = [0xe9dfc6, 0x9fc8dc, 0x1f3a5c, 0xa32a1e, 0x9fd0ba, 0x24282b, 0xe0a81c, 0xdedfdc]
for i in range(8):
    CELL[f"tin{i}"] = (1232 + (i % 4)*204, 728 + (i//4)*150, 200, 144)


def pictures():
    """Puts the photographs, the charts and the labels of the tins into one picture; and squares the picture of the cabinet wood."""
    from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
    d = f"{SRC}/tex/shop_cabinet"
    os.makedirs(d, exist_ok=True)
    for n in ("diff", "nor", "arm"):
        a = Image.open(f"{SRC}/tex/wood_cabinet_worn_long/{n}.jpg").convert("RGB")
        b = Image.new("RGB", (a.width, a.width))
        for y in range(0, a.width, a.height):
            b.paste(a, (0, y))
        b.save(f"{d}/{n}.jpg", quality=93)
    im = Image.new("RGB", ART, "#8a7a5c")
    crop = dict(start=(.03, .03, .95, .90), close=(.025, .03, .985, .86), cruise=(.03, .03, .975, .89), tack=(.06, .03, .95, .90), kite=(.05, .05, .95, .82), pair=(.06, .05, .95, .90), deck=(.03, .02, .975, .88), three=(.05, .06, .95, .90), beat=(.05, .04, .93, .84), harbour=(.05, .08, .945, .955), sea=(.004, .01, .996, .99))
    for n, (x, y, w, h) in CELL.items():
        if n.startswith("tin"):
            continue
        a = Image.open(f"{SRC}/old/{n}.jpg").convert("RGB")
        c = crop[n]
        a = a.crop((int(c[0]*a.width), int(c[1]*a.height), int(c[2]*a.width), int(c[3]*a.height)))
        a = ImageOps.fit(a, (w, h), Image.LANCZOS) if n not in ("sea", "harbour") else a.resize((w, h), Image.LANCZOS)
        if n not in ("sea", "harbour"):                      # an albumen print: warm, faded towards the edges
            g = np.asarray(ImageOps.autocontrast(a.convert("L"), cutoff=1)).astype(float)/255
            yy, xx = np.mgrid[-1:1:h*1j, -1:1:w*1j]
            v = np.clip((np.maximum(abs(xx), abs(yy)) - .72)/.28, 0, 1)**2
            g = (g*.80 + .09)*(1 - .22*v) + .17*v
            t = np.stack([np.interp(g, (0, .5, 1), q) for q in ((.10, .60, .98), (.065, .46, .90), (.045, .30, .73))], -1)
            a = Image.fromarray((t*255).clip(0, 255).astype("uint8"))
        im.paste(a, (x, y))
    dr = ImageDraw.Draw(im)
    f = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", s) if os.path.exists("/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf") else ImageFont.load_default(s)
    for i in range(8):
        x, y, w, h = CELL[f"tin{i}"]
        c = "#%06x" % PAINTS[i]
        dr.rectangle((x, y, x + w, y + h), fill="#e9dcbc")
        dr.rectangle((x, y + h - 46, x + w, y + h), fill=c)
        dr.rectangle((x, y + h - 50, x + w, y + h - 46), fill="#8a6a2c")
        dr.rectangle((x, y, x + w, y + 10), fill="#1f3f35")
        dr.text((x + w/2, y + 34), "CATSPAW", font=f(25), fill="#1f3f35", anchor="mm")
        dr.line([(x + 60 + k*4, y + 66 + 5*math.sin(k*.9)) for k in range(21)], fill="#8a6a2c", width=3)
        dr.text((x + w/2, y + 84), "750 ml", font=f(12), fill="#3a3024", anchor="mm")
    # braided line, eight turns side by side
    N, k = 512, 8
    v, u = np.mgrid[0:N, 0:N]/N
    s_ = (u*k) % 1*2 - 1
    i = np.floor(u*k)
    body = np.sqrt(np.clip(1 - (s_*.98)**2, 0, 1))
    zig = np.cos(2*math.pi*(v*24 + .62*np.abs(s_) + i*.37))
    h = body + .10*zig*body + .03*np.cos(2*math.pi*(v*48 + 4*u*k))
    fleck = ((np.floor(v*24 + .62*np.abs(s_) + i*.37) + (s_ > 0)) % 6 == 0)*(body > .35)
    g = (.30 + .70*body**.8)*(.90 + .10*zig)*(1 - .42*fleck)
    d = f"{SRC}/tex/shop_wound"
    os.makedirs(d, exist_ok=True)
    Image.fromarray((np.repeat(g[..., None], 3, 2)*255).clip(0, 255).astype("uint8")).save(f"{d}/diff.jpg", quality=95)
    gy, gx = (np.roll(h, -1, 0) - np.roll(h, 1, 0))*N/2, (np.roll(h, -1, 1) - np.roll(h, 1, 1))*N/2
    nn = np.stack([-gx*.045, gy*.045, np.ones_like(h)], -1)
    nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    Image.fromarray(((nn*.5 + .5)*255).astype("uint8")).save(f"{d}/nor.jpg", quality=95)
    Image.fromarray(np.stack([np.full((N, N), 255), np.full((N, N), 225), np.zeros((N, N))], -1).astype("uint8")).save(f"{d}/arm.jpg", quality=90)
    d = f"{SRC}/tex/shop_art"
    os.makedirs(d, exist_ok=True)
    im.save(f"{d}/diff.jpg", quality=95)


def art(name, corners):
    """A picture from the sheet: four corners from bottom left, anticlockwise as seen."""
    x, y, w, h = CELL[name]
    e = 1.5
    u0, u1, v0, v1 = (x + e)/ART[0], (x + w - e)/ART[0], 1 - (y + h - e)/ART[1], 1 - (y + e)/ART[1]
    add("art", corners, [(0, 1, 2, 3)], uv=[np.array([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])], smooth=0)


def frame(name, w, mat="varnish", col=0xffdcb4, t=.035, mount=.0):
    """A framed picture on the wall behind y = 0, looking along -y. w: width of the picture."""
    _, _, a, b = CELL[name]
    h = w*b/a
    for s in (-1, 1):
        box((s*(w/2 + mount + t/2), -.012, 0), (t, .028, h + 2*mount + 2*t), mat, col, .006)
        box((0, -.012, s*(h/2 + mount + t/2)), (w + 2*mount, .028, t), mat, col, .006)
    if mount:
        add("matt", [(-w/2 - mount, -.004, -h/2 - mount), (w/2 + mount, -.004, -h/2 - mount), (w/2 + mount, -.004, h/2 + mount), (-w/2 - mount, -.004, h/2 + mount)], [(0, 1, 2, 3)], 0xefe6d0, smooth=0)
    art(name, [(-w/2, -.007, -h/2), (w/2, -.007, -h/2), (w/2, -.007, h/2), (-w/2, -.007, h/2)])


# ---------------------------------------------------------------- shapes
def skin(P, mat, col=None, smooth=60, wrap=True):
    """Rings of points P[i][k] as a closed skin that faces outwards. col: one tint or an array (rings, points, 3)."""
    P = np.asarray(P, float)
    c = None if not isinstance(col, np.ndarray) else col
    if wrap:
        P = np.concatenate([P, P[:, :1]], 1)
        if c is not None:
            c = np.concatenate([c, c[:, :1]], 1)
    a, b, d = P[:-1, :-1], P[:-1, 1:], P[1:, :-1]
    n = np.cross(b - a, d - a)
    out = ((a - P.mean(1)[:-1, None])*n).sum()
    sheet(P, mat, c.reshape(-1, 3) if c is not None else col, flip=out < 0, smooth=smooth)


def oval(c, rx, ry, n=16, e=1.0, p=0):
    """One ring in the plane z = c[2]. e < 1 squares it off."""
    w = np.linspace(0, 2*math.pi, n, endpoint=False) + p
    f = lambda q: np.sign(q)*np.abs(q)**e
    return np.c_[c[0] + rx*f(np.cos(w)), c[1] + ry*f(np.sin(w)), np.full(n, c[2])]


def shackle(s=1.0, mat="steel", col=0xc8cccc):
    w = [(-.011, 0, .006), (-.0115, 0, -.014), (-.008, 0, -.026), (0, 0, -.031), (.008, 0, -.026), (.0115, 0, -.014), (.011, 0, .006)]
    tube([Vector(q)*s for q in w], .0034*s, mat, col, 6)
    cyl(Vector((-.017, 0, .006))*s, Vector((.018, 0, .006))*s, .0036*s, mat, col, seg=6)
    ring(Vector((.021, 0, .006))*s, .0045*s, .0016*s, mat, col, None, 8)


def block(s=1.0, wood=False, rope=True):
    """A pulley block, hanging: shell, sheave, strop."""
    m, c = ("varnish", 0xffd8ae) if wood else ("satin", 0x1b1e20)
    out = [(.030*s*math.cos(w), .046*s*math.sin(w)) for w in np.linspace(0, 2*math.pi, 14, endpoint=False)]
    q = R("X", 90)
    for y in (-.015, .015):
        prism(out, -.005*s, .005*s, m, c, q, (0, y*s, 0), grain=(0, 0, 1), smooth=50)
    lathe([(.024*s, -.007*s), (.019*s, 0), (.024*s, .007*s)], "brass" if wood else "satin", 0xe0b04a if wood else 0x5a6064, 14, rot=q)
    cyl((0, -.022*s, 0), (0, .022*s, 0), .0055*s, "brass" if wood else "steel", 0xe0b04a if wood else 0xc4c8c8, seg=8)
    if rope:
        tube([Vector(p)*s for p in ((0, -.020, -.044), (0, -.021, 0), (0, -.017, .044), (0, 0, .066), (0, .017, .044), (0, .021, 0), (0, .020, -.044))], .0042*s, "rope" if wood else "steel", None if wood else 0xc4c8c8, 6)
        ring((0, 0, .078*s), .012*s, .003*s, "steel", 0xc4c8c8, R("X", 90), 10)


def drum(c, r, w, col, ax="y", fill=.80, rr=.0045, wood=True, end=None):
    """A reel of rope; ax: the direction of its axle. end: how far the loose end hangs."""
    n, a = 22, r*fill
    f = lambda q, t, l: ((t*math.cos(q), l, t*math.sin(q)) if ax == "y" else (l, t*math.cos(q), t*math.sin(q)) if ax == "x" else (t*math.cos(q), t*math.sin(q), l))
    turns, sc = max(4, round(w/(2*rr)))/8, 8*2*rr      # the picture shows eight turns
    V, F, U = [], [], []
    st = [(-w/2, a*.985), (-w/6, a*1.01), (w/6, a*.995), (w/2, a*.985)]
    for l, t in st:
        for k in range(n):
            V.append(np.add(c, f(2*math.pi*k/n, t, l)))
    for i in range(3):
        for k in range(n):
            q = [i*n + k, (i+1)*n + k, (i+1)*n + (k+1) % n, i*n + (k+1) % n]
            u0, u1, v0, v1 = i*turns/3, (i+1)*turns/3, k*2*math.pi*a/n/sc, (k+1)*2*math.pi*a/n/sc
            uv = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            nn = np.cross(V[q[1]] - V[q[0]], V[q[2]] - V[q[0]])
            if nn @ (V[q[0]] - np.asarray(c, float) - np.array(f(0, 0, st[i][0]))) < 0:
                q, uv = q[::-1], uv[::-1]
            F.append(q); U.append(uv)
    add("wound", V, F, col, uv=U, smooth=60)
    rot = R("X", -90) if ax == "y" else R("Y", 90) if ax == "x" else None
    for s in (-1, 1):
        q = np.add(c, f(0, 0, s*(w/2 + .007)))
        lathe([(0, -.008), (r, -.007), (r, .007), (0, .008)], "cabinet" if wood else "satin", 0xffffff if wood else 0x23282b, n, q, rot)
    if end:
        s = f(0, a + rr, w*.22)
        p = Vector(np.add(c, s))
        tube([p + Vector(v) for v in ((0, 0, .02), (0, 0, -.06), (.004, .003, -end*.6), (-.004, -.004, -end))], rr, "rope", col, 6)
        cyl(p + Vector((-.004, -.004, -end)), p + Vector((-.004, -.004, -end - .02)), rr*1.25, "matt", 0x2a2e31, seg=6)


def hank(c, r, t, col, n=5, turn=0, mat="rope", seed=0):
    """A coil of rope on a peg, tied round its middle."""
    q = np.random.default_rng(seed + 5)
    with at(*c, turn):
        for k in range(n):
            a, b, o = r*(.48 + .10*q.random()), r*(1.35 + .25*q.random()), (k - n/2)*t*1.1
            P = [(o + t*math.sin(w*2 + k), a*math.sin(w)*(1 - .30*math.cos(w)), -b + b*math.cos(w)) for w in np.linspace(0, 2*math.pi, 15, endpoint=False)]
            tube(P, t, mat, col, 4, closed=True)
        for k in range(3):
            z = -r*.62 - k*t*2
            P = [((n*t*.75 + t)*math.cos(w), r*.46*math.sin(w)*.72, z + t*math.sin(w)) for w in np.linspace(0, 2*math.pi, 9, endpoint=False)]
            tube(P, t, mat, col, 4, closed=True)


def vest(col, dark=0x1b2126):
    """A buoyancy aid on a hanger, looking along -y; its shoulders at z = 0."""
    n, m = 30, 11
    cs, dk = np.array(lin(col)), np.array(lin(dark))
    w = np.linspace(0, 2*math.pi, n, endpoint=False)
    fr, sx = -np.sin(w), np.abs(np.cos(w))                   # fr: 1 in front, -1 at the back; sx: 1 at the sides
    X = sx**.80
    step = lambda a, b, v: np.clip((v - a)/(b - a), 0, 1)**2*(3 - 2*np.clip((v - a)/(b - a), 0, 1))
    top = -.045 - np.where(fr > 0, .150, .055)*step(.40, .0, X) - .235*step(.66, .93, X)      # neck, arm holes
    bot = -.545
    P, C = [], []
    for i in range(m + 1):
        t = i/m
        z = bot + (top - bot)*t
        puff = 1 + .040*abs(math.sin(t*math.pi*3.5))**.7*(fr > .1) + .03*math.sin(math.pi*t)
        r = 1 - .05*t
        lip = .93 if i in (0, m) else 1
        P.append(np.c_[.208*r*lip*np.sign(np.cos(w))*X, .108*(puff - .22*t*t)*lip*np.sin(w), z])
        k = np.tile(cs, (n, 1))*(1 if i % 4 else .82)
        k[(sx > .90)] = dk
        if i == 0 or i == m:
            k[:] = dk
        C.append(k)
    skin(P, "canvas", np.array(C), 70)
    Q = np.array(P[-4:])[::-1]*[.90, .84, 1]                 # its lining, seen through the neck
    Q = np.concatenate([Q, Q[:, :1]], 1)
    sheet(Q, "canvas", 0x20262a, smooth=70); sheet(Q, "canvas", 0x20262a, smooth=70, flip=True)
    for s in (-1, 1):                                        # shoulders
        S = [[(s*(.105 + .036*u), -.083 + .160*t, -.058 + .066*math.sin(math.pi*(.04 + .92*t))**.8) for u in (-1, -.5, .5, 1)] for t in np.linspace(0, 1, 9)]
        sheet(S, "canvas", tuple(cs*.93), flip=s > 0, smooth=70); sheet(np.array(S) - [0, 0, .016], "canvas", 0x20262a, flip=s < 0, smooth=70)
        box((s*.105, -.1035, -.245), (.070, .010, .012), "canvas", tuple(dk), .003)
        box((s*.105, -.1125, -.345), (.110, .012, .100), "canvas", tuple(cs*.80), .010)      # pockets
        box((s*.105, -.1190, -.308), (.114, .006, .026), "canvas", tuple(dk), .004)
    cyl((0, -.106, -.205), (0, -.1185, -.53), .0050, "satin", 0xc4c8c8, seg=6)
    B = [[(.219*np.sign(math.cos(a))*abs(math.cos(a))**.8, .1185*math.sin(a), -.455 + q) for a in np.linspace(0, 2*math.pi, 33)] for q in (-.016, .016)]
    sheet(B, "canvas", tuple(dk), smooth=70); sheet(B, "canvas", tuple(dk), smooth=70, flip=True)
    box((0, -.1235, -.455), (.050, .012, .036), "satin", 0x20262a, .003)
    tube([(-.14, 0, -.030), (0, 0, .020), (.14, 0, -.030)], .008, "varnish", 0xffd8ae, 6)
    tube([(0, 0, .020), (0, 0, .06), (.018, 0, .08), (.026, 0, .058)], .0028, "steel", 0xc4c8c8, 6)


def suit(col, dark=0x15191c):
    """A wetsuit on a hanger against the wall, looking along -y; its collar at z = 0."""
    d, c = np.array(lin(dark)), np.array(lin(col))
    n = 18
    rows = [(0, .058, .042), (-.035, .066, .046), (-.07, .125, .050), (-.105, .185, .052), (-.17, .200, .058), (-.30, .182, .062), (-.44, .160, .060), (-.56, .172, .064), (-.68, .186, .066), (-.76, .186, .062)]
    P, C = [], []
    for z, rx, ry in rows:
        P.append(oval((0, 0, z), rx, ry, n, .9))
        k = np.tile(d, (n, 1))
        w = np.linspace(0, 2*math.pi, n, endpoint=False)
        k[np.abs(np.cos(w)) > .80] = c if z < -.12 else d
        if -.20 < z <= -.06:
            k[:] = c
        C.append(k)
    skin(P, "matt", np.array(C), 70)
    for s in (-1, 1):
        legs = [(-.74, .098, .088, .060), (-.86, .100, .082, .058), (-1.02, .104, .070, .052), (-1.14, .106, .062, .048), (-1.28, .110, .060, .046), (-1.42, .112, .046, .038), (-1.46, .112, .046, .038)]
        P, C = [], []
        for z, x, rx, ry in legs:
            P.append(oval((s*x, 0, z), rx, ry, 12))
            k = np.tile(d, (12, 1))
            w = np.linspace(0, 2*math.pi, 12, endpoint=False)
            k[np.cos(w)*s > .55] = c
            if -1.17 < z < -1.0:
                k[:] = d*2.2
            C.append(k)
        skin(P, "matt", np.array(C), 70)
        arm = [Vector(p) for p in ((s*.150, 0, -.10), (s*.205, -.004, -.17), (s*.245, -.012, -.32), (s*.262, -.02, -.48), (s*.270, -.03, -.66))]
        P, C = [], []
        for i, (p, r) in enumerate(zip(arm, (.050, .052, .046, .042, .034))):
            P.append(oval(p, r, r*.86, 10))
            C.append(np.tile(c if i == 0 else d, (10, 1)))
        skin(P, "matt", np.array(C), 70)
    box((0, -.064, -.30), (.012, .006, .42), "satin", 0x8a9094, .002)
    tube([(-.16, 0, -.075), (0, 0, -.01), (.16, 0, -.075)], .009, "varnish", 0xffd8ae, 6)
    tube([(0, 0, -.01), (0, 0, .07), (.022, .02, .095), (.03, .03, .07)], .003, "steel", 0xc4c8c8, 6)


def cap(col, stand=.0):
    """A sailing cap on a turned wooden stand."""
    if stand:
        lathe([(.055, 0), (.058, .008), (.050, .016), (.014, .026), (.011, stand*.5), (.014, stand - .02), (.05, stand), (.066, stand + .035), (.05, stand + .07), (0, stand + .08)], "varnish", 0xffe0b8, 16)
    z0 = stand + .012
    P = [oval((-.006*t, 0, z0 + .115*math.sin(t*math.pi/2)), .100*math.cos(t*math.pi/2)**.62, .080*math.cos(t*math.pi/2)**.62, 18) for t in (0, .2, .4, .6, .78, .92)] + [oval((0, 0, z0 + .115), .002, .002, 18)]
    skin(P, "canvas", col, 60)
    lathe([(.007, 0), (.006, .005), (0, .007)], "canvas", col, 8, (0, 0, z0 + .113))
    B = [[(.078 + (.094*math.cos(a)**.55)*u, .071*math.sin(a)/.95, z0 + .004 - .016*u*u - .22*(.071*math.sin(a))**2*8*u*.4) for a in np.linspace(-1.25, 1.25, 11)] for u in np.linspace(0, 1, 5)]
    sheet(B, "canvas", col, smooth=70)
    sheet(np.array(B) - [0, 0, .003], "canvas", tuple(np.array(lin(col))*.5), smooth=70, flip=True)


def shades(lens, frame_=0x1b1e20):
    for s in (-1, 1):
        P = [[(-.004 - .010*u*u, s*(.034 + .029*u), .020 + (.021 + .004*u)*v*(1 - .10*u*u)) for u in np.linspace(-1, 1, 5)] for v in np.linspace(-1, 1, 4)]
        sheet(P, "gel", lens, smooth=70, flip=s > 0); sheet(P, "gel", lens, smooth=70, flip=s < 0)
        tube([(-.012, s*.063, .036), (.06, s*.068, .036), (.115, s*.062, .016)], .0024, "satin", frame_, 5)
        tube([(-.014, s*.063, .036), (-.004, s*.034, .042), (0, s*.007, .036)], .0024, "satin", frame_, 5)
    cyl((0, -.008, .036), (0, .008, .036), .0024, "satin", frame_, seg=5)


def tin(i, c, s=1.0, turn=0):
    """A tin of boat paint with its label."""
    with at(*c, turn, scale=s):
        r, h = .052, .125
        lathe([(r + .001, 0), (r + .001, h - .001), (r - .003, h), (r - .005, h - .005), (0, h - .005)], "steel", 0xc4c8c8, 16)
        x, y, w, hh = CELL[f"tin{i}"]
        n, q = 14, r + .0012
        V = [(q*math.sin(a), -q*math.cos(a), z) for z in (.010, h - .010) for a in np.linspace(-2.2, 2.2, n + 1)]
        U = lambda k, v: ((x + 2 + (w - 4)*min(1, max(0, (k/n - .5)*1.9 + .5)))/ART[0], 1 - (y + (hh - 2)*(1 - v) + 1)/ART[1])
        add("art", V, [(k, k + 1, n + 2 + k, n + 1 + k) for k in range(n)], uv=[[U(k, 0), U(k + 1, 0), U(k + 1, 1), U(k, 1)] for k in range(n)], smooth=60)


def lamp(x, y, z, z0, watts=1.0):
    """A brass lamp with an enamelled shade on a chain."""
    cyl((x, y, z + .20), (x, y, z0), .0035, "brass", 0xb98a3a, seg=6)
    lathe([(0, 0), (.045, 0), (.045, .012), (.012, .03), (0, .03)], "brass", 0xd9a94c, 14, (x, y, z0 - .03))
    lathe([(.165, 0), (.168, .006), (.160, .014), (.105, .070), (.050, .105), (.036, .14), (.024, .17), (.020, .205), (0, .21)], "brass", 0xd29a3e, 28, (x, y, z))
    lathe([(0, .13), (.034, .125), (.048, .100), (.102, .064), (.158, .010), (.163, .001)], "satin", 0xfbf0da, 28, (x, y, z))
    with zone("glow"):
        lathe([(0, 0), (.022, .006), (.034, .028), (.032, .052), (.018, .08), (.015, .095), (0, .095)], "glow", 0xffb866, 14, (x, y, z + .018))
    LIGHTS.append(("spot", world((x, y, z + .02)), 95*watts, (1, .77, .52), .035)); LIGHTS.append(("point", world((x, y, z + .36)), 42*watts, (1, .79, .56), .12))


# ---------------------------------------------------------------- the building
def wall(l, holes, gable=0, col=TAR, inner=True):
    """Weatherboards outside (facing -y at y = 0), planed boards inside."""
    top = H + gable
    z, h = -.34, .162
    row = 0
    while z < top - .01:
        z1 = min(z + h, top)
        span = lambda q: (0, l) if q <= H or not gable else ((q - H)/gable*l/2, l - (q - H)/gable*l/2)
        a0, b0 = span(z)
        a1, b1 = span(z1)
        zc = (z + z1)/2
        for p, q in cuts(a0, b0, [(o[0], o[1]) for o in holes if o[2] < zc < o[3]]):
            joints = [p] + [v for v in np.arange((row*1.37) % 2.3 + .4, l, 2.3) if p + .25 < v < q - .25] + [q]     # boards are not endless
            for s0, s1 in zip(joints, joints[1:]):
                pt = max(s0, a1) if s0 == a0 else s0
                qt = min(s1, b1) if s1 == b0 else s1
                if qt < pt:
                    pt = qt = (pt + qt)/2
                g = rng.uniform(.72, 1.12)*np.array([1, rng.uniform(.95, 1.02), rng.uniform(.88, 1.04)])
                n = max(1, round((s1 - s0)/1.0))
                V, F = [], []
                dz = rng.uniform(-.003, .003)
                for i in range(n + 1):
                    a, b = s0 + .002 + (s1 - s0 - .004)*i/n, pt + .002 + (qt - pt - .004)*i/n
                    V += [(a, -.030, z + dz), (b, -.008, z1 + dz), (a, 0, z + dz)]
                    if i:
                        k = 3*i
                        F += [(k-3, k, k+1, k-2), (k-1, k+2, k, k-3)]
                add("wood", V, F, tuple(np.array(col)*g), grain=(1, 0, 0), smooth=0)
        z = z1
        row += 1
    if not inner:
        return
    xs = sorted({0, l} | {v for o in holes for v in o[:2]})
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
        V += [(0, T, H), (l/2, T, H + gable), (l, T, H)]
        F.append((k, k+1, k+2))
    with zone("store"):
        add("lining", V, F, None, smooth=0)


def bay(x0, x1):
    """A shop window with small panes that stands out from the wall, its shelf inside, a lead roof."""
    z0, z1 = BZ
    d, k = .44, .26                                          # how far out; how far the sides slant
    A = [(x0, 0), (x0 + k, -d), (x1 - k, -d), (x1, 0)]
    cx = (x0 + x1)/2
    # panelled foot
    for (a, b) in zip(A, A[1:]):
        a, b = Vector((*a, 0)), Vector((*b, 0))
        l = (b - a).length
        with at(a.x, a.y, 0, math.degrees(math.atan2(b.y - a.y, b.x - a.x))):
            box((l/2, .02, (z0 - .34)/2 + .0), (l, .04, z0 + .30), "paint", GREEN, .004)
            m = max(1, round(l/.55))
            for i in range(m):
                q0, q1 = l*i/m + .06, l*(i+1)/m - .06
                for s in (q0, q1):
                    box((s, -.008, .22), (.028, .02, .46), "paint", 0x2b5447, .006)
                for z in (.0, .44):
                    box(((q0+q1)/2, -.008, z), (q1 - q0, .02, .028), "paint", 0x2b5447, .006)
            box((l/2, -.020, z0 - .022), (l + .03, .10, .044), "paint", GREEN, .010)
            nx = max(1, round(l/.29))
            for i in range(nx + 1):
                w_ = .045 if i in (0, nx) else .020
                box((l*i/nx, .015, (z0 + z1)/2), (w_, .034, z1 - z0), "paint", GREEN, .004)
            for j in range(5):
                w_ = .045 if j in (0, 4) else .020
                box((l/2, .015, z0 + (z1 - z0)*j/4), (l, .034, w_), "paint", GREEN, .004)
            with zone("glass"):
                add("glass", [(.02, .015, z0), (l - .02, .015, z0), (l - .02, .015, z1), (.02, .015, z1)], [(0, 1, 2, 3)], smooth=0)
            box((l/2, -.012, z1 + .055), (l + .035, .075, .11), "paint", GREEN, .010)
    # roof over it
    e = .07
    B = [(x0 - e, 0), (x0 + k - e*.6, -d - e), (x1 - k + e*.6, -d - e), (x1 + e, 0)]
    C = [(x0 + .16, 0), (x0 + k + .10, -.10), (x1 - k - .10, -.10), (x1 - .16, 0)]
    for i in range(3):
        a, b, c, q = B[i], B[i+1], C[i+1], C[i]
        P = [[(a[0] + (b[0]-a[0])*t, a[1] + (b[1]-a[1])*t, z1 + .11), (q[0] + (c[0]-q[0])*t, q[1] + (c[1]-q[1])*t, z1 + .30)] for t in np.linspace(0, 1, 5)]
        sheet(P, "satin", 0x5d6a68, smooth=30, flip=True)
    add("paint", [(*p, z1 + .108) for p in B], [(3, 2, 1, 0)], GREEN, smooth=0)
    with zone("store"):
        # the shelf the goods stand on; it reaches into the room
        o = [(x0 + .02, .0), (x0 + k + .01, -d + .035), (x1 - k - .01, -d + .035), (x1 - .02, .0), (x1 - .02, .46), (x0 + .02, .46)]
        prism(o, z0 - .03, z0 + .006, "cabinet", 0xffffff, grain=(1, 0, 0), smooth=0)
        box((cx, .45, (z0 - .03)/2), (x1 - x0 - .04, .03, z0 - .03), "cabinet", 0xe8dcc8, .002, grain=(0, 0, 1))
        for x in (x0 + .02, x1 - .02):
            box((x, .30, (z0 - .03)/2), (.03, .32, z0 - .03), "cabinet", 0xe8dcc8, .002, grain=(0, 0, 1))
        box((cx, .455, z0 - .012), (x1 - x0, .045, .05), "varnish", 0xffdcb4, .010)
        add("lining", [(x0, .0, z1), (x1, .0, z1), (x1, T, z1), (x0, T, z1)], [(3, 2, 1, 0)], (.8, .8, .8), smooth=0) if False else None
        o2 = [(x0 + .02, T), (x0 + .02, .0), (x0 + k, -d + .03), (x1 - k, -d + .03), (x1 - .02, .0), (x1 - .02, T)]
        add("paint", [(*p, z1 + .002) for p in o2], [tuple(range(6))[::-1]], BONE, smooth=0)
        for x, s in ((x0 - .05, 1), (x1 + .05, -1)):         # the casing in the room
            box((x, T + .012, (z0 + z1)/2 + .02), (.10, .026, z1 - z0 + .04), "varnish", 0xe8c8a0, .006)
            add("paint", [(x + s*.052, 0, z0), (x + s*.052, T, z0), (x + s*.052, T, z1), (x + s*.052, 0, z1)], [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], BONE, smooth=0)
        box((cx, T + .012, z1 + .055), (x1 - x0 + .24, .028, .11), "varnish", 0xe8c8a0, .006)


def door():
    x0, x1, z0, z1 = DOOR
    cx = (x0 + x1)/2
    for x in (x0 - .055, x1 + .055):
        box((x, -.035, z1/2), (.11, .06, z1), "paint", GREEN, .008)
        box((x + (.07 if x < cx else -.07), .07, z1/2), (.03, T + .01, z1), "paint", GREEN, .003)
        with zone("store"):
            box((x, T + .012, z1/2), (.11, .026, z1), "varnish", 0xe8c8a0, .006)
    box((cx, -.04, z1 + .07), (x1 - x0 + .30, .075, .14), "paint", GREEN, .008)
    box((cx, .07, z1 - .012), (x1 - x0, T + .01, .03), "paint", GREEN, .003)
    with zone("store"):
        box((cx, T + .012, z1 + .055), (x1 - x0 + .24, .028, .11), "varnish", 0xe8c8a0, .006)
    box((cx, .05, .008), (x1 - x0, .24, .03), "oak", 0x9a7650, .010)
    # the leaf stands open into the shop
    with at(x0 + .03, T + .02, 0, 84):
        q = x1 - x0 - .06
        for x in (.055, q - .055):
            box((x, 0, z1/2), (.11, .042, z1 - .05), "paint", GREEN)
        for z, h in ((.13, .22), (.86, .13), (z1 - .09, .13)):
            box((q/2, 0, z), (q - .2, .042, h), "paint", GREEN)
        box((q/2, 0, .52), (q - .2, .018, .58), "paint", 0x2b5447)
        for i in range(1, 3):
            box((.11 + (q - .22)*i/3, 0, 1.50), (.020, .028, 1.16), "paint", GREEN, .003)
        for z in (1.21, 1.50, 1.79):
            box((q/2, 0, z), (q - .2, .028, .020), "paint", GREEN, .003)
        with zone("glass"):
            add("glass", [(.10, 0, .92), (q - .10, 0, .92), (q - .10, 0, z1 - .15), (.10, 0, z1 - .15)], [(0, 1, 2, 3)], smooth=0)
        for s in (-1, 1):
            lathe([(.024, 0), (.024, .006), (.010, .012), (.010, .034), (.027, .046), (.027, .062), (0, .070)], "brass", 0xe0b04a, 16, (q - .055, s*.021, 1.02), R("X", 90 if s < 0 else -90))
        box((q/2, -.0225, .20), (q - .16, .003, .13), "brass", 0xc89a42, .001); box((q/2, .0225, .20), (q - .16, .003, .13), "brass", 0xc89a42, .001)
    # a bell on a spring that the door rings
    with at(cx + .18, T + .03, z1 + .02):
        tube([(0, 0, .09), (0, .06, .12), (0, .13, .10), (0, .16, .05), (0, .145, .025)], .004, "brass", 0xd9ae5a, 6)
        lathe([(.040, 0), (.038, .006), (.026, .030), (.022, .050), (.010, .062), (0, .064)], "brass", 0xe8b850, 18, (0, .145, -.045))
        lathe([(0, 0), (.008, .004), (0, .012)], "brass", 0xe8b850, 8, (0, .145, -.052))


def roof():
    o, f, b = .36, .52, .30                                   # overhang at the eaves, in front, behind
    zz = lambda x: H + .13 + PITCH*x
    rows = round((L/2 + o)*math.hypot(1, PITCH)/.2375)
    slope((-o, W + b, zz(-o)), (-o, -f, zz(-o)), (L/2 + o, 0, PITCH*(L/2 + o)), rows)
    slope((L + o, -f, zz(-o)), (L + o, W + b, zz(-o)), (-L/2 - o, 0, PITCH*(L/2 + o)), rows)
    top = zz(L/2)
    for y in np.arange(-f, W + b - .1, .40):
        prof = [(L/2 + .15*math.sin(w), y0, top - .06 + .13*math.cos(w)) for y0 in (y, y + .43) for w in np.linspace(-1.35, 1.35, 7)]
        P = np.array(prof).reshape(2, 7, 3)
        P[0, :, 2] += .016
        g = rng.uniform(.75, 1.0)
        sheet(P, "satin", (.40*g, .12*g, .052*g), flip=True, smooth=80)
    for s in (-1, 1):
        X = lambda d: L/2 + s*(L/2 + o - d)
        # underside, rafter feet, barge boards, gutters
        q = [(X(0), -f, zz(-o) - .035), (X(0), W + b, zz(-o) - .035), (L/2, W + b, top - .035), (L/2, -f, top - .035)]
        add("wood", q, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], (.70, .52, .36), grain=(0, 1, 0), smooth=0)
        for y in np.arange(.12, W, .62):
            beam((X(.01), y, zz(-o) - .095), (X(o + .05), y, zz(0) - .055), .055, .09, "wood", (.66, .47, .32))
        for y in (-f - .012, W + b + .012):
            beam((X(-.03), y, zz(-o - .03) - .075), (L/2 - s*.0, y, top - .045), .032, .19, "paint", BONE, up=(-s*PITCH, 0, 1))
        Q = [[(X(0) + s*(.07 + .055*math.cos(w)), y, zz(-o) - .03 + .055*math.sin(w)) for w in np.linspace(math.pi, 2*math.pi, 7)] for y in (-f, W + b)]
        sheet(Q, "satin", 0x6f6a5c, smooth=80); sheet(Q, "satin", 0x6f6a5c, smooth=80, flip=True)
        x = X(0) + s*.07
        tube([(x, .10, zz(-o) - .08), (x - s*.05, .08, zz(-o) - .20), (x - s*(o + .03), .08, zz(-o) - .44), (x - s*(o + .03), .08, -.18)], .030, "satin", 0x6f6a5c, 10)


def gable_front():
    """The loft door with its hoist, and the name over the windows."""
    cx = L/2
    box((cx, -.062, 2.66), (6.1, .05, .44), "paint", GREEN, .010)
    for z in (2.455, 2.865):
        box((cx, -.075, z), (6.2, .075, .045), "paint", GOLD if False else 0x2b5447, .010)
    plate("Sign_shop", [(cx - 2.75, -.0885, 2.49), (cx + 2.75, -.0885, 2.49), (cx + 2.75, -.0885, 2.83), (cx - 2.75, -.0885, 2.83)])
    x0, x1, z0, z1 = cx - .46, cx + .46, 3.22, 4.42
    for s, x in ((-1, x0 - .04), (1, x1 + .04)):
        box((x, -.045, (z0+z1)/2), (.08, .05, z1 - z0 + .14), "paint", BONE, .006)
    for z in (z0 - .035, z1 + .035):
        box((cx, -.045, z), (x1 - x0, .05, .07), "paint", BONE, .006)
    for i in range(6):
        g = rng.uniform(.9, 1.1)
        box((x0 + (x1 - x0)*(i + .5)/6, -.036, (z0+z1)/2), ((x1 - x0)/6 - .006, .02, z1 - z0 - .01), "paint", tuple(np.array(lin(GREEN))*g), .003, grain=(0, 0, 1))
    for z in (z0 + .22, z1 - .22):
        for s in (-1, 1):
            box((cx + s*.26, -.052, z), (.36, .012, .035), "iron", 0x1e2326, .003)
    box((cx, -.05, (z0+z1)/2), (.008, .02, z1 - z0 - .02), "matt", 0x0c1412, .001)
    ring((cx + .07, -.056, (z0+z1)/2 - .04), .028, .005, "iron", 0x1e2326, R("X", 90), 12)
    # the beam it is hoisted on
    beam((cx, .10, 4.72), (cx, -1.02, 4.72), .10, .15, "wood", (.60, .43, .30))
    beam((cx, -.02, 4.36), (cx, -.55, 4.66), .06, .07, "wood", (.60, .43, .30)) if False else None
    ring((cx, -.90, 4.62), .030, .007, "iron", 0x1e2326, R("Y", 90), 12)
    with at(cx, -.90, 4.45, 90, scale=1.9):
        block(1.0, True)
    for s, z in ((-.045, 1.15 + 2.25), (.045, 3.05 + .05)):
        tube([(cx, -.90 + s, 4.44), (cx, -.90 + s*.9, 4.0), (cx + .02, -.90 + s*.7, z)], .0075, "rope", None, 6)
    tube([(cx + .02, -.93, 3.40), (cx + .02, -.60, 3.18), (cx - .22, -.07, 3.12), (cx - .30, -.07, 3.10)], .0075, "rope", None, 6) if False else None
    lathe([(0, 0), (.016, .004), (.018, .03), (.008, .05), (0, .055)], "iron", 0x1e2326, 10, (cx + .02, -.93, 3.35))
    hk = [(cx + .02, -.868, 3.10), (cx + .02, -.868, 3.02), (cx + .05, -.868, 2.985), (cx + .08, -.868, 3.02), (cx + .075, -.868, 3.045)]
    tube(hk, .008, "iron", 0x1e2326, 7)


def shell():
    holes = [(x0, x1, *BZ) for x0, x1 in BAYS] + [DOOR]
    with zone("shop"):
        wall(L, holes, RIDGE - H)
        with at(L, 0, 0, 90):
            wall(W, [])
        with at(L, W, 0, 180):
            wall(L, [], RIDGE - H)
        with at(0, W, 0, -90):
            w = (W - 2.25, W - .95, 1.02, 2.12)
            wall(W, [w])
            window(*w, nx=2, nz=3, T=T, shut=False, col=BONE, room="store")
        for x in (0, L):                                     # corner boards
            for y in (0, W):
                box((x + (-.022 if x == 0 else .022), y + (.055 if y == 0 else -.055), H/2 - .16), (.044, .15, H + .34), "paint", BONE)
                box((x + (.055 if x == 0 else -.055), y + (-.022 if y == 0 else .022), H/2 - .16), (.15, .044, H + .34), "paint", BONE)
        for x0, x1 in BAYS:
            bay(x0, x1)
        door()
        roof()
        gable_front()
        for x in (.03, L - .03):
            box((x, W/2, -.32), (.12, W, .34), "stone", 0xc9bda8, .01)
        for y in (.0, W - .03):
            box((L/2, y, -.32), (L, .12, .34), "stone", 0xc9bda8, .01)
        x0, x1 = DOOR[:2]
        box(((x0+x1)/2, -.36, -.17), (1.7, .62, .17), "pave", 0xe6ddcb, .02)
        for x in (.0, L):                                    # closes the walls up to the roof
            box((x + (.07 if x == 0 else -.07), W/2, H + .06), (T, W - .02, .16), "wood", (.55, .40, .27))
    with zone("store"):
        add("boards", [(T, T, 0), (L-T, T, 0), (L-T, W-T, 0), (T, W-T, 0)], [(0, 1, 2, 3)], smooth=0)
        top = RIDGE + .015
        for x0, x1 in ((0, L/2), (L, L/2)):
            q = [(x0, T, H + .015), (x1, T, top), (x1, W-T, top), (x0, W-T, H + .015)]
            add("lining", q, [(3, 2, 1, 0) if x0 == 0 else (0, 1, 2, 3)], (.62, .56, .50), grain=(0, 1, 0), smooth=0) if False else None
            p = np.array(q)
            s = np.linalg.norm(p[1] - p[0])/MATS["lining"]["tile"]
            m = (W - 2*T)/MATS["lining"]["tile"]
            uv = [np.array([(0, 0), (0, s), (m, s), (m, 0)])]
            f = [(0, 1, 2, 3)] if x0 else [(3, 2, 1, 0)]
            add("lining", q, f, (.80, .74, .68), uv=uv if x0 else [uv[0][::-1]], smooth=0)
        TB = (.98, 2.52, 4.06)
        wd = (1.9, 1.35, .92)
        for y in TB:                                         # tie beams with king posts and struts
            beam((.02, y, H - .02), (L - .02, y, H - .02), .13, .20, "timber", wd, bev=.014)
            beam((L/2, y, H + .06), (L/2, y, RIDGE - .16), .11, .11, "timber", wd, up=(0, 1, 0), bev=.010)
            for s in (-1, 1):
                beam((L/2 + s*.05, y, H + .34), (L/2 + s*1.30, y, H + PITCH*(L/2 - 1.30) - .11), .08, .10, "timber", wd, up=(0, 1, 0))
                beam((L/2 + s*(L/2 - T - .02), y, H - .52), (L/2 + s*(L/2 - .62), y, H - .10), .07, .09, "timber", wd, up=(0, 1, 0)) if y == TB[1] else None
        for y in np.arange(.21, W - .1, .77):
            for s in (-1, 1):
                beam((L/2 + s*(L/2 - .05), y, H - .04), (L/2, y, RIDGE - .075), .065, .13, "timber", wd, up=(-s*PITCH, 0, 1))
        beam((L/2, T, RIDGE - .15), (L/2, W - T, RIDGE - .15), .09, .19, "timber", wd)
        for a, b in (((T, T), (T, W-T)), ((L-T, T), (L-T, W-T))):     # wall plates
            s = 1 if a[0] == T else -1
            beam((a[0] + s*.045, a[1], H - .035), (b[0] + s*.045, b[1], H - .035), .09, .11, "timber", wd)
        for a, b, y in ((T, BAYS[0][0] - .10, T), (BAYS[0][1] + .10, DOOR[0] - .11, T), (DOOR[1] + .11, BAYS[1][0] - .10, T), (BAYS[1][1] + .10, L - T, T), (T, L - T, W - T)):
            box(((a+b)/2, y + (.012 if y == T else -.012), .075), (b - a, .024, .15), "cabinet", 0xc8b8a0, .006, grain=(1, 0, 0))
        for x in (T + .012, L - T - .012):
            box((x, W/2, .075), (.024, W - 2*T, .15), "cabinet", 0xc8b8a0, .006, grain=(0, 1, 0))
        for x in (T + .045, L - T - .045):                   # corner posts
            for y in (T + .045, W - T - .045):
                box((x, y, H/2), (.09, .09, H), "timber", wd, .010)


# ---------------------------------------------------------------- the room
CY0, CY1, CX0 = 4.18, 4.86, 2.95                            # the counter: front, back, west end
KH = .96                                                     # and its height
VESTS = [0xc93a16, 0xe0a81c, 0x1f3f6b, 0x2a6b47, 0x4f9fc4, 0x2a2e31]
SUITS = [0x2350a8, 0xa8261c, 0x1d7a80]
ROPES = [0x2f5d73, 0xb8241c, 0xd9a514, 0x2f8a4e, 0xe9e4d4, 0x23282c, 0xd8702a, 0x3b63b0, 0xc9b68c, 0x8c2f55, 0xe9e4d4, 0x2f5d73]
CAPS = [0xe4e5e1, 0x1f3a5c, 0xb0291c, 0x2a5a48, 0xd9c9a0]


def panelled(a, b, h, n, foot=.10):
    """The front of a counter from a to b (seen from its right-hand side): framed boards on a dark plinth."""
    a, b = Vector((*a, 0)), Vector((*b, 0))
    l = (b - a).length
    with at(a.x, a.y, 0, math.degrees(math.atan2(b.y - a.y, b.x - a.x))):
        box((l/2, .045, foot/2), (l, .03, foot), "matt", 0x1c1410, .003)
        box((l/2, .020, foot + (h - foot)/2), (l, .02, h - foot), "cabinet", 0xd8c8b4, .002, grain=(0, 0, 1))
        for z, w in ((foot + .045, .09), (h - .045, .09)):
            box((l/2, 0, z), (l, .028, w), "cabinet", 0xb89c82, .007, grain=(1, 0, 0))
        for i in range(n + 1):
            box((min(l - .04, max(.04, l*i/n)), -.001, foot + (h - foot)/2), (.08, .028, h - foot - .17), "cabinet", 0xb89c82, .007, grain=(0, 0, 1))


def counter():
    l = L - T - CX0
    case = (5.05, 6.85, .30, .84)                            # the glazed part of the front
    panelled((CX0, CY0), (case[0], CY0), KH - .04, 3)
    with at(0, 0, 0):                                        # the show case in the counter
        x0, x1, z0, z1 = case
        cx, w = (x0 + x1)/2, x1 - x0
        box((cx, CY0 + .045, .05), (w, .03, .10), "matt", 0x1c1410, .003)
        for z, h in ((.20, .20), (z1 + .04, .08)):
            box((cx, CY0 + .008, z), (w, .030, h), "cabinet", 0xb89c82, .006, grain=(1, 0, 0))
        for x in (x0 + .03, cx, x1 - .03):
            box((x, CY0 + .004, (z0+z1)/2), (.055, .034, z1 - z0), "cabinet", 0xb89c82, .006, grain=(0, 0, 1))
        box((cx, CY0 + .48, (z0+z1)/2), (w, .02, z1 - z0 + .1), "canvas", 0x274a3e, .002)
        box((cx, CY0 + .25, z0 - .005), (w, .46, .02), "canvas", 0x274a3e, .002)
        box((cx, CY0 + .30, .585), (w - .06, .32, .012), "gel", 0xa9c0bf, .002)
        for x in (x0 + .005, x1 - .005):
            box((x, CY0 + .25, (z0+z1)/2), (.02, .48, z1 - z0), "cabinet", 0xc8b09a, .002, grain=(0, 0, 1))
        with zone("storeglass"):
            add("glass", [(x0 + .05, CY0 + .004, z0), (x1 - .05, CY0 + .004, z0), (x1 - .05, CY0 + .004, z1), (x0 + .05, CY0 + .004, z1)], [(0, 1, 2, 3)], smooth=0)
        with zone("glow"):
            for x in (x0 + .47, x1 - .47):
                cyl((x - .16, CY0 + .06, z1 - .02), (x + .16, CY0 + .06, z1 - .02), .008, "glow", 0xffc27a, seg=8)
        for x in (x0 + .47, x1 - .47):
            LIGHTS.append(("point", world((x, CY0 + .10, z1 - .05)), 2.2, (1, .74, .46), .05))
        # inside: compasses, shackles in rows, blocks, vanes
        for i, x in enumerate((x0 + .20, x0 + .46, x0 + .72)):
            compass((x, CY0 + .22, z0 + .006), .062 - .006*(i % 2))
        for i in range(7):
            with at(x0 + 1.04 + i*.105, CY0 + .19 + .03*(i % 2), z0 + .062):
                shackle(1.7 - .12*i, *(("steel", 0xc8cccc), ("brass", 0xe0b04a))[i % 2])
        for i in range(6):
            with at(x0 + .16 + i*.135, CY0 + .30, .592 + .040, 20*(i % 3) - 20, R("Y", 90)):
                block(.86, i % 3 == 1, False)
        for i in range(4):
            with at(x0 + 1.05 + i*.19, CY0 + .30, .592):
                vane((0xe8641c, 0x2350a8, 0xd9a514, 0xb8241c)[i])
    # the leg that closes it off towards the west, and the flap
    panelled((CX0, W - T), (CX0, CY0), KH - .04, 3)
    box((CX0 + .30, (CY1 + W - T)/2, KH - .06), (.60, W - T - CY1, .03), "cabinet", 0xb89c82, .004)
    for a, b in (((CX0 - .035, CY0 - .035), (L - T, CY1)), ((CX0 - .035, CY1 + .004), (CX0 + .62, W - T))):
        box(((a[0]+b[0])/2, (a[1]+b[1])/2, KH - .022), (b[0] - a[0], b[1] - a[1], .046), "varnish", 0xe2c8a2, .014, grain=(1, 0, 0) if b[0] > 5 else (0, 1, 0))
    box((CX0 + l/2, CY1 - .03, KH/2 - .02), (l, .02, KH - .05), "cabinet", 0xb89c82, .002, grain=(0, 0, 1))
    # a brass rail for the feet
    tube([(CX0 + .10, CY0 - .10, .16), (L - T - .02, CY0 - .10, .16)], .016, "brass", 0xd9a94c, 10)
    for x in np.linspace(CX0 + .22, L - T - .2, 5):
        tube([(x, CY0 - .10, .16), (x, CY0 - .04, .14), (x, CY0 + .02, .14)], .009, "brass", 0xb98a3a, 7)
    # on top
    put("CashRegister_01", 3600, L - T - .36, 4.52, KH, -62, .74, parts=("body", "drawer"), col=(.42, .27, .15))
    put("vintage_oil_lamp", 1800, CX0 + .24, 4.62, KH, 0, .52, parts=("vintage_oil_lamp",), swap={"p.vintage_oil_lamp_glass": ("glass", None, "storeglass"), "p.vintage_oil_lamp_flame": ("glow", 0xffb040, "glow")})
    LIGHTS.append(("point", world((CX0 + .24, 4.62, KH + .22)), 5, (1, .62, .30), .03))
    for x in (4.0, 5.6):                                     # a little light on the shelves behind the counter
        LIGHTS.append(("point", world((x, 5.30, 1.62)), 5, (1, .78, .54), .16))
    put("vintage_binocular", 1900, 4.52, 4.42, KH + .098, 25, 1.0, R("X", 90)) if False else put("vintage_binocular", 1900, 4.50, 4.40, KH + .028, 30, 1.0)
    # the order book, a pencil, a call bell, brown paper on its roll, a parcel
    with at(3.86, 4.47, KH, -7):
        for s in (-1, 1):
            P = [[(s*.205*u, v*.145, .006 + .020*math.sin(math.pi*min(1, u*1.25))**.7*(1 - .55*u)) for v in (-1, 1)] for u in np.linspace(0, 1, 8)]
            sheet(P, "matt", 0xf1e8cf, smooth=70, flip=s < 0)
            for k in range(9):
                box((s*.112, .105 - k*.024, .0235 - .004*abs(k - 4)*0), (.150, .0014, .0006), "matt", 0x6a7fa0, .0001) if False else None
        box((0, 0, .003), (.43, .305, .006), "satin", 0x5a1f16, .002)
        cyl((-.08, -.16, .030), (.10, -.13, .030), .0036, "satin", 0xd8a21c, seg=6)
    with at(4.98, 4.36, KH):
        lathe([(0, 0), (.044, 0), (.046, .008), (.030, .014), (0, .016)], "satin", 0x1b1e20, 20)
        lathe([(.042, .016), (.040, .030), (.028, .046), (.010, .054), (0, .055)], "brass", 0xe8b850, 22)
        lathe([(0, .055), (.006, .056), (.006, .066), (.010, .068), (.008, .073), (0, .074)], "brass", 0xe8b850, 10)
    with at(5.60, 4.60, KH):
        for s in (-1, 1):
            prism([(-.10, 0), (.10, 0), (.07, .05), (.02, .15), (-.02, .15), (-.07, .05)], -.008, .008, "iron", 0x23282b, R("X", 90), (0, 0, 0)) if False else box((s*.235, 0, .06), (.014, .12, .12), "iron", 0x23282b, .004)
        lathe([(0, -.215), (.052, -.215), (.052, .215), (0, .215)], "matt", 0xb98f5e, 20, (0, 0, .075), R("Y", 90))
        P = [[(x, -.052*math.cos(a) if a < 1.2 else -.06 - (a - 1.2)*.12, .075 - .052*math.sin(a) if a < 1.2 else .014 - 0*a) for x in (-.21, .21)] for a in (0, .4, .8, 1.2, 1.5, 1.9)]
        sheet(P, "matt", 0xb98f5e, smooth=70); sheet(P, "matt", 0xb98f5e, smooth=70, flip=True)
    with at(5.12, 4.66, KH, 12):
        box((0, 0, .055), (.26, .18, .11), "matt", 0xb58a58, .006)
        for q in ((.262, .004), (.004, .182)):
            box((0, 0, .055), (q[0], q[1], .112), "matt", 0xe9dfc8, .001)
    put("wicker_basket_01", 1500, 3.52, 4.66, KH, 8, .78)
    for i, (x, y, c, a) in enumerate(((3.45, 4.68, ROPES[1], 20), (3.55, 4.61, ROPES[2], 80), (3.60, 4.72, ROPES[7], 140), (3.47, 4.60, ROPES[4], 60))):
        with at(x, y, KH + .085 + .012*(i % 2), a, R("X", 80)):
            hank((0, 0, .05), .055, .0045, c, 4, 0, seed=i)


def compass(c, r):
    """A brass bowl compass."""
    with at(*c):
        lathe([(0, 0), (r*.95, 0), (r, .006), (r*.86, .014), (r*.80, .03), (r*.98, .034), (r, .044), (r*.90, .052), (r*.82, .048)], "brass", 0xd9a94c, 24)
        lathe([(0, .042), (r*.83, .042)][::-1], "matt", 0xf1ead4, 24)
        for k in range(16):
            w = math.pi*k/8
            q = r*(.62 if k % 4 == 0 else .42 if k % 2 == 0 else .24)
            a, b = np.array((math.cos(w), math.sin(w), 0)), np.array((-math.sin(w), math.cos(w), 0))
            add("matt", [np.array((0, 0, .0425)) + b*q*.16 + a*r*.05, np.array((0, 0, .0425)) - b*q*.16 + a*r*.05, np.array((0, 0, .0428)) + a*q], [(1, 2, 0)], 0xa62a1c if k == 4 else 0x1c3040, smooth=0)
        with zone("storeglass"):
            lathe([(r*.83, .048), (r*.5, .054), (0, .056)], "glass", None, 20)


def vane(col):
    """A wind vane on a small stand."""
    lathe([(0, 0), (.030, 0), (.030, .006), (.004, .010), (.003, .12), (0, .122)], "satin", 0x23282b, 12)
    cyl((-.045, 0, .118), (.075, 0, .118), .0022, "satin", 0x23282b, seg=6)
    prism([(-.045, .100), (-.005, .108), (-.005, .128), (-.045, .136)], -.0008, .0008, "satin", col, R("X", 90), smooth=0)
    lathe([(.004, 0), (0, .016)], "satin", col, 8, (.075, 0, .118), R("Y", 90))


def dresser():
    """Behind the counter: many small drawers, shelves over them."""
    x0, x1, y1 = 3.72, 6.92, W - T
    w, cx = x1 - x0, (x0 + x1)/2
    d = .36
    box((cx, y1 - d/2, .05), (w, d - .04, .10), "matt", 0x1c1410, .003)
    box((cx, y1 - d/2, .53), (w, d, .86), "cabinet", 0x9a806a, .004, grain=(1, 0, 0))
    n, m = 12, 4
    for i in range(n):
        for j in range(m):
            x, z = x0 + .03 + (w - .06)*(i + .5)/n, .125 + .82*(j + .5)/m
            g = rng.uniform(.86, 1.12)
            box((x, y1 - d - .008, z), ((w - .06)/n - .012, .022, .82/m - .014), "cabinet", tuple(np.array(lin(0xd8bfa2))*g), .006, grain=(1, 0, 0))
            if j == 0:                                       # nobody can see the lowest row
                continue
            box((x, y1 - d - .020, z + .040), (.080, .004, .034), "brass", 0xd9a94c, .001)
            box((x, y1 - d - .0225, z + .040), (.066, .002, .022), "matt", 0xf1e8cf, .0004)
            tube([(x - .026, y1 - d - .018, z - .026), (x - .020, y1 - d - .040, z - .034), (x + .020, y1 - d - .040, z - .034), (x + .026, y1 - d - .018, z - .026)], .0045, "brass", 0xd9a94c, 5)
    box((cx, y1 - d/2 - .01, .98), (w + .05, d + .05, .036), "varnish", 0xffd8ae, .010)
    ys, ds = y1 - .125, .25
    for x in (x0 + .015, x0 + w/3, x0 + 2*w/3, x1 - .015):
        box((x, ys, 1.60), (.030, ds, 1.24), "cabinet", 0xb89c82, .005, grain=(0, 0, 1))
    Z = (1.31, 1.62, 1.93)
    for z in Z:
        box((cx, ys, z), (w - .03, ds, .026), "cabinet", 0xc8ab90, .005, grain=(1, 0, 0))
    box((cx, ys - .01, 2.225), (w + .08, ds + .06, .05), "cabinet", 0xb89c82, .012, grain=(1, 0, 0))
    box((cx, y1 - .006, 1.60), (w, .012, 1.24), "cabinet", 0x8a705c, .001, grain=(0, 0, 1))
    y = ys - .02
    s0, s1, s2 = (x0 + w*(k + .5)/3 for k in range(3))
    # on the dresser: spools standing, blocks in rows, tins
    for i in range(6):
        drum((x0 + .14 + i*.165, y - .06, 1.075), .062, .12, ROPES[(i*5 + 2) % 12], "z", .82, .0028)
    for i in range(5):
        with at(s1 - .40 + i*.20, y - .05, 1.055, 90*(i % 2) + 6):
            block(1.15 + .12*(i % 2), i % 2 == 0, True)
    for i in range(5):
        lathe([(0, 0), (.036, 0), (.038, .006), (.038, .075), (.030, .088), (0, .088)], "gel", 0xb9cdca, 14, (s2 - .40 + i*.105, y - .03, .998))
        lathe([(.034, 0), (.034, .018), (0, .020)], "brass", 0xd9a94c, 14, (s2 - .40 + i*.105, y - .03, 1.086))
    put("lambis_shell", 700, s2 + .30, y - .05, .998, 30, 1.25)
    # first shelf: wooden blocks hanging, boxes, a clock
    for i in range(7):
        g = rng.uniform(.85, 1.1)
        h = (.15, .11, .19, .13, .17, .12, .15)[i]
        box((x0 + .11 + i*.138, y, Z[0] + .013 + h/2), (.118, .17, h), "matt", tuple(np.array(lin((0x2f4a42, 0x7a2a20, 0xd8c8a4, 0x2a4560, 0xa57f3c, 0xd8c8a4, 0x2f4a42)[i]))*g), .003)
        box((x0 + .11 + i*.138, y - .0862, Z[0] + .013 + h*.55), (.074, .001, h*.34), "matt", 0xf1e8cf, .0002)
    put("mantel_clock_01", 2400, s1, y - .01, Z[0] + .013, 0, 1.30, parts=("mantel_clock_01",), swap={"p.mantel_clock_01_glass": ("matt", 0x20160e, "store")})
    with at(s1, y - .01 - .0588*1.30, Z[0] + .013 + .0915*1.30, 0, R("X", 90), 1.30):      # its dial: ten past ten
        lathe([(.0545, 0), (.0525, .003), (.0490, .0015)], "brass", 0xe0b04a, 28)
        lathe([(.0505, .0005), (0, .0005)], "matt", 0xf3ead2, 28)
        for k in range(12):
            a = math.radians(30*k)
            box((.0415*math.sin(a), .0415*math.cos(a), .0012), (.0030 if k % 3 == 0 else .0016, .0100 if k % 3 == 0 else .0070, .0008), "matt", 0x1c1a18, .0001, R("Z", -30*k))
        for a, l, e in ((-55, .024, .0034), (60, .038, .0022)):
            box((l/2*math.sin(math.radians(a)), l/2*math.cos(math.radians(a)), .0020), (e, l + .008, .0008), "matt", 0x14181c, .0001, R("Z", -a))
    for s in (-1, 1):
        with at(s1 + s*.36, y - .02, Z[0] + .013):
            lathe([(0, 0), (.04, 0), (.04, .008), (.012, .016), (.010, .09), (.022, .10), (.024, .112), (0, .112)], "brass", 0xd9a94c, 16)
            cyl((0, 0, .11), (0, 0, .20), .010, "matt", 0xf4ecd8, seg=10)
    for i in range(6):
        lathe([(0, 0), (.058, 0), (.058, .014), (.050, .022), (.050, .13), (.058, .138), (.058, .152), (0, .152)], "canvas" if i % 2 else "satin", (0xd8c8a4, 0x8a9a94)[i % 2], 14, (x0 + 2*w/3 + .12 + i*.165, y, Z[0] + .013)) if i not in (2, 3) else drum((x0 + 2*w/3 + .12 + i*.165, y, Z[0] + .093), .066, .13, ROPES[i*3 % 12], "z", .84, .0028)
    # second: hanks, a glass float, cleats on a card
    for i in range(6):
        with at(x0 + .13 + i*.165, y - .03, Z[1] + .045, 90 + 12*(i % 3), R("X", 90)):
            hank((0, 0, .06), .060, .0042, ROPES[(i*7 + 1) % 12], 4, 0, seed=i + 9)
    for i in range(3):
        with at(s1 - .30 + i*.30, y - .02, Z[1] + .013):
            lathe([(0, 0), (.055, 0), (.058, .006), (.058, .012), (0, .014)], "varnish", 0xffd8ae, 18)
            lathe([(.02*math.cos(a) if False else .072*math.cos(a), .086 + .072*math.sin(a)) for a in np.linspace(-1.35, math.pi/2, 9)], "gel", (0x3f7a6a, 0x2f5f86, 0x6a7a34)[i], 18)
    for i in range(3):
        put("wooden_crate_01", 260, x0 + 2*w/3 + .20 + i*.34, y - .015, Z[1] + .02, 0, .34) if False else None
    for i in range(8):
        tin(i, (x0 + 2*w/3 + .085 + i*.122, y - .03 - .02*(i % 2), Z[1] + .013), .98, 6*(i % 3) - 6)
    # top shelf: folded signal flags, books and pilots
    for i in range(5):
        k = FLAGS[(i*3 + 1) % 10][0]
        for j in range(3):
            box((x0 + .16 + i*.20, y, Z[2] + .013 + .018 + j*.036), (.165, .19, .034), "canvas", (k[0], k[1] or k[0], k[0])[j], .012)
    x = s1 - .48
    for i in range(16):
        b, h = rng.uniform(.026, .056), rng.uniform(.17, .235)
        c = np.array(lin((0x24506b, 0x7a2418, 0xa57f3c, 0x2f5a42, 0xd8ccb0, 0x3a2a24, 0x5a2a3a)[i % 7]))*rng.uniform(.75, 1.05)
        if x + b > s1 + .47:
            break
        box((x + b/2, y, Z[2] + .013 + h/2), (b - .002, .16, h), "satin", tuple(c), .003, R("Y", 0 if i % 6 else 6))
        for q in (.2, .8):
            box((x + b/2, y - .0805, Z[2] + .013 + h*q), (b - .006, .001, .004), "brass", 0xd9a94c, .0002)
        x += b
    for i in range(4):
        lathe([(0, 0), (.055, 0), (.058, .01), (.058, .10), (.048, .118), (.048, .13), (0, .132)], "steel" if i % 2 else "satin", (0x7a2418, 0xc4c8c8)[i % 2], 16, (x0 + 2*w/3 + .15 + i*.25, y, Z[2] + .013))
    put("bronze_whale_statue", 1500, s1 + .86, y - .02, 2.25, 160, .30)
    put("wooden_lantern_01", 1900, s0 - .12, y - .02, 2.255, 20, .62, swap={"p.wooden_lantern_01_glass": ("glass", None, "storeglass")})


def ropes():
    """Reels of rope on iron bars along the east wall."""
    y0, y1, x1 = .92, 3.94, L - T
    d = .42
    Y = np.linspace(y0, y1, 4)
    for y in Y:
        box((x1 - d + .03, y, 1.02), (.06, .065, 2.04), "timber", (2.1, 1.5, 1.05), .008)
        box((x1 - .035, y, 1.02), (.06, .065, 2.04), "timber", (2.1, 1.5, 1.05), .008)
        for z in (.10, 2.0):
            box((x1 - d/2, y, z), (d - .08, .05, .07), "timber", (2.1, 1.5, 1.05), .006)
    box((x1 - d/2, (y0+y1)/2, 2.06), (d + .04, y1 - y0 + .12, .035), "cabinet", 0xc8ab90, .008, grain=(0, 1, 0))
    k = 0
    for j, (z, r) in enumerate(((.42, .205), (.95, .195), (1.47, .185))):
        cyl((x1 - .24, y0, z), (x1 - .24, y1, z), .011, "iron", 0x3a3f42, seg=8)
        for i in range(3):
            a, b = Y[i] + .05, Y[i+1] - .05
            two = (i + j) % 2 == 0
            for q in ((.25, .75) if two else (.5,)):
                y = a + (b - a)*q
                w = (b - a)*(.42 if two else .80)
                drum((x1 - .24, y, z), r, w, ROPES[(k*5) % 12], "y", (.88, .72, .80)[k % 3], (.0050, .0040, .0060)[j], end=(.16, .24, .20)[k % 3])
                k += 1
    for i, y in enumerate((1.20, 1.62, 2.06, 2.5)):          # coils on top
        coil((x1 - .20, y, 2.08), .15, 6, .009, (None, 0x2f5d73, 0xd9a514, None)[i], True, "rope", seed=i)
    put("lifebuoy", 2600, x1 - .03, 3.60, 2.42, 90, .62) if False else None
    with at(x1 - .19, 3.2, 2.078, 0):
        put("wicker_basket_01", 1500, 0, 0, 0, 90, .95)


def wear():
    """Wetsuits on the west wall, buoyancy aids on the wall behind."""
    x = T
    box((x + .014, 3.30, 1.985), (.028, 1.72, .13), "cabinet", 0xc8ab90, .008, grain=(0, 1, 0))
    for i, y in enumerate((2.72, 3.30, 3.88)):
        tube([(x + .02, y, 1.985), (x + .10, y, 1.975), (x + .125, y, 2.02)], .008, "brass", 0xd9a94c, 8)
        with at(x + .105, y, 1.885, 90 + (-5, 3, -2)[i]):
            suit(SUITS[i])
    box((x + .21, 3.30, .14), (.40, 1.70, .028), "cabinet", 0xc8ab90, .008, grain=(0, 1, 0))
    for y in (2.5, 3.30, 4.1):
        box((x + .21, y, .065), (.38, .035, .13), "cabinet", 0xb89c82, .004)
    put("rubber_boots", 2600, x + .20, 2.86, .155, 90, .80, parts=("rubber_boots_l", "rubber_boots_r"))
    put("rubber_boots", 2600, x + .20, 3.70, .155, 80, .72, parts=("rubber_boots_l", "rubber_boots_r"), col=(.35, .55, .95))
    y = W - T
    for z in (1.93, 1.13):
        box((1.36, y - .014, z), (2.20, .028, .11), "cabinet", 0xc8ab90, .008, grain=(1, 0, 0))
        for i in range(4):
            px = .56 + i*.535
            tube([(px, y - .02, z), (px, y - .16, z - .01), (px, y - .185, z + .03)], .008, "brass", 0xd9a94c, 8)
    k = 0
    for z in (1.93, 1.13):
        for i in range(4):
            if (z < 1.5 and i == 3):
                continue
            with at(.56 + i*.535, y - .165, z - .055, (4, -3, 2, -5)[i]):
                if k == 3:
                    put("life_jacket", 1900, 0, 0, -.30, 0, .62)
                else:
                    vest((VESTS + VESTS)[k if k < 3 else k - 1])
            k += 1
    # paint in tins against the end of the counter
    x1 = CX0 - .02
    for j, (z, d) in enumerate(((.10, .34), (.36, .26), (.62, .18))):
        box((x1 - d/2, 5.56, z), (d, 1.20, .026), "cabinet", 0xc8ab90, .006, grain=(0, 1, 0))
        for yy in (4.98, 6.14):
            box((x1 - d/2, yy, z/2), (d, .024, z), "cabinet", 0xb89c82, .004, grain=(0, 0, 1)) if j == 0 else box((x1 - d/2, yy, z - .13), (d, .024, .26), "cabinet", 0xb89c82, .004, grain=(0, 0, 1))
        for i in range(6 if j else 5):
            c = (i*3 + j*2) % 8
            tin(c, (x1 - d + .075, 5.08 + i*(.188 if j else .225), z + .013), 1.0 if j else 1.22, -90 + 8*((i + j) % 3) - 8)


def sails():
    """Folded sails and bags in a deep rack, foils and spars in the corner."""
    x, y0, y1, d = T, 4.62, 6.10, .46
    for y in (y0, (y0 + y1)/2, y1):
        box((x + d/2, y, .86), (d, .035, 1.72), "cabinet", 0xb89c82, .006, grain=(0, 0, 1))
    for z in (.12, .54, .96, 1.38, 1.72):
        box((x + d/2, (y0 + y1)/2, z), (d, y1 - y0, .030), "cabinet", 0xc8ab90, .006, grain=(0, 1, 0))
    q = np.random.default_rng(12)

    def folded(y, z, n, c):
        for j in range(n):
            w, l, t = .30 + q.uniform(-.02, .02), .54 + q.uniform(-.03, .02), .040
            zz = z + .015 + t*(j + .5)
            P = [[(x + .235 + (w/2 + .012*math.sin(b*2))*math.cos(b) + .004*j*(-1)**j, y + l/2*u, zz + t*.52*math.sin(b)) for b in np.linspace(0, 2*math.pi, 12, endpoint=False)] for u in (-1, -.98, 0, .98, 1)]
            P[0] = [(p[0]*.0 + x + .235 + (p[0] - x - .235)*.9, p[1], zz + (p[2] - zz)*.6) for p in P[0]]
            P[-1] = [(x + .235 + (p[0] - x - .235)*.9, p[1], zz + (p[2] - zz)*.6) for p in P[-1]]
            skin(P, "canvas", c if j % 2 == 0 else tuple(np.array(lin(c))*.92), 50)
    ya, yb = (3*y0 + y1)/4, (y0 + 3*y1)/4
    folded(ya, .12, 6, 0xf3efe2); folded(yb, .12, 5, 0xf3efe2)
    folded(ya, .54, 4, 0x8c3a22); folded(yb, .54, 7, 0xf3efe2)
    folded(ya, .96, 6, 0xf3efe2)
    for y, z, c in ((yb, .96, 0x1f4e86), (ya, 1.38, 0xd8d2c2), (yb, 1.38, 0xa8322a)):      # rolled in their bags
        r, l = .118, .52
        for dx in ((-.0,) if z > 1.3 else (0,)):
            lathe([(0, 0), (.03, .004), (.05, .03), (.085, .06), (r, .12), (r*1.02, .25), (r*.98, l - .15), (r, l - .08), (r*.9, l - .02), (r*.6, l), (0, l)], "canvas", c, 16, (x + .24, y - l/2, z + .015 + r), R("X", -90))
            for u in (.30, .68):
                tube([(x + .24 + r*1.04*math.cos(w), y - l/2 + l*u, z + .015 + r + r*1.04*math.sin(w)) for w in np.linspace(0, 2*math.pi, 13)[:-1]], .008, "canvas", 0x20242a, 6, closed=True)
    # battens, a boat hook and extensions in a tub
    with at(x + .27, 4.40 - .02, 0):
        lathe([(0, 0), (.125, 0), (.150, .36), (.140, .36), (.118, .03), (0, .03)], "cabinet", 0xc8ab90, 18)
        for z, r in ((.06, .132), (.29, .147)):
            lathe([(r, -.014), (r + .004, -.012), (r + .004, .012), (r, .014)], "iron", 0x3a3f42, 18, (0, 0, z))
        for i, (l, r, m, c) in enumerate(((1.35, .013, "satin", 0x1b1e20), (1.25, .012, "satin", 0xb8241c), (1.42, .013, "varnish", 0xffd8ae), (1.15, .012, "satin", 0x2350a8), (1.30, .009, "matt", 0xe9e4d4), (1.22, .009, "matt", 0xe9e4d4))):
            a = i*1.05
            p, v = Vector((.07*math.cos(a), .07*math.sin(a), .04)), Vector((.13*math.cos(a), .13*math.sin(a), 1)).normalized()
            tube([p, p + v*l*.5, p + v*l], r, m, c, 8)
            if m == "satin":
                cyl(p + v*(l - .16), p + v*(l - .01), r*1.35, "matt", 0x1b1e20, seg=8)


def table():
    """An old table in the middle: caps, sunglasses, a compass."""
    with at(1.98, 2.66, 0, 90):
        w, d, h = 1.46, .78, .76
        for k in range(5):
            box((0, -d/2 + d*(k + .5)/5, h - .02), (w, d/5 - .004, .040), "cabinet", tuple(np.array(lin(0xe0c4a4))*rng.uniform(.9, 1.08)), .008, grain=(1, 0, 0))
        for sx in (-1, 1):
            for sy in (-1, 1):
                x, y = sx*(w/2 - .09), sy*(d/2 - .09)
                lathe([(.020, 0), (.030, .02), (.024, .05), (.034, .16), (.040, .30), (.028, .40), (.036, .43), (.028, .46)], "cabinet", 0xc8ab90, 14, (x, y, 0))
                box((x, y, .58), (.075, .075, .25), "cabinet", 0xc8ab90, .008, grain=(0, 0, 1))
            box((sx*(w/2 - .09), 0, .655), (.03, d - .22, .11), "cabinet", 0xb89c82, .005, grain=(0, 1, 0))
        for sy in (-1, 1):
            box((0, sy*(d/2 - .09), .655), (w - .22, .03, .11), "cabinet", 0xb89c82, .005, grain=(1, 0, 0))
        for i, (x, y, a, s) in enumerate(((-.54, .17, -80, .22), (-.27, .20, -100, .15), (.0, .17, -75, .22), (-.42, -.14, -95, .10), (-.12, -.14, -70, .10))):
            with at(x, y, h, a):
                cap(CAPS[i], s)
        with at(.36, -.17, h):                               # a tray lined with green for the glasses
            box((0, 0, .008), (.46, .30, .016), "canvas", 0x274a3e, .002)
            for s in (-1, 1):
                box((s*.235, 0, .016), (.014, .33, .036), "varnish", 0xffd8ae, .004)
                box((0, s*.158, .016), (.46, .014, .036), "varnish", 0xffd8ae, .004)
            for i, c in enumerate((0x1a2a34, 0x2350a8, 0xb06a1c, 0x2f7a4a, 0x7a2f7a, 0x1a2a34)):
                with at(-.145 + .145*(i % 3), -.075 + .13*(i//3), .017, -90 + 8*(i % 2)):
                    shades(c, 0x1b1e20 if i % 2 == 0 else 0xe4e5e1)
        put("seadogs_compass", 1500, .30, .20, h, 60, 1.35)
        put("fishermans_hat", 1500, .56, .17, h + .034, 30, .92)
        put("wooden_crate_01", 900, -.30, .02, .0, 6, .92); put("wicker_basket_01", 1500, .34, 0, 0, -8, 1.25)
        for i in range(4):
            with at(.24 + .07*i, .02*(-1)**i, .10 + .01*i, 40*i, R("X", 75)):
                hank((0, 0, .06), .075, .006, ROPES[(i*4 + 3) % 12], 4, 0, seed=i + 30)


def cat(c, turn):
    """She sits in the window and looks out. Grown together from round lumps, so that she has no seams."""
    import bpy
    mb = bpy.data.metaballs.new("cat")
    mb.resolution = mb.render_resolution = .0115
    mb.threshold = .55
    k = 1.42                                                 # how far a lump reaches beyond its visible size

    def lump(p, r, rot=(0, 0, 0)):
        e = mb.elements.new(type="ELLIPSOID")
        e.co = p
        e.size_x, e.size_y, e.size_z = r
        e.radius = k
        e.rotation = Euler([math.radians(v) for v in rot]).to_quaternion()
    # x forwards, z up
    lump((-.058, 0, .070), (.080, .078, .068)); lump((-.036, 0, .128), (.062, .064, .080), (0, 16, 0)); lump((.000, 0, .186), (.050, .052, .062), (0, 16, 0))
    lump((.022, 0, .228), (.038, .042, .040))
    lump((.036, 0, .272), (.046, .050, .043)); lump((.076, 0, .257), (.020, .026, .018)); lump((.050, .022, .262), (.026, .024, .022)); lump((.050, -.022, .262), (.026, .024, .022))
    for q in (-1, 1):
        lump((-.040, q*.056, .052), (.066, .028, .052), (0, -14, q*6)); lump((.020, q*.062, .016), (.040, .018, .016))
        lump((.026, q*.024, .130), (.024, .021, .070), (0, 6, 0)); lump((.036, q*.025, .062), (.020, .018, .060)); lump((.054, q*.026, .015), (.028, .017, .015))
    ob = bpy.data.objects.new("cat", mb)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    V = np.array([v.co for v in me.vertices])
    F = [tuple(p.vertices) for p in me.polygons]
    bpy.data.objects.remove(ob); bpy.data.metaballs.remove(mb)
    fur, dark, pale = (np.array(lin(h)) for h in (0xc07a38, 0x7a4319, 0xefe0c6))
    x, y, z = V.T
    st = np.clip(np.sin(np.where(z > .24, y*190 + 1.5, z*112 + np.abs(y)*40 - x*74))*2.4 - .75, 0, 1)*(np.abs(y) + np.clip(.06 - x, 0, 1) > .035)
    C = fur + (dark - fur)*(.92*st)[:, None]
    w = np.clip((x - np.interp(z, (0, .05, .10, .16, .21, .235, .25, .27), (.10, .10, .055, .030, .036, .046, .056, .085)) + .15*np.abs(y))*90, 0, 1)*(z < .270)       # bib and muzzle
    w = np.maximum(w, np.clip((.024 - z)*140, 0, 1)*(x > .0))                  # socks
    C = C + (pale - C)*w[:, None]
    with at(*c, turn):
        add("matt", V, F, C, smooth=80)
        tl = [(-.10, .02, .030), (-.125, .055, .026), (-.085, .105, .022), (-.01, .122, .020), (.06, .105, .019), (.105, .060, .018), (.116, .012, .017), (.108, -.020, .017)]
        q = np.array([(1 - t)*np.array(tl[i]) + t*np.array(tl[i + 1]) for i in range(7) for t in (0, .5)] + [tl[-1]])
        cc = np.repeat([pale if i > 12 else fur if (i//2) % 2 else dark*.6 + fur*.4 for i in range(len(q))], 8, 0)
        tube(q, [.021 - .0006*i for i in range(len(q) - 1)] + [.007], "matt", cc, 8)
        skin([[(.0880 + .004*math.cos(a), .0065*math.cos(a)*math.cos(p), .2660 + .005*math.cos(a)*math.sin(p)) for p in np.linspace(0, 2*math.pi, 8, endpoint=False)] for a in np.linspace(-1.4, 1.5, 5)], "matt", 0xb8685a, 80)
        for q in (-1, 1):                                    # ears, eyes, whiskers
            t0, t1, t2, t3 = (np.array(p) for p in ((.034, q*.008, .302), (.036, q*.053, .278), (.006, q*.034, .290), (.024, q*.043, .334)))
            f = [(0, 1, 3), (1, 2, 3), (2, 0, 3)]
            add("matt", [t0, t1, t2, t3], [g if q < 0 else g[::-1] for g in f][0:3], tuple(fur*.9), smooth=0); add("matt", [t0, t1, t2, t3], [g if q > 0 else g[::-1] for g in f], tuple(fur*.9), smooth=0)
            add("matt", [t0*.72 + t1*.14 + t3*.14 + [.0025, 0, 0], t1*.72 + t0*.14 + t3*.14 + [.0025, 0, 0], t3*.76 + t0*.12 + t1*.12 + [.0025, 0, 0]], [(0, 1, 2), (2, 1, 0)], 0xc98a7a, smooth=0)
            e = Vector((.0700, q*.0205, .2805))
            with at(*e, q*24, R("Y", -12)):
                lathe([(0, .0052), (.0050, .0040), (.0088, .0004), (.0092, -.004)][::-1], "gel", 0xa9b43a, 12, rot=R("Y", 90))
                prism([(.0052*math.sin(a), .0020*math.cos(a)) for a in np.linspace(0, 2*math.pi, 10, endpoint=False)], .0040, .0062, "gel", 0x0c0c0c, R("Y", 90), smooth=0)
            for a in (-.18, .05, .28):
                add("matt", [(.086, q*.020, .258), (.086, q*.020, .2590), (.084, q*.078, .258 + .05*a)], [(0, 1, 2), (2, 1, 0)], 0xf4eee0, smooth=0)


def windows():
    """What stands in the shop windows."""
    z = BZ[0] + .006
    a, b = BAYS[0]
    cx = (a + b)/2
    # left: the ship on her stand, a lantern, floats, a coil
    with at(cx + .02, .02, z, 6):
        for x in (-.20, .20):
            box((x, 0, .030), (.030, .13, .06), "varnish", 0xffd8ae, .006)
        box((0, 0, .008), (.62, .16, .016), "varnish", 0xffd8ae, .004)
        put("ship_pinnace", 13500, 0, 0, .105, 90, .0215, parts=("hull", "aft", "deck", "sails", "rigging"))
    coil((a + .34, .10, z), .115, 6, .010, None, True, "rope", seed=2)
    put("wooden_lantern_01", 1900, b - .36, .16, z + .01, -20, .82, swap={"p.wooden_lantern_01_glass": ("glass", None, "storeglass")})
    for x, y, r, c in ((a + .62, -.24, .055, 0x3f7a6a), (a + .74, -.17, .040, 0x2f5f86), (b - .52, -.24, .048, 0x6a7a34)):
        lathe([(r*math.cos(w), r + r*math.sin(w)) for w in np.linspace(-math.pi/2, math.pi/2, 10)], "gel", c, 16, (x, y, z))
    # right: a rowing boat in miniature, a cushion with the cat on it, a brass bell
    a, b = BAYS[1]
    with at((a + b)/2 - .26, -.03, z + .085, 8):
        with at(0, 0, 0, 0, None, .27):
            boats.tender(varn=True)
        for x in (-.17, .17):
            box((x, 0, -.050), (.016, .16, .070), "varnish", 0xffd8ae, .004)
    with at(b - .47, .14, z):
        P = [[(.24*u*(1 - .08*(1 - v*v)), .165*v*(1 - .08*(1 - u*u)), .012 + .070*max(0, (1 - u**4)*(1 - v**4))**.45) for v in np.linspace(-1, 1, 9)] for u in np.linspace(-1, 1, 11)]
        sheet(P, "canvas", 0x2c4a5e, smooth=80, flip=False)
        cat((-.01, .02, .070), -62)
    lathe([(.062, 0), (.058, .01), (.040, .045), (.034, .075), (.018, .095), (0, .098)], "brass", 0xe8b850, 24, (a + .30, .22, z))
    lathe([(0, .098), (.010, .100), (.010, .120), (0, .124)], "brass", 0xe8b850, 10, (a + .30, .22, z))


def walls():
    """Photographs, charts, oars under the roof."""
    n = lambda x, z, name, w, m=0, **k: _pin(x, W - T - .002, z, 180, name, w, m, **k)
    e = lambda y, z, name, w, m=0, **k: _pin(L - T - .002, y, z, 90, name, w, m, **k)
    s = lambda x, z, name, w, m=0, **k: _pin(x, T + .002, z, 0, name, w, m, **k)
    v = lambda y, z, name, w, m=0, **k: _pin(T + .002, y, z, -90, name, w, m, **k)

    def _pin(x, y, z, turn, name, w, m, **k):
        with at(x, y, z, turn + 180):
            frame(name, w, mount=m, **k)
    n(3.60, 2.76, "sea", 1.70, 0, t=.05)
    n(1.42, 2.30, "start", .46, .035); n(2.22, 2.36, "cruise", .34, .03)
    e(5.55, 1.98, "harbour", .74, 0, mat="cabinet", col=0xc8ab90, t=.045)
    e(4.42, 2.10, "close", .40, .035); e(4.42, 1.62, "kite", .40, .035)
    v(5.36, 2.10, "three", .52, .04)
    v(.62, 1.86, "tack", .34, .03); v(.62, 1.44, "deck", .34, .03)
    s(3.60, 2.405, "pair", .30, .0, mat="brass", col=0xc89a42, t=.018) if False else None
    s(2.90, 1.92, "pair", .22, .0, t=.022) if False else None
    e(.52, 1.62, "beat", .36, .03)
    # under the roof: oars, a spar with its tan sail furled, big blocks
    for q in (0, 1):
        boats.oar((1.40 + q*.17, .62, H + .115 + q*.0), (1.10 + q*.17, 3.4, H + .115), 0xffd8ae)
    tube([(5.72, .55, H + .15), (5.80, 5.9, H + .15)], [.040, .030], "varnish", 0xffd8ae, 12)
    P = []
    for i, t in enumerate(np.linspace(0, 1, 18)):
        r = .068*math.sin(math.pi*min(1, .08 + t*.9))**.35*(1 + .10*math.sin(i*2.3)) + .012
        P.append([(5.735 + .055*t + r*math.cos(w)*(1 + .24*math.sin(w*4 + i*.35)), .95 + 4.2*t, H + .15 + r*math.sin(w)*(1 + .24*math.sin(w*4 + i*.35))) for w in np.linspace(0, 2*math.pi, 11, endpoint=False)])
    skin(P, "canvas", 0xcdb892, 70)
    for t in np.linspace(.06, .94, 7):
        y = .95 + 4.2*t
        ring((5.735 + .055*t, y, H + .15), .082, .007, "rope", None, R("X", 90), 12)
    for x, y, s0 in ((2.62, 2.52, 2.6), (2.84, 2.52, 2.1), (5.35, 4.06, 2.4)):
        with at(x, y, H - .30 if s0 > 2.3 else H - .27, 90, scale=s0):
            block(1.0, True)
        ring((x, y, H - .10), .014, .004, "iron", 0x23282b, None, 8)
    bunting((T + .05, 4.06, H - .15), (L/2 + .2, 4.06, H - .15), 9, .17, .10) if False else None
    for x, y, z, w in ((4.05, 4.52, 1.98, .85), (5.75, 4.52, 1.98, .85), (1.98, 2.52, 2.24, 1.1), (4.85, 2.52, 2.26, 1.1), (1.35, 5.45, 2.26, .75)):
        lamp(x, y, z, H - .11 if y < 5 else H + PITCH*x - .02, w)


def furniture():
    put("wine_barrel_01", 2000, 6.52, 4.18 - 3.6 + .0, 0, 20, .80) if False else None
    put("wooden_stool_01", 1200, 3.32, 3.70, 0, 30, 1.40)
    put("wooden_stool_01", 1500, 1.02, 1.52, 0, 80, 1.05) if False else None
    # a mat inside the door
    x = (DOOR[0] + DOOR[1])/2
    box((x, .66, .008), (.92, .58, .016), "canvas", 0x8a6a42, .006)
    box((x, .66, .0085), (.80, .46, .017), "canvas", 0x74552f, .004)


def outside():
    """In front of the shop and along its walls."""
    with zone("shop"):
        g = lambda x, y: ground(OX + x, OY + y) - FLOOR
        for x in (DOOR[0] - .22, DOOR[1] + .22):             # lanterns beside the door
            with at(x, -.03, 1.98):
                tube([(0, 0, .10), (0, -.10, .16), (0, -.17, .12), (0, -.17, .07)], .008, "iron", 0x1e2326, 8)
                lathe([(.055, 0), (.050, .014), (.028, .045), (.010, .062), (0, .066)], "brass", 0xb98a3a, 16, (0, -.17, .020))
                lathe([(.046, 0), (.050, .010), (.044, .018), (0, .018)], "brass", 0xb98a3a, 16, (0, -.17, -.155))
                for k in range(6):
                    w = math.pi*k/3
                    cyl((.043*math.cos(w), -.17 + .043*math.sin(w), -.14), (.043*math.cos(w), -.17 + .043*math.sin(w), .022), .0035, "brass", 0xb98a3a, seg=5)
                with zone("glow"):
                    lathe([(0, 0), (.020, .008), (.026, .04), (.018, .08), (0, .10)], "glow", 0xffb866, 12, (0, -.17, -.130))
                LIGHTS.append(("point", world((0, -.24, -.07)), 9, (1, .68, .38), .05))
        # the sign on its bracket
        with at(5.42, -.03, 3.62, 0):
            beam((0, 0, .10), (0, -.86, .10), .022, .030, "iron", 0x1e2326, bev=.004)
            tube([(0, 0, -.30), (0, -.18, -.20), (0, -.42, -.02), (0, -.56, .085)], .009, "iron", 0x1e2326, 8)
            tube([(0, -.05, .085) if i == 0 else (0, -.16 - .055*math.sin(a)*(1 - i/16), -.02 + .06*math.cos(a)*(1 - i/16)) for i, a in enumerate(np.linspace(0, 6.5, 14))], .006, "iron", 0x1e2326, 6)
            for y in (-.24, -.70):
                cyl((0, y, .085), (0, y, .020), .004, "iron", 0x1e2326, seg=6)
            out = [(-.26, -.40), (.26, -.40), (.29, -.36), (.29, .0), (.20, .05), (.08, .065), (0, .10), (-.08, .065), (-.20, .05), (-.29, .0), (-.29, -.36)]
            M = Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0)))
            prism(out, -.018, .018, "paint", GREEN, M, (0, -.47, -.075), smooth=0)
            for s in (-1, 1):                                # a gilded anchor on both faces
                x = s*.0205
                with at(x, -.47, -.245):
                    cyl((0, 0, -.115), (0, 0, .125), .010, "brass", 0xe0b04a, seg=8)
                    ring((0, 0, .148), .022, .006, "brass", 0xe0b04a, R("Y", 90), 12)
                    cyl((0, -.062, .090), (0, .062, .090), .008, "brass", 0xe0b04a, seg=8)
                    tube([(0, .125*math.sin(a), -.115 + .135*(1 - math.cos(a))) for a in np.linspace(-1.05, 1.05, 11)], [.004] + [.010]*9 + [.004], "brass", 0xe0b04a, 7)
                    for q in (-1, 1):
                        add("brass", [(0, q*.108, -.048), (0, q*.072, -.052), (0, q*.114, -.010), (s*.004, q*.098, -.038)], [(0, 1, 3), (1, 2, 3), (2, 0, 3), (2, 1, 0)], 0xe0b04a, smooth=0)
        # beside the windows: a barrel with paddles, crates, an old anchor, floats on the wall
        put("wine_barrel_01", 2200, .12, -.78, g(.12, -.78), 30, .92)
        with at(.12, -.78, g(.12, -.78) + .80):
            coil((0, 0, .002), .20, 6, .013, None, True, "rope", seed=4)
        put("wooden_crate_01", 1200, 7.02, -.52, g(7.0, -.5), 84, 1.0)
        put("wooden_bucket_01", 1300, 6.98, -1.12, g(7.0, -1.1), 0, .8)
        for x in (DOOR[0] - .62, DOOR[1] + .62):
            put("planter_box_02", 1500, x, -.78, g(x, -.8), 0, .62)
        with at(L + .46, 1.55, g(L + .46, 1.55), 90, R("Y", 0)):    # the anchor leans on the east wall
            with at(0, .10, 0, 0, R("X", -13)):
                tube([(0, 0, .16), (0, 0, 1.42)], [.042, .030], "iron", 0x2c3236, 10)
                ring((0, 0, 1.50), .075, .013, "iron", 0x2c3236, R("X", 90), 16)
                cyl((-.44, 0, 1.28), (.44, 0, 1.28), .026, "iron", 0x2c3236, seg=10)
                for s in (-1, 1):
                    lathe([(0, 0), (.034, .012), (.034, .045), (0, .06)], "iron", 0x2c3236, 10, (s*.44 - (.03 if s > 0 else -.03)*0, 0, 1.28), R("Y", 90*s))
                    P = [(s*.46*math.sin(a), 0, .14 + .46*(1 - math.cos(a))) for a in np.linspace(0, 1.15, 8)]
                    tube(P, [.044, .043, .041, .038, .034, .030, .025, .010], "iron", 0x2c3236, 9)
                    prism([(s*.30, .15), (s*.42, .22), (s*.43, .42), (s*.27, .26)][::s], -.012, .012, "iron", 0x2c3236, R("X", 90), smooth=0)
        for i, (y, z, r, c) in enumerate(((2.6, 1.55, .13, 0xc9541c), (2.86, 1.32, .13, 0xe9e4d4), (3.10, 1.60, .13, 0x2f6a86), (3.34, 1.36, .13, 0xc9541c), (3.60, 1.62, .13, 0xd9a514))):      # floats hung on the wall
            with at(L + .035 + r, y, z):
                lathe([(0, -r*1.25), (r*.35, -r*1.2), (r*.8, -r*.8), (r, -r*.2), (r, r*.2), (r*.8, r*.8), (r*.35, r*1.2), (0, r*1.25)], "satin", c, 16)
                ring((0, 0, r*1.32), .026, .008, "satin", c, R("X", 90), 10)
                tube([(0, 0, r*1.45), (-r*.5, .01, r*1.45 + .18), (-r - .02, .02, 1.95 - z)], .006, "rope", None, 5)
        cyl((L + .05, 2.45, 1.95), (L + .05, 3.75, 1.95), .018, "wood", (.6, .45, .32), seg=8)
        with at(-.06, 5.0, .92 , -90):                       # a buoy ring on the west wall
            put("lifebuoy", 2200, 0, -.02, 0, 0, .70)
        for q in (0, 1):                                     # oars under the eaves
            boats.oar((-.10, 5.9 - q*.12, 1.86 + q*.14), (-.10, 3.0 - q*.12, 1.86 + q*.14), 0xd8b890)
        for y in (5.5, 3.6):
            box((-.09, y, 1.80), (.16, .04, .05), "wood", (.6, .45, .32), .005); box((-.165, y, 1.92), (.03, .04, .28), "wood", (.6, .45, .32), .005)


def build():
    pictures()
    with at(OX, OY, FLOOR):
        shell()
        with zone("store"):
            counter()
            dresser()
            ropes()
            wear()
            sails()
            table()
            windows()
            walls()
            furniture()
        outside()
        for n, p in dict(shop_counter=(4.45, CY0, KH), shop_vests=(1.36, W - T - .3, 1.62), shop_suits=(T + .2, 3.30, 1.62), shop_ropes=(L - T - .3, 2.43, 1.5), shop_table=(1.98, 2.66, 1.02), shop_case=(5.95, CY0, .66), shop_paint=(CX0 - .2, 5.55, .72), shop_door=((DOOR[0] + DOOR[1])/2, 0, 1.4)).items():
            PL[n] = world(p)
