// node tests/cup.js   Rivals and championships: levels, points, the race left out, ties, what is kept and what it pays.
globalThis.window = globalThis; window.Phys = require('../js/physics.js'); globalThis.matchMedia = () => ({ matches: true }); globalThis.document = {};
for (const f of ['i18n', 'words', 'targets', 'races']) require(`../js/${f}.js`);
window.LEVELS = [{ id: 'tack' }]; window.Care = require('../js/care.js');
for (const f of ['signals', 'fleet', 'season', 'week', 'online', 'shop']) require(`../js/${f}.js`);
const { Fleet, Season, Shop, Online } = window;
let bad = 0;
const ok = (what, v, ...x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', what, ...(v ? [] : x)); }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/* the others */
ok('nine rivals, each with a name, a number and a colour of its own', Fleet.BOATS.length === 9 && [0, 1, 3].every(k => new Set(Fleet.BOATS.map(b => b[k])).size === 9));
ok('every regatta says how many boats', window.RACES.every(R => R.id === 'club' || Fleet.SIZES.includes(R.boats)), window.RACES.filter(R => !Fleet.SIZES.includes(R.boats)).map(R => R.id));
{
  const sum = l => { let n = 0; for (let i = 0; i < 9; i++) n += Fleet.skill(i, l, .5).trim; return n; };
  ok('stronger rivals trim better', sum(0) < sum(1) && sum(1) < sum(2), sum(0), sum(1), sum(2));
}

/* points */
const names = ['You', 'Tern', 'Dunlin', 'Plover'], race = (...o) => Fleet.points(o, names, []), net = T => T.map(q => `${q.name} ${q.net}`).join(', ');
ok('a race gives its place as points', same(race('Tern', 'You', 'Plover', 'Dunlin'), { You: 2, Tern: 1, Dunlin: 4, Plover: 3 }));
ok('whoever does not finish gets one more than there are boats', Fleet.points(['Tern', 'Dunlin', 'Plover', 'You'], names, ['You']).You === 5);
{
  const T = Fleet.table([race('You', 'Tern', 'Dunlin', 'Plover'), race('Tern', 'You', 'Dunlin', 'Plover'), race('Tern', 'Dunlin', 'You', 'Plover')]);
  ok('up to three races every one counts', net(T) === 'Tern 4, You 6, Dunlin 8, Plover 12' && T.every(q => q.drop === -1), net(T));
}
{
  const T = Fleet.table([race('Tern', 'Dunlin', 'Plover', 'You'), race('You', 'Tern', 'Dunlin', 'Plover'), race('You', 'Tern', 'Dunlin', 'Plover'), race('You', 'Tern', 'Dunlin', 'Plover')]);
  ok('from four on the worst is left out', T[0].name === 'You' && T[0].net === 3 && T[0].drop === 0, net(T));
}
{
  const T = Fleet.table([race('You', 'Dunlin', 'Tern', 'Plover'), race('Dunlin', 'Plover', 'You', 'Tern'), race('Dunlin', 'Tern', 'You', 'Plover')]);
  ok('fewest points lead', net(T) === 'Dunlin 4, You 7, Tern 9, Plover 10', net(T));
}
ok('a tie goes to the better single places', Fleet.table([race('You', 'Tern', 'Dunlin', 'Plover'), race('Dunlin', 'Tern', 'You', 'Plover')]).findIndex(q => q.name === 'You') < Fleet.table([race('You', 'Tern', 'Dunlin', 'Plover'), race('Dunlin', 'Tern', 'You', 'Plover')]).findIndex(q => q.name === 'Tern'));
ok('and then to the better last race', Fleet.table([race('You', 'Tern', 'Dunlin', 'Plover'), race('Tern', 'You', 'Dunlin', 'Plover')])[0].name === 'Tern');

/* a whole championship */
const game = () => ({ log: [], stars: {}, gain: {}, have: {}, cups: [], play: { level: 2, boats: 7 }, met: 'old', wind: { mean: 5 }, me: { rig: { id: '6' } }, save() {} });
{
  const g = game(), C = Season.begin(g, 'garda', 5), rest = Fleet.BOATS.slice(0, 6).map(b => b[0]);
  ok('it knows the wind and the shifts of every race', C.kn.length === 5 && C.seed.length === 5 && C.kn.every(k => k >= 5 && k <= 22) && Season.next(C).kn === C.kn[0] && Season.next(C).boats === 7 && Season.next(C).level === 2, C);
  const sail = (p, x) => { const L = { r: 'garda', c: '6', d: g.log.length + 1, t: 400, k: 15, l: 2, o: [...rest.slice(0, p - 1), 'You', ...rest.slice(p - 1)], ...x }; g.log.push(L); return Season.add(g, C, L); };
  sail(1); sail(2); const kept = JSON.parse(JSON.stringify(g.play)); ok('it can be put away and taken out again', same(Season.tidyPlay(kept), kept), Season.tidyPlay(kept), kept);
  sail(7, { q: 1 }); ok('not over before the last race', g.cups.length === 0 && Season.word(C) && C.races[2].You === 8); sail(1); const before = Shop.earned(g), log = Shop.pays({ ...g.log[0] }), end = sail(1), q = g.cups[0];
  ok('the disqualification is the race left out, and the championship is won', end === 1 && q.p === 1 && q.s === 5 && q.n === 5 && q.b === 7 && !g.play.cup, end, q);
  ok('a win against strong rivals pays 225 more', Shop.earned(g) - before === log + 225 && Season.pays({ ...q, l: 1 }) === 150 && Season.pays({ ...q, l: 0, n: 3 }) === 45 && Season.pays({ ...q, p: 6 }) === 0, Shop.earned(g) - before, log);
  const m = Online.merge(g, g); ok('two devices with the same championship have it once', m.cups.length === 1 && same(m.cups, Season.tidy(g.cups)));
}
ok('damaged championships are left out', Season.tidy([null, 5, { r: 'nowhere', p: 1, n: 3, d: 1 }, { r: 'garda', p: 0, n: 3, d: 1 }, { r: 'garda', p: 1, n: 99, d: 1 }]).length === 0 && Season.tidy('x').length === 0 && same(Season.tidyPlay('x'), {}) && !Season.tidyPlay({ cup: { r: 'garda', n: 3, races: 'x' } }).cup);
console.log(bad ? `${bad} FAILED` : 'all ok'); process.exitCode = bad ? 1 : 0;
