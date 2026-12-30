"""Builds the sailing club: python3 build_club.py model | look <camera..> [samples] | bake [shop | new] [samples samples] | export
CLUB_SRC: what fetch.py downloaded. CLUB_OUT: work files."""
import math, os, sys, time, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector, Matrix
OUT = os.environ.setdefault("CLUB_OUT", "/tmp/club_out")
os.makedirs(OUT, exist_ok=True)
BLEND = f"{OUT}/club.blend"

SUN_AZ, SUN_EL = 218, 13.0                                   # degrees from east, anticlockwise; over the horizon
SUN, SUN_COL = 7.0, (1, .78, .52)
SKY_SUN = 319.7                                                # where the sun stands in the picture of the sky


def model():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    import kit, site_, house, boats, props, shop, trees, plants, garden, hangar
    alone = "shop" in sys.argv or "hangar" in sys.argv        # only the shop or the boathouse on its ground, for a quick look
    if not os.path.exists(kit.LEAF_PNG) or "leaves" in sys.argv:
        trees.atlas(kit.LEAF_PNG)
    if not os.path.exists(kit.PLANT_PNG) or "plants" in sys.argv:
        plants.atlas(kit.PLANT_PNG, 512, 40)
        bpy.ops.wm.read_factory_settings(use_empty=True)
    t = time.time()
    x0, y0, w, h = kit.MASK
    X, Y = np.meshgrid(x0 + (np.arange(w*20) + .5)/20, y0 + (np.arange(h*20) + .5)/20)
    from PIL import Image                                     # what covers the ground: red gravel, green long grass, blue soil
    Image.fromarray((np.stack([site_.path_mask(X, Y), site_.wild(X, Y), site_.bed_mask(X, Y)], -1)[::-1]*255).astype("uint8")).save(kit.MASK_PNG)
    site_.build()
    if "hangar" not in sys.argv:
        shop.build()
    if not alone:
        with kit.at(house.OX, house.OY, site_.FLOOR):
            house.shell()
            props.inside()
        props.outside()
        boats.build_boats()
        trees.planting()
        garden.build()
    if "shop" not in sys.argv:
        hangar.build()                                       # last, so that nothing before it changes
    kit.finish()
    for (z, lm), L in trees.LEAVES.items():
        o, V, F, U, C, N = 0, [], [], [], [], []
        for v, f, u, c, n in L:
            F += [tuple(i + o for i in q) for q in f]
            V.append(v); U += list(u); C.append(c); N.append(n)
            o += len(v)
        me = bpy.data.meshes.new(f"{z}.{lm}")
        N = np.concatenate(N)
        me.from_pydata(np.concatenate(V).tolist(), [], F)
        me.uv_layers.new(name="uv").data.foreach_set("uv", np.concatenate(U).ravel())
        c = np.concatenate(C)
        me.attributes.new("tint", "FLOAT_COLOR", "POINT").data.foreach_set("color", np.c_[c, np.ones(len(c))].ravel())
        me.attributes.new("soft", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", N.ravel())
        me.polygons.foreach_set("use_smooth", np.ones(len(F), bool))
        me.normals_split_custom_set_from_vertices(N.tolist())
        me.materials.append(kit.material(lm))
        ob = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob["zone"], ob["mat"] = z, lm
    # each boat once as a pattern, then a copy for every place
    for i, (n, x, y, a, *q) in enumerate([] if alone else props.BOATS + props.AFAR + props.DINGHIES):
        for ob in [o for o in bpy.data.objects if o.get("zone") == "b_" + n]:
            c = bpy.data.objects.new(f"copy{i}.{ob.name}", ob.data)
            c["copy"] = i
            c.matrix_world = Matrix.Translation((x, y, q[0] if q else 0)) @ Matrix.Rotation(math.radians(a), 4, "Z")
            bpy.context.scene.collection.objects.link(c)
    for ob in bpy.data.objects:
        if str(ob.get("zone", "")).startswith("b_"):
            ob.hide_render = ob.hide_viewport = True
    bpy.context.scene["block"] = json.dumps([[round(float(v), 3) for v in b] for b in garden.BLOCK])
    bpy.context.scene["lights"] = json.dumps(props.LIGHTS)
    bpy.context.scene["places"] = json.dumps(dict(site_.PL, boats=props.BOATS, afar=props.AFAR, dinghies=props.DINGHIES))
    env()
    tot = {}
    for ob in bpy.data.objects:
        if ob.type == "MESH" and "zone" in ob and "copy" not in ob:
            tot[ob["zone"]] = tot.get(ob["zone"], 0) + sum(len(p.vertices) - 2 for p in ob.data.polygons)
    print("triangles", tot, sum(tot.values()), round(time.time() - t), "s")
    top = sorted(((sum(len(p.vertices) - 2 for p in o.data.polygons), o.name) for o in bpy.data.objects if o.type == "MESH" and "copy" not in o), reverse=True)[:26]
    print(top)
    bpy.ops.wm.save_as_mainfile(filepath=f"{OUT}/shop.blend" if alone else BLEND, compress=False)


def env():
    sc = bpy.context.scene
    w = bpy.data.worlds.new("sky")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
    tx, mp, tc = nt.nodes.new("ShaderNodeTexEnvironment"), nt.nodes.new("ShaderNodeMapping"), nt.nodes.new("ShaderNodeTexCoord")
    tx.image = bpy.data.images.load(os.environ["CLUB_SRC"] + "/sky/k4.hdr")
    mp.inputs["Rotation"].default_value[2] = math.radians(SKY_SUN - SUN_AZ)
    nt.links.new(tc.outputs["Generated"], mp.inputs[0]); nt.links.new(mp.outputs[0], tx.inputs[0]); nt.links.new(tx.outputs[0], bg.inputs[0])
    d = bpy.data.lights.new("sun", "SUN")
    d.energy, d.color, d.angle = SUN, SUN_COL, math.radians(.9)
    o = bpy.data.objects.new("sun", d)
    a, e = math.radians(SUN_AZ), math.radians(SUN_EL)
    o.rotation_euler = Vector((math.cos(e)*math.cos(a), math.cos(e)*math.sin(a), math.sin(e))).to_track_quat("Z", "Y").to_euler()
    sc.collection.objects.link(o)
    for i, (k, p, W, c, r) in enumerate(json.loads(sc["lights"])):
        d = bpy.data.lights.new(f"lamp{i}", "SPOT" if k == "spot" else "POINT")
        d.energy, d.color, d.shadow_soft_size = W, c, r
        if k == "spot":
            d.spot_size, d.spot_blend = math.radians(150), .5
        o = bpy.data.objects.new(f"lamp{i}", d)
        o.location = p
        sc.collection.objects.link(o)


CAMS = {                                                     # eye, target, field of view
    "s1": ((12.2, 2.2, 2.4), (14.8, 1.6, .7), 60), "s2": ((13, 2.6, 2.4), (10.4, 1.5, .7), 60), "end": ((20, 3.5, 2.6), (24, -.5, .6), 75), "cush": ((-6.7, 11.6, 2.7), (-8.6, 11.6, 2.0), 60), "win": ((-4.6, 11.5, 2.9), (-7, 8.7, 2.8), 60),
    "hangar": ((22.5, 7.0, 2.75), (31, 9.2, 3.0), 72), "hangar2": ((25.8, 11.6, 2.75), (32, 8.6, 3.1), 78), "hangar3": ((26, 2.6, 2.7), (34, 8, 2.9), 80), "hangar4": ((45, 0, 7), (35, 9, 2), 60),
    "h_door": ((30.4, 9.2, 2.73), (36, 9.2, 2.3), 92), "h_in": ((32.0, 9.3, 2.73), (39, 8.6, 2.2), 95), "h_shelf": ((35.0, 10.9, 2.65), (35, 13, 2.3), 100), "h_bench": ((35.4, 8.0, 2.75), (35.8, 5.4, 2.1), 100), "h_back": ((36.8, 9.4, 2.73), (40, 9.3, 2.6), 100),
    "h_out": ((39.0, 9.9, 2.73), (32, 9.0, 2.3), 95), "h_rig": ((38.3, 7.0, 2.7), (40, 6.4, 2.5), 80), "h_book": ((38.6, 9.4, 2.73), (39.6, 9.4, 2.05), 65), "h_ne": ((33.0, 7.4, 2.73), (38.5, 12.6, 2.4), 95), "h_roof": ((32.4, 9.2, 2.2), (37, 9.6, 5.2), 90),
    "h_care": ((34.8, 11.9, 2.5), (34.9, 13, 2.35), 95), "h_back2": ((46, 8.0, 5.5), (40, 9.2, 4.6), 60), "h_gable": ((36.5, 9.2, 4.6), (40, 9.2, 5.2), 60), "h_c1": ((34.0, 12.0, 2.55), (34.0, 13, 2.42), 85), "h_c2": ((35.6, 12.0, 2.45), (35.6, 13, 2.15), 85), "h_nw": ((35.2, 9.6, 2.73), (31.2, 12.6, 2.3), 90), "h_sw": ((35.2, 9.4, 2.73), (31.2, 6.0, 2.3), 90),
    "spawn": ((17, 5.5, 2.65), (3, 2.5, 2.0), 75), "wide": ((20, -14, 7), (0, 6, 2), 60), "house": ((1.5, .8, 2.65), (-3.5, 9, 3.2), 72), "jetty": ((.3, -20, 2.5), (-1.5, 6, 2.2), 62),
    "in_w": ((1.2, 14.6, 3.08), (-7.5, 11, 2.2), 85), "in_e": ((-6.5, 9.6, 3.08), (2.4, 13.8, 2.2), 85), "in_n": ((-2.2, 9.8, 3.08), (-1.2, 16, 2.6), 88), "desk": ((-.1, 12.3, 3.0), (2.6, 13.1, 2.4), 70),
    "yard": ((8.6, 3.2, 2.65), (22, 13, 1.4), 78), "back": ((9.5, 20, 2.65), (0, 4, 2), 75), "boats": ((-1.0, -8.2, 2.5), (-6, -16, 1.1), 75), "boats2": ((1.0, -8.0, 2.5), (6, -13, 1.1), 78), "top": ((2, -2, 62), (2, 4, 0), 50),
    "pair": ((-9.5, -1.5, 2.65), (-11.5, 10, 3.2), 82), "pair2": ((-24, 1, 2.65), (-10, 10, 2.9), 75),
    "shop": ((-12.2, 3.2, 2.65), (-15.0, 10, 3.0), 72), "shop_w": ((-21.5, 5.0, 2.65), (-15.5, 10.5, 2.7), 70), "shop_e": ((-10.4, 7.6, 2.65), (-13.6, 11.5, 2.6), 80), "shop2": ((-14.8, 6.9, 2.75), (-14.8, 10, 2.5), 80),
    "st_door": ((-14.8, 10.7, 2.78), (-14.7, 16.2, 2.35), 90), "st_nw": ((-13.6, 11.5, 2.78), (-17.6, 15.6, 2.2), 85), "st_ne": ((-16.0, 11.6, 2.78), (-11.6, 14.8, 2.2), 85), "st_s": ((-14.6, 13.7, 2.78), (-15.2, 10, 2.1), 95), "st_se": ((-15.6, 13.4, 2.78), (-11.8, 10.8, 2.1), 85),
    "st_till": ((-13.6, 13.2, 2.75), (-12.6, 14.8, 2.2), 62), "st_table": ((-15.2, 11.9, 2.75), (-16.5, 12.8, 1.95), 60), "st_cat": ((-13.2, 11.2, 2.6), (-12.3, 10.1, 1.85), 45), "st_cat2": ((-12.7, 9.0, 2.05), (-12.3, 10.14, 1.95), 30), "st_shelf": ((-13.2, 14.5, 2.75), (-13.0, 16.2, 2.6), 78), "st_ship": ((-15.9, 11.6, 2.6), (-16.7, 10.0, 2.0), 50), "st_vest": ((-16.6, 13.9, 2.7), (-16.9, 16.2, 2.5), 80), "st_case": ((-12.8, 13.1, 2.3), (-12.4, 14.4, 1.75), 60),
    "g_way": ((-15.5, 2.2, 2.65), (-24, 6.5, 1.8), 75), "g_walk": ((-22.5, 4.6, 2.65), (-33, 6.4, 1.6), 75), "g_fire": ((-33.6, 7.3, 2.8), (-39, 6.6, 1.5), 78), "g_back": ((-38.5, 4.6, 2.8), (-28, 12, 2.4), 80), "g_arch": ((-21.0, 6.2, 2.65), (-21.2, 12, 2.2), 70), "g_garden": ((-20.9, 13.6, 2.7), (-14, 19.4, 2.0), 78), "g_garden2": ((-11.5, 19.3, 2.7), (0, 20.4, 1.9), 75),
    "g_pole": ((3.4, 2.2, 2.65), (7.6, 4.6, 1.3), 70), "g_gate": ((10.4, 18.5, 2.7), (12.6, 25, 1.8), 75), "g_lake": ((-20.5, -14, 2.6), (-30, 4, 1.8), 70), "g_ham": ((-23.4, 11.0, 2.6), (-25.6, 14, 1.7), 70), "g_top": ((-14, 8, 70), (-14, 8.01, 0), 62), "g_sign": ((-16.2, 3.4, 2.6), (-20, 4.8, 2.5), 45), "g_rock": ((-42.5, .6, 2.4), (-41.3, -4.5, .2), 70), "g_strap": ((-24.4, 12.2, 2.5), (-24.6, 14.4, 2.1), 60), "g_hedge": ((28.6, 4.0, 2.65), (31.6, 7, 1.6), 75), "g_all": ((-6, -16, 12), (-24, 14, 1), 70), "g_hill": ((9, 11, 2.65), (13, 30, 3.4), 80),
    "gable": ((-3, 2.0, 2.65), (-3, 8.5, 4.6), 60), "live": ((15.2, 3.4, 2.4), (11, 8, 1.4), 65), "slip": ((8.4, 1.0, 2.65), (13, -2, .3), 80), "west": ((-14, 3.5, 2.65), (-2, 4, 2), 75), "gate": ((11.5, 14, 2.65), (13, 25, 2.4), 70), "sofa": ((-5.0, 13.4, 2.9), (-9, 11.4, 2.0), 75), "shelf": ((-3.4, 13.2, 2.95), (-3.2, 8.6, 2.2), 85),
}


def look(names, spp=40, size=(960, 540), sun=True):
    bpy.ops.wm.open_mainfile(filepath=f"{OUT}/shop.blend" if "alone" in sys.argv else BLEND)
    sc = bpy.context.scene
    if "water" not in bpy.data.objects:
        bpy.ops.mesh.primitive_plane_add(size=600, location=(0, -299.99, 0))
        o = bpy.context.object
        o.name = "water"
        m = bpy.data.materials.new("water")
        m.use_nodes = True
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value, b.inputs["IOR"].default_value = (.012, .035, .04, 1), .05, 1.33
        n, bp = m.node_tree.nodes.new("ShaderNodeTexNoise"), m.node_tree.nodes.new("ShaderNodeBump")
        n.inputs["Scale"].default_value = 900
        bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = .12, .1
        m.node_tree.links.new(n.outputs[0], bp.inputs["Height"]); m.node_tree.links.new(bp.outputs[0], b.inputs["Normal"])
        o.data.materials.append(m)
    sc.render.engine = "CYCLES"
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.max_bounces, sc.cycles.transparent_max_bounces = spp, True, 6, 24
    sc.cycles.caustics_reflective = sc.cycles.caustics_refractive = False
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.view_settings.view_transform = "AgX"
    for n in names:
        p, t, f = CAMS[n]
        c = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
        c.data.sensor_fit, c.data.angle, c.data.clip_start = "HORIZONTAL", math.radians(f), .05
        c.location = p
        c.rotation_euler = (Vector(t) - Vector(p)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(c)
        sc.camera = c
        sc.view_settings.exposure = .9 if n.startswith(("st_", "h_")) or n in ("in_w", "in_e", "in_n", "desk", "sofa", "shelf") else -.6
        sc.render.image_settings.file_format = "JPEG"
        sc.render.filepath = f"{OUT}/look_{n}.jpg"
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        print(n, round(time.time() - t0, 1), "s")


if __name__ == "__main__":
    a = sys.argv[1]
    if a == "model":
        model()
    elif a == "look":
        n = [x for x in sys.argv[2:] if not x.isdigit() and x != "alone"]
        q = [int(x) for x in sys.argv[2:] if x.isdigit()]
        look(n, q[0] if q else 32, (q[1], q[1]*9//16) if len(q) > 1 else (960, 540))
    elif a == "bake":
        import bake
        bake.run(OUT, BLEND, "shop" in sys.argv, "new" in sys.argv)
        bake.middles(OUT)
        bake.patterns(OUT)
    elif a == "patterns":
        import bake
        bake.middles(OUT)
        bake.patterns(OUT)
    elif a == "export":
        import pack
        pack.run(OUT, BLEND)
