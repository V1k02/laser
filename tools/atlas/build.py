"""Makes the pictures and heights of the destinations map (js/atlas.js) from open data:
      ATLAS_CACHE=/somewhere python3 -I build.py [world europe garda ... | all | cover]
Every layer becomes atlas/<name>.webp and <name>-s.webp (colour with the light in it, for phones the small one) and <name>.bin (heights,
depths, distance to the shore), described in atlas/atlas.json; places also get <name>-l.webp (woods and towns; cover makes only these). Needs numpy, scipy, rasterio, shapely, Pillow."""
import gzip, json, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy import ndimage as nd
import sources as src
from places import EUROPE, PLACES, WORLD

OUT = os.environ.get("ATLAS_OUT") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "atlas")
SUN = (math.radians(304), math.radians(36))                       # where the light on the map comes from: upper left, so that hills read as hills
G = nd.gaussian_filter


T0 = time.time()
def say(*a): print(*a, flush=True)


def lin(c): return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def srgb(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def square(lon, lat, km):
    w = km * 1000 / (src.C * math.cos(math.radians(lat))); x, y = src.mx(lon), src.my(lat)
    return (x - w / 2, y - w / 2, x + w / 2, y + w / 2)


def rect(q): return (src.mx(q["w"]), src.my(q["n"]), src.mx(q["e"]), src.my(q["s"]))


def moved(a, dx, dy):
    """a seen from dx, dy pixels further (the edge repeats)."""
    h, w = a.shape; x, y = np.arange(w) + dx, np.arange(h) + dy
    a = a.astype(np.float32, copy=False); x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int); fx, fy = (x - x0).astype(np.float32)[None], (y - y0).astype(np.float32)[:, None]
    cx, cy = (lambda v: np.clip(v, 0, w - 1)), (lambda v: np.clip(v, 0, h - 1))
    t = a[cy(y0)] * (1 - fy) + a[cy(y0 + 1)] * fy
    return t[:, cx(x0)] * (1 - fx) + t[:, cx(x0 + 1)] * fx


def normal(h, px): gy, gx = np.gradient(h, px); n = np.sqrt(1 + gx * gx + gy * gy); return -gx / n, -gy / n, 1 / n          # east, south, up


def lit(h, px, az, alt):
    """The light of a low sun on heights h (metres, px metres a pixel): how squarely it falls, times soft shadows."""
    nx, ny, nz = normal(h, px); sx, sy = math.sin(az), -math.cos(az); ca, sa = math.cos(alt), math.sin(alt)
    lam = np.clip(nx * sx * ca + ny * sy * ca + nz * sa, 0, 1); vis = np.ones_like(h); top = h.max(); d = 1.0
    while d < 160:
        up = d * px * math.tan(alt)
        if up > top - h.min(): break
        vis = np.minimum(vis, np.clip(.5 + (h + up - moved(h, sx * d, sy * d)) / (d * px * .10 + 1e-6) * .5, 0, 1)); d *= 1.10; d += .4
    return lam, vis


def open_sky(h, px):
    """How much of the sky a place sees, 0..1."""
    s = np.zeros_like(h); n = 10
    for k in range(n):
        a = 2 * math.pi * (k + .5) / n; m = np.zeros_like(h)
        for d in (1.5, 3, 6, 11, 20, 36, 64): m = np.maximum(m, (moved(h, math.sin(a) * d, math.cos(a) * d) - h) / (d * px))
        s += 1 - m / np.sqrt(1 + m * m)
    return s / n


