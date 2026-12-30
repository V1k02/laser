/* The other boats of a race: who they are, how well they sail at each level, and where each waits for the start.
 * Also championships: several races at one regatta, low points, the worst race left out (Racing Rules of Sailing, Appendix A). */
(function () {
  'use strict';
  const { clamp, lerp, D } = window.Phys;

  /** Name, sail number, colour of the hull stripe (once more for the charts), colour of the vest. */
  const BOATS = [
    ['Tern', '207311', 0x1b5fa8, '#1b5fa8', 0xd9a514],
    ['Dunlin', '199428', 0x2c7a46, '#2c7a46', 0xd8dcda],
    ['Plover', '212087', 0x6b2f7a, '#6b2f7a', 0x2f7f8e],
    ['Curlew', '205740', 0xd08a1b, '#d08a1b', 0x24506b],
    ['Avocet', '218032', 0x30363a, '#30363a', 0xc9b037],
    ['Petrel', '203915', 0x0f8f8a, '#0f8f8a', 0xd8dcda],
    ['Gannet', '216604', 0xc2427e, '#c2427e', 0x24506b],
    ['Skua', '198273', 0x7a4a21, '#7a4a21', 0xd9a514],
    ['Puffin', '214450', 0x4f9bd1, '#4f9bd1', 0xd0552a],
  ];
  /** Where on the starting line each of them wants to cross it, and how far below it they wait, in metres. The player starts at 3, behind them. */
  const SLOTS = [[-14, 24], [17, 33], [29, 27], [-25, 31], [9, 41], [-33, 23], [35, 40], [-19, 45], [23, 48]];

  /** How well the first and the last of a full fleet sail. late: seconds they cross after the gun, trim: how far they pull the lines, hike: how hard they hike, keen: how well they read the wind, wander: degrees they steer beside the best course, join: how early they join the line of boats coming to the windward mark, old: how neglected the boat is (1: about nine percent slower). */
  const LEVELS = [
    {
      id: 0, name: tr`Easy#rivals`, best: { late: 4, trim: .7, hike: .75, keen: .2, wander: 10, join: 20, old: .4 },
      last: { late: 9, trim: .4, hike: .6, keen: 0, wander: 14, join: 14, old: .85 }
    },
    {
      id: 1, name: tr`Medium#rivals`, best: { late: .5, trim: 1, hike: 1, keen: 1, wander: 0, join: 42, old: 0 },
      last: { late: 4.5, trim: .7, hike: .8, keen: .1, wander: 6, join: 26, old: .2 }
    },
    {
      id: 2, name: tr`Strong#rivals`, best: { late: .2, trim: 1, hike: 1, keen: 1, wander: 0, join: 42, old: 0 },
      last: { late: 1.4, trim: .97, hike: 1, keen: .75, wander: 0, join: 34, old: 0 }
    },
  ];
  /** Three boats of the medium level sailed here from the start, and still do, exactly as they were. */
  const OLD = [
    { late: .5, trim: 1, hike: 1, keen: 1, wander: 0, join: 42 }, { late: 1.3, trim: .94, hike: .97, keen: .55, wander: 0, join: 34 },
    { late: 2.1, trim: .88, hike: .92, keen: .2, wander: 0, join: 28 }
  ];
  /** Their order in the fleet, best first, is not the order they are called up in. */
  const RANK = [0, 2, 5, 1, 3, 7, 4, 8, 6];
  /** How boat i sails. level: 0 to 2. tough: how strong the entry of this regatta is, 0 to 1. */
  function skill(i, level = 1, tough = 0) {
    const L = LEVELS[level], up = LEVELS[Math.min(2, level + 1)], u = RANK[i] / 8, out = {};
    for (const k in L.best) {
      const at = q => lerp(q.best[k], q.last[k], u), own = level === 1 && i < 3 ? OLD[i][k] || 0 : at(L);
      out[k] = lerp(own, at(up), .5 * clamp(tough, 0, 1));
    }
    return out;
  }
  /** What an old boat costs, in the terms of js/care.js. */
  const worn = old => old > .02 ? { skin: .42 * old, cd: .0046 * old, stall: .22 * old, slope: .04 * old, reach: 0, haul: 1 - .38 * old } : null;
  /** Steering beside the best course: slow swings that differ from boat to boat. */
  const swing = (i, t) => (Math.sin(t * .37 + i * 2.1) + .6 * Math.sin(t * .83 + i * 4.7)) / 1.6 * D;

  /* ---------- championships ---------- */
  /** Points of one race: the place, and one more than there are boats for whoever did not finish it properly (rule A5.2). o: names in the order they finished. */
  const points = (o, names, out) => Object.fromEntries(names.map(n => [n, o.includes(n) && !out.includes(n) ? o.indexOf(n) + 1 : names.length + 1]));
  /** From this many races on the worst one does not count. */
  const DROP = 4;
  /** The table after some races: rows { name, p: points of each race, drop: number of the race left out or -1, net }, best first.
   *  Ties go to whoever has the better single results, best first, and then to the better last race (rule A8). */
  function table(races) {
    if (!races.length) return [];
    return Object.keys(races[0]).map(name => {
      const p = races.map(q => q[name]), worst = Math.max(...p), drop = p.length >= DROP ? p.indexOf(worst) : -1;
      return { name, p, drop, net: p.reduce((a, b) => a + b, 0) - (drop < 0 ? 0 : worst) };
    }).sort((a, b) => {
      if (a.net !== b.net) return a.net - b.net;
      const best = q => q.p.filter((v, i) => i !== q.drop).sort((x, y) => x - y), A = best(a), B = best(b);
      for (let i = 0; i < A.length; i++) if (A[i] !== B[i]) return A[i] - B[i];
      for (let i = a.p.length - 1; i >= 0; i--) if (a.p[i] !== b.p[i]) return a.p[i] - b.p[i];
      return 0;
    });
  }

  window.Fleet = { BOATS, SLOTS, LEVELS, SIZES: [4, 7, 10], SERIES: [1, 3, 5], DROP, skill, worn, swing, points, table };
})();
