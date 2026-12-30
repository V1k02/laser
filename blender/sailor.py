"""The sailor: an athletic ILCA racer in wetsuit, hikers' pads, buoyancy aid, gloves, boots, cap and sunglasses, skinned for js/rig.js.

Anatomy comes from sailor_base.npz (MakeHuman, CC0, see make_sailor_base.py). It is posed half seated with closed hands, which is how a
sailor spends the race, so cloth and joints bend least in the game. The kit is cut from the body's own surface along seams given in
standing coordinates, then unwrapped and painted here: colour, normals and roughness in one atlas.
Axes: +X the way the sailor faces, +Y left, +Z up, metres.
"""
import math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
X, Y, Z = np.eye(3)


def unit(a):
    a = np.asarray(a, float)
    return a/np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)


def basis(d, pole):
    """Rotation with y along d and x towards pole: the same frame js/rig.js aims bones with."""
    y = unit(d)
    z = unit(np.cross(pole, y))
    return np.stack([np.cross(y, z), y, z], 1)


def rot(axis, a):
    k = unit(axis)
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    return np.eye(3) + math.sin(a)*K + (1 - math.cos(a))*K@K


def quat(R):
    w = math.sqrt(max(0, 1 + R[0, 0] + R[1, 1] + R[2, 2]))/2
    if w > 1e-4:
        return np.array([w, (R[2, 1] - R[1, 2])/(4*w), (R[0, 2] - R[2, 0])/(4*w), (R[1, 0] - R[0, 1])/(4*w)])
    i = int(np.argmax(np.diag(R)))
    q = np.zeros(4)
    q[1:] = (R[:, i] + np.eye(3)[i])/math.sqrt(2*(1 + R[i, i]))
    return q


def step(a, b, x):
    t = np.clip((x - a)/(b - a), 0, 1)
    return t*t*(3 - 2*t)


# ---------------------------------------------------------------- mesh
class Mesh:
    """Polygons whose vertices carry the posed point P, the standing point Q and bone weights W."""

    def __init__(self, P, Q, W, F, tag=None):
        self.P, self.Q, self.W, self.F = np.asarray(P, float), np.asarray(Q, float), np.asarray(W, float), [list(f) for f in F]
        self.tag = np.zeros(len(self.F), int) if tag is None else np.asarray(tag, int)
        self.cuv = None                                                  # corner UVs that came with the faces, if any

    def copy(self):
        m = Mesh(self.P.copy(), self.Q.copy(), self.W.copy(), self.F, self.tag.copy())
        m.cuv = self.cuv
        return m

    def edges(self):
        e = {(min(a, b), max(a, b)) for f in self.F for a, b in zip(f, f[1:] + f[:1])}
        return np.array(sorted(e))

    def rim(self):
        """Directed edges with a face on one side only."""
        d = {(a, b) for f in self.F for a, b in zip(f, f[1:] + f[:1])}
        return [(a, b) for a, b in d if (b, a) not in d]

    def normals(self, P=None):
        P = self.P if P is None else P
        n = np.zeros_like(P)
        for k in {len(f) for f in self.F}:
            f = np.array([f for f in self.F if len(f) == k])
            c = np.zeros((len(f), 3))
            for i in range(k):
                c += np.cross(P[f[:, i]], P[f[:, (i + 1) % k]])
            for i in range(k):
                np.add.at(n, f[:, i], c)
        return unit(n)

    def keep(self, ok):
        ok = np.asarray(ok, bool)
        F = [f for f, k in zip(self.F, ok) if k]
        u = np.unique([i for f in F for i in f])
        m = -np.ones(len(self.P), int)
        m[u] = np.arange(len(u))
        o = Mesh(self.P[u], self.Q[u], self.W[u], [[m[i] for i in f] for f in F], self.tag[ok])
        o.cuv = None if self.cuv is None else [c for c, k in zip(self.cuv, ok) if k]
        return o

    def centre(self, A):
        return np.array([A[f].mean(0) for f in self.F])

    def cut(self, h):
        """Split the faces along h = 0 (one value per vertex). Returns the new mesh and a mask of the faces where h > 0."""
        h = np.array(h, float)
        E = self.edges()
        L = np.zeros(len(h)) + 1e9
        for a, b in ((0, 1), (1, 0)):                                   # vertices almost on the line are put on it: no slivers
            s = np.abs(h[E[:, a]] - h[E[:, b]])
            np.minimum.at(L, E[:, a], s)
        h[np.abs(h) < .12*L] = 0
        new, A = {}, np.concatenate([self.P, self.Q, self.W], 1)
        rows, F, tag, pos = [], [], [], []

        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in new:
                t = h[a]/(h[a] - h[b])
                new[k] = len(A) + len(rows)
                rows.append(A[a]*(1 - t) + A[b]*t)
            return new[k]
        for f, tg in zip(self.F, self.tag):
            s = h[f]
            if (s >= 0).all() or (s <= 0).all():
                F.append(f), tag.append(tg), pos.append(s.sum() > 0)
                continue
            up, dn = [], []
            for a, b in zip(f, f[1:] + f[:1]):
                if h[a] >= 0:
                    up.append(a)
                if h[a] <= 0:
                    dn.append(a)
                if h[a]*h[b] < 0:
                    m = mid(a, b)
                    up.append(m), dn.append(m)
            for g, v in ((up, True), (dn, False)):
                if len(g) > 2:
                    F.append(g), tag.append(tg), pos.append(v)
        A = np.concatenate([A, np.array(rows)]) if rows else A
        return Mesh(A[:, :3], A[:, 3:6], A[:, 6:], F, tag), np.array(pos)

    def trim(self, h):
        m, ok = self.cut(h)
        return m.keep(ok)

    def smooth(self, n, lam=.5, pin=None, A=None, bounded=True):
        """Laplacian smoothing of the posed points; edges of the sheet move only along themselves."""
        A = (self.P if A is None else A).copy()
        E = self.edges()
        a, b = np.concatenate([E, E[:, ::-1]]).T
        if bounded:
            R = np.array(self.rim())
            on = np.zeros(len(A), bool)
            if len(R):
                on[R.reshape(-1)] = True
                k = ~on[a]
                a, b = np.concatenate([a[k], R[:, 0], R[:, 1]]), np.concatenate([b[k], R[:, 1], R[:, 0]])
        c = np.maximum(np.bincount(a, minlength=len(A)), 1)[:, None]
        w = lam if pin is None else lam*(1 - np.asarray(pin))[:, None]
        for _ in range(n):
            s = np.stack([np.bincount(a, A[b, k], len(A)) for k in range(A.shape[1])], 1)
            A += w*(s/c - A)
        return A

    def split(self):
        """One step of Catmull-Clark without moving the corners much: four quads for each one."""
        A = np.concatenate([self.P, self.Q, self.W], 1)
        n, E = len(A), self.edges()
        ix = {tuple(e): n + i for i, e in enumerate(E)}
        fc = np.array([A[f].mean(0) for f in self.F])
        F, tag = [], []
        em, cnt = A[E].sum(1), np.zeros(len(E)) + 2
        adj = {}
        for j, f in enumerate(self.F):
            for a, b in zip(f, f[1:] + f[:1]):
                adj.setdefault((min(a, b), max(a, b)), []).append(j)
        nf, ne, c = np.zeros((n, 6)), np.zeros((n, 6)), np.zeros(n)
        hard = np.zeros(n, bool)
        for i, e in enumerate(E):
            js = adj[tuple(e)]
            if len(js) == 2:
                em[i, :6] += fc[js, :6].sum(0)
                cnt[i] = 4
                for a, b in (e, e[::-1]):
                    ne[a] += (A[a, :6] + A[b, :6])/2
                    c[a] += 1
            else:
                hard[e] = True
        em[:, :6] /= cnt[:, None]
        em[:, 6:] /= 2
        k = np.zeros(n)
        for j, f in enumerate(self.F):
            nf[f] += fc[j, :6]
            k[f] += 1
        ok = ~hard & (c > 2)
        V = A.copy()
        q = c[ok][:, None]
        V[ok, :6] = (nf[ok]/k[ok][:, None] + 2*ne[ok]/q + (q - 3)*A[ok, :6])/q
        for j, f in enumerate(self.F):
            m = [ix[(min(a, b), max(a, b))] for a, b in zip(f, f[1:] + f[:1])]
            for i, a in enumerate(f):
                F.append([a, m[i], n + len(E) + j, m[i - 1]]), tag.append(self.tag[j])
        A = np.concatenate([V, em, fc])
        return Mesh(A[:, :3], A[:, 3:6], A[:, 6:], F, tag)


# ---------------------------------------------------------------- pose
def load():
    d = np.load(os.path.join(HERE, "sailor_base.npz"))
    J = {str(k): p.astype(float) for k, p in zip(d["jn"], d["jp"])}
    names = [str(b) for b in d["bones"]]
    m = Mesh(d["v"], d["v"], d["w"], d["f"].tolist())
    return m, d["uv"].astype(float), J, names


UP = {"Spine": "Hips", "Chest": "Spine", "Neck": "Chest", "Head": "Neck"}
for _s in "LR":
    UP.update({"Clav" + _s: "Chest", "UpperArm" + _s: "Clav" + _s, "Forearm" + _s: "UpperArm" + _s, "Twist" + _s: "Forearm" + _s, "Hand" + _s: "Twist" + _s,
               "Thigh" + _s: "Hips", "Shin" + _s: "Thigh" + _s, "Foot" + _s: "Shin" + _s})
    for _d in "12345":
        UP.update({f"f{_d}1{_s}": "Hand" + _s, f"f{_d}2{_s}": f"f{_d}1{_s}", f"f{_d}3{_s}": f"f{_d}2{_s}"})


def pose(J, Pz):
    """Neutral frames, joints and the rotation of every bone from standing to the half-seated rest pose."""
    j = lambda k, s: J[("l-" if s == "L" else "r-") + k]
    O, N, R, T = {}, {}, {}, {}
    O.update(Hips=(J["l-upper-leg"] + J["r-upper-leg"])/2 + .02*Z, Spine=J["spine-3"], Chest=J["spine-1"], Neck=J["neck"], Head=J["head"])
    for b in ("Hips", "Spine", "Chest", "Neck", "Head"):
        N[b] = basis(Z, X)
    for s in "LR":
        m = 1 if s == "L" else -1
        sh, el, wr = j("shoulder", s), j("elbow", s), j("hand", s)
        pit = (sh + wr)/2 - el
        k = [j(f"finger-{d}-1", s) for d in (2, 3, 4, 5)]
        hd = unit((k[0] + k[1] + k[2] + k[3])/4 - wr)
        across = unit(k[0] - k[3])*m                                    # from the little finger to the index on the left hand, the other way on the right
        palm = unit(np.cross(hd, across))
        O.update({"Clav" + s: j("clavicle", s), "UpperArm" + s: sh, "Forearm" + s: el, "Twist" + s: (el + wr)/2, "Hand" + s: wr,
                  "Thigh" + s: j("upper-leg", s), "Shin" + s: j("knee", s), "Foot" + s: j("ankle", s)})
        N.update({"Clav" + s: basis(Z, X), "UpperArm" + s: basis(el - sh, pit), "Forearm" + s: basis(wr - el, pit), "Twist" + s: basis(wr - el, pit), "Hand" + s: basis(hd, palm),
                  "Thigh" + s: basis(j("knee", s) - j("upper-leg", s), X), "Shin" + s: basis(j("ankle", s) - j("knee", s), X), "Foot" + s: basis(j("foot-1", s)*[1, 1, 0] - j("ankle", s)*[1, 1, 0], Z)})
        for d in "12345":
            for i in "123":
                O[f"f{d}{i}{s}"] = j(f"finger-{d}-{i}", s)
    for b in ["Hips"] + [k for k in UP if not k.startswith("f")]:
        if b in Pz:
            R[b] = Pz[b](N) @ N[b].T
        elif b.startswith("Twist"):
            s = b[-1]                                                   # half of the hand's turn about the forearm
            F, H = R["Forearm" + s], Pz["Hand" + s](N) @ N["Hand" + s].T
            D = F.T @ H
            q = quat(D)
            ax = N["Forearm" + s][:, 1]
            a = 2*math.atan2(q[1:] @ ax, q[0])
            R[b] = F @ rot(ax, (a + math.pi) % (2*math.pi)/2 - math.pi/2)
        else:
            R[b] = R[UP[b]]
        T[b] = O[b] if b == "Hips" else T[UP[b]] + R[UP[b]] @ (O[b] - O[UP[b]])
    for s in "LR":
        H = N["Hand" + s]
        for d in "12345":
            for i in "123":
                b = f"f{d}{i}{s}"
                R[b] = R["Hand" + s] @ FIST(d, i, s, H, J) @ np.eye(3)
                T[b] = T[UP[b]] + R[UP[b]] @ (O[b] - O[UP[b]])
    return O, N, R, T


ROD = np.array([.0235, .094])                                       # centre of a 25 mm tiller extension in the hand's frame: out of the palm, along the hand
THUMB = [(.50, .60, .62), (.66, .68, .24), (-.16, .95, -.26)]          # directions of the thumb's bones in that frame, third axis towards the thumb


def FIST(d, i, s, H, J):
    """Turn of a finger bone in the hand's own standing frame, closing round the bar."""
    p = "l-" if s == "L" else "r-"
    a, b = J[f"{p}finger-{d}-{i}"], J[f"{p}finger-{d}-{int(i) + 1}"]
    if d == "1":
        t = THUMB[int(i) - 1]
        w = H @ (np.array([t[0], t[1], t[2]*(1 if s == "L" else -1)]))
        return basis(w, H[:, 0]) @ basis(b - a, H[:, 0]).T
    q = [(J[f"{p}finger-{d}-{k}"] - J[p + "hand"]) @ H for k in range(1, 5)]
    ax = unit(np.cross(q[1] - q[0], X))
    ax = unit(ax*.25 + Z*.75*np.sign(ax[2]))
    reach = .0125 + {"2": .0088, "3": .0092, "4": .0086, "5": .0050}[d]
    at, turn = q[0].copy(), 0.0
    for k in range(int(i)):                                           # each bone in turn closes until it touches
        o = q[k + 1] - q[k]
        for extra in np.arange(0, 1.75, .01):
            e = rot(ax, turn + extra) @ o
            u = unit(e[:2])
            w = ROD - at[:2]
            if abs(u[0]*w[1] - u[1]*w[0]) < reach:
                break
        turn += extra
        at += rot(ax, turn) @ o
    return H @ rot(ax, turn) @ H.T


