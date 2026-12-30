"""Turns the baked scene into files for the browser: raw arrays and a list for pack.mjs, which squeezes them."""
import json, math, os, subprocess, sys, time
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import bake
from site_ import BEDS, HX1, HY0, HY1, off
import kit, shop, hangar                                     # shop, hangar: for their materials
from kit import MATS, MASK, lin

PLAIN = ("gel", "satin", "matt", "steel", "brass")
SAME = dict(paint="painted", clad="painted", wains="painted", cork="painted")
LMAX = 4.0                                                   # the brightest baked light that fits
CELLS, CELLS3, CELLS4 = (6, 4), (4, 2), (8, 4)
GRID = (CELLS, CELLS, CELLS3, CELLS4)                       # columns and rows of the pictures props, props2, props3, props4
GARDEN = ("garden", "grove", "wood", "beds", "shrubs", "meadow")
parcel = lambda z: 1 if z in STORE else 2 if z in GARDEN else 3 if works(z) else 0      # each has a picture of its own for the scanned models
STORE = ("store", "storeglass")                              # the goods of the chandlery: a parcel of their own, loaded after the rest
works = lambda z: z == "works" or z.startswith("c_")         # the same for the workshop in the boathouse


def corners(o):
    me = o.data
    me.calc_loop_triangles()
    nL = len(me.loops)
    lv = np.empty(nL, int); me.loops.foreach_get("vertex_index", lv)
    P = np.empty(len(me.vertices)*3); me.vertices.foreach_get("co", P); P = P.reshape(-1, 3)
    N = np.empty(nL*3); me.corner_normals.foreach_get("vector", N); N = N.reshape(-1, 3)
    U = np.empty(nL*2); me.uv_layers["uv"].data.foreach_get("uv", U); U = U.reshape(-1, 2)
    U2 = None
    if "light" in me.uv_layers:
        U2 = np.empty(nL*2); me.uv_layers["light"].data.foreach_get("uv", U2); U2 = U2.reshape(-1, 2)
    T = np.empty(len(me.vertices)*4); me.attributes["tint"].data.foreach_get("color", T); T = T.reshape(-1, 4)[:, :3]
    G = np.zeros((len(me.vertices), 3))
    if "light" in me.attributes and me.attributes["light"].data_type == "FLOAT_VECTOR":
        me.attributes["light"].data.foreach_get("vector", G.ravel()) if False else None
        g = np.empty(G.size); me.attributes["light"].data.foreach_get("vector", g); G = g.reshape(-1, 3)
    if "soft" in me.attributes:
        s = np.empty(len(me.vertices)*3); me.attributes["soft"].data.foreach_get("vector", s); N = s.reshape(-1, 3)[lv]
    I = np.empty(len(me.loop_triangles)*3, int); me.loop_triangles.foreach_get("loops", I)
    return P[lv], N, U, U2, T[lv], G[lv], I