def flat(c, h0, px, dry):
    """Takes the light of the satellite's own morning sun out of the picture, as far as the slopes explain it."""
    k = 4; h, w = (v // k * k for v in dry.shape); small = lambda a: a[:h, :w].reshape(h // k, k, w // k, k).mean((1, 3));
    H, y = G(h0, 1.2), small(np.log(c.mean(-1) + .01)); best = None; m = small(dry.astype(np.float32)) > .99; y0 = y - G(y, 6); E = [normal(H, px)]; e = math.radians(52); shine = lambda N, a: np.clip(N[0] * math.sin(a) * math.cos(e) - N[1] * math.cos(a) * math.cos(e) + N[2] * math.sin(e), .02, 1); N4 = [small(v) for v in E[0]]
    if m.sum() < 400: return c
    for az in (140, 150, 160, 170):
        cosi = shine(N4, math.radians(az))
        for amb in (.15, .3, .5, .8, 1.3, 2.2, 4):
            g = np.log((amb + math.sin(e)) / (amb + cosi)); v = np.std((y0 + g - G(g, 6))[m])
            if best is None or v < best[0]: best = (v, az, amb)
    say("  sun of the picture: %d°, sky %.2f, spread %.3f -> %.3f" % (best[1], best[2], np.std(y0[m]), best[0]))
    return c * ((best[2] + math.sin(e)) / (best[2] + shine(E[0], math.radians(best[1]))))[..., None]


def fill(c, m, r):
    """Carries the colours inside m a few pixels past its edge."""
    o, w = np.zeros_like(c), np.zeros(m.shape, np.float32)
    for s in r:
        k = G(m.astype(np.float32), s); q = np.stack([G(c[..., i] * m, s) for i in range(3)], -1); f = np.clip(1 - w, 0, 1); a = smooth(.002, .06, k) * f
        o += q / np.maximum(k, 1e-4)[..., None] * a[..., None]; w += a
    o = np.where(w[..., None] > 1e-3, o / np.maximum(w, 1e-3)[..., None], c[m].mean(0) if m.any() else c)
    return np.where(m[..., None], c, o)


def grade(c, kind):
    """The satellite's colours without the haze, brighter and warmer, as a painted model would have them."""
    c = np.clip(c - np.array([.004, .010, .016]) * (1 if kind in ("near", "wide") else .7), 0, None); y = (c * (.30, .60, .10)).sum(-1, keepdims=True)
    c = np.clip(y + (c - y) * 1.12, 0, None); up = .56 * (1 - np.exp(-y * 8.0)) + .050; k = smooth(.004, .030, y); c = (c / np.maximum(y, .004) * k + np.array([.80, 1.16, .52]) * (1 - k)) * up      # dark woods come up, light fields and rock stay below white; where it is too dark for a colour it is woods
    v = smooth(.12, .5, up); c = up + (c - up) * (1 - .42 * v); c = c * (1 - v * np.array([.045, -.01, .05]))                                                  # sand and rock are paler than the camera has them
    g = np.clip((c[..., 1:2] - np.maximum(c[..., :1], c[..., 2:])) / np.maximum(up, .02), 0, 1); c = c * (1 + g * np.array([.34, -.05, -.10]))                 # greens lean to yellow
    if kind in ("near", "wide"): l = (c * (.30, .60, .10)).sum(-1, keepdims=True); c = l + (c - l) * (1 - .38 * smooth(.15, .75, g))      # fresh fields, not neon
    return np.clip(c * (1.04, 1.0, .92), 0, 1.1)


def calm(c, box, dry):
    """From far away the satellite's strips and thin clouds show. The colour of each kind of land comes from the whole mosaic, where the painted map has that kind, and only the fine detail from the strip."""
    from scipy.spatial import cKDTree
    size = dry.shape[::-1]; f = np.concatenate([src.painted(box, size, n) for n in ("NE1_HR_LC", "NE2_HR_LC")], -1) * (.7, .7, .7, 1, 1, 1); f = np.where(dry[..., None], f, 1); v = f[dry]; t = c[dry]; r = np.random.default_rng(1); k = r.choice(len(v), 60000); v, t = v[k], t[k]; mid = v[:260].copy()
    for _ in range(12):
        n = cKDTree(mid).query(v)[1]; mid = np.stack([v[n == i].mean(0) if (n == i).any() else mid[i] for i in range(len(mid))])
    n = cKDTree(mid).query(v)[1]; col = np.stack([np.percentile(t[n == i], 45, axis=0) if (n == i).sum() > 5 else t.mean(0) for i in range(len(mid))])
    d, i = cKDTree(mid).query(f.reshape(-1, 6).astype(np.float32), k=8, workers=-1); w = 1 / (d ** 2 + 2e-4); w /= w.sum(-1, keepdims=True); base = (col[i] * w[..., None]).sum(1).reshape(c.shape).astype(np.float32); base = fill(np.stack([G(base[..., q], .8) for q in range(3)], -1), nd.binary_erosion(dry, iterations=1), (2, 5, 14, 40))
    l = np.log(c.mean(-1) + .01); m = G(dry.astype(np.float32), 5) + 1e-3; fine = np.where(dry, l - G(np.where(dry, l, 0), 5) / m, 0); return base * np.exp(np.clip(fine, -.5, .5) * .8)[..., None]


def water_of(name, box, size, kind):
    if kind in ("world", "region"):
        land = src.natural(box, size, "ne_50m_land" if kind == "world" else "ne_10m_land"); lakes = src.natural(box, size, "ne_50m_lakes" if kind == "world" else "ne_10m_lakes")
        if kind == "region": lakes = np.maximum(lakes, src.natural(box, size, "ne_10m_lakes_europe"))
        return np.clip(1 - land + lakes, 0, 1)
    return (src.cover(box, size) == 80).astype(np.float32)


def layer(name, box, kind, km, lat, deep, size):
    """One picture of a part of the world."""
    t0 = time.time(); W = int(size * float(os.environ.get("ATLAS_SCALE", 1))); H = round(size * (box[3] - box[1]) / (box[2] - box[0])); px = km * 1000 / W; near = kind in ("wide", "near")
    say(name, W, H, "%.0f m a pixel" % px)
    h = src.heights(box, (W, H)); c = lin(src.colours(box, (W, H))); wet = water_of(name, box, (W, H), kind)
    if near:
        lab, n = nd.label(wet > .5, np.ones((3, 3))); big = np.bincount(lab.ravel()) >= (40 if kind == "near" else 22); big[0] = False; wet = big[lab].astype(np.float32); wet = G(wet, .9)
    else: wet = G(wet, .5)
    m = wet > .5
    # the surface: lakes are level, the sea lies at 0
    surf = h.copy(); lab, n = nd.label(m, np.ones((3, 3))); sea = np.zeros_like(m); inland = np.zeros_like(m)
    if n:
        ids = np.arange(1, n + 1); lo, mid, hi = (nd.labeled_comprehension(h, lab, ids, lambda v, q=q: np.percentile(v, q), np.float32, 0) for q in (10, 50, 90)); area = np.bincount(lab.ravel(), minlength=n + 1)[1:]
        salt = (mid < (3 if near else 30)) & ((lo < -1.5) | (mid < .6)) if near else (area > 260) & (mid < 5)
        if name.startswith("nida"): salt |= mid < 2
        if near and PLACES.get(name.split("-")[0], {}).get("sea"): e = src.soundings(box, (W, H)); salt |= nd.labeled_comprehension(np.where(np.isfinite(e), e, 0), lab, ids, np.median, np.float32, 0) < -1.5
        sea = np.concatenate([[False], salt])[lab]; inland = m & ~sea
        lev = np.concatenate([[0], np.where(hi - lo > 6, np.nan, mid)])[lab]; w = G(inland.astype(np.float32), 12) + 1e-5; run = G(np.where(inland, h, 0), 12) / w
        surf = np.where(sea, 0, np.where(inland, np.where(np.isnan(lev), run, lev), h))
        surf = np.where(m, surf, np.maximum(surf, np.where(nd.binary_dilation(sea, iterations=6), .5, -20)))
        around = nd.binary_dilation(inland, iterations=5) & ~m; w = G(inland.astype(np.float32), 5) + 1e-5; surf = np.where(around, np.maximum(surf, G(np.where(inland, surf, 0), 5) / w + .3), surf)
    # distance to the shore, in pixels, to a fraction of one
    (out, at), ins = nd.distance_transform_edt(~m, return_indices=True) if n else (np.full(m.shape, 999.), np.zeros((2, *m.shape), int)), nd.distance_transform_edt(m); sd = np.where(m, ins - .5, .5 - out); edge = np.abs(sd) < 1.2; sd = np.where(edge, (wet - .5) * 2.2, sd).astype(np.float32); sd = G(sd, .6)
    if n: cell = W / (384 if near else 480); k = smooth(.9, 2.6, out / cell); surf = np.where(m, surf, surf[at[0], at[1]] * (1 - k) + surf * k)      # a flat rim wide enough for the mesh, or steep shores get teeth
    # the bed
    d = np.zeros_like(h); far = ins * px
    if sea.any():
        s = -src.heights(box, (W, H)); e = src.soundings(box, (W, H)) if near else None
        if e is not None: k = np.isfinite(e) & (e < 0); w = G(k.astype(np.float32), 5); s = np.where(w > .02, G(np.where(k, -e, 0), 5) / np.maximum(w, .02), s)
        elif near: k = 64 if kind == "near" else 192; s = np.maximum(s, -np.asarray(Image.fromarray(src.heights(box, (k, round(k * H / W))).astype(np.float32)).resize((W, H), Image.BICUBIC)))      # the close tiles know no sea bed, the coarse ones do
        s = G(np.maximum(s, 0), 1.0 if not near else 2.5)
        if near: s = np.maximum(s, np.minimum(far / 45, 6)); s = s * smooth(0, 1, far / max(260, px * 4)) + np.minimum(far / 30, s) * (1 - smooth(0, 1, far / max(260, px * 4)))
        else: s = np.maximum(s, 4) * smooth(0, 3, ins)
        d = np.where(sea, s, d)
    if inland.any():
        lab, n = nd.label(inland, np.ones((3, 3))); top = np.concatenate([[1], nd.maximum(far, lab, np.arange(1, n + 1))])[lab]; q = np.clip(far / np.maximum(top, 1), 0, 1); most = np.maximum(top, 1)
        D = np.minimum(deep, np.maximum(top / 9, 1.5)) if deep else np.minimum(60, top / 9); rough = G(np.random.default_rng(5).normal(size=h.shape), 14) * 14
        d = np.where(inland, np.maximum(.2, D * (1 - (1 - q) ** 2.2) * (1 + .10 * rough)), d); d = np.where(inland, G(d, 5 if near else 1.5), d)
    # colours of the land, those of the bed under water
    dry = nd.binary_erosion(~m, iterations=2 if near else 1); c = c if near else calm(c, box, dry); c = np.where(dry[..., None], flat(c, surf, px, dry) if near else c, c); c = fill(c, dry & (sd < -1.6), (2, 5, 14, 40)) if near else c; land = grade(c, kind)
    sand = np.array([.62, .50, .33]) if near else np.array([.50, .46, .36]); stone = np.array([.23, .25, .24]); k = np.exp(-d / (9 if near else 300))[..., None]; n2 = nd.zoom(np.random.default_rng(7).normal(size=(H // 6 + 2, W // 6 + 2)), 6, order=1)[:H, :W] if near else 0; bed = (sand * k + stone * (1 - k)) * (1 + .10 * np.asarray(n2)[..., None] if near else 1)
    # light
    ex = dict(world=26, region=9, wide=2.3, near=1.5)[kind]; top = G(surf, .7) * ex; canopy = 0
    if near:
        cv = src.cover(box, (W, H)); r = np.random.default_rng(3); clump = lambda s: (lambda v: v / v.std())(G(r.normal(size=h.shape).astype(np.float32), s)); tree, town = G((cv == 10).astype(np.float32), .8), G((cv == 50).astype(np.float32), .8)
        canopy = tree * px * (.34 * clump(.8) + .42 * clump(1.7) + 1.0) + town * px * (.42 * np.abs(clump(.9)) + .35)
    lam, vis = lit(top + canopy, px, *SUN); sky = open_sky(top + canopy * .6, px); flatly = math.sin(SUN[1]); warm, cool = np.array([1.10, 1.0, .84]), np.array([.80, .95, 1.22])
    L = (lam * vis / flatly * .66)[..., None] * warm + (sky ** 1.2 * .44)[..., None] * cool; L = np.clip(L, 0, 2.2)
    b = G(-d, 1.0) * dict(world=11, region=7, wide=3, near=2.2)[kind]; bl, bv = lit(b, px, *SUN); BL = (.55 + .45 * bl * bv / flatly)[..., None]
    a = smooth(-.7, .7, sd)[..., None]; pic = srgb(land * L * (1 - a) + bed * BL * a)
    img = Image.fromarray((np.clip(pic, 0, 1) * 255 + .5).astype(np.uint8))
    os.makedirs(OUT, exist_ok=True); q = 80 if kind in ("world", "region") else 76
    img.save(os.path.join(OUT, name + ".webp"), quality=q, method=6); small = img.resize((W // 2, H // 2), Image.LANCZOS); small.save(os.path.join(OUT, name + "-s.webp"), quality=q, method=6)
    # numbers
    gw = dict(world=1024, region=640, wide=448, near=512)[kind]; gh = round(gw * H / W); sw = min(W, 2048 if kind == "world" else 1536 if kind == "region" else 1024); sh = round(sw * H / W)
    down = lambda a, w, h_: np.asarray(Image.fromarray(a.astype(np.float32)).resize((w, h_), Image.BOX))
    hs = down(surf, gw, gh); lowest = float(hs.min()); step = max(.05, float(hs.max() - lowest) / (6000 if near else 3000)); H16 = np.round((hs - lowest) / step).astype(np.uint16); dm = float(max(1, d.max())); D8 = np.round(np.sqrt(np.clip(down(d, gw, gh) / dm, 0, 1)) * 255).astype(np.uint8); S8 = np.clip(np.round(128 + down(sd, sw, sh) * (sw / W) * 4), 0, 255).astype(np.uint8)
    dif = lambda a: np.diff(a, axis=1, prepend=np.zeros((a.shape[0], 1), a.dtype)); H16 = dif(H16); raw = (H16 >> 8).astype(np.uint8).tobytes() + (H16 & 255).astype(np.uint8).tobytes() + dif(D8).tobytes() + dif(S8).tobytes()
    open(os.path.join(OUT, name + ".bin"), "wb").write(gzip.compress(raw, 9, mtime=0))
    e = dict(box=[round(v, 9) for v in box], km=km, lat=lat, w=W, h=H, g=[gw, gh], s=[sw, sh], lo=round(lowest, 2), q=round(step, 5), d=round(dm, 1))
    say("  %.0f s, %s kB" % (time.time() - t0, [os.path.getsize(os.path.join(OUT, name + x)) // 1024 for x in (".webp", "-s.webp", ".bin")])); return e


def jobs():
    w = rect(WORLD); yield "world", w, "world", (w[2] - w[0]) * src.C / 1000 * math.cos(math.radians(35)), 35, 0, 4096
    e = rect(EUROPE); yield "europe", e, "region", (e[2] - e[0]) * src.C / 1000 * math.cos(math.radians(48)), 48, 40, 2560
    for n, p in PLACES.items():
        if "far" in p: yield n + "-r", square(p["lon"], p["lat"], p["far"]), "region", p["far"], p["lat"], 30, 1536
        yield n + "-w", square(p["lon"], p["lat"], p["wide"]), "wide", p["wide"], p["lat"], p.get("deep", 20), 1536
        yield n, square(p["lon"], p["lat"], p["near"]), "near", p["near"], p["lat"], p.get("deep", 12), int(np.clip(round(p["near"] * 1000 / 10 / 256) * 256, 1024, 2048))


def cover_of(name, box, size):
    """Where woods and towns are in the picture of a place, for the small trees, houses and lights of js/wonder.js: one grey picture, the woods over the towns."""
    c = src.cover(box, (size, size)); part = lambda *k: np.asarray(Image.fromarray(np.isin(c, k).astype(np.float32)).resize((512, 512), Image.BOX)); f = os.path.join(OUT, name + "-l.webp")
    Image.fromarray((np.concatenate([part(10, 95), part(50)]) * 255).round().astype(np.uint8)).convert("RGB").save(f, quality=55, method=6); say(name + "-l", os.path.getsize(f) // 1024, "kB")


if __name__ == "__main__":
    if sys.argv[1:] == ["cover"]:
        for name, box, kind, km, lat, deep, size in jobs():
            if kind == "near": cover_of(name, box, size)
        sys.exit()
    want = sys.argv[1:] or ["all"]; f = os.path.join(OUT, "atlas.json"); man = json.load(open(f)) if os.path.exists(f) else {}
    for name, *j in jobs():
        if "all" in want or name in want or name.split("-")[0] in want:
            e = layer(name, *j); j[1] == "near" and cover_of(name, j[0], j[-1]); man = json.load(open(f)) if os.path.exists(f) else {}; man[name] = e; order = [q[0] for q in jobs()]; json.dump({k: man[k] for k in order if k in man}, open(f + name, "w"), separators=(",", ":")); os.replace(f + name, f)