def seated():
    """The rest pose: hips and knees bent 65 degrees, back a little round, elbows in front, palms facing each other."""
    P = {"Hips": lambda N: basis(rot(Y, .02) @ Z, X), "Spine": lambda N: rot(Y, .10) @ N["Spine"], "Chest": lambda N: rot(Y, .16) @ N["Chest"],
         "Neck": lambda N: rot(Y, .10) @ N["Neck"], "Head": lambda N: rot(Y, .02) @ N["Head"]}
    for s in "LR":
        m = 1 if s == "L" else -1
        th = (math.sin(1.13), .20*m, -math.cos(1.13))
        ua, fa = unit([.46, .24*m, -.86]), unit([.86, -.20*m, .16])
        P.update({"Clav" + s: lambda N, m=m, s=s: rot(Y, .16) @ rot(Z, -.10*m) @ N["Clav" + s],
                  "UpperArm" + s: lambda N, a=ua, b=fa: basis(a, b), "Forearm" + s: lambda N, a=ua, b=fa: basis(b, -a),
                  "Hand" + s: lambda N, b=fa, m=m: basis(b, unit([-.18, -m, .10])),
                  "Thigh" + s: lambda N, a=th: basis(a, [.4, 0, 1]), "Shin" + s: lambda N, m=m: basis([.02, .03*m, -1], [1, .20*m, 0]),
                  "Foot" + s: lambda N, m=m: basis([1, .20*m, 0], Z)})
    return P


def bend(m, names, O, R, T, n=12):
    """Dual-quaternion skinning, then a delta mush: the smooth part follows the joints and the detail rides on it."""
    Q = np.array([quat(R[b]) for b in names])
    t = np.array([T[b] - R[b] @ O[b] for b in names])
    w0, v0 = Q[:, :1], Q[:, 1:]
    D = np.concatenate([-(t*v0).sum(1, keepdims=True), w0*t + np.cross(t, v0)], 1)/2
    piv = Q[m.W.argmax(1)]
    sg = np.sign(np.einsum("ij,kj->ik", piv, Q))
    sg[sg == 0] = 1
    w = m.W*sg
    q, d = w @ Q, w @ D
    k = np.linalg.norm(q, axis=1, keepdims=True)
    q, d = q/k, d/k
    a, b = q[:, :1], q[:, 1:]
    p = m.Q + 2*np.cross(b, np.cross(b, m.Q) + a*m.Q) + 2*(a*d[:, 1:] - d[:, :1]*b + np.cross(b, d[:, 1:]))
    if n:
        S0, S1 = m.smooth(n, .5, A=m.Q), m.smooth(n, .5, A=p)
        nb = np.zeros(len(p), int)
        E = m.edges()
        nb[E[:, 0]], nb[E[:, 1]] = E[:, 1], E[:, 0]

        def frame(A):
            n_ = m.normals(A)
            e = A[nb] - A
            e = unit(e - (e*n_).sum(1, keepdims=True)*n_)
            return np.stack([e, n_, np.cross(e, n_)], 2)
        loc = np.einsum("nji,nj->ni", frame(S0), m.Q - S0)
        p = S1 + np.einsum("nij,nj->ni", frame(S1), loc)
    return p


def rod(T, R, N, s):
    """Where the thing held runs through the fist: centre and direction (towards the thumb)."""
    H = R["Hand" + s] @ N["Hand" + s]
    return T["Hand" + s] + H @ np.array([ROD[0], ROD[1], 0]), H[:, 2]*(1 if s == "L" else -1)


# ---------------------------------------------------------------- kit
def box2(u, v, w, h, r):
    """Signed distance inside a rounded rectangle, positive within."""
    a, b = np.abs(u) - w + r, np.abs(v) - h + r
    return r - np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - np.minimum(np.maximum(a, b), 0)


def smin(a, b, k):
    t = np.clip(.5 + (b - a)/(2*k), 0, 1)
    return b*(1 - t) + a*t - k*t*(1 - t)


def bump(h, w):
    """Quarter-round edge: 0 at h = 0, 1 from h = w on."""
    t = np.clip(h/w, 0, 1)
    return np.sqrt(1 - (1 - t)**2)


class Body:
    """The posed body and everything measured on it."""

    def __init__(self):
        self.m, self.uv, self.J, self.names = load()
        self.O, self.N, self.R, self.T = pose(self.J, seated())
        self.m.P = bend(self.m, self.names, self.O, self.R, self.T)
        self.ix = {b: i for i, b in enumerate(self.names)}
        self.nq = self.m.normals(self.m.Q)
        from mathutils.bvhtree import BVHTree
        self.tree = BVHTree.FromPolygons(self.m.Q.tolist(), self.m.F)

    def w(self, m, *bones):
        return sum(m.W[:, self.ix[b]] for b in bones)

    def near(self, Q):
        """Weights of the skin nearest to points in standing space."""
        W = np.zeros((len(Q), len(self.names)))
        for i, q in enumerate(Q):
            co, _, f, _ = self.tree.find_nearest(q.tolist())
            v = self.m.F[f]
            d = 1/(np.linalg.norm(self.m.Q[v] - np.array(co), axis=1) + 1e-4)**2
            W[i] = d @ self.m.W[v]/d.sum()
        return W

    def part(self, Q, F, W=None, tag=None):
        """A part modelled standing, brought into the pose by its weights; W may name one bone."""
        Q = np.asarray(Q, float)
        if isinstance(W, str):
            b, W = W, np.zeros((len(Q), len(self.names)))
            W[:, self.ix[b]] = 1
        elif W is None:
            W = self.near(Q)
        F = [list(f) for f in F]
        C = np.array([Q[f].mean(0) for f in F])
        a = np.array([sum(np.cross(Q[f[i]], Q[f[(i + 1) % len(f)]]) for i in range(len(f))) for f in F])
        if ((C - Q.mean(0))*a).sum() < 0:                                # faces look outwards
            F = [f[::-1] for f in F]
        m = Mesh(Q, Q, W, F, tag)
        m.P = bend(m, self.names, self.O, self.R, self.T, 0)
        return m

    def along(self, Q, a, b):
        a, b = self.O[a], self.O[b]
        return (Q - a) @ unit(b - a)

    def wrist(self, Q, s="L"):
        """Distance up the forearm from the wrist."""
        return (self.O["Hand" + s] - Q) @ unit(self.O["Hand" + s] - self.O["Forearm" + s])

    def finger(self, m):
        """Which finger each vertex is on (0 for the hand) and how far out, in bones from the knuckle."""
        W = np.stack([sum(m.W[:, self.ix[f"f{d}{i}L"]] for i in "123") for d in "12345"], 1)
        k = W.argmax(1)
        L = np.zeros(len(m.Q))
        for d in range(5):
            j = [self.J[f"l-finger-{d + 1}-{i}"] for i in "1234"]
            on = (k == d) & (W.max(1) > .02)
            q = m.Q[on]
            best, val = np.full(len(q), 9e9), np.zeros(len(q))
            for i in range(3):
                e = j[i + 1] - j[i]
                t = (q - j[i]) @ e/(e @ e)
                t = np.clip(t, -9 if i == 0 else 0, 9 if i == 2 else 1)
                dd = np.linalg.norm(q - j[i] - t[:, None]*e, axis=1)
                val = np.where(dd < best, i + t, val)
                best = np.minimum(best, dd)
            L[on] = val
        L[W.max(1) < .3] = np.minimum(L[W.max(1) < .3], .4)
        return np.where(W.max(1) > .02, k + 1, 0), L

    def leg(self, Q):
        """Height, angle round the leg from the front (positive outwards) and angle from the back, on either leg."""
        y = np.abs(Q[:, 1])
        h, k, a = (self.O[b + "L"] for b in ("Thigh", "Shin", "Foot"))
        z = Q[:, 2]
        t = np.clip((z - k[2])/(h[2] - k[2]), 0, 1.2)
        u = np.clip((z - a[2])/(k[2] - a[2]), 0, 1)
        cy = np.where(z > k[2], k[1] + (h[1] - k[1])*t, a[1] + (k[1] - a[1])*u)
        cx = np.where(z > k[2], k[0] + (h[0] - k[0])*t, a[0] + (k[0] - a[0])*u) - .012*np.sin(np.pi*np.clip(u, 0, 1))*(z < k[2])
        return z, np.arctan2(y - cy, Q[:, 0] - cx), np.arctan2(y - cy, -(Q[:, 0] - cx))


def lip(m, d, on=None):
    """Turns the free edge of a sheet inwards by d, so that it reads as cloth or foam of that thickness."""
    n, R = m.normals(), m.rim()
    if on is not None:
        R = [(a, b) for a, b in R if on[a] and on[b]]
    vs = sorted({a for e in R for a in e})
    ix = {a: len(m.P) + i for i, a in enumerate(vs)}
    d = np.broadcast_to(d, len(m.P))[vs][:, None]
    F = m.F + [[b, a, ix[a], ix[b]] for a, b in R]
    return Mesh(np.concatenate([m.P, m.P[vs] - n[vs]*d]), np.concatenate([m.Q, m.Q[vs]]), np.concatenate([m.W, m.W[vs]]), F, np.concatenate([m.tag, np.full(len(R), 99)]))


def swell(m, d, P=None):
    m = m.copy()
    m.P = m.P + m.normals(P)*np.broadcast_to(d, len(m.P))[:, None]
    return m


def merge(ms):
    n, F = 0, []
    for m in ms:
        F += [[i + n for i in f] for f in m.F]
        n += len(m.P)
    return Mesh(np.concatenate([m.P for m in ms]), np.concatenate([m.Q for m in ms]), np.concatenate([m.W for m in ms]), F, np.concatenate([m.tag for m in ms]))


# --- outlines, in standing coordinates; the same functions cut the cloth and paint its edges
PAD = lambda B, Q: (lambda z, f, b: box2(b*.078, z - .712, .062, .138, .026))(*B.leg(Q))
KNEE = lambda B, Q: (lambda z, f, b: box2(f*.062, z - .520, .056, .100, .034))(*B.leg(Q))
COLLAR = lambda Q: 1.574 - .13*(Q[:, 0] + .02) - Q[:, 2]
BOOT = .222
HEM = lambda Q: 1.176 + .10*np.clip(np.abs(Q[:, 1]) - .10, 0, 1) + .010*(1 - step(-.05, .08, Q[:, 0]))


def vest_edge(Q, front):
    """Inside of the buoyancy aid's outline: hem, armholes and neck, each about in metres."""
    y, z = np.abs(Q[:, 1]), Q[:, 2]
    f = np.interp(z, [1.20, 1.285, 1.305, 1.335, 1.375, 1.42, 1.47, 1.60], [.40, .235, .176, .146, .128, .121, .118, .116])
    b = np.interp(z, [1.20, 1.285, 1.305, 1.340, 1.385, 1.43, 1.47, 1.60], [.40, .235, .172, .140, .121, .115, .115, .116])
    a = (f*front + b*(1 - front) - y)*.85
    nf = (np.hypot(y/.066, np.minimum(z - 1.55, 0)/.125) - 1)*.066
    nb = (np.hypot(y/.066, np.minimum(z - 1.56, 0)/.075) - 1)*.066
    n = nf*front + nb*(1 - front)
    return smin(smin(z - HEM(Q), a, .03), n, .012)


SIDE = .014                                                              # the side panels run fore and aft of this plane
FOAM_F = lambda Q: smin(smin(np.interp(Q[:, 2], [1.26, 1.30, 1.36, 1.44, 1.50], [.170, .142, .118, .108, .104]) - np.abs(Q[:, 1]), Q[:, 0] - .050, .02), 1.462 - Q[:, 2], .02)
FOAM_B = lambda Q: smin(smin(np.interp(Q[:, 2], [1.26, 1.30, 1.36, 1.44, 1.50], [.160, .131, .112, .104, .100]) - np.abs(Q[:, 1]), -.012 - Q[:, 0], .02), 1.478 - Q[:, 2], .02)
STRAP_Y = .121                                                           # where the vest's shoulder ends and the sleeve's colour begins
POCKET = lambda Q: box2(Q[:, 1], Q[:, 2] - 1.268, .098, .050, .014)


def suit(B):
    m = B.m
    b = np.array(B.names)[m.W.argmax(1)]
    f0 = [f[0] for f in m.F]
    s = m.keep(~np.char.startswith(b[f0].astype(str), "f") & (m.centre(m.Q)[:, 2] < 1.62))
    s = s.trim(COLLAR(s.Q))
    s = s.trim(np.where(np.abs(s.Q[:, 1]) > .34, B.wrist(s.Q*[1, 0, 1] + np.abs(s.Q)*Y), 1) - .010)
    s = s.trim(s.Q[:, 2] - (BOOT - .035))
    # neoprene bridges the small forms of the body
    t = step(.80, .92, s.Q[:, 2])*(1 - step(.30, .55, B.w(s, "UpperArmL", "UpperArmR", "ForearmL", "ForearmR")))
    s.P = s.smooth(16, .5, pin=1 - t)
    s.P = s.smooth(3, .5)
    s = swell(s, .0035)
    for lv in (0, .007):                                                                   # hiking pads and knees stand proud
        for fn in (PAD, KNEE):
            s, _ = s.cut(fn(B, s.Q) - lv)
    s = swell(s, .0100*bump(PAD(B, s.Q), .007) + .0022*bump(KNEE(B, s.Q), .007))
    return lip(s, .0035, s.Q[:, 2] > 1.50)


def hands(B):
    """Left glove, the fingertips it leaves bare and its wrist strap."""
    m = B.m
    b = np.array(B.names)[m.W.argmax(1)].astype(str)
    f0 = [f[0] for f in m.F]
    s = m.keep(np.char.startswith(b[f0], "f") & np.char.endswith(b[f0], "L") | np.isin(b[f0], ["HandL", "TwistL", "ForearmL"]))
    s = s.trim(.052 - B.wrist(s.Q))
    d, L = B.finger(s)
    h = np.where(d == 0, .05, (np.where(d == 1, 1.62, 1.50) - L)*.024)
    tips = s.trim(.008 - h)
    g = s.trim(h)
    g = swell(g, .0016 + .0012*step(.012, .03, B.wrist(g.Q)))
    g.P = g.smooth(1, .4)
    st = g.trim(box2(B.wrist(g.Q) - .012, 0*g.Q[:, 0], .0135, 1, .001))
    st = lip(swell(st, .0020), .002)
    return lip(g, .0022), tips, st


