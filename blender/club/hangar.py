"""The boathouse at the end of the dinghy lane: red boards, two big doors toward the clubhouse, and an old club workshop inside.
Local axes: x 0..7.6 along the front (from north to south), y 0..9 into the house (east), z = 0 the floor.
Zones: "hangar" is what one sees from outside and comes with the club; "works" is the room, a parcel of its own; "c_<thing>_<n>" is one thing for the care of the boat,
which the game shows when the player owns it; "proxy" stands where the game puts something of the player's (hull, foils), and is there for the shadows only."""
import math, os
import numpy as np
from kit import *
import kit
from site_ import *
from house import cuts, slope, window
import boats, shop
from shop import hank, drum, block, skin, oval, coil
from props import put, ring, LIGHTS

L, W, H, T = 7.6, 9.0, 2.9, .14
PITCH = .80
RIDGE = H + PITCH*L/2
OX, OY, FLOOR = HX0, HY1, HG + .05
RED, CREAM, TAR, GREEN = (.52, .118, .062), 0xece4d0, 0x23282a, 0x2f5a48
DOOR = (2.15, 5.45, 0.0, 2.62)
SOUTH = ((2.62, 3.92, 1.16, 2.22), (4.62, 5.92, 1.16, 2.22))      # the windows over the bench, measured along y
BACK = (L/2 - .55, L/2 + .55, 3.72, 4.62)
WD = (1.95, 1.42, .98)                                       # old timber
HULL = (3.72, 4.30, 1.22)                                    # the middle of the player's hull, keel up on the trestles

MATS.update(
    works_art=dict(tex="works_art", tile=1.0, tint=0xffffff, rough=.55, bump=0, pic=1))


# ---------------------------------------------------------------- pictures: labels without words, the lines of a boat, a board of knots
ART = (1024, 1024)
CELL = dict(soap=(0, 0, 252, 180), polish=(256, 0, 252, 180), epoxya=(512, 0, 124, 180), epoxyb=(640, 0, 124, 180), gelcoat=(768, 0, 252, 180), spray=(0, 184, 252, 180), wax=(256, 184, 180, 180), paper=(440, 184, 252, 180), band=(696, 184, 324, 90), stamp=(696, 278, 324, 86),
            lines=(0, 368, 660, 400), knots=(664, 368, 360, 400), chart=(0, 772, 400, 252), bill=(404, 772, 190, 252), pin=(598, 772, 190, 252), plan=(792, 772, 232, 252))


