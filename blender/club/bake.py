"""Bakes the light that does not move. The sun itself is left out: the game draws it with real shadows; what it sends around the corners is in here.
Two passes: the sky and the lamps directly, then everything after its first bounce. Values are irradiance / pi."""
import json, math, sys, time
import numpy as np
import bpy
from kit import MASK

OX, OY, FLOOR, L, W, H, PITCH = -9.0, 8.5, 1.40, 12.0, 7.5, 2.75, .90
LM_OUT = (1680, 700)                                         # the ground, from above, over the same area as the picture of the paths
LM_IN = (1152, 960)
RECT = dict(floor=(0, 0, 768, 480), n=(0, 490, 576, 132), s=(0, 632, 576, 132), e=(778, 0, 360, 298), w=(778, 306, 360, 298), c0=(586, 612, 384, 162), c1=(586, 782, 384, 162))
T = .16
SHOP = dict(o=(-18.4, 10.0, 1.13), L=7.2, W=6.4, H=2.6, T=.14, top=5.72, size=(1152, 960),      # the chandlery's room, whose ridge runs north
            rect=dict(floor=(0, 0, 504, 448), n=(512, 0, 504, 378), s=(512, 386, 504, 378), c0=(0, 456, 448, 240), c1=(0, 704, 448, 240), e=(456, 772, 340, 178), w=(804, 772, 340, 178)))


WORKS = dict(o=(31.0, 13.0, 1.07), L=7.6, W=9.0, H=2.9, T=.14, top=5.96, size=(1152, 1136), turn=1,      # the boathouse: its front looks west
             rect=dict(floor=(0, 0, 480, 568), c0=(0, 576, 480, 260), c1=(0, 844, 480, 260), n=(488, 0, 480, 376), s=(488, 384, 480, 376), e=(488, 768, 540, 180), w=(488, 952, 540, 180)))


def faces(me):
    n = len(me.polygons)
    N, C = np.empty(n*3), np.empty(n*3)
    me.polygons.foreach_get("normal", N)
    me.polygons.foreach_get("center", C)
    lt = np.empty(n, int)
    me.polygons.foreach_get("loop_total", lt)
    lv = np.empty(len(me.loops), int)
    me.loops.foreach_get("vertex_index", lv)
    V = np.empty(len(me.vertices)*3)
    me.vertices.foreach_get("co", V)
    return N.reshape(-1, 3), C.reshape(-1, 3), lt, lv, V.reshape(-1, 3)


def uv_in(me):
    """Where each corner of the room's walls, floor and ceiling lies in the light map (0..1)."""
    N, C, lt, lv, V = faces(me)
    N, P = np.repeat(N, lt, 0), V[lv] - [OX, OY, FLOOR]
    c = np.repeat(C, lt, 0) - [OX, OY, FLOOR]
    uv = np.zeros((len(lv), 2))
    sl = math.hypot(1, PITCH)
    x, y, z = P.T
    zz = np.clip(z, 0, None)
    k = np.full(len(lv), "floor", dtype="U5")
    k[(N[:, 2] < -.3) & (c[:, 1] < W/2)] = "c0"
    k[(N[:, 2] < -.3) & (c[:, 1] >= W/2)] = "c1"
    side = np.abs(N[:, 2]) < .3
    dn = np.c_[W - T - c[:, 1], c[:, 1] - T, L - T - c[:, 0], c[:, 0] - T]
    wall = np.array(["n", "s", "e", "w"])[np.argmin(np.abs(dn), 1)]
    k[side] = wall[side]
    top = (N[:, 2] > .3) & (c[:, 2] > .5)
    k[top] = wall[top]
    m = dict(floor=(x/L, y/W), c0=(x/L, y*sl/(W/2*sl)), c1=(x/L, (W - y)/(W/2)), n=(x/L, zz/H), s=(x/L, zz/H), e=(y/W, zz/6.2), w=(y/W, zz/6.2))
    for n, (a, b) in m.items():
        q = k == n
        X, Y, w, h = RECT[n]
        uv[q, 0] = (X + 1 + np.clip(a[q], 0, 1)*(w - 2))/LM_IN[0]
        uv[q, 1] = 1 - (Y + 1 + (1 - np.clip(b[q], 0, 1))*(h - 2))/LM_IN[1]
    return uv