def vest(B):
    m = B.m
    ok = (m.Q[:, 2] > 1.12) & (m.Q[:, 2] < 1.60) & (np.abs(m.Q[:, 1]) < .27)
    b = np.array(B.names)[m.W.argmax(1)]
    ok &= ~np.isin(b, ["Head"])
    s = m.keep([ok[f].all() for f in m.F])
    s.P = s.smooth(6)
    s = s.split()
    S = s.smooth(34)
    n = s.normals(S)
    d = np.maximum(((s.P - S)*n).sum(1), 0)
    s.P = S + n*(s.smooth(10, A=d[:, None])[:, 0] + .003)[:, None]
    fr = lambda Q: step(-.012, .040, Q[:, 0] - .02*step(1.42, 1.5, Q[:, 2]))
    nq = s.normals(s.Q)
    edge = lambda q: vest_edge(q.Q, fr(q.Q))
    s = s.trim(np.minimum(edge(s), .10*(.62 - B.w(s, "UpperArmL", "UpperArmR"))))
    s.P = s.smooth(3)
    for lv in (.005, .014):
        s, _ = s.cut(edge(s) - lv)
    foam = lambda q: np.where(q.Q[:, 0] > SIDE, FOAM_F(q.Q), FOAM_B(q.Q))
    s, _ = s.cut(s.Q[:, 0] - SIDE)
    for lv in (0, .008, .020):
        s, _ = s.cut(foam(s) - lv)
    for lv in (0, .005):
        s, _ = s.cut(np.where(s.Q[:, 0] > .05, POCKET(s.Q), -.05) - lv)
    f, e = foam(s), edge(s)
    t = .006*bump(e, .005) + np.where(s.Q[:, 0] > SIDE, .029, .026)*bump(np.minimum(f, e*1.6), .030) + np.where(s.Q[:, 0] > .05, .0045*bump(POCKET(s.Q), .005), 0)
    t += .005*step(1.40, 1.46, s.Q[:, 2])*bump(e, .014)                                    # padded shoulders
    P0 = s.P.copy()
    s = swell(s, t)
    s.P = s.smooth(1, .5)
    # soft parts move with the trunk only
    c, sp = B.ix["Chest"], B.ix["Spine"]
    w = np.clip(s.W[:, sp] + s.W[:, B.ix["Hips"]], 0, 1)
    s.W[:] = 0
    s.W[:, sp], s.W[:, c] = w, 1 - w
    s.W = s.smooth(6, A=s.W)
    C = s.centre(s.Q)
    s.tag = np.where(np.where(C[:, 0] > SIDE, FOAM_F(C), FOAM_B(C)) > 0, np.where(C[:, 0] > SIDE, 1, 2), np.where(C[:, 2] > 1.40, 3, 4))   # front, back, shoulder, side
    # belt round the foot of it
    belt = s.trim(box2(s.Q[:, 2] - (HEM(s.Q) + .024), 0*s.Q[:, 0], .0125, 1, .001))
    belt.W = belt.W.copy()
    belt = lip(swell(belt, .0022), .0022)
    belt.tag[:] = 5
    return lip(s, .012), belt


def ring(points, k):
    """Resamples the convex outline of 2-D points at k even angles about its middle."""
    p = points[np.lexsort((points[:, 1], points[:, 0]))]

    def chain(p):
        o = []
        for a in p:
            while len(o) > 1 and (o[-1][0] - o[-2][0])*(a[1] - o[-2][1]) - (o[-1][1] - o[-2][1])*(a[0] - o[-2][0]) <= 0:
                o.pop()
            o.append(a)
        return o[:-1]
    h = np.array(chain(p) + chain(p[::-1]))
    c = (h.min(0) + h.max(0))/2
    out = []
    for t in np.arange(k)*2*math.pi/k:
        d, best = np.array([math.cos(t), math.sin(t)]), 0
        for a, b in zip(h, np.roll(h, -1, 0)):
            e = b - a
            den = d[0]*e[1] - d[1]*e[0]
            if abs(den) > 1e-12:
                r = ((a - c)[0]*e[1] - (a - c)[1]*e[0])/den
                q = ((a - c)[0]*d[1] - (a - c)[1]*d[0])/den
                if r > 0 and -1e-6 <= q <= 1 + 1e-6:
                    best = max(best, r)
        out.append(best)
    return c, np.array(out)


def loft(rings, close0=False, close1=False):
    n = len(rings[0])
    V = np.concatenate(rings)
    F = [[i*n + k, i*n + (k + 1) % n, (i + 1)*n + (k + 1) % n, (i + 1)*n + k] for i in range(len(rings) - 1) for k in range(n)]
    if close0:
        V = np.concatenate([V, rings[0].mean(0)[None]])
        F += [[(k + 1) % n, k, len(V) - 1] for k in range(n)]
    if close1:
        V = np.concatenate([V, rings[-1].mean(0)[None]])
        F += [[(len(rings) - 1)*n + k, (len(rings) - 1)*n + (k + 1) % n, len(V) - 1] for k in range(n)]
    return V, F


def boot(B, K=20):
    m = B.m
    on = (m.Q[:, 1] > .08) & (m.Q[:, 2] < .40)
    E = m.edges()
    E = E[on[E].all(1)]
    a, b = m.Q[E[:, 0]], m.Q[E[:, 1]]
    piv = np.array([.088, 0, .140])
    secs = [((x, 0, 0), 0) for x in (.2205, .215, .204, .188, .166, .142, .115)] + [(piv, f) for f in (0, 15, 30, 45, 60, 75, 90)] + [((0, 0, z), 90) for z in (.160, .182, .204, BOOT)]
    R = []
    for i, (p, f) in enumerate(secs):
        f = math.radians(f)
        n, up = np.array([-math.cos(f), 0, math.sin(f)]), np.array([math.sin(f), 0, math.cos(f)])
        da, db = (a - p) @ n, (b - p) @ n
        hit = da*db < 0
        q = a[hit] + (b[hit] - a[hit])*(da[hit]/(da[hit] - db[hit]))[:, None]
        if f > 0:                                                                          # only the side of the pivot the heel is on
            q = q[(q - piv) @ up < .035] if f < 1.5 else q
        c, r = ring(np.stack([q[:, 1], q @ up], 1), K)
        r = r + .0065
        t = np.arange(K)*2*math.pi/K
        if i < 7:                                                                          # a rounded toe box in place of five toes
            u = np.clip((.2205 - p[0])/.055, 0, 1)
            w = (.030 + .016*math.sqrt(u), .016 + .012*u)
            r = np.maximum(r, 1/((np.abs(np.cos(t))/w[0])**2.6 + (np.abs(np.sin(t))/w[1])**2.6)**(1/2.6))
            c = c*[1, 0] + [0, max(c[1], w[1] + .001)]
        base = np.asarray(p, float) - np.asarray(p, float) @ up*up
        base[1] = 0
        q = base + np.outer(c[0] + r*np.cos(t), Y) + np.outer(c[1] + r*np.sin(t), up)
        if i < 13:
            q[:, 2] = np.maximum(q[:, 2], .001)
        R.append(q)
    R.insert(0, R[0].mean(0) + (R[0] - R[0].mean(0))*.80 + np.array([.0055, 0, 0]))
    R.insert(0, R[0].mean(0) + (R[0] - R[0].mean(0))*.55 + np.array([.0030, 0, 0]))
    V, F = loft(R, close0=True)
    s = B.part(V, F)
    s.P = s.Q.copy()
    s.P = s.smooth(2, .5)
    # rubber sole, standing a little proud all round
    lo = s.P[s.P[:, 2] < .030]
    c, r = ring(lo[:, :2], 44)
    t = np.arange(44)*2*math.pi/44
    rows = []
    for g, z in ((-.010, .0190), (.0026, .0170), (.0044, .0135), (.0044, .0010), (.0012, -.0050)):
        q = np.stack([c[0] + (r + g)*np.cos(t), c[1] + (r + g)*np.sin(t), np.full(44, z)], 1)
        q[:, 2] += .010*step(.13, .235, q[:, 0])**1.5 + .012*(1 - step(.03, .10, np.abs(q[:, 0] - .055)))*(z < 0)*.35
        rows.append(q)
    V, F = loft(rows[::-1], close0=True)
    so = B.part(V, F)
    s.Q = s.P.copy()
    s.P[:, 2] += .010*step(.13, .235, s.P[:, 0])**1.5
    s.Q = s.P.copy()
    s = s.trim(s.Q[:, 2] - .008)
    s.P = bend(s, B.names, B.O, B.R, B.T, 0)
    # the strap across the instep
    d = STRAP(s.Q)
    st = s.trim(np.minimum(box2(d, 0*d, .0155, 1, .001), s.Q[:, 2] - .020))
    st = lip(swell(st, .0025), .0025)
    return lip(s, .0045, s.Q[:, 2] > .15), so, st


STRAP = lambda Q: (Q - np.array([.080, 0, .118])) @ unit(np.array([.66, 0, -.75]))


# --- head
CAPZ = lambda x: 1.7135 + .235*x                                         # height of the cap's edge


def hairline(Q, tied=False):
    x, z = Q[:, 0], Q[:, 2]
    lo = [1.634, 1.644, 1.670, 1.720, 1.722, 1.714, 1.712, 1.712] if tied else [1.630, 1.638, 1.664, 1.722, 1.722, 1.690, 1.680, 1.684]
    lo = np.interp(x, [-.03, .008, .018, .024, .068, .074, .080, .10], lo)
    return np.minimum(np.minimum((z - lo)*.8, .106 - x + (z - 1.70)*.25), np.where((x > .010) & (x < .078) & (np.abs(Q[:, 1]) > .0805), -.01, 1))


def head(B):
    m = B.m
    b = np.array(B.names)[m.W.argmax(1)]
    ok = np.isin(b, ["Head", "Neck", "Chest", "ClavL", "ClavR"])
    ok &= COLLAR(m.Q) < .035
    m = m.copy()
    m.cuv = list(B.uv.reshape(-1, 4, 2))
    s = m.keep([ok[f].all() for f in m.F])
    return swell(s, .0075*step(0, .020, hairline(s.Q)) - .006*step(.002, .012, COLLAR(s.Q)))


