/* What ties single races together: championships.
 * game.play is what the player chose last ({ level, boats, start }: see js/fleet.js) and the championship under way ({ cup }), kept in this browser.
 * game.cups are the finished championships, kept like the results. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), KN = window.Phys.KN, clamp = window.Phys.clamp;
  const PAYS = [150, 100, 70, 40, 20];                              // coins for the first five of a championship of five races
  /** The wind of each race, against what is usual there. */
  const WINDS = [1, .8, 1.2, .9, 1.1];
  const nth = n => [tr`1st`, tr`2nd`, tr`3rd`, tr`4th`, tr`5th`, tr`6th`, tr`7th`, tr`8th`, tr`9th`, tr`10th`][n - 1];
  const raceOf = id => window.RACES.find(R => R.id === id), esc = t => window.Room.esc(t);

  /** How strong and how many the others are: what the player picked, or what suits the regatta. A newcomer meets easy ones. */
  function fleet(g, V) {
    const P = g.play || {}, level = P.level ?? (g.met === 'new' ? 0 : 1), boats = P.boats ?? V.boats ?? 4;
    return { level: clamp(level, 0, 2), boats: window.Fleet.SIZES.includes(boats) ? boats : 4, start: window.Signals.LENGTHS.includes(P.start) ? P.start : 40 };
  }

  /* ---------- a championship ---------- */
  const cupOf = (g, id) => g.play && g.play.cup && (!id || g.play.cup.r === id) ? g.play.cup : null;
  function begin(g, id, n) {
    const V = raceOf(id), F = fleet(g, V), kn = V.kn || Math.round(g.wind.mean * KN), turn = Math.floor(Math.random() * WINDS.length);
    g.play.cup = {
      r: id, n, ...F, rig: g.me.rig.id, races: [],
      kn: Array.from({ length: n }, (_, i) => clamp(Math.round(kn * (i ? WINDS[(i + turn) % WINDS.length] : 1)), 5, 22)),
      seed: Array.from({ length: n }, () => Math.round(Math.random() * 600)),
    };
    g.save(true); return g.play.cup;
  }
  const names = C => ['You', ...window.Fleet.BOATS.slice(0, C.boats - 1).map(b => b[0])];
  /** What the next race is sailed with, for startRace. */
  const next = C => ({ level: C.level, boats: C.boats, start: C.start, kn: C.kn[C.races.length], seed: C.seed[C.races.length], cup: C });
  /** A race of it is over: L is its line in the logbook. The last one closes the championship. */
  function add(g, C, L) {
    C.races.push(window.Fleet.points(L.o, names(C), L.q ? ['You'] : [])); if (C.races.length < C.n) return null;
    const T = window.Fleet.table(C.races), p = T.findIndex(q => q.name === 'You') + 1, had = window.Shop.earned(g);
    g.cups.push({ r: C.r, c: C.rig, d: Date.now(), n: C.n, b: C.boats, l: C.level, p, s: T[p - 1].net }); C.over = true;
    C.coins = window.Shop.earned(g) - had;
    if (g.play.cup === C) delete g.play.cup;
    return p;
  }
  /** Coins of a finished championship. Shorter ones and easy rivals pay less, strong ones more. */
  const pays = q => Math.round((PAYS[q.p - 1] || 0) * (q.n / 5) * window.Shop.HARD[q.l ?? 1] / 5) * 5;
  const stand = C => { const T = window.Fleet.table(C.races); return [T.findIndex(q => q.name === 'You') + 1, T]; };
  /** One line about where the player is in it. */
  function word(C) {
    const [p, T] = stand(C); if (!p) return tr`Race 1 of ${C.n}`; const n = T[p - 1].net;
    return C.over
      ? tr`Championship: ${nth(p)} of ${C.boats}, ${n} points`
      : tr`Championship: ${nth(p)} with ${n} points after ${C.races.length} of ${C.n} races`;
  }
  /** The table on the result card. */
  function sheet(C) {
    const [, T] = stand(C), head = Array.from({ length: C.n }, (_, i) => `<th>${i + 1}</th>`).join('');
    return `<table class="cup"><thead><tr><th></th><th>${tr`Boat#column`}</th>${head}<th>${tr`Points`}</th></tr></thead><tbody>${T.map((q, i) => `<tr${q.name === 'You' ? ' class="me"' : ''}><td>${i + 1}</td><td>${q.name === 'You' ? tr`You` : esc(q.name)}</td>${Array.from({ length: C.n }, (_, k) => `<td>${q.p[k] === undefined ? '' : k === q.drop ? `<s>${q.p[k]}</s>` : q.p[k]}</td>`).join('')}<td><b>${q.net}</b></td></tr>`).join('')}</tbody></table>${C.n >= window.Fleet.DROP ? `<p class="cupn">${tr`The fewest points win. After ${window.Fleet.DROP} races the worst one is crossed out.`}</p>` : `<p class="cupn">${tr`The fewest points win.`}</p>`}`;
  }

  /* ---------- the choice before a race ---------- */
  const seg = (k, name, opts, now) => `<div class="seg" role="radiogroup" aria-label="${name}"><span>${name}</span><div>${opts.map(([v, n]) => `<button role="radio" data-k="${k}" data-v="${v}" aria-checked="${v === now}">${n}</button>`).join('')}</div></div>`;
  let many = 1, ghost = 0;                                          // races to sail: one, or a championship. ghost: against the player's own best race
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  /** What the race in the preview is sailed with: the next one of a championship, the race of the week, the one the ghost sailed, or a new one. */
  function plan(g, V, week) {
    const C = !week && cupOf(g, V.id); if (C) return next(C); if (week) return week.how;
    const q = ghost && window.Ghost.get(g.bestKey(V.id));
    if (q) return { level: q.l, boats: q.b, start: fleet(g, V).start, kn: q.kn, seed: q.seed, ghost: 1, plain: !q.v, fixed: true };
    return { ...fleet(g, V), kn: V.kn || Math.round(g.wind.mean * KN), seed: g.seedOf(V) };
  }
  /** Draws it for regatta V. When a championship is under way here, it says where the player is in it instead. */
  function choice(g, V, week) {
    const C = !week && cupOf(g, V.id), F = C || fleet(g, V), L = window.Fleet.LEVELS, other = cupOf(g),
      q = window.Ghost.get(week ? window.Week.key(week.n) : g.bestKey(V.id), !!week),
      crew = H => tr`${H.boats} boats, rivals: ${L[H.level].name.toLowerCase()}`;
    const pale = `<div class="seg" role="radiogroup" aria-label="${tr`Ghost of your best race`}"><span>${tr`Ghost of your best race`}</span><div>${[[0, tr`Off`], [1, tr`On`]].map(([v, n]) => `<button role="radio" data-k="ghost" data-v="${v}" aria-checked="${v === ghost}">${n}</button>`).join('')}</div></div>`;
    if (week) {
      $('bfleet').innerHTML = `<p><b>${tr`Race of the week`}, ${window.Week.span(week.n)}</b></p><p>${tr`Everybody sails it in the same wind, in the ILCA 6 and with the same rivals. Try as often as you like: your best time counts.`} ${crew(week.how)}. ${q ? tr`Your boat from your best try, ${mmss(q.t)}, sails along as a ghost.` : ''}</p>`;
      $('bgo').textContent = tr`Start race`;
      return;
    }
    if (!C && q && ghost && many === 1) {
      $('bfleet').innerHTML = `${pale}<p>${tr`The race of ${new Date(q.d).toLocaleDateString(window.LANG?.now === 'sk' ? 'sk-SK' : 'en-GB')} once more, with the same wind and the same rivals. The half see-through boat is you: ${mmss(q.t)}.`} ${crew({ level: q.l, boats: q.b })}.</p>`;
      $('bgo').textContent = tr`Start race`;
      return;
    }
    $('bfleet').innerHTML = C ? `<p><b>${word(C)}</b></p>${C.races.length ? sheet(C) : ''}<p>${crew(C)}</p><button data-quit="1">${tr`Give up this championship`}</button>`
      : (q && many === 1 ? pale : '') + seg('level', tr`Rivals`, L.map(q => [q.id, q.name]), F.level) + seg('boats', tr`Boats#count`, window.Fleet.SIZES.map(n => [n, n]), F.boats) + seg('start', tr`Start#sequence`, [[40, tr`Short#start`], [180, tr`${3} min`], [300, tr`${5} min`]], F.start) + seg('many', tr`Races#series`, window.Fleet.SERIES.map(n => [n, n]), many)
        + (F.start > 40
          ? `<p>${tr`The launch gives the signals as in a real race: the class flag goes up, then flag P, which comes down a minute before the start. The horn sounds each time.`}</p>`
          : '')
        + (many > 1
          ? `<p>${many >= window.Fleet.DROP ? tr`A championship: the places of all races are added up, and the fewest points win. The worst race does not count.` : tr`A championship: the places of all races are added up, and the fewest points win.`} ${tr`You can stop after any race and go on another day.`}${other ? ` ${tr`It replaces the one you started at ${raceOf(other.r).name}.`}` : ''}</p>`
          : '');
    $('bgo').textContent = C ? tr`Start race ${C.races.length + 1} of ${C.n}` : many > 1 ? tr`Start championship` : tr`Start race`;
  }
  function pick(g, V, b) {
    if (b.dataset.quit) {
      if (b.dataset.sure) {
        delete g.play.cup; many = 1; g.save(true); g.openBrief(V.id);
      } else { b.dataset.sure = 1; b.textContent = tr`Really? The races sailed stay in your results`; }
      return;
    }
    const k = b.dataset.k, v = +b.dataset.v;
    if (k === 'ghost') { ghost = v; g.openBrief(V.id); $('bfleet').querySelector(`[data-k="ghost"][data-v="${v}"]`)?.focus({ preventScroll: true }); return; }
    if (k === 'many') many = v; else g.play[k] = v;
    g.save(true); choice(g, V); Object.assign(g.pick.how, fleet(g, V));
    $('bfleet').querySelector(`[data-k="${k}"][data-v="${v}"]`)?.focus({ preventScroll: true });
    if (k === 'boats') g.muster(window.Places?.BY[V.at], v - 1);
  }
  /** Start pressed: what startRace needs to know. */
  function go(g, V, how) {
    if (how.week !== undefined) return how;
    const C = cupOf(g, V.id) || (many > 1 ? begin(g, V.id, many) : null); many = 1; ghost = 0;
    return C ? next(C) : how;
  }
  /** The button at the top of the list of races. */
  function resume(g) {
    const C = cupOf(g), el = $('cupgo'); el.hidden = !C;
    if (C) { el.textContent = tr`Go on with the championship: ${raceOf(C.r).name}, race ${C.races.length + 1} of ${C.n}`; el.dataset.race = C.r; }
  }

  /** Only what belongs there, from the storage or from an account. */
  function tidy(list) {
    return (Array.isArray(list) ? list : []).filter(q => q && raceOf(q.r) && q.p > 0 && q.p <= 10 && [3, 5].includes(q.n) && q.d > 0).map(q => ({
      r: q.r, c: ['4', '6', '7'].includes(q.c) ? q.c : '6', d: +q.d, n: q.n, b: +q.b || 4, l: clamp(+q.l || 0, 0, 2), p: q.p, s: +q.s || 0
    })).sort((a, b) => a.d - b.d).slice(-200);
  }
  function tidyPlay(p) {
    const o = p && typeof p === 'object' && !Array.isArray(p) ? p : {}, out = {};
    if ([0, 1, 2].includes(o.level)) out.level = o.level;
    if (window.Fleet.SIZES.includes(o.boats)) out.boats = o.boats;
    if (window.Signals.LENGTHS.includes(o.start)) out.start = o.start;
    const C = o.cup;
    if (C && raceOf(C.r) && Array.isArray(C.races) && Array.isArray(C.kn) && Array.isArray(C.seed) && C.races.length < C.n && C.kn.length === C.n
      && window.Fleet.SIZES.includes(C.boats))
      out.cup = C;
    if (Array.isArray(o.way) && o.way.length === 2 && o.way.every(Number.isFinite)) out.way = o.way;
    return out;
  }
  window.Season = { fleet, plan, begin, next, add, pays, stand, word, sheet, choice, pick, go, resume, tidy, tidyPlay, nth, PAYS };
})();
