"""Downloads the CC0 textures, props and sky the club is built from into CLUB_SRC.   CLUB_SRC=... python3 fetch.py
Poly Haven (polyhaven.com) and ambientCG (ambientcg.com). About 300 MB.
The old yacht photographs and charts in the shop are from the Library of Congress (loc.gov), no known restrictions on publication."""
import io
import json
import os
import sys
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ["CLUB_SRC"]
POLY = "brushed_concrete bark_brown_02 clay_roof_tiles_03 concrete_floor_02 dark_wood denim_fabric_03 gravel_floor_02 large_sandstone_blocks_01 oak_wood_planks rough_wood white_plaster_02 wood_floor weathered_brown_planks wood_cabinet_worn_long wood_planks".split()
MODELS = "binoculars brass_goblets garden_hose_wall_mounted_01 industrial_wall_lamp life_jacket lifebuoy metal_jerrycan mid_century_lounge_chair planter_box_02 plastic_crate_02 potted_plant_02 rubber_boots sofa_02 standing_chalkboard_01 wooden_bucket_01 wooden_crate_01 wooden_picnic_table".split()
MODELS += "CashRegister_01 bronze_whale_statue fishermans_hat lambis_shell mantel_clock_01 seadogs_compass ship_pinnace vintage_binocular vintage_oil_lamp wicker_basket_01 wine_barrel_01 wooden_lantern_01 wooden_stool_01".split()      # the shop
PLANTS = "fern_02 didelta_spinosa searsia_lucida othonna_cerarioides grass_medium_01 grass_medium_02 celandine_01 dandelion_01 flower_heliophila periwinkle_plant".split()      # drawn into one picture by plants.py
MODELS += PLANTS + "rock_moss_set_01 rock_moss_set_02 stone_fire_pit tree_stump_02 dead_tree_trunk watering_can_metal_01 garden_gnome planter_pot_clay".split()      # the grounds
MODELS += "bench_vice_01 hand_plane_no4 handsaw_wood vintage_hand_drill cross_pein_hammer small_oil_can_01 oil_tin barrel_stove wooden_broom wooden_ladder metal_toolbox wooden_bucket_02 wooden_stool_02 old_drill_press industrial_pipe_lamp garden_gloves_01 cardboard_box_01 rusted_hacksaw screwdrivers_02 worn_metal_rack plastic_bottle_gallon folding_wooden_stool".split()      # the boathouse
AMBIENT = "Cork002 Foliage001 Foliage002 Grass004 LeafSet009 Rope001 Wood051".split()
DET, GMD = "https://tile.loc.gov/storage-services/service/pnp/det/", "https://tile.loc.gov/image-services/iiif/service:gmd:"
OLD = {                                                      # yachts, 1886 to 1903 (Detroit Publishing Co.); the Mediterranean, 1797; Charleston Harbor, 1862
    "start": DET + "4a10000/4a15000/4a15200/4a15226v.jpg", "three": DET + "4a00000/4a04000/4a04400/4a04426v.jpg", "pair": DET + "4a00000/4a04000/4a04300/4a04377v.jpg", "close": DET + "4a00000/4a04000/4a04400/4a04493v.jpg",
    "tack": DET + "4a00000/4a04000/4a04800/4a04823v.jpg", "cruise": DET + "4a00000/4a05000/4a05200/4a05224v.jpg", "beat": DET + "4a00000/4a04000/4a04500/4a04564v.jpg", "kite": DET + "4a20000/4a21000/4a21600/4a21644v.jpg", "deck": DET + "4a00000/4a04000/4a04300/4a04335v.jpg",
    "sea": GMD + "gmd5:g5672:g5672m:ct003682/full/pct:12.5/0/default.jpg", "harbour": GMD + "gmd391:g3912:g3912c:cw0383000/full/pct:12.5/0/default.jpg"}
SKY = "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/kloppenheim_06_puresky_4k.hdr"


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "asset-fetch/1.0"}), timeout=200).read()


def put(url, name):
    f = os.path.normpath(os.path.join(SRC, name))
    assert f.startswith(os.path.normpath(SRC) + os.sep), name
    if not os.path.exists(f):
        os.makedirs(os.path.dirname(f), exist_ok=True)
        data = get(url)
        open(f, "wb").write(data)


def poly(i):
    d = json.loads(get(f"https://api.polyhaven.com/files/{i}"))
    for k, n in (("Diffuse", "diff"), ("nor_gl", "nor"), ("arm", "arm")):
        put(d[k]["1k"]["jpg"]["url"], f"tex/{i}/{n}.jpg")


def model(i):
    a = json.loads(get(f"https://api.polyhaven.com/files/{i}"))
    d = a["gltf"]["1k"]["gltf"]
    put(d["url"], f"mod/{i}/{i}.gltf")
    for p, q in d["include"].items():
        put(q["url"], f"mod/{i}/{p}")
    for k in ("Alpha", "opacity") if i in PLANTS else ():     # the holes between the leaves are a picture of their own
        if k in a:
            put(a[k]["1k"]["jpg"]["url"], f"mod/{i}/textures/{i}_{k.lower()}_1k.jpg")


def ambient(i):
    if os.path.isdir(f"{SRC}/tex/{i}"):
        return
    z = zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={i}_1K-JPG.zip")))
    os.makedirs(f"{SRC}/tex/{i}")
    for n in z.namelist():
        if n.endswith(".jpg"):
            open(f"{SRC}/tex/{i}/{os.path.basename(n)}", "wb").write(z.read(n))


jobs = [(poly, i) for i in POLY] + [(model, i) for i in MODELS] + [(ambient, i) for i in AMBIENT] + [(lambda u: put(u, "sky/k4.hdr"), SKY)] + [(lambda n: put(OLD[n], f"old/{n}.jpg"), n) for n in OLD]


def run(j):
    try:
        j[0](j[1])
        return 0
    except Exception as e:
        print("failed:", j[1], e)
        return 1


with ThreadPoolExecutor(8) as ex:
    sys.exit(1 if sum(ex.map(run, jobs)) else 0)
