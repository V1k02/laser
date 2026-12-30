/* The condition of the player's own boat: it gets dirty and it wears with every hour on the water, and a neglected boat is a slow one. The boathouse (js/bench.js) puts it right.
 * How things wear and what helps, in short (README has the sources): slime and mud add friction, up to a third and more; salt water is worse, because the salt dries in the blocks and eats at the fittings;
 * chips, scratches and chalky gelcoat are filled, wet sanded and polished, in that order; nicks in the front edge of the foils cost lift; blocks want fresh water and a dry spray, never grease; worn ropes slip and want replacing.
 * Only the player's own boat: levels are sailed on the club's boats, and the rivals look after theirs. */
(function (root) {
  'use strict';
  const min = Math.min, max = Math.max, clamp = (v, a, b) => v < a ? a : v > b ? b : v, tr = root.tr || ((s, ...v) => String.raw({ raw: s }, ...v)),
    obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};

  /* ---------- what can be wrong with her ---------- */
  /** Each of the four numbers the player sees is made of a few faults. share: how much of the number it is; each is put right by one job. */
  const ASPECTS = [
    { id: 'dirt', name: tr`Hull cleanliness`, of: { mud: .4, film: .6 } },
    { id: 'hull', name: tr`Hull condition`, of: { chip: .4, scr: .35, dull: .25 } },
    { id: 'foil', name: tr`Foil condition`, of: { nick: .5, edge: .35, haze: .15 } },
    { id: 'rig', name: tr`Rigging condition`, of: { grit: .15, block: .35, rope: .5 } }
  ];
  const FAULTS = ASPECTS.flatMap(A => Object.keys(A.of)), HOUR = 3600;
  /** Minutes on the water until a clean boat is two thirds of the way to as dirty as she gets, and hours until each part is two thirds worn. */
  const WATER = { clear: { dirt: 110, wear: 1 }, mud: { dirt: 50, wear: 1.1 }, salt: { dirt: 70, wear: 1.35 } },
    LIFE = { chip: 9, scr: 6.5, dull: 5.5, nick: 8, edge: 6, haze: 5, grit: 3, block: 5, rope: 6 };
  /** What kind of water a place has. Silt is carried into Slnava by the Vah; Balaton and the Curonian Lagoon are shallow, and the wind stirs them up. */
  const MUD = ['slnava', 'balaton', 'nida'], SALT = [
    'portoroz', 'kiel', 'hyeres', 'palma', 'miami', 'enoshima', 'sydney', 'koper', 'pula', 'hvar', 'warnemunde', 'dziwnow', 'parnu', 'stockholm', 'oeiras',
    'portimao', 'murcia', 'arzachena', 'malta', 'thessaloniki', 'bodrum', 'varna', 'constanta'
  ];
  const water = at => MUD.includes(at) ? 'mud' : SALT.includes(at) ? 'salt' : 'clear';

  const fresh = () => ({ at: 0, p: Object.fromEntries([...FAULTS, 'salt', 'wax'].map(k => [k, 0])), h: {}, n: {}, used: {}, log: [], before: 0 });
  /** Whatever came out of the storage or from the account, in the shape used here. */
  function tidy(c) {
    c = obj(c);
    const o = fresh(), whole = (v, top) => {
      v = Math.floor(+v);
      return v > 0 && v < top ? v : 0;
    }, part = v => Math.round(clamp(+v || 0, 0, 1) * 1e4) / 1e4, four = a => Array.isArray(a) && a.length === 4
      ? a.map(v => clamp(Math.round(+v) || 0, 0, 100))
      : null;
    o.at = whole(c.at, 1e14); o.before = whole(c.before, 1e9); for (const k in o.p) o.p[k] = part(obj(c.p)[k]);
    for (const [k, top] of [['h', 1e9], ['n', 1e7], ['used', 1e6]])
      for (const [i, v] of Object.entries(obj(c[k])).sort(([a], [b]) => a < b ? -1 : 1)) if (i.length < 40 && whole(v, top)) o[k][i] = whole(v, top);
    o.log = (Array.isArray(c.log) ? c.log : []).filter(e => e && whole(e.d, 1e14) && typeof e.k === 'string' && e.k.length < 12).map(e => {
      const q = { d: whole(e.d, 1e14), k: e.k }, a = four(e.a), b = four(e.b);
      if (a) q.a = a;
      if (b) q.b = b;
      if (Array.isArray(e.s)) q.s = e.s.filter(s => JOB[s]).slice(0, 12);
      if (typeof e.p === 'string' && e.p.length < 20) q.p = e.p;
      if (whole(e.h, 1e9)) q.h = whole(e.h, 1e9);
      return q;
    }).sort((a, b) => a.d - b.d || (a.k < b.k ? -1 : 1)).slice(-KEEP);
    return o;
  }
  const KEEP = 240;
  /** The same boat on two devices: nobody loses an hour, a purchase or a line of the book; the boat is as she was left last. */
  function merge(a, b) {
    a = tidy(a); b = tidy(b);
    const o = { ...((b.at || 0) > (a.at || 0) ? b : a) }, most = k => {
      const m = { ...b[k] };
      for (const i in a[k]) m[i] = max(m[i] || 0, a[k][i]);
      return m;
    };
    o.before = max(a.before, b.before);
    for (const k of ['h', 'n', 'used']) o[k] = most(k);
    o.log = [...new Map([...b.log, ...a.log].map(e => [e.d + e.k, e])).values()];
    return tidy(o);
  }

  /* ---------- the numbers ---------- */
  /** 0 is as new, 1 is as bad as it gets: [dirt, hull, foils, rigging]. */
  const state = g => ASPECTS.map(A => Object.entries(A.of).reduce((n, [k, share]) => n + share * g.care.p[k], 0));
  /** As the player reads it: 100 is perfect. */
  const score = g => state(g).map(v => clamp(Math.round(100 - 100 * v), 0, 100)),
    WORDS = [[90, tr`as new`], [70, tr`good`], [45, tr`fair`], [20, tr`poor`], [0, tr`neglected`]],
    word = n => WORDS.find(w => n >= w[0])[1], grade = n => n >= 70 ? 'good' : n >= 45 ? 'fair' : 'poor';
  /** What it does to the boat (js/physics.js): more friction on the hull, foils that drag and stall early, control lines that move slowly and do not pull all the way. */
  function wear(p) {
    const s = (a, b, v) => {
      const t = clamp((v - a) / (b - a), 0, 1);
      return t * t * (3 - 2 * t);
    }, of = i => Object.entries(ASPECTS[i].of).reduce((n, [k, q]) => n + q * p[k], 0), [d, h, f, r] = [0, 1, 2, 3].map(i => {
      const v = of(i);
      return v * (.55 + .45 * s(0, .5, v));
    });      // the first film hardly matters
    return { skin: .30 * d + .12 * h, cd: .0046 * f, stall: .22 * f, slope: .04 * f, reach: .22 * r, haul: 1 - .38 * r };
  }
  /** Percent of speed she has lost, close to what the physics gives on a beat, a reach and a run in 10 to 14 knots (tests/care.js measures it). */
  const slower = g => { const w = wear(g.care.p); return 14.5 * w.skin + 440 * w.cd + 3 * w.stall + 4 * w.reach; };
  const seconds = g => g.care.before + Object.values(g.care.h).reduce((a, b) => a + b, 0),
    races = g => (g.log || []).length + Object.values(g.care.n).reduce((a, b) => a + b, 0);
  const last = (g, ...jobs) => [...g.care.log].reverse().find(e => e.s && e.s.some(s => jobs.includes(s)));

  /* ---------- wear on the water ---------- */
  let gap = 0;
  /** dt seconds of sailing in the player's own boat b. q: { at: where, kn: wind } */
  function sail(g, b, dt, q) {
    const c = g.care, p = c.p, W = WATER[water(q.at)], go = clamp(Math.abs(b.u) / 2, .25, 1.6), blow = .7 + .6 * clamp((q.kn - 8) / 12, 0, 1), up = (k, r) => {
      p[k] += (1 - p[k]) * (1 - Math.exp(-dt * r));
    };
    g.care.sec = (c.sec || 0) + dt; while (c.sec >= 1) { c.sec--; c.h[g.wallet] = (c.h[g.wallet] || 0) + 1; } p.wax = max(0, p.wax - dt / (2.5 * HOUR));
    const stick = (1 - .6 * p.wax) / (W.dirt * 60); up('mud', stick * (W === WATER.mud ? 1.5 : 1.0));
    up('film', stick * .85);
    if (W === WATER.salt) up('salt', 1 / 1200);
    for (const k in LIFE)
      up(k, W.wear * (k === 'grit' || k === 'block' || k === 'rope' ? blow * (1 + .8 * p.salt) : k === 'dull' ? 1 - .5 * p.wax : go) / (LIFE[k] * HOUR));
    if (b.flap > .45 && b.aws > 7) up('rope', .8 / (LIFE.rope * HOUR));                              // a flogging sail shakes everything loose
    if (b.slam > .6 && !g.care.slam) up('block', 1);
    g.care.slam = b.slam > .3;
    if ((gap += dt) > 1) { gap = 0; c.at = Date.now(); fit(g); if ((c.unsaved = (c.unsaved || 0) + 1) > 20) { c.unsaved = 0; g.save?.(true); } }
  }
  /** Ran into something. how: 'hit' chips the hull, 'ground' the edge of the daggerboard. */
  let bump = 0;
  function hurt(g, how, at) {
    const now = Date.now(), c = g.care, p = c.p;
    if (now - bump < 6000) return;
    bump = now;
    if (how === 'ground') { p.nick = min(1, p.nick + .10); p.edge = min(1, p.edge + .06); } else { p.chip = min(1, p.chip + .09); p.scr = min(1, p.scr + .05); }
    c.at = now; fit(g); const e = c.log[c.log.length - 1];
    if (!e || e.k !== how || now - e.d > 3 * HOUR * 1000) c.log.push({ d: now, k: how, ...(at ? { p: at } : {}) });
    trim(c);
  }
  const trim = c => { while (c.log.length > KEEP) c.log.shift(); };
  /** The boat as it is from now on. A player who has sailed before gets the boat those hours would have made of her, but never a wreck. */
  function begin(g, saved) {
    g.care = tidy(saved); if (!saved || !Object.keys(obj(saved)).length) {
      const m = g.trip?.m || 0, sec = Math.round(m / 2.2), h = sec / HOUR, c = g.care, p = c.p;
      if (sec > 60) {
        c.before = sec; const w = (t, top) => min(top, 1 - Math.exp(-h / t));
        Object.assign(p, {
          mud: w(.8, .6), film: w(1.2, .55), chip: w(12, .22), scr: w(8, .3), dull: w(7, .35), nick: w(11, .25), edge: w(8, .3),
          haze: w(7, .3), grit: w(4, .4), block: w(7, .3), rope: w(8, .3)
        });
      }
      c.at = Date.now(); c.log.push({ d: c.at, k: 'new', ...(sec > 60 ? { h: sec } : {}), b: score(g) });
    }
    fit(g);
  }
  /** What the game gives to the player's boat before it sails. */
  const fit = g => { g.fitness = wear(g.care.p); g.view?.grime?.(g.care.p); };

  /* ---------- what is on the shelf ---------- */
  /** once: bought one time and kept. n: how many jobs one of them lasts. */
  const GOODS = {
    sponge: {
      name: tr`Bucket and sponge`, price: 0,
      about: tr`It came with the boat. Water and a sponge take off the mud, but the greasy film needs soap as well.`
    },
    hose: {
      name: tr`Garden hose`, price: 0,
      about: tr`It came with the boathouse. Rinse the boat with fresh water every time you come back, above all from the sea.`
    },
    brush: { name: tr`Soft brush`, price: 50, once: 1, about: tr`Washes a strip twice as wide as the sponge does. Soft bristles do not scratch the gelcoat.` },
    block: {
      name: tr`Sanding block`, price: 40, once: 1,
      about: tr`A flat block behind the sandpaper takes a wider strip and keeps the surface fair, without hollows from your fingers.`
    },
    machine: {
      name: tr`Polishing machine`, price: 220, once: 1,
      about: tr`A slow machine with a soft pad. It brings back the shine in a fraction of the time.`
    },
    soap: { name: tr`Boat soap`, price: 20, n: 4, about: tr`A mild cleaner loosens the film of grease and algae that water alone leaves on the hull.` },
    paper: {
      name: tr`Wet sandpaper`, price: 25, n: 3,
      about: tr`Used wet, from coarse to fine: 400, 600, then 1200. It takes out scratches in the hull and evens out repairs on the foils.`
    },
    polish: {
      name: tr`Polishing paste`, price: 40, n: 3,
      about: tr`A fine compound for the last step after sanding. It turns chalky gelcoat smooth and shiny again.`
    },
    wax: {
      name: tr`Boat wax`, price: 45, n: 4,
      about: tr`A thin layer on a clean, polished hull. Dirt sticks to it more slowly, for about two and a half hours of sailing.`
    },
    gelcoat: {
      name: tr`Gelcoat repair kit`, price: 50, n: 3,
      about: tr`Gelcoat and hardener for chips in the hull. Fill the chip, let it harden, then sand it flush.`
    },
    epoxy: {
      name: tr`Epoxy filler`, price: 45, n: 3,
      about: tr`Resin and hardener for nicks in the daggerboard and the rudder. It is strong and does not crack when the board flexes.`
    },
    spray: { name: tr`Block spray`, price: 30, n: 3, about: tr`A dry lubricant for blocks and cleats. Grease and oil would only hold on to salt and sand.` },
    rope: {
      name: tr`Set of control lines`, price: 60, n: 1,
      about: tr`New ropes for the vang, the cunningham and the outhaul. Worn ones are furry, stretch and slip in the cleats.`
    }
  };
  for (const k in GOODS) GOODS[k].id = k;
  const have = (g, id) => { const G = GOODS[id]; return G.n ? left(g, id) > 0 : !G.price || !!obj(g.have)[id + '@']; };
  const sum = (o, id) => Object.entries(obj(o)).reduce((n, [k, v]) => n + (k.startsWith(id + '@') ? +v || 0 : 0), 0);
  /** How many jobs the player still has material for. What was paid is kept (it counts as spent), and what was used, one total for each device: two devices can never disagree. */
  const left = (g, id) => max(0, Math.round(sum(g.have, id) / GOODS[id].price) * GOODS[id].n - sum(g.care.used, id)),
    packs = (g, id) => Math.ceil(left(g, id) / (GOODS[id].n || 1));
  function buy(g, id) { const G = GOODS[id], k = id + '@' + (G.n ? g.wallet : ''); g.have[k] = G.n ? (g.have[k] || 0) + G.price : G.price; }
  function take(g, id) { if (left(g, id) < 1) return false; const k = id + '@' + g.wallet; g.care.used[k] = (g.care.used[k] || 0) + 1; return true; }

  /* ---------- the jobs ---------- */
  /** at: hull, foils or rig. does: the faults it puts right. uses: what it takes from the shelf; wide: the tool that makes it quicker. first: what has to be done before, and how good that has to be. */
  const JOBS = [
    { id: 'rinse', at: 'hull', tool: 'hose', does: ['mud'], name: tr`Rinse` },
    { id: 'wash', at: 'hull', tool: 'sponge', uses: 'soap', free: 1, wide: 'brush', does: ['mud', 'film'], name: tr`Wash` },
    { id: 'fill', at: 'hull', tool: 'gelcoat', uses: 'gelcoat', spots: 1, does: ['chip'], first: 'dirt', name: tr`Fill chips` },
    { id: 'sand', at: 'hull', tool: 'paper', uses: 'paper', wide: 'block', does: ['scr'], first: 'dirt', after: 'chip', name: tr`Wet sand` },
    { id: 'polish', at: 'hull', tool: 'polish', uses: 'polish', wide: 'machine', does: ['dull'], first: 'dirt', after: 'scr', name: tr`Polish` },
    { id: 'wax', at: 'hull', tool: 'wax', uses: 'wax', wide: 'machine', does: [], first: 'dirt', after: 'dull', name: tr`Wax` },
    { id: 'epoxy', at: 'foil', tool: 'epoxy', uses: 'epoxy', spots: 1, does: ['nick'], name: tr`Fill nicks` },
    { id: 'fsand', at: 'foil', tool: 'paper', uses: 'paper', wide: 'block', does: ['edge'], after: 'nick', name: tr`Wet sand` },
    { id: 'fpolish', at: 'foil', tool: 'polish', uses: 'polish', wide: 'machine', does: ['haze'], after: 'edge', name: tr`Polish` },
    { id: 'flush', at: 'rig', tool: 'hose', does: ['grit'], name: tr`Rinse` },
    { id: 'spray', at: 'rig', tool: 'spray', uses: 'spray', spots: 1, does: ['block'], after: 'grit', name: tr`Spray blocks` },
    { id: 'rope', at: 'rig', tool: 'rope', uses: 'rope', does: ['rope'], name: tr`New ropes` }
  ], JOB = Object.fromEntries(JOBS.map(J => [J.id, J]));
  const FILM = .35;                                                 // what water alone leaves of the film
  /** What is still to be done with this job: 0 nothing, 1 as much as there can be. */
  const need = (g, J) => J.id === 'wax'
    ? 1 - g.care.p.wax
    : J.id === 'rinse' ? max(g.care.p.mud, g.care.p.salt) : J.id === 'flush' ? max(g.care.p.grit, g.care.p.salt) : max(...J.does.map(k => g.care.p[k]));
  const WORTH = .02;
  /** Why this job makes no sense now, or null. In the order they are done in a real workshop: wash, fill, sand, polish, wax. */
  function bar(g, J) {
    const p = g.care.p;
    if (J.first && .4 * p.mud + .6 * p.film > .16) return 'dirty';
    if (J.after && p[J.after] > .25) return J.after;
    if (need(g, J) < WORTH) return 'done';
    if (J.uses && !J.free && left(g, J.uses) < 1) return 'none';
    return null;
  }
  /** part: how much of the work was done since the last call, of what was there when the job was begun (from: those values). soap: with it or without. */
  function work(g, J, done, from, soap = true) {
    const p = g.care.p, k = 1 - clamp(done, 0, 1);
    if (J.id === 'wax')
      p.wax = max(p.wax, 1 - (1 - from.wax) * k);
    else for (const f of J.does) {
      const floor = J.id === 'wash' && f === 'film' && !soap ? min(from.film, FILM) : 0;
      p[f] = min(p[f], floor + (from[f] - floor) * k);
    }
    if (J.id === 'rinse' || J.id === 'flush') p.salt = min(p.salt, from.salt * k);
    if (J.id === 'wash') p.salt = min(p.salt, from.salt * k);
    if (J.id === 'sand') p.wax = min(p.wax, from.wax * k);      // sanding takes the wax off too
    if (J.id === 'fill') p.scr = max(p.scr, min(1, .12 * from.chip)); g.care.at = Date.now(); g.dull = 1;
  }
  /** A line in the book when the player walks away from the work. */
  function note(g, steps, was) {
    if (!steps.length) return;
    const c = g.care; c.at = Date.now(); c.log.push({ d: c.at, k: 'care', s: steps, a: was, b: score(g) }); trim(c);
    fit(g); g.save?.();
  }
  /** The one thing to do next, for the slate, the coach and the pin on the way: the lowest number under 70 */
  function worst(g) { const s = score(g), i = s.indexOf(min(...s)); return s[i] < 70 ? { ...ASPECTS[i], n: s[i], i } : null; }

  const api = {
    ASPECTS, FAULTS, WATER, MUD, SALT, GOODS, JOBS, JOB, WORDS, FILM, WORTH, water, tidy, merge, state, score, word, grade, wear, slower,
    seconds, races, last, sail, hurt, begin, fit, have, left, packs, buy, take, need, bar, work, note, worst
  };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Care = api;
})(typeof window === 'object' ? window : globalThis);
