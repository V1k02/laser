"""python3 tools/atlas/table.py table.png   Packs the picture from table.js, and the heights of the world, for the relief map in the clubhouse (js/relief.js)."""
import gzip, json, os, sys
import numpy as np
from PIL import Image

ATLAS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "atlas")
Image.open(sys.argv[1]).convert("RGB").save(os.path.join(ATLAS, "table.webp"), quality=86, method=6)
m = json.load(open(os.path.join(ATLAS, "atlas.json")))["world"]
b = np.frombuffer(gzip.decompress(open(os.path.join(ATLAS, "world.bin"), "rb").read()), np.uint8)
w, h = m["g"]
n = w * h
v = np.cumsum((b[:n].astype(np.uint32) << 8 | b[n:2 * n]).reshape(h, w), 1) & 65535
z = Image.fromarray(np.clip(m["lo"] + v * m["q"], 0, None).astype(np.float32)).resize((288, 154), Image.BOX)
z = np.clip((np.asarray(z) / 6200) ** .7, 0, 1) * 255            # low hills a little higher than they are, or they would not show
Image.fromarray(z.round().astype(np.uint8)).save(os.path.join(ATLAS, "table-h.webp"), lossless=True, method=6)
