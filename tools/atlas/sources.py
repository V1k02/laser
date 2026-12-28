"""Open map data, cut to a Mercator box. Every tile is kept in a folder, so that a second run needs no network."""
import io, math, os, time, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image

CACHE = os.environ.get("ATLAS_CACHE", "/tmp/atlas-cache")
R = 6378137.0
C = 2 * math.pi * R


def mx(lon): return lon / 360 + .5
def my(lat): return .5 - math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) / (2 * math.pi)
def lon_of(x): return (x - .5) * 360
def lat_of(y): return math.degrees(2 * math.atan(math.exp((.5 - y) * 2 * math.pi)) - math.pi / 2)


def get(url, name):
    """A file from the net, or from the last time."""
    p = os.path.join(CACHE, name)
    if os.path.exists(p):
        return open(p, "rb").read() or None
    os.makedirs(os.path.dirname(p), exist_ok=True)
    for k in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "asset-fetch/1.0"}), timeout=40) as f:
                b = f.read()
            break
        except urllib.error.HTTPError as e:
            if e.code in (403, 404):
                b = b""
                break
            time.sleep(2 ** k)
        except Exception:
            time.sleep(2 ** k)
    else:
        raise OSError("no answer: " + url.split("?")[0])
    with open(p + ".part", "wb") as f:
        f.write(b)
    os.replace(p + ".part", p)
    return b or None


def tiles(box, size, url, name, zmax, decode, bands, over=1.0):
    """The tiles over a box (x0, y0, x1, y1 in 0..1), scaled to size (w, h)."""
    x0, y0, x1, y1 = box
    z = min(zmax, max(0, math.ceil(math.log2(size[0] * over / ((x1 - x0) * 256)) - .25)))
    n = 2 ** z
    i0, i1, j0, j1 = math.floor(x0 * n), math.ceil(x1 * n), math.floor(y0 * n), math.ceil(y1 * n)
    out = np.zeros(((j1 - j0) * 256, (i1 - i0) * 256, bands), np.float32)

    def one(t):
        i, j = t
        if not 0 <= j < n:
            return
        b = get(url.format(z=z, x=i % n, y=j), name.format(z=z, x=i % n, y=j))
        if b:
            out[(j - j0) * 256:(j - j0 + 1) * 256, (i - i0) * 256:(i - i0 + 1) * 256] = decode(np.asarray(Image.open(io.BytesIO(b)).convert("RGB"), np.float32))
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(one, [(i, j) for j in range(j0, j1) for i in range(i0, i1)]))
    crop = [(x0 * n - i0) * 256, (y0 * n - j0) * 256, (x1 * n - i0) * 256, (y1 * n - j0) * 256]
    return np.stack([np.asarray(Image.fromarray(out[..., k]).resize(size, Image.LANCZOS if crop[2] - crop[0] > size[0] else Image.BICUBIC, box=crop)) for k in range(bands)], -1), z


def heights(box, size):
    """Metres above the sea, below it negative (Terrain Tiles)."""
    a, z = tiles(box, size, "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png", "dem/{z}/{x}/{y}.png", 13, lambda p: (p[..., :1] * 256 + p[..., 1:2] + p[..., 2:] / 256 - 32768), 1)
    return a[..., 0]


def colours(box, size):
    """Sentinel-2 cloudless 2016 by EOX, 0..1."""
    a, z = tiles(box, size, "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg", "s2/{z}/{x}/{y}.jpg", 14, lambda p: p / 255, 3)
    return np.clip(a, 0, 1)