def cap(B, K=48):
    from mathutils import Vector
    c = np.array([.056, 0])
    t = np.arange(K)*2*math.pi/K
    rim = []
    for a in t:
        d = np.array([math.cos(a), math.sin(a)])
        r = 0
        for dz in (0, .012, .024):                                       # clear of the hair all the way up
            z = CAPZ(c[0] + d[0]*.09) + dz
            o = np.array([*(c + d*.25), z])
            hit = B.tree.ray_cast(Vector(o), Vector((-d[0], -d[1], 0)))
            if hit[0] and not (abs(hit[0][1]) > .081 and dz == 0):
                r = max(r, .25 - hit[3])
        rim.append(r + .0105)
    rim = np.array(rim)
    for _ in range(4):
        rim = (np.roll(rim, 1) + rim*2 + np.roll(rim, -1))/4
    top = 1.8305
    rows = []
    for e in np.linspace(0, 1, 11)[:-1]:
        w = e*math.pi/2
        r, h = math.cos(w)**.66, math.sin(w)**.95
        x, y = c[0] - .004*h + rim*r*np.cos(t), rim*r*np.sin(t)
        z0 = CAPZ(c[0] + rim*np.cos(t))
        f = .004*np.clip(np.cos(t), 0, 1)*math.sin(2*w)                  # the front panels stand up a little
        rows.append(np.stack([x + f, y, z0*(1 - h) + top*h], 1))
    V, F = loft(rows, close1=True)
    V[-1] = [c[0] - .004, 0, top + .0004]
    dome = B.part(V, F, "Head")
    dome = lip(dome, .003)
    btn = B.part(*ball((c[0] - .004, 0, top + .001), (.0065, .0065, .0035), 8, 4), "Head")
    # brim
    A = np.linspace(-1.02, 1.02, 23)
    top_, F2 = [], []
    U = np.linspace(0, 1, 7)
    for u in U:
        for a in A:
            r = np.interp(a % (2*math.pi), np.append(t, 2*math.pi), np.append(rim, rim[0])) - .001
            x, y = c[0] + r*math.cos(a), r*math.sin(a)
            k = math.sqrt(max(0, 1 - (a/1.02)**2))
            L = .078*k**.9*u
            z = CAPZ(x) + .001 - .20*L - 3.2*(y*y - (r*math.sin(1.02))**2*0)*(.25 + .75*u)*.55 - .6*L*L
            top_.append([x + L, y*(1 + .03*u), z])
    n = len(A)
    F2 = [[i*n + k, (i + 1)*n + k, (i + 1)*n + k + 1, i*n + k + 1] for i in range(len(U) - 1) for k in range(n - 1)]
    V2 = np.array(top_)
    bt = B.part(V2, F2, "Head")
    if bt.normals()[len(V2)//2, 2] < 0:
        bt.F = [f[::-1] for f in bt.F]
    nb = bt.normals()
    lowr = bt.copy()
    lowr.P = bt.P - nb*.0032
    lowr.F = [f[::-1] for f in bt.F]
    e = bt.rim()
    N_ = len(bt.P)
    brim = merge([bt, lowr])
    brim.F += [[b_, a_, a_ + N_, b_ + N_] for a_, b_ in e]
    brim.tag = np.array([2]*len(bt.F) + [3]*len(bt.F) + [2]*len(e))
    return dome, btn, brim


def ball(c, r, k=12, n=8):
    rows = [np.stack([c[0] + r[0]*math.sin(a)*np.cos(np.arange(k)*2*math.pi/k), c[1] + r[1]*math.sin(a)*np.sin(np.arange(k)*2*math.pi/k), np.full(k, c[2] + r[2]*math.cos(a))], 1)
            for a in np.linspace(math.pi, 0, n + 1)[1:-1]]
    V, F = loft(rows, True, True)
    V[-2], V[-1] = [c[0], c[1], c[2] - r[2]], [c[0], c[1], c[2] + r[2]]
    return V, F


def sweep(path, w, h, up=Z, close=True, k=None):
    """A flat strip (k None) or a round cord with k sides along a path."""
    P = np.asarray(path, float)
    T_ = unit(np.gradient(P, axis=0))
    rows = []
    for p, t, h in zip(P, T_, np.broadcast_to(h, len(P))):
        s = unit(np.cross(up, t))
        u = np.cross(t, s)
        if k:
            a = np.arange(k)*2*math.pi/k
            rows.append(p + np.outer(np.cos(a)*w, s) + np.outer(np.sin(a)*h, u))
        else:
            rows.append(p + np.array([s*a*w/2 + u*b*h/2 for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]))
    return loft(rows, close, close)


LENS = lambda Y_, Z_: smin(-smin(-smin(.0335*(1 - np.hypot(np.abs((np.abs(Y_) - .0335)/.0335)**1.25, np.abs((Z_ - 1.6905)/.0215)**1.25)**.8)*.75, 9, .001),
                                 -(.0075 - np.hypot(np.maximum(np.abs(Y_) - .022, 0), Z_ - 1.7010)), .004), 9, .001)


def glasses(B):
    """Wraparound racing glasses: dark lenses in half a frame, arms over the ears and a keeper cord."""
    from mathutils import Vector
    ys, zs = np.linspace(-.0705, .0705, 27), np.linspace(1.664, 1.716, 11)
    sheet = lambda y, z: .1685 - 5.6*y*y - 42*np.abs(y)**3 - .10*(1.70 - z) + 0*y
    V = np.array([[sheet(y, z), y, z] for z in zs for y in ys])
    for v in V:                                                          # never inside the cheeks or the brow
        hit = B.tree.ray_cast(Vector((.4, v[1], v[2])), Vector((-1, 0, 0)))
        if hit[0]:
            v[0] = max(v[0], hit[0][0] + .0035)
    n = len(ys)
    F = [[i*n + k, i*n + k + 1, (i + 1)*n + k + 1, (i + 1)*n + k] for i in range(len(zs) - 1) for k in range(n - 1)]
    g = B.part(V, F, "Head")
    g.P = g.smooth(3)
    g = g.trim(LENS(g.Q[:, 1], g.Q[:, 2]))
    rim = lambda Q: np.where(Q[:, 2] > 1.6895 + .0105*(1 - step(.008, .020, np.abs(Q[:, 1]))), LENS(Q[:, 1], Q[:, 2]) - .0034, .01)
    g, _ = g.cut(rim(g.Q))
    fr = rim(g.centre(g.Q)) < 0
    lens, frame = g.keep(~fr), g.keep(fr)
    frame = lip(swell(frame, .0012), .0042)
    lens = lip(lens, .0020)
    arms = []
    for s in (1, -1):
        y = .0675
        p = np.array([[sheet(.0655, 1.700) + .0005, .0640, 1.6985], [.1330, .0715, 1.7010], [.105, .0795, 1.7065], [.080, .0835, 1.711], [.055, .0860, 1.7155], [.035, .0850, 1.7135], [.020, .0835, 1.7030], [.012, .0815, 1.688]])
        p[:, 1] *= s
        V_, F_ = sweep(p, .0024, np.array([.0075, .0068, .0055, .0048, .0046, .0046, .0042, .0036]))
        arms.append(B.part(V_, F_, "Head"))
    cord = np.array([[.012, .0815, 1.688], [-.004, .0745, 1.668], [-.026, .058, 1.656], [-.042, .032, 1.650], [-.047, 0, 1.648]])
    cord = np.concatenate([cord, cord[-2::-1]*[1, -1, 1]])
    cord += unit(cord - [.05, 0, 1.66])*[.007, .007, 0]*np.sin(np.linspace(0, math.pi, len(cord)))[:, None]**.5
    V_, F_ = sweep(cord, .0019, .0019, k=5)
    arms.append(B.part(V_, F_, "Head"))
    fr = merge([frame] + arms)
    return lens, fr


def eyes(B):
    r = []
    for s in ("l", "r"):
        V, F = ball((0, 0, 0), (.0122,)*3, 10, 7)
        V = V[:, [2, 1, 0]]*[1, -1, 1]
        r.append(B.part(V + B.J[s + "-eye"] + [.0010, 0, 0], F, "Head"))
    return merge(r)


def watch(B, sleeve):
    """A start timer over the left sleeve."""
    d = lambda q: B.wrist(q.Q) - .078
    band = sleeve.trim(np.where(sleeve.Q[:, 1] > .3, box2(d(sleeve), 0*sleeve.Q[:, 0], .0105, 1, .001), -1))
    band = lip(swell(band, .0022), .0022)
    # case: on the back of the wrist
    F0, H = B.R["TwistL"] @ B.N["TwistL"], B.R["HandL"] @ B.N["HandL"]
    y = F0[:, 1]
    back = unit(-H[:, 0] - (-H[:, 0] @ y)*y)
    x = np.cross(y, back)
    o = band.P[np.argmax((band.P - band.P.mean(0)) @ back)]
    c = band.P.mean(0)
    c = c + back*((o - c) @ back) 
    rows = []
    k = 24
    a = (np.arange(k) + .5)*2*math.pi/k
    sq = lambda e: np.sign(e)*np.abs(e)**.62
    for r, h in ((.95, -.004), (1, -.001), (1, .0055), (.93, .0082), (.80, .0088)):
        rows.append(c + np.outer(sq(np.cos(a))*.0200*r, x) + np.outer(sq(np.sin(a))*.0185*r, y) + back*h)
    V, F = loft(rows, close1=True)
    W = np.zeros((len(V), len(B.names)))
    W[:, B.ix["TwistL"]] = 1
    Q = (V - B.T["TwistL"]) @ B.R["TwistL"] + B.O["TwistL"]
    case = Mesh(V, Q, W, F)
    return band, case, (c, x, y, back)


def mirror(m, B):
    sw = [B.ix[n[:-1] + ("R" if n[-1] == "L" else "L")] if n[-1] in "LR" and n[:-1] else B.ix[n] for n in B.names]
    return Mesh(m.P*[1, -1, 1], m.Q*[1, -1, 1], m.W[:, sw], [f[::-1] for f in m.F], m.tag)


def buckle(B, belt):
    """Side-release buckle in the middle of the belt."""
    d = belt.P - belt.P.mean(0)
    i = np.argmin(np.abs(belt.Q[:, 1]) + 9*(belt.Q[:, 0] < .05) + np.abs(belt.Q[:, 2] - HEM(belt.Q) - .024))
    c, out = belt.P[i], belt.normals()[i]*[1, 0, 1]
    out = unit(out)
    up = np.cross(out, Y)
    a = (np.arange(20) + .5)*2*math.pi/20
    sq = lambda e: np.sign(e)*np.abs(e)**.45
    rows = [c + np.outer(sq(np.cos(a))*.026*r, Y) + np.outer(sq(np.sin(a))*.0165*r, up) + out*h for r, h in ((1, -.002), (1, .0045), (.90, .0068))]
    V, F = loft(rows, close1=True)
    if Mesh(V, V, V, F).normals()[-1] @ out < 0:
        F = [f[::-1] for f in F]
    W = np.repeat(belt.W[i:i + 1], len(V), 0)
    return Mesh(V, np.repeat(belt.Q[i:i + 1], len(V), 0) + (V - c), W, F), (c, Y, up)


def dress(B):
    """Every part by name. Paired parts are made once for the left and mirrored after they are unwrapped."""
    s = suit(B)
    g, tips, st = hands(B)
    v, belt = vest(B)
    bu, B.buckle = buckle(B, belt)
    b, so, bs = boot(B)
    dome, btn, brim = cap(B)
    lens, frame = glasses(B)
    band, case, B.watch = watch(B, s)
    return dict(suit=s.trim(s.Q[:, 1]), glove=g, tips=tips, gstrap=st, boot=b, sole=so, bstrap=bs, vest=v, belt=belt, buckle=bu, head=head(B),
                cap=dome, button=btn, brim=brim, lens=lens, frame=frame, eyes=eyes(B), band=band, case=case)


PAIRED = ("suit", "glove", "tips", "gstrap", "boot", "sole", "bstrap")


# ---------------------------------------------------------------- fewer triangles
def to_blender(m, name="tmp"):
    import bpy
    me = bpy.data.meshes.new(name)
    me.from_pydata(m.P.tolist(), [], m.F)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def thin(m, ratio):
    """Fewer triangles; weights and standing points are read back from the full mesh."""
    import bpy
    from mathutils.bvhtree import BVHTree
    o = to_blender(m)
    if m.cuv is not None:
        o.data.uv_layers.new().data.foreach_set("uv", np.concatenate(m.cuv).reshape(-1))
    md = o.modifiers.new("d", "DECIMATE")
    md.ratio = ratio
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh()
    P, F = np.array([v.co[:] for v in me.vertices]), [list(p.vertices) for p in me.polygons]
    cuv = None
    if m.cuv is not None:
        u = np.zeros(len(me.loops)*2)
        me.uv_layers[0].data.foreach_get("uv", u)
        cuv = [u.reshape(-1, 2)[p.loop_start:p.loop_start + p.loop_total] for p in me.polygons]
    e.to_mesh_clear()
    bpy.data.objects.remove(o)
    T_ = [[f[0], f[i], f[i + 1]] for f in m.F for i in range(1, len(f) - 1)]
    tree, A = BVHTree.FromPolygons(m.P.tolist(), T_), np.concatenate([m.Q, m.W], 1)
    R = np.zeros((len(P), A.shape[1]))
    for i, p in enumerate(P):
        co, _, f, _ = tree.find_nearest(p.tolist())
        co, (a, b, c) = np.array(co), (m.P[k] for k in T_[f])
        n = np.cross(b - a, c - a)
        k = max(n @ n, 1e-18)
        w = np.array([np.cross(c - b, co - b) @ n, np.cross(a - c, co - c) @ n, np.cross(b - a, co - a) @ n])/k
        w = np.clip(w, 0, 1)
        R[i] = (w/w.sum()) @ A[T_[f]]
    o = Mesh(P, R[:, :3], R[:, 3:], F)
    o.cuv = cuv
    return o


def seen(parts, B):
    """Drops the faces nobody can see: under the vest, inside gloves, boots, cap and mouth."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    both = {k: (merge([m, mirror(m, B)]) if k in PAIRED else m) for k, m in parts.items()}
    k = np.arange(96) + .5
    ph, th = np.arccos(1 - 2*k/96), math.pi*(1 + 5**.5)*k
    D = np.stack([np.cos(th)*np.sin(ph), np.sin(th)*np.sin(ph), np.cos(ph)], 1)
    trees = {n: BVHTree.FromPolygons(m.P.tolist(), m.F) for n, m in both.items()}
    out = {}
    for name, m in parts.items():
        if name not in ("suit", "tips", "head", "boot", "sole", "vest", "glove", "belt"):
            out[name] = m
            continue
        by = [t for n, t in trees.items() if n not in ("lens", "frame", "buckle", "eyes") and (n != name or name == "head")]
        C, nr = m.centre(m.P), m.normals()
        nf = np.array([unit(nr[f].sum(0)) for f in m.F])
        ok = np.zeros(len(m.F), bool)
        for i in range(len(m.F)):
            pts = [C[i]] + [C[i]*.3 + m.P[v]*.7 for v in m.F[i]]
            for p in pts:
                q = Vector(p + nf[i]*.0008)
                for d in D[(D @ nf[i]) > .12]:
                    if not any(t.ray_cast(q, Vector(d), .6)[0] for t in by):
                        ok[i] = True
                        break
                if ok[i]:
                    break
        for _ in range(2 if name == "suit" else 1):                     # a margin, so nothing opens when he moves
            v = np.zeros(len(m.P), bool)
            v[[a for f, k_ in zip(m.F, ok) if k_ for a in f]] = True
            ok = ok | np.array([v[f].any() for f in m.F])
        out[name] = m.keep(ok)
    return out


# ---------------------------------------------------------------- unwrapping
DENSE = dict(head=1.45, tips=1.5, eyes=.9, glove=1.15, gstrap=1.15, cap=1.1, brim=.95, button=.6, frame=.7, case=2.0, buckle=1.6, belt=1.0, sole=.6, vest=1.12, suit=.92, boot=.95)


def seams(name, m, B):
    """A patch number for every face; edges between patches are cut. None: let Blender project it."""
    C, P = m.centre(m.Q), m.centre(m.P)
    n = np.array([unit(sum(np.cross(m.P[f[i]], m.P[f[(i + 1) % len(f)]]) for i in range(len(f)))) for f in m.F])
    if name == "suit":
        el, wr, sh = B.O["ForearmL"], B.O["HandL"], B.O["UpperArmL"]
        w = np.array([m.W[f][:, [B.ix[b] for b in ("UpperArmL", "ForearmL", "TwistL")]].sum() / len(f) for f in m.F])
        d = np.where(((C - el) @ unit(wr - el) > 0)[:, None], unit(wr - el), unit(el - sh))
        side = unit(np.cross(d, B.N["UpperArmL"][:, 0]))
        a = ((C - el)*side).sum(1) > 0
        z, f, _ = B.leg(C)
        front = np.where(z < .93, np.cos(f) > 0, C[:, 0] > .02)
        return np.where((w > .55) & (C[:, 1] > .17), 2 + a, front*1)
    if name == "vest":
        return (C[:, 0] > SIDE)*1
    if name == "head":
        return np.zeros(len(C), int) - 2                                 # already laid out by hand
    if name == "cap":
        a = np.abs(np.arctan2(C[:, 1], C[:, 0] - .055))
        return np.where(a < 1.05, 0, np.where(C[:, 1] > 0, 1, 2))
    if name == "brim":
        return (n[:, 2] > 0)*1
    if name == "boot":
        return (C[:, 1] > np.interp(C[:, 0], [-.04, .06, .22], [.200, .202, .200]))*1
    return None


def unwrap(parts, B):
    """One atlas for everything but the lenses: patches flattened, scaled to their share of detail and packed."""
    import bpy
    names = [k for k in parts if k != "lens"]
    off, F, pid, lab, P = 0, [], [], [], []
    for i, k in enumerate(names):
        m = parts[k]
        l = seams(k, m, B)
        F += [[a + off for a in f] for f in m.F]
        pid += [i]*len(m.F)
        lab += [-1]*len(m.F) if l is None else l.tolist()
        P.append(m.P)
        off += len(m.P)
    pid, lab, P = np.array(pid), np.array(lab), np.concatenate(P)
    me = bpy.data.meshes.new("atlas")
    me.from_pydata(P.tolist(), [], F)
    o = bpy.data.objects.new("atlas", me)
    bpy.context.scene.collection.objects.link(o)
    me.uv_layers.new(name="UVMap")
    ef = {}
    for j, f in enumerate(F):
        for a, b in zip(f, f[1:] + f[:1]):
            ef.setdefault((min(a, b), max(a, b)), []).append(j)
    for e in me.edges:
        a, b = sorted(e.vertices)
        js = ef.get((a, b), [])
        if len(js) == 2 and lab[js[0]] != lab[js[1]]:
            e.use_seam = True
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o

    def pick(ok):
        me.polygons.foreach_set("select", ok.tolist())
        for x in list(me.edges) + list(me.vertices):
            x.select = False
        me.polygons.foreach_set("select", ok.tolist())
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_mode(type="FACE")
    pick(lab >= 0)
    bpy.ops.uv.unwrap(method="ANGLE_BASED", fill_holes=True, margin=.002)
    bpy.ops.object.mode_set(mode="OBJECT")
    pick(lab == -1)
    bpy.ops.uv.smart_project(angle_limit=math.radians(70), island_margin=.002, area_weight=.3)
    bpy.ops.object.mode_set(mode="OBJECT")
    uv = np.zeros(len(me.loops)*2)
    me.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    st = np.array([p.loop_start for p in me.polygons])
    for j, c in zip(np.flatnonzero(lab == -2), parts["head"].cuv):
        uv[st[j]:st[j] + len(c)] = c
    # islands: faces joined where both corners of an edge agree
    par = list(range(len(F)))

    def root(i):
        while par[i] != i:
            par[i] = par[par[i]]
            i = par[i]
        return i
    at = [dict(zip(f, range(s, s + len(f)))) for f, s in zip(F, st)]
    for (a, b), js in ef.items():
        for j in js[1:]:
            i = js[0]
            if abs(uv[at[i][a]] - uv[at[j][a]]).max() < 1e-6 and abs(uv[at[i][b]] - uv[at[j][b]]).max() < 1e-6:
                par[root(i)] = root(j)
    isl = np.array([root(i) for i in range(len(F))])
    A3, A2 = np.zeros(len(F)), np.zeros(len(F))
    for i, f in enumerate(F):
        u = uv[st[i]:st[i] + len(f)]
        for k in range(1, len(f) - 1):
            A3[i] += np.linalg.norm(np.cross(P[f[k]] - P[f[0]], P[f[k + 1]] - P[f[0]]))/2
            e, g = u[k] - u[0], u[k + 1] - u[0]
            A2[i] += abs(e[0]*g[1] - e[1]*g[0])/2
    for r_ in np.unique(isl):
        ok = isl == r_
        k = math.sqrt(A3[ok].sum()/max(A2[ok].sum(), 1e-12))*DENSE.get(names[pid[np.argmax(ok)]], 1.0)
        ix = np.concatenate([np.arange(st[i], st[i] + len(F[i])) for i in np.flatnonzero(ok)])
        uv[ix] = (uv[ix] - uv[ix].mean(0))*k*.3 + .5
    me.uv_layers[0].data.foreach_set("uv", uv.reshape(-1))
    pick(lab > -9)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, rotate_method="ANY", scale=True, margin_method="FRACTION", margin=.0028, shape_method="CONCAVE")
    bpy.ops.object.mode_set(mode="OBJECT")
    me.uv_layers[0].data.foreach_get("uv", uv2 := np.zeros(len(me.loops)*2))
    uv = uv2.reshape(-1, 2)
    bpy.data.objects.remove(o)
    out, k = {}, 0
    for i, n in enumerate(names):
        m = parts[n]
        m.uv = [uv[st[k + j]:st[k + j] + len(f)] for j, f in enumerate(m.F)]
        m.isl = isl[k:k + len(m.F)]
        k += len(m.F)
    l = parts["lens"]
    l.uv = [np.zeros((len(f), 2)) for f in l.F]
    print("atlas filled", round(float(sum(abs(((u[1:-1] - u[0])*(u[2:] - u[0])[:, ::-1] @ [1, -1]).sum())/2 for n in names for u in parts[n].uv)), 3))
    return names


# ---------------------------------------------------------------- painting
SIZE = 2048
VEST0, PANEL0 = (.800, .170, .110), (.114, .353, .420)                    # sRGB the tinted parts are painted in; js/rig.js swaps them for each boat's colours


def noise(p, f=1.0, seed=0):
    """Smooth value noise, 0 to 1."""
    p = np.asarray(p, np.float32)*np.float32(f) + 37.3 + seed*11.7
    i = np.floor(p).astype(np.int64)
    t = p - i
    t = t*t*(3 - 2*t)
    out = np.zeros(len(p), np.float32)
    for k in range(8):
        o = np.array([k & 1, k >> 1 & 1, k >> 2])
        j = i + o
        h = (j[:, 0]*73856093 ^ j[:, 1]*19349663 ^ j[:, 2]*83492791) & 0xffffffff
        h = (h ^ (h >> 13))*1274126177 & 0xffffffff
        w = np.where(o, t, 1 - t).prod(1)
        out += w*((h ^ (h >> 16)) & 0xffff)/65535
    return out


def fbm(p, f, n=3, seed=0):
    return sum(noise(p, f*2**k, seed + k)/2**k for k in range(n))/sum(1/2**k for k in range(n))


def line(d, w, soft=.0004):
    return 1 - step(w/2 - soft, w/2 + soft, np.abs(d))


def dash(a, pitch, fill=.68):
    t = np.abs((a/pitch) % 1 - .5)*2
    return step(1 - fill - .18, 1 - fill + .18, t)


def folds(a, lam, p, warp=.55, seed=0):
    """Soft creases across a, 0 in the valleys and 1 on the ridges."""
    t = a/lam + warp*2*(noise(p, 16, seed) - .5) + warp*(noise(p, 41, seed + 1) - .5)
    return (.5 + .5*np.cos(2*math.pi*t))**.7


def picture(kind, text=None):
    """Prints: the wave-and-sun mark from the sail, or a word."""
    from PIL import Image, ImageDraw, ImageFont
    if kind == "mark":
        im = Image.new("L", (512, 400), 0)
        d = ImageDraw.Draw(im)
        d.ellipse((290, 28, 392, 112), fill=255)
        for k, w in ((0, 40), (1, 33), (2, 26)):
            t = np.linspace(0, 1, 60)
            x, y = 256 + (t - .5)*(470 - k*110), 180 + k*78 + np.sin(t*9.4 + k)*22
            d.line(list(zip(x, y)), fill=255, width=w, joint="curve")
            for q in (0, -1):
                d.ellipse((x[q] - w/2, y[q] - w/2, x[q] + w/2, y[q] + w/2), fill=255)
    else:
        f = ImageFont.load_default(160)
        b = f.getbbox(text)
        im = Image.new("L", (b[2] - b[0] + 20, b[3] - b[1] + 20), 0)
        ImageDraw.Draw(im).text((10 - b[0], 10 - b[1]), text, fill=255, font=f, stroke_width=4, stroke_fill=255)
    return np.asarray(im, np.float32)/255


def stamp(img, u, v, w):
    """The picture w metres wide, centred at u = v = 0, v upwards."""
    H, W = img.shape
    x, y = (u/w + .5)*W - .5, (.5 - v/(w*H/W))*H - .5
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    out = np.zeros(len(u), np.float32)
    ok = (i >= 0) & (j >= 0) & (i < W - 1) & (j < H - 1)
    i, j, a, b = i[ok], j[ok], (x - np.floor(x))[ok], (y - np.floor(y))[ok]
    out[ok] = img[j, i]*(1 - a)*(1 - b) + img[j, i + 1]*a*(1 - b) + img[j + 1, i]*(1 - a)*b + img[j + 1, i + 1]*a*b
    return out


def raster(parts, names, W=SIZE):
    """For every texel: which face, and the corner weights."""
    tri, cor, pid, V, off = [], [], [], [], 0
    for k, n in enumerate(names):
        m = parts[n]
        c = m.cuv if m.cuv is not None else [np.zeros((len(f), 2)) for f in m.F]
        for f, u, g in zip(m.F, m.uv, c):
            for i in range(1, len(f) - 1):
                tri.append([f[0] + off, f[i] + off, f[i + 1] + off])
                cor.append(np.concatenate([u[[0, i, i + 1]], g[[0, i, i + 1]]], 1))
                pid.append(k)
        off += len(m.P)
        V.append(np.concatenate([m.P, m.Q, m.normals(), m.normals(m.Q)], 1))
    isl = np.concatenate([[m.isl[j]]*(len(f) - 2) for m in (parts[n] for n in names) for j, f in enumerate(m.F)])
    tri, cor, pid, V = np.array(tri), np.array(cor), np.array(pid), np.concatenate(V).astype(np.float32)
    px = cor[:, :, :2]*[W, -W] + [0, W] - .5
    who, bc = np.full((W, W), -1, np.int32), np.zeros((W, W, 3), np.float32)
    lo, hi = np.floor(px.min(1) - .8).astype(int).clip(0, W - 1), np.ceil(px.max(1) + .8).astype(int).clip(0, W - 1)
    for t in range(len(tri)):
        a, b, c = px[t]
        d = (b[0] - a[0])*(c[1] - a[1]) - (b[1] - a[1])*(c[0] - a[0])
        if abs(d) < 1e-9:
            continue
        (x0, y0), (x1, y1) = lo[t], hi[t]
        x, y = np.arange(x0, x1 + 1)[None, :], np.arange(y0, y1 + 1)[:, None]
        w1 = ((x - a[0])*(c[1] - a[1]) - (y - a[1])*(c[0] - a[0]))/d
        w2 = ((b[0] - a[0])*(y - a[1]) - (b[1] - a[1])*(x - a[0]))/d
        w0 = 1 - w1 - w2
        h = [np.linalg.norm(q)/abs(d) for q in (c - b, a - c, b - a)]     # weight that one texel is worth, for a little overlap
        s = np.minimum(np.minimum(w0/h[0], w1/h[1]), w2/h[2])
        sub = who[y0:y1 + 1, x0:x1 + 1]
        ok = (s >= 0) | (s > -.75) & (sub < 0)
        sub[ok] = t
        bc[y0:y1 + 1, x0:x1 + 1][ok] = np.stack([w0, w1, w2], 2)[ok]
    on = who >= 0
    t, w = who[on], bc[on]
    A = np.einsum("ni,nij->nj", w, V[tri[t]])
    C = np.einsum("ni,nij->nj", w, cor[t][:, :, 2:]).astype(np.float32)
    return on, pid[t], isl[t], A, C


class Paint:
    """Colour in sRGB, roughness, height in metres and the two tint masks, for the texels of one part."""

    def __init__(self, P, Q, N, NQ, C):
        self.P, self.Q, self.N, self.NQ, self.C = P, Q, N, NQ, C
        n = len(P)
        self.col, self.rough, self.h = np.zeros((n, 3), np.float32), np.full(n, .7, np.float32), np.zeros(n, np.float32)
        self.vest, self.panel = np.zeros(n, np.float32), np.zeros(n, np.float32)

    def fill(self, c, k=1.0, rough=None, tint=None):
        """Lays colour c (0 to 255) over the part with cover k; tint names the mask it belongs to."""
        k = np.broadcast_to(np.asarray(k, np.float32), len(self.col))
        c = np.asarray(c, np.float32)/255 if tint is None else np.asarray(VEST0 if tint == "vest" else PANEL0, np.float32)*np.float32(c)
        self.col = self.col*(1 - k[:, None]) + c*k[:, None]
        if rough is not None:
            self.rough = self.rough*(1 - k) + rough*k
        self.vest, self.panel = self.vest*(1 - k) + (tint == "vest")*k, self.panel*(1 - k) + (tint == "panel")*k

    def shade(self, k):
        self.col = self.col*np.asarray(k, np.float32)[:, None]

    def seam(self, d, a, on=1.0, thread=(120, 126, 132), w=.0052):
        """Flatlock seam: a flat raised ladder of thread along d = 0, measured by a."""
        c = line(d, w)*on
        self.h += (.00055*np.exp(-(d/.0024)**2) - .0007*np.exp(-(d/.0009)**2))*on
        self.fill(thread, c*(.20 + .38*dash(a + d*.8, .0030, .5)))

    def stitch(self, d, a, on=1.0, thread=(138, 142, 146), pitch=.0042):
        self.h -= .00045*np.exp(-(d/.0012)**2)*on
        self.fill(thread, line(d, .0011)*dash(a, pitch)*on*.75)


def around(u, v, w, h):
    """A length to count stitches by, round a rectangle's edge."""
    return np.where(np.abs(u)/w > np.abs(v)/h, v, u)


def paint_suit(p, B):
    Q, y = p.Q, p.Q[:, 1]
    z, f, b = B.leg(Q)
    sh, el, wr = B.O["UpperArmL"], B.O["ForearmL"], B.O["HandL"]
    du, df = unit(el - sh), unit(wr - el)
    low = (Q - el) @ df > 0
    ax = np.where(low[:, None], df, du)
    along = np.where(low, (Q - el) @ df, (Q - el) @ du)                     # from the elbow, positive towards the hand
    rad = Q - el - along[:, None]*ax
    R = np.linalg.norm(rad, axis=1)
    rad = unit(rad)
    pit = unit((sh + wr)/2 - el)
    under = np.array([0, -.45, -1.])
    und = unit(under - (ax @ under)[:, None]*ax)
    au = np.arccos(np.clip((rad*und).sum(1), -1, 1))
    top = np.maximum(smin(y - STRAP_Y, z - 1.262, .01), np.minimum(y - .222, z - 1.03))
    col = COLLAR(Q)
    arm = step(.0, .004, np.minimum(y - .16, z - 1.03))*(top > 0)

    p.fill((39, 41, 46), rough=.80)                                         # long-john hikers
    grain = noise(Q, 900)
    p.h += .00006*grain
    # sleeves and shoulders: the boat's colour, charcoal under the arms
    t = step(-.0005, .0005, top)
    p.fill(.92, t, .74, "panel")
    d = (au - 1.02)*np.minimum(R, .06)
    d = np.where(y > .19, d, .05)
    p.fill((50, 53, 58), t*(1 - step(-.0004, .0004, d)), .78)
    p.seam(d, along, t)
    d2 = along + .118                                                       # a sewn ring above the elbow, with two printed bars
    p.fill((214, 218, 220), t*arm*(line(along + .150, .0035) + line(along + .143, .0016)).clip(0, 1)*step(1.05, 1.10, au), .6)
    out = np.cross(und, ax)
    lat = unit(np.array([.25, 1, .5]) - (ax @ np.array([.25, 1, .5]))[:, None]*ax)
    s = np.cross(ax, lat)
    p.fill((226, 230, 232), t*arm*stamp(B.mark, (rad*s).sum(1)*R, -along - .186, .046)*((rad*lat).sum(1) > .2), .5)
    # armhole of the long john
    p.h += .0011*bump(-top, .003)*(z > 1.02)
    p.fill((24, 25, 28), step(0, .0004, -top)*line(top + .004, .008), .6)
    p.stitch(top + .0085, z + y, (z > 1.1)*1.0)
    # collar: smooth-skin neoprene
    c = 1 - step(.036, .037, col)
    p.fill((27, 28, 31), c, .46)
    p.seam(col - .037, y*1.0 + Q[:, 0], 1.0)
    p.h -= .0006*np.exp(-((col - .006)/.0015)**2)
    # legs: outer stripe, inner seam, knees, seat
    leg = 1 - step(1.01, 1.03, z)
    r = np.interp(z, [.1, .2, .35, .52, .75, .95], [.045, .045, .058, .062, .082, .11])
    d = (f - 1.50)*r + .10*np.clip(z - .80, 0, 1)
    p.fill(1.0, line(d, .0105)*leg, .7, "panel")
    for e in (-.0062, .0062):
        p.seam(d + e, z, leg, w=.003)
    p.seam((f + 1.45)*r, z, leg*(z < .84))
    su, sv = Q[:, 1], z - .905
    d = np.where(Q[:, 0] < .02, box2(su, sv, .162, .118, .055), -.02)
    p.fill((42, 44, 49), step(0, .0005, d), .88)
    p.h += .00022*step(0, .001, d)*(np.sin(su*2*math.pi/.0045)*np.sin(sv*2*math.pi/.0045))
    p.seam(d, around(su, sv, .162, .118), (z < 1.03)*1.0)
    d = KNEE(B, Q)
    ku, kv = f*.062, z - .520
    k = step(0, .0005, d)
    p.fill((45, 47, 51), k, .66)
    dots = np.maximum(np.cos(ku*2*math.pi/.0066)*np.cos(kv*2*math.pi/.0066), 0)
    p.h += .0004*dots**.6*step(.006, .009, d)
    p.fill((62, 65, 70), k*step(.35, .6, dots)*step(.006, .009, d)*.6)
    p.seam(d - .003, around(ku, kv, .056, .1), 1.0)
    for e in (-.030, .030):                                                 # darts, so the knee is cut bent
        p.h -= .0008*np.exp(-((kv - e - .10*np.abs(ku))/.0022)**2)*step(.008, .02, d)
    d = PAD(B, Q)
    pu, pv = b*.078, z - .712
    k = step(0, .0005, d)
    p.fill((49, 51, 56), k, .84)
    p.h += k*.00016*np.sign(np.sin(pu*2*math.pi/.0034)*np.sin(pv*2*math.pi/.0034))
    inn = step(.011, .015, d)
    p.h += inn*.0044*np.abs(np.sin(math.pi*(pu/.0345 + .5)))**.45           # battens under the cloth
    p.fill((25, 26, 29), k*(1 - step(.0085, .0090, d)), .6)
    p.stitch(d - .0070, around(pu, pv, .062, .138), 1.0)
    p.stitch(d - .0125, around(pu, pv, .062, .138), 1.0, (90, 94, 98))
    p.fill((190, 194, 196), k*stamp(B.mark, pu, pv + .108, .030)*.9, .5)
    # creases where he bends, and the pull of the cloth between them
    cp = np.clip((rad*(pit - (ax @ pit)[:, None]*ax)).sum(1), 0, 1)
    e = arm*np.exp(-(along/.055)**2)*step(.15, .8, cp)
    p.h -= .0030*e*(1 - folds(along, .0185, Q))
    e = arm*np.exp(-((along + .02)/.13)**2)
    p.h -= .0011*e*(1 - folds(along + (rad @ X)*.05, .034, Q, .8, 3))
    e = np.exp(-((z - .52)/.05)**2)*step(.2, .85, np.cos(b))
    p.h -= .0032*e*(1 - folds(z, .019, Q, .5, 5))
    e = np.exp(-((z - .50)/.17)**2)*(1 - step(.9, 1.15, z))
    p.h -= .0009*e*(1 - folds(z + ku*.35, .040, Q, .9, 7))*step(-.012, -.002, -KNEE(B, Q))*step(-.012, -.002, -PAD(B, Q))
    g = z - (.905 + .42*y)                                                  # across the hip
    e = np.exp(-(g/.055)**2)*step(-.02, .05, Q[:, 0])*(y > .01)
    p.h -= .0032*e*(1 - folds(g, .023, Q, .5, 9))
    e = np.exp(-((z - 1.10)/.06)**2)*(top < 0)
    p.h -= .0020*e*(1 - folds(z + .25*np.abs(y)*np.sign(Q[:, 0] - .03), .027, Q, .6, 11))
    a0 = np.array([.03, .205, 1.33])
    q = Q - a0
    rr = np.linalg.norm(q, axis=1)
    e = np.exp(-(rr/.085)**2)*(top > 0)
    p.h -= .0028*e*(1 - folds(np.arctan2(q[:, 2], q[:, 1])*.05, .021, Q, .5, 13))
    p.h += .0010*(fbm(Q*[1, 1, .6], 26, 2, 20) - .5)
    # wear and water
    p.shade(1 + .16*(fbm(Q, 9, 3, 30) - .5) + .10*(grain - .5) + 26*np.clip(p.h, -.002, .002))
    wet = 1 - step(.20, .55, z + .12*(fbm(Q, 14, 2, 31) - .5))
    p.shade(1 - .16*wet)
    p.rough = np.clip(p.rough - .26*wet + .10*(fbm(Q, 30, 2, 33) - .5), .3, 1)


def fingers(B, Q):
    """Nearest finger bone for points on the open hand: finger 1 to 5, distance along in bones, place across the bone, bone length."""
    best = np.full(len(Q), 9e9)
    d, L, lat, dorsal = np.zeros(len(Q), int), np.zeros(len(Q)), np.zeros(len(Q)), np.zeros(len(Q))
    palm = B.N["HandL"][:, 0]
    for k in range(1, 6):
        j = [B.J[f"l-finger-{k}-{i}"] for i in "1234"]
        for i in range(3):
            e = j[i + 1] - j[i]
            t = (Q - j[i]) @ e/(e @ e)
            c = np.clip(t, 0 if i else -.6, 1 if i < 2 else 1.6)
            r = Q - j[i] - c[:, None]*e
            q = np.linalg.norm(r, axis=1)
            ok = q < best
            pn = palm if k > 1 else unit(palm*.35 - B.N["HandL"][:, 2]*.9)
            pn = unit(pn - (pn @ unit(e))*unit(e))
            best[ok], d[ok], L[ok] = q[ok], k, (i + t)[ok]
            lat[ok], dorsal[ok] = (r @ np.cross(unit(e), pn))[ok], -(r @ pn)[ok]
    return d, L, lat, dorsal, best


def paint_glove(p, B, strap=False):
    Q = p.Q
    H = B.N["HandL"]
    q = (Q - B.O["HandL"]) @ H                                              # out of the palm, along the hand, towards the thumb
    d, L, lat, dor, _ = fingers(B, Q)
    w = B.wrist(Q)
    if strap:
        p.fill(.95, 1, .7, "panel")
        v = w - .012
        p.h += .00012*np.sin(v*2*math.pi/.0026)
        p.fill((26, 27, 30), step(.0100, .0106, np.abs(v)), .7)
        tab = step(-.001, .0, q[:, 2] - .008)*(p.NQ @ H[:, 0] < .2)
        p.fill((30, 31, 34), tab, .8)
        p.stitch(q[:, 2] - .0115, v, tab)
        p.shade(1 + .12*(noise(Q, 700) - .5))
        return
    on = (d == 1)*1.0
    palm = p.NQ @ H[:, 0]
    side = np.where(d == 1, p.NQ @ unit(H[:, 0]*.5 - H[:, 2]*.8), palm)
    s = (side + .05)*.010                                                   # roughly metres from the edge of the palm
    p.fill((37, 39, 43), 1, .80)                                            # stretch back
    p.h += .00008*noise(Q, 800)
    k = step(-.0005, .0005, s)
    p.fill((78, 77, 76), k, .93)                                            # amara palm
    p.h += .0005*k
    r1 = box2(q[:, 1] - .070, q[:, 2] - .012, .034, .034, .012)
    r2 = np.where((d == 1) | (d == 2), .02 - np.abs(L - .9)*.02, -.01)
    pa = step(0, .0006, np.maximum(r1, r2))*k         # second layer where the sheet runs
    p.fill((60, 59, 59), pa, .90)
    p.stitch(np.maximum(r1, r2) - .0018, q[:, 1] + q[:, 2], k)
    p.seam(s, L*.03 + q[:, 1], 1.0, (96, 100, 104), .004)
    back = 1 - step(-.35, -.15, side)
    for c in (.35, .95):                                                    # ribs over the knuckles
        p.h -= .0009*back*np.exp(-(((L - c)*.03)/.0016)**2)*(d > 1)
    p.fill((205, 209, 211), back*stamp(B.mark, -q[:, 2]*1.0 + .002, q[:, 1] - .058, .030), .5)
    hem = np.where(d == 1, 1.62, 1.50) - L
    p.stitch(hem*.024 - .0035, lat*1.0 + dor, 1.0, (110, 114, 118), .003)
    p.h -= .0012*(1 - folds(q[:, 1] + .3*q[:, 2], .0125, Q, .6, 4))*k*np.exp(-((q[:, 1] - .055)/.04)**2)
    p.seam(w - .046, q[:, 2] + q[:, 0], 1.0, (96, 100, 104), .004)
    p.shade(1 + .22*(fbm(Q, 40, 3, 5) - .5) + 30*np.clip(p.h, -.0015, .0015))
    p.rough = np.clip(p.rough + .08*(noise(Q, 90) - .5), .3, 1)


def paint_tips(p, B):
    Q = p.Q
    d, L, lat, dor, r = fingers(B, Q)
    tone = B.tone*255
    p.fill(tone, 1, .55)
    p.fill(tone*[1.0, .84, .80], step(2.35, 2.95, L)*.55)                    # fingertips are redder
    knk = np.exp(-((L - 1.98)/.13)**2)*step(0, .004, dor)
    p.fill(tone*[.93, .80, .76], knk*.7)
    p.h -= .0005*knk*(1 - folds(L*.022, .0024, Q, .3))
    for c in (1.0, 2.0):                                                    # creases inside the joints
        k = np.exp(-(((L - c)*.022)/.0010)**2)*step(0, .004, -dor)
        p.h -= .0006*k
        p.fill(tone*[.80, .62, .58], k*.6)
    wd = np.where(d == 1, .0070, np.where(d == 5, .0044, .0056))
    n = box2(lat, (L - 2.70)*.022, wd, .0066, .0032)
    n = np.where(dor > .002, n, -.01)
    k = step(-.0002, .0003, n)
    p.fill(tone*[1.05, .93, .92], k, .32)
    p.fill((236, 222, 210), k*step(2.93, 2.96, L), .4)
    p.h += .0003*k - .0005*line(n, .0008)
    p.shade(1 + .10*(fbm(Q, 70, 3, 2) - .5))


def paint_vest(p, B):
    Q, y, z = p.Q, p.Q[:, 1], p.Q[:, 2]
    front = Q[:, 0] > SIDE
    fr = step(-.012, .040, Q[:, 0] - .02*step(1.42, 1.5, z))
    e, f = vest_edge(Q, fr), np.where(front, FOAM_F(Q), FOAM_B(Q))
    ay = np.abs(y)
    p.fill((29, 30, 33), 1, .86)                                            # stretch sides: spacer mesh
    s = Q[:, 0] + ay
    m = np.maximum(np.cos(s*2*math.pi/.0052)*np.cos(z*2*math.pi/.0052), 0)
    side = (f < 0) & (z < 1.40)
    p.h -= .0004*m*side
    p.fill((14, 14, 16), .7*m*side)
    v = z - 1.243                                                       # adjusting strap across the gap
    k = line(v, .019)*side
    p.fill((60, 62, 66), k, .65)
    p.h += k*(.0014 + .00012*np.sin(v*2*math.pi/.0024))
    k = box2(Q[:, 0] - .030, v, .010, .0135, .002)*side
    p.fill((20, 20, 22), step(0, .0006, k), .38)
    p.h += .0026*bump(k, .002)
    k = step(1.405, 1.41, z)*(f < 0)                                        # shoulders: padded neoprene and a reflective tab
    p.fill((34, 35, 39), k, .72)
    tab = k*step(1.4625, 1.463, z)*(1 - step(1.492, 1.4925, z))
    p.fill((186, 190, 192), tab*(ay < .3), .36)
    for c in (1.4645, 1.4905):
        p.stitch(z - c, y, k, (90, 94, 98))
    p.stitch(np.abs(ay - (.066 + STRAP_Y)/2) - .017, z + Q[:, 0], k*(1 - tab), (84, 88, 92))
    # foam panels in ripstop, in the boat's colour
    k = step(-.0004, .0004, f)
    p.fill(1.0, k, .58, "vest")
    g = np.minimum(np.abs((y/.0062) % 1 - .5), np.abs((z/.0062) % 1 - .5))
    rip = 1 - step(.0, .10, g)
    p.h += k*.00010*rip
    p.shade(1 + k*(.06*rip - .03))
    gro = np.where(front, np.abs(z - 1.345 - .10*ay**1.5), np.abs(z - 1.305))     # quilting between the foam blocks
    gro = np.where(~front & (z < 1.305), np.minimum(gro, np.abs(ay - .052)), gro)
    puck = folds(np.where(gro == np.abs(ay - .052), z, y), .017, Q, .6, 21)
    p.h -= k*(.0042*np.exp(-(gro/.0055)**2) + .0011*(1 - puck)*np.exp(-(gro/.018)**2)*step(.0, .02, f))
    p.stitch(gro, np.where(gro == np.abs(ay - .052), z, y), k, (70, 30, 24))
    p.h -= k*.0014*(1 - folds(f, .021, Q, 1.2, 22))*np.exp(-(f/.022)**2)     # gathers along the edge
    p.h += k*.0022*(fbm(Q, 20, 2, 23) - .5)
    p.fill((24, 25, 28), line(f, .0062), .7)                                 # piping between foam and stretch
    p.h += .0009*np.exp(-(f/.0024)**2)
    # pocket with a zip
    c = np.where(front, POCKET(Q), -1)
    kp = step(0, .0004, c)
    p.h -= .0010*np.exp(-((c)/.0016)**2)
    p.stitch(c - .0030, around(y, z - 1.268, .098, .05), kp, (80, 30, 24))
    v = z - 1.2985
    zk = line(v, .0135)*step(.004, .0045, .094 - ay)*front
    p.fill((26, 27, 30), zk, .72)
    p.h -= .0008*zk
    p.fill((92, 95, 99), zk*line(v, .0042)*(.45 + .55*dash(y, .0026, .5)), .35)
    p.h += .0011*zk*line(v, .0042)
    pull = np.maximum(box2(y + .066, v, .0062, .0036, .0015), box2(y + .066, v + .012, .0030, .011, .0014))*front
    p.fill((198, 202, 204), step(0, .0005, pull), .30)
    p.h += .0018*bump(pull, .0014)
    white = (236, 238, 238)
    p.fill(white, k*front*stamp(B.mark, y - .0, z - 1.405, .052), .5)
    p.fill(white, k*front*stamp(B.word, y, z - 1.3685, .092), .5)
    p.fill(white, k*front*stamp(B.word, y - .048, z - 1.236, .046)*.9, .5)
    p.fill(white, k*~front*stamp(B.mark, -y, z - 1.415, .076), .5)
    p.fill(white, k*~front*stamp(B.word, -y, z - 1.352, .130), .5)
    lb = np.where(~front, box2(-y + .088, z - 1.236, .017, .021, .002), -1)
    p.fill((222, 224, 222), step(0, .0004, lb), .6)
    p.fill((60, 62, 66), step(.003, .0034, lb)*line((z % .0056) - .0028, .0018)*(.5 + .5*(noise(Q*[0, 1, 0], 300) > .35)))
    # binding tape round every free edge
    t = 1 - step(.0082, .0086, e)
    p.fill((25, 26, 29), t, .7)
    p.h += t*(.0010 + .00010*np.sin((y + z)*2*math.pi/.0022))
    p.stitch(e - .0068, y + z, 1.0, (92, 96, 100))
    p.shade(1 + .12*(fbm(Q, 11, 3, 25) - .5) + 16*np.clip(p.h, -.004, .003))
    p.rough = np.clip(p.rough + .12*(fbm(Q, 25, 2, 26) - .5), .25, 1)


def paint_belt(p, B):
    v = p.Q[:, 2] - HEM(p.Q) - .024
    a = np.arctan2(p.Q[:, 1], p.Q[:, 0] - .03)*.15
    p.fill((54, 56, 60), 1, .74)
    p.h += .00022*np.sin(v*2*math.pi/.0031)*np.sign(np.sin(a*2*math.pi/.0042))
    p.fill((118, 122, 126), line(np.abs(v) - .0082, .0018)*.8)
    k = step(.078, .079, np.abs(p.Q[:, 1]))*(1 - step(.108, .109, np.abs(p.Q[:, 1])))*(p.Q[:, 0] > .02)
    p.fill((44, 46, 50), k, .8)
    p.stitch(np.abs(np.abs(p.Q[:, 1]) - .0935) - .012, v, (p.Q[:, 0] > .02)*1.0)
    p.shade(1 + .16*(noise(p.Q, 500) - .5))


def paint_buckle(p, B):
    c, u, v = B.buckle
    a, b = (p.P - c) @ u, (p.P - c) @ v
    p.fill((22, 23, 25), 1, .36)
    p.h -= .0012*(line(a - .004, .0016)*(np.abs(b) < .013) + line(np.abs(b) - .0095, .0012)*(np.abs(a) < .02))
    p.h -= .0008*np.exp(-((a + .013)/.004)**2 - (b/.007)**2)
    p.shade(1 + .15*(noise(p.Q, 300) - .5))


def paint_boot(p, B):
    Q, x, z = p.Q, p.Q[:, 0], p.Q[:, 2]
    cy = np.interp(x, [-.04, .06, .22], [.200, .202, .200])
    p.fill((39, 41, 46), 1, .78)
    p.h += .00007*noise(Q, 800)
    # rubber foxing round the foot, higher at toe and heel
    hi = .036 + .016*step(.14, .19, x) + .026*(1 - step(-.035, .02, x))
    d = hi - z
    k = step(0, .0005, d)
    p.fill((27, 28, 30), k, .44)
    p.h += .0011*bump(d, .002)
    p.fill((74, 77, 81), line(d - .006, .0022), .5)
    # grey side panel up to the ankle
    s = smin(smin(.112 - z + .35*np.clip(x - .02, -1, .0), x + .012, .01), .125 - x, .01)
    s = np.minimum(s, z - hi)
    p.fill((70, 73, 78), step(0, .0005, s), .82)
    p.stitch(s - .0022, x + z, 1.0, (130, 134, 138))
    # lacing over the instep
    t = (Q - np.array([.135, 0, .062])) @ unit(np.array([-.72, 0, .70]))
    v = Q[:, 1] - cy
    fr = p.NQ[:, 0]*.6 + p.NQ[:, 2]*.6
    on = step(.25, .45, fr)*step(0, .001, t)*(1 - step(.118, .119, t))
    p.fill((29, 30, 33), on*(np.abs(v) < .013), .85)
    p.seam(np.abs(v) - .0135, t, on, (90, 94, 98), .004)
    for sg in (1, -1):
        zz = np.abs(((t/.026 + (.5 if sg > 0 else 0)) % 1)*2 - 1)*2 - 1
        c = line(v - zz*.0125, .0034)*on
        p.fill((150, 154, 157), c, .7)
        p.h += .0013*c
    # flex ribs behind the ankle, binding at the top
    e = step(.2, .5, -p.NQ[:, 0])*np.exp(-((z - .125)/.028)**2)
    p.h -= .0013*e*(1 - folds(z, .0125, Q, .15))
    e = step(.1, .5, fr)*np.exp(-((z - .135)/.02)**2)*(1 - on)
    p.h -= .0016*e*(1 - folds(t, .014, Q, .4))
    p.fill(1.0, step(BOOT - .0135, BOOT - .013, z), .7, "panel")
    p.stitch(z - BOOT + .0155, Q[:, 1] + x, 1.0)
    p.shade(1 + .18*(fbm(Q, 16, 3, 3) - .5) + 22*np.clip(p.h, -.002, .002))
    wet = 1 - step(.03, .15, z + .05*(fbm(Q, 25, 2, 6) - .5))
    p.rough = np.clip(p.rough - .22*wet, .25, 1)


def paint_sole(p, B):
    x, y, z = p.Q.T
    under = -p.NQ[:, 2] > .6
    p.fill((66, 68, 71), 1, .62)
    p.fill((34, 35, 38), line(z - .0085, .0024)*~under)
    p.h -= .0008*line(z - .0085, .0024)*~under
    zz = np.abs(((y - .2)/.022) % 1 - .5)*.02
    t = ((x + zz)/.0095) % 1
    p.h -= .0016*under*step(.42, .55, np.abs(t - .5)*2)
    p.fill((46, 48, 51), under*step(.42, .55, np.abs(t - .5)*2))
    p.shade(1 + .2*(fbm(p.Q, 20) - .5))


def paint_bstrap(p, B):
    v = STRAP(p.Q)
    p.fill((44, 46, 50), 1, .78)
    p.h += .0002*np.sin(v*2*math.pi/.003)
    p.fill((110, 114, 118), line(np.abs(v) - .0125, .0014)*.7)
    y = p.Q[:, 1] - .2
    p.fill(1.0, box_on(y - .026, v, .014, .0095), .7, "panel")
    p.shade(1 + .14*(noise(p.Q, 600) - .5))


def box_on(u, v, w, h):
    return step(-.0003, .0003, box2(u, v, w, h, .002))


def paint_head(p, B, photo=None, beard=1., brow=1., lip=.50, curl=0, tied=False):
    """photo: another skin than the first sailor's, brought to the same tone. tied: long hair, combed back, without sideburns. Leaves in p.hair where hair grows."""
    Q, (x, y, z), C = p.Q, p.Q.T, p.C
    im = B.skin if photo is None else photo
    # the public-domain skin photo covers the face and neck; elsewhere an even tone
    u, v = C[:, 0]*2048 - 1300 - .5, (1 - C[:, 1])*2048 - 360 - .5
    H, W = im.shape[:2]
    ok = step(2, 30, np.minimum(np.minimum(u, W - 1 - u), np.minimum(v, H - 1 - v)))
    i, j = np.clip(u, 0, W - 2), np.clip(v, 0, H - 2)
    a, b = (i % 1)[:, None], (j % 1)[:, None]
    i, j = i.astype(int), j.astype(int)
    c = (im[j, i]*(1 - a) + im[j, i + 1]*a)*(1 - b) + (im[j + 1, i]*(1 - a) + im[j + 1, i + 1]*a)*b
    base = np.array([.900, .690, .565])
    if photo is not None:
        ok = ok*(1 - .85*step(-.060, -.008, hairline(Q, tied)))             # its own hair stays out of it
        base = np.median(im[620:900, 330:620].reshape(-1, 3), 0)*[1, .99, .98]
    c = c*ok[:, None] + base*(1 - ok[:, None])
    c = c.mean(1, keepdims=True)*.22 + c*.78                                # less candy, more skin
    tan = np.array([.960, .885, .825])
    c = c*tan
    sun = np.exp(-((z - 1.655)/.030)**2)*step(.10, .15, x)                  # nose and cheeks have seen the season
    c *= 1 - sun[:, None]*np.array([.0, .075, .085])
    p.fill(c*255, 1, .50)
    lz, ly = z - 1.6205, np.abs(y)
    lips = (1 - step(.020, .0265, ly))*step(.147, .152, x)*np.exp(-(lz/.0085)**4)
    p.fill(np.array([.655, .420, .370])*255, lips*lip, .42)
    # a day's beard
    be = step(.050, .085, x)*(1 - step(1.632, 1.652, z - .10*np.clip(ly - .035, 0, 1)))*step(1.560, 1.580, z)*(1 - lips)
    be = np.maximum(be, step(.150, .158, x)*np.exp(-((z - 1.6385)/.0055)**2)*(ly < .024)*.9)
    p.fill(np.array([.43, .335, .285])*255, be*beard*(.13 + .20*(noise(Q, 1100) > .60)))
    # hair and brows
    st = noise(Q*[1, 1, .10], 560, 2)*.6 + noise(Q*[1, 1, .15], 230, 3)*.4
    if curl:                                                                # small rings instead of strands
        st = noise(Q, 420, 2)*.55 + noise(Q, 900, 3)*.45
    hl = hairline(Q, tied) + (noise(Q*[1, 1, .2], 300) - .5)*.006
    k = np.maximum(step(.001, .009, hl), step(-.008, .004, hl)*(.30 + .25*(noise(Q*[1, 1, .4], 800) > .5)))
    dark, light = np.array([64, 46, 32.]), np.array([128, 96, 64.])
    hc = dark + (light - dark)*(st**1.4)[:, None]
    p.fill(hc, k, .62)
    p.hair = k.copy()
    p.h += k*.0012*(st - .5)
    by = ly - .0135
    bz = z - (1.7085 + .16*by - 2.6*np.clip(by, 0, 1)**2)
    th = .0042*brow*(1 - .62*np.clip(by/.040, 0, 1))
    brows = step(.0, .004, by)*(1 - step(.036, .044, by))*(1 - step(th*.55, th*1.25, np.abs(bz)))*step(.10, .12, x)
    p.fill(dark*1.15, brows*(.55 + .45*(noise(Q*[1, .3, 1], 900) > .42)), .6)
    p.hair = np.maximum(p.hair, brows*.55)
    p.h += brows*.0006*(noise(Q*[1, .3, 1], 900) - .3)
    pores = noise(Q, 1300)
    p.h += (1 - k)*.00009*pores
    p.shade(1 + (1 - k)*(.05*(pores - .5) + .07*(fbm(Q, 40, 2, 8) - .5)))
    p.rough = np.clip(p.rough + (1 - k)*(.10*(fbm(Q, 60, 2, 9) - .5) - .07*sun), .3, 1)
    ch = (x > .11) & (ly > .035) & (ly < .06) & (z > 1.635) & (z < 1.66)
    B.tone = np.median(p.col[ch], 0)


def paint_cap(p, B, brim=False):
    Q, (x, y, z) = p.Q, p.Q.T
    a = np.arctan2(y, x - .054)
    if brim:
        up = p.NQ[:, 2] > .15
        p.fill((27, 45, 76), 1, .80)
        p.fill((52, 56, 62), ~up*1.0, .85)
        r = np.hypot(x - .02, y*1.12)
        for c in (.150, .162, .174, .186, .198, .210):
            p.stitch(r - c, a*.12, up*1.0, (70, 92, 128))
        p.h += .00008*noise(Q, 900)
        p.shade(1 + .14*(fbm(Q, 30, 2) - .5))
        return
    white = (224, 225, 221)
    p.fill(white, 1, .84)
    tw = np.sin((a*.085 + z)*2*math.pi/.0024)
    p.h += .00007*tw
    r = np.hypot(x - .054, y)
    for c in (0, 1.0472, 2.0944, math.pi, -1.0472, -2.0944):
        d = ((a - c + math.pi) % (2*math.pi) - math.pi)*r
        p.h -= .0009*np.exp(-(d/.0012)**2)
        for e in (-.0034, .0034):
            p.stitch(d + e, z, 1.0, (176, 178, 176))
    for c in (.52, 1.57, 2.62, -.52, -1.57, -2.62):                         # eyelets
        d = np.hypot(((a - c + math.pi) % (2*math.pi) - math.pi)*r, z - 1.796)
        p.fill((196, 198, 196), line(d - .0034, .0022))
        p.fill((60, 62, 64), 1 - step(.0018, .0024, d))
        p.h += .0005*line(d - .0034, .0022)
    v = z - CAPZ(x)
    p.stitch(v - .0045, a*.09, 1.0, (178, 180, 178))
    p.stitch(v - .0170, a*.09, 1.0, (190, 192, 190))
    p.fill((27, 45, 76), stamp(B.mark, y, z - 1.7845, .052)*(x > .1), .7)
    # opening and strap at the back
    b = ((a + 2*math.pi) % (2*math.pi) - math.pi)*r
    o = np.where(v > 0, 1 - np.hypot(b/.034, (v - .010)/.026), -1)*(np.abs(b) < .06)
    p.fill((70, 51, 36), step(0, .03, o)*(v > .0150), .7)
    p.h -= .0022*step(0, .06, o)*(v > .0150)
    p.stitch((o + .12)*.028, b + v, (v > .015)*(np.abs(b) < .06)*1.0, (178, 180, 178))
    p.fill((206, 208, 205), box_on(b, v - .008, .040, .0065), .8)
    p.fill((150, 154, 157), box_on(b - .012, v - .008, .0045, .0075), .3)
    p.h -= .0007*(1 - folds(a*.08 + z*.5, .034, Q, 1.2, 40))*(x < .10)
    p.shade(1 + .06*(fbm(Q, 24, 3) - .5) + .03*(tw*.5) + 30*np.clip(p.h, -.0015, .001))


def paint_eyes(p, B):
    c = np.where(p.Q[:, 1:2] > 0, B.J["l-eye"], B.J["r-eye"]) + [.0010, 0, 0]
    d = unit(p.Q - c)
    a = np.arccos(np.clip(d @ X, -1, 1))
    p.fill((224, 219, 212), 1, .10)
    p.fill((206, 160, 148), step(.7, 1.2, a)*.6)
    ph = np.arctan2(d[:, 2], d[:, 1])
    fib = noise(np.stack([np.cos(ph)*6, np.sin(ph)*6, a*3], 1), 2.5)
    p.fill((74, 96, 106), 1 - step(.46, .50, a))
    p.fill((128, 142, 138), (1 - step(.30, .46, a))*fib)
    p.fill((26, 32, 36), line(a - .47, .06, .02)*.8)
    p.fill((8, 8, 9), 1 - step(.17, .20, a))


def paint_case(p, B):
    c, u, v, up = B.watch
    q = p.P - c
    a, b, h = q @ u, q @ v, q @ up
    p.fill((38, 40, 44), 1, .42)
    k = box2(a, b, .0165, .0150, .005)*(h > .0070)
    p.fill((18, 19, 21), step(0, .0005, k), .16)
    k = box2(a, b, .0135, .0108, .002)*(h > .0070)
    p.fill((160, 172, 160), step(0, .0005, k), .20)
    p.fill((22, 26, 26), step(0, .0005, k)*stamp(B.time, a, b + .0012, .0205), .2)
    p.fill((22, 26, 26), step(0, .0005, k)*(line(b - .0078, .0010)*(np.abs(a) < .010)), .2)


def plain(c, rough, var=.12):
    def f(p, B):
        p.fill(c, 1, rough)
        p.shade(1 + var*(noise(p.Q, 400) - .5))
    return f


PAINT = dict(suit=paint_suit, head=paint_head, glove=paint_glove, gstrap=lambda p, B: paint_glove(p, B, True), tips=paint_tips, vest=paint_vest, belt=paint_belt, buckle=paint_buckle,
             boot=paint_boot, sole=paint_sole, bstrap=paint_bstrap, cap=paint_cap, brim=lambda p, B: paint_cap(p, B, True), button=plain((224, 225, 221), .8),
             frame=plain((25, 26, 29), .38), eyes=paint_eyes, band=plain((28, 29, 32), .55), case=paint_case)


def spread(img, on, n=10):
    """Runs the colours a few texels past the edges of each patch, so that smaller mip levels stay clean."""
    img, on = img.copy(), on.copy()
    for _ in range(n):
        s, c = np.zeros_like(img), np.zeros(on.shape, np.float32)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            o = np.roll(on, d, ax)
            s += np.roll(img, d, ax)*o[..., None]
            c += o
        new = ~on & (c > 0)
        img[new] = s[new]/c[new][:, None]
        on |= new
    return img


def bake_ao(parts, names, B, size=1024, samples=40):
    """How open each point is to the sky, with the whole figure standing in the way."""
    import bpy
    sc = bpy.context.scene
    try:
        bpy.ops.preferences.addon_enable(module="cycles")
    except Exception:
        pass
    keep = sc.render.engine
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising = samples, False
    w = bpy.data.worlds.new("ao")
    old, sc.world = sc.world, w
    w.light_settings.distance = .30
    others = [q for q in sc.objects if not q.hide_render]                    # the boat is built around the same spot
    for q in others:
        q.hide_render = True
    P, F, U, n = [], [], [], 0
    for k in names:
        if k in ("band", "case"):                                            # on one wrist only, and both sleeves share a patch of the picture
            continue
        m = parts[k]
        P.append(m.P)
        F += [[a + n for a in f] for f in m.F]
        U += m.uv
        n += len(m.P)
    a = Mesh(np.concatenate(P), np.concatenate(P), np.zeros((n, 1)), F)
    o = to_blender(a, "bake")
    o.data.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate(U).reshape(-1))
    for f in o.data.polygons:
        f.use_smooth = True
    img = bpy.data.images.new("ao", size, size, float_buffer=True)
    mt = bpy.data.materials.new("ao")
    mt.use_nodes = True
    t = mt.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = img
    mt.node_tree.nodes.active = t
    o.data.materials.append(mt)
    rest = [to_blender(mirror(parts[k], B), "other") for k in PAIRED] + [to_blender(parts["lens"], "other")]
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type="AO", margin=6, use_clear=True)
    px = np.zeros(size*size*4, np.float32)
    img.pixels.foreach_get(px)
    for q in [o] + rest:
        bpy.data.objects.remove(q)
    for q in others:
        q.hide_render = False
    bpy.data.images.remove(img)
    bpy.data.materials.remove(mt)
    sc.world, sc.render.engine = old, keep
    return px.reshape(size, size, 4)[::-1, :, 0]


