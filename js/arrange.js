/* The sailing screen laid out by the player: Settings, "Customise the layout". Every piece can be dragged, made bigger or smaller and hidden.
 * As long as nothing is changed the pieces stand where the style sheet puts them. Once something is, each piece keeps its own place, measured from
 * the nearest edges, so that it stays put on another screen size. Screens held upright and sideways have a layout each (game.ui.lay: p and l). */
(() => {
  const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TOUCH = matchMedia('(pointer: coarse)').matches,
    LINES = ['sheet', 'vang', 'cunningham', 'outhaul', 'hike', 'board'];
  /* id of the element, its name, and the name it is hidden by in ui.hide. Without one it always stays: the menu leads back here, and a capsized boat must be righted */
  const ALL = [['top', tr`Menu`], ['speed', tr`Speed`, 'speed'], ['lines', tr`Trim buttons`, LINES], ...LINES.map(k => ['c-' + k, '', k]), ['guide', tr`Set for me`, 'guide'], ['pull', tr`Rope`, TOUCH && 'pull'], ['windbox', tr`Wind dial`, 'air'], ['chart', tr`Map`, 'chart'],
    ['cutbox', tr`Sail from above`, 'cuts'], ['tiller', tr`Steering`, 'tiller'], ['clock', tr`Race clock`, 'clock'], ['nav', tr`Next mark`, 'nav'], ['words', tr`Messages`, 'words'], ['acts', tr`Action buttons`]].map(([id, name, hide]) => ({ id, name, hide: hide ? [].concat(hide) : [] }));
  const LEAST = .5, MOST = 2, GAP = 8, SNAP = 7;
  let G = null, draft = null, base = '', past = [], chosen = null, act = null, frames = new Map(), kept = null, bar = null;
  /** The screen as the pieces are laid out in it. When an iPhone is turned, innerWidth and innerHeight are ahead of that by a moment: measured with them the steering would be pushed off the screen. */
  const view = () => { const r = $('einset').getBoundingClientRect(); return r.width ? [r.width, r.height] : [innerWidth, innerHeight]; };
  const side = () => { const [W, H] = view(); return H > W ? 'p' : 'l'; }, lay = () => draft || G.ui.lay?.[side()] || null, rect = p => {
    const e = $(p.id), r = e.getBoundingClientRect();
    return r.width || getComputedStyle(e).display !== 'contents' ? r : around(e);
  }, list = L => ALL.filter(p => L && L.split ? p.id !== 'lines' : !p.id.startsWith('c-')), nameOf = p => p.name || $(p.id).querySelector('.long').textContent;
  /** What the phone keeps free at the edges: the notch, the home bar. */
  const inset = () => {
    const s = getComputedStyle($('einset'));
    return { t: parseFloat(s.paddingTop) || 0, r: parseFloat(s.paddingRight) || 0, b: parseFloat(s.paddingBottom) || 0, l: parseFloat(s.paddingLeft) || 0 };
  };
  const edge = () => TOUCH ? 10 : 14;

  /** Where a box on the screen is, said from its nearest edges. In the middle: from the middle line. */
  function from(r, k) {
    const I = inset(), [W, H] = view(), l = r.left - I.l, x = W - I.r - r.right, mid = (r.left + r.right) / 2 - W / 2,
      n = v => Math.round(v * 10) / 10;
    const [h, X] = Math.abs(l - x) < Math.max(16, W * .06) ? ['c', mid] : l < x ? ['l', l] : ['r', x], t = r.top - I.t, b = H - I.b - r.bottom;
    return { h, x: n(X), v: t <= b ? 't' : 'b', y: n(t <= b ? t : b), k: Math.round(k * 100) / 100 };
  }
  function put(p, L) {
    const e = $(p.id), s = e.style, q = L && L.at[p.id], good = q && ['x', 'y', 'k'].every(k => Number.isFinite(q[k]));
    for (const c of e.matches('canvas') ? [e] : e.querySelectorAll('canvas')) c.k = good ? q.k : 1;
    if (!good) {
      for (const k of ['left', 'right', 'top', 'bottom', 'scale', 'translate', 'transformOrigin', 'width', 'height', 'maxWidth']) s[k] = '';
      return;
    }
    const [W, H] = view(), near = (v, had, now) => v * Math.min(1, now / (had || now)), x = near(q.x, L.w, W), y = near(q.y, L.h, H),
      at = (d, v) => `calc(env(safe-area-inset-${d}, 0px) + ${v}px)`;      // a smaller window: closer together
    s.left = q.h === 'l' ? at('left', x) : q.h === 'c' ? `calc(50% + ${x}px)` : 'auto';
    s.right = q.h === 'r' ? at('right', x) : 'auto'; s.top = q.v === 't' ? at('top', y) : 'auto';
    s.bottom = q.v === 'b' ? at('bottom', y) : 'auto';
    s.translate = q.h === 'c' ? '-50% 0' : 'none'; s.scale = clamp(q.k, LEAST, MOST);
    s.transformOrigin = `${{ l: '0', c: '50%', r: '100%' }[q.h]} ${q.v === 't' ? '0' : '100%'}`;
    if (p.id === 'chart') { s.width = (L.cw || 150) + 'px'; s.height = (L.ch || 150) + 'px'; }
    if (['clock', 'nav', 'words', 'acts'].includes(p.id))
      s.maxWidth = `min(${q.m || 430}px, calc((100vw - ${q.h === 'c' ? `${2 * Math.abs(x) + 20}px` : `env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px) - ${Math.abs(x) + 10}px`}) / ${q.k}))`;
    if (p.id === 'top') { e.classList.toggle('up', q.v === 'b'); e.classList.toggle('end', q.h === 'r'); }
  }
  /** Nothing may leave the screen, whatever it has become since. */
  function inside(p, L) {
    const r = rect(p);
    if (!r.width) return;
    const [W, H] = view(), dx = r.width > W ? W / 2 - (r.left + r.right) / 2 : clamp(0, -r.left, W - r.right),
      dy = r.height > H ? -r.top : clamp(0, -r.top, H - r.bottom);
    if (Math.abs(dx) + Math.abs(dy) < 1) return;
    const q = L.at[p.id], s = $(p.id).style, u = { l: ['left', 1], r: ['right', -1], c: ['left', 1] }[q.h], w = q.v === 't' ? ['top', 1] : ['bottom', -1];
    s[u[0]] = `calc(${s[u[0]]} + ${dx * u[1]}px)`; s[w[0]] = `calc(${s[w[0]]} + ${dy * w[1]}px)`;
  }
  function apply(g) {
    G = g || G; if (!G) return; const L = lay(), C = document.body.classList; if (L) fill(L); C.toggle('laid', !!L); C.toggle('split', !!L && !!L.split);
    for (const p of ALL) put(p, L); if (L) for (const p of list(L)) inside(p, L); if (window.Helm) window.Helm.key = '';
  }
  /** Pieces this layout has no place for yet, for example after a phone's worth of window became a big one: where they would stand by themselves. */
  function fill(L) {
    const miss = list(L).filter(p => !L.at[p.id]), C = document.body.classList;
    if (!miss.length) return;
    const was = [C.contains('laid'), C.contains('split')]; C.remove('laid', 'split');
    for (const p of ALL) put(p, null);
    for (const p of miss) { const r = rect(p); if (r.width) L.at[p.id] = from(r, 1); } C.toggle('laid', was[0]); C.toggle('split', was[1]);
  }
  /** The layout as it stands by itself, with everything on show. */
  function natural() {
    const C = document.body.classList, [W, H] = view(), L = { w: W, h: H, split: false, at: {} };
    C.remove('laid', 'split');
    for (const p of ALL) put(p, null);
    $('righting').hidden = true;
    for (const p of list(L)) {
      const r = p.id === 'tiller' && TOUCH ? $('helm').getBoundingClientRect() : p.id === 'top' ? around($('top')) : rect(p);
      if (r.width && p.id !== 'acts') L.at[p.id] = from(r, 1);
      if (p.id === 'chart' && r.width) { L.cw = r.width; L.ch = r.height; }
    }
    if (getComputedStyle($('say')).maxWidth === 'none')
      for (const i of ['clock', 'nav', 'words'])
        L.at[i].m = $('say').clientWidth;      // on a phone held sideways there is only so much room between the ropes and the wind, until they are moved
    /* the button for righting the boat comes and goes: it stands past the messages, on the side of the open water, where it covers neither the ropes nor the wind, also with a longer text */
    $('righting').hidden = false;
    const a = $('righting').getBoundingClientRect(), c = rect({ id: 'clock' }), w = rect({ id: 'words' }), up = w.top > H / 2,
      mid = (w.left + w.right) / 2, y = up ? c.top - GAP - a.height : w.bottom + GAP;
    const near = ['speed', 'lines', 'guide', 'pull', 'windbox', 'chart', 'cutbox'].map(id => rect({ id })).filter(r => r.width && r.top < y + a.height + GAP && r.bottom > y - GAP),
      onLeft = r => r.left + r.right < 2 * mid;
    const lo = Math.max(0, ...near.filter(onLeft).map(r => r.right)) + GAP,
      hi = Math.min(W, ...near.filter(r => !onLeft(r)).map(r => r.left)) - GAP, room = 2 * Math.min(mid - lo, hi - mid),
      I = inset(), centre = { h: 'c', x: mid - W / 2 };
    const narrow = room < 150, beside = mid - lo < hi - mid ? { h: 'l', x: lo - I.l } : { h: 'r', x: W - I.r - hi };
    L.at.acts = { ...from({ left: mid, right: mid, top: y, bottom: y + a.height }, 1), ...narrow ? beside : centre, m: Math.floor(narrow ? hi - lo : room) };
    for (const i of ['clock', 'nav', 'words']) Object.assign(L.at[i], centre);
    const cut = rect({ id: 'cutbox' }), over = r => r.width && cut.left < r.right && cut.right > r.left && cut.top < r.bottom && cut.bottom > r.top,
      // on a low screen the map takes its place in a race: then beside it
      hit = ['windbox', 'chart'].map(id => rect({ id })).filter(r => cut.width && over(r));
    if (hit.length) {
      const dx = document.body.classList.contains('flip')
        ? Math.max(...hit.map(r => r.right)) + GAP - cut.left
        : Math.min(...hit.map(r => r.left)) - GAP - cut.right;
      L.at.cutbox = from({ left: cut.left + dx, right: cut.right + dx, top: cut.top, bottom: cut.bottom }, 1);
    }
    return L;
  }
  /** The box around what is in an element that is wider than its contents, or has no box of its own. */
  const around = e => {
    const R = [...e.id === 'top' ? e.querySelectorAll('h1,button') : e.children].map(b => b.getBoundingClientRect()).filter(r => r.width);
    if (!R.length) return new DOMRect();
    return { left: Math.min(...R.map(r => r.left)), right: Math.max(...R.map(r => r.right)), top: Math.min(...R.map(r => r.top)), bottom: Math.max(...R.map(r => r.bottom)), get width() {
      return this.right - this.left;
    }, get height() { return this.bottom - this.top; } };
  };

  /* ---------- the editor ---------- */
  const T = window.Arrange = { on: false, apply, open, close, key, mirror, watch, clean };
  /** What was saved may be anything. */
  function clean(lay) {
    const o = {};
    for (const k of ['p', 'l']) {
      const L = lay && typeof lay === 'object' && lay[k];
      if (!L || typeof L !== 'object' || !L.at || typeof L.at !== 'object') continue;
      const at = {}, n = v => Number.isFinite(v);
      for (const { id } of ALL) {
        const q = L.at[id];
        if (q && 'lcr'.includes(q.h || '?') && 'tb'.includes(q.v || '?') && n(q.x) && n(q.y) && n(q.k))
          at[id] = {
            h: q.h, x: clamp(q.x, -4000, 4000), v: q.v, y: clamp(q.y, -4000, 4000), k: clamp(q.k, LEAST, MOST),
            ...n(q.m) && q.m > 60 ? { m: q.m } : {}
          };
      }
      o[k] = { w: n(L.w) ? L.w : 0, h: n(L.h) ? L.h : 0, split: !!L.split, at, cw: n(L.cw) ? L.cw : 150, ch: n(L.ch) ? L.ch : 150 };
    }
    return o.p || o.l ? o : null;
  }
  /** While sailing: a race or a lesson brings other pieces, and the screen may have been turned. */
  let seen = '';
  function watch() {
    const key = () => [document.body.className, ...view(), innerWidth, innerHeight, $('recap').hidden].join();
    if (key() !== seen) { apply(); seen = key(); }
  }
  /** Buttons to the other side: a layout of one's own is mirrored. */
  function mirror(g) {
    for (const k of ['p', 'l']) {
      const L = g.ui.lay?.[k];
      if (L) for (const q of Object.values(L.at)) { if (q.h === 'c') q.x = -q.x; else q.h = q.h === 'l' ? 'r' : 'l'; }
    }
  }
  function open(g) {
    G = g;
    if (T.on) return;
    build(); G.hud(0); T.on = true; const C = document.body.classList;
    kept = {
      racing: C.contains('racing'), rope: !!G.line,
      hid: ['clock', 'nav', 'tell', 'righting', 'lift', 'veer', 'task', 'body', 'showres'].map(i => [i, $(i).hidden]),
      lift: $('lift').className
    };
    C.add('arranging', 'racing'); G.menu(false);
    if (!G.line) G.openRope('sheet', true);
    G.applyUI(); $('edit').hidden = false; begin(); $('edone').focus({ preventScroll: true });
    requestAnimationFrame(tick);
  }
  function begin() {
    past = []; chosen = null; act = null; bar.style.left = bar.style.top = bar.style.translate = ''; samples();
    T.side = side(); const own = G.ui.lay?.[T.side], had = own ? JSON.parse(JSON.stringify(own)) : null; draft = null;
    const N = natural(); base = JSON.stringify(N); draft = had || N; renew();
  }
  const snap = () => JSON.stringify([draft, G.ui.hide]);
  function keep() {
    G.ui.lay = { ...(G.ui.lay || {}), [T.side]: JSON.stringify(draft) === base ? null : draft };
    if (!G.ui.lay.p && !G.ui.lay.l) G.ui.lay = null;
    draft = null;
  }
  function close() {
    if (!T.on) return;
    keep(); T.on = false; $('edit').hidden = true; const C = document.body.classList; C.remove('arranging');
    C.toggle('racing', kept.racing);
    for (const [i, h] of kept.hid) $(i).hidden = h;
    $('lift').className = kept.lift;
    if (!kept.rope) G.stowRope(true);
    if (G.line && G.line.id !== 'sheet' && G.ui.hide.includes(G.line.id)) G.stowRope();
    G.applyUI(); G.save(); $('setdone').focus({ preventScroll: true });
  }
  /** Something to look at in every piece, also when there is no race. */
  function samples() {
    for (const i of ['clock', 'nav', 'tell', 'righting', 'lift', 'veer']) $(i).hidden = false;
    for (const i of ['task', 'body', 'showres']) $(i).hidden = true;
    const say = (i, t) => { if ($(i).textContent !== t) $(i).textContent = t; }, R = G.race;
    if (!R) {
      say('ctime', tr`Start in ${'1:00'}`); say('navto', `${tr`Mark ${1}`}, 120\u00a0m`); say('navsub', tr`Next mark`);
      say('lift', tr`Usual wind#lift`);
    }
    say('tell', tr`Tips and messages appear here. A long one takes up two lines, like this.`);
    say('righting', tr`Right the boat`);
    G.dial(); G.veer(); G.sections(); G.drawRope(0);
    if (TOUCH) window.Helm.draw(G, .016);
    const q = !R && G.ctx('chart');
    if (q) window.Course.drawCourse(...q, window.COURSES.club, { num: 1 }); else G.chart();
  }
  function tick() {
    if (!T.on) return;
    if (side() !== T.side) { keep(); begin(); }
    samples(); const L = draft, [W, H] = view();
    if (L.w !== W || L.h !== H) {
      if (!past.length && JSON.stringify(L) === base) { begin(); return void requestAnimationFrame(tick); }
      for (const p of list(L)) if (L.at[p.id] && rect(p).width) L.at[p.id] = { ...from(rect(p), L.at[p.id].k) };
      L.w = W; L.h = H; apply();
    }
    for (const [id, f] of frames) {
      const p = f.p, r = p.id === 'top' ? around($('top')) : rect(p), w = Math.max(r.width, 34), h = Math.max(r.height, 34), s = f.el.style;
      f.el.hidden = !r.width; s.left = (r.left + r.right - w) / 2 + 'px'; s.top = (r.top + r.bottom - h) / 2 + 'px';
      s.width = w + 'px'; s.height = h + 'px';
      if (id === chosen) {
        f.el.classList.toggle('low', r.top < 34);
        f.el.dataset.c = L.at[id] ? (L.at[id].v === 't' ? 'b' : 't') + (L.at[id].h === 'r' ? 'l' : 'r') : 'br';
      }
    }
    requestAnimationFrame(tick);
  }
  const hidden = p => p.hide.length > 0 && p.hide.every(k => G.ui.hide.includes(k));
  /** After any change: the pieces, their frames, the bar. */
  function renew() {
    apply(); const now = list(draft).filter(p => rect(p).width), box = $('eframes');
    for (const [id, f] of frames) if (!now.includes(f.p)) { f.el.remove(); frames.delete(id); }
    for (const p of now)
      if (!frames.has(p.id)) {
        const el = document.createElement('button'); el.className = 'ef'; el.dataset.id = p.id;
        el.innerHTML = '<span></span><i></i>'; box.append(el); frames.set(p.id, { p, el });
      }
    const area = p => { const r = rect(p); return r.width * r.height; };
    for (const [i, p] of [...now].sort((a, b) => area(b) - area(a)).entries()) {
      const f = frames.get(p.id), off = hidden(p), n = nameOf(p); f.el.style.zIndex = p.id === chosen ? 99 : i;
      f.el.classList.toggle('on', p.id === chosen); f.el.classList.toggle('off', off);
      f.el.setAttribute('aria-label', off ? tr`${n}, hidden` : n); f.el.setAttribute('aria-pressed', p.id === chosen);
      f.el.firstChild.textContent = n;
    }
    for (const p of ALL) { const L = p.id === 'lines'; if (!L) $(p.id).classList.toggle('ghost', hidden(p)); }
    const p = chosen && frames.get(chosen)?.p;
    if (!p) chosen = null;
    $('ehint').hidden = !!p; $('epick').hidden = !p; $('eundo').disabled = !past.length;
    if (p) {
      const k = Math.round((draft.at[p.id]?.k || 1) * 100), off = hidden(p); $('ename').textContent = nameOf(p);
      $('esize').value = k; $('eout').textContent = k + '%'; $('ehide').hidden = !p.hide.length;
      $('ehide').textContent = off ? tr`Show` : tr`Hide`; $('ehide').setAttribute('aria-pressed', off);
      const s = $('esplit'); s.hidden = !(p.id === 'lines' || p.id.startsWith('c-'));
      s.textContent = draft.split ? tr`Move them together` : tr`Move one by one`;
    }
    if (!p) $('ename').textContent = tr`Your layout`;
    $('ehint').textContent = TOUCH
      ? tr`Drag anything to move it. Tap it to hide it or change its size, or pinch with two fingers.`
      : tr`Drag anything to move it. Click it to hide it or change its size. Arrow keys move it, Ctrl+Z takes back.`;
    $('enote').textContent = p ? noteOf(p) : '';
  }
  /** What to know about a piece: when it is there, and what is lost without it. */
  function noteOf(p) {
    if (p.id === 'tiller' && TOUCH && hidden(p)) return tr`Without it you can't steer by touch.`;
    if (p.id === 'pull' && TOUCH && hidden(p)) return tr`Without it you can't trim by touch. Auto in Settings can do it for you.`;
    if (p.id === 'top') return tr`Always there: it leads back to Settings.`;
    if (p.id === 'acts') return tr`Shown when needed, for example to right the boat.`;
    if (p.id === 'clock' || p.id === 'nav' || p.id === 'chart' && matchMedia('(max-width:600px),(max-height:680px)').matches) return tr`Shown in races.`;
    return '';
  }
  const note = s => { if (past.at(-1) !== s) past.push(s); if (past.length > 60) past.shift(); };
  function pick(id) { if (chosen === id) return; chosen = id; renew(); dodge(); }
  /** The bar makes room for the piece in hand. */
  function dodge() {
    const f = chosen && frames.get(chosen);
    if (!f) return;
    const r = rect(f.p), b = bar.getBoundingClientRect(), m = 24,
      over = y => r.left < b.right + m && r.right > b.left - m && r.top < y + b.height + m && r.bottom > y - m;
    if (!over(b.top)) return;
    const I = inset(), lo = I.t + 8, hi = view()[1] - I.b - 8 - b.height; let best = null;
    for (let y = lo; y <= hi; y += 10) if (!over(y) && (best === null || Math.abs(y - b.top) < Math.abs(best - b.top))) best = y;
    if (best === null) best = (r.top + r.bottom) / 2 > view()[1] / 2 ? lo : Math.max(lo, hi);
    bar.style.top = best + 'px'; bar.style.translate = '-50% 0';
  }
  /** Puts a piece to a box on the screen and keeps it on it. */
  function place(p, r, k) {
    const w = r.right - r.left, h = r.bottom - r.top, [W, H] = view(), x = w > W ? (W - w) / 2 : clamp(r.left, 0, W - w),
      y = h > H ? 0 : clamp(r.top, 0, H - h);
    draft.at[p.id] = from({ left: x, right: x + w, top: y, bottom: y + h }, k); draft.w = W; draft.h = H; put(p, draft);
  }
  /** Edges that catch: the margins, the middle, and the other pieces, level with them or a gap away. */
  function snapTo(p, r) {
    const I = inset(), m = edge(), [W, H] = view(), X = [[I.l + m, 0], [W / 2, .5], [W - I.r - m, 1]], Y = [[I.t + m, 0], [H - I.b - m, 1]];
    for (const f of frames.values()) {
      if (f.p === p || hidden(f.p)) continue;
      const o = f.p.id === 'top' ? around($('top')) : rect(f.p);
      if (!o.width) continue;
      X.push([o.left, 0], [o.right, 1], [o.right + GAP, 0], [o.left - GAP, 1]);
      Y.push([o.top, 0], [o.bottom, 1], [o.bottom + GAP, 0], [o.top - GAP, 1]);
    }
    const best = (A, a, n) => {
      let b = null;
      for (const [v, t] of A) { const d = v - (a + n * t); if (Math.abs(d) < SNAP && (!b || Math.abs(d) < Math.abs(b[0]))) b = [d, v]; }
      return b;
    }, x = best(X, r.left, r.right - r.left), y = best(Y, r.top, r.bottom - r.top);
    $('ex').hidden = !x; $('ey').hidden = !y;
    if (x) $('ex').style.left = x[1] + 'px';
    if (y) $('ey').style.top = y[1] + 'px';
    return { left: r.left + (x ? x[0] : 0), right: r.right + (x ? x[0] : 0), top: r.top + (y ? y[0] : 0), bottom: r.bottom + (y ? y[0] : 0) };
  }
  const boxOf = p => { const r = p.id === 'top' ? around($('top')) : rect(p); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
  /** The anchored edges stay where they are, the rest grows; at the edge of the screen it gives way. */
  function size(p, k) {
    k = clamp(Math.round(k * 50) / 50, LEAST, MOST); const q = draft.at[p.id];
    if (!q || q.k === k) return;
    q.k = k; put(p, draft); const r = boxOf(p);
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) place(p, r, k);
    if (window.Helm) window.Helm.key = '';
  }
  function toggle(p) {
    if (!p.hide.length) return;
    note(snap()); const off = hidden(p), h = new Set(G.ui.hide);
    for (const k of p.hide) off ? h.delete(k) : h.add(k);
    G.ui.hide = [...h]; G.applyUI(); renew();
  }
  function split() {
    note(snap()); const L = draft;
    if (L.split) {
      L.split = false;
      for (const k of LINES) delete L.at['c-' + k];
    } else {
      const k = L.at.lines.k;
      for (const id of LINES) { const r = $('c-' + id).getBoundingClientRect(); if (r.width) L.at['c-' + id] = from(r, k); }
      L.split = true;
    }
    chosen = L.split ? 'c-sheet' : 'lines'; renew(); dodge();
  }
  function undo() { const s = past.pop(); if (!s) return; [draft, G.ui.hide] = JSON.parse(s); G.applyUI(); renew(); }
  function reset() {
    const s = snap(); note(s); const mine = new Set(ALL.flatMap(p => p.hide));
    G.ui.hide = G.ui.hide.filter(k => !mine.has(k)); draft = JSON.parse(base); chosen = null; G.applyUI(); renew();
    if (snap() === s) past.pop();
    renew();
  }
  function build() {
    if (bar) return;
    bar = $('ebar'); const E = $('edit'), pts = new Map(); let pinch = null, hold = null;
    const chosenP = () => chosen && frames.get(chosen)?.p, done = () => { $('ex').hidden = $('ey').hidden = true; E.classList.remove('busy'); };
    E.addEventListener('contextmenu', e => e.preventDefault());
    E.addEventListener('pointerdown', e => {
      if (e.isPrimary) { pts.clear(); act = pinch = null; }
      if (e.target.closest('#ebar')) return;
      e.preventDefault(); E.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        const p = chosenP(), [a, b] = [...pts.values()];
        if (p) {
          if (!act || !act.moved) note(snap());
          act = null; done(); pinch = { p, d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), k: draft.at[p.id].k };
          E.classList.add('busy');
        }
        return;
      }
      if (pts.size > 2) return;
      const f = e.target.closest('.ef');
      if (!f) { pick(null); chosen = null; renew(); return; }
      const p = frames.get(f.dataset.id).p, grip = e.target.matches('.ef.on i'); pick(p.id);
      f.focus({ preventScroll: true }); const r = boxOf(p), q = draft.at[p.id];
      act = {
        p, r, x: e.clientX, y: e.clientY, was: snap(), grip, k: q.k,
        ax: q.h === 'r' ? r.right : q.h === 'c' ? (r.left + r.right) / 2 : r.left, ay: q.v === 'b' ? r.bottom : r.top, moved: false
      };
    });
    E.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && pts.size === 2) {
        const [a, b] = [...pts.values()]; size(pinch.p, pinch.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d); renew();
        return;
      }
      const A = act;
      if (!A) return;
      const dx = e.clientX - A.x, dy = e.clientY - A.y;
      if (!A.moved) { if (Math.hypot(dx, dy) < 4) return; A.moved = true; note(A.was); E.classList.add('busy'); }
      if (A.grip) { const d = (x, y) => Math.hypot(x - A.ax, y - A.ay); size(A.p, A.k * d(e.clientX, e.clientY) / Math.max(20, d(A.x, A.y))); renew(); return; }
      place(A.p, snapTo(A.p, { left: A.r.left + dx, right: A.r.right + dx, top: A.r.top + dy, bottom: A.r.bottom + dy }), A.k);
    });
    const up = e => {
      if (!pts.delete(e.pointerId)) return;
      if (pinch) { pinch = null; act = null; done(); renew(); dodge(); return; }
      if (act) { const m = act.moved; act = null; done(); if (m) { renew(); dodge(); } }
    };
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) E.addEventListener(k, up);
    $('eframes').addEventListener('focusin', e => { const f = e.target.closest('.ef'); if (f && !act) pick(f.dataset.id); });
    $('eundo').onclick = undo; $('ereset').onclick = reset; $('edone').onclick = close;
    $('ehide').onclick = () => { const p = chosenP(); if (p) toggle(p); };
    $('esplit').onclick = split;
    const s = $('esize'); let was = null;
    s.addEventListener('input', () => {
      const p = chosenP();
      if (!p) return;
      was ??= (note(snap()), 1); size(p, +s.value / 100); $('eout').textContent = s.value + '%';
    });
    s.addEventListener('change', () => { was = null; renew(); dodge(); });
    const step = d => {
      const ids = list(draft).map(p => p.id).filter(i => frames.has(i)), i = ids.indexOf(chosen);
      pick(ids[(i + d + ids.length) % ids.length]);
    };
    $('eprev').onclick = () => step(-1); $('enext').onclick = () => step(1);
    /* the bar itself can be pushed aside by its heading */
    const g = $('egrip');
    g.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      const b = bar.getBoundingClientRect(); hold = [e.clientX - b.left - b.width / 2, e.clientY - b.top];
      g.setPointerCapture(e.pointerId);
    });
    g.addEventListener('pointermove', e => {
      if (!hold) return;
      const b = bar.getBoundingClientRect();
      bar.style.left = clamp(e.clientX - hold[0], b.width / 2 - b.width * .6, innerWidth + b.width * .1) + 'px';
      bar.style.top = clamp(e.clientY - hold[1], 0, innerHeight - 48) + 'px'; bar.style.translate = '-50% 0';
    });
    for (const k of ['pointerup', 'pointercancel']) g.addEventListener(k, () => { hold = null; });
  }
  function key(e) {
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); undo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') { e.preventDefault(); if (!e.repeat) close(); return; }
    if (e.target.closest?.('#ebar') && e.target.tagName === 'INPUT') return;
    const p = chosen && frames.get(chosen)?.p, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]; if (!p) return;
    if (d) {
      e.preventDefault(); const n = e.shiftKey ? 10 : 1, r = boxOf(p);
      if (!e.repeat) note(snap());
      place(p, { left: r.left + d[0] * n, right: r.right + d[0] * n, top: r.top + d[1] * n, bottom: r.bottom + d[1] * n }, draft.at[p.id].k);
      renew();
    }
    else if (['Equal', 'NumpadAdd', 'Minus', 'NumpadSubtract'].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) note(snap());
      size(p, draft.at[p.id].k + (/Equal|Add/.test(e.code) ? .06 : -.06)); renew();
    } else if (e.code === 'Delete' || e.code === 'Backspace' || e.code === 'KeyH') { e.preventDefault(); if (!e.repeat) toggle(p); }
  }
})();
