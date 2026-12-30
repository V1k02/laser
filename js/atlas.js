/* The destinations map: the page around the world of js/globe.js. Flights from place to place, markers, the panel with a place's regattas, and the hands on it all. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), D = Math.PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
    lerp = (a, b, k) => a + (b - a) * k, RM = matchMedia('(prefers-reduced-motion:reduce)').matches,
    wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  let G, W = null, P = [], on = false, ready = false, loading = null, built = false, pick = null, sure = false, kn = 0, fly = null, first = true,
    t = 0, shown = [];
  const user = { tilt: 0, yaw: 0, base: 0, zoom: 0, vx: 0, vy: 0, calm: 0 }, size = () => [innerWidth, innerHeight];

  /* ---------- pictures ---------- */
  const ICON = {
    sail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.4 3.2v12.6H5.2C6.5 11.4 8.6 7.2 11.4 3.2zM13 5.4c2.9 2.9 4.7 6.4 5.3 10.4H13zM4.4 17.4h15.2c-.8 2-2.4 3.3-4.6 3.3H8.8c-2 0-3.6-1.3-4.4-3.3z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.6 10.4V8.2a4.4 4.4 0 0 1 8.8 0v2.2h.5c.8 0 1.4.6 1.4 1.4v6.6c0 .8-.6 1.4-1.4 1.4H7.1c-.8 0-1.4-.6-1.4-1.4v-6.6c0-.8.6-1.4 1.4-1.4zm2 0h4.8V8.2a2.4 2.4 0 0 0-4.8 0z"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.5l-5.1 2.8L8 13.6l-4.3-4 5.8-.7z"/></svg>'
  };
  const look = p => !window.Places.open(G, p) ? 'shut' : window.Places.done(G, p) === 2 ? 'gold' : 'open',
    glyph = p => ICON[{ shut: 'lock', gold: 'star', open: 'sail' }[look(p)]];
  const dots = n => `<i class="dots" role="img" aria-label="${tr`Difficulty ${n} of 5`}">${[1, 2, 3, 4, 5].map(i => `<b${i <= n ? ' class="on"' : ''}></b>`).join('')}</i>`;
  /** How far along a goal is, in words: whole things as they are, miles with one decimal. */
  const sofar = q => q.k === 'at'
    ? ''
    : q.k === 'miles' || q.k === 'speed' ? tr`${num(Math.floor(q.n * 10) / 10, 1)} of ${q.of}` : tr`${Math.floor(q.n)} of ${q.of}`;
  const bar = q => `<i class="abar"><i style="width:${Math.round(q.n / q.of * 100)}%"></i></i>`;

  /* ---------- the markers ---------- */
  function pins() {
    $('apins').innerHTML = P.map((p, i) => `<button class="ap" data-i="${i}" tabindex="-1"><i class="stem"></i><i class="foot"></i><span class="cap"><i class="disc"></i><b>${p.name}</b></span></button>`).join('');
    P.forEach((p, i) => { p.el = $('apins').children[i]; p.hx = 0; p.hy = -46; p.m = [p]; p.says = [p.name]; }); marks();
  }
  function marks() {
    W?.S.wonder.news(); flock.k = 0;
    for (const p of P) {
      const k = look(p); p.el.className = 'ap ' + k + (p === pick ? ' on' : '');
      p.el.querySelector('.disc').innerHTML = glyph(p);
      p.el.setAttribute('aria-label', `${p.name}, ${p.land}. ${k === 'shut' ? tr`Locked` : tr`Open#place`}`);
    }
  }
  const LIFT = 46, HEAD = 40, CLOSE = 30, near = p => p.lon > -12 && p.lon < 40 && p.lat > 34;
  /** The markers of this moment: single places, and groups of places that would stand on one spot. k: pixels to one unit of the map when they were sorted out. */
  const flock = { k: 0, far: null, pick: null, all: [], old: new Map() };
  /** Places less than CLOSE pixels apart share one marker with their number on it. Far out all of Europe does. Only a real change of the scale sorts them again, so nothing flickers under the fingers. */
  function gather(k, far) {
    const Q = flock;
    if (Q.k && Q.far === far && Q.pick === pick && Math.abs(Math.log(k / Q.k)) < .12) return Q.all;
    Object.assign(Q, { k, far, pick });
    const A = P.filter(p => p !== pick && !(far && near(p))).map(p => ({ x: p.x, y: p.y, m: [p] }));
    const join = m => ({ m, x: m.reduce((t, p) => t + p.x, 0) / m.length, y: m.reduce((t, p) => t + p.y, 0) / m.length });
    for (;;) {
      let best = CLOSE / k, i = -1, j = -1;
      for (let a = 1; a < A.length; a++) for (let b = 0; b < a; b++) { const d = Math.hypot(A[a].x - A[b].x, A[a].y - A[b].y); if (d < best) { best = d; i = a; j = b; } }
      if (i < 0) break;
      A[j] = join([...A[j].m, ...A[i].m].sort((a, b) => P.indexOf(a) - P.indexOf(b))); A.splice(i, 1);
    }
    if (far) A.push(join(P.filter(p => p !== pick && near(p))));
    if (pick) A.push({ m: [pick] });
    const used = new Set();
    Q.all = A.map(a => {
      if (a.m.length < 2) return a.m[0];
      const key = a.m.map(p => P.indexOf(p)).join('.'); let g = Q.old.get(key); used.add(key);
      if (!g) {
        g = { ...a, hx: 0, hy: -LIFT, el: document.createElement('button') }; g.el.tabIndex = -1; g.el.dataset.g = key; g.el.className = 'ap many';
        g.el.innerHTML = '<i class="stem"></i><i class="foot"></i><span class="cap"><i class="disc"></i><b></b></span>'; $('apins').append(g.el); Q.old.set(key, g);
        const n = a.m.map(p => p.name);
        g.says = far && near(a.m[0]) ? [tr`Europe`] : [...(n.length < 4 ? [n.join(', ')] : []), `${n[0]} +${n.length - 1}`];
        g.el.querySelector('.disc').textContent = n.length; g.el.querySelector('b').textContent = g.says[0];
      }
      const n = a.m.filter(p => look(p) !== 'shut').length; g.el.classList.toggle('shut', !n);
      g.el.setAttribute('aria-label', far ? tr`Europe: ${a.m.length} destinations, ${n} of them open` : a.m.map(p => p.name).join(', '));
      return g;
    });
    for (const [key, g] of Q.old) if (!used.has(key)) { g.el.remove(); Q.old.delete(key); }
    for (const p of P) if (!p.el.hidden && !Q.all.includes(p)) p.el.hidden = true;
    return Q.all;
  }
  /** Puts every marker over its place. Heads that would cover each other move apart on their stems. */
  function place(dt) {
    const sz = size(), free = zone(), edge = [free[0] + free[2], free[1] + free[3]], bar = $('ahead').getBoundingClientRect(), tools = $('atools').getBoundingClientRect(),
      hid = (x, y) => x > edge[0] - 22 || y > edge[1] - 18 || (y < bar.bottom + 14 && x < bar.right + 14),      // behind the panel or the buttons at the top
      V = W.V, e = V.s * .02, [ax, ay] = W.spot(V.x - e, V.y, sz), [bx, by] = W.spot(V.x + e, V.y, sz),
      F = gather(Math.hypot(ax - bx, ay - by) / e / 2, V.s > .24).map(p => {
        const [x, y, ok] = W.spot(p.x, p.y, sz);
        return { p, x, y, ok: ok && x > -60 && x < sz[0] + 60 && y > -20 && y < sz[1] + 90 && !hid(x, y - LIFT) };
      });
    const L = F.filter(f => {
      if (f.p.el.hidden === f.ok) f.p.el.hidden = !f.ok;
      return f.ok;
    }), H = L.map(f => [f.x, f.y - LIFT * (f.p === pick ? 1.25 : 1)]);
    for (let n = 0; n < 14; n++)
      for (let i = 0; i < L.length; i++) {
        H[i][0] = Math.min(H[i][0] + (L[i].x - H[i][0]) * .06, edge[0] - 24); H[i][1] += (L[i].y - LIFT - H[i][1]) * .06;
        for (let j = 0; j < i; j++) {
          let dx = H[i][0] - H[j][0], dy = H[i][1] - H[j][1], d = Math.hypot(dx, dy);
          if (d < .5) { dx = i % 2 ? 1 : -1; dy = .4; d = 1; }
          const D = HEAD + 4 + (L[i].p.m.length > 1 ? 3 : 0) + (L[j].p.m.length > 1 ? 3 : 0);
          if (d < D) { const k = (D - d) / d / 2; H[i][0] += dx * k; H[i][1] += dy * k; H[j][0] -= dx * k; H[j][1] -= dy * k; }
        }
      }
    const box = [];
    L.forEach((f, i) => {
      const p = f.p, k = p.fresh === t - 1 ? 1 - Math.exp(-dt * 12) : 1; p.fresh = t; p.hx += (H[i][0] - f.x - p.hx) * k;
      p.hy += (H[i][1] - f.y - p.hy) * k; const s = p.el.style;
      s.transform = `translate(${f.x.toFixed(1)}px,${f.y.toFixed(1)}px)`; s.setProperty('--x', p.hx.toFixed(1) + 'px');
      s.setProperty('--y', p.hy.toFixed(1) + 'px'); s.setProperty('--h', Math.hypot(p.hx, p.hy).toFixed(1) + 'px');
      s.setProperty('--a', Math.atan2(p.hx, -p.hy).toFixed(3) + 'rad');
      s.zIndex = p === pick ? 2000 : Math.round(clamp(f.y, 0, 1500)); box.push([p, f.x + p.hx, f.y + p.hy]);
    });
    // names only where there is room for them
    const shut = p => p.m.every(q => look(q) === 'shut'),
      taken = box.map(([p, x, y]) => { const r = p.m.length > 1 ? 22 : shut(p) ? 16 : 19; return [x - r, y - r, x + r, y + r]; });
    taken.push([bar.left, bar.top, bar.right, bar.bottom], [tools.left, tools.top, tools.right, tools.bottom]);
    for (const [p, x, y] of [...box].sort((a, b) => (b[0] === pick) - (a[0] === pick) || shut(a[0]) - shut(b[0]))) {
      const B = p.el.querySelector('b'), me = taken.find(q => Math.abs((q[0] + q[2]) / 2 - x) < 1 && Math.abs((q[1] + q[3]) / 2 - y) < 1),
        room = r => r[0] > 4 && r[2] < free[0] + free[2] + 4 && !taken.some(q => q !== me && q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]);
      p.wide ??= p.says.map(t => { B.textContent = t; return B.offsetWidth + 6; });
      let ok, right, left, over, box, i = -1;
      while (!ok && ++i < p.says.length) {      // a group says all its names, or else the first and how many more
        const w = p.wide[i], R = [x + 14, y - 12, x + w, y + 12], L = [x - w, y - 12, x - 14, y + 12], T = [x - w / 2 + 8, y - 43, x + w / 2 - 8, y - 20];
        right = p === pick ? R[2] < edge[0] - 4 : room(R); left = !right && (p === pick || room(L)); over = !right && !left && room(T);
        ok = right || left || over; box = left ? L : over ? T : R;
      }
      const says = p.says[Math.min(i, p.says.length - 1)];
      if (B.textContent !== says) B.textContent = says;
      if (ok) taken.push(box);
      p.el.classList.toggle('bare', !ok); p.el.classList.toggle('left', left); p.el.classList.toggle('over', over);
    }
    t++;
  }

  /* ---------- the panel ---------- */
  /** The part of the screen that the panel leaves free: left, top, width, height. */
  function zone() {
    const [w, h] = size(), b = $('apanel').getBoundingClientRect(), top = $('ahead').getBoundingClientRect().bottom + 6;
    if (!on || $('atlas').classList.contains('bare') || !b.width) return [0, 0, w, h];
    if (folded) return [0, top * .5, w, h - top * .5];
    return b.width < w * .7 ? [0, top * .5, b.left, h - top * .5] : [0, top, w, Math.max(120, b.top - top)];
  }
  let free = null, folded = false, deep = false, since = 0;
  /** Puts the panel away altogether, or brings it back. What it would show stands on the button that is left. */
  function fold(y, quiet) {
    folded = y; $('atlas').classList.toggle('fold', y); $('ashow').hidden = !y;
    if (quiet) return;
    $(y ? 'ashow' : 'ashut').focus({ preventScroll: true });
    setTimeout(() => {      // Europe fits itself into the new room, unless somebody has moved the map
      const V = W?.V;
      if (on && nest && !fly && !hold && Math.hypot(V.x - nest.x, V.y - nest.y) < V.s * .02 && Math.abs(V.s / nest.s - 1) < .02) { free = zone(); go(VIEW.europe()); }
    }, 430);
  }
  /** Close to a place the button at the top left leads back to all of them, further out it leaves the map. */
  function level(now) {
    if (now === deep) return;
    deep = now; since = performance.now(); $('atlas').classList.toggle('deep', deep);
    $('aback').textContent = deep ? tr`All destinations` : tr`Back`;
  }
  function back() { if (performance.now() - since < 350) return; if (!deep) return close(); pick ? choose(null) : go(VIEW.europe()); level(false); }
  const count = () => P.filter(p => window.Places.open(G, p)).length;
  /** Home first, then the parts of Europe, and the other side of the ocean at the end. */
  const far = a => P.some(p => window.Places.area(p) === a && (p.lon < -30 || p.lon > 60)) ? 1 : 0;
  function list() {
    const el = $('apanel'); el.className = 'pan all'; el.setAttribute('aria-label', tr`All destinations`);
    $('abody').innerHTML = `<h3>${tr`${count()} of ${P.length} destinations open`}</h3><div id="alist">${[...new Set(P.map(window.Places.area))].sort((a, b) => far(a) - far(b)).map(a => `<h4>${a}</h4>${P.map((p, i) => { if (window.Places.area(p) !== a) return ''; const k = look(p), q = window.Places.goal(G, p); return `<button data-i="${i}" class="${k}"><i class="disc">${glyph(p)}</i><span><b>${p.name}</b><small>${p.land}</small></span>${k === 'shut' ? `<em><small>${q.text}</small>${bar(q)}</em>` : dots(p.level)}</button>`; }).join('')}`).join('')}</div>`;
    $('abody').scrollTop = 0;
  }
  function info() {
    const p = pick, X = window.Places, isOpen = X.open(G, p), q = X.goal(G, p), R = X.races(p.id), n = window.Shop.purse(G), el = $('apanel');
    el.className = 'pan one'; el.setAttribute('aria-label', p.name); kn ||= p.kn;
    const winds = [[Math.max(5, Math.round(p.kn * .6)), tr`Light#wind`], [p.kn, tr`Usual#wind`], [Math.min(24, Math.round(p.kn * 1.45)), tr`Strong#wind`]];
    const rule = isOpen
      ? ''
      : `<section class="need"><h4>${ICON.lock}${tr`Locked`}</h4><p>${q.text}</p><div>${bar(q)}<small>${sofar(q)}</small></div><button id="abuy"${n < p.price ? ' disabled' : ''}>${n < p.price ? tr`Or pay ${window.Shop.coins(p.price)}. You need ${p.price - n} more` : sure ? tr`Press again to pay ${window.Shop.coins(p.price)}` : tr`Open it now for ${window.Shop.coins(p.price)}`}</button></section>`;
    const race = r => {
      const pl = (G.log || []).filter(L => L.r === r.id && !L.q).map(L => L.o.indexOf('You') + 1).filter(Boolean), b = pl.length ? Math.min(...pl) : 0;
      return `<button class="areg" data-race="${r.id}"${isOpen ? '' : ' disabled'}><canvas id="ac-${r.id}" aria-hidden="true"></canvas><span><b>${r.name}</b><small>${tr`${r.kn} knots`}. ${r.shape}</small>${b ? `<em>${tr`Best place: ${[tr`1st`, tr`2nd`, tr`3rd`, tr`4th`][b - 1] || b + '.'}`}</em>` : ''}</span></button>`;
    };
    $('abody').innerHTML = `<header><i class="disc ${look(p)}">${glyph(p)}</i><span><h3 tabindex="-1">${p.name}</h3><small><abbr>${p.code}</abbr>${p.land}, ${p.sub}</small></span></header>${rule}<p>${p.about}</p>
      <dl><dt>${tr`Difficulty`}</dt><dd>${dots(p.level)}${X.LEVELS[p.level - 1]}</dd><dt>${tr`Usual wind`}</dt><dd><svg class="rose" viewBox="0 0 24 24" aria-hidden="true"><path style="transform:rotate(${p.from}deg);transform-origin:12px 12px" d="M12 21l-5-8h3.6V3h2.8v10H17z"/></svg>${tr`${from(p.from)}, ${p.kn} knots`}</dd><dt>${tr`Water`}</dt><dd>${p.water}</dd></dl>
      <h4>${R.length > 1 ? tr`Regattas` : tr`Regatta`}</h4><div id="aregs">${R.map(race).join('')}</div>${isOpen ? `<h4>${tr`Free sailing`}</h4><div id="awinds" role="radiogroup" aria-label="${tr`Wind`}">${winds.map(([k, w]) => `<button role="radio" data-kn="${k}" aria-checked="${k === kn}">${w}<small>${tr`${k} knots`}</small></button>`).join('')}</div><button id="asail">${tr`Sail freely here`}</button>` : ''}`;
    for (const r of R) { const c = G.ctx('ac-' + r.id); if (c) window.Course.drawCourse(...c, window.COURSES[r.id]); }
  }
  const from = a => [
    tr`from the north`, tr`from the north-east`, tr`from the east`, tr`from the south-east`, tr`from the south`, tr`from the south-west`,
    tr`from the west`, tr`from the north-west`
  ][Math.round(a / 45) % 8];
  const refresh = () => {
    pick ? info() : list(); marks(); window.Shop.show(G); $('acount').textContent = tr`${count()} of ${P.length} open`;
    $('ashow').textContent = pick ? pick.name : tr`All destinations`;
  };

  /* ---------- flights ---------- */
  const shape = () => { const z = free || zone(); return Math.sqrt(z[2] / z[3]); };
  /** How much of the map the world view shows in a window of this shape (width to height). The club flies down to its own map by the same number. */
  const span = A => { const a = Math.sqrt(A); return Math.max(.847222 * 1.07 / a, .454208 * 1.16 * a); };
  const VIEW = {
    world: () => { const a = shape(), b = W.man.world.box; return { x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2, s: span(a * a), tilt: .17, yaw: 0 }; },
    /** As close as these places allow: room for the markers above them, for the names and for the buttons at the left. */
    round: (A, least) => {
      const z = free || zone(), a = shape(), X = A.map(p => p.x), Y = A.map(p => p.y), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y),
        top = z[1] < 20 ? 96 : 74, side = clamp(z[2] * .17, 56, 90), k = Math.min(Math.max(120, z[2] - side - 44) / (x1 - x0 || 1e-6), Math.max(90, z[3] - top - 22) / (y1 - y0 || 1e-6)),
        s = Math.max(z[2] / k / a, least);
      return { x: (x0 + x1) / 2 - (side - 44) / 2 / k, y: (y0 + y1) / 2 - (top - 22) / 2 / k, s, yaw: 0 };
    },
    europe: () => { const v = VIEW.round(P.filter(near), .06); return { ...v, s: Math.min(v.s, .2, .165 * shape()), all: true }; },      // on a tall screen the edges stay outside, else the sea and the ice would fill it
    group: g => { const v = VIEW.round(g.m, 0); return { ...v, s: Math.min(Math.max(v.s, finest(v.x, v.y)), W.V.s * .7) }; },
    place: p => {
      const b = W.man[p.id].box, w = b[2] - b[0], a = shape(), lead = p.lead ?? .55;
      return {
        x: lerp((b[0] + b[2]) / 2, p.sx, lead), y: lerp((b[1] + b[3]) / 2, p.sy, lead), s: w * (p.wide3 || .56) * clamp(1 / a, .85, 1.25),
        yaw: (p.turn || 0) * D
      };
    }
  };
  const ease = k => k < .5 ? 4 * k * k * k : 1 - (2 - 2 * k) ** 3 / 2;
  let nest = null;      // the last view of all Europe
  function go(to, calm = 0) {
    const V = W.V, w = W.way({ x: V.x, y: V.y, s: V.s }, to); user.vx = user.vy = user.zoom = 0; user.yaw = 0; hold = null; nest = to.all ? to : null;
    if (RM) {
      Object.assign(V, { x: to.x, y: to.y, s: to.s, yaw: to.yaw || 0, tilt: to.tilt ?? W.lean(to.s) }); user.tilt = 0;
      fly = null; user.calm = 9;
      return;
    }
    const t0 = V.tilt, y0 = wrap(V.yaw); fly = { w, to, k: 0, d: clamp(w.n * .50, .9, 3.8) + calm, t0, y0, t1: to.tilt ?? null, u0: user.tilt };
  }
  function flying(dt) {
    // it lingers high up until the closer picture is there
    const V = W.V, f = fly, late = f.p && (f.t = (f.t || 0) + dt) < 12 && [f.p.id + '-w', f.p.id].some(n => !W.sheet(n).ready);
    f.k = Math.min(1, f.k + dt / f.d * (late ? clamp((.80 - f.k) / .25, 0, 1) : 1));
    const e = ease(f.k), [x, y, s] = f.w.at(e), own = clamp(f.k * 3, 0, 1); V.x = x; V.y = y; V.s = s;
    const lean = W.lean(s); V.tilt = lerp(f.t0, f.t1 === null ? lean : lerp(lean, f.t1, ease(f.k)), ease(own));
    V.yaw = lerp(f.y0, wrap(f.to.yaw || 0), e);
    if (f.k >= 1) {
      fly = null;
      user.tilt = 0; user.yaw = 0; user.base = V.yaw; user.calm = 0; user.at = f.t1;
    }
  }
  /* ---------- before anybody asks: a place takes a while to come, so it sets out early ---------- */
  const net = navigator.connection, had = new Set(), wait = ms => new Promise(r => setTimeout(r, ms));
  /** Somebody points at this place, or it stands in a group that was opened: it will probably be next. */
  const hint = p => { if (p && W && !net?.saveData && !had.has(p.id)) { had.add(p.id); W.ahead(p.id, 'auto').then(ok => ok || had.delete(p.id)); } };
  let quietly = false, left = 8;
  /** On a computer the first look at a few more places is fetched while the map is open: those where the player may sail, the nearest first, one after the other, and only when nothing else is on its way. Together no more than about 7 MB. */
  async function quiet() {
    if (quietly || W.S.small || net?.saveData || /2g|3g/.test(net?.effectiveType || '')) return;
    quietly = true;
    while (left > 0) {
      await wait(250);
      if (!on) break;
      if (fly || [...W.sheets.values()].some(L => !L.ready || L.sharp)) continue;
      const p = P.filter(p => !had.has(p.id) && window.Places.open(G, p)).map(p => [Math.hypot(p.x - W.V.x, p.y - W.V.y), p]).sort((a, b) => a[0] - b[0])[0]?.[1];
      if (!p) break;
      had.add(p.id); left--;
      if (!await W.ahead(p.id)) { had.delete(p.id); break; }
    }
    quietly = false;
  }
  /** The shores of a place are built while the player still looks at it from above: the button then leads straight onto the water. */
  async function moor(p) {
    const here = () => on && pick === p && window.Places.open(G, p);
    try {
      await G.warm(); if (!here()) return;
      const L = W.sheet(p.id); await L.wait; await L.greens; await wait(400); while (here() && fly) await wait(200);
      if (here()) await G.scout(window.Places.BY[p.id]);
    } catch (e) { /* the button tries again */ }
  }
  function choose(p) {
    if (p === pick && !fly) return;
    pick = p; sure = false; kn = p ? p.kn : 0; W.S.want = p; refresh(); free = zone();
    go(p ? VIEW.place(p) : VIEW.europe()); if (p) { had.add(p.id); moor(p); }
    if (fly) fly.p = p;
    if (p && !folded) $('abody').querySelector('h3').focus({ preventScroll: true });
    $('abody').scrollTop = 0;
  }

  /* ---------- hands: drag to move, wheel or two fingers to zoom, right button or a twist to turn ---------- */
  let hold = null; const F = new Map(), TWIST = .14;      // so far two fingers turn against each other before the map turns too: nobody pinches quite straight
  /** How far the map may be turned: any way close up, not at all from Europe outward, where north stays up. 1 to 0. */
  const loose = () => clamp(Math.log(.035 / W.V.s) / Math.log(3.5), 0, 1);
  const finest = (x = W.V.x, y = W.V.y) => {
    let m = .034;
    for (const p of P) {
      const w = W.man[p.id + '-w'], n = W.man[p.id];
      if (!w || !W.inside({ m: w }, x, y, .06)) continue;
      m = Math.min(m, (w.box[2] - w.box[0]) * .30);
      if (W.inside({ m: n }, x, y, .04)) m = Math.min(m, (n.box[2] - n.box[0]) * .20);
    }
    return m;
  };
  function hands() {
    const v = $('aview'), mid = () => {
      const a = [...F.values()];
      return a.length === 1 ? a[0] : [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2];
    }, span = () => { const [a, b] = [...F.values()]; return [Math.max(24, Math.hypot(a[0] - b[0], a[1] - b[1])), Math.atan2(b[1] - a[1], b[0] - a[0])]; };
    const grip = turn => {
      const m = mid();
      hold = { p: m, at: W.under(m[0], m[1], size()), two: F.size > 1 ? span() : null, turn, tilt: user.tilt, moved: hold?.moved || 0, turned: 0 };
      hold.to = { p: m, two: hold.two };      // where the fingers are; p and two follow them picture by picture, in moving()
    };
    v.addEventListener('contextmenu', e => e.preventDefault());
    v.onpointerdown = e => {
      if (e.isPrimary) F.clear();
      if (F.size > 1) return;
      v.setPointerCapture(e.pointerId); F.set(e.pointerId, [e.clientX, e.clientY]);
      if (fly) stopFly();
      user.vx = user.vy = user.zoom = 0; user.calm = -3; hold = null; grip(e.button === 2 || e.ctrlKey || e.shiftKey);
    };
    v.onpointermove = e => {
      const f = F.get(e.pointerId);
      if (!f || !hold) return;
      const dx = e.clientX - f[0], dy = e.clientY - f[1]; F.set(e.pointerId, [e.clientX, e.clientY]);
      hold.moved += Math.abs(dx) + Math.abs(dy);
      if (hold.turn) { W.V.yaw -= dx * .005 * loose(); user.tilt = clamp(user.tilt - dy * .004, -.5, .28); return; }
      if (hold.two) {
        const [d, a] = span(), o = hold.to.two[1], w = wrap(a - o); hold.to.two = [d, o + w];
        if (Math.abs(w) > .5) hold.two[1] += w;      // the fingers have changed places
      }
      hold.to.p = mid(); if (!hold.two) hold.p = hold.to.p; };
    const up = e => {
      if (!F.delete(e.pointerId)) return;
      if (hold?.two) { const { two, to } = hold; user.zoom = clamp(Math.log(two[0] / to.two[0]), -.5, .5); [user.zx, user.zy] = to.p; }      // the little that was still to come
      if (F.size) {
        const m = hold?.moved || 0; grip(false); hold.moved = m;
      } else { const h = hold; hold = null; user.calm = -2; if (h && h.moved < 6 && !h.turn && e.type === 'pointerup') tap(e); }
    };
    v.onpointerup = v.onpointercancel = v.onlostpointercapture = up; let last = 0, lx = 0, ly = 0;
    const tap = e => {
      const b = document.elementsFromPoint(e.clientX, e.clientY).map(q => q.closest?.('.ap')).find(Boolean);
      if (b) return press(b);
      const n = performance.now();
      if (n - last < 330 && Math.hypot(e.clientX - lx, e.clientY - ly) < 26) {
        zoomTo(.42, e.clientX, e.clientY); last = 0;
      } else { last = n; lx = e.clientX; ly = e.clientY; }
    };
    $('atlas').addEventListener('wheel', e => {
      if (e.target.closest('#apanel') && !e.ctrlKey) return;
      e.preventDefault();
      if (fly) stopFly();
      user.calm = -3; const d = clamp(e.deltaY * (e.deltaMode === 1 ? 30 : 1), -240, 240);
      user.zoom = clamp(user.zoom + d * (e.ctrlKey ? .012 : .0034), -2.4, 2.4); user.zx = e.clientX;
      user.zy = e.clientY;
    }, { passive: false });
    // a finger that comes down on a marker can still drag or pinch: the view takes it, and a tap finds the marker again
    const press = b => { const g = flock.old.get(b.dataset.g); if (!g) return b.dataset.i && choose(P[+b.dataset.i]); if (g.m.length < 5) g.m.forEach(hint); go(flock.far ? VIEW.europe() : VIEW.group(g)); };
    $('apins').addEventListener('pointerdown', e => { e.preventDefault(); v.onpointerdown(e); });
    $('apins').addEventListener('pointerover', e => { const b = e.target.closest('.ap[data-i]'); if (b) hint(P[+b.dataset.i]); });
    $('apins').addEventListener('click', e => { const b = e.target.closest('.ap'); if (b) press(b); });
    $('ain').onclick = () => zoomTo(.55); $('aout').onclick = () => zoomTo(1.8);
    $('aworld').onclick = () => { pick = null; W.S.want = null; refresh(); free = zone(); go(VIEW.world()); };
    $('aback').onclick = back; $('ashut').onclick = () => fold(true); $('ashow').onclick = () => fold(false);
    $('acoin').onclick = () => { close(); window.Shop.open(G); };
    {
      let y0 = null; const g = $('agrip');
      g.addEventListener('pointerdown', e => { y0 = e.clientY; g.setPointerCapture(e.pointerId); });
      g.addEventListener('pointerup', e => { if (y0 === null) return; const d = e.clientY - y0; y0 = null; if (d > 24) fold(true); });
      g.addEventListener('pointercancel', () => { y0 = null; });
    }
    $('abody').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.i !== undefined) return choose(P[+b.dataset.i]);
      if (b.dataset.race) return G.openBrief(b.dataset.race);
      if (b.dataset.kn) { kn = +b.dataset.kn; for (const q of $('awinds').children) q.setAttribute('aria-checked', q === b); return; }
      if (b.id === 'asail') return sail();
      if (b.id === 'abuy') buy();
    });
    $('abody').addEventListener('pointerover', e => {
      const b = e.target.closest('#alist [data-i]'); if (b) hint(P[+b.dataset.i]);
      P.forEach((p, i) => p.el?.classList.toggle('hot', !!b && +b.dataset.i === i));
      for (const g of flock.old.values()) g.el.classList.toggle('hot', !!b && g.m.includes(P[+b.dataset.i]));
    });
  }
  function stopFly() { fly = null; user.tilt = W.V.tilt - W.lean(W.V.s); user.at = null; user.base = W.V.yaw; }
  function zoomTo(k, x, y) {
    if (fly) stopFly();
    const z = free || zone(); user.calm = -3; user.zoom = clamp(user.zoom + Math.log(k), -2.4, 2.4);
    user.zx = x ?? z[0] + z[2] / 2; user.zy = y ?? z[1] + z[3] / 2;
  }
  function moving(dt) {
    const V = W.V, sz = size(), b = W.man.world.box, most = VIEW.world().s * 1.05, least = finest();
    if (user.zoom) {
      const d = user.zoom * (1 - Math.exp(-dt * 9)), a = W.under(user.zx, user.zy, sz), k = Math.exp(d);
      user.zoom = Math.abs(user.zoom) < .002 ? 0 : user.zoom - d;
      const s = clamp(V.s * k, Math.min(V.s, least), most), r = s / V.s;
      if ((r - 1) * d < 0 || Math.abs(r - 1) < 1e-6) user.zoom = 0;
      V.x = a[0] + (V.x - a[0]) * r; V.y = a[1] + (V.y - a[1]) * r; V.s = s; user.at = null;
    }
    if (V.s < least && !hold?.two) V.s += (least - V.s) * (1 - Math.exp(-dt * 6));
    if (hold?.two) {
      /* Two fingers report one after the other, and tremble. The map follows them once in every picture and a little softly. */
      const h = hold, k = 1 - Math.exp(-dt * 22), d = Math.exp(lerp(Math.log(h.two[0]), Math.log(h.to.two[0]), k)), a = lerp(h.two[1], h.to.two[1], k), w = a - h.two[1];
      V.s = clamp(V.s * h.two[0] / d, Math.min(V.s, least), most); h.two = [d, a]; h.p = h.p.map((q, i) => lerp(q, h.to.p[i], k));
      if (h.free) V.yaw += w * loose(); else if (Math.abs(h.turned += w) > TWIST) { h.free = true; V.yaw += (h.turned - Math.sign(h.turned) * TWIST) * loose(); }
    }
    /* zooming out straightens the map at once, under the fingers too */
    if (Math.abs(V.yaw) > Math.PI) { const o = V.yaw - wrap(V.yaw); V.yaw -= o; user.base -= o; }
    const far = loose(), top = far * far * Math.PI;
    if (far < 1 && Math.abs(V.yaw) > top) { V.yaw += (Math.sign(V.yaw) * top - V.yaw) * (1 - Math.exp(-dt * 10)); user.base = V.yaw; }
    const lean = user.at ?? W.lean(V.s); V.tilt += (clamp(lean + user.tilt, .04, V.s < .006 ? 1.30 : 1.16) - V.tilt) * (1 - Math.exp(-dt * 7));
    if (hold && !hold.turn) {
      W.aim(free, sz);      // size, turn and tilt are new: only now is it known what lies under the fingers
      const p = W.under(hold.p[0], hold.p[1], sz), dx = hold.at[0] - p[0], dy = hold.at[1] - p[1]; V.x += dx; V.y += dy;
      if (hold.two) user.vx = user.vy = 0;      // after a pinch the map stays where it is
      else if (dt) { const k = 1 - Math.exp(-dt * 14); user.vx += (dx / dt - user.vx) * k; user.vy += (dy / dt - user.vy) * k; }
    } else if (!hold && (user.vx || user.vy)) {
      V.x += user.vx * dt; V.y += user.vy * dt; const k = Math.exp(-dt * 4.2); user.vx *= k; user.vy *= k;
      if (Math.hypot(user.vx, user.vy) < V.s * .002) user.vx = user.vy = 0;
    }
    const rx = Math.max(0, (b[2] - b[0] - V.s * .55) / 2), ry = Math.max(0, (b[3] - b[1] - V.s * .45) / 2), cx = (b[0] + b[2]) / 2,
      cy = (b[1] + b[3]) / 2, soft = 1 - Math.exp(-dt * 8);
    const ex = (clamp(V.x, cx - rx, cx + rx) - V.x) * soft, ey = (clamp(V.y, cy - ry, cy + ry) - V.y) * soft; V.x += ex; V.y += ey;
    if (hold?.two) { hold.at[0] += ex; hold.at[1] += ey; }      // at the edge the map gives way, it does not tug at the fingers
    if (!hold) {
      user.calm += dt;
      if (user.calm < 0)
        user.base = V.yaw;
      else if (!RM && V.s < .01) V.yaw = user.base + Math.sin(user.calm * .055) * .22 * Math.min(1, user.calm / 4); else if (V.s > .02 && user.calm > 0) V.yaw += (Math.round(V.yaw / 6.2832) * 6.2832 - V.yaw) * (1 - Math.exp(-dt * 2)), user.base = V.yaw;
    }
  }
  /** Zooming out of a place by hand closes its card. */
  function leaving() { if (pick && !fly && W.V.s > .02) { pick = null; W.S.want = null; refresh(); } }

  function buy() {
    const p = pick;
    if (!sure) { sure = true; info(); $('abuy').focus({ preventScroll: true }); return; }
    if (!window.Places.buy(G, p)) return;
    G.sound?.till?.(); sure = false; news([p]); refresh(); moor(p); $('asail')?.focus({ preventScroll: true });
  }
  /** Places that opened since the last visit get a flourish. */
  function news(A) {
    for (const p of A) { p.el.classList.add('new'); setTimeout(() => p.el.classList.remove('new'), 2600); }
    if (A.length) {
      const e = $('anews');
      e.textContent = A.length === 1 ? tr`${A[0].name} is open` : A.length > 5 ? tr`New places are open: ${A.length}` : tr`New places are open: ${A.map(p => p.name).join(', ')}`;
      e.hidden = false; clearTimeout(e.tm);
      e.tm = setTimeout(() => { e.hidden = true; }, 5200);
    }
  }
  const KEY = 'catspaw-places', seen = () => {
    try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; }
  }, remember = () => {
    try { localStorage.setItem(KEY, JSON.stringify(P.filter(p => window.Places.open(G, p)).map(p => p.id))); } catch (e) { /* storage is optional */ }
  };
  function sail() { const p = pick, k = kn; if (!p || !window.Places.open(G, p)) return; G.setSail(false, window.Places.BY[p.id], k); }

  /* ---------- coming and going ---------- */
  async function load(g) {
    G = g;
    return loading ||= (async () => {
      const X = window.Globe.start ? window.Globe.start() : window.Globe; await X.load(g); W = window.Globe = X;
      P = window.Places.ALL.map(p => ({ ...p, x: X.mx(p.at[0]), y: X.my(p.at[1]), sx: X.mx(p.at[0]), sy: X.my(p.at[1]) }));
      X.S.look = id => look(P.find(p => p.id === id)); ready = true;
      return X;
    })().catch(e => { loading = null; throw e; });
  }
  /** A still of what the canvas shows now, laid over the page and faded away. Must be called right after a picture was drawn. */
  function veil(ms = 700) {
    const s = $('sea'), c = $('averil');
    if (RM) return;
    const k = Math.min(1, 1400 / s.width); c.width = s.width * k; c.height = s.height * k;
    try { c.getContext('2d').drawImage(s, 0, 0, c.width, c.height); } catch (e) { return; }
    c.hidden = false; c.style.transition = 'none'; c.style.opacity = 1; void c.offsetWidth;
    c.style.transition = `opacity ${ms}ms ease-in-out`; c.style.opacity = 0; clearTimeout(c.tm);
    c.tm = setTimeout(() => { c.hidden = true; }, ms + 60);
  }
  /** o.id: fly straight to this place. o.pan: where the map on the club's table was on the screen, so that the first picture lies exactly there. */
  function open(g, o = {}) {
    G = g; $('atlas').hidden = false; on = true; $('aback').onclick = () => close(); window.Ashore?.sync();
    $('atlas').classList.add('bare'); fold(false, true); since = -1e4; level(false); since = -1e4;
    $('await').hidden = ready; $('aback').focus({ preventScroll: true });
    return load(g).then(() => {
      if (!on) return;
      $('await').hidden = true;
      if (!built) { built = true; hands(); pins(); }
      begin(o);
    }).catch(e => {
      console.warn('map:', e); $('await').hidden = false;
      $('await').textContent = tr`The map could not be loaded. Check your connection and try again.`;
    });
  }
  function begin(o) {
    const a = window.Places.BY[o.id], p = a && P.find(q => q.id === a.id); pick = null; W.S.want = null; W.S.jump = 1;
    user.tilt = 0; user.at = null; fly = null; hold = null; F.clear(); refresh(); free = [0, 0, ...size()];
    Object.assign(W.V, VIEW.world()); W.V.tilt = 0;
    const old = seen(), fresh = old ? P.filter(q => q.need && window.Places.open(G, q) && !old.includes(q.id)) : [];
    remember();
    W.sheet('europe');
    const start = () => {
      if (!on) return;
      $('atlas').classList.remove('bare'); free = zone();
      if (p) choose(p); else go(VIEW.europe(), first && !RM ? .9 : 0);
      first = false; setTimeout(() => on && news(fresh), RM ? 0 : 2400); quiet();
    };
    RM ? start() : setTimeout(start, 650);
  }
  function close(silent) {
    if (!on) return;
    if (W && ready && !silent && !$('atlas').classList.contains('bare') && G.home) {
      try { W.draw(0, P, free || zone(), size()); veil(450); } catch (e) { /* then without */ }
    }
    if (!silent) G.unscout();
    on = false; $('atlas').hidden = true; fly = null; hold = null; F.clear(); W?.sleep(); window.Shop.show(G);
    if (window.Ashore?.on) window.Ashore.back?.();
  }
  let ease2 = null;
  function frame(dt) {
    if (!ready || !built) return;
    const z = zone();
    if (!free) free = z;
    ease2 = 1 - Math.exp(-dt * 6);
    for (let i = 0; i < 4; i++) free[i] += (z[i] - free[i]) * (RM ? 1 : ease2);
    if (fly) flying(dt); else moving(dt);
    leaving(); level(!!pick || (!fly && W.V.s < .02)); W.draw(dt, P, free, size()); place(dt);
    $('acredit').hidden = innerWidth < 700 && !!pick;
  }
  const covered = () => !$('regattas').hidden;
  function key(e) {
    if (e.code === 'Escape') return close();
    if (!ready || e.target.closest?.('input,select')) return;
    const V = W.V, k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code];
    if (e.target.closest?.('#awinds') && k) {
      const B = [...$('awinds').children], i = B.indexOf(e.target), n = B[(i + (k[0] + k[1] > 0 ? 1 : -1) + B.length) % B.length];
      e.preventDefault(); n.click(); n.focus();
      return;
    }
    if (k && !(e.target.closest?.('#apanel') && k[1])) {
      e.preventDefault();
      if (fly) stopFly();
      const c = Math.cos(V.yaw), s = Math.sin(V.yaw); user.vx = (k[0] * c + k[1] * s) * V.s * 1.3;
      user.vy = (k[1] * c - k[0] * s) * V.s * 1.3; user.calm = -3;
    } else if (e.code === 'Equal' || e.code === 'NumpadAdd') zoomTo(.7); else if (e.code === 'Minus' || e.code === 'NumpadSubtract') zoomTo(1.45);
  }
  window.Atlas = { from, span, get held() { return on && !!hold; }, get on() {
    return on;
  }, get ready() {
    return ready;
  }, load, open, close, frame, key, covered, veil, refresh: () => on && built && refresh(), choose: id => choose(id ? P.find(p => p.id === id) : null), state: () => ({ W, P, pick, fly, user, free, zone: zone() }) };
})();