def run(OUT, BLEND):
    t0 = time.time()
    bpy.ops.wm.open_mainfile(filepath=f"{OUT}/lit.blend")
    for n in bake.IN + bake.STORE + bake.WORK + bake.OUTSIDE:            # without this the walls and floors would be black
        w = np.zeros(len(bpy.data.objects[n].data.loops)*2)
        if "light" in bpy.data.objects[n].data.uv_layers:
            bpy.data.objects[n].data.uv_layers["light"].data.foreach_get("uv", w)
        assert np.ptp(w) > .2, f"{n} has no place in the light map"
    sc = bpy.context.scene
    RAW = f"{OUT}/raw"
    os.makedirs(RAW, exist_ok=True)
    from PIL import Image
    pm = {}
    for i, st, n in [(i, st, n) for st in (0, 1, 2, 3) for i, n in enumerate(sorted({o["mat"] for o in bpy.data.objects if str(o.get("mat", "")).startswith("p.") and parcel(o["zone"]) == st}))]:      # which file each scanned model uses; how much of it is metal
        assert i < GRID[st][0]*GRID[st][1], "too many scans for one picture"
        m = bpy.data.materials[n]
        diff = next(q.image.filepath for q in m.node_tree.nodes if q.type == "TEX_IMAGE")
        diff = os.path.abspath(bpy.path.abspath(diff))
        b = diff.replace("_diff_1k.jpg", "")
        arm = b + "_arm_1k.jpg"
        met = np.asarray(Image.open(arm).convert("RGB").resize((64, 64)))[..., 2].mean()/255 if os.path.exists(arm) else 0
        pm[st, n] = dict(i=i, diff=diff, nor=b + "_nor_gl_1k.jpg", arm=arm, metal=round(float(met), 2))
    groups, boards = {}, {}
    for o in bpy.data.objects:
        if o.type != "MESH" or "zone" not in o or "copy" in o or o["zone"] == "proxy":
            continue
        z, m = o["zone"], o["mat"]
        P, N, U, U2, T, G, I = corners(o)
        if m[0] == "@" and m not in ("@Emblem", "@Clock", "@Dial_speed", "@Dial_dir", "@Dial_baro"):
            boards[m[1:]] = dict(p=[[round(float(v), 4) for v in (q[0], q[2], -q[1])] for q in P[:4]], l=[round(float(x), 4) for x in G.mean(0)])
            continue
        if m[0] == "@":
            c, n = P.mean(0), N[0]
            boards[m[1:]] = dict(c=[round(float(v), 4) for v in (c[0], c[2], -c[1])], r=round(float(np.linalg.norm(P - c, axis=1).max()), 4), n=[round(float(v), 3) for v in (n[0], n[2], -n[1])], l=[round(float(x), 4) for x in G.mean(0)])
            continue
        d = MATS.get(m, {}) if not m.startswith("p.") else {}
        if m.startswith("p."):
            q, C = pm[parcel(z), m], GRID[parcel(z)]
            if q["i"] is not None:
                U = np.mod(U, 1.0) if (U.min() < -.01 or U.max() > 1.01) else np.clip(U, 0, 1)
                cx, cy = q["i"] % C[0], q["i"]//C[0]
                e = .012
                U = np.c_[(cx + e + U[:, 0]*(1 - 2*e))/C[0], 1 - (cy + e + (1 - U[:, 1])*(1 - 2*e))/C[1]]
            k, ro, me_ = ("props", "props2", "props3", "props4")[parcel(z)], 1.0, q["metal"]
        else:
            k, ro, me_ = SAME.get(m, "plain" if m in PLAIN else m), d.get("rough", 1), d.get("metal", 0)
        if m == "brass":                                     # the hues in the model are those of brass in a photograph; what it reflects by itself is a paler gold
            T = np.clip(T, 0, 1)**.62*1.06
        key = (z, k + ("" if U2 is None or m in ("ground", "pave", "slip") else ".lm"))
        n = len(P)
        groups.setdefault(key, []).append((P, N, U, T, G, I, np.tile([ro, me_], (n, 1)), U2 if U2 is not None else np.zeros((n, 2))))
    out = []
    total = [0, 0]
    for (z, k), parts in sorted(groups.items()):
        P, N, U, T, G, RM, U2 = (np.concatenate([p[i] for p in parts]) for i in (0, 1, 2, 3, 4, 6, 7))
        o, II = 0, []
        for p in parts:
            II.append(p[5] + o)
            o += len(p[0])
        I = np.concatenate(II)
        P = np.c_[P[:, 0], P[:, 2], -P[:, 1]]                # to the axes of the game
        N = np.c_[N[:, 0], N[:, 2], -N[:, 1]]
        lo, hi = P.min(0), P.max(0)
        sp = np.maximum(hi - lo, 1e-6)
        ulo, uhi = U.min(0), U.max(0)
        us = np.maximum(uhi - ulo, 1e-6)
        a = np.zeros(len(P), dtype=[("p", "<u2", 4), ("n", "i1", 4), ("u", "<u2", 2), ("c", "u1", 4), ("l", "u1", 4), ("v", "<u2", 2)])
        a["p"][:, :3] = np.round((P - lo)/sp*65535)
        a["n"][:, :3] = np.round(N/np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)*127)
        a["u"] = np.round((U - ulo)/us*65535)
        if k in ("leaf", "plant"):
            a["c"][:, 0], a["c"][:, 1] = np.round(np.clip(T[:, 0]/2, 0, 1)*255), np.round(np.clip(np.abs(T[:, 1]), 0, 1)*255)
        else:
            a["c"][:, :3] = np.round(np.sqrt(np.clip(T/2.5, 0, 1))*255)
            a["c"][:, 3] = np.round(RM[:, 0]*255)
        a["l"][:, :3] = np.round(np.sqrt(np.clip(G/LMAX, 0, 1))*255)
        a["l"][:, 3] = np.round(RM[:, 1]*255)
        a["v"] = np.round(np.clip(U2, 0, 1)*65535)
        b, inv = np.unique(a, return_inverse=True)
        F = inv.ravel()[I].reshape(-1, 3)
        F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
        name = f"{z}.{k}"
        lm = k.endswith(".lm")
        with open(f"{RAW}/{name}.bin", "wb") as f:
            for q in ("p", "n", "u", "c", "l") + (("v",) if lm else ()):
                f.write(b[q].tobytes())
            f.write(F.astype("<u4").tobytes())
        out.append(dict(name=name, zone=z, mat=k.split(".")[0], lm=int(lm), nv=len(b), nt=len(F), lo=[round(float(v), 5) for v in lo], size=[round(float(v), 5) for v in sp], ulo=[round(float(v), 6) for v in ulo], us=[round(float(v), 6) for v in us]))
        total[0] += len(b); total[1] += len(F)
    print("meshes", len(out), "vertices", total[0], "triangles", total[1], round(time.time() - t0), "s")

    copies = []
    pl = json.loads(sc["places"])
    for n, x, y, a, *q in pl.pop("boats") + pl.pop("afar") + pl.pop("dinghies"):
        copies.append(dict(kind=n, x=x, z=-y, y=q[0] if q else 0, a=round(math.radians(a), 4), **(dict(c=q[1]) if q else {})))
    P3 = lambda p: [round(p[0], 3), round(p[2], 3), round(-p[1], 3)]
    live = pl.pop("live")
    places = {k: P3(v) for k, v in pl.items() if isinstance(v, (list, tuple)) and len(v) == 3}
    places["live"] = P3(live) + [round(math.radians(live[3]), 4)]
    man = dict(meshes=[m for m in out if m["zone"] not in STORE and not works(m["zone"])], boards=boards, copies=copies, places=places, lmax=LMAX, mask=[MASK[0], -(MASK[1] + MASK[3]), MASK[2], MASK[3]], walk=walk(sc, live, RAW))
    store = dict(meshes=[m for m in out if m["zone"] in STORE], mats={})
    own = {m["mat"] for m in store["meshes"]} - {m["mat"] for m in man["meshes"]}      # materials only the goods have
    work = dict(meshes=[m for m in out if works(m["zone"])], mats={})
    print("works", sum(m["nt"] for m in work["meshes"]), "triangles")
    print("store", sum(m["nt"] for m in store["meshes"]), "triangles, own materials", sorted(own))
    texs = {}
    mats = {}
    for m, d in MATS.items():
        if m in ("cork", "wains", "clad", "paint") or d.get("prop"):
            continue
        t, n = d.get("tex"), d.get("tex") or d.get("nor")
        if d.get("pic"):
            n = None
        q = dict(rough=d.get("rough", 1), bump=d.get("bump", 0))
        for k in ("metal", "coat", "two", "glass", "glow"):
            if d.get(k):
                q[k] = d[k]
        if t:
            q["map"] = t
            q["tint"] = [round(x, 3) for x in lin(d["tint"])]
        if n:
            q["nor"] = n
        for x in (t, n):
            if x:
                texs.setdefault(x, {})
        if t:
            texs[t]["c"] = d.get("sat", 1)
        if n:
            texs[n]["n"] = 1
        if d.get("mix"):
            assert m not in own
            q["mix"], q["mixtile"], q["mixtint"], q["tile"] = d["mix"], d["mixtile"], [round(x, 3) for x in lin(d["mixtint"])], d["tile"]
            texs.setdefault(d["mix"], {}).update(c=1, n=1)
        (work["mats"] if m == "works_art" else store["mats"] if m in own else mats)[m] = q
    mats["painted"] = dict(rough=1, bump=.28, nor="rough_wood")
    man["mats"] = mats
    lightmaps(OUT, RAW)
    json.dump(dict(man=man, store=store, work=work, tex={t: dict(q, src=files(t)) for t, q in texs.items()}, props=[p for k, p in pm.items() if k[0] == 0], props2=[p for k, p in pm.items() if k[0] == 1], props3=[p for k, p in pm.items() if k[0] == 2], props4=[p for k, p in pm.items() if k[0] == 3], cells=CELLS, cells3=CELLS3, cells4=CELLS4, leaves=kit.LEAF_PNG, plants=kit.PLANT_PNG, mask=kit.MASK_PNG, dest=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "club"))), open(f"{RAW}/list.json", "w"))
    print("written", round(time.time() - t0), "s")


