/* The sailing destinations: where they are, what the wind does there, and what opens them.
 * A place opens by sailing (its need) or for coins, and stays open. Nothing is stored for the first way: the race log, the stars and the miles are counted again each time,
 * so two devices always agree. What was paid is kept with the other things that were bought (js/shop.js), as 'place-' and the name. Whoever has raced at a place before has it open.
 * Sources for the facts: eurilca.org (Europa Cup rounds), the pages of the clubs and regattas named, reports on sail-world.com and sailing.org. */
(function () {
  'use strict';
  /* from: where the usual wind comes from, in degrees. kn, gust, chop: as for a regatta (js/races.js). at: the middle of the water that is raced on. grow: small lakes are drawn that much larger under sail, so that a course fits.
     clear: how deep one sees into the water on the map, metres. ex: hills on the map, times higher. hue: the colour of deep water against that of the sea.
     light: a lighthouse. towers: tall buildings seen from the water, [longitude, latitude, metres across, how many, lowest, highest]. trees: what grows there (js/shores.js). bloom: trees in flower on the map, their colour and how many. roof: how many roofs are grey, not red. tint: the colour of the water seen from the boat, against that of the home waters. */
  const PLACES = [
    { id: 'senec', name: tr`Senec`, sub: 'Slnečné jazerá', land: tr`Slovakia`, code: 'SVK', lon: 17.424, lat: 48.2178, at: [17.4325, 48.2188], from: 315, kn: 9, gust: 1.2, chop: .5, level: 1, price: 0, grow: 1.5, hue: [2.5, 1.2, .95], trees: { leaf: 3, poplar: 1 }, clear: 4.5, ex: 2.2,
      about: tr`Two gravel pit lakes beside a small town, a short drive from Bratislava. The water stays flat, the shores are close and the wind shifts over the trees, so it is a good place to learn. Two clubs race here from March to October.`, water: tr`Flat lake, up to 12 m deep` },
    { id: 'slnava', name: tr`Piešťany`, sub: 'Sĺňava', land: tr`Slovakia`, code: 'SVK', lon: 17.8385, lat: 48.564, at: [17.8312, 48.5573], from: 340, kn: 11, gust: 1.1, chop: .65, level: 1, price: 0, grow: 1, hue: [5, 1.1, .7], trees: { leaf: 2, poplar: 1 }, tint: [4, 1.05, .72], clear: 2.4, ex: 1.8,
      about: tr`A shallow reservoir on the river Váh, next to the spa town. The valley leads the wind along the lake and the water stays easy. An island for birds lies in the middle, and Yacht Club Sĺňava has its regattas here from spring to autumn.`, water: tr`Shallow reservoir on the Váh` },
    { id: 'mara', name: tr`Liptovská Mara`, sub: tr`Liptov`, land: tr`Slovakia`, code: 'SVK', lon: 19.515, lat: 49.102, at: [19.514, 49.1035], from: 265, kn: 11, gust: 1.35, chop: .7, level: 2, price: 120, need: { k: 'races', n: 3 }, trees: { fir: 3, leaf: 1 }, clear: 16,
      about: tr`The largest reservoir in Slovakia by volume, between the Western Tatras and the Low Tatras. The wind follows the valley and drops off the hills in gusts. When the water is low the shore moves out by many metres.`, water: tr`Mountain reservoir, up to 43 m deep` },
    { id: 'torun', name: tr`Toruń canal`, sub: 'Port Drzewny', land: tr`Poland`, code: 'POL', lon: 18.525, lat: 53.011, at: [18.5013, 53.0154], from: 268, kn: 9, gust: 1.25, chop: .5, level: 2, price: 150, need: { k: 'stars', n: 12 }, grow: 1.6, hue: [5, .95, .62], trees: { leaf: 3, poplar: 1, pine: 1 }, tint: [4, 1, .66], clear: 3, ex: 2.4,
      about: tr`A long, narrow basin beside the Vistula, just down the river from the old town. It was dug as a harbour for timber rafts. The banks are close on both sides, so you tack often and every tack counts.`, water: tr`Narrow still water beside the river` },
    { id: 'balaton', name: tr`Lake Balaton`, sub: 'Balatonfüred', land: tr`Hungary`, code: 'HUN', lon: 17.9, lat: 46.93, at: [17.905, 46.935], from: 85, kn: 11, gust: 1, chop: 1, level: 2, price: 180, need: { k: 'miles', n: 5 }, hue: [7, 1.45, 1.05], trees: { leaf: 3, poplar: 1 }, tint: [6, 1.75, 1.2], clear: 3, ex: 2,
      about: tr`The largest lake in Central Europe, 77 km long and only about three metres deep on average. A shallow lake builds short, steep waves quickly. Balatonfüred on the north shore is where Hungarian sailing began.`, water: tr`Shallow, short steep waves` },
    { id: 'attersee', name: tr`Attersee`, sub: tr`Salzkammergut`, land: tr`Austria`, code: 'AUT', lon: 13.54, lat: 47.87, at: [13.548, 47.905], from: 40, kn: 11, gust: .8, chop: .75, level: 3, price: 250, need: { k: 'podium', n: 3 }, trees: { fir: 2, leaf: 2 }, tint: [.8, 1, 1.15], clear: 30,
      about: tr`The largest lake that lies wholly in Austria, clear and deep, with mountains at its south end. In fine weather the Rosenwind blows steadily down from the north-east.`, water: tr`Clear alpine lake, 169 m deep` },
    { id: 'portoroz', name: tr`Portorož`, sub: tr`Bay of Piran`, land: tr`Slovenia`, code: 'SLO', lon: 13.555, lat: 45.508, at: [13.545, 45.505], from: 310, kn: 11, gust: 1, chop: .9, level: 3, price: 250, need: { k: 'wins', n: 1 }, light: [13.5633, 45.5300], trees: { pine: 2, cypress: 1, leaf: 2 }, clear: 14, ex: 1.5,
      about: tr`The Adriatic in the lee of old Piran. On summer afternoons the maestral comes in from the sea, in winter and spring the bora can fall down from the land. Hundreds of children start their season here at Easter.`, water: tr`Warm sea, small waves` },
    { id: 'garda', name: tr`Lake Garda`, sub: 'Riva del Garda', land: tr`Italy`, code: 'ITA', lon: 10.86, lat: 45.85, at: [10.853, 45.869], from: 195, kn: 16, gust: .7, chop: .8, level: 4, price: 400, need: { k: 'wins', n: 3 }, trees: { cypress: 2, leaf: 2, pine: 1 }, tint: [.6, .82, 1.2], clear: 42,
      about: tr`The best known sailing lake in Europe. In the morning the Pelér blows from the north, after noon the Ora comes up from the south and is squeezed between the cliffs. You can almost set your watch by it.`, water: tr`Deep lake between cliffs, 346 m deep` },
    { id: 'nida', name: tr`Nida`, sub: tr`Curonian Lagoon`, land: tr`Lithuania`, code: 'LTU', lon: 21.03, lat: 55.3, at: [21.035, 55.299], from: 250, kn: 13, gust: 1.3, chop: .85, level: 3, price: 300, need: { k: 'races', n: 10 }, hue: [6, 1.05, .72], light: [20.9936, 55.3024], trees: { pine: 4, leaf: 1 }, tint: [4.5, 1.1, .8], clear: 2.4, ex: 3.2,
      about: tr`A fishing village on a strip of sand almost a hundred kilometres long. The Baltic breaks on one side, the shallow lagoon lies on the other, and the wind comes in shifts and gusts over dunes sixty metres high.`, water: tr`Shallow lagoon behind the dunes` },
    { id: 'kiel', name: tr`Kiel`, sub: 'Schilksee', land: tr`Germany`, code: 'GER', lon: 10.21, lat: 54.43, at: [10.215, 54.435], from: 275, kn: 14, gust: 1.2, chop: 1.15, level: 4, price: 400, need: { k: 'stars', n: 40 }, hue: [1.4, 1.1, 1], light: [10.1983, 54.4553], trees: { leaf: 1 }, roof: .4, clear: 9, ex: 2.6,
      about: tr`The Baltic at the mouth of Kiel Fjord. It was the Olympic sailing harbour in 1972, and Kieler Woche has been sailed here since 1882. Expect any wind and a real sea.`, water: tr`Baltic waves` },
    { id: 'hyeres', name: tr`Hyères`, sub: tr`Côte d'Azur`, land: tr`France`, code: 'FRA', lon: 6.18, lat: 43.055, at: [6.195, 43.065], from: 285, kn: 19, gust: 1.25, chop: 1.1, level: 5, price: 500, need: { k: 'at', id: 'garda' }, light: [6.2058, 42.9833], trees: { pine: 3, cypress: 1, palm: 1 }, tint: [.8, 1, 1.2], clear: 34,
      about: tr`A wide bay between the Giens peninsula and the golden islands. When the mistral blows it does so for days: hard gusts, a clear sky and steep waves.`, water: tr`Steep sea in the mistral` },
    { id: 'palma', name: tr`Palma de Mallorca`, sub: tr`Bay of Palma`, land: tr`Spain`, code: 'ESP', lon: 2.66, lat: 39.515, at: [2.672, 39.520], from: 225, kn: 13, gust: .9, chop: 1.1, level: 4, price: 450, need: { k: 'speed', n: 11 }, light: [2.6243, 39.5486], trees: { pine: 3, palm: 2 }, tint: [.8, 1.1, 1.25], clear: 30,
      about: tr`The first big Olympic classes regatta of the year brings the world's best to this bay each spring. On sunny days the Embat, a sea breeze, fills in after noon and keeps turning to the right.`, water: tr`Open bay, choppy after noon` },
    { id: 'miami', name: tr`Miami`, sub: tr`Biscayne Bay`, land: tr`United States`, code: 'USA', lon: -80.205, lat: 25.7, at: [-80.205, 25.703], from: 100, kn: 14, gust: .9, chop: .85, level: 4, price: 700, need: { k: 'wins', n: 6 }, hue: [2.6, 1.55, 1.12], light: [-80.1564, 25.6666], towers: [[-80.1915, 25.768, 1500, 64, 70, 265], [-80.132, 25.775, 900, 20, 50, 160]], trees: { palm: 3, leaf: 2 }, roof: .6, tint: [3.2, 2.3, 1.95], clear: 5, ex: 3,
      about: tr`Warm, shallow, turquoise water between the city and Key Biscayne. In winter, when northern harbours are frozen, the trade wind makes this one of the busiest dinghy bays in the world.`, water: tr`Shallow turquoise bay` },
    { id: 'enoshima', name: tr`Enoshima`, sub: tr`Sagami Bay`, land: tr`Japan`, code: 'JPN', lon: 139.49, lat: 35.285, at: [139.485, 35.283], from: 200, kn: 14, gust: 1.05, chop: 1.35, level: 5, price: 800, need: { k: 'podium', n: 10 }, light: [139.4785, 35.2997], trees: { pine: 2, leaf: 3 }, bloom: [12, 4.4, 14, .22], roof: .85, tint: [.8, .85, .95], clear: 60,
      about: tr`The Olympic sailing harbour of 1964 and 2020, on a small island in sight of Mount Fuji. Long swell from the Pacific rolls into the bay and bounces back off the harbour wall.`, water: tr`Pacific swell` },
    { id: 'sydney', name: tr`Sydney Harbour`, sub: 'Double Bay', land: tr`Australia`, code: 'AUS', lon: 151.255, lat: -33.85, at: [151.2504, -33.8589], from: 45, kn: 17, gust: 1.2, chop: .8, level: 5, price: 900, need: { k: 'wins', n: 9 }, grow: 1.3, light: [151.2805, -33.8335], towers: [[151.2090, -33.8650, 900, 60, 70, 235], [151.2075, -33.8385, 500, 16, 50, 140]], trees: { gum: 4, palm: 1 }, tint: [.9, 1.05, 1.1], clear: 14,
      about: tr`Racing between ferries, headlands and city towers. The north-easter builds through a summer afternoon and bends round every point. The opera house and the bridge are just round the corner.`, water: tr`Busy natural harbour` }
  ];
  const BY = Object.fromEntries(PLACES.map(p => [p.id, p])), own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k),
    at = L => L.o.indexOf('You'), races = id => window.RACES.filter(R => R.at === id),
    big = L => window.RACES.some(R => R.id === L.r && R.at);
  const LEVELS = [tr`Easy#place`, tr`Moderate#place`, tr`Demanding#place`, tr`Hard#place`, tr`Expert#place`];

  /** How far the player is with what a place asks for: { n, of, text, done }. */
  function goal(g, p) {
    const q = p.need;
    if (!q) return { n: 1, of: 1, text: '', done: true };
    const G = (g.log || []).filter(L => !L.q), best = k => new Set(G.filter(L => big(L) && at(L) >= 0 && at(L) <= k).map(L => L.r)).size;
    let n, of = q.n || 1, text;
    if (q.k === 'races') { n = G.length; text = tr`Finish ${of} races`; }
    else if (q.k === 'stars') { n = Object.values(g.stars || {}).reduce((a, b) => a + Math.min(3, +b || 0), 0); text = tr`Earn ${of} stars in training`; }
    else if (q.k === 'miles') { n = (g.trip?.m || 0) / 1852; text = tr`Sail ${of} nautical miles`; }
    else if (q.k === 'speed') { n = g.trip?.v || 0; text = tr`Reach ${of} knots of boat speed`; }
    else if (q.k === 'podium') { n = best(1); text = tr`Finish first or second at ${of} different regattas`; }
    else if (q.k === 'at') {
      n = G.some(L => races(q.id).some(R => R.id === L.r) && at(L) <= 1) ? 1 : 0;
      text = tr`Finish first or second at ${BY[q.id].name}`;
    }
    else { n = best(0); text = of === 1 ? tr`Win a regatta` : tr`Win ${of} different regattas`; }
    return { n: Math.min(n, of), of, text, done: n >= of, k: q.k };
  }
  const bought = (g, p) => own(g.have, 'place-' + p.id),
    been = (g, p) => races(p.id).some(R => (g.log || []).some(L => L.r === R.id && L.w === undefined)
      || Object.keys(g.bests || {}).some(k => k === R.id || k.startsWith(R.id + '/')));
  const open = (g, p) => !p.need || bought(g, p) || been(g, p) || goal(g, p).done;
  /** Pays for a place. */
  function buy(g, p) { if (open(g, p) || window.Shop.purse(g) < p.price) return false; g.have['place-' + p.id] = p.price; g.save(); return true; }
  /** Is a regatta open? Those at home always are. */
  const raceOpen = (g, R) => !R.at || open(g, BY[R.at]);
  /** What the player has done at a place: 0 nothing, 1 raced, 2 won. */
  const done = (g, p) => {
    const L = (g.log || []).filter(L => races(p.id).some(R => R.id === L.r));
    return L.some(q => !q.q && at(q) === 0) ? 2 : L.length ? 1 : 0;
  };
  window.Places = { ALL: PLACES, BY, LEVELS, goal, open, buy, raceOpen, races, done, bought };
})();
