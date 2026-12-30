/* The chandlery: coins, and the gear they buy. Nothing here makes the boat faster, because the class is one-design.
 * Coins are not kept as a number. They are counted from what was sailed (the race log and the stars), so two devices can never disagree about them;
 * only races that are not in the log (online ones) are kept, as one total per device. What was bought is kept with the price that was paid. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), RM = matchMedia('(prefers-reduced-motion: reduce)').matches,
    own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k), hex = c => '#' + c.toString(16).padStart(6, '0');

  /* ---------- what sailing pays ---------- */
  const PLACE = [60, 40, 25, 10], MANY = [60, 45, 35, 25, 20, 15, 10, 5, 5, 5], HARD = [.5, 1, 1.5], FIRST = 60, STAR = 10, NET = { done: 10, beat: 20 };
  /** One race of the log. MANY: with more than four boats. The club race and easy rivals pay half, strong ones half as much again (L.l: 0 easy, 2 strong); a disqualified boat gets nothing. */
  const pays = L => {
    const n = L.q ? 0 : ((L.o.length > 4 ? MANY : PLACE)[L.o.indexOf('You')] || 0) * HARD[L.l ?? 1];
    return Math.floor(L.r === 'club' ? n / 2 : n);
  };
  const wins = L => !L.q && L.o[0] === 'You';
  function earned(g) {
    let n = 0; const seen = new Set(); for (const L of g.log || []) { n += pays(L); if (wins(L) && !seen.has(L.r)) { seen.add(L.r); n += FIRST; } }
    for (const q of g.cups || []) n += window.Season.pays(q);
    n += window.Week.earned(g);
    for (const k in g.stars) n += STAR * Math.min(3, +g.stars[k] || 0);
    for (const k in g.gain) n += +g.gain[k] || 0;
    return n;
  }
  const spent = g => Object.values(g.have || {}).reduce((a, b) => a + (+b || 0), 0), purse = g => Math.max(0, earned(g) - spent(g));
  /** Coins that nothing else remembers. */
  function add(g, n) { if (n > 0) g.gain[g.wallet] = (g.gain[g.wallet] || 0) + n; }
  /** The log only keeps so many races. The coins of the ones that fall out stay. */
  function trim(g, most) { while (g.log.length > most) { const was = earned(g); g.log.shift(); add(g, was - earned(g)); } }
  const net = beaten => NET.done + NET.beat * beaten;

  /* ---------- what is on the shelves ---------- */
  /** kind, name, price of one thing, then the colours: id, name, colour. The first costs nothing: it came with the boat (own). With a badge (js/week.js) no coins can buy it: it has to be earned on the water. */
  const SHELF = [
    { id: 'vest', name: tr`Life jackets`, price: 120, about: tr`A buoyancy aid keeps you afloat after a capsize. It is cut short, so it does not catch on the boom.`,
      all: [
        ['red', tr`Red#vest`, 0xc93a16], ['yellow', tr`Yellow#vest`, 0xe0a81c], ['navy', tr`Navy#vest`, 0x1f3f6b],
        ['green', tr`Green#vest`, 0x2a6b47], ['sky', tr`Light blue#vest`, 0x4f9fc4], ['black', tr`Black#vest`, 0x2a2e31],
        ['white', tr`White#vest`, 0xeceee9, 'strong']
      ] },
    { id: 'suit', name: tr`Wetsuits`, price: 220, about: tr`A wetsuit holds a thin layer of water that your body warms. The pads on the thighs make hiking hurt less.`,
      all: [
        ['petrol', tr`Petrol#suit`, 0x1d5a6b], ['blue', tr`Blue#suit`, 0x2350a8], ['red', tr`Red#suit`, 0xa8261c],
        ['turquoise', tr`Turquoise#suit`, 0x1a9a94], ['grey', tr`Grey#suit`, 0x6d7579]
      ] },
    { id: 'cap', name: tr`Caps`, price: 60, about: tr`Keeps the sun out of your eyes when you look up at the sail. Clip it to your collar, or the wind will keep it.`,
      all: [
        ['white', tr`White#cap`, 0xe4e5e1], ['navy', tr`Navy#cap`, 0x1f3a5c], ['red', tr`Red#cap`, 0xb0291c],
        ['green', tr`Green#cap`, 0x2a5a48], ['sand', tr`Sand#cap`, 0xd2b981], ['gold', tr`Gold#cap`, 0xd9a514, 'champion']
      ] },
    { id: 'shades', name: tr`Sunglasses`, price: 90, about: tr`Polarised lenses cut the glare off the water, so the gusts are easier to see.`,
      all: [['grey', tr`Grey#lens`, 0x434d55], ['blue', tr`Blue#lens`, 0x1c5fc0], ['amber', tr`Amber#lens`, 0xc2621a], ['green', tr`Green#lens`, 0x1f8a4a]] },
    { id: 'sheet', name: tr`Mainsheets`, price: 50, about: tr`The mainsheet is seven millimetres thick and soft, so it is easy to hold for a whole race.`,
      all: [
        ['blue', tr`Grey blue#rope`, 0x2f5d73], ['red', tr`Red#rope`, 0xb0261a], ['green', tr`Green#rope`, 0x2a7d48],
        ['yellow', tr`Yellow#rope`, 0xe2b11c], ['black', tr`Black#rope`, 0x22272a], ['white', tr`White#rope`, 0xe9ebe6, 'clean']
      ] },
    { id: 'hull', name: tr`Boat colours`, price: 400, about: tr`New gelcoat for the hull. Older boats came in many colours, today almost all of them are white.`,
      all: [
        ['white', tr`White#hull`, 0xeeefec], ['red', tr`Red#hull`, 0xb3221c], ['yellow', tr`Yellow#hull`, 0xe6b422],
        ['sky', tr`Light blue#hull`, 0x5aa9cc], ['navy', tr`Navy#hull`, 0x1f3a66], ['green', tr`Green#hull`, 0x2b7a58],
        ['black', tr`Black#hull`, 0x25282b, 'world']
      ] },
    { id: 'vane', name: tr`Wind vanes`, price: 40, about: tr`Shows where the wind on the boat comes from. Pick a colour you can see against the sail and the sky.`,
      all: [
        ['orange', tr`Orange#vane`, 0xf99515], ['green', tr`Green#vane`, 0x5fbf2a], ['pink', tr`Pink#vane`, 0xe0338a],
        ['black', tr`Black#vane`, 0x24282b], ['gold', tr`Gold#vane`, 0xe0ac1c, 'gun']
      ] },
    { id: 'ext', name: tr`Tiller extensions`, price: 110, about: tr`The stick on the end of the tiller. You steer with it from the edge of the boat when you hike.`,
      all: [
        ['black', tr`Carbon black#ext`, 0x2f3033], ['blue', tr`Blue#ext`, 0x1d55b0], ['red', tr`Red#ext`, 0xb3221c],
        ['silver', tr`Silver#ext`, 0xb9c0c4]
      ] },
    { id: 'compass', name: tr`Compass`, price: 300, about: tr`A digital compass shows your heading in degrees. When the number changes while you sail close to the wind, the wind has shifted. The number is shown next to your speed too.`,
      all: [['none', tr`No compass`, 0], ['deck', tr`Digital compass`, 0x24282b]] }
  ];
  /** What the boat is looked after with (js/care.js): tools that are kept, and things that are used up. */
  const CARE = { id: 'care', name: tr`Boat care` }, TABS = [...SHELF, CARE];
  const KIND = {}, ITEM = {};
  for (const K of SHELF) {
    KIND[K.id] = K;
    K.all = K.all.map(([id, name, color, badge], i) => ITEM[`${K.id}-${id}`] = {
      id: `${K.id}-${id}`, kind: K.id, name, color, badge, own: !i, price: i && !badge ? K.price : 0
    });
  }
  const has = (g, I) => I.own || (I.badge ? window.Week.got(g, I.badge) : own(g.have, I.id)), worn = (g, k) => {
    const I = own(ITEM, (g.profile.kit || {})[k]) && ITEM[g.profile.kit[k]];
    return I && I.kind === k && has(g, I) ? I : KIND[k].all[0];
  };
  /** Which colours a boat gets, from the names of the things. Comes from other players too, so anything unknown is left out. */
  function look(kit) {
    const o = {};
    for (const K of SHELF) {
      const I = kit && typeof kit === 'object' && own(ITEM, kit[K.id]) && ITEM[kit[K.id]];
      if (I && I.kind === K.id && !I.own) o[K.id] = I.color;
    }
    return o;
  }
  const kit = g => { const o = {}; for (const K of SHELF) { const I = worn(g, K.id); if (!I.own) o[K.id] = I.id; } return o; };
  const clean = k => {
    const o = {};
    for (const K of SHELF) if (k && typeof k === 'object' && own(ITEM, k[K.id]) && ITEM[k[K.id]].kind === K.id && !ITEM[k[K.id]].own) o[K.id] = k[K.id];
    return o;
  };

  /* ---------- a coin, and how many ---------- */
  const COIN = '<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11"/><circle class="in" cx="12" cy="12" r="8.6"/><path d="M12 11.6c2.2 0 4 1.9 4 3.6 0 1.4-1.2 1.9-2.2 1.7-.7-.1-1.1-.4-1.8-.4s-1.1.3-1.8.4c-1 .2-2.2-.3-2.2-1.7 0-1.7 1.8-3.6 4-3.6z"/><ellipse cx="7.3" cy="10.7" rx="1.2" ry="1.6" transform="rotate(-24 7.3 10.7)"/><ellipse cx="10.2" cy="8.2" rx="1.25" ry="1.75" transform="rotate(-8 10.2 8.2)"/><ellipse cx="13.8" cy="8.2" rx="1.25" ry="1.75" transform="rotate(8 13.8 8.2)"/><ellipse cx="16.7" cy="10.7" rx="1.2" ry="1.6" transform="rotate(24 16.7 10.7)"/></svg>';
  const coins = n => n === 1 ? tr`1 coin` : tr`${n} coins`;
  /** The purses on the page: one in each main menu, one in the shop. */
  function show(g) {
    const n = purse(g);
    for (const e of document.querySelectorAll('.purse')) {
      e.innerHTML = COIN + n;
      e.setAttribute('aria-label', e.tagName === 'BUTTON' ? tr`Shop. You have ${coins(n)}` : tr`You have ${coins(n)}`);
    }
  }

  /* ---------- the counter: a boat to try things on, and the shelves beside it ---------- */
  let G, S, on = false, tab = 'vest', pick = null, sure = false; const cam = { az: 0, el: 0, d: 0, T: null, off: [0, 0], free: [1, 1], wide: 1 };
  function build(game) {
    S = window.Parts.studio(game, [[0, '#1f1711'], [.5, '#7a5638'], [.72, '#54391f'], [1, '#1d140c']], 0x9a7048);
    const w = new window.Phys.Wind(12, 0), b = S.b = new window.Phys.Boat({ rig: game.me.rig.id, heading: -46 * Math.PI / 180 });
    b.settle(0); S.rest = { ...b };
    const v = $('kview'), F = new Map(); let gap = 0;
    const wide = () => { const [a, c] = [...F.values()]; return Math.max(20, Math.hypot(a[0] - c[0], a[1] - c[1])); };
    v.onpointerdown = e => { v.setPointerCapture(e.pointerId); F.set(e.pointerId, [e.clientX, e.clientY]); gap = F.size === 2 ? wide() : 0; };
    v.onpointerup = v.onpointercancel = e => { F.delete(e.pointerId); gap = 0; };
    v.onpointermove = e => {
      const f = F.get(e.pointerId);
      if (!f) return;
      const dx = e.clientX - f[0], dy = e.clientY - f[1]; F.set(e.pointerId, [e.clientX, e.clientY]);
      if (F.size === 2) {
        const n = wide();
        if (gap) zoom(gap / n);
        gap = n;
      } else { cam.az += dx * .0062; cam.el = Math.max(-.12, Math.min(1.35, cam.el + dy * .0055)); cam.to = null; }
    };
    v.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * .0012)); }, { passive: false });
    $('ktabs').onclick = e => { const t = e.target.closest('[data-tab]'); if (t) go(t.dataset.tab); };
    $('klist').onclick = e => {
      const t = e.target.closest('[data-item]');
      if (t) choose(tab === 'care' ? window.Care.GOODS[t.dataset.item] : ITEM[t.dataset.item]);
    };
    $('ktabs').addEventListener('keydown', e => {
      const B = [...$('ktabs').children], i = B.indexOf(e.target), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: B.length - 1 }[e.key];
      if (i < 0 || n === undefined) return;
      e.preventDefault(); const t = B[(n + B.length) % B.length]; go(t.dataset.tab); t.focus();
    });
    $('kbuy').onclick = () => tab === 'who' ? close() : buy(); $('kback').onclick = () => close();
    $('khow').onclick = () => {
      const b = $('khow'), n = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', n);
      $('khows').hidden = !n;
    };
    $('khows').innerHTML = [
      [tr`Regatta: 1st, 2nd, 3rd, 4th`, PLACE.join(', ')], [tr`With more boats: from 1st to 10th`, MANY.join(', ')],
      [tr`Club race, or easy rivals`, tr`half`], [tr`Strong rivals`, tr`half as much again`],
      [tr`Championship of five races: the first five`, window.Season.PAYS.join(', ')], [tr`Your first win in each race`, '+' + FIRST],
      [tr`Each star in training`, STAR], [tr`Each goal of the week, and all three`, `${window.Week.GOAL}, +${window.Week.ALL}`],
      [tr`Finishing an online race`, NET.done], [tr`Each boat you beat online`, NET.beat]
    ].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    $('ktabs').innerHTML = TABS.map(K => `<button role="tab" id="kt-${K.id}" data-tab="${K.id}" aria-controls="klist">${K.name}</button>`).join('');
  }
  const zoom = k => { cam.wide = Math.max(.35, Math.min(2.2, cam.wide * k)); };
  /** Where the camera looks for each shelf, in the boat's own space (x to the bow, z away from the sail), how wide the picture is in metres, and from where. */
  const VIEW = {
    vest: v => [v.chest, 1.25, 28, 10], suit: v => [v.hips, 1.9, 24, 14], who: v => [v.neck, .92, -14, 5], cap: v => [v.head, .62, 26, 8], shades: v => [v.head, .5, 20, 2], sheet: v => [[-.55, .62, .25], 2.4, 152, 34],
    hull: () => [[-.05, .55, 0], 4.7, 52, 12], care: () => [[-.05, .35, 0], 4.5, 60, 4], vane: v => [v.vane, .95, 60, 6], ext: v => [v.ext, 1.5, 128, 32], compass: v => [v.compass, .75, 158, 34]
  };
  function look3(dt) {
    const v = S.view, s = v.sailor, w = S.w, at = o => v.g.worldToLocal(o.clone()), P = q => [q.x, q.y, q.z * w], bone = n => {
      const o = new THREE.Vector3(); s.b[n].bone.getWorldPosition(o);
      return P(v.g.worldToLocal(o));
    };
    const ref = {
      chest: bone('Chest'), hips: bone('Hips'), head: bone('Head'), neck: bone('Neck'), vane: P(v.vane.position),
      ext: P(v.ext.position.clone().lerp(s.handA, .5)), compass: v.compassAt ? P(v.compassAt) : [1.36, .4, 0]
    };
    ref.head[1] += .1; ref.hips[1] -= .1;
    const [T, size, az, el] = VIEW[tab](ref), t = new THREE.Vector3(T[0], T[1], T[2] * w), k = RM || cam.jump ? 1 : 1 - Math.exp(-dt * 5);
    cam.jump = false;
    if (!cam.T) cam.T = t.clone();
    cam.T.lerp(t, k);
    if (cam.to) { cam.az += (cam.to[0] - cam.az) * k; cam.el += (cam.to[1] - cam.el) * k; }
    const W = G.w, H = G.h, box = $('kpanel').getBoundingClientRect(), side = box.width < W * .7, top = $('khead').getBoundingClientRect().bottom,
      free = side ? [box.left / W, 1 - top / H * .6] : [1, (box.top - top) / H],
      off = side ? [(W - box.left) / 2, -top * .3] : [0, (H - box.top - top) / 2];
    for (const i of [0, 1]) { cam.free[i] += (free[i] - cam.free[i]) * k; cam.off[i] += (off[i] - cam.off[i]) * k; }
    const f = 2 * Math.tan(15 * Math.PI / 180), d = size * cam.wide / f / Math.min(cam.free[1], W / H * cam.free[0]) * 1.02;
    cam.d += (d - cam.d) * (cam.d ? k : 1);
    const a = cam.az, c = v.g.localToWorld(cam.T.clone()),
      q = new THREE.Vector3(Math.cos(a) * Math.cos(cam.el), Math.sin(cam.el), Math.sin(a) * w * Math.cos(cam.el)).applyAxisAngle(new THREE.Vector3(0, 1, 0), v.g.rotation.y),
      e = S.eye;
    e.position.copy(c).addScaledVector(q, cam.d); e.position.y = Math.max(-.85, e.position.y); e.lookAt(c);
    e.aspect = W / H; e.near = Math.min(.05, cam.d * .1); e.setViewOffset(W, H, cam.off[0], cam.off[1], W, H); e.updateMatrixWorld();
  }
  /** What the boat needs next and the player has not got, or else the first thing on the shelf. */
  const want = () => {
    const C = window.Care, w = !C.left(G, 'soap') && C.need(G, C.JOB.wash) > .05 ? C.JOB.wash : C.JOBS.find(J => J.uses && C.bar(G, J) === 'none');
    return w ? w.uses : C.left(G, 'soap') ? 'brush' : 'soap';
  };
  function go(id) {
    tab = id; people(id === 'who');
    for (const b of $('ktabs').children) {
      const y = b.dataset.tab === id; b.setAttribute('aria-selected', y); b.tabIndex = y ? 0 : -1;
      if (y) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: RM ? 'auto' : 'smooth' });
    }
    const [, , az, el] = VIEW[id](new Proxy({}, { get: () => [0, 0, 0] })), near = az * Math.PI / 180;
    cam.to = [near + Math.round((cam.az - near) / 6.2832) * 6.2832, el * Math.PI / 180]; cam.wide = 1;
    S.view.grime(id === 'care' ? G.care.p : window.Grime.CLEAN);
    if (id === 'who') { S.view.wear(look(kit(G))); return; }
    choose(id === 'care' ? window.Care.GOODS[want()] : worn(G, id)); $('klist').scrollTop = 0;
    $('klist').setAttribute('aria-labelledby', 'kt-' + id);
  }
  /** On the boat straight away, bought or not: you may try everything on. */
  function choose(I) {
    pick = I; sure = false;
    if (tab === 'care') { S.view.wear(look(kit(G))); return draw(); }
    S.view.wear({ ...look(kit(G)), [I.kind]: I.own ? undefined : I.color }); draw();
  }
  function shelf() {
    const C = window.Care, n = purse(G), I = pick,
      L = ['soap', 'paper', 'polish', 'wax', 'gelcoat', 'epoxy', 'spray', 'rope', 'brush', 'block', 'machine'].map(k => C.GOODS[k]),
      have = I => I.n ? C.left(G, I.id) : +C.have(G, I.id), b = $('kbuy'), lack = I.price - n, mine = !I.n && C.have(G, I.id);
    show(G);
    const card = I => `<button data-item="${I.id}" aria-pressed="${I === pick}"${have(I) ? ' class="on"' : ''}><i class="good">${window.Bench.icon(I.id)}</i><b>${I.name}</b><small>${I.n ? COIN + I.price : have(I) ? tr`Yours` : COIN + I.price}</small>${I.n ? `<small>${tr`You have ${have(I)}#stock`}</small>` : ''}</button>`;
    $('klist').innerHTML = `<h3>${tr`Used up with the work`}</h3>${L.filter(I => I.n).map(card).join('')}<h3>${tr`Yours to keep`}</h3>${L.filter(I => !I.n).map(card).join('')}`;
    $('kabout').textContent = `${I.about} ${I.n ? I.n > 1 ? tr`One pack is enough for ${I.n} jobs.` : tr`One set is enough for one job.` : ''}`;
    b.disabled = mine || lack > 0; b.className = 'buy';
    b.textContent = mine
      ? tr`Yours`
      : lack > 0 ? tr`You need ${coins(lack)} more` : sure ? tr`Press again to pay ${coins(I.price)}` : tr`Buy for ${coins(I.price)}`;
  }
  function draw() {
    if (tab === 'who') return;
    $('kfair').textContent = tab === 'care'
      ? tr`Good care only gives the boat back the speed she had when she was new.`
      : tr`Nothing here makes the boat faster. In this class everyone sails the same boat.`;
    if (tab === 'care') return shelf();
    const K = KIND[tab], w = worn(G, tab), n = purse(G), I = pick, mine = has(G, I), b = $('kbuy'); show(G);
    $('klist').innerHTML = K.all.map(I => `<button data-item="${I.id}" aria-pressed="${I === pick}"${I === w ? ' class="on"' : ''}><i${I.kind === 'compass' && I.own ? ' class="none"' : ` style="background:${hex(I.color)}"`}></i><b>${I.name}</b><small>${I === w ? tr`In use` : has(G, I) ? tr`Yours` : I.badge ? tr`To be earned` : COIN + I.price}</small></button>`).join('');
    const B = I.badge && window.Week.BADGES.find(q => q.id === I.badge);
    $('kabout').textContent = B ? `${K.about} ${tr`This one has no price. It comes with the badge ${B.name}: ${B.how}`}` : K.about;
    const lack = I.price - n; b.disabled = I === w || !mine && (lack > 0 || !!B); b.className = mine ? '' : 'buy';
    b.textContent = I === w
      ? tr`In use`
      : mine
        ? tr`Use it`
        : B ? tr`To be earned` : lack > 0 ? tr`You need ${coins(lack)} more` : sure ? tr`Press again to pay ${coins(I.price)}` : tr`Buy for ${coins(I.price)}`;
  }
  function buy() {
    const I = pick;
    if (tab === 'care') {
      if (purse(G) < I.price || !I.n && window.Care.have(G, I.id)) return;
      if (!sure) { sure = true; draw(); return; }
      window.Care.buy(G, I.id); G.sound?.till?.(); sure = false; G.save(); draw(); window.Ashore?.after?.();
      return;
    }
    if (!has(G, I)) { if (I.badge || purse(G) < I.price) return; if (!sure) { sure = true; draw(); return; } G.have[I.id] = I.price; G.sound?.till?.(); }
    const k = { ...(G.profile.kit || {}) };
    if (!I.own) k[I.kind] = I.id; else delete k[I.kind];
    G.profile.kit = k; G.profile.at = Date.now(); G.profile.look = 0; G.save(); G.dressed();
    const f = document.activeElement === $('kbuy'); draw();
    if (f) $('klist').querySelector('.on')?.focus({ preventScroll: true });
  }
  /** The same room is where the player chooses who sails (js/crew.js): then nothing is for sale. */
  function people(on) {
    if ($('kwho').hidden !== on) return;
    $('kwho').hidden = !on;
    for (const id of ['ktabs', 'kabout', 'klist', 'khow', 'kfair']) $(id).hidden = on;
    $('khows').hidden = on || $('khow').getAttribute('aria-expanded') !== 'true';
    $('khead').querySelector('h2').textContent = on ? tr`Your sailor` : tr`Chandlery`;
    $('khead').querySelector('.purse').hidden = on;
    $('shop').setAttribute('aria-label', on ? tr`Your sailor` : tr`Shop`);
    {
      const v = S.view;
      for (const o of [v.sail, v.sleeve.mesh, v.rope.leech.mesh, ...v.tales.flatMap(t => [t.m, t.thru])]) o.visible = !on;
    }      // the sail would stand before the face
    const b = $('kbuy'); if (on) { b.className = ''; b.disabled = false; b.textContent = tr`Done`; }
  }
  function open(game, shelf) {
    G = game;
    if (!S) build(game);
    const o = game.view.opt, v = S.view; S.b.setRig ? S.b.setRig(game.me.rig) : 0;
    Object.assign(S.b, { boom: S.rest.boom, heel: 0, pitch: 0, x: 0, z: 0, y: 0, roll: 0 }); v.b = S.b;
    v.setNumber(o.number, o.nat); S.w = S.b.windward; S.light.castShadow = game.world.light.castShadow;
    S.scene.environment = game.world.env;
    $('shop').hidden = false; on = true; Object.assign(cam, { T: null, d: 0, jump: true }); G.sound.hush();
    v.crew(window.Crew.who(game));
    go(KIND[shelf] || shelf === 'care' || shelf === 'who' ? shelf : tab === 'who' ? 'vest' : tab);
    if (tab === 'who') window.Crew.open(game, S, $('kwho'));
    cam.az = cam.to[0]; cam.el = cam.to[1];
    (tab === 'who' ? $('kback') : $('kt-' + tab)).focus({ preventScroll: true });
  }
  function close() {
    on = false;
    if (tab === 'who') window.Clubhouse.refresh();
    $('shop').hidden = true; show(G);
    if (window.Bench.on) { window.Bench.draw(); $('hbuy').focus({ preventScroll: true }); }
  }
  function frame(dt) { if (tab === 'who') { S.b.boom = 1.2 * Math.sign(S.rest.boom || 1); window.Crew.frame(); }      // the boom out of the way
    S.view.update(S.b, dt, true); look3(dt); const r = G.renderer; r.shadowMap.needsUpdate = true; r.render(S.scene, S.eye); }

  window.Shop = { SHELF, ITEM, PLACE, HARD, FIRST, STAR, NET, COIN, earned, spent, purse, pays, wins, add, trim, net, look, kit, clean, coins, show, open, close, frame, get on() {
    return on;
  }, key(e) { if (e.code === 'Escape') close(); }, state: () => ({ S, cam, tab, pick }) };
})();