def uv_store(me, S=SHOP):
    """The same for the chandlery and the boathouse, whose ridges run away from the door."""
    N, C, lt, lv, V = faces(me)
    N, P, c = np.repeat(N, lt, 0), V[lv] - S["o"], np.repeat(C, lt, 0) - S["o"]
    if S.get("turn"):                                        # x along the front, y into the house
        N, P, c = (np.c_[-q[:, 1], q[:, 0], q[:, 2]] for q in (N, P, c))
    x, y, z = P.T
    k = np.full(len(lv), "floor", dtype="U5")
    k[(N[:, 2] < -.3) & (c[:, 0] < S["L"]/2)] = "c0"
    k[(N[:, 2] < -.3) & (c[:, 0] >= S["L"]/2)] = "c1"
    side = np.abs(N[:, 2]) < .3
    dn = np.c_[S["W"] - S["T"] - c[:, 1], c[:, 1] - S["T"], S["L"] - S["T"] - c[:, 0], c[:, 0] - S["T"]]
    k[side] = np.array(["n", "s", "e", "w"])[np.argmin(np.abs(dn), 1)][side]
    u, v, q = x/S["L"], y/S["W"], np.clip(z, 0, None)
    m = dict(floor=(u, v), c0=(v, u*2), c1=(v, 2 - u*2), n=(u, q/S["top"]), s=(u, q/S["top"]), e=(v, q/(S["H"] + .1)), w=(v, q/(S["H"] + .1)))
    uv = np.zeros((len(lv), 2))
    for n, (a, b) in m.items():
        i = k == n
        X, Y, w, h = S["rect"][n]
        uv[i, 0] = (X + 1 + np.clip(a[i], 0, 1)*(w - 2))/S["size"][0]
        uv[i, 1] = 1 - (Y + 1 + (1 - np.clip(b[i], 0, 1))*(h - 2))/S["size"][1]
    return uv


def uv_out(me):
    _, _, _, lv, V = faces(me)
    return np.c_[(V[lv, 0] - MASK[0])/MASK[2], (V[lv, 1] - MASK[1])/MASK[3]]


IN = ("inside.floor", "inside.plaster", "inside.clad", "inside.wains")
STORE = ("store.boards", "store.lining")
WORK = ("works.boards", "works.lining")
OUTSIDE = ("site.ground", "site.pave", "site.slip")


def dull():
    """Metal has no diffuse light to measure, and would come out black. What is wanted is the light that falls on it."""
    for m in bpy.data.materials:
        for n in m.node_tree.nodes if m.use_nodes else ():
            if n.type == "BSDF_PRINCIPLED" and not n.inputs["Metallic"].is_linked:
                n.inputs["Metallic"].default_value = 0


def remember(OUT):
    """What an earlier bake (lit_base.blend) found out about each mesh, by name: points, light, and its place in the light map."""
    bpy.ops.wm.open_mainfile(filepath=f"{OUT}/lit_base.blend")
    old = {}
    for me in bpy.data.meshes:
        a = me.attributes.get("light")
        if a and a.data_type == "FLOAT_VECTOR":
            P, g = np.empty(len(me.vertices)*3, "f4"), np.empty(len(me.vertices)*3, "f4")
            me.vertices.foreach_get("co", P)
            a.data.foreach_get("vector", g)
            old[me.name] = P, g
    for n in IN + STORE + WORK:
        if n not in bpy.data.objects:
            continue
        me = bpy.data.objects[n].data
        P, w = np.empty(len(me.vertices)*3, "f4"), np.empty(len(me.loops)*2, "f4")
        me.vertices.foreach_get("co", P)
        me.uv_layers["light"].data.foreach_get("uv", w)
        old[n, "map"] = P, w
    return old