def paint(parts, names, B, folder):
    from PIL import Image
    B.mark, B.word, B.time = picture("mark"), picture("text", "CATSPAW"), picture("text", "4:58")
    B.skin = np.asarray(Image.open(os.path.join(HERE, "sailor_skin.jpg")).convert("RGB"), np.float32)/255
    on, pid, isl, A, C = raster(parts, names)
    n = on.sum()
    col, rough, h, mv, mp = np.zeros((n, 3), np.float32), np.zeros(n, np.float32), np.zeros(n, np.float32), np.zeros(n, np.float32), np.zeros(n, np.float32)

    def one(k):
        i = pid == k
        p = Paint(A[i, :3], A[i, 3:6], unit(A[i, 6:9]), unit(A[i, 9:12]), C[i])
        PAINT[names[k]](p, B)
        col[i], rough[i], h[i], mv[i], mp[i] = p.col, p.rough, p.h, p.vest, p.panel
    from concurrent.futures import ThreadPoolExecutor
    one(names.index("head"))                                                  # the head first: it sets the skin tone
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(one, sorted((k for k in range(len(names)) if names[k] != "head"), key=lambda k: -(pid == k).sum())))
    # height to tangent-space normals, in real metres
    W = SIZE
    G = lambda v, fill=0: (lambda M: (M.__setitem__(on, v), M)[1])(np.full((W, W) + v.shape[1:], fill, np.float32))
    Hm, Pm, I = G(h), G(A[:, :3]), G(isl.astype(np.float32), -1)
    grads = []
    for ax, sg in ((1, 1), (0, -1)):                                          # along u, along v (upwards)
        a, b = np.roll(Hm, -sg, ax), np.roll(Hm, sg, ax)
        ia, ib = np.roll(I, -sg, ax) == I, np.roll(I, sg, ax) == I
        pa, pb = np.roll(Pm, -sg, ax), np.roll(Pm, sg, ax)
        a, pa = np.where(ia, a, Hm), np.where(ia[..., None], pa, Pm)
        b, pb = np.where(ib, b, Hm), np.where(ib[..., None], pb, Pm)
        L = np.linalg.norm(pa - pb, axis=2)
        grads.append(np.where(L > 1e-5, (a - b)/np.maximum(L, 1e-5), 0)[on])
    nt = unit(np.stack([-np.clip(grads[0], -1.6, 1.6), -np.clip(grads[1], -1.6, 1.6), np.ones(n)], 1))
    ao = np.asarray(Image.fromarray(bake_ao(parts, names, B)).resize((W, W), Image.BILINEAR))[on]
    ao = np.clip(ao, 0, 1)
    ao[np.isin(pid, [names.index(k) for k in ("band", "case")])] = .93
    cav = np.clip(1 + 60*np.minimum(h, 0), .75, 1)
    lit = (.30 + .70*ao**.9)*cav
    col = np.clip(col, 0, 1)*lit[:, None]**.62                                # sRGB values, so a gentler power
    out = lambda v: np.clip(spread(G(v.astype(np.float32)), on)*255 + .5, 0, 255).astype(np.uint8)
    os.makedirs(folder, exist_ok=True)
    save = lambda a, name, size, q: Image.fromarray(a).resize((size, size), Image.LANCZOS).save(os.path.join(folder, name), quality=q, method=6)
    c = out(col)
    c[spread(G(np.ones((n, 1), np.float32)), on, 14)[..., 0] < .5] = 40
    save(c, "sailor_color.webp", W, 84)
    nn = out(nt*.5 + .5)
    nn[(nn == 0).all(2)] = (128, 128, 255)
    save(nn, "sailor_normal.webp", W, 86)
    save(out(np.stack([mv, np.clip(rough, .05, 1), mp], 1)), "sailor_rough.webp", W//2, 86)


# ---------------------------------------------------------------- the finished figure
CRISP = ("sole", "buckle", "case", "brim", "frame", "bstrap", "gstrap", "belt", "lens", "band", "button")
RIG = {"Spine": "Hips", "Chest": "Spine", "Neck": "Chest", "Head": "Neck"}
for _s in "LR":
    RIG.update({k + _s: v + ("" if v in ("Chest", "Hips") else _s) for k, v in
                (("UpperArm", "Chest"), ("Forearm", "UpperArm"), ("Twist", "Forearm"), ("Hand", "Forearm"), ("Thigh", "Hips"), ("Shin", "Thigh"), ("Foot", "Shin"))})


def assemble(parts, names, B, folder):
    """One skinned mesh in two materials on an armature called Sailor. Bones: y along the limb, x to its front (out of the palm on
    the hands, up on the feet). GripL and GripR sit where the held bar runs, y along it towards the thumb."""
    import bpy
    from mathutils import Matrix, Vector
    bones = ["Hips"] + list(RIG)
    P, W, F, U, mat, hard, n = [], [], [], [], [], [], 0
    for k in names + ["lens"]:
        for side, m in enumerate([parts[k], mirror(parts[k], B)] if k in PAIRED else [parts[k]]):
            uv = m.uv if side == 0 else [u[::-1] for u in parts[k].uv]
            w = np.zeros((len(m.P), len(bones)))
            for i, b in enumerate(B.names):
                b = b if b in bones else "Chest" if b.startswith("Clav") else "Hand" + b[-1]
                w[:, bones.index(b)] += m.W[:, i]
            if k in ("suit", "boot", "bstrap", "sole"):                      # boot and leg give way at the ankle together
                for sd in "LR":
                    i = (m.Q[:, 2] < .34) & ((m.Q[:, 1] > 0) == (sd == "L"))
                    t = step(.07, .16, m.Q[i, 2])*(k != "sole")
                    w[i] = 0
                    w[np.ix_(i, [bones.index("Shin" + sd)])], w[np.ix_(i, [bones.index("Foot" + sd)])] = t[:, None], 1 - t[:, None]
            P.append(m.P)
            W.append(w)
            F += [[a + n for a in f] for f in m.F]
            U += list(uv)
            mat += [k == "lens"]*len(m.F)
            hard += [k in CRISP]*len(m.F)
            n += len(m.P)
    P, W = np.concatenate(P), np.concatenate(W)
    # weld the suit along the middle of the body
    key, to = {}, np.arange(n)
    ns = sum(len(parts["suit"].P) for _ in (0, 1)) if names[0] == "suit" else 0
    for i in np.flatnonzero(np.abs(P[:ns, 1]) < 1e-6):
        to[i] = key.setdefault(tuple(np.round(P[i], 6)), i)
        W[to[i]] = (W[to[i]] + W[i])/2
    F = [[int(to[a]) for a in f] for f in F]
    me = bpy.data.meshes.new("SailorBody")
    me.from_pydata(P.tolist(), [], F)
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", np.concatenate(U).reshape(-1))
    me.polygons.foreach_set("material_index", np.array(mat, np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(len(F), bool))
    fn = [f.normal.copy() for f in me.polygons]
    ef = {}
    for j, f in enumerate(F):
        for a, b in zip(f, f[1:] + f[:1]):
            ef.setdefault((min(a, b), max(a, b)), []).append(j)
    for e in me.edges:
        js = ef.get(tuple(sorted(e.vertices)), [])
        if len(js) == 2 and hard[js[0]] and fn[js[0]].dot(fn[js[1]]) < .62:
            e.use_edge_sharp = True

    def tex(name, space):
        im = bpy.data.images.load(os.path.join(folder, name), check_existing=True)
        im.colorspace_settings.name = space
        im.pack()
        return im
    m = bpy.data.materials.new("Sailor")
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes["Principled BSDF"]
    bs.inputs["Metallic"].default_value = 0
    c, nm, ro = (nt.nodes.new("ShaderNodeTexImage") for _ in range(3))
    c.image, nm.image, ro.image = tex("sailor_color.webp", "sRGB"), tex("sailor_normal.webp", "Non-Color"), tex("sailor_rough.webp", "Non-Color")
    nn, sep = nt.nodes.new("ShaderNodeNormalMap"), nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(c.outputs[0], bs.inputs["Base Color"])
    nt.links.new(nm.outputs[0], nn.inputs["Color"])
    nt.links.new(nn.outputs[0], bs.inputs["Normal"])
    nt.links.new(ro.outputs[0], sep.inputs[0])
    nt.links.new(sep.outputs[1], bs.inputs["Roughness"])
    l = bpy.data.materials.new("Lens")
    l.use_nodes = True
    b2 = l.node_tree.nodes["Principled BSDF"]
    b2.inputs["Base Color"].default_value = (.055, .075, .095, 1)
    b2.inputs["Metallic"].default_value, b2.inputs["Roughness"].default_value = .75, .07
    me.materials.append(m)
    me.materials.append(l)
    o = bpy.data.objects.new("SailorBody", me)
    bpy.context.scene.collection.objects.link(o)
    gone = np.setdiff1d(np.arange(n), np.unique(np.concatenate([np.array(f) for f in F])))
    vg = [o.vertex_groups.new(name=b) for b in bones]
    top = np.argsort(-W, 1)[:, :4]
    for i in range(n):
        w = W[i, top[i]]
        w = np.where(w > .012, w, 0)
        for b, x in zip(top[i], w/w.sum()):
            if x:
                vg[b].add([i], float(x), "REPLACE")
    if len(gone):
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.verts.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.verts[i] for i in gone], context="VERTS")
        bm.to_mesh(me)
        bm.free()
    ad = bpy.data.armatures.new("SailorRig")
    rig = bpy.data.objects.new("Sailor", ad)
    bpy.context.scene.collection.objects.link(rig)
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")

    def add(name, at, R, up, size):
        e = ad.edit_bones.new(name)
        e.head, e.tail = at, at + R[:, 1]*size
        M = np.eye(4)
        M[:3, :3], M[:3, 3] = R, at
        e.matrix = Matrix(M.tolist())
        e.length = size
        if up:
            e.parent = ad.edit_bones[up]
    size = dict(Hips=.13, Spine=.17, Chest=.2, Neck=.09, Head=.2, UpperArm=.26, Forearm=.24, Twist=.1, Hand=.09, Thigh=.44, Shin=.44, Foot=.13)
    for b in bones:
        add(b, B.T[b], B.R[b] @ B.N[b], RIG.get(b), size[b if b in size else b[:-1]])
    for sd in "LR":
        c, d = rod(B.T, B.R, B.N, sd)
        H = B.R["Hand" + sd] @ B.N["Hand" + sd]
        add("Grip" + sd, c, basis(d, H[:, 0]), "Hand" + sd, .05)
    bpy.ops.object.mode_set(mode="OBJECT")
    o.parent = rig
    o.modifiers.new("Armature", "ARMATURE").object = rig
    print("sailor", sum(len(f) - 2 for f in F), "triangles", len(me.vertices), "points")
    return rig


