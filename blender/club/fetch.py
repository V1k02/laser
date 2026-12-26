"""Downloads the CC0 textures, props and sky the club is built from into CLUB_SRC.   CLUB_SRC=... python3 fetch.py
Poly Haven (polyhaven.com) and ambientCG (ambientcg.com). About 250 MB."""
import io
import json
import os
import sys
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ["CLUB_SRC"]
POLY = "brushed_concrete bark_brown_02 clay_roof_tiles_03 concrete_floor_02 dark_wood denim_fabric_03 gravel_floor_02 large_sandstone_blocks_01 oak_wood_planks rough_wood white_plaster_02 wood_floor".split()
MODELS = "binoculars brass_goblets garden_hose_wall_mounted_01 industrial_wall_lamp life_jacket lifebuoy metal_jerrycan mid_century_lounge_chair planter_box_02 plastic_crate_02 potted_plant_02 rubber_boots sofa_02 standing_chalkboard_01 wooden_bucket_01 wooden_crate_01 wooden_picnic_table".split()
AMBIENT = "Cork002 Foliage001 Foliage002 Grass004 LeafSet009 Rope001 Wood051".split()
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
    d = json.loads(get(f"https://api.polyhaven.com/files/{i}"))["gltf"]["1k"]["gltf"]
    put(d["url"], f"mod/{i}/{i}.gltf")
    for p, q in d["include"].items():
        put(q["url"], f"mod/{i}/{p}")


def ambient(i):
    if os.path.isdir(f"{SRC}/tex/{i}"):
        return
    z = zipfile.ZipFile(io.BytesIO(get(f"https://ambientcg.com/get?file={i}_1K-JPG.zip")))
    os.makedirs(f"{SRC}/tex/{i}")
    for n in z.namelist():
        if n.endswith(".jpg"):
            open(f"{SRC}/tex/{i}/{os.path.basename(n)}", "wb").write(z.read(n))


jobs = [(poly, i) for i in POLY] + [(model, i) for i in MODELS] + [(ambient, i) for i in AMBIENT] + [(lambda u: put(u, "sky/k4.hdr"), SKY)]


def run(j):
    try:
        j[0](j[1])
        return 0
    except Exception as e:
        print("failed:", j[1], e)
        return 1


with ThreadPoolExecutor(8) as ex:
    sys.exit(1 if sum(ex.map(run, jobs)) else 0)