def run(OUT, BLEND, again=False, more=False):
    """again: only the shop and what is of metal, in a scene that was lit before. more: only what is new since lit_base.blend, and the ground. "works" among the words: the boathouse's light map too."""
    old = remember(OUT) if more else {}
    q = [int(x) for x in sys.argv[2:] if x.isdigit()]
    spp_v, spp_i = q if len(q) == 2 else (192, 384)
    bpy.ops.wm.open_mainfile(filepath=f"{OUT}/baked.blend" if again else BLEND)
    sc = bpy.context.scene
    dull()
    sc.render.engine = "CYCLES"
    c = sc.cycles
    c.use_adaptive_sampling = False
    c.max_bounces, c.diffuse_bounces, c.transparent_max_bounces, c.sample_clamp_indirect = 7, 6, 12, 6
    c.caustics_reflective = c.caustics_refractive = False
    c.use_denoising = False
    sun = bpy.data.objects["sun"]
    # a plane for the water, dark as the lake
    if not again:
        bpy.ops.mesh.primitive_plane_add(size=300, location=(0, -149.9, 0))
        wm = bpy.data.materials.new("lake")
        wm.use_nodes = True
        next(n for n in wm.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (.03, .055, .06, 1)
        bpy.context.object.data.materials.append(wm)
    for o in bpy.data.objects:
        if o.type == "MESH" and o.get("mat") in ("glass", "glow"):
            o.hide_render = True
    obs = [o for o in bpy.data.objects if o.type == "MESH" and "zone" in o and o["mat"] not in ("glass", "glow", "leaf", "plant") and o["zone"] != "proxy" and not o.hide_render]
    seen, vert, imgs = set(), [], []
    for o in obs:
        if o.data.name in seen:
            continue
        seen.add(o.data.name)
        if o.name in IN + STORE + WORK + OUTSIDE:
            imgs.append(o)
        else:
            vert.append(o)
    if len(imgs) != 11:
        raise SystemExit("light map objects missing")
    if again:
        vert, imgs = [o for o in vert if o["zone"] == "store" or o["mat"] in ("brass", "steel", "iron")], [o for o in imgs if o.name in STORE]
    if more:
        new = []
        for o in {o.data.name: o for o in bpy.data.objects if o.type == "MESH" and "zone" in o}.values():
            me = o.data
            P = np.empty(len(me.vertices)*3, "f4")
            me.vertices.foreach_get("co", P)
            k = old.get(me.name)
            if k and len(k[0]) == len(P) and np.abs(k[0] - P).max() < .001:
                me.attributes.new("light", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", k[1])
                me["kept"] = 1
        vert = [o for o in vert if "kept" not in o.data]
        fresh = OUTSIDE + (WORK if "works" in sys.argv or (WORK[0], "map") not in old else ())
        for o in imgs:                                       # the rooms keep their light maps, so they need their old places in them
            if o.name not in fresh:
                P, w = np.empty(len(o.data.vertices)*3, "f4"), old[o.name, "map"][1]
                o.data.vertices.foreach_get("co", P)
                if len(P) != len(old[o.name, "map"][0]) or np.abs(P - old[o.name, "map"][0]).max() > .001 or len(w) != len(o.data.loops)*2:
                    raise SystemExit(f"{o.name} has changed: bake everything")
                (o.data.uv_layers.get("light") or o.data.uv_layers.new(name="light")).data.foreach_set("uv", w)
        imgs = [o for o in imgs if o.name in fresh]
        print("new:", [o.name for o in vert])
    print("vertices", sum(len(o.data.vertices) for o in vert), "objects", len(vert), "maps", [o.name for o in imgs])

    def select(L_):
        bpy.ops.object.select_all(action="DESELECT")
        for o in L_:
            o.select_set(True)
        bpy.context.view_layer.objects.active = L_[0]

    passes = [("B", {"DIRECT"}, True), ("A", {"INDIRECT"}, False)]
    t0 = time.time()
    # one mesh for all of it: Blender prepares the whole scene again for every object it bakes
    tmp = []
    for i, o in enumerate(vert):
        d = o.copy()
        d.data = o.data.copy()
        sc.collection.objects.link(d)
        n = len(d.data.vertices)
        d.data.attributes.new("src", "INT", "POINT").data.foreach_set("value", np.full(n, i))
        d.data.attributes.new("nr", "INT", "POINT").data.foreach_set("value", np.arange(n))
        o.hide_render = True
        tmp.append(d)
    select(tmp)
    bpy.ops.object.join()
    J = bpy.context.view_layer.objects.active
    me = J.data
    for name, _, _ in passes:
        me.attributes.new("light" + name, "FLOAT_COLOR", "POINT")
    n = len(me.vertices)
    v = np.zeros((n, 3))
    c.samples = spp_v
    for name, flt, nosun in passes:
        sun.hide_render = nosun
        me.color_attributes.active_color = me.color_attributes["light" + name]
        select([J])
        bpy.ops.object.bake(type="DIFFUSE", pass_filter=flt, target="VERTEX_COLORS")
        a = np.empty(n*4)
        me.attributes["light" + name].data.foreach_get("color", a)
        v += np.nan_to_num(a.reshape(-1, 4)[:, :3])
        print("vertex pass", name, n, round(time.time() - t0), "s", flush=True)
    v = mend(me, v)
    src, nr = np.empty(n, "i4"), np.empty(n, "i4")
    me.attributes["src"].data.foreach_get("value", src)
    me.attributes["nr"].data.foreach_get("value", nr)
    for i, o in enumerate(vert):
        q = src == i
        w = np.zeros((len(o.data.vertices), 3))
        w[nr[q]] = v[q]
        (o.data.attributes.get("light") or o.data.attributes.new("light", "FLOAT_VECTOR", "POINT")).data.foreach_set("vector", w.ravel())
    c.samples = spp_i
    res = {}
    for o in imgs:
        size, f, key = (LM_IN, uv_in, "in") if o.name in IN else (SHOP["size"], uv_store, "store") if o.name in STORE else (WORKS["size"], lambda me: uv_store(me, WORKS), "works") if o.name in WORK else (LM_OUT, uv_out, "out")
        me = o.data
        lay = me.uv_layers.get("light") or me.uv_layers.new(name="light")
        lay.data.foreach_set("uv", f(me).ravel())
        me.uv_layers.active = lay
        keep = me.materials[0]
        m = keep.copy()
        me.materials[0] = m
        tot = 0
        # a map from above cannot hold upright faces: leave them out
        N, C, lt, lv, V = faces(me)
        hid = None
        for name, flt, nosun in passes:
            sun.hide_render = nosun
            im = bpy.data.images.new(o.name + name, *size, alpha=True, float_buffer=True)
            im.generated_color = (0, 0, 0, 0)
            im.colorspace_settings.name = "Non-Color"
            nd = m.node_tree.nodes.new("ShaderNodeTexImage")
            nd.image = im
            m.node_tree.nodes.active = nd
            uvs = [n for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n != nd and not n.inputs[0].is_linked]
            if uvs:
                u = m.node_tree.nodes.new("ShaderNodeUVMap")
                u.uv_map = "uv"
                for q in uvs:
                    m.node_tree.links.new(u.outputs[0], q.inputs[0])
            select([o])
            bpy.ops.object.bake(type="DIFFUSE", pass_filter=flt, target="IMAGE_TEXTURES", margin=0, use_clear=True)
            a = np.empty(size[0]*size[1]*4, "f")
            im.pixels.foreach_get(a)
            tot = tot + a.reshape(size[1], size[0], 4)
        me.materials[0] = keep
        me.uv_layers.active = me.uv_layers["uv"]
        ok = tot[..., 3] > .5
        base = res.setdefault(key, np.zeros((size[1], size[0], 4)))
        base[ok] = np.c_[tot[ok][:, :3], np.ones(ok.sum())]
        print(o.name, round(ok.mean(), 3), round(time.time() - t0), "s", flush=True)
    bpy.data.objects.remove(J)
    for o in vert:
        o.hide_render = False
    for k, a in res.items():
        np.save(f"{OUT}/lm_{k}.npy", a.astype("f4"))
    bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/baked.blend", compress=False)
    print("done", round(time.time() - t0), "s")


def mend(me, v):
    """Points that lie inside another part got no light: they take that of their brightest neighbours, dimmed."""
    lum = v.max(1)
    n = len(v)
    E = np.empty(len(me.edges)*2, int)
    me.edges.foreach_get("vertices", E)
    E = E.reshape(-1, 2)
    P = np.empty(n*3)
    me.vertices.foreach_get("co", P)
    ln = np.linalg.norm(P.reshape(-1, 3)[E[:, 0]] - P.reshape(-1, 3)[E[:, 1]], axis=1)
    for _ in range(3):
        best = np.zeros(n)
        acc, w = np.zeros((n, 3)), np.zeros(n)
        for a, b in ((0, 1), (1, 0)):
            np.maximum.at(best, E[:, a], lum[E[:, b]])
        for a, b in ((0, 1), (1, 0)):
            q = lum[E[:, b]] > .25*best[E[:, a]]
            np.add.at(acc, E[q, a], v[E[q, b]])
            np.add.at(w, E[q, a], 1)
        bad = (lum < .12*best) & (w > 0)
        v[bad] = acc[bad]/w[bad, None]*.45
        lum = v.max(1)
    # take the grain out along short edges
    for _ in range(2):
        acc, w = v*1.0, np.ones(n)
        q = ln < .12
        for a, b in ((0, 1), (1, 0)):
            r = np.abs(lum[E[:, a]] - lum[E[:, b]]) < .35*(lum[E[:, a]] + lum[E[:, b]])
            r &= q
            np.add.at(acc, E[r, a], v[E[r, b]]*.6)
            np.add.at(w, E[r, a], .6)
        v = acc/w[:, None]
        lum = v.max(1)
    return v


def middles(OUT):
    """Wide faces whose corners are hidden inside other parts (a post in its foot, a board in the wall) came out dark: measure the light at their middle and give it to those corners."""
    bpy.ops.wm.open_mainfile(filepath=f"{OUT}/baked.blend")
    sc = bpy.context.scene
    c = sc.cycles
    c.samples = 160
    t0 = time.time()
    seen, todo, V, F = set(), [], [], []
    for o in bpy.data.objects:
        if o.type != "MESH" or "zone" not in o or o.data.name in seen or str(o["zone"]).startswith("b_") or "light" not in o.data.attributes or o.data.attributes["light"].data_type != "FLOAT_VECTOR" or "kept" in o.data:
            continue
        seen.add(o.data.name)
        me = o.data
        N, C, lt, lv, P = faces(me)
        ar = np.empty(len(lt))
        me.polygons.foreach_get("area", ar)
        g = np.empty(len(P)*3)
        me.attributes["light"].data.foreach_get("vector", g)
        g = g.reshape(-1, 3)
        st = np.r_[0, np.cumsum(lt)[:-1]]
        lum = g.max(1)[lv]
        lo = np.minimum.reduceat(lum, st)
        pick = np.where((ar > .006) & (lo < .10))[0]
        if not len(pick):
            continue
        M = np.array(o.matrix_world)
        R = M[:3, :3]
        a = np.cross(N[pick], np.where(np.abs(N[pick][:, 2:3]) < .9, [[0, 0, 1.]], [[1., 0, 0]]))
        a /= np.linalg.norm(a, axis=1)[:, None]
        b = np.cross(N[pick], a)
        mid = C[pick] + N[pick]*.002
        k = sum(len(x) for x in V)
        tri = np.stack([mid + a*.004, mid - a*.002 + b*.0035, mid - a*.002 - b*.0035], 1).reshape(-1, 3)
        V.append(tri @ R.T + M[:3, 3])
        F.append(np.arange(len(pick)*3).reshape(-1, 3) + k)
        todo.append((me, pick, st, lt, lv, g))
    V, F = np.concatenate(V), np.concatenate(F)
    m = bpy.data.meshes.new("middles")
    m.from_pydata(V.tolist(), [], F.tolist())
    J = bpy.data.objects.new("middles", m)
    sc.collection.objects.link(J)
    mt = bpy.data.materials.new("middles")
    mt.use_nodes = True
    m.materials.append(mt)
    bpy.ops.object.select_all(action="DESELECT")
    J.select_set(True)
    bpy.context.view_layer.objects.active = J
    sun = bpy.data.objects["sun"]
    v = np.zeros((len(V), 3))
    for name, flt, nosun in (("mB", {"DIRECT"}, True), ("mA", {"INDIRECT"}, False)):
        sun.hide_render = nosun
        m.attributes.new(name, "FLOAT_COLOR", "POINT")
        m.color_attributes.active_color = m.color_attributes[name]
        bpy.ops.object.bake(type="DIFFUSE", pass_filter=flt, target="VERTEX_COLORS")
        a = np.empty(len(V)*4)
        m.attributes[name].data.foreach_get("color", a)
        v += np.nan_to_num(a.reshape(-1, 4)[:, :3])
    v = v.reshape(-1, 3, 3).mean(1)
    k = n = 0
    for me, pick, st, lt, lv, g in todo:
        acc, w = np.zeros_like(g), np.zeros(len(g))
        for i, f in enumerate(pick):
            q = lv[st[f]:st[f] + lt[f]]
            acc[q] += v[k + i]
            w[q] += 1
        k += len(pick)
        ok = w > 0
        acc[ok] /= w[ok, None]
        ok &= g.max(1) < .45*acc.max(1)
        g[ok] = acc[ok]*.8
        n += ok.sum()
        me.attributes["light"].data.foreach_set("vector", g.ravel())
    bpy.data.objects.remove(J)
    print("middles", len(F), "faces", n, "corners changed", round(time.time() - t0), "s", flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/baked2.blend", compress=False)


def patterns(OUT):
    """The boats that are drawn at several places: each is lit alone, on water or on grass, by the sky only."""
    bpy.ops.wm.open_mainfile(filepath=f"{OUT}/baked2.blend")
    sc = bpy.context.scene
    c = sc.cycles
    c.samples = 160
    t0 = time.time()
    bpy.data.objects["sun"].hide_render = True
    dull()
    kinds = {}
    for o in bpy.data.objects:
        if o.type == "LIGHT":
            o.hide_render = True
        if o.type != "MESH":
            continue
        o.hide_render = True
        if str(o.get("zone", "")).startswith("b_") and "copy" not in o and o["mat"] != "glass" and "kept" not in o.data:
            kinds.setdefault(o["zone"], []).append(o)
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0))
    P = bpy.context.object
    pm = bpy.data.materials.new("under")
    pm.use_nodes = True
    P.data.materials.append(pm)
    for k, L_ in kinds.items():
        dry = k == "b_dinghy"
        P.location.z = -.02 if dry else 0
        next(n for n in pm.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (.20, .19, .15, 1) if dry else (.05, .07, .07, 1)
        tmp = []
        for i, o in enumerate(L_):
            d = o.copy()
            d.data = o.data.copy()
            d.matrix_world.identity()
            sc.collection.objects.link(d)
            n = len(d.data.vertices)
            for a, v in (("src", np.full(n, i)), ("nr", np.arange(n))):
                (d.data.attributes.get(a) or d.data.attributes.new(a, "INT", "POINT")).data.foreach_set("value", v)
            d.hide_render = d.hide_viewport = False
            d.hide_set(False)
            tmp.append(d)
        bpy.ops.object.select_all(action="DESELECT")
        for d in tmp:
            d.select_set(True)
        bpy.context.view_layer.objects.active = tmp[0]
        if len(tmp) > 1:
            bpy.ops.object.join()
        J = bpy.context.view_layer.objects.active
        me = J.data
        me.attributes.new("lightP", "FLOAT_COLOR", "POINT")
        me.color_attributes.active_color = me.color_attributes["lightP"]
        bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target="VERTEX_COLORS")
        n = len(me.vertices)
        a, src, nr = np.empty(n*4), np.empty(n, "i4"), np.empty(n, "i4")
        me.attributes["lightP"].data.foreach_get("color", a)
        me.attributes["src"].data.foreach_get("value", src)
        me.attributes["nr"].data.foreach_get("value", nr)
        v = mend(me, np.nan_to_num(a.reshape(-1, 4)[:, :3]))
        for i, o in enumerate(L_):
            q = src == i
            w = np.zeros((len(o.data.vertices), 3))
            w[nr[q]] = v[q]
            (o.data.attributes.get("light") or o.data.attributes.new("light", "FLOAT_VECTOR", "POINT")).data.foreach_set("vector", w.ravel())
        J.hide_render = True
        bpy.data.objects.remove(J)
        print("pattern", k, n, "mean", np.round(v.mean(0), 2), round(time.time() - t0), "s", flush=True)
    bpy.data.objects.remove(P)
    bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/lit.blend", compress=False)