def build(folder):
    """Everything: kit, atlas, textures into folder, skinned figure."""
    B = Body()
    parts = seen(dress(B), B)
    for k, q in dict(vest=.36, belt=.45, glove=.62, tips=.36, head=.58, bstrap=.6).items():
        parts[k] = thin(parts[k], q)
    names = unwrap(parts, B)
    paint(parts, names, B, folder)
    return assemble(parts, names, B, folder)


def slim(path, folder):
    """Rewrites the exported .glb: the exporter turns the roughness map into a PNG without its two tint masks, so ours goes in instead,
    and weights and texture coordinates are stored in whole numbers."""
    import json
    import struct
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j, data = json.loads(b[20:20 + n]), b[28 + n:]
    V = [data[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]] for v in j["bufferViews"]]
    for k, im in enumerate(j["images"]):
        V[im["bufferView"]] = open(os.path.join(folder, im["name"] + ".webp"), "rb").read()
        im["mimeType"] = "image/webp"
    for t in j["textures"]:
        if "source" in t:
            t["extensions"] = {"EXT_texture_webp": {"source": t.pop("source")}}
    for m in j["meshes"]:
        for p in m["primitives"]:
            for key, kind, top in (("WEIGHTS_0", np.uint8, 255), ("TEXCOORD_0", np.uint16, 65535)):
                if key in p["attributes"]:
                    a = j["accessors"][p["attributes"][key]]
                    if a["componentType"] == 5126:
                        x = np.frombuffer(V[a["bufferView"]], np.float32).reshape(a["count"], -1)*top
                        r = np.rint(x).clip(0, top)
                        if key == "WEIGHTS_0":
                            r[np.arange(len(r)), r.argmax(1)] += top - r.sum(1)         # still add up to one
                        V[a["bufferView"]] = r.astype(kind).tobytes()
                        a.update(componentType=5121 if kind is np.uint8 else 5123, normalized=True)
                        a.pop("min", 0), a.pop("max", 0)
    out = bytearray()
    for v, d in zip(j["bufferViews"], V):
        out += b"\0"*(-len(out) % 4)
        v.update(byteOffset=len(out), byteLength=len(d))
        out += d
    out += b"\0"*(-len(out) % 4)
    j["buffers"][0]["byteLength"] = len(out)
    t = json.dumps(j, separators=(",", ":")).encode()
    t += b" "*(-len(t) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 28 + len(t) + len(out)) + struct.pack("<II", len(t), 0x4E4F534A) + t + struct.pack("<II", len(out), 0x004E4942) + bytes(out))