def files(t):
    b = f"{kit.SRC}/tex/{t}/"
    if os.path.exists(b + "diff.jpg"):
        return dict(c=b + "diff.jpg", n=b + "nor.jpg", r=b + "arm.jpg", ch=1)
    b += t + "_1K-JPG_"
    return dict(c=b + "Color.jpg", n=b + "NormalGL.jpg", r=b + "Roughness.jpg", ch=0)


def lightmaps(OUT, RAW):
    """Fills the gaps, takes out the grain, stores the square root in 8 bits."""
    from PIL import Image
    for k in ("in", "out", "store", "works"):
        a = np.load(f"{OUT}/lm_{k}.npy").astype(float)
        c, m = a[..., :3], a[..., 3] > .5
        # blurs across the image, but not across a step in brightness
        g = np.log(np.maximum(c.mean(-1), 1e-4))
        acc, w = np.zeros_like(c), np.zeros(m.shape)
        R = 3
        for dy in range(-R, R+1):
            for dx in range(-R, R+1):
                s = lambda q: np.roll(q, (dy, dx), (0, 1))
                e = np.exp(-(dx*dx + dy*dy)/5 - ((s(g) - g)/.35)**2)*s(m)*m
                acc += s(c)*e[..., None]
                w += e
        c = np.where(m[..., None], acc/np.maximum(w, 1e-6)[..., None], 0)
        for _ in range(24):                                  # spread into the empty border
            acc, w = np.zeros_like(c), np.zeros(m.shape)
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                q = np.roll(m, (dy, dx), (0, 1))
                acc += np.roll(c, (dy, dx), (0, 1))*q[..., None]
                w += q
            n = ~m & (w > 0)
            c[n] = acc[n]/w[n, None]
            m = m | n
        c[~m] = np.median(c[m], 0)
        q = np.sqrt(np.clip(c/LMAX, 0, 1))*255 + np.random.default_rng(1).uniform(-.4, .4, c.shape)
        Image.fromarray(np.round(np.clip(q, 0, 255)).astype("uint8")[::-1]).save(f"{RAW}/lm_{k}.png")
        print("light map", k, "mean", c.mean().round(3), "max", c.max().round(2))