def cover(box, size):
    """ESA WorldCover classes at 10 m, the most common one per pixel (nearest)."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.transform import from_bounds
    from rasterio.vrt import WarpedVRT
    os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR"); os.environ.setdefault("CPL_VSIL_CURL_ALLOWED_EXTENSIONS", ".tif"); os.environ.setdefault("GDAL_HTTP_MAX_RETRY", "5"); os.environ.setdefault("GDAL_HTTP_RETRY_DELAY", "2")
    for k in ("SSL_CERT_FILE", "CURL_CA_BUNDLE"):
        if os.path.exists("/root/.ccr/ca-bundle.crt"):
            os.environ.setdefault(k, "/root/.ccr/ca-bundle.crt")
    key = "cover/%.6f_%.6f_%.6f_%d_%d.npz" % (box[0], box[1], box[2], *size)
    p = os.path.join(CACHE, key)
    if os.path.exists(p):
        return np.load(p)["a"]
    w, e, n, s = lon_of(box[0]), lon_of(box[2]), lat_of(box[1]), lat_of(box[3])
    out = np.zeros((size[1], size[0]), np.uint8)
    b3857 = [(box[0] - .5) * C, (.5 - box[3]) * C, (box[2] - .5) * C, (.5 - box[1]) * C]
    for la in range(math.floor(s / 3) * 3, math.ceil(n / 3) * 3, 3):
        for lo in range(math.floor(w / 3) * 3, math.ceil(e / 3) * 3, 3):
            t = "%s%02d%s%03d" % ("N" if la >= 0 else "S", abs(la), "E" if lo >= 0 else "W", abs(lo))
            u = "/vsicurl/https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_%s_Map.tif" % t
            try:
                with rasterio.open(u) as d, WarpedVRT(d, crs="EPSG:3857", transform=from_bounds(*b3857, *size), width=size[0], height=size[1], resampling=Resampling.nearest, nodata=0) as v:
                    a = v.read(1)
            except rasterio.errors.RasterioIOError as err:
                if "404" not in str(err) and "does not exist" not in str(err) and "not recognized" not in str(err):
                    raise
                continue                                          # open sea has no tile
            out = np.where(a > 0, a, out)
    out[out == 0] = 80
    os.makedirs(os.path.dirname(p), exist_ok=True)
    np.savez_compressed(p, a=out)
    return out


def painted(box, size, name="NE1_HR_LC"):
    """Land cover colours of Natural Earth (public domain), 0..1: no seams and no haze, but only 1.8 km fine."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.transform import from_bounds
    from rasterio.vrt import WarpedVRT
    p = "ne/%s.zip" % name
    get("https://naciscdn.org/naturalearth/10m/raster/%s.zip" % name, p)
    if not os.path.exists(os.path.join(CACHE, "ne", name + ".tif")):
        zipfile.ZipFile(os.path.join(CACHE, p)).extract(name + ".tif", os.path.join(CACHE, "ne"))
    with rasterio.open(os.path.join(CACHE, "ne", name + ".tif")) as d, WarpedVRT(d, src_crs="EPSG:4326", crs="EPSG:3857", transform=from_bounds((box[0] - .5) * C, (.5 - box[3]) * C, (box[2] - .5) * C, (.5 - box[1]) * C, *size), width=size[0], height=size[1], resampling=Resampling.cubic) as v:
        return np.moveaxis(v.read((1, 2, 3)), 0, -1).astype(np.float32) / 255


def natural(box, size, layer):
    """How much of each pixel a Natural Earth layer covers, 0..1."""
    import json
    from rasterio.features import rasterize
    from rasterio.transform import from_bounds
    from shapely.geometry import shape, box as rect
    from shapely.ops import transform
    k = 4
    g = json.loads(get("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/%s.geojson" % layer, "ne/%s.geojson" % layer))
    view = rect(lon_of(box[0]) - 1, max(-84, lat_of(box[3]) - 1), lon_of(box[2]) + 1, min(84, lat_of(box[1]) + 1))
    def f(x, y, z=None): return np.asarray(x) / 360 + .5, .5 - np.log(np.tan(np.pi / 4 + np.radians(np.asarray(y)) / 2)) / (2 * np.pi)
    shp = []
    for q in g["features"]:
        s = shape(q["geometry"])
        if s.intersects(view):
            s = (s if s.is_valid else s.buffer(0)).intersection(view)
            if not s.is_empty:
                shp.append(transform(f, s))
    if not shp:
        return np.zeros((size[1], size[0]), np.float32)
    a = rasterize([(s, 1) for s in shp], out_shape=(size[1] * k, size[0] * k), transform=from_bounds(box[0], box[3], box[2], box[1], size[0] * k, size[1] * k), dtype=np.uint8).astype(np.float32)
    return a.reshape(size[1], k, size[0], k).mean((1, 3))


def soundings(box, size):
    """Sea depth in Europe (EMODnet, about 115 m), or nothing."""
    import rasterio
    from rasterio.enums import Resampling
    from rasterio.transform import from_bounds
    from rasterio.vrt import WarpedVRT
    w, e, n, s = lon_of(box[0]), lon_of(box[2]), lat_of(box[1]), lat_of(box[3])
    if w < -30 or e > 42 or s < 26 or n > 80:
        return None
    k = min(1, 1500 / ((e - w) * 960))
    u = "https://ows.emodnet-bathymetry.eu/wcs?service=WCS&version=2.0.1&request=GetCoverage&CoverageId=emodnet__mean&subset=Lat(%.4f,%.4f)&subset=Long(%.4f,%.4f)&format=image/tiff" % (s - .02, n + .02, w - .02, e + .02) + ("&scaleFactor=%.4f" % k if k < 1 else "")
    p = "emodnet/%.4f_%.4f_%.4f.tif" % (w, s, e)
    b = get(u, p)
    if not b or b[:2] not in (b"II", b"MM"):
        print("  no soundings here")
        return None
    with rasterio.open(os.path.join(CACHE, p)) as d, WarpedVRT(d, crs="EPSG:3857", transform=from_bounds((box[0] - .5) * C, (.5 - box[3]) * C, (box[2] - .5) * C, (.5 - box[1]) * C, *size), width=size[0], height=size[1], resampling=Resampling.bilinear, src_nodata=d.nodata, nodata=-99999, dtype="float32") as v:
        a = v.read(1).astype(np.float32)
    a[~np.isfinite(a) | (a < -12000) | (a > 9000)] = np.nan
    return a
