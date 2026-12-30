/* The world in relief on the chart table of the clubhouse: the same map as behind it (js/globe.js), seen from above and pressed out of card, in an oak tray, with a pin in every place.
 * atlas/table.webp is that map from straight above, atlas/table-h.webp how high the land stands. js/ashore.js puts it there and flies the camera down to it. */
(function () {
  'use strict';
  const W = .78, BOX = [.111111111, .215476796, .958333333, .669684906], H = W * (BOX[3] - BOX[1]) / (BOX[2] - BOX[0]),
    my = lat => .5 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI);
  const pic = async f => createImageBitmap(await window.Sheets.file(f), { colorSpaceConversion: 'none' });
  /** S: the club (Marina.S). plate: the four corners of the paper on the table and the light there. */
  async function make(S, plate) {
    const [a, b, c, d] = plate.p, mid = [0, 1, 2].map(i => (a[i] + b[i] + c[i] + d[i]) / 4), yaw = -Math.atan2(b[2] - a[2], b[0] - a[0]),
      [map, high] = await Promise.all([pic('table.webp'), pic('table-h.webp')]);
    const light = new THREE.Vector3(...plate.l).max(new THREE.Vector3(.60, .53, .44)), lit = o => {
      const m = Marina.lit(new THREE.MeshStandardMaterial(o), { bake: 'vertex', flat: true, inside: true, u: { uFlat: { value: light } } });
      m.envMap = S.envIn || S.env; m.envMapIntensity = .35; S.own.add(m);
      return m;
    }, g = new THREE.Group(), add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; o.layers.set(1); g.add(o); return o; };
    const q = document.createElement('canvas'); q.width = high.width; q.height = high.height;
    const x = q.getContext('2d', { willReadFrequently: true }); x.drawImage(high, 0, 0);
    const px = x.getImageData(0, 0, q.width, q.height).data, at = (u, v) => {
      const i = Math.min(q.width - 1, u * q.width | 0), j = Math.min(q.height - 1, v * q.height | 0);
      return px[(j * q.width + i) * 4] / 255 * .021;
    };
    const t = new THREE.Texture(map); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; window.Files.lean(t, () => pic('table.webp')); t.needsUpdate = true; t.flipY = true;
    const geo = new THREE.PlaneGeometry(W, H, S.small ? 143 : 287, S.small ? 76 : 153), P = geo.attributes.position, U = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) { const u = U.getX(i), v = 1 - U.getY(i), e = Math.min(u, v, 1 - u, 1 - v) < .002; P.setZ(i, .006 + (e ? 0 : at(u, v))); }
    geo.rotateX(-Math.PI / 2); geo.computeVertexNormals(); 
    // ImageBitmaps ignore flipY: turn the coordinates round instead
    for (let i = 0; i < U.count; i++) U.setY(i, 1 - U.getY(i)); add(geo, lit({ map: t, roughness: .62 }));
    const wood = document.createElement('canvas'); wood.width = 256; wood.height = 32;
    {
      const c = wood.getContext('2d'); c.fillStyle = '#7d5230'; c.fillRect(0, 0, 256, 32); let s = 3;
      const r = () => (s = s * 16807 % 2147483647) / 2147483647;
      for (let i = 0; i < 90; i++) {
        c.strokeStyle = `rgba(${r() < .6 ? '58,33,16' : '176,128,78'},${.10 + r() * .22})`; c.lineWidth = .4 + r();
        const y = r() * 32; c.beginPath(); c.moveTo(0, y);
        c.bezierCurveTo(80, y + r() * 4 - 2, 170, y + r() * 4 - 2, 256, y); c.stroke();
      }
    }
    const grain = new THREE.CanvasTexture(wood); grain.colorSpace = THREE.SRGBColorSpace; grain.anisotropy = 4;
    const oak = lit({ map: grain, vertexColors: true, roughness: .45 }), T = .015, Y = .021;
    for (const [w, x0, z0, r] of [[W + 2 * T, 0, H / 2 + T / 2, 0], [W + 2 * T, 0, -H / 2 - T / 2, 0], [H, W / 2 + T / 2, 0, 1], [H, -W / 2 - T / 2, 0, 1]]) {
      const k = new THREE.BoxGeometry(w, Y, T), n = k.attributes.normal, col = new Float32Array(n.count * 3);
      for (let i = 0; i < n.count; i++) col.fill(n.getY(i) > .5 ? 1.05 : .62 + .16 * Math.abs(n.getX(i)), i * 3, i * 3 + 3);
      k.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (r) k.rotateY(Math.PI / 2);
      k.translate(x0, Y / 2, z0); add(k, oak);
    }
    const ball = new THREE.InstancedMesh(new THREE.SphereGeometry(.0034, 14, 10), lit({ color: 0xffffff, roughness: .25 }), 48),
      pin = new THREE.InstancedMesh(new THREE.CylinderGeometry(.0005, .0003, .017, 5).translate(0, .0085, 0), lit({ color: 0xb9b9b4, roughness: .3, metalness: .6 }), 48);
    for (const o of [ball, pin]) { o.layers.set(1); o.frustumCulled = false; g.add(o); }
    g.position.set(...mid); g.rotation.y = yaw; S.scene.add(g); if (S.near !== undefined) g.visible = S.near;
    const me = { g, mid, yaw, W, H, BOX, top: mid[1] + .03,
      /** Red pins are open, white ones still have to be earned. Where places lie close together one pin stands for them. */
      pins(G) {
        const all = window.Places.ALL.map(p => ({
          o: window.Places.open(G, p), x: ((p.at[0] / 360 + .5 - BOX[0]) / (BOX[2] - BOX[0]) - .5) * W,
          z: ((my(p.at[1]) - BOX[1]) / (BOX[3] - BOX[1]) - .5) * H
        })).sort((a, b) => b.o - a.o),
          put = [];
        for (const p of all) if (put.every(q => Math.hypot(p.x - q.x, p.z - q.z) > .0095)) put.push(p);
        const m = new THREE.Matrix4(), e = new THREE.Euler(), k = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(),
          col = new THREE.Color();
        put.forEach((p, i) => {
          k.setFromEuler(e.set(Math.sin(i * 2.4) * .2, 0, Math.cos(i * 1.7) * .22));
          const y = .005 + at(p.x / W + .5, p.z / H + .5); m.compose(up.set(p.x, y, p.z), k, one);
          pin.setMatrixAt(i, m); up.set(0, .018, 0).applyQuaternion(k).add(new THREE.Vector3(p.x, y, p.z));
          m.compose(up, k, one); ball.setMatrixAt(i, m); ball.setColorAt(i, col.set(p.o ? 0xd8361a : 0xf0ece0));
        });
        for (const o of [ball, pin]) { o.count = put.length; o.instanceMatrix.needsUpdate = true; }
        ball.instanceColor.needsUpdate = true; } };
    return me;
  }
  window.Relief = { make };
})();
