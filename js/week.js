/* What brings a sailor back: the race of the week, three goals for the week, and badges that show skill.
 * Everything about a week follows from its number, so everybody has the same race in the same wind without asking a server.
 * game.week[n] = { t: best time in its race, p: best place, g: goals reached (one bit each), k: how far each goal is }.
 * game.badges[id] = when it was earned. Badges are never taken away, and some of them bring gear that no coins can buy (js/shop.js). */
(function () {
  'use strict';
  const MON = Date.UTC(2026, 0, 5), WEEK = 6048e5, KN = window.Phys.KN, clamp = window.Phys.clamp, GOAL = 40, ALL = 60;
  const now = () => Math.floor((Date.now() - MON) / WEEK), start = n => MON + n * WEEK, left = () => start(now() + 1) - Date.now();
  /** The same numbers for everybody. */
  const dice = seed => () => {
    seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const shuffled = (list, roll) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };

  /* ---------- the race ---------- */
  /** Every regatta has its turn before one comes back. All sail the ILCA 6, the class in the middle. New regattas join in the week they name (since), and the turns start afresh there: the weeks before keep the races they had. */
  function race(n = now()) {
    const all = window.RACES.filter(R => R.id !== 'club' && (R.since || 0) <= n), t0 = Math.max(...all.map(R => R.since || 0)),
      turn = Math.floor((n - t0) / all.length), R = shuffled(all, dice(911 + 37 * t0 + turn))[(((n - t0) % all.length) + all.length) % all.length],
      roll = dice(7001 + n);
    return {
      n, R,
      how: { level: 1, boats: 10, kn: clamp(Math.round(R.kn * (.8 + .5 * roll())), 7, 18), seed: Math.floor(roll() * 600), rig: '6', week: n, fixed: true }
    };
  }
  const key = n => 'week-' + n;

  /* ---------- the goals ---------- */
  /** Every goal has a name, how often it has to be done, and what counts: f says what happened (see note()). */
  const EASY = [
    { id: 'sail', of: 6000, text: () => tr`Sail 6 km`, show: v => `${window.num(Math.min(6, v / 1000), 1)} / 6 km` },
    { id: 'learn', of: 2, text: () => tr`Do two training levels with at least two stars`, hit: f => f.stars >= 2 },
    { id: 'three', of: 3, text: () => tr`Finish three races`, hit: f => f.fine },
    { id: 'gun', of: 2, text: () => tr`Cross the starting line within three seconds of the gun, twice`, hit: f => f.fine && f.late <= 3 },
  ];
  const HARD = [
    { id: 'clean', of: 2, text: () => tr`Finish two races without breaking a rule`, hit: f => f.fine && !f.fouls },
    { id: 'podium', of: 2, text: () => tr`Finish in the first three, twice, with at least seven boats`, hit: f => f.fine && f.boats >= 7 && f.place <= 3 },
    { id: 'strong', of: 1, text: () => tr`Win a race against strong rivals`, hit: f => f.fine && f.level === 2 && f.place === 1 },
    {
      id: 'first', of: 2, text: () => tr`Be in the first three at the first mark, twice, with at least seven boats`,
      hit: f => f.fine && f.boats >= 7 && f.mark <= 3
    },
    { id: 'blow', of: 1, text: () => tr`Finish a race in 15 knots or more without a capsize`, hit: f => f.fine && f.kn >= 15 && !f.swims },
    { id: 'cup', of: 1, text: () => tr`Finish a championship`, hit: f => f.cup },
  ];
  const OWN = { id: 'week', of: 1, text: () => tr`Finish the race of the week`, hit: f => f.fine && f.week };
  const goals = (n = now()) => { const roll = dice(31 + n * 17); return [OWN, shuffled(EASY, roll)[0], shuffled(HARD, roll)[0]]; };
  const mine = (g, n = now()) => (g.week ||= {})[n] ||= { t: 0, p: 0, g: 0, k: [0, 0, 0] };
  /** Something happened. f: { fine (a race properly finished), late, fouls, boats, place, level, mark, kn, swims, week, cup, stars }. Gives the goals that are reached by it. */
  function note(g, f) {
    const W = mine(g), done = [];
    goals().forEach((q, i) => {
      if (q.hit && q.hit(f)) W.k[i] = Math.min(q.of, W.k[i] + 1);
      if (W.k[i] >= q.of && !(W.g & 1 << i)) { W.g |= 1 << i; done.push(q); }
    });
    return done;
  }
  /** The distance counts wherever it is sailed. Asked for whenever the game is saved. */
  function along(g) {
    const n = now(), i = goals().findIndex(q => q.id === 'sail');
    if (i < 0) return [];
    const P = g.play, W = mine(g);
    if (!P.way || P.way[0] !== n) P.way = [n, g.trip.m - W.k[i]];
    W.k[i] = Math.max(W.k[i], Math.min(6000, Math.round(g.trip.m - P.way[1]))); return note(g, {});
  }
  const count = v => (v & 1) + (v >> 1 & 1) + (v >> 2 & 1), pays = W => count(W.g) * GOAL + (W.g === 7 ? ALL : 0);
  const earned = g => Object.values(g.week || {}).reduce((s, W) => s + pays(W), 0);

  /* ---------- badges ---------- */
  const won = L => !L.q && L.o[0] === 'You', fine = L => !L.q && L.o.includes('You');
  /** need: from what is kept anyway. of: how many are asked for, shown as progress. */
  const BADGES = [
    { id: 'win', name: tr`First win`, how: tr`Win a race.`, of: 1, need: g => g.log.filter(won).length },
    {
      id: 'gun', name: tr`On the gun`, how: tr`Cross the starting line within two seconds of the gun, in ten races.`, of: 10,
      need: g => g.log.filter(L => fine(L) && L.s <= 2).length
    },
    {
      id: 'clean', name: tr`Fair sailor`, how: tr`Finish ten races without breaking a rule.`, of: 10,
      need: g => g.log.filter(L => fine(L) && L.f === 0).length
    },
    {
      id: 'fleet', name: tr`Head of the fleet`, how: tr`Win a race with ten boats against medium or strong rivals.`, of: 1,
      need: g => g.log.filter(L => won(L) && L.o.length >= 10 && L.l !== 0).length
    },
    { id: 'strong', name: tr`Hard to beat`, how: tr`Win three races against strong rivals.`, of: 3, need: g => g.log.filter(L => won(L) && L.l === 2).length },
    {
      id: 'champion', name: tr`Champion#badge`, how: tr`Win a championship of five races against medium or strong rivals.`, of: 1,
      need: g => g.cups.filter(q => q.p === 1 && q.n >= 5 && q.l > 0).length
    },
    { id: 'blow', name: tr`Heavy weather`, how: tr`Win a race in 18 knots or more.`, of: 1, need: g => g.log.filter(L => won(L) && L.k >= 18).length },
    { id: 'calm', name: tr`Light touch`, how: tr`Win a race in eight knots or less.`, of: 1, need: g => g.log.filter(L => won(L) && L.k <= 8).length },
    {
      id: 'world', name: tr`Round the world`, how: tr`Finish a race at ${22} different regattas.`, of: 22,
      need: g => new Set(g.log.filter(fine).map(L => L.r)).size
    },
    {
      id: 'school', name: tr`Top of the class`, how: tr`Three stars in every training level.`, of: window.LEVELS ? window.LEVELS.length : 36,
      need: g => Object.values(g.stars).filter(n => n >= 3).length
    },
    {
      id: 'weeks', name: tr`Regular`, how: tr`Reach all three goals in four different weeks.`, of: 4,
      need: g => Object.values(g.week || {}).filter(W => W.g === 7).length
    },
  ];
  const got = (g, id) => !!(g.badges && Object.prototype.hasOwnProperty.call(g.badges, id));
  /** Hands out what has been earned. Gives the new ones. */
  function award(g) {
    const out = BADGES.filter(B => !got(g, B.id) && B.need(g) >= B.of);
    for (const B of out) (g.badges ||= {})[B.id] = Date.now();
    return out;
  }

  /* ---------- after a race ---------- */
  /** The race of the week keeps a table of its own. Gives true for a new best time. */
  function sailed(g, n, t, p) {
    const W = mine(g, n), better = !W.t || t < W.t;
    if (better) W.t = Math.round(t * 10) / 10;
    W.p = W.p ? Math.min(W.p, p) : p;
    return better;
  }

  /* ---------- kept ---------- */
  const whole = (v, most) => clamp(Math.round(+v) || 0, 0, most);
  function tidy(o) {
    const out = {}; for (const [n, W] of Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})) {
      if (!/^\d{1,5}$/.test(n) || !W || typeof W !== 'object') continue; const k = Array.isArray(W.k) ? W.k : [];
      const q = { t: clamp(Math.round(+W.t * 10) / 10 || 0, 0, 9999), p: whole(W.p, 10), g: whole(W.g, 7), k: [0, 1, 2].map(i => whole(k[i], 6000)) };
      if (q.t || q.g || q.k.some(Boolean)) out[n] = q;
    } return out;
  }
  function merge(a, b) {
    const out = tidy(a);
    for (const [n, W] of Object.entries(tidy(b))) {
      const q = out[n];
      out[n] = q
        ? {
          t: q.t && W.t ? Math.min(q.t, W.t) : q.t || W.t, p: q.p && W.p ? Math.min(q.p, W.p) : q.p || W.p, g: q.g | W.g,
          k: q.k.map((v, i) => Math.max(v, W.k[i]))
        }
        : W;
    }
    return out;
  }
  const tidyBadges = o => Object.fromEntries(BADGES.filter(B => o && typeof o === 'object' && +o[B.id] > 0).map(B => [B.id, +o[B.id]]));
  const mergeBadges = (a, b) => {
    const x = tidyBadges(a), y = tidyBadges(b), out = {};
    for (const B of BADGES) if (x[B.id] || y[B.id]) out[B.id] = Math.min(x[B.id] || Infinity, y[B.id] || Infinity);
    return out;
  };

  /* ---------- on the page of races ---------- */
  const span = n => {
    const f = t => new Date(t).toLocaleDateString(window.LANG?.tag, { day: 'numeric', month: 'long', timeZone: 'UTC' });
    return `${f(start(n))} – ${f(start(n + 1) - 1)}`;
  };
  const ends = () => { const h = left() / 36e5; return h < 24 ? tr`Ends in ${Math.max(1, Math.round(h))} h` : tr`Ends in ${Math.ceil(h / 24)} days`; };
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function card(g) {
    const n = now(), { R, how } = race(n), W = mine(g, n), T = goals(n),
      tick = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    return `<h3>${tr`This week`} <small>${ends()}</small></h3><div class="wk"><button class="reg" data-week="${n}"><canvas id="rc-week" aria-hidden="true"></canvas><span><b>${tr`Race of the week`}</b><small>${R.name}, ${R.place}</small><small>${tr`${how.kn} knots`}. ${tr`The same wind for everybody, in the ILCA 6`}</small>${W.t ? `<em>${tr`Your best ${mmss(W.t)}`}</em>` : ''}</span></button>
      <div class="goals"><b>${tr`Goals of the week`}</b><ul>${T.map((q, i) => { const done = W.g >> i & 1; return `<li${done ? ' class="on"' : ''}><i>${done ? tick : ''}</i><span>${q.text()}</span><small>${done ? tr`Done#goal` : q.show ? q.show(W.k[i]) : q.of > 1 ? `${W.k[i]} / ${q.of}` : ''}</small></li>`; }).join('')}</ul><p>${tr`Each goal is worth ${window.Shop.coins(GOAL)}, all three ${ALL} more.`}</p></div></div>`;
  }

  window.Week = {
    now, start, left, race, key, goals, note, along, earned, pays, count, BADGES, got, award, sailed, tidy, merge, tidyBadges, mergeBadges,
    span, ends, card, mine, GOAL, ALL
  };
})();
