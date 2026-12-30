/* The main menu as a place: the player walks around the sailing club (js/marina.js draws it) and uses the things in it. Switched off in Settings, or where it cannot run, the simple menu shows as before. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), D = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
    wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const EYE = 1.66, HAND = 12, REACH = 3.4, INK = '#102d38', PAPER = '#f6f2e6', RED = '#c93a16', SEA = '#0f5a68';
  let G, S, W, room0 = 0, on = false, ready = false, gone = false, booted = false;
  const me = { x: -13, z: -2, y: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, step: 0 }, keys = {}, stick = { id: null, x: 0, y: 0 },
    pad = { x: 0, y: 0, run: false }, view = { id: null };
  let path = null, goal = null, turn = null, near = null, used = false;

  /* ---------- the floor: a height for every 15 cm, or nothing ---------- */
  function floor(q) {
    const h = new Float32Array(q.nx * q.ny); let o = 0;
    for (let i = 0; i < q.r.length; i += 2) { const v = q.r[i], n = q.r[i + 1]; if (v) h.fill(q.lo + v * q.q, o, o + n); o += n; }
    W = { ...q, h }; lock();
  }
  /** The shop and the boathouse stay shut until what belongs in them has come. */
  const open = { shop: false, works: false }, HALL = { shop: 'STORE', works: 'WORKS' };
  function lock() {
    W.shut = {};
    for (const k in HALL) {
      const H = Marina[HALL[k]], L = W.shut[k] = [];
      for (let c = 0; c < W.h.length; c++)
        if (W.h[c]) {
          const [x, z] = mid(c);
          if (x > H.x0 - (H.west ? .1 : 0) && x < H.x1 && z > H.z0 && z < H.z1 + (H.west ? 0 : .1)) { L.push([c, W.h[c]]); if (!open[k]) W.h[c] = 0; }
        }
    }
  }
  function unlock(k) { open[k] = true; for (const [c, h] of W.shut[k]) W.h[c] = h; if (k === 'works') shelf(); things(); }
  const cell = (x, z) => {
    const i = Math.floor((x - W.x) / W.s), j = Math.floor((z - W.z) / W.s);
    return i < 0 || j < 0 || i >= W.nx || j >= W.ny ? -1 : j * W.nx + i;
  }, level = (x, z) => { const c = cell(x, z); return c < 0 ? 0 : W.h[c]; }, mid = c => [W.x + (c % W.nx + .5) * W.s, W.z + (Math.floor(c / W.nx) + .5) * W.s];
  function nearest(x, z, max = 14) {
    let c = cell(x, z);
    if (c >= 0 && W.h[c]) return c;
    let best = -1, d = 1e9; const i0 = Math.floor((x - W.x) / W.s), j0 = Math.floor((z - W.z) / W.s);
    for (let j = -max; j <= max; j++)
      for (let i = -max; i <= max; i++) {
        const a = i0 + i, b = j0 + j, r = i * i + j * j;
        if (r < d && a >= 0 && b >= 0 && a < W.nx && b < W.ny && W.h[b * W.nx + a]) { d = r; best = b * W.nx + a; }
      }
    return best;
  }
  const clear = (a, b) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (W.s * .5)); let h = level(...a);
    for (let i = 1; i <= n; i++) {
      const q = level(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n);
      if (!q || Math.abs(q - h) > .35) return false;
      h = q;
    }
    return true;
  };
  /** The way from here to there, then pulled straight. */
  function route(x, z) {
    const s = nearest(me.x, me.z), e = nearest(x, z);
    if (s < 0 || e < 0) return null;
    const n = W.nx, g = new Float32Array(W.h.length).fill(1e9), from = new Int32Array(W.h.length).fill(-1), [ex, ez] = [e % n, Math.floor(e / n)],
      est = c => Math.hypot(c % n - ex, Math.floor(c / n) - ez), heap = [[est(s), s]];
    g[s] = 0;
    const push = v => {
      let i = heap.push(v) - 1;
      while (i) { const p = i - 1 >> 1; if (heap[p][0] <= v[0]) break; heap[i] = heap[p]; i = p; }
      heap[i] = v;
    }, pop = () => {
      const top = heap[0], v = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= v[0]) break;
          heap[i] = heap[c]; i = c;
        }
        heap[i] = v;
      }
      return top;
    };
    while (heap.length) {
      const [f, c] = pop();
      if (c === e) break;
      if (f > g[c] + est(c) + 1e-3) continue;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const t = c + i + j * n;
        if (!W.h[t] || Math.abs(W.h[t] - W.h[c]) > .24 || i && j && (!W.h[c + i] || !W.h[c + j * n])) continue;
        const q = g[c] + (i && j ? 1.414 : 1);
        if (q < g[t] - 1e-4) { g[t] = q; from[t] = c; push([q + est(t), t]); }
      }
    }
    if (g[e] > 1e8) return null;
    const P = [];
    for (let c = e; c >= 0; c = from[c]) P.push(mid(c));
    P.reverse(); P[0] = [me.x, me.z]; const out = [P[0]]; let i = 0;
    while (i < P.length - 1) { let k = P.length - 1; while (k > i + 1 && !clear(P[i], P[k])) k -= Math.max(1, (k - i) >> 3); out.push(P[k]); i = k; }
    return out.slice(1);
  }

  /* ---------- what can be used, and what it opens ---------- */
  let THINGS = [], LIST = [];
  const click = id => $(id).click();
  function things() {
    const B = S.man.boards, L = S.man.places, c = n => {
      const p = B[n].p || null;
      if (!p) return B[n].c;
      return [0, 1, 2].map(i => p.reduce((s, q) => s + q[i], 0) / 4);
    };
    const nrm = n => {
      const p = B[n].p, a = [0, 1, 2].map(i => p[1][i] - p[0][i]), b = [0, 1, 2].map(i => p[3][i] - p[0][i]);
      const v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...v);
      return v.map(q => q / l);
    };
    const front = (n, d) => {
      const a = c(n), v = nrm(n), l = Math.hypot(v[0], v[2]);
      return [a[0] + v[0] / l * d, a[2] + v[2] / l * d];
    }, board = (n, d, o) => ({ at: c(n), stand: front(n, d), ...o });
    THINGS = [
      {
        id: 'sail', at: [L.live[0], L.live[1] + 1.1, L.live[2]], r: 2.0, stand: [L.live[0] + 1.9, L.live[2] + 1.0], name: tr`Set sail`,
        act: () => leaveFor(() => G.setSail(false)), big: 1, reach: 7.5
      },
      {
        id: 'parts', at: [L.parts[0], L.parts[1] + .1, L.parts[2]], r: 1.4, stand: [L.parts[0] + 1.6, L.parts[2] + 1.5],
        name: tr`Boat parts`, act: () => window.Parts.open(G, true)
      },
      board('Board_wind', 1.5, { id: 'wind', r: .7, name: tr`Wind`, act: () => winds(true) }),
      board('Board_calendar', 1.75, { id: 'race', r: .95, in: 1, name: tr`Race`, act: () => G.openRaces() }),
      board('Board_training', 1.65, { id: 'school', r: .9, in: 1, name: tr`Training`, act: () => G.openSchool() }),
      board('Board_notice', 1.75, { id: 'learn', r: .95, in: 1, name: tr`How to sail`, act: () => click('learn') }),
      board('Screen', 1.15, { id: 'prof', r: .42, in: 1, name: tr`Profile`, act: () => window.Clubhouse.open(G) }),
      board('Radio', 1.0, { id: 'online', r: .3, in: 1, name: tr`Race online`, act: () => { G.openRaces(); window.Rooms.open(); } }),
      board('Board_settings', 1.2, { id: 'set', r: .32, in: 1, name: tr`Settings`, act: () => G.settings(true) }),
      {
        id: 'map', at: [c('Table_map')[0], c('Table_map')[1] + .06, c('Table_map')[2]], r: .5, in: 1,
        stand: [c('Table_map')[0], c('Table_map')[2] + .95], name: tr`Map`, act: () => dive()
      },
      { id: 'bell', at: [-4.70, 3.22, -8.86], r: .28, in: 1, stand: [-4.7, -10.2], name: tr`Ship's bell`, act: () => { bell(); } }
    ];
    const goods = (id, place, dx, dz, r, name, shelf, at = [0, 0, 0]) => ({
      id, in: 2, r, at: [L[place][0] + at[0], L[place][1] + at[1], L[place][2] + at[2]], stand: [L[place][0] + dx, L[place][2] + dz], name,
      act: () => window.Shop.open(G, shelf)
    }),
      shelf = id => window.Shop.SHELF.find(K => K.id === id).name;
    if (open.shop)
      THINGS.push(goods('counter', 'shop_counter', 0, 1.15, .75, tr`Counter`), goods('vests', 'shop_vests', .15, 1.0, .5, shelf('vest'), 'vest'), goods('suits', 'shop_suits', 1.05, 0, .55, shelf('suit'), 'suit'), goods('ropes', 'shop_ropes', -1.05, 0, .55, shelf('sheet'), 'sheet'), goods('caps', 'shop_table', 0, 1.05, .5, tr`Caps and sunglasses`, 'cap'), goods('case', 'shop_case', -.3, 1.1, .35, tr`Compasses and wind vanes`, 'compass'), goods('paint', 'shop_paint', 0, 1.1, .4, shelf('hull'), 'hull'), goods('care', 'shop_paint', 1.0, 1.1, .4, tr`Boat care`, 'care', [1.0, 0, 0]));
    const D2 = L.shop_door,
      shop = open.shop
        ? { id: 'shop', at: [D2[0], 2.55, Marina.STORE.z1 + .1], r: 0, stand: [D2[0], Marina.STORE.z1 - 1.0], name: tr`Shop`, walk: 1 }
        : { id: 'shop', at: [D2[0], 2.5, Marina.STORE.z1], r: .9, stand: [D2[0], Marina.STORE.z1 + 1.1], name: tr`Shop`, act: () => window.Shop.open(G) },
      shopout = { id: 'shopout', at: [D2[0], 2.75, Marina.STORE.z1], r: 0, in: 2, stand: [D2[0], Marina.STORE.z1 + 1.6], name: tr`Outside`, walk: 1 };
    const H = Marina.WORKS, D3 = [H.x0, 0, (H.door[0] + H.door[1]) / 2],
      bench = (id, place, dx, dz, r, name, tab, up = 0) => ({
        id, in: 3, r, at: [L[place][0], L[place][1] + up, L[place][2]], stand: [L[place][0] + dx, L[place][2] + dz], name,
        act: () => window.Bench.open(G, tab), reach: 3.9
      });
    if (open.works)
      THINGS.push(bench('hull3', 'hangar_hull', -.3, 1.75, .8, tr`Look after the hull`, 'hull', .15), bench('foils', 'hangar_foils', 0, -1.35, .55, tr`Look after the foils`, 'foil', .1), bench('rigs', 'hangar_rig', -1.6, 0, .65, tr`Look after the rigging`, 'rig'), bench('book', 'hangar_book', -.85, 0, .32, tr`Logbook`, 'book', .06), {
        ...bench('slate', 'hangar_slate', -1.7, .25, .5, tr`Condition of the boat`), reach: 3.4
      }, {
        id: 'stores', in: 3, r: .7, at: L.hangar_shelf, stand: [L.hangar_shelf[0], L.hangar_shelf[2] + 1.35], name: tr`Buy supplies`,
        act: () => window.Shop.open(G, 'care')
      });
    const hangar = open.works
      ? [
        { id: 'hangar', at: [D3[0] + .1, 2.6, D3[2]], r: 0, stand: [D3[0] + 1.15, D3[2]], name: tr`Boathouse`, walk: 1 },
        { id: 'hangarout', at: [D3[0], 2.9, D3[2]], r: 0, in: 3, stand: [D3[0] - 1.9, D3[2]], name: tr`Outside`, walk: 1 }
      ]
      : [{ id: 'hangar', at: [D3[0], 2.6, D3[2]], r: 1.4, stand: [D3[0] - 1.3, D3[2]], name: tr`Boathouse`, act: () => window.Bench.open(G) }];
    const door = { id: 'door', at: [-3, 4.9, -6.2], r: 0, stand: [-3, -10.4], name: tr`Clubhouse`, walk: 1 },
      out = { id: 'out', at: [-3, 2.9, -8.5], r: 0, in: 1, stand: [-2.4, -4.6], name: tr`Outside`, walk: 1 };
    for (const t of [...THINGS]) { const s = nearest(t.stand[0], t.stand[1], 20); if (s >= 0) t.stand = mid(s); else console.warn('no place to stand:', t.id); }
    const way = (id, at, stand, name, max) => ({ id, at, stand, name, max, r: 0, walk: 1 }),
      ways = [
        way('dock', [0, 1.95, 9.5], [0, 25.6], tr`Dock`), way('garden', [-21, 3.5, -9.4], [-21.45, -13.2], tr`Garden`, 20),
        way('fire', [-38.2, 2.7, -7], [-35.9, -7.1], tr`Fire place`, 30)
      ];
    THINGS.push(door, out, shop, ...ways, ...(open.shop ? [shopout] : []), ...hangar); near = null; over(null);
    $('cpins').innerHTML = THINGS.map(t => `<button class="cpin" data-t="${t.id}" tabindex="-1" hidden><i></i><span>${t.name}</span></button>`).join('');
    for (const e of $('cpins').children) {
      const t = THINGS.find(q => q.id === e.dataset.t); t.pin = e;
      e.onclick = () => { if (fresh()) return; if (t.walk) grab(); choose(t); };
    }
    care();
  }
  /** Whether the boat wants looking after: a mark on the way to the boathouse, there and in the menus. */
  function care() {
    const w = !!window.Care.worst(G); THINGS.find(t => t.id === 'hangar')?.pin.classList.toggle('badge', w);
    $('clist').querySelector('[data-id=hangar]')?.classList.toggle('badge', w);
    $('hangar').classList.toggle('badge', w);
  }
  /** On the shelves stands what the player has. */
  function shelf() {
    for (const o of S.rooms.works.all || []) {
      const m = /^c_([a-z]+)_(\d)/.exec(o.name);
      if (m) {
        const k = m[1] === 'bucket' ? 'sponge' : m[1];
        o.userData.out = window.Care.GOODS[k].n ? +m[2] > window.Care.packs(G, k) : !window.Care.have(G, k);
      }
    }
    S.near3 = null;
  }
  function choose(t) {
    used = true; winds(false);
    if (!t) return;
    const d = Math.hypot(t.at[0] - me.x, t.at[2] - me.z);
    if (!t.walk && d < (t.reach || REACH)) { path = null; face(t); return use(t); }
    walk(t.stand, t);
  }
  function face(t) {
    turn = [Math.atan2(-(t.at[0] - me.x), -(t.at[2] - me.z)), Math.atan2(t.at[1] - (me.y + EYE), Math.hypot(t.at[0] - me.x, t.at[2] - me.z))];
  }
  function use(t) { if (t.walk) return; stop(); if (t.big) return t.act(); setTimeout(() => on && t.act(), RM ? 0 : 180); }
  function walk(to, t) { const p = route(...to); if (!p) return; path = p; goal = t || null; turn = null; }
  const stop = () => { me.vx = me.vz = 0; for (const k in keys) delete keys[k]; path = goal = null; };

  /* ---------- down to the map on the chart table, and up again ---------- */
  let dip = null, relief = null;                           // dip: how far down the camera is (k), which way it goes, and how long it has waited for the big map
  /** Where the camera has to be for the map on the table to fill the window just as the big one will. */
  function above() {
    const T = relief, A = innerWidth / innerHeight, fov = A < 1 ? 62 : 44;
    return { fov, x: T.mid[0], z: T.mid[2], y: T.top + window.Atlas.span(A) / Math.sqrt(A) * T.W / (T.BOX[2] - T.BOX[0]) / 2 / Math.tan(fov * D / 2) };
  }
  function dive() {
    if (dip) return;
    if (!relief || RM) return leaveFor(() => window.Atlas.open(G));
    stop(); list(false); winds(false); near?.pin?.classList.remove('near'); near = null; $('cuse').hidden = true;
    dip = { k: 0, way: 1, t: 0, fov: S.cam.fov, yaw: relief.yaw + 2 * Math.PI * Math.round((me.yaw - relief.yaw) / 2 / Math.PI) };
    document.body.classList.add('dip');
    window.Atlas.load(G).catch(() => {});
    sync();
  }
  function rise() {
    if (dip) {
      dip.way = -1; face(THINGS.find(t => t.id === 'map')); [me.yaw, me.pitch] = turn; turn = null;
      dip.yaw = relief.yaw + 2 * Math.PI * Math.round((me.yaw - relief.yaw) / 2 / Math.PI); relief.pins(G);
    }
  }
  function surface() { if (!dip) return; S.cam.fov = dip.fov; S.cam.updateProjectionMatrix(); dip = null; document.body.classList.remove('dip'); }
  function dipping(dt) {
    dip.k = clamp(dip.k + dip.way * dt / 1.7, 0, 1);
    if (dip.k >= 1) dip.t += dt;
    if (dip.way < 0 && dip.k <= 0) return surface();
    const C = S.cam, a = above(), e = k => k * k * (3 - 2 * k), k = e(dip.k), q = e(clamp(dip.k * 1.25 - .25, 0, 1));
    C.position.set(C.position.x + (a.x - C.position.x) * k, C.position.y + (a.y - C.position.y) * q, C.position.z + (a.z - C.position.z) * k);
    C.rotation.set(me.pitch + (-Math.PI / 2 - me.pitch) * k, me.yaw + (dip.yaw - me.yaw) * k, 0);
    C.fov = dip.fov + (a.fov - dip.fov) * k; C.updateProjectionMatrix();
  }
  function leaveFor(f) {
    const c = $('cfade');
    if (RM) return f();
    c.classList.add('on');
    setTimeout(() => { f(); setTimeout(() => c.classList.remove('on'), 60); }, 380);
  }

  /* ---------- menu, wind, hints ---------- */
  function list(open, byKey) {
    const l = $('clist'), b = $('cmenu'); l.hidden = !open; b.setAttribute('aria-expanded', open);
    if (open) {
      used = true; winds(false); const f = l.querySelector('[data-id=fill]');
      if (f) f.textContent = window.Device.word();
      if (byKey) l.querySelector('button').focus({ preventScroll: true });
    }
    sync();
  }
  function winds(open, byKey) {
    const w = $('cwinds');
    if (w.hidden === !open) return;
    w.hidden = !open;
    if (open) {
      list(false); const k = Math.round(G.wind.mean * 1.94384);
      for (const b of $('cwindset').children) b.setAttribute('aria-checked', +b.dataset.kn === k);
      if (byKey) ($('cwindset').querySelector('[aria-checked=true]') || $('cwindok')).focus({ preventScroll: true });
    }
    sync();
  }
  function menu() {
    LIST = [['sail', tr`Set sail`, () => leaveFor(() => G.setSail(false))], ['map', tr`Map`, () => leaveFor(() => window.Atlas.open(G))], ['race', tr`Race`, () => G.openRaces()], ['online', tr`Race online`, () => {
      G.openRaces(); window.Rooms.open();
    }], ['school', tr`Training`, () => G.openSchool()], ['parts', tr`Boat parts`, () => window.Parts.open(G, true)], ['shop', tr`Shop`, () => window.Shop.open(G)], ['hangar', tr`Boathouse`, () => leaveFor(() => window.Bench.open(G))], ['prof', tr`Profile`, () => window.Clubhouse.open(G)], ['wind', tr`Wind`, () => winds(true)], ['learn', tr`How to sail`, () => click('learn')], ['set', tr`Settings`, () => G.settings(true)], ...(window.Device.can ? [['fill', tr`Full screen`, () => window.Device.fill()]] : [])];
    const tongues = Object.entries(LANG.all).map(([k, l]) => `<button role="radio" data-lang="${k}" lang="${k}" aria-label="${l.name}" aria-checked="${LANG.now === k}">${k.toUpperCase()}</button>`).join('');
    $('clist').innerHTML = LIST.map(([id, n]) => `<button data-id="${id}">${n}</button>`).join('') + `<div role="radiogroup" aria-label="${tr`Language`}">${tongues}</div>`;
    $('clist').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.lang) return LANG.set(b.dataset.lang);
      list(false); stop(); LIST.find(q => q[0] === b.dataset.id)[2]();
    };
    $('cmenu').onclick = e => list($('clist').hidden, !e.detail); $('csnd').onclick = () => { click('snd'); if (G.sound.on) bell(); };
    $('cwindset').innerHTML = [...$('winds').children].map(b => `<button role="radio" data-kn="${b.dataset.kn}">${b.innerHTML}</button>`).join('');
    $('cwindset').onclick = e => {
      const b = e.target.closest('[data-kn]');
      if (!b) return;
      G.setWind(+b.dataset.kn);
      for (const q of $('cwindset').children) q.setAttribute('aria-checked', q === b);
      paint('wind');
    };
    $('cwindok').onclick = () => winds(false);
    $('cpurse').onclick = () => { stop(); window.Shop.open(G); };
    $('cuse').onclick = () => near && choose(near);
    $('csimple').onclick = () => { G.ui.club = false; G.applyUI(); G.save(); choice(); };
  }
  const sign = () => { $('csnd').setAttribute('aria-pressed', G.sound.want); $('csnd').textContent = G.sound.want ? tr`Sound on` : tr`Sound off`; };

  /* ---------- the mouse looks around, as in a first-person game ----------
     A click hands the mouse to the view (pointer lock): the cursor is gone and a dot marks what is aimed at. Before that, and where the browser refuses, the view follows the cursor as far as the window goes.
     Any page or panel that needs the cursor gives it back (sync), and closing it takes it again. */
  let mouse = false, held = false, wants = false, had = false, freed = 0, came = 0, looked = -9, edge = 0;
  const free = () => on && !dip && !window.Bench.on && !window.Bench.away && !covered() && ['settings', 'card', 'clist', 'cwinds'].every(i => $(i).hidden);
  const fresh = () => performance.now() - came < 700;      // the end of a double click on the button that led here
  let asked = false;                                       // asking twice for one click makes the browser take the cursor away again
  function grab() {
    const c = $('club');
    if (held || asked || !mouse || !c.requestPointerLock) return;
    try {
      const r = c.requestPointerLock(), done = () => { asked = false; };
      if (r?.then) { asked = true; r.then(done, done); }
    } catch (e) { /* the view then follows the free cursor */ }
  }
  /* The Esc that closes a page must be up before the view takes the cursor: some browsers free it when the key is released, and that would open the menu. */
  let esc = false; const back = () => { if (wants && had && !esc && free()) grab(); };
  function sync() { const w = free(); if (!w && held) document.exitPointerLock(); if (w === wants) return; wants = w; back(); }
  function look(dx, dy) {
    const k = .0023 * (S.cam.fov / 64), m = 150; me.yaw -= clamp(dx, -m, m) * k;
    me.pitch = clamp(me.pitch - clamp(dy, -m, m) * k, -1.35, 1.35); looked = S.t; turn = null;
  }
  /** What the dot in the middle points at: the thing itself, or its label. */
  function aim() {
    const x = innerWidth / 2, y = innerHeight / 2;
    return pick(x, y) || THINGS.find(t => !t.pin.hidden && Math.hypot(t.px - x, t.py - y) < 30) || null;
  }

  /* ---------- hands: mouse, finger, keys ---------- */
  function hands() {
    const c = $('club'), pads = () => matchMedia('(pointer:coarse)').matches, corner = e => {
      const q = $('cstick').getBoundingClientRect();
      return e.clientX < q.right + 10 && e.clientY > q.top - 10;
    };      // the walking stick only listens in its corner
    c.addEventListener('pointerdown', e => {
      mouse = e.pointerType === 'mouse'; if (e.target !== c) return; const was = free(); list(false); winds(false); document.activeElement?.blur?.();
      if (mouse) {
        if (e.button) return;
        if (fresh()) return grab();
        if (held) { const t = aim(); t ? choose(t) : tapAt(innerWidth / 2, innerHeight / 2); return; }
        const t = was && pick(e.clientX, e.clientY); t ? choose(t) : grab();
        return;
      }
      if (e.pointerType !== 'mouse' && stick.id === null && corner(e)) {
        stick.id = e.pointerId; stick.x0 = e.clientX; stick.y0 = e.clientY; stick.x = stick.y = 0; stick.t = performance.now();
        const s = $('cstick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('held');
        c.setPointerCapture(e.pointerId);
        return;
      }
      if (view.id !== null) return;
      view.id = e.pointerId; view.x = view.x0 = e.clientX; view.y = view.y0 = e.clientY; view.t = performance.now();
      view.far = 0; view.touch = e.pointerType !== 'mouse'; c.setPointerCapture(e.pointerId); turn = null;
      c.classList.add('drag');
    });
    c.addEventListener('pointermove', e => {
      if (e.pointerId === stick.id) {
        const R = 52, dx = e.clientX - stick.x0, dy = e.clientY - stick.y0, l = Math.hypot(dx, dy), k = Math.min(1, l / R) / (l || 1);
        stick.x = dx * k; stick.y = dy * k;
        $('cstick').firstElementChild.style.transform = `translate(${stick.x * R}px,${stick.y * R}px)`;
        if (l > 8) { path = goal = null; used = true; }
        return;
      }
      if (e.pointerId === view.id) {
        const dx = e.clientX - view.x, dy = e.clientY - view.y, k = (view.touch ? .0052 : .0034) * (S.cam.fov / 60);
        view.x = e.clientX; view.y = e.clientY;
        view.far = Math.max(view.far, Math.hypot(e.clientX - view.x0, e.clientY - view.y0));
        if (view.far > 5) {
          const w = G.ui.look === 'drag' ? 1 : -1; me.yaw += dx * k * w; me.pitch = clamp(me.pitch + dy * k * w, -1.25, 1.25);
        } /* a swipe turns the head that way, or drags the picture: Settings, Controls */
        return;
      }
      mouse = e.pointerType === 'mouse';
      if (mouse && !held && e.target === c && !((c.n = (c.n || 0) + 1) % 3)) {
        const h = pick(e.clientX, e.clientY); c.style.cursor = h ? 'pointer' : ''; over(h);
      }
    });
    const up = e => {
      if (e.pointerId === stick.id) {
        const tap = performance.now() - stick.t < 300 && Math.hypot(stick.x, stick.y) < .16; stick.id = null;
        stick.x = stick.y = 0; const s = $('cstick'); s.classList.remove('held'); s.style.left = s.style.top = '';
        s.firstElementChild.style.transform = '';
        if (tap && e.type === 'pointerup') tapAt(e.clientX, e.clientY);
      }
      if (e.pointerId === view.id) {
        view.id = null; c.classList.remove('drag');
        if (view.far < 7 && performance.now() - view.t < 450 && e.type === 'pointerup') tapAt(e.clientX, e.clientY);
      }
    };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keyup', e => { delete keys[e.code]; }); addEventListener('blur', () => { for (const k in keys) delete keys[k]; });
    document.addEventListener('mousemove', e => {
      if (!mouse || !free()) return;
      look(e.movementX, e.movementY); const x = e.clientX / innerWidth;
      edge = held || c.requestPointerLock || e.target !== c ? 0 : x < .03 ? 1 : x > .97 ? -1 : 0;
    });
    document.documentElement.addEventListener('mouseleave', () => { edge = 0; });
    addEventListener('keydown', e => { if (e.code === 'Escape') esc = true; }, true);
    const rest = () => { if (esc) { esc = false; setTimeout(back, 60); } };
    addEventListener('keyup', e => { if (e.code === 'Escape') rest(); }, true);
    addEventListener('blur', rest);
    document.addEventListener('pointerlockchange', () => {
      held = document.pointerLockElement === c; c.classList.toggle('aim', held);
      if (held) { had = true; c.style.cursor = ''; if (!free()) document.exitPointerLock(); return; }
      over(null);
      if (free()) { freed = performance.now(); list(true, true); }
    });      // Esc: the browser gives the cursor back, and the menu opens
    c.classList.toggle('touch', pads());
  }
  const ray = () => { const r = S.ray ??= new THREE.Raycaster(); return r; };
  function pick(px, py) {
    const r = ray(); r.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), S.cam);
    const o = r.ray.origin, d = r.ray.direction, room = where(); let best = null, bd = 40;
    for (const t of THINGS) {
      if (!t.r || (t.in || 0) !== room) continue;
      const v = new THREE.Vector3(...t.at).sub(o), a = v.dot(d);
      if (a < 0) continue;
      const m = Math.sqrt(Math.max(0, v.lengthSq() - a * a));
      if (m < t.r && a < Math.min(bd, HAND)) { bd = a; best = t; }
    }
    return best;
  }
  function tapAt(px, py) {
    used = true; const t = pick(px, py);
    if (t) return choose(t);
    const o = S.ray.ray.origin, d = S.ray.ray.direction, ins = Marina.roomAt; let was = ins(o.x, o.z);
    for (let s = .4; s < 45; s += .07) {
      const x = o.x + d.x * s, y = o.y + d.y * s, z = o.z + d.z * s, i = ins(x, z);
      if (i !== was) {
        const H = Marina.ROOMS[(i || was) - 1]; const [e, a, b] = H.west ? [x - H.x0, z, .25] : [z - H.z1, x, .25];
        if (!(Math.abs(e) < b && a > H.door[0] && a < H.door[1] && y < H.door[2])) return;
        was = i;
      }
      if (y < -.1) return;
      const h = level(x, z);
      if (h && y <= h + .02) { walk([x, z]); return; }
    }
  }
  function over(t) { if (!S || S.over === t) return; S.over?.pin?.classList.remove('on'); S.over = t; t?.pin?.classList.add('on'); }
  const where = () => Marina.roomAt(me.x, me.z + .05), inside = () => where() > 0;
  function key(e) {
    if (dip) { if (e.code === 'Escape' && dip.way > 0) dip.way = -1; return; }
    if (e.code === 'Escape') {
      if (performance.now() - freed < 300) return;
      if (!$('clist').hidden || !$('cwinds').hidden) { list(false); winds(false); $('cmenu').focus({ preventScroll: true }); } else list(true, true);
      return;
    }
    if (e.target.closest?.('button,input,select') && (e.code === 'Enter' || e.code === 'Space' || e.code.startsWith('Arrow') || e.code === 'Tab')) {
      const l = [...(e.target.closest('#clist,#cwindset')?.querySelectorAll('button') || [])], i = l.indexOf(e.target.closest('button')),
        k = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code];
      if (l.length && k) { e.preventDefault(); l[(i + k + l.length) % l.length].focus(); }
      if (l.length || !k) return;
    }
    if ((e.code === 'Enter' || e.code === 'KeyE') && !e.repeat) { if (near) { e.preventDefault(); choose(near); } return; }
    keys[e.code] = 1;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (MOVE.some(k => keys[k])) { path = goal = turn = null; used = true; }
  }
  const MOVE = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ'], has = (...k) => k.some(q => keys[q]) ? 1 : 0;

  /** The sticks of a game controller (js/stick.js): walk with the left one, look with the right one. */
  function hand(x, y, lx, ly, run, dt) {
    pad.x = pad.y = 0; if (dip || !free()) return; if (x || y) { path = goal = turn = null; used = true; } pad.x = x; pad.y = y; pad.run = run;
    if (lx || ly) {
      me.yaw -= lx * Math.abs(lx) ** .5 * 2.5 * dt;
      me.pitch = clamp(me.pitch - ly * Math.abs(ly) ** .5 * 1.7 * dt, -1.25, 1.25); turn = null; looked = S.t;
    }
  }
  /** Its first button uses what is in the middle of the picture, or else what stands near. */
  function act() { if (dip || !free()) return; const t = aim() || near; if (t) choose(t); }

  /* ---------- walking ---------- */
  function move(dt) {
    me.yaw += (has('ArrowLeft', 'KeyQ') - has('ArrowRight') + edge * .8) * dt * 1.9;
    let f = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') - stick.y - pad.y, r = has('KeyD') - has('KeyA') + stick.x + pad.x,
      v = pad.run || has('ShiftLeft', 'ShiftRight') ? 4.4 : 2.6;
    const n = Math.hypot(f, r);
    if (n > 1) { f /= n; r /= n; }
    const s = Math.sin(me.yaw), c = Math.cos(me.yaw); let wx = (-s * f + c * r) * v, wz = (-c * f - s * r) * v;
    if (path) {
      let [x, z] = path[0], dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
      if (d < (path.length > 1 ? .22 : .08)) {
        path.shift();
        if (!path.length) { path = null; const t = goal; goal = null; if (t && !t.walk) { face(t); use(t); } wx = wz = 0; }
      } else {
        const left = path.reduce((q, p, i) => q + (i ? Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) : d), 0),
          sp = Math.min(left > 9 ? 4.2 : 3, .5 + left * 2.6);
        wx = dx / d * sp; wz = dz / d * sp;
        if (view.id === null && S.t - looked > 1) {
          const to = goal && !goal.walk && left < 2.2 ? Math.atan2(-(goal.at[0] - me.x), -(goal.at[2] - me.z)) : Math.atan2(-dx, -dz);
          me.yaw += wrap(to - me.yaw) * (1 - Math.exp(-dt * 3.4));
          me.pitch += (-.05 - me.pitch) * (1 - Math.exp(-dt * 1.6));
        }
      }
    }
    if (turn && view.id === null) {
      const k = 1 - Math.exp(-dt * 7); me.yaw += wrap(turn[0] - me.yaw) * k; me.pitch += (turn[1] - me.pitch) * k;
      if (Math.abs(wrap(turn[0] - me.yaw)) < .004) turn = null;
    }
    const k = 1 - Math.exp(-dt * 11); me.vx += (wx - me.vx) * k; me.vz += (wz - me.vz) * k;
    const h = level(me.x, me.z), free = (x, z) => {
      const q = level(x, z);
      return q && (!h || Math.abs(q - h) < .4);
    }, nx = me.x + me.vx * dt, nz = me.z + me.vz * dt;
    if (free(nx, nz)) {
      me.x = nx; me.z = nz;
    } else if (free(nx, me.z)) {
      me.x = nx; me.vz *= .5;
    } else if (free(me.x, nz)) {
      me.z = nz; me.vx *= .5;
    } else if (!h) { const c = nearest(me.x, me.z, 60); if (c >= 0) [me.x, me.z] = mid(c); path = null; } else me.vx = me.vz = 0;
    const y = level(me.x, me.z) || me.y, sp = Math.hypot(me.vx, me.vz), was = Math.floor(me.step / .75);
    me.y += (y - me.y) * (1 - Math.exp(-dt * 12)); me.step += sp * dt;
    if (Math.floor(me.step / .75) !== was) foot();
    const b = RM ? 0 : Math.min(1, sp / 2.5), a = me.step / .75 * Math.PI, C = S.cam;
    C.position.set(me.x + Math.cos(me.yaw) * Math.cos(a) * .010 * b, me.y + EYE - Math.abs(Math.sin(a)) * .030 * b + (RM ? 0 : Math.sin(S.t * 1.1) * .0025), me.z - Math.sin(me.yaw) * Math.cos(a) * .010 * b);
    C.rotation.set(me.pitch, me.yaw, 0);
    if (dip) dipping(dt);
  }

  /* ---------- labels on things ---------- */
  const v3 = () => (S.v ??= new THREE.Vector3());
  function pins() {
    const room = where(), wide = innerWidth, h = innerHeight; let best = null, score = 0; S.cam.updateMatrixWorld();
    for (const t of THINGS) {
      const p = v3().set(...t.at), d = Math.hypot(t.at[0] - me.x, t.at[2] - me.z), max = t.max ? t.max : t.id === 'sail' || t.walk ? 40 : room ? 12 : 11;
      if (t.r) p.y += Math.min(.5, t.r * .55);
      p.project(S.cam);
      let show = (t.in || 0) === room && d < max && p.z < 1 && Math.abs(p.x) < .96 && Math.abs(p.y) < .92;
      if (t.walk && d < 2.4 || t.id === 'dock' && me.z > .5) show = false;
      if (!room && !t.walk && t.id !== 'sail' && me.z < -8.5 && d > 5) show = false;
      const c = 1 - Math.hypot(p.x * .8, p.y * .6); const w = c * (t.reach ? .35 : 1.4 - d / 6);
      if (show && !t.walk && d < (t.reach || REACH) && c > .25 && w > score) { score = w; best = t; }
      if (t.pin.hidden !== !show) t.pin.hidden = !show;
      if (show) {
        t.px = (p.x * .5 + .5) * wide; t.py = (.5 - p.y * .5) * h;
        t.pin.style.transform = `translate(${t.px.toFixed(1)}px,${t.py.toFixed(1)}px)`;
        t.pin.classList.toggle('far', d > (t.big || t.walk ? 40 : room === 2 ? 3.8 : room === 3 ? 4.6 : 6.5));
      }
    }
    if (best !== near) {
      near?.pin?.classList.remove('near'); near = best; near?.pin?.classList.add('near'); const u = $('cuse');
      u.hidden = !near;
      if (near)
        u.innerHTML = `${window.Stick?.on ? `<kbd>${window.Stick.of('lean')}</kbd>` : matchMedia('(pointer:coarse)').matches ? '' : '<kbd>E</kbd>'}${near.name}`;
    }
    if (held) over(aim()); $('chint').classList.toggle('gone', used);
  }

  /* ---------- sounds: only when the player has sound on ---------- */
  const tone = (f, g, len, type) => G.sound.tone('shore', f, g, len, { type });
  function bell() {
    if (!G.sound.on) return;
    for (const [i, t] of [[0, 0], [1, 330]])
      setTimeout(() => {
        for (const [f, g, l] of [[1180, .10, 1.9], [2360 * 1.01, .05, 1.2], [3290, .035, .8], [590, .04, 2.2], [4710, .02, .4]]) tone(f, g, l);
      }, t);
  }
  function foot() {
    if (!G.sound.on) return;
    const A = G.sound.ac, n = A.createBufferSource(), b = A.createBiquadFilter(), q = A.createGain(), t = A.currentTime,
      wood = me.z > 0 && Math.abs(me.x) < 9 || inside() || me.z < -5.9 && me.x > -9 && me.x < 3;
    n.buffer = S.noise ??= (() => {
      const B = A.createBuffer(1, A.sampleRate * .4, A.sampleRate), d = B.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return B;
    })();
    b.type = wood ? 'lowpass' : 'bandpass'; b.frequency.value = wood ? 210 : 1500 + Math.random() * 500;
    b.Q.value = wood ? 2 : .6; q.gain.setValueAtTime(wood ? .30 : .035, t);
    q.gain.exponentialRampToValueAtTime(1e-4, t + (wood ? .13 : .16));
    n.connect(b).connect(q).connect(G.sound.out('shore')); n.start(t, Math.random() * .2, .2);
  }
  /** The little bell over the door of the shop. */
  function tinkle() {
    if (!G.sound.on) return;
    for (const [f, t] of [[2640, 0], [3120, 90], [2640, 210], [2960, 330]]) setTimeout(() => { tone(f, .035, .7); tone(f * 2.76, .012, .3); }, t);
  }
  let clink = 3, gulls = 6;
  function ambient(dt) {
    if (!G.sound.on) return;
    const w = Marina.u.uWind.value, i = S.inside;
    G.sound.update({
      aws: (3 + 7 * w) * (1 - .65 * i), u: (.9 + w) * (1 - .8 * i) * clamp(1.3 - Math.max(0, -me.z) * .06, .25, 1), flap: .16 * w * (1 - i)
    }, S.t);
    if ((clink -= dt * (.4 + w)) < 0) { clink = .5 + Math.random() * 3.2; G.sound.halyard(.010 * (1 - .7 * i) * (.6 + Math.random() * .6)); }
    if ((gulls -= dt) < 0) { gulls = 12 + Math.random() * 40; G.sound.gull((.25 + Math.random() * .7) * (1 - .75 * i)); }
  }

  /* ---------- what is written on the boards ---------- */
  const DRAW = {};
  /** A picture on a board made in Blender. */
  function dress(s) {
    S = s; G = s.game; const B = S.man.boards;
    for (const n in B) {
      const b = B[n], room = !/^(Sign|Way|Emblem|Rib|Board_wind)/.test(n); let g, w, h;
      if (b.p) {
        const [a, c, d, e] = b.p; w = Math.hypot(...a.map((q, i) => c[i] - q)); h = Math.hypot(...a.map((q, i) => e[i] - q));
        g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...c, ...d, ...e], 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
        g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
      }
      else { w = h = b.r * 2; g = new THREE.CircleGeometry(b.r, 40); g.lookAt(new THREE.Vector3(...b.n)); g.translate(...b.c); }
      const k = Math.min((S.small ? 512 : 1024) / Math.max(w, h), 900), c = document.createElement('canvas');
      c.width = Math.round(w * k); c.height = Math.round(h * k); const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      const m = Marina.lit(new THREE.MeshStandardMaterial({ map: t, roughness: n === 'Screen' ? .25 : /Board_wind|training/.test(n) ? .8 : .7 }), {
        bake: 'vertex', flat: true, inside: room,
        u: { uFlat: { value: new THREE.Vector3(...b.l).max(room ? new THREE.Vector3(.36, .29, .21) : new THREE.Vector3(.2, .22, .26)) } }
      });
      m.envMap = S.env;
      if (room) S.own.add(m);
      m.envMapIntensity = .5;
      if (n === 'Screen' || n === 'Radio') {
        m.color.set(0x0a0a0a); m.emissive.set(0xffffff); m.emissiveMap = t; m.emissiveIntensity = n === 'Screen' ? .62 : .5;
      }
      m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2;
      const o = new THREE.Mesh(g, m); o.receiveShadow = true;
      if (room) o.layers.set(1);
      S.scene.add(o); S.boards[n] = { o, c, t, g: c.getContext('2d'), w: c.width, h: c.height };
    }
    paint();
  }
  const FONT = (g, px, w = 700, f = '"Barlow Semi Condensed","Arial Narrow",sans-serif') => {
    g.font = `${w} ${px}px ${f}`;
  }, rough = (g, w, h, a, n = 900) => {
    let s = 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      g.fillStyle = `rgba(${r() < .5 ? '0,0,0' : '255,255,255'},${a * r()})`;
      g.fillRect(r() * w, r() * h, 1 + r() * 2.5, 1 + r() * 2.5);
    }
  };
  const fit = (g, t, max, px, w) => {
    do FONT(g, px--, w); while (g.measureText(t).width > max && px > 8);
  }, wrapped = (g, t, x, y, max, lh, lines = 9) => {
    let l = '', n = 0;
    for (const q of t.split(' ')) {
      if (g.measureText(l + q).width > max && l) { g.fillText(l.trim(), x, y + n++ * lh); l = ''; if (n >= lines) return n; }
      l += q + ' ';
    }
    g.fillText(l.trim(), x, y + n * lh);
    return n + 1;
  };
  const logo = (g, x, y, s, c = '#ff6a3d') => {
    g.save(); g.translate(x, y); g.scale(s, s); g.strokeStyle = g.fillStyle = c; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.arc(92, 17, 12, 0, 7); g.fill();
    for (const p of ['M6 36c9-8 18-8 27 0s18 8 27 0 18-8 27 0 18 8 27 0', 'M18 54c8-7 16-7 24 0s16 7 24 0 16-7 24 0', 'M32 71c7-6 14-6 21 0s14 6 21 0'])
      g.stroke(new Path2D(p));
    g.restore();
  };
  const sheet = (g, x, y, w, h, a, c, f) => {
    g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(a); g.shadowColor = 'rgba(30,16,4,.45)'; g.shadowBlur = w * .035;
    g.shadowOffsetY = w * .014; g.fillStyle = c; g.fillRect(-w / 2, -h / 2, w, h); g.shadowColor = 'transparent';
    g.translate(-w / 2, -h / 2); f(w, h); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath();
    g.arc(w / 2 + 2, h * .05 + 3, w * .022, 0, 7); g.fill(); g.fillStyle = RED; g.beginPath();
    g.arc(w / 2, h * .05, w * .022, 0, 7); g.fill(); g.restore();
  };
  const cork = (g, w, h) => {
    const im = S.tex && null; g.fillStyle = '#b98a57'; g.fillRect(0, 0, w, h); let s = 9;
    const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 9000; i++) {
      const q = r(); g.fillStyle = q < .4 ? `rgba(94,58,26,${.35 * r()})` : `rgba(226,184,128,${.45 * r()})`;
      const k = 1 + r() * 3.4; g.fillRect(r() * w, r() * h, k, k * (.6 + r() * .6));
    }
  };
  const months = [
    tr`Jan#month`, tr`Feb#month`, tr`Mar#month`, tr`Apr#month`, tr`May#month`, tr`Jun#month`, tr`Jul#month`, tr`Aug#month`, tr`Sep#month`,
    tr`Oct#month`, tr`Nov#month`, tr`Dec#month`
  ],
    WHEN = {
      miami: 2, palma: 2, mladez: 2, portoroz: 3, enoshima: 3, kristal: 3, garda: 4, balnea: 4, hyeres: 3, slnava: 5, kiel: 5, torun: 5,
      mara: 5, nida: 5, attersee: 6, balaton: 8, memorial: 8, tatran: 8, slovan: 9, jesenna: 9, sydney: 10,
      oeiras: 0, koper: 2, portimao: 2, lugano: 2, arzachena: 3, murcia: 4, neuchatel: 4, constanta: 4, nechranice: 5, parnu: 5, varna: 6, warnemunde: 6,
      thessaloniki: 6, dziwnow: 7, bodrum: 8, pula: 9, stockholm: 9, hvar: 11, malta: 11
    };
  const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  DRAW.Board_calendar = (g, w, h) => {
    g.fillStyle = PAPER; g.fillRect(0, 0, w, h); g.fillStyle = SEA; g.fillRect(0, 0, w, h * .15); g.fillStyle = '#fff';
    g.textBaseline = 'middle'; fit(g, tr`Race calendar`, w * .6, h * .10);
    g.fillText(tr`Race calendar`, w * .03, h * .08); g.textAlign = 'right'; FONT(g, h * .08);
    g.fillText(String(new Date().getFullYear()), w * .97, h * .08); g.textAlign = 'left';
    const L = [...RACES].filter(R => WHEN[R.id] !== undefined && window.Places.raceOpen(G, R)).sort((a, b) => WHEN[a.id] - WHEN[b.id]),
      C = L.length > 14 ? 3 : 2, n = Math.max(5, Math.ceil(L.length / C)), cw = w / C, rh = (h * .80) / n, now = new Date().getMonth(),
      next = L.find(R => WHEN[R.id] >= now);
    L.forEach((R, i) => {
      const x = Math.floor(i / n) * cw + w * .025, y = h * .17 + (i % n) * rh, t = G.bests[G.bestKey(R.id)];
      if (R === next) { g.fillStyle = '#ffe2b8'; g.fillRect(x - w * .012, y + 1, cw - w * .03, rh - 3); }
      g.fillStyle = RED; fit(g, months[WHEN[R.id]], cw * .115, rh * .42);
      g.fillText(months[WHEN[R.id]], x, y + rh * .5); g.fillStyle = INK; fit(g, R.name, cw * .60, rh * .36);
      g.fillText(R.name, x + cw * .15, y + rh * .34); g.fillStyle = '#5b6d72';
      const p = R.place.split(',').slice(-2).join(',').trim(); fit(g, p, cw * .60, rh * .26, 500);
      g.fillText(p, x + cw * .15, y + rh * .70);
      if (t) { g.textAlign = 'right'; g.fillStyle = SEA; FONT(g, rh * .32); g.fillText(mmss(t), x + cw * .92, y + rh * .5); g.textAlign = 'left'; }
      g.fillStyle = 'rgba(16,45,56,.16)'; g.fillRect(x, y + rh - 1, cw * .92, 1.5);
    });
    rough(g, w, h, .05);
  };
  DRAW.Board_notice = (g, w, h) => {
    cork(g, w, h); g.textBaseline = 'alphabetic'; const kn = Math.round(G.wind.mean * 1.94384);
    sheet(g, w * .03, h * .05, w * .30, h * .60, -.025, '#fbf8ee', (a, b) => {
      logo(g, a * .32, b * .08, a / 330); g.fillStyle = SEA; fit(g, tr`Welcome ashore`, a * .84, a * .13);
      g.fillText(tr`Welcome ashore`, a * .08, b * .36); g.fillStyle = INK; FONT(g, a * .066, 500, 'Barlow,sans-serif');
      wrapped(g, tr`Your boat is rigged and stands on its trolley by the slipway. Races are on the calendar, lessons on the white board, and your record is in the office computer.`, a * .08, b * .45, a * .85, a * .088, 7);
    });
    sheet(g, w * .355, h * .07, w * .29, h * .40, .02, '#fff6c9', (a, b) => {
      g.fillStyle = RED; fit(g, tr`Wind today`, a * .8, a * .12); g.fillText(tr`Wind today`, a * .08, b * .27);
      g.fillStyle = INK; fit(g, tr`${kn} knots`, a * .8, a * .22); g.fillText(tr`${kn} knots`, a * .08, b * .60);
      FONT(g, a * .07, 500, 'Barlow,sans-serif');
      wrapped(g, kn < 9
        ? tr`Light. Sit forward and keep still.`
        : kn < 14
          ? tr`Good for a first sail.`
          : kn < 19 ? tr`Hike hard and use the vang.` : tr`Strong. Wear your buoyancy aid and stay close.`, a * .08, b * .76, a * .86, a * .09, 2);
    });
    sheet(g, w * .67, h * .04, w * .30, h * .50, -.012, '#eef4f4', (a, b) => {
      g.fillStyle = SEA; fit(g, tr`Right of way`, a * .84, a * .12); g.fillText(tr`Right of way`, a * .08, b * .24);
      g.fillStyle = INK; FONT(g, a * .066, 500, 'Barlow,sans-serif'); let y = b * .36;
      for (const t of [
        tr`Port tack keeps clear of starboard tack.`, tr`On the same tack the windward boat keeps clear.`,
        tr`The boat behind keeps clear of the boat ahead.`
      ]) {
        g.fillText('•', a * .07, y); y += wrapped(g, t, a * .13, y, a * .80, a * .085, 3) * a * .085 + a * .03;
      }
    });
    sheet(g, w * .36, h * .53, w * .27, h * .40, -.02, '#ffffff', (a, b) => {
      const q = G.profile.photo;
      if (q && S.photo?.src === q && S.photo.complete)
        g.drawImage(S.photo, a * .05, a * .05, a * .9, b * .74);
      else {
        g.fillStyle = '#7fb0bd'; g.fillRect(a * .05, a * .05, a * .9, b * .74); g.fillStyle = '#2f7f8e';
        g.fillRect(a * .05, b * .55, a * .9, b * .24); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(a * .5, b * .16);
        g.lineTo(a * .5, b * .60); g.lineTo(a * .25, b * .60); g.fill();
        if (q) { S.photo = new Image(); S.photo.onload = () => paint('Board_notice'); S.photo.src = q; }
      }
      g.fillStyle = INK; FONT(g, a * .075, 500, 'Barlow,sans-serif');
      g.fillText(`${G.me.rig.name}${G.profile.num ? ' · ' + (G.profile.nat ? G.profile.nat + ' ' : '') + G.profile.num : ''}`, a * .07, b * .93);
    });
    sheet(g, w * .67, h * .60, w * .29, h * .34, .03, '#fbe3d8', (a, b) => {
      g.fillStyle = RED; fit(g, tr`How to sail`, a * .84, a * .14); g.fillText(tr`How to sail`, a * .08, b * .36);
      g.fillStyle = INK; FONT(g, a * .07, 500, 'Barlow,sans-serif');
      wrapped(g, tr`Sailing on nine small cards. Take a look.`, a * .08, b * .56, a * .84, a * .095, 3);
    });
    sheet(g, w * .05, h * .71, w * .25, h * .24, .035, '#e2ecd6', (a, b) => {
      g.fillStyle = '#2f5a34'; fit(g, tr`For sale: one sock, left`, a * .84, a * .1);
      g.fillText(tr`For sale: one sock, left`, a * .08, b * .42); g.fillStyle = INK;
      FONT(g, a * .075, 500, 'Barlow,sans-serif'); g.fillText(tr`Slightly wet. Ask at the bar.`, a * .08, b * .70);
    });
  };
  DRAW.Board_training = (g, w, h) => {
    g.fillStyle = '#eef1f0'; g.fillRect(0, 0, w, h);
    const L = window.LEVELS, s = L.reduce((n, l) => n + (G.stars[l.id] || 0), 0), next = L.find(l => !G.stars[l.id]) || L[L.length - 1],
      blue = '#1c4f9c',
      pen = (c, k) => {
      g.strokeStyle = g.fillStyle = c; g.lineWidth = w * k; g.lineCap = g.lineJoin = 'round';
    };
    g.textBaseline = 'alphabetic';
    pen(blue, .004); fit(g, tr`Training`, w * .4, h * .13); g.fillText(tr`Training`, w * .05, h * .16); g.beginPath();
    g.moveTo(w * .05, h * .19); g.quadraticCurveTo(w * .2, h * .205, w * .38, h * .185); g.stroke(); pen(INK, .003);
    FONT(g, h * .065, 600);
    g.fillText(tr`${L.filter(l => G.stars[l.id]).length} of ${L.length} levels`, w * .05, h * .31);
    g.fillText(tr`${s} stars`, w * .05, h * .40);
    pen(RED, .004); FONT(g, h * .06, 600); g.fillText(tr`Next:`, w * .05, h * .55); fit(g, next.name, w * .40, h * .09);
    g.fillText(next.name, w * .05, h * .65); pen('#5b6d72', .003); FONT(g, h * .046, 500, 'Barlow,sans-serif');
    wrapped(g, next.line, w * .05, h * .74, w * .40, h * .062, 4);
    /* a beat, drawn with markers */
    const X = x => w * (.50 + x * .47), Y = y => h * (.05 + y * .90), boat = (x, y, a, c, k = 1) => {
      g.save(); g.translate(X(x), Y(y)); g.rotate(a); pen(c, .004); const q = h * .055 * k; g.beginPath();
      g.moveTo(0, -q * 1.3); g.bezierCurveTo(q * .6, -q * .5, q * .5, q * .5, q * .35, q); g.lineTo(-q * .35, q);
      g.bezierCurveTo(-q * .5, q * .5, -q * .6, -q * .5, 0, -q * 1.3); g.stroke(); g.restore();
    };
    pen(blue, .005);
    for (const x of [.36, .5, .64]) {
      g.beginPath(); g.moveTo(X(x), Y(.0)); g.lineTo(X(x), Y(.13)); g.moveTo(X(x) - w * .012, Y(.09)); g.lineTo(X(x), Y(.13));
      g.lineTo(X(x) + w * .012, Y(.09)); g.stroke();
    }
    FONT(g, h * .05, 600); g.fillText(tr`Wind`, X(.70), Y(.09));
    pen(RED, .004); g.beginPath(); g.arc(X(.5), Y(.24), h * .022, 0, 7); g.fill(); g.setLineDash([w * .012, w * .012]);
    g.beginPath();
    [[.42, .95], [.80, .68], [.24, .44], [.55, .22], [.44, .20]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(y)));
    g.stroke(); g.setLineDash([]); boat(.58, .84, .82, INK); boat(.60, .60, -.85, INK); boat(.37, .33, .82, INK);
    FONT(g, h * .045, 600); pen('#2c7a46', .003); g.fillText('45°', X(.30), Y(.90)); g.fillText('90°', X(.84), Y(.68));
    rough(g, w, h, .03, 400);
  };
  DRAW.Board_wind = (g, w, h) => {
    g.fillStyle = '#262d30'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(255,255,255,${.012 + .012 * (i % 3)})`; g.beginPath();
      g.ellipse(w * ((i * .37) % 1), h * ((i * .61) % 1), w * .4, h * .03, i, 0, 7); g.fill();
    }
    const kn = Math.round(G.wind.mean * 1.94384), c = '#f2f0e6'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = c;
    fit(g, tr`Wind today`, w * .84, w * .17); g.fillText(tr`Wind today`, w / 2, h * .12); FONT(g, w * .46);
    g.fillText(kn, w / 2, h * .36); FONT(g, w * .14, 600); g.fillText(tr`knots`, w / 2, h * .43);
    g.fillStyle = '#ffcf7a'; const n = [...$('winds').children].find(b => +b.dataset.kn === kn)?.firstChild.textContent;
    if (n) { fit(g, n, w * .8, w * .17); g.fillText(n, w / 2, h * .53); }
    g.strokeStyle = c; g.lineWidth = w * .014; g.lineCap = 'round'; const y = h * .74, r = w * .26; g.beginPath();
    g.arc(w / 2, y, r, 0, 7); g.stroke(); FONT(g, w * .085, 600); g.fillStyle = c;
    const N = tr`N#north`, Z = tr`S#south`, E = tr`E#east`, O = tr`W#west`; g.fillText(N, w / 2, y - r * 1.1);
    g.fillText(Z, w / 2, y + r * 1.32); g.fillText(E, w / 2 + r * 1.22, y + w * .03);
    g.fillText(O, w / 2 - r * 1.22, y + w * .03);
    g.save(); g.translate(w / 2, y); g.rotate(28 * D); g.strokeStyle = g.fillStyle = '#ff9a6a'; g.lineWidth = w * .022;
    g.beginPath(); g.moveTo(0, r * .72); g.lineTo(0, -r * .4); g.stroke(); g.beginPath(); g.moveTo(0, -r * .78);
    g.lineTo(-r * .24, -r * .3); g.lineTo(r * .24, -r * .3); g.fill(); g.restore(); g.textAlign = 'left';
    rough(g, w, h, .06);
  };
  DRAW.Screen = (g, w, h) => {
    g.fillStyle = '#8fb4d4'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(w * .05, h * .04, w * .90, h * .92);
    const q = g.createLinearGradient(0, h * .04, 0, h * .22); q.addColorStop(0, '#0b3f7a');
    q.addColorStop(1, '#2f7ab8'); g.fillStyle = q; g.fillRect(w * .05, h * .04, w * .90, h * .18);
    logo(g, w * .07, h * .06, h * .16 / 84, '#ffd21f'); g.textBaseline = 'middle'; g.fillStyle = '#fff';
    fit(g, tr`Catspaw Sailing Club`, w * .6, h * .11); g.fillText(tr`Catspaw Sailing Club`, w * .30, h * .13);
    g.fillStyle = '#dfeaf4'; g.fillRect(w * .05, h * .22, w * .22, h * .74); FONT(g, h * .046, 600, 'Barlow,sans-serif');
    [tr`Profile`, tr`Results#menu`, tr`Clubs`, tr`Sailors`].forEach((t, i) => {
      g.fillStyle = i ? '#c9dcec' : '#ffd21f'; g.fillRect(w * .06, h * (.25 + i * .10), w * .20, h * .08);
      g.fillStyle = '#0b3f7a'; g.fillText(t, w * .07, h * (.29 + i * .10));
    });
    const p = G.profile; g.fillStyle = '#0b3f7a'; const name = p.name || tr`Your profile`; fit(g, name, w * .60, h * .10);
    g.fillText(name, w * .31, h * .32); g.fillStyle = '#333'; FONT(g, h * .052, 500, 'Barlow,sans-serif');
    const L = window.LEVELS, B = Object.keys(G.bests).length;
    [
      [tr`Class`, G.me.rig.name], [tr`Sail number`, `${p.nat ? p.nat + ' ' : ''}${p.num || '218604'}`],
      [tr`Training`, tr`${L.filter(l => G.stars[l.id]).length} of ${L.length}`], [tr`Best times`, String(B)]
    ].forEach(([a, b], i) => {
      const y = h * (.45 + i * .095);
      if (i % 2) { g.fillStyle = '#eef4f9'; g.fillRect(w * .30, y - h * .045, w * .63, h * .09); }
      g.fillStyle = '#5b6d72'; g.fillText(a, w * .315, y); g.fillStyle = '#16324a'; g.fillText(b, w * .60, y);
    });
    g.fillStyle = RED; g.fillRect(w * .31, h * .84, w * .32, h * .09); g.fillStyle = '#fff';
    fit(g, tr`Open profile`, w * .28, h * .055, 600); g.fillText(tr`Open profile`, w * .33, h * .885);
  };
  DRAW.Radio = (g, w, h) => {
    g.fillStyle = '#c96a1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#241006'; g.textBaseline = 'middle'; FONT(g, h * .62);
    g.fillText('72', w * .06, h * .40); FONT(g, h * .20, 600); g.fillText('VHF', w * .52, h * .22);
    fit(g, tr`Race online`, w * .44, h * .22, 600); g.fillText(tr`Race online`, w * .52, h * .46);
    g.fillText('▮▮▮▯', w * .52, h * .66); FONT(g, h * .15, 600); g.fillText('156.625 MHz', w * .06, h * .86);
  };
  DRAW.Board_settings = (g, w, h) => {
    g.fillStyle = '#eceeed'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK;
    fit(g, tr`Settings`, w * .84, h * .12); g.fillText(tr`Settings`, w / 2, h * .13); g.strokeStyle = SEA;
    g.lineWidth = w * .05; g.save(); g.translate(w / 2, h * .56); g.beginPath(); g.arc(0, 0, w * .19, 0, 7); g.stroke();
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, -w * .22); g.lineTo(0, -w * .31); g.stroke(); }
    g.beginPath(); g.arc(0, 0, w * .07, 0, 7); g.fillStyle = RED; g.fill(); g.restore(); g.textAlign = 'left';
  };
  const lake = (g, w, h) => {
    g.fillStyle = '#efe6c4'; g.fillRect(0, 0, w, h);
    const X = x => w * x, Y = y => h * y, shape = k => {
      g.beginPath(); g.moveTo(X(.10 + k), Y(.30)); g.bezierCurveTo(X(.22), Y(.02 + k), X(.5), Y(.16 + k), X(.66), Y(.10 + k));
      g.bezierCurveTo(X(.92 - k), Y(.06 + k), X(.98 - k), Y(.42), X(.88 - k), Y(.62));
      g.bezierCurveTo(X(.80 - k), Y(.92 - k), X(.52), Y(.80 - k), X(.38), Y(.90 - k));
      g.bezierCurveTo(X(.16 + k), Y(.98 - k), X(.02 + k), Y(.60), X(.10 + k), Y(.30)); g.closePath();
    };
    ['#cfe6ea', '#b3d7e0', '#93c4d3', '#78b2c6'].forEach((c, i) => {
      shape(i * .055); g.fillStyle = c; g.fill(); g.strokeStyle = 'rgba(16,60,80,.45)'; g.lineWidth = i ? 1 : 2.5; g.stroke();
    });
    g.strokeStyle = 'rgba(16,45,56,.16)'; g.lineWidth = 1;
    for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(w * i / 8, 0); g.lineTo(w * i / 8, h); g.moveTo(0, h * i / 8); g.lineTo(w, h * i / 8); g.stroke(); }
    g.fillStyle = '#24506b'; FONT(g, h * .04, 600); let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 34; i++) { const x = .18 + r() * .64, y = .2 + r() * .56; g.fillText((2 + r() * 14).toFixed(0), X(x), Y(y)); }
    g.strokeStyle = g.fillStyle = RED; g.lineWidth = w * .003; g.setLineDash([6, 5]); g.beginPath();
    g.moveTo(X(.46), Y(.66)); g.lineTo(X(.60), Y(.28)); g.lineTo(X(.34), Y(.44)); g.closePath(); g.stroke();
    g.setLineDash([]);
    for (const [x, y] of [[.46, .66], [.60, .28], [.34, .44]]) { g.beginPath(); g.arc(X(x), Y(y), w * .010, 0, 7); g.fill(); }
    g.fillStyle = INK; FONT(g, h * .06); g.fillText('CATSPAW', X(.05), Y(.12)); g.save(); g.translate(X(.86), Y(.82));
    g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, h * .09, 0, 7); g.stroke();
    for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, -h * .13); g.lineTo(h * .018, 0); g.lineTo(-h * .018, 0); g.fill(); }
    g.restore(); rough(g, w, h, .05); };
  DRAW.Chart = lake;
  /** The sheet under the relief map: its margin with the degrees, and the title. */
  DRAW.Table_map = (g, w, h) => {
    if (!relief) return lake(g, w, h);
    g.fillStyle = '#efe6cc'; g.fillRect(0, 0, w, h); const m = h * .022, b = h * .016; g.strokeStyle = '#33505c';
    g.lineWidth = 1.5; g.strokeRect(m, m, w - 2 * m, h - 2 * m);
    g.strokeRect(m + b, m + b, w - 2 * m - 2 * b, h - 2 * m - 2 * b); g.fillStyle = '#33505c';
    const n = 36, s = (w - 2 * m) / n, v = Math.round((h - 2 * m) / s), sy = (h - 2 * m) / v;
    for (let i = 0; i < n; i += 2) { g.fillRect(m + i * s, m, s, b); g.fillRect(m + (i + 1) * s, h - m - b, s, b); }
    for (let i = 0; i < v; i += 2) { g.fillRect(m, m + i * sy, b, sy); g.fillRect(w - m - b, m + (i + 1) * sy, b, sy); }
    g.save(); g.shadowColor = 'rgba(40,20,5,.75)'; g.shadowBlur = h * .03; g.shadowOffsetY = h * .008;
    const W = (relief.W + .03) / .8504 * w, H = (relief.H + .03) / .5354 * h; g.fillStyle = '#5a3a20';
    g.fillRect((w - W) / 2, (h - H) / 2, W, H); g.restore(); g.fillStyle = INK; g.textAlign = 'center';
    g.textBaseline = 'middle'; const t = tr`Sailing destinations`; fit(g, t.toUpperCase(), w * .5, h * .036, 600);
    g.fillText(t.toUpperCase(), w / 2, h * .9405); g.textAlign = 'left';
  };
  const name = (g, w, h, c, bg) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle';
    const t = tr`Catspaw Sailing Club`.toUpperCase(); fit(g, t, w * .90, h * .72); g.fillText(t, w / 2, h * .54);
    g.textAlign = 'left';
  };
  DRAW.Sign_shop = (g, w, h) => {
    g.fillStyle = '#1d3b33'; g.fillRect(0, 0, w, h); g.strokeStyle = '#d9b566'; g.lineWidth = h * .035;
    g.strokeRect(h * .09, h * .09, w - h * .18, h - h * .18); g.textAlign = 'center'; g.textBaseline = 'middle';
    const t = tr`Catspaw Chandlery`.toUpperCase(); g.letterSpacing = `${h * .05}px`; let px = h * .60;
    do FONT(g, px--, 700, 'Georgia,"Times New Roman",serif'); while (g.measureText(t).width > w * .80 && px > 8);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText(t, w / 2 + h * .02, h * .55 + h * .02);
    const q = g.createLinearGradient(0, h * .2, 0, h * .85); q.addColorStop(0, '#f3dc9a');
    q.addColorStop(.5, '#d9b160'); q.addColorStop(1, '#a87b2f'); g.fillStyle = q; g.fillText(t, w / 2, h * .55);
    g.textAlign = 'left'; rough(g, w, h, .10, 1600);
  };
  /** The boathouse: its sign, the slate with the state of the boat, and the open book. */
  DRAW.Sign_hangar = (g, w, h) => {
    g.fillStyle = '#23465c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#efe6cf'; g.lineWidth = h * .035;
    g.strokeRect(h * .08, h * .08, w - h * .16, h - h * .16); g.textAlign = 'center'; g.textBaseline = 'middle';
    const t = tr`Boathouse`.toUpperCase(); g.letterSpacing = `${h * .12}px`; let px = h * .64;
    do FONT(g, px--, 700, 'Georgia,"Times New Roman",serif'); while (g.measureText(t).width > w * .82 && px > 8);
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillText(t, w / 2 + h * .02, h * .55 + h * .02); g.fillStyle = '#f4ecd6';
    g.fillText(t, w / 2, h * .55); g.textAlign = 'left'; rough(g, w, h, .12, 1800);
  };
  DRAW.Board_care = (g, w, h) => {
    const C = window.Care, s = C.score(G), sl = C.slower(G); g.fillStyle = '#262d2c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(255,255,255,${.010 + .010 * (i % 3)})`; g.beginPath();
      g.ellipse(w * ((i * .37) % 1), h * ((i * .61) % 1), w * .3, h * .05, i, 0, 7); g.fill();
    }
    const c = '#f1efe4'; g.textBaseline = 'alphabetic'; g.fillStyle = c;
    const t = `${G.profile.nat ? G.profile.nat + ' ' : ''}${G.view.opt.number}`;
    fit(g, tr`Condition of the boat`, w * .60, h * .115); g.fillText(tr`Condition of the boat`, w * .05, h * .15);
    g.textAlign = 'right'; fit(g, t, w * .28, h * .10, 600); g.fillText(t, w * .95, h * .15); g.textAlign = 'left';
    g.strokeStyle = 'rgba(241,239,228,.6)'; g.lineWidth = h * .006; g.beginPath(); g.moveTo(w * .05, h * .20);
    g.lineTo(w * .95, h * .195); g.stroke();
    C.ASPECTS.forEach((A, i) => {
      const y = h * (.33 + i * .135); g.fillStyle = c; fit(g, A.name, w * .36, h * .078, 600); g.fillText(A.name, w * .05, y);
      g.strokeStyle = 'rgba(241,239,228,.45)'; g.lineWidth = h * .005;
      g.strokeRect(w * .44, y - h * .058, w * .36, h * .062);
      const q = { good: '#a9d8a4', fair: '#ffcf7a', poor: '#ff9a7a' }[C.grade(s[i])]; g.fillStyle = q;
      for (let x = 0; x < s[i]; x += 2.4) g.fillRect(w * (.445 + x / 100 * .35), y - h * .050, w * .0055, h * .046);
      FONT(g, h * .095); g.textAlign = 'right'; g.fillText(s[i], w * .95, y + h * .005); g.textAlign = 'left';
    });
    g.fillStyle = '#ffcf7a';
    const q = C.worst(G), m = q ? tr`Next: ${window.Bench.advice(G)}` : tr`All in order. Go sailing!`;
    fit(g, m, w * .52, h * .072, 600); g.fillText(m, w * .05, h * .91);
    if (sl >= .75) {
      g.fillStyle = c; g.textAlign = 'right'; const u = tr`${Math.round(sl)}% slower`; fit(g, u, w * .32, h * .072, 600);
      g.fillText(u, w * .95, h * .91); g.textAlign = 'left';
    }
    rough(g, w, h, .07, 700);
  };
  const page = (g, w, h, t) => {
    g.fillStyle = '#f3ead2'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(70,100,130,.35)';
    g.lineWidth = Math.max(1, h * .0025);
    for (let y = .20; y < .96; y += .062) { g.beginPath(); g.moveTo(w * .06, h * y); g.lineTo(w * .94, h * y); g.stroke(); }
    g.fillStyle = '#22313a'; g.textBaseline = 'alphabetic'; fit(g, t, w * .84, h * .085);
    g.fillText(t, w * .07, h * .125);
  };
  DRAW.Book_l = (g, w, h) => {
    page(g, w, h, tr`Logbook`); const C = window.Care, s = C.score(G); let y = .252;
    const row = (a, b, c = '#22313a') => {
      g.fillStyle = '#5a5344'; fit(g, a, w * .46, h * .043, 500); g.fillText(a, w * .07, h * y); g.fillStyle = c;
      g.textAlign = 'right'; fit(g, b, w * .40, h * .046, 700); g.fillText(b, w * .93, h * y); g.textAlign = 'left';
      y += .062;
    };
    for (const [a, b] of window.Bench.totals(G)) row(a, b);
    y += .062;
    C.ASPECTS.forEach((A, i) => row(A.name, `${s[i]} ${C.word(s[i])}`, { good: '#23704a', fair: '#96600a', poor: '#a8321a' }[C.grade(s[i])]));
  };
  DRAW.Book_r = (g, w, h) => {
    page(g, w, h, tr`Maintenance history`); let y = .252;
    for (const e of [...G.care.log].reverse()) {
      if (y > .90) break;
      const t = window.Bench.entry(e, G); g.fillStyle = '#5a5344'; fit(g, t.day, w * .25, h * .038, 500);
      g.fillText(t.day, w * .07, h * y); g.fillStyle = '#22313a'; fit(g, t.txt, w * .57, h * .042, 600);
      g.fillText(t.txt, w * .36, h * y); y += .062;
      for (const c of t.ch.slice(0, 2)) {
        if (y > .94) break;
        g.fillStyle = '#5a5344'; fit(g, c, w * .57, h * .036, 500); g.fillText(c, w * .36, h * y); y += .062;
      }
    }
  };
  DRAW.Sign_house = (g, w, h) => name(g, w, h, '#f6efdc', '#1c3850'); DRAW.Sign_gate = (g, w, h) => name(g, w, h, '#1c3850', '#f4f1e6');
  for (const [n, c, t, a] of [['Way_fire', '#2f5d4a', tr`Fire place`, .53], ['Way_dock', '#1c3850', tr`Dock`, .47], ['Way_garden', '#7a4a2a', tr`Garden`, .47]])
    DRAW[n] = (g, w, h) => {
      g.fillStyle = c; g.fillRect(0, 0, w, h); g.fillStyle = '#f4f1e6'; g.textAlign = 'center'; g.textBaseline = 'middle';
      fit(g, t, w * .86, h * .86); g.fillText(t, w * a, h * .55);
    };
  DRAW.Emblem = (g, w, h) => {
    g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, w, h); logo(g, w * .14, h * .24, w / 164, SEA); g.fillStyle = RED;
    g.beginPath(); g.arc(w * .14 + 92 * w / 164, h * .24 + 17 * w / 164, 12.5 * w / 164, 0, 7); g.fill();
  };
  DRAW.Rib_port = DRAW.Rib_starboard = (g, w, h) => {
    g.fillStyle = '#e2571d'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.textAlign = 'center'; fit(g, tr`RESCUE`, w * .9, h * .95); g.fillText(tr`RESCUE`, w / 2, h * .54);
    g.textAlign = 'left';
  };
  const dial = (g, w, a0, a1, n, label, val, each) => {
    const c = w / 2; g.fillStyle = '#f7f4ea'; g.fillRect(0, 0, w, w); g.save(); g.translate(c, c); g.strokeStyle = INK;
    for (let i = 0; i <= n * 2; i++) {
      const a = a0 + (a1 - a0) * i / (n * 2); g.lineWidth = w * (i % 2 ? .006 : .012); g.beginPath();
      g.moveTo(Math.sin(a) * w * .44, -Math.cos(a) * w * .44);
      g.lineTo(Math.sin(a) * w * (i % 2 ? .41 : .39), -Math.cos(a) * w * (i % 2 ? .41 : .39)); g.stroke();
    }
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; FONT(g, w * .085, 600);
    for (let i = 0; i <= n; i++) {
      const t = each(i);
      if (t === null) continue;
      const a = a0 + (a1 - a0) * i / n; g.fillText(t, Math.sin(a) * w * .32, -Math.cos(a) * w * .32);
    }
    FONT(g, w * .06, 600); g.fillStyle = '#5b6d72'; g.fillText(label, 0, w * .17); g.rotate(a0 + (a1 - a0) * val);
    g.fillStyle = RED; g.beginPath(); g.moveTo(0, -w * .37); g.lineTo(w * .014, w * .08); g.lineTo(-w * .014, w * .08);
    g.fill(); g.beginPath(); g.arc(0, 0, w * .028, 0, 7); g.fill(); g.restore(); g.textAlign = 'left';
  };
  DRAW.Dial_speed = (g, w) => dial(g, w, -2.3, 2.3, 8, tr`knots`, clamp(G.wind.mean * 1.94384 / 40, 0, 1), i => i * 5);
  DRAW.Dial_dir = (g, w) => dial(g, w, 0, Math.PI * 2, 8, tr`Wind`, 208 / 360, i => [tr`N#north`, null, tr`E#east`, null, tr`S#south`, null, tr`W#west`, null, null][i]);
  DRAW.Dial_baro = (g, w) => dial(g, w, -2.2, 2.2, 6, 'hPa', clamp(.78 - G.wind.mean * .028, .1, .9), i => 980 + i * 10);
  DRAW.Clock = (g, w) => {
    const c = w / 2, d = new Date(), m = d.getMinutes() + d.getSeconds() / 60, h = d.getHours() % 12 + m / 60;
    g.fillStyle = '#fbf8ee'; g.fillRect(0, 0, w, w); g.save(); g.translate(c, c); g.fillStyle = INK;
    for (let i = 0; i < 60; i++) {
      g.save(); g.rotate(i * Math.PI / 30);
      g.fillRect(-w * (i % 5 ? .003 : .009), -w * .46, w * (i % 5 ? .006 : .018), w * (i % 5 ? .025 : .055));
      g.restore();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle'; FONT(g, w * .10);
    for (let i = 1; i <= 12; i++) g.fillText(i, Math.sin(i * Math.PI / 6) * w * .345, -Math.cos(i * Math.PI / 6) * w * .345);
    for (const [a, l, k] of [[h * Math.PI / 6, .23, .030], [m * Math.PI / 30, .37, .020]]) {
      g.save(); g.rotate(a); g.fillRect(-w * k / 2, -w * l, w * k, w * (l + .06)); g.restore();
    }
    g.fillStyle = RED; g.beginPath(); g.arc(0, 0, w * .025, 0, 7); g.fill(); g.restore(); g.textAlign = 'left';
  };
  /** Draws a board again, or all of them. 'wind': those that show the wind. */
  function paint(n) {
    if (!S) return;
    for (const k of n === 'wind' ? ['Board_wind', 'Board_notice', 'Dial_speed', 'Dial_baro'] : n ? [n] : Object.keys(S.boards)) {
      const b = S.boards[k];
      if (!b || !DRAW[k]) continue;
      b.g.save(); b.g.clearRect(0, 0, b.w, b.h); DRAW[k](b.g, b.w, b.h); b.g.restore(); b.t.needsUpdate = true;
    }
  }

  /* ---------- coming and going ---------- */
  const wanted = g => !window.Files.light && (g.ui.club ?? !(navigator.connection?.saveData || location.protocol === 'file:'));
  const covered = () => ['levels', 'regattas', 'site', 'parts', 'shop', 'atlas', 'replay'].some(i => !$(i).hidden);
  function wait(open, p = 0) {
    $('cwait').hidden = !open;
    if (open) { $('cwaitbar').style.setProperty('--v', Math.round(p * 100) + '%'); $('cwaitbar').setAttribute('aria-valuenow', Math.round(p * 100)); }
  }
  /** At the end of the quay, the clubhouse and the boat to the left: nothing within reach, and nothing in the middle where a hasty click would land. */
  function spawn() {
    const [x, z] = mid(nearest(-13, -2)); relief?.pins(G);
    Object.assign(me, {
      x, z, y: level(x, z), yaw: (innerWidth < innerHeight ? -87 : innerHeight > 500 ? -94 : -103) * D,
      pitch: innerWidth > innerHeight ? .02 : .1
    });
    came = performance.now();
  }
  function enter() {
    if (!G.home || !wanted(G)) return;
    spawn(); after(); const C = document.body.classList; veil = covered() ? 0 : 3;
    if (!veil) wait(false);
    C.add('club'); C.remove('ashoring'); $('club').hidden = false; on = true; stop(); near = null;
    $('cuse').hidden = true; sign(); paint(); S.jump = 1; S.sun.shadow.needsUpdate = true;
  }
  /** The game is at its main menu. Shows the club if it is wanted, loading it the first time. */
  async function arrive(g) {
    G = g;
    if (!booted) { booted = true; menu(); hands(); }
    if (!wanted(g) || gone) return choice();
    if (on) { dirty = Object.keys(S.boards); return; }
    if (ready && Marina.awake()) return enter();
    if (ready) {      // a phone: the pictures of the club are on their way back, which takes a moment
      document.body.classList.add('ashoring'); const t = setTimeout(() => { if (G.home && !on) wait(!covered(), 0); }, 700);
      await Marina.wake(); clearTimeout(t); if (!on) enter(); return;
    }
    document.body.classList.add('ashoring'); wait(!covered(), 0); $('csimple').focus({ preventScroll: true });
    try {
      await Marina.load(g, p => { if (!$('cwait').hidden) wait(true, p); });
      if (!ready) {
        ready = true; floor(S.man.walk); things();
        setTimeout(async () => {
          await G.warm();
          for (const k in HALL) try { await Marina.stock(k); unlock(k); } catch (e) { console.warn(k + ':', e); }
        }, 400);
        window.Relief.make(S, S.man.boards.Table_map).then(T => {
          S.go(() => S.R.compile(T.g, S.cam, S.scene)); relief = T; T.pins(G); paint('Table_map');
        }, e => console.warn('map:', e));
      }
      enter();
    }
    catch (e) { console.warn('club:', e); gone = true; choice(); }
  }
  /** The boat has been sailed, or worked on: how it looks here, what stands on the shelves, what the boards say. */
  function after() {
    if (!S) return;
    S.boat?.grime(G.care.p); window.Bench.fresh();
    if (open.works) shelf();
    care();
    for (const n of ['Board_care', 'Book_l', 'Book_r']) paint(n);
  }
  function leave() {
    if (window.Bench.on) window.Bench.close();
    if (on) Marina.sleep();
    on = false; surface(); edge = 0; stop(); sync(); list(false); winds(false); wait(false); over(null);
    document.body.classList.remove('club', 'ashoring'); $('club').hidden = true;
  }
  /** The switch in Settings, or a computer that cannot show the club: back to the simple menu. */
  function choice() { if (G.home && wanted(G) && !gone) { if (!on) arrive(G); } else { leave(); if (G.home) $('home').hidden = false; } }
  let tick = 0, dirty = [], early = false, veil = 0;      // veil: so many pictures are drawn behind the loading screen, the first ones take long
  /** From far away nobody sees the cups on the table through the windows, and nobody sees out of one building into the other. */
  function furnish() {
    const w = where(), a = w !== 2 && w !== 3 && Math.hypot(me.x + 3, me.z + 11) < 15,
      b = w !== 1 && w !== 3 && Math.hypot(me.x + 14.8, me.z + 12) < 13,
      c = w !== 1 && w !== 2 && Math.hypot(me.x - 34.5, me.z + 9.2) < 20 || window.Bench.on || window.Bench.away;
    if (w !== room0) { if (w === 2 || room0 === 2) tinkle(); room0 = w; }
    if (S.near !== a) { S.near = a; for (const o of S.room) if (/props|plain|varnish|canvas|oak|timber|iron|bark/.test(o.name)) o.visible = a; }
    if (relief) relief.g.visible = a;
    if (w === 1 && !S.small && !early) { early = true; window.Atlas.load(G).catch(() => {}); }
    const R = S.rooms;
    if (R.shop.all && S.near2 !== b) { S.near2 = b; for (const o of R.shop.all) if (!/boards|lining/.test(o.name)) o.visible = b; }
    if (R.works.all && S.near3 !== c) {
      S.near3 = c;
      for (const o of R.works.all) if (!/boards|lining/.test(o.name)) o.visible = c && !o.userData.out;
      const B = window.Bench.built;
      if (B) for (const o of [B.H, B.F, B.R, B.T]) o.visible = c;
    }
  }
  /** The race page covers the club, and on a phone its pictures were put away for that. When the page closes they come back. */
  let nodding = 0;
  function tend(dt) {
    if (!on || !S || Marina.awake()) { if (nodding) { nodding = 0; if (on) wait(false); } return; }
    if ($('regattas').hidden || $('brief').hidden) Marina.wake();
    nodding = covered() ? 0 : nodding + dt; if (nodding > .7) wait(true, .5);
  }
  function frame(dt) {
    sync();
    if (veil && (covered() || !--veil)) { veil = 0; wait(false); }
    const more = G.unseen(), up = Marina.awake();
    if (covered()) { dirty = Object.keys(S.boards); if (more && up) Marina.draw(0); return; }
    if (!up) return;
    if (dirty.length) paint(dirty.pop());
    const still = !$('settings').hidden || !$('card').hidden;
    if (still) stop();
    if (window.Bench.on || window.Bench.away) { stop(); furnish(); window.Bench.step(dt); ambient(dt); Marina.draw(dt); return; }
    move(dt); furnish(); ambient(dt);
    if ((tick += dt) > 20) { tick = 0; paint('Clock'); }
    Marina.draw(dt);
    if (!dip) return pins();
    if (dip.way > 0 && dip.k >= 1 && (window.Atlas.ready || dip.t > 5)) { window.Atlas.veil(750); window.Atlas.open(G); }
  }

  window.Ashore = { back: rise, sign: () => {
    if (booted) sign();
  }, get dip() {
    return dip;
  }, wanted, get on() {
    return on;
  }, get waiting() {
    return !$('cwait').hidden;
  }, me, hand, act, arrive, leave, choice, after, care, dress, frame, tend, sync, key, paint, get things() {
    return THINGS;
  }, use: id => choose(THINGS.find(t => t.id === id)), route };
})();
