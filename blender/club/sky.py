"""The sky (Poly Haven, CC0) as one picture, and the far shore all the way round, painted here. Both keep the square root of the light."""
import math, os
import numpy as np
from PIL import Image

SRC, OUT = os.environ["CLUB_SRC"], os.environ["CLUB_OUT"]
DEST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "club")
SHIFT = 101.7                                                    # degrees: SKY_SUN - SUN_AZ in build_club.py
SMAX = 6.0
SUN = 218


def read_hdr(p):
    d = np.fromfile(p, np.uint8)
    b = d[:400].tobytes()
    i = b.index(b"\n\n") + 2
    j = b.index(b"\n", i)
    h, w = [int(x) for x in b[i:j].split()[1::2]]
    i, d, out = j + 1, d.tolist(), np.empty((h, w, 4), np.uint8)
    for y in range(h):
        assert d[i] == 2 and d[i+1] == 2
        i += 4
        for c in range(4):
            row = []
            while len(row) < w:
                n = d[i]
                if n > 128:
                    row += [d[i+1]]*(n - 128)
                    i += 2
                else:
                    row += d[i+1:i+1+n]
                    i += n + 1
            out[y, :, c] = row
    e = out[..., 3:].astype(float)
    return np.where(e > 0, out[..., :3]*2.0**(e - 136), 0).astype("f4")


def noise(n, cells, seed):
    """Smooth noise around the circle."""
    r = np.random.default_rng(seed).normal(size=cells)
    t = np.arange(n)/n*cells
    i = t.astype(int)
    f = t - i
    f = f*f*(3 - 2*f)
    return r[i % cells]*(1 - f) + r[(i+1) % cells]*f


def enc(a, m):
    q = np.sqrt(np.clip(a/m, 0, 1))*255
    return np.round(np.clip(q + np.random.default_rng(2).uniform(-.5, .5, q.shape), 0, 255)).astype("uint8")