def pictures():
    from PIL import Image, ImageDraw, ImageFilter
    S = 3
    im = Image.new("RGB", (ART[0]*S, ART[1]*S), "#8a7a5c")
    q = np.random.default_rng(12)

    def cell(n, bg):
        x, y, w, h = CELL[n]
        a = Image.new("RGB", (w*S, h*S), bg)
        return a, ImageDraw.Draw(a), w*S, h*S

    def done(n, a, age=.0):
        w, h = a.size
        if age:                                              # stains and grain of old paper
            g = Image.effect_noise((w//4, h//4), 60).resize((w, h)).filter(ImageFilter.GaussianBlur(5*S))
            a = Image.composite(a, Image.new("RGB", (w, h), "#7a5a30"), g.point(lambda v: 255 - int(min(255, max(0, (v - 128)*2.2*age + 60*age)))))
        im.paste(a, (CELL[n][0]*S, CELL[n][1]*S))

    def wave(d, x0, x1, y, amp, n, w, c):
        d.line([(x0 + (x1 - x0)*t, y + amp*math.sin(t*math.pi*2*n)) for t in np.linspace(0, 1, 80)], fill=c, width=int(w), joint="curve")

    def boat(d, x, y, s, c, hull=None):
        d.polygon([(x, y - s), (x, y - s*.08), (x - s*.62, y - s*.08)], fill=c)
        d.polygon([(x + s*.07, y - s*.86), (x + s*.07, y - s*.08), (x + s*.44, y - s*.08)], fill=c)
        d.pieslice((x - s*.62, y - s*.38, x + s*.62, y + s*.30), 0, 180, fill=hull or c)

    def tag(n, bg, stripe, fig):
        a, d, w, h = cell(n, bg)
        d.rectangle((0, 0, w, h*.10), fill=stripe); d.rectangle((0, h*.90, w, h), fill=stripe)
        d.rectangle((0, h*.125, w, h*.14), fill=stripe); d.rectangle((0, h*.86, w, h*.875), fill=stripe)
        fig(d, w, h)
        done(n, a, .25)

    def soap(d, w, h):
        for x, y, r in ((.5, .52, .24), (.33, .40, .10), (.67, .36, .13), (.70, .66, .08), (.30, .68, .12)):
            R_ = r*h
            d.ellipse((x*w - R_, y*h - R_, x*w + R_, y*h + R_), fill="#cfeaf0", outline="#1f7f94", width=2*S)
            d.arc((x*w - R_*.7, y*h - R_*.7, x*w + R_*.7, y*h + R_*.7), 190, 260, fill="#ffffff", width=3*S)
    tag("soap", "#f2f5ec", "#1f8f9c", soap)

    def polish(d, w, h):
        boat(d, w*.5, h*.60, h*.38, "#f0c94a")
        for k in range(12):
            a = k*math.pi/6
            d.line((w*.5 + math.cos(a)*h*.36, h*.48 + math.sin(a)*h*.36, w*.5 + math.cos(a)*h*(.44 if k % 2 else .40), h*.48 + math.sin(a)*h*(.44 if k % 2 else .40)), fill="#f0c94a", width=2*S)
    tag("polish", "#1c3f77", "#f0c94a", polish)
    for n, c, k in (("epoxya", "#d8d2c2", 1), ("epoxyb", "#d8d2c2", 2)):
        def eb(d, w, h, k=k):
            for i in range(k):
                d.ellipse((w*.28, h*(.30 + .24*i), w*.72, h*(.30 + .24*i) + w*.44), fill="#c2551c", outline="#7a2f0c", width=2*S)
        tag(n, c, "#c2551c", eb)

    def gelcoat(d, w, h):
        d.pieslice((w*.18, h*.16, w*.82, h*.86), 0, 180, fill="#ffffff", outline="#9a2a1c", width=3*S)
        d.polygon([(w*.44, h*.52), (w*.50, h*.66), (w*.47, h*.76), (w*.55, h*.82), (w*.58, h*.70), (w*.55, h*.52)], fill="#9a2a1c")
    tag("gelcoat", "#e8dcc0", "#9a2a1c", gelcoat)

    def spray(d, w, h):
        d.ellipse((w*.36, h*.24, w*.64, h*.24 + w*.28), outline="#f4f0e2", width=5*S)
        d.ellipse((w*.46, h*.24 + w*.10, w*.54, h*.24 + w*.18), fill="#f4f0e2")
        for x in (.36, .64):
            d.line((w*x, h*.24 + w*.14, w*x, h*.80), fill="#f4f0e2", width=4*S)
    tag("spray", "#24282b", "#e0a81c", spray)
    a, d, w, h = cell("wax", "#2a2a26")
    d.ellipse((0, 0, w, h), fill="#3a6b50"); d.ellipse((w*.06, h*.06, w*.94, h*.94), outline="#e8d9a8", width=3*S)
    boat(d, w*.5, h*.62, h*.36, "#e8d9a8"); wave(d, w*.22, w*.78, h*.78, h*.02, 3, 3*S, "#e8d9a8")
    done("wax", a, .25)
    a, d, w, h = cell("paper", "#a8683a")                    # grit
    g = Image.effect_noise((w, h), 90).filter(ImageFilter.GaussianBlur(1.2*S))
    a = Image.composite(a, Image.new("RGB", (w, h), "#5a3216"), g.point(lambda v: 255 if v > 118 else 70))
    done("paper", a)
    a, d, w, h = cell("band", "#efe6cd")
    d.rectangle((0, h*.12, w, h*.18), fill="#1f3f6b"); d.rectangle((0, h*.82, w, h*.88), fill="#1f3f6b")
    for k in range(9):
        x = w*(.10 + k*.10)
        d.line((x - w*.03, h*.66, x + w*.03, h*.34), fill="#c23a2a", width=5*S); d.line((x - w*.03, h*.34, x + w*.03, h*.66), fill="#1f3f6b", width=5*S)
    done("band", a, .3)
    a, d, w, h = cell("stamp", "#b98f5a")
    boat(d, w*.5, h*.66, h*.52, "#5a3818")
    done("stamp", a, .3)

    # the lines of a dinghy: from the side, from above, across
    a, d, w, h = cell("lines", "#2c5a86")
    ink = "#dfeaf2"
    for k in range(1, 24):
        d.line((w*k/24, 0, w*k/24, h), fill="#3c6c9a", width=S)
    for k in range(1, 14):
        d.line((0, h*k/14, w, h*k/14), fill="#3c6c9a", width=S)
    X = lambda t: w*(.06 + .62*t)
    for q_, c in ((1, 4), (.72, 2), (.45, 2), (.2, 2)):
        d.line([(X(t), h*(.23 + .17*q_*math.sin(math.pi*min(1, .10 + .93*t))**.7*(1 - .25*t))) for t in np.linspace(0, 1, 60)], fill=ink, width=c*S//2)
        for s in (-1, 1):
            d.line([(X(t), h*(.72 + s*.17*q_*math.sin(math.pi*(.18 + .82*t))**.62)) for t in np.linspace(0, 1, 60)], fill=ink, width=c*S//2)
    d.line((X(0), h*.23, X(1), h*.20), fill=ink, width=2*S); d.line((X(0), h*.72, X(1), h*.72), fill=ink, width=S)
    d.line((X(.40), h*.30, X(.40), h*.05), fill=ink, width=S)
    for k in range(7):
        b = .02 + .018*k
        d.line([(w*.85 + s*w*b*math.sin(u*math.pi/2)**.6, h*(.44 - .20*(1 - u)**(1.2 + .2*k))) for s in (1,) for u in np.linspace(0, 1, 24)], fill=ink, width=S)
        d.line([(w*.85 - w*b*math.sin(u*math.pi/2)**.6, h*(.44 - .20*(1 - u)**(1.2 + .2*k))) for u in np.linspace(0, 1, 24)], fill=ink, width=S)
    d.rectangle((w*.74, h*.62, w*.95, h*.90), outline=ink, width=S)
    for k in range(4):
        d.line((w*.755, h*(.68 + .055*k), w*(.90 - .02*k), h*(.68 + .055*k)), fill=ink, width=S)
    d.rectangle((w*.012, h*.02, w*.988, h*.98), outline=ink, width=S)
    done("lines", a, .22)

    # knots on a board
    a, d, w, h = cell("knots", "#e9dcbb")
    def cord(P, c="#b8925a", t=9):
        d.line(P, fill="#5a4020", width=(t + 4)*S//2*2, joint="curve"); d.line(P, fill=c, width=t*S, joint="curve")
    f = np.linspace(0, 1, 90)
    for i, (cx, cy) in enumerate(((.27, .20), (.73, .20), (.27, .51), (.73, .51), (.27, .81), (.73, .81))):
        k = w*.15
        e = [lambda t: (math.sin(4*math.pi*t)*.62, math.cos(2*math.pi*t)*.9), lambda t: (math.sin(2*math.pi*t)*.7 + .5*(t - .5), math.cos(6*math.pi*t)*.45), lambda t: ((t - .5)*2.2, math.sin(4*math.pi*t)*.55),
             lambda t: (math.cos(5*t*math.pi/2)*(.35 + .5*t), math.sin(5*t*math.pi/2)*(.35 + .5*t)), lambda t: (math.sin(2*math.pi*t)*.8, math.sin(4*math.pi*t + .6)*.6), lambda t: ((t - .5)*2, math.sin(6*math.pi*t)*.35)][i]
        cord([(cx*w + e(t)[0]*k, cy*h + e(t)[1]*k) for t in f], ("#b8925a", "#9fb4bf", "#c25a3a")[i % 3])
    done("knots", a, .35)
    # a chart, a poster, a torn page, a sketch
    a, d, w, h = cell("chart", "#dfe6d6")
    for k in range(7):
        d.line([(w*t, h*(.22 + .09*k + .10*math.sin(t*5 + k*.5) + .05*math.sin(t*13 + k))) for t in np.linspace(0, 1, 80)], fill="#5b86a0" if k else "#8a6a3a", width=(1 if k else 3)*S)
    for k in range(60):
        x, y = q.uniform(.05, .95)*w, q.uniform(.45, .95)*h
        d.ellipse((x, y, x + 2*S, y + 2*S), fill="#44606c")
    d.ellipse((w*.74, h*.10, w*.92, h*.10 + w*.18), outline="#a8322a", width=2*S)
    for k in range(8):
        t = k*math.pi/4
        d.line((w*.83, h*.10 + w*.09, w*.83 + math.cos(t)*w*(.09 if k % 2 == 0 else .05), h*.10 + w*.09 + math.sin(t)*w*(.09 if k % 2 == 0 else .05)), fill="#a8322a", width=S)
    done("chart", a, .4)
    a, d, w, h = cell("bill", "#d9a441")                     # an old regatta poster, without words
    d.rectangle((0, h*.62, w, h), fill="#1f5a78"); d.ellipse((w*.52, h*.10, w*.88, h*.10 + w*.36), fill="#e8d9a8")
    boat(d, w*.38, h*.70, h*.48, "#f4ecd6", "#a8322a"); boat(d, w*.78, h*.66, h*.20, "#f4ecd6", "#24282b")
    for k in range(5):
        wave(d, 0, w, h*(.76 + .05*k), h*.008, 3 + k, 2*S, "#4f8fae")
    d.rectangle((w*.03, h*.025, w*.97, h*.975), outline="#f4ecd6", width=2*S)
    done("bill", a, .4)
    a, d, w, h = cell("pin", "#f1ead6")
    for k in range(13):
        d.line((w*.10, h*(.10 + .062*k), w*(.10 + .78*q.uniform(.5, 1)), h*(.10 + .062*k)), fill="#6a7078", width=S)
    d.rectangle((w*.12, h*.90, w*.4, h*.94), fill="#a8322a")
    done("pin", a, .35)
    a, d, w, h = cell("plan", "#efe9da")                     # daggerboard and rudder in pencil
    for P in ([(.14, .10), (.44, .10), (.42, .88), (.30, .92), (.18, .88)], [(.58, .20), (.84, .16), (.88, .40), (.80, .86), (.68, .88), (.62, .50)]):
        d.line([(w*x, h*y) for x, y in P + P[:1]], fill="#3a4048", width=2*S, joint="curve")
    for y in (.3, .5, .7):
        d.line((w*.10, h*y, w*.92, h*y), fill="#a8322a", width=S)
    done("plan", a, .3)
    d_ = f"{SRC}/tex/works_art"
    os.makedirs(d_, exist_ok=True)
    im.resize(ART, Image.LANCZOS).save(f"{d_}/diff.jpg", quality=95)
    for n, c in (("nor", (128, 128, 255)), ("arm", (255, 160, 0))):
        Image.new("RGB", (64, 64), c).save(f"{d_}/{n}.jpg")


def uv(name, u, v):
    x, y, w, h = CELL[name]
    e = 1.5
    return (x + e + u*(w - 2*e))/ART[0], 1 - (y + e + (1 - v)*(h - 2*e))/ART[1]


def art(name, corners):
    add("works_art", corners, [(0, 1, 2, 3)], uv=[np.array([uv(name, *q) for q in ((0, 0), (1, 0), (1, 1), (0, 1))])], smooth=0)


def sheet_of(name, w, x=0, z=0, tilt=0, h=None):
    """A sheet of paper on the wall behind y = 0, looking along -y."""
    _, _, a, b = CELL[name]
    h = h or w*b/a
    with at(x, -.004, z, 0, R("Y", tilt)):
        art(name, [(-w/2, 0, -h/2), (w/2, 0, -h/2), (w/2, 0, h/2), (-w/2, 0, h/2)])
        for s in (-1, 1):
            lathe([(0, 0), (.006, .001), (.004, .004), (0, .005)], "gel", 0xb0261a, 8, (s*(w/2 - .02), 0, h/2 - .02), R("X", 90))


def around(name, r, z0, z1, turn=2.2, n=14):
    """A label round a bottle; its middle looks along -y."""
    V = [(r*math.sin(a), -r*math.cos(a), z) for z in (z0, z1) for a in np.linspace(-turn, turn, n + 1)]
    U = lambda k, v: uv(name, min(1, max(0, (k/n - .5)*turn/1.35 + .5)), v)
    add("works_art", V, [(k, k + 1, n + 2 + k, n + 1 + k) for k in range(n)], uv=[[U(k, 0), U(k + 1, 0), U(k + 1, 1), U(k, 1)] for k in range(n)], smooth=60)


# ---------------------------------------------------------------- the building
def wall(l, holes, gable=0, inner=True):
    """Upright boards with a batten over every joint, facing -y at y = 0; planed boards inside."""
    top = lambda x: H + gable*(1 - abs(2*x/l - 1))
    n = round(l/.19)
    grid = [l*i/n for i in range(n + 1)]
    xs = sorted(set(grid) | {v for o in holes for v in o[:2]})
    xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i-1] > .004 or any(abs(x - v) < 1e-6 for o in holes for v in o[:2])]
    for a, b in zip(xs, xs[1:]):
        m = (a + b)/2
        g = np.array(RED)*rng.uniform(.80, 1.12)*np.array([1, rng.uniform(.92, 1.10), rng.uniform(.9, 1.15)])
        y = -.016 + rng.uniform(-.002, .002)
        for z0, z1 in cuts(-.34, top(m), [(o[2], o[3]) for o in holes if o[0] < m < o[1]]):
            k = max(1, round((z1 - z0)/1.0))
            V, F = [], []
            for i in range(k + 1):
                t = i/k
                za, zb = (z0 + (z1 - z0)*t,)*2
                if i == k and z1 > top(m) - 1e-6:
                    za, zb = top(a), top(b)
                V += [(a, y, za), (b, y, zb)]
                if i:
                    j = 2*i
                    F.append((j - 2, j - 1, j + 1, j))
            add("wood", V, F, tuple(g), grain=(0, 0, 1), smooth=0)
    for x in grid[1:-1]:
        g = np.array(RED)*rng.uniform(.78, 1.05)
        for z0, z1 in cuts(-.34, top(x) - .01, [(o[2] - .02, o[3] + .02) for o in holes if o[0] - .03 < x < o[1] + .03]):
            box((x, -.026, (z0 + z1)/2), (.046, .020, z1 - z0), "wood", tuple(g), .004, grain=(0, 0, 1))
    if not inner:
        return
    X = sorted({0, l} | {v for o in holes for v in o[:2]})
    Z = sorted({0, H} | {min(H, max(0, v)) for o in holes for v in o[2:]})
    V, F = [], []
    for x0, x1 in zip(X, X[1:]):
        for z0, z1 in zip(Z, Z[1:]):
            if any(o[0] <= x0 and o[1] >= x1 and o[2] <= z0 and o[3] >= z1 for o in holes):
                continue
            k = len(V)
            V += [(x0, T, z0), (x0, T, z1), (x1, T, z1), (x1, T, z0)]
            F.append((k, k+1, k+2, k+3))
    if gable:                                                # the part under the roof, round a window
        o = next((o for o in holes if o[2] > H), None)
        if o:
            for q in ([(0, H), (o[0], H + gable*2*o[0]/l), (o[0], H)], [(o[0], H), (o[0], o[2]), (o[1], o[2]), (o[1], H)], [(o[0], o[3]), (o[0], H + gable*2*o[0]/l), (l/2, H + gable), (o[1], H + gable*2*o[0]/l), (o[1], o[3])], [(o[1], H), (o[1], H + gable*2*o[0]/l), (l, H)]):
                k = len(V)
                V += [(x, T, z) for x, z in q]
                F.append(tuple(range(k, k + len(q))))
        else:
            k = len(V)
            V += [(0, T, H), (l/2, T, H + gable), (l, T, H)]
            F.append((k, k+1, k+2))
    with zone("works"):
        add("lining", V, F, (1.08, 1.04, .98), smooth=0)


def leaf(w, h, s):
    """One wing of the big doors, its hinge at x = 0, seen from inside: a frame with a brace, boards behind it."""
    n = round(w/.165)
    for i in range(n):
        g = np.array(RED)*rng.uniform(.85, 1.1)
        box((s*w*(i + .5)/n, 0, h/2 + .03), (w/n - .004, .024, h - .04), "wood", tuple(g), .003, grain=(0, 0, 1))
    for z in (.20, h - .16, h*.52):
        box((s*w/2, -.026, z), (w - .02, .030, .15), "paint", CREAM, .006)
    for x in (.075, w - .075):
        box((s*x, -.026, h/2 + .03), (.13, .031, h - .05), "paint", CREAM, .006)
    for z0, z1 in ((.27, h*.52 - .07), (h*.52 + .07, h - .235)):
        beam((s*.13, -.026, z0), (s*(w - .13), -.026, z1), .028, .13, "paint", CREAM, up=(0, 1, 0))
    for z in (.20, h - .16):                                 # iron straps
        box((s*.36, -.046, z), (.72, .008, .055), "iron", TAR, .002)
        for x in (.10, .30, .50, .66):
            cyl((s*x, -.048, z), (s*x, -.056, z), .011, "iron", TAR, seg=8)
        cyl((0, -.030, z - .06), (0, -.030, z + .06), .020, "iron", TAR, seg=10)
    ring((s*(w - .085), -.060, 1.05), .045, .008, "iron", TAR, R("X", 90), 14)
    box((s*(w - .085), -.046, 1.09), (.07, .010, .07), "iron", TAR, .002)


def front():
    x0, x1, _, z1 = DOOR
    cx = (x0 + x1)/2
    for x in (x0 - .075, x1 + .075):
        box((x, -.045, z1/2 - .05), (.15, .060, z1 + .10), "paint", CREAM, .008)
    for x in (x0 + .012, x1 - .012):
        box((x, T/2 - .01, z1/2), (.026, T + .06, z1), "paint", CREAM, .003)
    box((cx, -.05, z1 + .09), (x1 - x0 + .34, .075, .18), "paint", CREAM, .008)
    box((cx, T/2 - .01, z1 - .012), (x1 - x0, T + .06, .026), "paint", CREAM, .003)
    with zone("works"):
        for x in (x0 - .06, x1 + .06):
            box((x, T + .014, z1/2), (.12, .028, z1), "timber", WD, .006, grain=(0, 0, 1))
        box((cx, T + .016, z1 + .08), (x1 - x0 + .30, .034, .16), "timber", WD, .008, grain=(1, 0, 0))
    w = (x1 - x0)/2 - .01
    with at(x0 - .02, -.095, 0, 7):                         # both stand wide open, back against the front
        leaf(w, z1, -1)
    with at(x1 + .02, -.095, 0, -7):
        leaf(w, z1, 1)
    # a sill of concrete and a ramp of planks for the trolleys
    box((cx, -.10, -.05), (x1 - x0 + .1, .42, .10), "pave", 0xe6ddcb, .012)
    for i in range(7):
        x = x0 + .16 + (x1 - x0 - .32)*(i + .5)/7
        box((x, -.72, -.045), ((x1 - x0 - .32)/7 - .012, .86, .040), "wood", tuple(np.array([.62, .50, .38])*rng.uniform(.85, 1.1)), .006, R("X", 3.4), (0, 1, 0))
    # the name over the doors, and two lamps that shine on it
    z = 3.12
    box((cx, -.062, z), (3.30, .05, .50), "paint", 0x24506b, .010)
    for s in (-1, 1):
        box((cx, -.078, z + s*.245), (3.40, .072, .045), "paint", CREAM, .010)
        box((cx + s*1.665, -.078, z), (.045, .072, .50), "paint", CREAM, .010)
    plate("Sign_hangar", [(cx - 1.60, -.0885, z - .205), (cx + 1.60, -.0885, z - .205), (cx + 1.60, -.0885, z + .205), (cx - 1.60, -.0885, z + .205)])
    for s in (-1, 1):
        x = cx + s*.95
        tube([(x, -.03, 3.62), (x, -.20, 3.70), (x, -.42, 3.66), (x, -.50, 3.54)], .012, "iron", TAR, 8)
        lathe([(0, 0), (.05, .004), (.05, .016), (0, .02)], "iron", TAR, 12, (x, -.036, 3.62), R("X", 90))
        with at(x, -.50, 3.40, 0, R("X", -22)):
            lathe([(.125, 0), (.128, .006), (.115, .020), (.05, .075), (.030, .12), (.030, .15), (0, .155)], "gel", GREEN, 20)
            lathe([(0, .080), (.045, .070), (.110, .020), (.122, .002)], "satin", 0xf6f0e0, 20)
        with zone("glow"):
            lathe([(0, 0), (.022, .008), (.026, .035), (0, .05)], "glow", 0xffbe74, 10, (x, -.505, 3.405))
        LIGHTS.append(("point", world((x, -.52, 3.37)), 10, (1, .72, .42), .04))
    # under the ridge: the beam with its tackle, a round window
    with at(L/2, 0, 0):
        r, zc = .40, 4.42
        with at(0, -.032, zc, 0, R("X", 90)):
            lathe([(r - .02, -.02), (r + .085, -.02), (r + .095, .0), (r + .085, .028), (r, .034), (r - .02, .02)], "paint", CREAM, 36)
            for a in (0, 90):
                box((0, 0, .008), (2*r, .032, .026), "paint", CREAM, .004, R("Z", a))
            lathe([(r, -.012), (0, -.012)], "matt", 0x141a1e, 30)
            lathe([(r, -.002), (0, -.002)], "gel", 0x33454c, 30)
        beam((0, .10, 5.32), (0, -.92, 5.32), .11, .16, "timber", WD)
        ring((0, -.80, 5.21), .030, .007, "iron", TAR, R("Y", 90), 12)
        with at(0, -.80, 5.04, 90, scale=1.9):
            block(1.0, True)
        for s, zz in ((-.045, 3.66), (.045, 3.90)):
            tube([(0, -.80 + s, 5.02), (0, -.80 + s*.9, 4.4), (.02, -.80 + s*.7, zz)], .0075, "rope", None, 6)
        tube([(.02, -.768, 3.90), (.02, -.768, 3.82), (.05, -.768, 3.785), (.08, -.768, 3.82), (.075, -.768, 3.845)], .008, "iron", TAR, 7)


def roof():
    o, f, b = .38, .55, .34
    zz = lambda x: H + .13 + PITCH*x
    rows = round((L/2 + o)*math.hypot(1, PITCH)/.2375)
    slope((-o, W + b, zz(-o)), (-o, -f, zz(-o)), (L/2 + o, 0, PITCH*(L/2 + o)), rows)
    slope((L + o, -f, zz(-o)), (L + o, W + b, zz(-o)), (-L/2 - o, 0, PITCH*(L/2 + o)), rows)
    top = zz(L/2)
    for y in np.arange(-f, W + b - .1, .40):
        P = np.array([(L/2 + .15*math.sin(w), y0, top - .06 + .13*math.cos(w)) for y0 in (y, y + .43) for w in np.linspace(-1.35, 1.35, 7)]).reshape(2, 7, 3)
        P[0, :, 2] += .016
        g = rng.uniform(.75, 1.0)
        sheet(P, "satin", (.40*g, .12*g, .052*g), flip=True, smooth=80)
    for s in (-1, 1):
        X = lambda d: L/2 + s*(L/2 + o - d)
        q = [(X(0), -f, zz(-o) - .035), (X(0), W + b, zz(-o) - .035), (L/2, W + b, top - .035), (L/2, -f, top - .035)]
        add("wood", q, [(0, 1, 2, 3) if s < 0 else (3, 2, 1, 0)], (.80, .62, .46), grain=(0, 1, 0), smooth=0)
        for y in np.arange(.12, W, .74):
            beam((X(.01), y, zz(-o) - .095), (X(o + .05), y, zz(0) - .055), .055, .09, "wood", (.76, .58, .42))
        for y in (-f - .012, W + b + .012):
            beam((X(-.03), y, zz(-o - .03) - .075), (L/2, y, top - .045), .032, .20, "paint", CREAM, up=(-s*PITCH, 0, 1))
        Q = [[(X(0) + s*(.07 + .055*math.cos(w)), y, zz(-o) - .03 + .055*math.sin(w)) for w in np.linspace(math.pi, 2*math.pi, 7)] for y in (-f, W + b)]
        sheet(Q, "satin", 0x59635e, smooth=80); sheet(Q, "satin", 0x59635e, smooth=80, flip=True)
        x = X(0) + s*.07
        tube([(x, .10, zz(-o) - .08), (x - s*.05, .08, zz(-o) - .20), (x - s*(o + .03), .08, zz(-o) - .46), (x - s*(o + .03), .08, -.16)], .032, "satin", 0x59635e, 10)
    # the stove pipe
    x, y = 1.05, W - .78
    z = zz(x)
    cyl((x, y, z - .1), (x, y, z + .92), .075, "iron", 0x2b2f31, seg=14)
    lathe([(.16, 0), (.10, .05), (0, .11)], "iron", 0x2b2f31, 14, (x, y, z + 1.0)); lathe([(.10, 0), (.16, 0)], "iron", 0x2b2f31, 14, (x, y, z + 1.0))
    for a in range(3):
        cyl((x + .07*math.cos(a*2.1), y + .07*math.sin(a*2.1), z + .9), (x + .10*math.cos(a*2.1), y + .10*math.sin(a*2.1), z + 1.02), .006, "iron", 0x2b2f31, seg=5)
    lathe([(.20, -.10), (.13, .05), (.08, .12)], "satin", 0x59635e, 14, (x, y, z))


def shell():
    with zone("hangar"):
        wall(L, [DOOR], RIDGE - H)
        with at(L, 0, 0, 90):
            wall(W, list(SOUTH))
            for w in SOUTH:
                window(*w, nx=2, nz=3, T=T, shut=False, col=CREAM, room="works")
        with at(L, W, 0, 180):
            wall(L, [BACK], RIDGE - H)
            window(*BACK, nx=2, nz=2, T=T, shut=False, col=CREAM, room="works")
        with at(0, W, 0, -90):
            wall(W, [])
        for x in (0, L):
            for y in (0, W):
                box((x + (-.022 if x == 0 else .022), y + (.065 if y == 0 else -.065), H/2 - .14), (.046, .17, H + .30), "paint", CREAM)
                box((x + (.065 if x == 0 else -.065), y + (-.022 if y == 0 else .022), H/2 - .14), (.17, .046, H + .30), "paint", CREAM)
        front()
        roof()
        for x in (.03, L - .03):
            box((x, W/2, -.36), (.14, W + .02, .46), "stone", 0xc9bda8, .01)
        box((L/2, W - .03, -.36), (L, .14, .46), "stone", 0xc9bda8, .01)
        for a, b in ((0, DOOR[0]), (DOOR[1], L)):
            box(((a + b)/2, .03, -.36), (b - a, .14, .46), "stone", 0xc9bda8, .01)
        for x in (.0, L):
            box((x + (.07 if x == 0 else -.07), W/2, H + .06), (T, W - .02, .16), "wood", (.62, .46, .32))
    with zone("works"):
        add("boards", [(T, 0, 0), (L-T, 0, 0), (L-T, W-T, 0), (T, W-T, 0)], [(0, 1, 2, 3)], (.86, .84, .80), grain=(0, 1, 0), smooth=0)
        top = RIDGE + .015
        for x0, x1 in ((0, L/2), (L, L/2)):
            q = [(x0, T, H + .015), (x1, T, top), (x1, W-T, top), (x0, W-T, H + .015)]
            p = np.array(q)
            s, m = np.linalg.norm(p[1] - p[0])/MATS["lining"]["tile"], (W - 2*T)/MATS["lining"]["tile"]
            u = np.array([(0, 0), (0, s), (m, s), (m, 0)])
            add("lining", q, [(0, 1, 2, 3) if x0 else (3, 2, 1, 0)], (.86, .80, .74), uv=[u if x0 else u[::-1]], smooth=0)
        for y in TIES:                                       # tie beams, king posts, struts, knees
            beam((.02, y, H - .02), (L - .02, y, H - .02), .15, .22, "timber", WD, bev=.014)
            beam((L/2, y, H + .06), (L/2, y, RIDGE - .16), .12, .12, "timber", WD, up=(0, 1, 0), bev=.010)
            for s in (-1, 1):
                beam((L/2 + s*.05, y, H + .34), (L/2 + s*1.40, y, H + PITCH*(L/2 - 1.40) - .11), .08, .11, "timber", WD, up=(0, 1, 0))
                beam((L/2 + s*(L/2 - T - .05), y, H - .62), (L/2 + s*(L/2 - .74), y, H - .10), .08, .10, "timber", WD, up=(0, 1, 0))
                box((L/2 + s*(L/2 - T - .05), y, H/2), (.10, .13, H), "timber", WD, .010, grain=(0, 0, 1))
        for y in np.arange(.22, W - .1, .78):
            for s in (-1, 1):
                beam((L/2 + s*(L/2 - .05), y, H - .04), (L/2, y, RIDGE - .075), .065, .13, "timber", WD, up=(-s*PITCH, 0, 1))
        beam((L/2, T, RIDGE - .15), (L/2, W - T, RIDGE - .15), .09, .19, "timber", WD)
        for x, s in ((T, 1), (L - T, -1)):
            beam((x + s*.045, T, H - .035), (x + s*.045, W - T, H - .035), .09, .11, "timber", WD)
            box((x + s*.012, W/2, .075), (.024, W - 2*T, .15), "timber", WD, .006, grain=(0, 1, 0))
        box((L/2, W - T - .012, .075), (L - 2*T, .024, .15), "timber", WD, .006, grain=(1, 0, 0))
        for a, b in ((T, DOOR[0] - .12), (DOOR[1] + .12, L - T)):
            box(((a + b)/2, T + .012, .075), (b - a, .024, .15), "timber", WD, .006, grain=(1, 0, 0))
        for x in (T + .05, L - T - .05):
            for y in (T + .05, W - T - .05):
                box((x, y, H/2), (.10, .10, H), "timber", WD, .010)


TIES = (1.70, 4.20, 6.70)


# ---------------------------------------------------------------- the room
def enamel(x, y, z, watts=1.0, col=GREEN):
    """A workshop lamp under its enamelled shade, on a cord from the beam or the roof."""
    top = H - .13 if any(abs(y - t) < .1 for t in TIES) else H + PITCH*min(x, L - x) - .06
    cyl((x, y, z + .20), (x, y, top), .0045, "matt", 0x17191b, seg=6)
    lathe([(.20, 0), (.204, .006), (.196, .016), (.150, .050), (.075, .105), (.045, .135), (.040, .19), (.022, .215), (0, .22)], "gel", col, 28, (x, y, z))
    lathe([(0, .14), (.040, .128), (.070, .096), (.145, .046), (.192, .010), (.199, .001)], "satin", 0xfbf5e6, 28, (x, y, z))
    with zone("glow"):
        lathe([(0, 0), (.024, .006), (.036, .030), (.032, .056), (.018, .084), (.015, .10), (0, .10)], "glow", 0xffc27c, 14, (x, y, z + .018))
    LIGHTS.append(("spot", world((x, y, z + .02)), 120*watts, (1, .79, .55), .04)); LIGHTS.append(("point", world((x, y, z + .38)), 40*watts, (1, .80, .58), .12))


def trestles():
    """Two trestles with padded tops; the game puts the player's hull on them, keel up."""
    x, y, _ = HULL
    for q in (-1.18, 1.12):
        with at(x, y + q, 0):
            for sx in (-.48, .48):
                for sy in (-.24, .24):
                    beam((sx*1.04, sy, 0), (sx*.94, sy*.16, .82), .05, .08, "timber", (2.2, 1.7, 1.2))
                beam((sx, -.15, .30), (sx, .15, .30), .03, .07, "timber", (2.2, 1.7, 1.2))
                beam((sx*.97, -.09, .58), (sx*.97, .09, .58), .03, .06, "timber", (2.2, 1.7, 1.2))
            beam((-.46, -.03, .34), (.44, -.03, .72), .022, .07, "timber", (2.2, 1.7, 1.2), up=(0, 1, 0))
            box((0, 0, .855), (1.34, .10, .11), "timber", (2.2, 1.7, 1.2), .012)
            box((0, 0, .925), (1.20, .115, .040), "canvas", 0x24506b, .016)
            for sx in (-.45, .45):
                box((sx, 0, .926), (.05, .122, .046), "canvas", 0x1a2a34, .012)
    PL["hangar_hull"] = world(HULL)
    with zone("proxy"), at(x, y, HULL[2], -90, R("X", 180)):
        boats.ilca(ratio=.5)
    # a cloth on the floor under it, with old drips of paint
    box((x + .02, y - .1, .004), (1.9, 4.5, .008), "canvas", 0xb9ab8c, .002, R("Z", 2))
    q = np.random.default_rng(4)
    for i in range(46):
        r = q.uniform(.008, .034)
        c = (0xe9e4d4, 0x2f5a78, 0xa32a1e, 0xe0a81c, 0xdfe4e2, 0x2f5a48)[int(q.integers(6))]
        a, b = q.uniform(-.85, .85), q.uniform(-2.1, 2.0)
        lathe([(r, 0), (r*.8, .0012), (0, .0014)], "gel", c, 8, (x + a, y + b, .0085))


BX = L - T                                                   # the bench stands against the south wall
BY = (2.45, 6.75)
BH = .91


def bench():
    y0, y1 = BY
    d, cy, l = .74, (y0 + y1)/2, y1 - y0
    for i in range(4):
        g = rng.uniform(.88, 1.1)
        box((BX - d + d*(i + .5)/4, cy, BH - .035), (d/4 - .003, l, .07), "oak", tuple(np.array([.92, .80, .64])*g), .006, grain=(0, 1, 0))
    for y in (y0 + .07, cy, y1 - .07):
        for x in (BX - d + .08, BX - .07):
            box((x, y, (BH - .07)/2), (.11, .11, BH - .07), "timber", (2.1, 1.6, 1.1), .008)
        box((BX - d/2, y, BH - .13), (d - .1, .07, .11), "timber", (2.1, 1.6, 1.1), .006)
        box((BX - d/2, y, .20), (d - .1, .06, .09), "timber", (2.1, 1.6, 1.1), .006)
    box((BX - d + .045, cy, BH - .135), (.045, l - .1, .13), "timber", (2.1, 1.6, 1.1), .006)
    box((BX - d/2, cy, .255), (d - .10, l - .06, .025), "oak", (.70, .60, .48), .004, grain=(0, 1, 0))
    box((BX - .012, cy, BH + .10), (.022, l, .20), "oak", (.74, .62, .48), .004, grain=(0, 1, 0))
    # below: boxes, tins, a toolbox, a crate of rope, wood
    put("cardboard_box_01", 900, BX - .36, y0 + .48, .27, 96, .92)
    put("metal_toolbox", 1500, BX - .42, y0 + 1.12, .27, 82, 1.05)
    put("wooden_crate_01", 900, BX - .37, y1 - 1.55, .27, 3, .72)
    for i in range(4):
        with at(BX - .50 + .15*(i % 2), y1 - .62 + i*.16, .27):
            lathe([(.075, 0), (.078, .004), (.078, .185), (.070, .195), (.066, .188), (0, .188)], ("steel", "satin")[i % 2], (0xb8bcbc, 0x7a2418, 0xb8bcbc, 0x24506b)[i], 18)
            tube([(-.076, 0, .15), (-.05, 0, .23), (.05, 0, .23), (.076, 0, .15)], .0022, "steel", 0xaab0b0, 4)
    for i in range(7):                                       # offcuts on the floor under it
        box((BX - .60 + .07*(i % 4), cy + .1, .02 + .03*(i//4)), (.055, 1.5 - .16*i, .028), "timber", (2.4, 1.9, 1.35), .003, R("Z", (i*37) % 5 - 2), (0, 1, 0))
    # the vice at the near corner, on a block of its own
    put("bench_vice_01", 1700, BX - d + .20, y0 + .34, BH + .19, 178, .155)
    # tools that somebody has just put down
    put("hand_plane_no4", 1500, BX - .24, y0 + .82, BH, 64, .95)
    put("screwdrivers_02", 700, BX - .17, y0 + 1.22, BH + .014, 12, 1)
    put("garden_gloves_01", 1000, BX - .54, y0 + .98, BH, 150, .95)
    put("small_oil_can_01", 1300, BX - .15, y1 - .78, BH, 200, 1)
    put("oil_tin", 700, BX - .14, y1 - .50, BH, 14, 1)
    put("industrial_pipe_lamp", 1600, BX - .22, y1 - .22, BH, 205, 1.05, swap={"p.industrial_pipe_lamp_glass": ("glow", 0xffb866, "glow")})
    LIGHTS.append(("point", world((BX - .30, y1 - .32, BH + .22)), 7, (1, .74, .44), .04))
    box((BX - .17, y1 - 1.06, BH + .055), (.16, .24, .11), "oak", (.86, .74, .58), .005)      # a box of brushes
    box((BX - .17, y1 - 1.06, BH + .106), (.136, .216, .01), "matt", 0x241a12, .001)
    for i in range(7):
        a = (i*.61) % 1 - .5
        p = Vector((BX - .17 + a*.10, y1 - 1.15 + i*.030, BH + .10))
        e = p + Vector((a*.10, (i % 3 - 1)*.03, .15 + .02*(i % 3)))
        cyl(p, e, .0055, "varnish", (0xffd8ae, 0xc23a2a, 0x3a6a8a)[i % 3], seg=7)
        cyl(e, e + (e - p)*.14, .010, "steel", 0xc4c8c8, seg=8)
        cyl(e + (e - p)*.14, e + (e - p)*.46, .010, "matt", 0x3a2a1c, .006, seg=8)
    # the padded cradle for the foils
    y = cy - .02
    box((BX - .43, y, BH + .012), (.50, 1.56, .024), "canvas", 0x2f5a78, .010)
    for q in (-.52, 0, .50):
        box((BX - .43, y + q, BH + .040), (.50, .075, .036), "canvas", 0x274a63, .016)
    PL["hangar_foils"] = world((BX - .43, y, BH + .060))
    with zone("proxy"):
        box((BX - .43, y - .24, BH + .080), (.31, .98, .030), "gel", 0xf0efe8, .010)
        box((BX - .43, y + .50, BH + .080), (.27, .42, .026), "gel", 0xf0efe8, .010)
    # over the bench, between and beside the windows
    with at(BX, 0, 0, -90):                                  # x runs along the wall toward the front: x = -y
        rack = lambda a, b, z: (box((-(a + b)/2, -.016, z), (b - a, .032, .085), "timber", WD, .005, grain=(1, 0, 0)))
        rack(1.02, 2.72, 1.92)
        for i, y in enumerate((1.16, 1.46, 1.78, 2.06, 2.30, 2.54)):
            cyl((-y, -.03, 1.925), (-y, -.085, 1.94), .006, "iron", TAR, seg=6)
        put("handsaw_wood", 900, -1.22, -.055, 1.90, 0, 1.0, R("X", 90) @ R("Y", 90))
        put("rusted_hacksaw", 800, -1.62, -.06, 1.80, 0, .95, R("Y", 84))
        put("vintage_hand_drill", 1500, -1.95, -.10, 1.72, 90, .92)
        put("cross_pein_hammer", 600, -2.20, -.07, 1.74, 90, 1.15)
        for i, (x, l_) in enumerate(((-2.44, .26), (-2.54, .22), (-2.63, .18))):      # spanners
            box((x, -.045, 1.90 - l_/2), (.020, .006, l_), "steel", 0x9aa0a0, .002)
            for s in (0, 1):
                ring((x, -.045, 1.905 - l_*s), .017, .006, "steel", 0x9aa0a0, R("X", 90), 10)
        sheet_of("plan", .30, -2.20, 2.42, 1.5)
        sheet_of("bill", .34, -6.38, 1.76, -1); sheet_of("pin", .20, -6.72, 1.62, 2); sheet_of("chart", .52, -1.45, 2.36, .6)
    put("old_drill_press", 2600, BX - .36, y1 + .52, .0 + .62, 160, 1.02)
    box((BX - .36, y1 + .50, .31), (.62, .62, .62), "timber", (2.0, 1.5, 1.05), .010)


SY_ = (2.35, 5.55)                                           # the shelves on the north wall
SZ = (.42, .92, 1.36, 1.80)


def shelves():
    """Along the north wall, in the evening sun: what the player has for the care of the boat, between the club's old tins."""
    y0, y1 = SY_
    d, l = .38, y1 - y0
    with at(T + .105, y0, 0, 90):                            # clear of the posts. x runs along the wall into the house, -y into the room
        n = 3
        for i in range(n + 1):
            x = l*i/n
            box((min(l - .02, max(.02, x)), -d/2, 1.10), (.036, d, 2.20), "timber", (2.2, 1.65, 1.12), .006, grain=(0, 0, 1))
        for z in SZ:
            box((l/2, -d/2, z), (l, d - .01, .030), "timber", (2.25, 1.7, 1.18), .005, grain=(1, 0, 0))
        box((l/2, -d/2 - .01, 2.215), (l + .08, d + .05, .040), "timber", (2.2, 1.65, 1.12), .008, grain=(1, 0, 0))
        box((l/2, -.006, 1.10), (l, .012, 2.2), "timber", (1.5, 1.1, .78), .001, grain=(1, 0, 0))
        box((l/2, -d + .012, .11), (l, .02, .20), "timber", (1.9, 1.4, .95), .004, grain=(1, 0, 0))
        X = lambda bay, t: l/n*(bay + t)
        # the club's own: top shelf, lowest shelf, on top
        for i in range(9):
            shop.tin((i*3 + 1) % 8, (X(0, .10 + .098*i), -.20 - .03*(i % 2), SZ[3] + .015), 1.15, 8*(i % 3) - 8)
        for i in range(5):
            c = (0x8a9a94, 0xd8c8a4, 0x7a2418, 0x2a4560, 0xa57f3c)[i]
            h = (.20, .15, .24, .17, .21)[i]
            box((X(1, .14 + .175*i), -.19, SZ[3] + .015 + h/2), (.155, .21, h), "matt", c, .004)
            box((X(1, .14 + .175*i), -.296, SZ[3] + .015 + h*.55), (.10, .001, h*.32), "matt", 0xf1e8cf, .0002)
        for i in range(8):                                   # jars of screws
            with at(X(2, .09 + .117*i), -.17 - .07*(i % 2), SZ[3] + .015):
                lathe([(0, 0), (.040, 0), (.043, .006), (.043, .088), (.034, .100)], "gel", 0x9fb6b2, 14)
                lathe([(.036, 0), (.036, .018), (0, .020)], ("brass", "satin")[i % 2], (0xd9a94c, 0x7a2418)[i % 2], 14, (0, 0, .098))
                lathe([(.036, .002), (.036, .045 + .02*(i % 3)), (0, .055 + .02*(i % 3))], "matt", (0x8a7a5a, 0x6a6e70)[i % 2], 12)
        for i in range(5):
            drum((X(0, .16 + .17*i), -.19, SZ[0] - .30 + .13 + .02), .100, .13, shop.ROPES[(i*5 + 1) % 12], "z", .82, .0040)
        for i in range(3):
            put("wooden_crate_01", 700, X(1, .20 + .30*i), -.19, .06, 90 + 3*i, .50) if i < 2 else put("cardboard_box_01", 700, X(1, .80), -.19, .02, 4, .70)
        put("metal_jerrycan", 1500, X(2, .22), -.20, .02, 12, .72); put("plastic_bottle_gallon", 1200, X(2, .52), -.20, .02, -20, 1.1); put("plastic_bottle_gallon", 1200, X(2, .76), -.18, .02, 24, 1.1)
        for i in range(4):
            coil((X(0, .20 + .34*(i % 3)) if i < 3 else X(1, .5), -.20, 2.24), .13, 5, .009, (None, 0x2f5d73, 0xd9a514, 0xb8241c)[i], True, "rope", seed=i + 3)
        put("vintage_oil_lamp", 1300, X(2, .5), -.19, 2.235, 50)
        for i in range(4):                                   # folded sailcloth, a basket of corks, tins, a tray with rollers
            for j in range(4 - i % 2):
                box((X(0, .20 + .30*i if i < 3 else .5), -.19, SZ[0] + .034 + .036*j), (.26, .24, .034), "canvas", ((0xe4ddc8, 0xb9ab8c, 0x24506b, 0xa8552f)[(i + j) % 4]), .012) if i < 3 else None
        put("wicker_basket_01", 1300, X(1, .26), -.19, SZ[0] + .016, 90, .74)
        for i in range(9):
            lathe([(.02, 0), (.034, .004), (.038, .025), (.034, .046), (.02, .050)], "matt", 0xc49a6a, 10, (X(1, .26) + .07*math.cos(i*2.4)*(.4 + .07*i), -.19 + .06*math.sin(i*2.4)*(.4 + .07*i), SZ[0] + .11 + .004*i), R("X", 40*i) @ R("Y", 30*i))
        box((X(1, .72), -.19, SZ[0] + .030), (.34, .26, .03), "satin", 0x3a3f42, .010); box((X(1, .72), -.19, SZ[0] + .040), (.30, .22, .02), "gel", 0xa32a1e, .006)
        cyl((X(1, .62), -.22, SZ[0] + .075), (X(1, .80), -.22, SZ[0] + .075), .026, "matt", 0xe9e0cc, seg=14)
        tube([(X(1, .80), -.22, SZ[0] + .075), (X(1, .84), -.22, SZ[0] + .075), (X(1, .84), -.27, SZ[0] + .080), (X(1, .72), -.30, SZ[0] + .09)], .004, "steel", 0xb8bcbc, 6); cyl((X(1, .72), -.30, SZ[0] + .09), (X(1, .72), -.40, SZ[0] + .10), .013, "varnish", 0xc23a2a, seg=9)
        for i in range(4):
            with at(X(2, .16 + .22*i), -.18 - .02*(i % 2), SZ[0] + .015):
                lathe([(0, 0), (.068, 0), (.070, .003), (.070, .150), (.064, .158), (.061, .150), (0, .150)], ("steel", "satin")[i % 2], (0xb8bcbc, 0x2f5a48, 0xb8bcbc, 0xc9a24a)[i], 18)
                tube([(-.070, 0, .12), (-.045, .02, .185), (.045, .02, .185), (.070, 0, .12)], .002, "steel", 0xaab0b0, 4)
        stock(X)
        PL["hangar_shelf"] = world((l/2, -d, 1.34))


def one(name, n=1):
    return zone(f"c_{name}_{n}")


def bottle(rx, ry, h, col, cap, label, e=.62, neck=.022):
    """A bottle with flat sides, its label in front."""
    z = [0, .006, .02, h*.66, h*.74, h*.80, h*.82]
    r = [.90, .98, 1, 1, .86, .45, neck/rx]
    P = [oval((0, 0, a), rx*b, ry*max(b, neck/ry if b < .5 else 0), 20, e) for a, b in zip(z, r)]
    skin(P, "gel", col, 60)
    lathe([(neck, 0), (neck, h*.03), (neck*1.25, h*.03), (neck*1.25, h*.13), (neck*.9, h*.15), (0, h*.155)], "satin", cap, 16, (0, 0, h*.81))
    w = rx*.74
    art(label, [(-w, -ry - .0012, h*.10), (w, -ry - .0012, h*.10), (w, -ry - .0012, h*.62), (-w, -ry - .0012, h*.62)])


THINGS = {}                                                  # name: how it is made, standing on z = 0 and looking along -y


def thing(f):
    THINGS[f.__name__[2:]] = f
    return f


@thing
def t_soap():
    bottle(.062, .040, .25, 0x7fc4c0, 0xf0efe8, "soap")


@thing
def t_polish():
    bottle(.045, .032, .20, 0x1c3f77, 0xe0b04a, "polish", .8, .016)


@thing
def t_wax():
    lathe([(.058, 0), (.062, .003), (.062, .026), (.064, .028), (.064, .042), (.061, .045)], "gel", 0x2f5a46, 28)
    n = 28
    V = [(0, 0, .0455)] + [(.061*math.cos(w), .061*math.sin(w), .045) for w in np.linspace(0, 2*math.pi, n, endpoint=False)]
    add("works_art", V, [(0, k + 1, (k + 1) % n + 1) for k in range(n)], uv=[[uv("wax", .5 + .49*p[0]/.061, .5 + .49*p[1]/.061) for p in (V[0], V[k + 1], V[(k + 1) % n + 1])] for k in range(n)], smooth=60)


@thing
def t_epoxy():
    for x, r, h, l, c in ((-.045, .036, .165, "epoxya", 0xd9cfae), (.040, .029, .130, "epoxyb", 0xc9a86a)):
        with at(x, .0, 0):
            lathe([(0, 0), (r*.94, 0), (r, .005), (r, h*.80), (r*.85, h*.88), (r*.42, h*.94), (r*.42, h)], "gel", c, 20)
            lathe([(r*.52, 0), (r*.52, h*.16), (r*.40, h*.18), (0, h*.18)], "satin", 0x24282b, 14, (0, 0, h*.97))
            around(l, r + .0012, h*.12, h*.76)
    cyl((.085, -.02, .009), (.085, .08, .009), .008, "gel", 0xdfe6e6, seg=10); cyl((.085, .08, .009), (.085, .125, .009), .003, "satin", 0xc8cccc, seg=6); cyl((.085, .122, .009), (.085, .126, .009), .010, "satin", 0xc8cccc, seg=10); cyl((.085, -.045, .009), (.085, -.02, .009), .0022, "satin", 0xc8cccc, seg=6)


@thing
def t_gelcoat():
    r, h = .052, .115
    lathe([(0, 0), (r, 0), (r + .001, .003), (r + .001, h - .004), (r - .002, h), (r - .006, h - .004), (r - .007, h - .006), (0, h - .006)], "steel", 0xc4c8c8, 24)
    around("gelcoat", r + .0022, .008, h - .012)
    tube([(r, 0, h*.78), (r*.75, -.02, h + .045), (-r*.75, -.02, h + .045), (-r, 0, h*.78)], .0018, "steel", 0xaab0b0, 5)
    with at(.080, -.010, 0):
        lathe([(0, 0), (.015, 0), (.016, .003), (.016, .045), (.007, .054), (.007, .060)], "gel", 0xf0efe8, 14)
        lathe([(.010, 0), (.009, .018), (.004, .030), (0, .031)], "satin", 0xb8241c, 12, (0, 0, .057))


@thing
def t_spray():
    lathe([(0, 0), (.030, 0), (.032, .003), (.032, .158), (.030, .165), (.022, .176), (.013, .181), (.013, .186)], "steel", 0xc4c8c8, 22)
    around("spray", .0333, .006, .150, 3.0, 18)
    lathe([(.0125, 0), (.0125, .016), (.009, .020), (0, .021)], "satin", 0xe0a81c, 14, (0, 0, .184))
    cyl((0, -.0118, .195), (0, -.0145, .195), .0024, "matt", 0x14181a, seg=6)


@thing
def t_paper():
    for i, (c, a, z) in enumerate((((1.0, 1.0, 1.0), 0, 0), ((.55, .30, .24), 7, .0045), ((.42, .44, .48), -6, .009))):
        with at(0, .02, z, a):
            box((0, 0, .002), (.23, .14, .004), "matt", 0xd9c9a4, .0005)
            add("works_art", [(-.115, -.07, .0043), (.115, -.07, .0043), (.115, .07, .0043), (-.115, .07, .0043)], [(0, 1, 2, 3)], c, uv=[np.array([uv("paper", *q) for q in ((0, 0), (1, 0), (1, 1), (0, 1))])], smooth=0)
    with at(.055, -.045, .0135, 24):                         # one is rolled up
        P = [[(x, (.010 + .0010*k/6)*math.cos(k*.9), .012 + (.010 + .0010*k/6)*math.sin(k*.9)) for k in range(12)] for x in (-.07, .07)]
        sheet(P, "matt", 0x8a4a2a, smooth=60); sheet(P, "matt", 0xcdb892, smooth=60, flip=True)


@thing
def t_rope():
    for x, y, z, c, r in ((-.062, .015, 0, 0xb8241c, .066), (.066, -.01, 0, 0x2f5d73, .064), (0, .01, .021, 0xe9e4d4, .062)):
        coil((x, y, z + .004), r, 6, .0040, c, True, "rope", seed=int(x*100) + 9)
        for a in (.6, 3.7):                                  # tied with twine
            with at(x + r*.72*math.cos(a), y + r*.72*math.sin(a), z + .007, math.degrees(a)):
                ring((0, 0, 0), .016, .0016, "matt", 0x5a4630, R("X", 90), 8)


@thing
def t_brush():
    out = [(.115*math.cos(w)*(1 if math.cos(w) > 0 else 1), .034*math.sin(w)) for w in np.linspace(0, 2*math.pi, 22, endpoint=False)]
    prism(out, .040, .062, "varnish", 0xffd8ae, smooth=50)
    q = np.random.default_rng(3)
    for i in range(13):
        for j in range(4):
            x, y = -.098 + .0163*i, -.021 + .014*j
            if (x/.108)**2 + (y/.030)**2 < 1:
                cyl((x, y, .041), (x + q.normal(0, .002), y*1.18 + q.normal(0, .001), .001), .0052, "matt", 0xe6d8b2, .0066, seg=5)
    tube([(-.05, 0, .062), (-.03, 0, .088), (.03, 0, .088), (.05, 0, .062)], .0045, "canvas", 0x2a4560, 6)


@thing
def t_block():
    box((0, 0, .013), (.26, .072, .026), "oak", (.95, .84, .66), .003, grain=(1, 0, 0))
    box((0, 0, .001), (.262, .074, .003), "matt", 0x8a5a34, .001)
    for x in (-.085, .085):
        lathe([(.012, 0), (.010, .020), (.019, .034), (.019, .046), (.010, .055), (0, .057)], "varnish", 0xffd8ae, 14, (x, 0, .026))


@thing
def t_machine():
    lathe([(0, 0), (.082, 0), (.088, .008), (.088, .022), (.078, .032), (.03, .036)], "canvas", 0xf2ead6, 26)
    lathe([(.040, 0), (.040, .012), (.022, .020), (.022, .05)], "satin", 0x24282b, 20, (0, 0, .034))
    a = Vector((0, 0, .098))
    P = [oval((0, 0, 0), r, r*.96, 16) for r in (.020, .038, .044, .044, .040, .036, .040, .034, .012)]
    y = (-.045, -.040, -.015, .04, .07, .12, .20, .255, .262)
    skin([np.c_[p[:, 0], np.full(16, q), a.z + p[:, 1]] for p, q in zip(P, y)], "steel", 0xaeb6b4, 50)
    cyl((0, 0, .078), (0, 0, .10), .030, "steel", 0xaeb6b4, seg=16)
    tube([(.040, -.010, .10), (.075, -.018, .112), (.125, -.022, .114)], [.013, .015, .017], "satin", 0x24282b, 10)
    for k in range(6):
        box((0, .045 + .011*k, .1435), (.040, .005, .004), "matt", 0x14181a, .0005)
    tube([(0, .26, .098), (.01, .31, .06), (.05, .34, .012), (.13, .30, .007), (.16, .20, .007), (.10, .14, .007), (.13, .06, .007)], .0045, "satin", 0x1a1d1f, 6)


@thing
def t_bucket():
    lathe([(0, .012), (.098, .012), (.100, 0), (.104, .003), (.138, .245), (.143, .250), (.143, .258), (.134, .254), (.101, .030), (0, .028)], "steel", 0xb4bcbc, 28)
    lathe([(.131, .218), (0, .218)], "gel", 0x9fc0c4, 24)
    tube([(-.140, 0, .235), (-.135, -.05, .31), (0, -.075, .365), (.135, -.05, .31), (.140, 0, .235)], .0036, "steel", 0x9aa4a4, 6)
    cyl((-.045, -.0745, .364), (.045, -.0745, .364), .010, "varnish", 0xffd8ae, seg=10)
    with at(.02, .03, .235, 24, R("X", 14)):                 # the sponge floats in it
        box((0, 0, 0), (.145, .092, .046), "matt", 0xe9b93a, .014)
        box((0, 0, .025), (.143, .090, .010), "matt", 0x3f7a4a, .003)
    P = [[(.128*math.cos(a) + .015*t*math.cos(a), .128*math.sin(a) + .015*t*math.sin(a), .262 - .13*t*t + .004*math.sin(a*14)) for a in np.linspace(3.5, 4.4, 9)] for t in np.linspace(-.3, 1, 6)]
    sheet(P, "canvas", 0xd8dfe2, smooth=70); sheet(P, "canvas", 0xd8dfe2, smooth=70, flip=True)


def stock(X):
    """Every thing at its place on the two middle shelves; three of each kind that gets used up."""
    z1, z2 = SZ[1] + .015, SZ[2] + .015
    rows = dict(soap=(0, .20, z2, .175, 3), polish=(0, .72, z2, .115, 3), spray=(1, .16, z2, .095, 3), epoxy=(1, .56, z2, .245, 2), gelcoat=(2, .15, z2, .20, 3), wax=(2, .80, z2, 0, 3),
                paper=(0, .30, z1, 0, 3), brush=(0, .76, z1, 0, 1), block=(1, .24, z1, 0, 1), machine=(1, .72, z1, 0, 1), rope=(2, .20, z1, .235, 3))
    for n, (bay, t, z, step, k) in rows.items():
        for i in range(k):
            x = X(bay, t) + step*(i - (k - 1)/2 if step else 0)
            dz = (.050 if n == "wax" else .024)*i if not step else 0
            with one(n, i + 1), at(x, -.21 + .02*(i % 2) - (.04 if n == "machine" else 0), z + dz, (6, -9, 4)[i] if step else (0, 14, -10)[i] + (62 if n == "machine" else 0)):
                THINGS[n]()
                PL[f"care_{n}"] = world((0, -.06, .06)) if i == 0 else PL[f"care_{n}"]


def corner():
    """Left of the doors: water. The tap, the hose, the bucket with the sponge."""
    with at(0, T, 0, 180):                                   # x runs toward the north corner: x = -local x
        with one("hose"):
            put("garden_hose_wall_mounted_01", 2600, -1.15, -.01, 1.45, 0, 1.0)
        cyl((-1.62, -.03, 0), (-1.62, -.03, .98), .011, "steel", 0xa8aeae, seg=8)
        with at(-1.62, -.03, .98):
            cyl((0, 0, 0), (0, -.10, 0), .013, "brass", 0xd9a94c, seg=10)
            tube([(0, -.10, 0), (0, -.135, -.008), (0, -.140, -.045)], .012, "brass", 0xd9a94c, 9)
            cyl((0, -.07, 0), (0, -.07, .045), .007, "brass", 0xd9a94c, seg=8)
            lathe([(.026, 0), (.028, .006), (0, .008)], "gel", 0xb0261a, 12, (0, -.07, .045))
        for i, (x, c) in enumerate(((-.50, 0xd9a514), (-.80, 0x24506b))):      # oilskins on pegs
            cyl((x, 0, 1.92), (x, -.10, 1.95), .010, "timber", WD, seg=8)
            P = [oval((x + .01*math.sin(z*7), -.075, 1.90 - z), rx, ry, 14) for z, rx, ry in ((0, .03, .03), (.05, .10, .05), (.12, .17, .06), (.4, .19, .065), (.75, .21, .07), (1.0, .225, .065))]
            skin(P, "canvas", c, 70)
            for s in (-1, 1):
                tube([(x + s*.13, -.07, 1.80), (x + s*.21, -.08, 1.55), (x + s*.22, -.09, 1.22)], [.055, .050, .042], "canvas", tuple(np.array(lin(c))*.9), 9)
        box((-1.0, -.012, 1.94), (1.5, .024, .10), "timber", WD, .006, grain=(1, 0, 0))
        put("rubber_boots", 3000, -.62, -.24, 0, 176, .62, parts=("rubber_boots",))
        # by the south corner: boom, spars, paddles upright
        for i, (x, l_, r, m, c) in enumerate(((-6.15, 2.55, .026, "satin", 0x1c1f22), (-6.32, 2.70, .032, "steel", 0xc4c8ca), (-6.52, 2.50, .030, "varnish", 0xffd8ae))):
            cyl((x, -.34 + .03*i, .01), (x - .03, -.05, l_), r, m, c, seg=12)
        boats.oar((-6.75, -.36, .03), (-6.78, -.06, 2.45), 0xffd8ae); boats.oar((-6.94, -.34, .03), (-6.95, -.06, 2.42), 0xffd8ae)
        box((-6.55, -.035, 1.85), (1.15, .07, .06), "timber", WD, .006, grain=(1, 0, 0))
    with one("bucket"), at(T + .42, 1.72, 0, 60):
        t_bucket()
    PL["care_bucket"], PL["care_hose"] = world((T + .42, 1.72, .2)), world((1.15, T + .15, 1.45))


def back():
    """The back wall: a slate with the state of the boat, the logbook in front of it, the board for the rigging, the stove."""
    with at(0, W - T, 0):
        # slate in a wooden frame
        cx, z0, z1, w = L/2 - .28, 1.50, 2.56, 1.74
        box((cx, -.012, (z0 + z1)/2), (w + .02, .020, z1 - z0 + .02), "matt", 0x1f2624, .002)
        for z in (z0 - .03, z1 + .03):
            box((cx, -.022, z), (w + .14, .042, .07), "timber", (2.3, 1.7, 1.15), .008, grain=(1, 0, 0))
        for s in (-1, 1):
            box((cx + s*(w/2 + .035), -.024, (z0 + z1)/2), (.07, .042, z1 - z0 + .13), "timber", (2.3, 1.7, 1.15), .008, grain=(0, 0, 1))
        box((cx, -.055, z0 - .055), (w*.7, .07, .016), "timber", (2.3, 1.7, 1.15), .004, grain=(1, 0, 0))
        for i, c in enumerate((0xf4f1e6, 0xe9c9a0, 0x9fc0d0)):
            cyl((cx - .2 + .14*i, -.06, z0 - .041), (cx - .13 + .14*i, -.057, z0 - .041), .006, "matt", c, seg=7)
        box((cx + .42, -.055, z0 - .030), (.13, .045, .035), "canvas", 0x8a8478, .006)
        plate("Board_care", [(cx - w/2, -.0235, z0), (cx + w/2, -.0235, z0), (cx + w/2, -.0235, z1), (cx - w/2, -.0235, z1)])
        PL["hangar_slate"] = world((cx, 0, (z0 + z1)/2))
        # the board for the rigging: the game puts blocks and lines on it
        rx, rz = L - T - 1.10, 1.46
        for i in range(9):
            box((rx - .76 + 1.52*(i + .5)/9, -.024, rz), (1.52/9 - .003, .026, 1.16), "oak", tuple(np.array([.98, .87, .70])*rng.uniform(.9, 1.08)), .003, grain=(0, 0, 1))
        for s in (-1, 1):
            box((rx, -.030, rz + s*.60), (1.62, .044, .07), "timber", (2.2, 1.65, 1.12), .008, grain=(1, 0, 0))
            box((rx + s*.785, -.032, rz), (.06, .044, 1.29), "timber", (2.2, 1.65, 1.12), .008, grain=(0, 0, 1))
        PL["hangar_rig"] = world((rx, -.037, rz))
        sheet_of("knots", .40, rx - .42, 2.45, 1.0); sheet_of("lines", .74, rx + .30, 2.46, -.7)
        # stove
        put("barrel_stove", 3000, 1.05, -.62, .10, 180, .98)
        cyl((1.05, -.62, .92), (1.05, -.62, H + .60), .070, "iron", 0x2b2f31, seg=16)
        for z in (1.2, 1.9, 2.6):
            cyl((1.05, -.62, z), (1.05, -.62, z + .03), .076, "iron", 0x23272a, seg=16)
        box((1.05, -.60, .04), (1.1, 1.05, .08), "stone", 0xb8b0a0, .008)
        box((1.05, -.008, .95), (1.15, .010, 1.6), "satin", 0x6f7472, .003)
        put("wooden_bucket_02", 1300, 1.98, -.42, 0, 10, .62)
        for i in range(6):                                   # firewood in it
            a = i*1.05
            cyl((1.98 + .07*math.cos(a), -.42 + .07*math.sin(a), .06), (1.98 + .10*math.cos(a), -.42 + .10*math.sin(a), .36 + .03*(i % 3)), .030, "timber", (1.9, 1.35, .9), seg=7)
        LIGHTS.append(("point", world((1.05, -1.15, .45)), 6, (1, .48, .16), .10))
        put("wooden_stool_02", 1600, 1.62, -1.38, 0, 34, 2.35)
        # broom and ladder
        put("wooden_broom", 1700, L - T - .26, -.30, .13, 262, 1.0, R("X", -7))
    lectern()


def lectern():
    """The logbook lies open on a sloping desk under the slate."""
    cx, y = L/2 - .28, W - T - .52
    tilt = R("X", 24)
    with at(cx, y, 0):
        lathe([(.20, 0), (.20, .03), (.15, .05), (.05, .075), (.042, .30), (.055, .33), (.038, .37), (.034, .80), (.05, .86), (.08, .90)], "varnish", 0xe8c8a0, 20)
        for k in range(4):
            box((.17*math.cos(k*math.pi/2 + .785), .17*math.sin(k*math.pi/2 + .785), .012), (.10, .05, .024), "varnish", 0xe8c8a0, .008, R("Z", 45 + 90*k))
        with at(0, -.01, .985, 0, tilt):
            box((0, 0, -.020), (.66, .46, .030), "varnish", 0xffd8ae, .008, grain=(1, 0, 0))
            box((0, -.225, .004), (.66, .022, .035), "varnish", 0xffd8ae, .006, grain=(1, 0, 0))
            # covers, a block of pages on each side, curved to the fold
            box((0, .012, .001), (.565, .375, .008), "canvas", 0x24405a, .003)
            for s in (-1, 1):
                P = lambda u: (s*u*.270, .0065 + .026*(1 - (1 - min(1, u*3.2))**2)*(1 - .45*u))
                Q = [[(P(u)[0], v, P(u)[1]) for v in (-.166, .190)] for u in np.linspace(0, 1, 11)]
                sheet(Q, "matt", 0xf3ead2, smooth=70, flip=s > 0)
                add("matt", [(P(u)[0], -.166, z) for u in np.linspace(0, 1, 11) for z in (.005, P(u)[1])], [((2*i, 2*i + 2, 2*i + 3, 2*i + 1) if s > 0 else (2*i + 1, 2*i + 3, 2*i + 2, 2*i)) for i in range(10)], 0xd9ccaa, smooth=0)
                e = P(1)
                add("matt", [(e[0], -.166, .005), (e[0], .190, .005), (e[0], .190, e[1]), (e[0], -.166, e[1])], [(0, 1, 2, 3) if s > 0 else (3, 2, 1, 0)], 0xd9ccaa, smooth=0)
                a, b = P(.30), P(.97)                        # what the game writes on lies just over the paper
                c = [(a[0], a[1] + .0022), (b[0], b[1] + .0035)]
                l_, r_ = (c if s > 0 else c[::-1])
                plate("Book_" + ("r" if s > 0 else "l"), [(l_[0], -.158, l_[1]), (r_[0], -.158, r_[1]), (r_[0], .182, r_[1]), (l_[0], .182, l_[1])])
            tube([(.02, .19, .012), (.024, .05, .034), (.018, -.12, .034), (.020, -.215, .030), (.016, -.24, -.01)], .0022, "canvas", 0xa8261c, 5)      # ribbon
            cyl((.315, -.20, .006), (.295, .02, .006), .0045, "varnish", 0xb0261a, seg=8)
        PL["hangar_book"] = world((0, -.02, 1.02))


def overhead():
    """Under the roof: a clinker dinghy, masts and spars on the beams, sails, a life ring; on the ground a trolley wheel, sacks."""
    with at(1.62, 6.0, H + .66, 90, R("X", 180)):            # hangs keel up from the rafters
        boats.tender(True)
    for y in (4.95, 6.95):
        for x in (1.05, 2.20):
            tube([(x, y, H + .42), (x + (.02 if x > 1.6 else -.02), y, H + PITCH*x - .08)], .006, "rope", None, 5)
    z = H + .09
    for i, (x, r, m, c, a, b) in enumerate(((5.10, .032, "steel", 0xc4c8ca, .6, 7.3), (5.20, .032, "steel", 0xc4c8ca, .75, 7.1), (5.32, .026, "satin", 0x1c1f22, 1.0, 7.2), (5.50, .045, "varnish", 0xffd8ae, .5, 7.6), (5.64, .036, "varnish", 0xf0c89a, .7, 7.0))):
        cyl((x, a, z + r), (x + .04, b, z + r), r, m, c, seg=12)
    P = []                                                   # a tan sail rolled round its yard
    for i, t in enumerate(np.linspace(0, 1, 18)):
        r = .085*math.sin(math.pi*min(1, .08 + t*.9))**.35*(1 + .10*math.sin(i*2.3)) + .012
        P.append([(6.0 + .055*t + r*math.cos(w)*(1 + .24*math.sin(w*4 + i*.35)), 1.1 + 5.2*t, z + .09 + r*math.sin(w)*(1 + .24*math.sin(w*4 + i*.35))) for w in np.linspace(0, 2*math.pi, 11, endpoint=False)])
    skin(P, "canvas", 0xa8552f, 70)
    for t in np.linspace(.06, .94, 8):
        ring((6.0 + .055*t, 1.1 + 5.2*t, z + .09), .098, .007, "rope", None, R("X", 90), 12)
    for x, y, s0 in ((2.72, 1.70, 2.4), (2.95, 1.70, 1.9), (4.95, 6.70, 2.2)):
        with at(x, y, H - .33, 90, scale=s0):
            block(1.0, True)
        ring((x, y, H - .125), .014, .004, "iron", TAR, None, 8)
    for i, (x, y, c) in enumerate(((3.25, 1.70, None), (4.55, 4.20, 0x2f5d73), (5.35, 1.70, 0xb8241c))):
        with at(x, y - .085, H - .10):
            cyl((0, .02, .0), (0, -.05, .015), .007, "iron", TAR, seg=6)
            hank((0, -.04, .0), .105, .0065, c, 6, 0, seed=i + 21)
    # on the north wall beyond the shelves: life ring, half a rudder, sail bags on the floor
    with at(T, 0, 0, 90):
        put("lifebuoy", 2200, 6.42, -.03, 1.72, 0, .74)
        box((7.45, -.012, 1.66), (.72, .024, .46), "timber", (2.2, 1.65, 1.12), .008, grain=(1, 0, 0))
        for i in range(3):                                   # planes of tiller wood, tillers on pegs
            cyl((7.20 + .24*i, -.02, 1.78), (7.20 + .24*i, -.10, 1.79), .008, "timber", WD, seg=7)
            tube([(7.20 + .24*i, -.07, 1.79), (7.205 + .24*i, -.075, 1.45), (7.19 + .24*i, -.075, 1.02)], [.014, .018, .013], "varnish", (0xffd8ae, 0xf0c89a, 0xe8b888)[i], 9)
        for i, (x, c, s) in enumerate(((6.12, 0xd8d2c0, 1), (6.62, 0x24506b, .9), (6.38, 0xa8322a, .8))):
            a = [oval((x, -.26 - .22*(i == 2), .02 + .50*s*t), .17*s*(1 - .55*max(0, t - .62)/.38)*(1 + .05*math.sin(9*t)), .16*s*(1 - .55*max(0, t - .62)/.38), 14, .9) for t in np.linspace(0, 1, 9)]
            skin(a, "canvas", c, 70)
            skin([oval((x, -.26 - .22*(i == 2), .02 + .50*s + .05*q*s), .17*s*(.45 + .25*q), .16*s*(.45 + .25*q), 14, .9) for q in (0, .5, 1)], "canvas", c, 70)
            ring((x, -.26 - .22*(i == 2), .02 + .505*s), .078*s, .006, "rope", None, None, 12)
    put("wooden_ladder", 1600, .62, W - T - 1.95, 0, 82, 1.45)
    put("wooden_stool_01", 1200, BX - 1.18, 4.75, 0, 30, 1.28)
    for i in range(3):                                       # trolley wheels against the front wall
        with at(6.05 + .24*i, T + .10 + .04*i, .205, 0, R("X", 98)):
            lathe([(.205, -.04), (.215, -.02), (.215, .02), (.205, .04), (.13, .045), (.125, .02), (.125, -.02), (.13, -.045)], "matt", 0x1c1f21, 24)
            lathe([(.0, .022), (.04, .024), (.125, .012), (.125, -.012), (.04, -.024), (0, -.022)], "satin", 0xd8d4c4, 20)


def outside():
    """Along the walls: a water butt, crates, buoys, oars; an old anchor by the doors."""
    with zone("hangar"):
        g = lambda x, y: ground(OX + y, OY - x) - FLOOR
        put("wine_barrel_01", 2200, L - .22, -.55, g(L - .22, -.55), 30, .92)
        put("wooden_crate_01", 1200, .32, -.50, g(.32, -.5), 88, 1.0); put("wooden_crate_01", 1200, .36, -.52, g(.36, -.5) + .33, 78, .8)
        for i, (x, y, r, c) in enumerate(((.98, -.36, .15, 0xc9541c), (1.24, -.52, .13, 0xe9e4d4))):
            with at(x, y, g(x, y) + r*.95, 30*i, R("X", 74)):
                lathe([(0, -r*1.25), (r*.35, -r*1.2), (r*.8, -r*.8), (r, -r*.2), (r, r*.2), (r*.8, r*.8), (r*.35, r*1.2), (0, r*1.25)], "satin", c, 16)
                ring((0, 0, r*1.32), .026, .008, "satin", c, R("X", 90), 10)
        with at(L + .06, 0, 0, 90):                          # on the south wall: oars and a ring
            put("lifebuoy", 2200, 1.75, -.05, 1.55, 0, .72)
        put("wooden_bucket_01", 1300, L + .40, 2.35, g(L + .40, 2.35), 0, .8)


def build():
    pictures()
    st = kit.rng.bit_generator.state                         # everything else stays as it is, whatever is changed here
    kit.rng.bit_generator.state = np.random.default_rng(77).bit_generator.state
    with at(OX, OY, FLOOR, -90):
        shell()
        with zone("works"):
            trestles()
            bench()
            shelves()
            corner()
            back()
            overhead()
            for x, y, z, w in ((3.72, 4.20, 2.30, 1.25), (BX - .52, 4.20, 2.24, .8), (1.02, 4.20, 2.34, .7), (3.50, 6.70, 2.42, .9), (L - T - 1.1, 7.6, 2.62, .8), (3.72, 1.70, 2.42, .7)):
                enamel(x, y, z, w)
        outside()
        PL["hangar_door"] = world(((DOOR[0] + DOOR[1])/2, 0, 1.4))
    kit.rng.bit_generator.state = st