STEP, X0, X1, Y0, Y1 = .15, -46.95, 40.05, -27.6, 25.2


def walk(sc, live, RAW):
    """Where one can stand: height per cell, or nothing."""
    V, F, o = [], [], 0
    for ob in sc.objects:
        if ob.type != "MESH" or "zone" not in ob or ob["mat"] in ("leaf", "plant", "glass", "glow") or ob["mat"][0] == "@":
            continue
        z = ob["zone"]
        if z.startswith("b_") and ("copy" not in ob or z not in ("b_dinghy",)):
            continue
        me = ob.data
        P = np.empty(len(me.vertices)*3); me.vertices.foreach_get("co", P)
        M = np.array(ob.matrix_world)
        P = P.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
        V.append(P)
        F += [tuple(i + o for i in p.vertices) for p in me.polygons]
        o += len(P)
    T = BVHTree.FromPolygons(np.concatenate(V).tolist(), F)
    nx, ny = round((X1 - X0)/STEP), round((Y1 - Y0)/STEP)
    H = np.full((ny, nx), -9.0)
    CX, CY = np.meshgrid(X0 + (np.arange(nx) + .5)*STEP, Y0 + (np.arange(ny) + .5)*STEP)
    shut = off(CX, CY, BEDS.values()) < .02                  # flower beds and what is too dense to walk through
    for a, b, r in json.loads(sc["block"]):
        shut |= (CX - a)**2 + (CY - b)**2 < r*r
    reach = (CY < 26) & ((CY > -4.5) | (abs(CX) < 9)) & ((CX < 32) & ((CX < 31) | (CY > HY1) | (CY < HY0)) | (CX > 30.9) & (CX < HX1 - .15) & (CY > HY0 + .15) & (CY < HY1 - .15))
    dn = Vector((0, 0, -1))
    ca, sa = math.cos(math.radians(live[3])), math.sin(math.radians(live[3]))
    for j in range(ny):
        for i in range(nx):
            x, y = X0 + (i + .5)*STEP, Y0 + (j + .5)*STEP
            dx, dy = x - live[0], y - live[1]
            u, v = dx*ca + dy*sa, -dx*sa + dy*ca
            if -2.5 < u < 2.9 and abs(v) < .95:              # the boat of the player
                continue
            if shut[j, i] or not reach[j, i]:
                continue
            best = -9
            for e in (0, .037):                              # once more beside it, if this fell through between two planks
                top, z = 3.35, 99.0
                for _ in range(12):
                    h = T.ray_cast(Vector((x + e, y + e, top)), dn)
                    if h[0] is None or h[0].z < .1:           # the bed of the lake below the jetty is no floor
                        break
                    if z - h[0].z > 1.8:
                        best = h[0].z
                    z = h[0].z
                    top = z - .02
                if best > -9:
                    break
            H[j, i] = best
    ok = np.zeros_like(H, bool)
    s = (int((17 - X0)/STEP), int((5.5 - Y0)/STEP))
    st = [s]
    ok[s[1], s[0]] = True
    while st:
        i, j = st.pop()
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = i + di, j + dj
            if 0 <= a < nx and 0 <= b < ny and not ok[b, a] and H[b, a] > .16 and abs(H[b, a] - H[j, i]) < .23:
                ok[b, a] = True
                st.append((a, b))
    e = ok.copy()                                            # keep half a body away from walls and edges
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            e &= np.roll(ok, (dj, di), (0, 1))
    e[0] = e[-1] = False; e[:, 0] = e[:, -1] = False
    seen = np.zeros_like(e)                                  # only what can still be reached
    st = [s]
    assert e[s[1], s[0]], "the start is blocked"
    seen[s[1], s[0]] = True
    while st:
        i, j = st.pop()
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = i + di, j + dj
            if e[b, a] and not seen[b, a]:
                seen[b, a] = True
                st.append((a, b))
    q = np.where(seen, np.clip(np.round((H + .2)/.01), 1, 255), 0).astype("u1")
    q = q[::-1]                                              # the game's z points south
    from PIL import Image
    Image.fromarray(np.where(q > 0, np.clip(q.astype(int)+40, 0, 255), 0).astype("u1")).resize((nx*3, ny*3), 0).save(f"{RAW}/walk.png")
    runs, prev, n = [], None, 0
    for v in q.ravel().tolist():
        if v == prev:
            n += 1
        else:
            if prev is not None:
                runs += [prev, n]
            prev, n = v, 1
    runs += [prev, n]
    print("walk", nx, ny, "free", int(seen.sum()), "runs", len(runs)//2)
    return dict(x=X0, z=-Y1, s=STEP, nx=nx, ny=ny, lo=-.2, q=.01, r=runs)