sky = read_hdr(f"{SRC}/sky/k4.hdr")
sky = np.roll(sky, round(SHIFT/360*sky.shape[1]), 1)
top = sky[:1024 + 64]
os.makedirs(f"{DEST}/hi", exist_ok=True); os.makedirs(f"{DEST}/lo", exist_ok=True)
for d, w in (("hi", 4096), ("lo", 2048)):
    Image.fromarray(enc(top, SMAX)).resize((w, 1088*w//4096), Image.LANCZOS).save(f"{DEST}/{d}/sky.webp", quality=84, method=6)

W, HT, E0, E1 = 8192, 256, -1.2, 6.8                         # the strip: width, height, from and to in degrees over the horizon
az = (.5 - (np.arange(W) + .5)/W)*360 % 360                  # degrees anticlockwise from east, as in Blender
el = E1 - (np.arange(HT) + .5)/HT*(E1 - E0)
haze = sky[1024-24:1024-6].mean(0)
k = 161
haze = np.stack([np.convolve(np.r_[haze[-k:, c], haze[:, c], haze[:k, c]], np.ones(k)/k, "same")[k:-k] for c in range(3)], -1)
haze *= np.minimum(1, 1.15/haze.max(-1, keepdims=True))**.75       # the hills in front of the sun must not outshine it
haze = np.repeat(haze, 2, 0)
img, alpha = haze[None].repeat(HT, 0).astype(float), np.zeros((HT, W))
rng = np.random.default_rng(5)
north = np.clip(np.sin(np.radians(az))*2.2 + .1, 0, 1)      # 1 on the land side
facing = .5 + .5*np.cos(np.radians(az - SUN + 180))          # 1: this shore is lit from behind the viewer


def layer(h, col, hz, crown, seed, base=-2.0, dens=1.0, shade=.5):
    """h: height of the skyline in degrees. crown: size of the trees in degrees."""
    q = np.random.default_rng(seed)
    px = HT/(E1 - E0)
    H = np.full((HT, W), -99.0)                              # brightness of the crown in front, by blobs from the back to the front
    L = np.zeros((HT, W))
    n = int(360/crown*1.9*dens)
    r0 = crown*px
    order = np.linspace(0, 1, max(4, int((h.max() - max(base, -.1))/crown*1.5)))[::-1]
    for row, f in enumerate(order):                          # rows of crowns from the skyline down
        for a in q.uniform(0, W, n):
            i = int(a)
            y = -.1 + (h[i] + .1)*f + crown*q.normal(0, .30) if h[i] > 0 else -9
            r = r0*q.uniform(.45, 1.2)
            cy = (E1 - y)*px + r*.4
            if cy - r > HT or r < 1:
                continue
            R = int(r) + 1
            yy, xx = np.mgrid[max(0, int(cy) - R):min(HT, int(cy) + R + 1), i - R:i + R + 1]
            if not yy.size:
                continue
            u, v = (xx - i)/r, (yy - cy)/r*.95
            wob = 1 + .18*np.sin(5*np.arctan2(v, u) + a) + .10*np.sin(11*np.arctan2(v, u) + 2*a)
            m = u*u + v*v < wob*wob*.8
            lit = np.clip(.52 - .55*v + .22*u, 0, 1.15)*q.uniform(.75, 1.15) + q.normal(0, .07, u.shape)
            L[yy[m], xx[m] % W] = lit[m]
            H[yy[m], xx[m] % W] = 1
    below = el[:, None] < h[None] - crown*.4
    L[below & (H < 0)] = .3
    H[below] = 1
    m = H > 0
    c = np.array(col)[None, None]*(.35 + shade*L[..., None])*(.55 + .9*facing[None, :, None])*np.array([1.05, 1, .85])
    c = c*(1 - hz) + haze[None]*hz
    img[m] = c[m]
    alpha[m] = 1


def meadow(h, col, hz):
    m = el[:, None] < h[None]
    c = np.array(col)[None, None]*(.6 + .6*facing[None, :, None])*(1 + .10*rng.normal(size=(HT, W, 1)))
    c = c*(1 - hz) + haze[None]*hz
    img[m] = np.broadcast_to(c, img.shape)[m]
    alpha[m] = 1


hill = 1.9 + 1.1*noise(W, 9, 1) + .5*noise(W, 23, 2) + .16*noise(W, 60, 3)
layer(np.maximum(.5, hill*1.25 + .5), (.16, .22, .24), .80, .10, 11, shade=.35)
layer(np.maximum(.35, 1.35 + .75*noise(W, 13, 4) + .3*noise(W, 41, 5)), (.15, .22, .15), .62, .13, 12, shade=.45)
meadow(.16 + .16*np.clip(noise(W, 17, 8), 0, 1) + .25*north, (.40, .46, .18), .46)
near = .34 + .20*noise(W, 31, 6) + .10*noise(W, 130, 7)
near = (np.maximum(near, .10)*np.clip((noise(W, 26, 9) + .8)*2.2, 0, 1) - .12*(noise(W, 26, 9) < -.75))*(1 - north) + north*np.maximum(.9 + .5*noise(W, 21, 10), .4)
layer(near, (.13, .20, .08), .40, .20, 13, base=-.4)
# a village with a church, where one looks from the jetty
px = HT/(E1 - E0)
row = lambda e: int(round((E1 - e)*px))
colx = lambda a: int(((.5 - a/360) % 1)*W)


def house(a, w, h, e=.02, roof=(.42, .14, .07), wall=(.86, .80, .68), hz=.38):
    x, y1, y0 = colx(a), row(e), row(e + h)
    n = max(2, int(w/360*W))
    s = haze[x % W]
    f = .55 + .7*facing[x % W]
    img[y0:y1, x:x+n] = np.array(wall)*f*(1 - hz) + s*hz
    alpha[y0:y1, x:x+n] = 1
    t = max(2, int(h*px*.62))
    for i in range(t):
        k = int(i*n/2/t*.75)
        img[y0-i-1, x-1+k:x+n+1-k] = np.array(roof)*f*(1 - hz) + s*hz
        alpha[y0-i-1, x-1+k:x+n+1-k] = 1
    img[(y0+y1)//2, x+2:x+n-1:4] = img[(y0+y1)//2, x+2:x+n-1:4]*.55


for c, n in ((291, 26), (250, 9), (328, 11), (196, 8)):
    for i in range(n):
        house(c + rng.normal(0, 3.6 if n > 20 else 2), rng.uniform(.30, .62), rng.uniform(.14, .24), rng.uniform(.0, .22 if n > 20 else .08), wall=[(.86, .80, .68), (.80, .66, .42), (.86, .84, .80)][i % 3])
house(291.4, .9, .34, .10)
xc = colx(291.55)
for i, (e0, e1, w) in enumerate(((.1, .98, 9), (.98, 1.10, 11))):
    img[row(e1):row(e0), xc-w//2:xc+w//2+1] = np.array((.88, .82, .70))*.9*(.62) + haze[xc]*.38
    alpha[row(e1):row(e0), xc-w//2:xc+w//2+1] = 1
for i in range(26):
    w = int(5*(1 - i/26))
    img[row(1.10) - i - 1, xc-w:xc+w+1] = np.array((.16, .24, .22))*.62 + haze[xc]*.38
    alpha[row(1.10) - i - 1, xc-w:xc+w+1] = 1
# small sails out on the lake
for a, h in ((262, .42), (268.5, .30), (237, .36), (305, .34), (311, .27), (341, .4)):
    x = colx(a)
    for i in range(int(h*px)):
        w = max(0, int((1 - i/(h*px))*h*px*.42))
        y = row(.03) - i
        img[y, x-w:x+1] = np.array((.95, .92, .86))*(.75 + .5*facing[x])*.8 + haze[x]*.2
        alpha[y, x-w:x+1] = 1
# soft edge: a little blur, stronger in the haze of the horizon
a = alpha[:, :, None]
f = np.clip((.30 - el)/.5, 0, 1)[:, None, None]*(1 - north)[None, :, None]*.55
img = img*(1 - f) + haze[None]*f
rgba = np.concatenate([enc(img, SMAX), (alpha*255).astype("uint8")[..., None]], -1)
im = Image.fromarray(rgba)
im.save(f"{DEST}/hi/shore.webp", quality=84, method=6, alpha_quality=90)
im.resize((4096, 128), Image.LANCZOS).save(f"{DEST}/lo/shore.webp", quality=84, method=6, alpha_quality=90)
im = Image.fromarray(np.clip((np.where(alpha[..., None] > 0, img, sky[1024-218:1024+38].repeat(2, 1)[:, :W])/1.6)**(1/2.2)*255, 0, 255).astype("uint8"))
v = Image.new("RGB", (2048, 1024))
for i in range(4):
    v.paste(im.crop((i*2048, 0, i*2048 + 2048, 256)), (0, i*256))
v.save(f"{OUT}/shore.jpg")
print({f: os.path.getsize(f"{DEST}/{f}") for f in ("hi/sky.webp", "lo/sky.webp", "hi/shore.webp", "lo/shore.webp")})
