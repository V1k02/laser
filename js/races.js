/* Regattas, their courses, the way round them, and the arrows, beacons and chart that show it.
   tough: how strong the entry is, 0 to 1. boats: how many start unless the player picks another number (js/fleet.js).
   flow: a current. kn: how many knots at most, to: where to, in degrees from straight up the course, + is clockwise, side: how much more of it on the right (+) or left, over deeper water. tide: it runs the other way just as often.
     Sources: at Enoshima about a knot from right to left looking upwind (Sailing Today, February 2022, on the medal race of the Finns), in Sydney Harbour the flood runs west and the ebb east (Jim Saltonstall's venue guide), at Oeiras the Tagus runs in and out along its channel, up to four knots at springs (noonsite.com).
   from: where the wind of this regatta comes from, in degrees, when it is not the usual wind of the place (js/places.js). since: the week it became a race of the week (js/week.js).
   Wind blows from the top (north, -z). Marks are left to port unless they form a gate. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, wrap, D } = P, hyp = Math.hypot;
  const PIN = [-38, 0], BOAT = [40, 0];
  const gate = (x, z, w = 13) => ({ gate: [[x - w, z], [x + w, z]] });
  /** Trapezoid: 1 upwind of the start, 2 across a reach, 3 straight downwind of 2, then a short reach to the finish. */
  const trapezoid = L => ({ 1: [0, -L], 2: [-130, 75 - L], 3: [-117, 45], '3g': gate(-130, 45), '4g': gate(0, -28), finish: [[-66, 28], [-66, 58]] });

  const RACES = [
    { id: 'club', area: tr`Home#area`, name: tr`Club race`, place: tr`Home waters`, kn: 0, gust: 1, chop: 1, hills: 1, light: true, about: tr`A single triangle in whatever wind you picked in the main menu. A good first race.`, water: tr`Depends on the wind`,
      marks: { 1: [0, -260], 2: [-140, -120], 3: [0, 48] }, order: ['1', '2', '3'], shape: tr`Triangle` },
    { id: 'kristal', tough: 0, boats: 7, at: 'senec', area: 'Senec, Slnečné jazerá', name: 'Krištáľový pohár', place: tr`Slnečné jazerá, Senec, Slovakia`, kn: 9, gust: 1.15, chop: .5, hills: .1, about: tr`The spring regatta of Yacht Club Slovan. A small lake, flat water and a short course twice round.`, water: tr`Flat lake`,
      marks: { 1: [0, -150], '2g': gate(0, -26) }, order: ['1', '2g', '1'], finish: [BOAT, PIN], shape: tr`Up and down, twice` },
    { id: 'slovan', tough: 0, boats: 7, at: 'senec', area: 'Senec, Slnečné jazerá', name: 'Pohár Slovana', place: tr`Slnečné jazerá, Senec, Slovakia`, kn: 8, gust: 1.5, chop: .5, hills: .1, wind: { kind: 'swing' }, about: tr`The autumn regatta of Yacht Club Slovan. Light wind that shifts a lot, so keep an eye on it on the beat.`, water: tr`Flat lake`,
      marks: { 1: [0, -125], 2: [-78, -46], 3: [0, 34] }, order: ['1', '2', '3', '1', '3'], shape: tr`Triangle, then up and down` },
    { id: 'mladez', tough: 0, boats: 7, at: 'senec', area: 'Senec, Slnečné jazerá', name: 'Pohár mládeže', place: tr`Slnečné jazerá, Senec, Slovakia`, kn: 10, gust: 1.2, chop: .5, hills: .1, about: tr`The youth cup that opens the season at Jachtársky klub Tatran in March. One lap of a small triangle, the shortest race here.`, water: tr`Flat lake`,
      marks: { 1: [0, -135], 2: [-84, -52], 3: [0, 36] }, order: ['1', '2', '3'], shape: tr`Small triangle` },
    { id: 'tatran', tough: .1, boats: 7, at: 'senec', area: 'Senec, Slnečné jazerá', name: 'Tatran cup', place: tr`Slnečné jazerá, Senec, Slovakia`, kn: 11, gust: 1.1, chop: .5, hills: .1, about: tr`The September regatta of Jachtársky klub Tatran. Two laps straight up and down through a gate, then a beat to the line: tacks and gate roundings decide it.`, water: tr`Flat lake`,
      marks: { 1: [0, -120], '2g': gate(0, 40) }, order: ['1', '2g', '1', '2g'], shape: tr`Up and down, twice, upwind finish` },
    { id: 'jesenna', tough: .1, boats: 7, at: 'senec', area: 'Senec, Slnečné jazerá', name: 'Jesenná regata', place: tr`Slnečné jazerá, Senec, Slovakia`, kn: 14, gust: 1.45, chop: .6, hills: .1, about: tr`The October regatta of Jachtársky klub Tatran, last of the season. Cold autumn wind that comes in hard gusts.`, water: tr`Flat lake, dark gusts`,
      marks: { 1: [0, -150], 2: [-92, -58], 3: [0, 36] }, order: ['1', '3', '1', '2', '3'], shape: tr`Up and down, then triangle` },
    { id: 'balnea', tough: .2, boats: 7, at: 'slnava', area: 'Piešťany, Sĺňava', name: 'Balnea Cup', place: tr`Yacht Club Sĺňava, Piešťany, Slovakia`, kn: 10, gust: 1, chop: .65, hills: .45, about: tr`The big regatta of Yacht Club Sĺňava at the turn of May and June, sailed on the reservoir beside the spa town. Outer trapezoid course.`, water: tr`Small reservoir waves`,
      marks: trapezoid(180), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'slnava', tough: .2, boats: 7, at: 'slnava', area: 'Piešťany, Sĺňava', name: 'Veľká cena Sĺňavy', place: tr`Yacht Club Sĺňava, Piešťany, Slovakia`, kn: 13, gust: 1.15, chop: .75, hills: .45, about: tr`The June grand prix of Sĺňava. More wind and a longer triangle with an extra lap up and down.`, water: tr`Small reservoir waves`,
      marks: { 1: [0, -195], 2: [-118, -82], 3: [0, 42] }, order: ['1', '2', '3', '1', '3'], shape: tr`Triangle, then up and down` },
    { id: 'memorial', tough: .2, boats: 7, at: 'slnava', area: 'Piešťany, Sĺňava', name: 'Orviský – Čulen memoriál', place: tr`Yacht Club Sĺňava, Piešťany, Slovakia`, kn: 8, gust: 1.25, chop: .6, hills: .45, about: tr`The September memorial regatta at Sĺňava. Light early autumn wind, so keep the boat moving. Inner trapezoid course.`, water: tr`Nearly flat`,
      marks: trapezoid(165), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'mara', tough: .2, boats: 7, at: 'mara', area: 'Liptovská Mara', name: 'Fiving Cup', place: tr`Yacht Club Limar, Liptovská Mara, Slovakia`, kn: 11, gust: 1.35, chop: .7, hills: 1.8, wind: { kind: 'swing' }, about: tr`A regatta in Ráztoky bay under the Tatras. The wind comes along the valley in gusts and never quite from the same side. A triangle with an extra lap up and down.`, water: tr`Small reservoir waves`,
      marks: { 1: [0, -185], 2: [-112, -76], 3: [0, 42] }, order: ['1', '2', '3', '1', '3'], shape: tr`Triangle, then up and down` },
    { id: 'attersee', tough: .5, boats: 10, at: 'attersee', area: tr`Inland waters`, name: 'EurILCA Europa Cup Austria', place: tr`Union Yacht Club Attersee, Austria`, kn: 11, gust: .8, chop: .75, hills: 1.5, wind: { kind: 'swing' }, about: tr`The Austrian round of the Europa Cup, in the steady Rosenwind the lake is known for. Outer trapezoid course.`, water: tr`Short lake chop`,
      marks: trapezoid(205), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'garda', tough: .6, boats: 10, at: 'garda', area: tr`Inland waters`, name: 'EurILCA Europa Cup Italy', place: tr`Riva del Garda, Italy`, kn: 16, gust: .7, chop: .8, hills: 2.3, wind: { kind: 'side', dir: 1 }, about: tr`The afternoon Ora blowing up the lake between the cliffs. Strong and steady, with the most wind under the western cliffs. Inner trapezoid course.`, water: tr`Lake waves`,
      marks: trapezoid(230), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'torun', tough: .3, boats: 7, at: 'torun', area: tr`Inland waters`, name: 'Puchar TKŻ', place: tr`Port Drzewny, Toruń, Poland`, kn: 9, gust: 1.25, chop: .5, hills: .1, wind: { kind: 'swing' }, about: tr`The cup of the Toruń sailing club is really held on a lake nearby. Here it comes to the old timber harbour by the Vistula: a long, narrow course between two banks, twice up and down.`, water: tr`Flat, sheltered water`,
      marks: { 1: [0, -170], '2g': gate(0, 38, 11) }, order: ['1', '2g', '1', '2g'], shape: tr`Up and down, twice, upwind finish` },
    { id: 'balaton', tough: .5, boats: 10, at: 'balaton', area: tr`Inland waters`, name: 'EurILCA Europa Cup Hungary', place: tr`Balatonfüred, Hungary`, kn: 11, gust: 1, chop: 1, hills: .5, about: tr`The September round of the Europa Cup, off one of the oldest yacht clubs in Hungary. The east wind has the whole lake to raise short, steep waves. Inner trapezoid course.`, water: tr`Short, steep lake waves`,
      marks: trapezoid(210), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'portoroz', tough: .3, boats: 10, at: 'portoroz', area: tr`Adriatic Sea`, name: 'Sailing Point Easter Regatta', place: tr`Portorož, Slovenia`, kn: 11, gust: 1, chop: .9, hills: .9, light: true, about: tr`Hundreds of young sailors open their season here at Easter, most of them in Optimists. A sea breeze in the bay below Piran and a full triangle with a lap up and down.`, water: tr`Small sea waves`,
      marks: { 1: [0, -200], 2: [-122, -84], 3: [0, 42] }, order: ['1', '3', '1', '2', '3'], shape: tr`Up and down, then triangle` },
    { id: 'nida', tough: .5, boats: 10, at: 'nida', area: tr`Baltic Sea`, name: 'EurILCA Europa Cup Lithuania', place: tr`Nida, Curonian Lagoon, Lithuania`, kn: 13, gust: 1.3, chop: .85, hills: .3, light: true, wind: { kind: 'turn' }, about: tr`The June round of the Europa Cup, sailed together with Nida Sailing Week. The wind comes over the dunes and likes to turn: in 2026 it went right round on the first day. Outer trapezoid course.`, water: tr`Short lagoon chop`,
      marks: trapezoid(215), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'kiel', tough: .8, boats: 10, at: 'kiel', area: tr`Baltic Sea`, name: 'Kieler Woche', place: tr`Kiel-Schilksee, Germany`, kn: 14, gust: 1.2, chop: 1.15, hills: .16, light: true, about: tr`Open Baltic water with changeable wind and a real sea running. Outer trapezoid course.`, water: tr`Baltic waves`,
      marks: trapezoid(250), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'hyeres', tough: 1, boats: 10, at: 'hyeres', area: tr`Mediterranean and Atlantic`, name: 'Semaine Olympique Française', place: tr`Hyères, France`, kn: 19, gust: 1.25, chop: 1.1, hills: .9, light: true, wind: { kind: 'turn' }, about: tr`Mistral. The hardest race here: big gusts and steep waves. Inner trapezoid course.`, water: tr`Steep sea`,
      marks: trapezoid(260), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'palma', tough: 1, boats: 10, at: 'palma', area: tr`Mediterranean and Atlantic`, name: 'Trofeo Princesa Sofía', place: tr`Bay of Palma, Mallorca, Spain`, kn: 13, gust: .9, chop: 1.1, hills: .5, light: true, wind: { kind: 'turn', dir: 1 }, about: tr`The spring meeting of the Olympic classes. The Embat fills in after noon and turns to the right as the island warms up, so the right side often pays. Outer trapezoid course.`, water: tr`Open bay, short chop`,
      marks: trapezoid(245), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'koper', since: 53, tough: .5, boats: 10, at: 'koper', area: tr`Adriatic Sea`, name: 'EurILCA Europa Cup Slovenia', place: tr`Koper, Slovenia`, kn: 16, gust: 1.4, chop: .7, hills: 1, light: true, from: 62, wind: { kind: 'swing' }, about: tr`The Slovenian round at the start of March, out of Marina Koper. In the game it is sailed in the bora, the cold north-easter that falls off the Karst in hard gusts while the water stays nearly flat. Vang and cunningham on before the start. Outer trapezoid course.`, water: tr`Flat water, dark gusts`,
      marks: trapezoid(235), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'pula', since: 53, tough: .5, boats: 10, at: 'pula', area: tr`Adriatic Sea`, name: 'EurILCA Europa Cup Croatia', place: tr`Medulin near Pula, Croatia`, kn: 14, gust: 1.15, chop: .9, hills: .4, light: true, wind: { kind: 'swing' }, about: tr`The October round, launched from the beach of a campsite in Medulin when the summer guests have gone. A north-easter off the land, small islands to one side and the open sea on the other. Inner trapezoid course.`, water: tr`Small sea waves`,
      marks: trapezoid(230), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'hvar', since: 53, tough: .6, boats: 10, at: 'hvar', area: tr`Adriatic Sea`, name: 'EurILCA Europa Cup Hvar', place: tr`Hvar, Croatia`, kn: 14, gust: 1.1, chop: 1, hills: 1.1, light: true, wind: { kind: 'side' }, about: tr`A round between Christmas and New Year that closed the season for many years. The jugo blows up the channel between Hvar and the Pakleni Islands, with more wind on one side than on the other. Outer trapezoid course.`, water: tr`Waves along the channel`,
      marks: trapezoid(225), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'neuchatel', since: 53, tough: .4, boats: 10, at: 'neuchatel', area: tr`Inland waters`, name: 'EurILCA Europa Cup Switzerland', place: tr`Neuchâtel, Switzerland`, kn: 12, gust: 1.1, chop: .9, hills: .9, wind: { kind: 'turn' }, about: tr`The Swiss round in May. A west wind with the whole lake behind it, and a sky you should watch: if the Joran comes down from the Jura, the wind turns. Inner trapezoid course.`, water: tr`Short lake chop`,
      marks: trapezoid(210), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'lugano', since: 53, tough: .4, boats: 10, at: 'lugano', area: tr`Inland waters`, name: 'EurILCA Europa Cup Lugano', place: tr`Lugano, Switzerland`, kn: 7, gust: 1.3, chop: .4, hills: 2.2, wind: { kind: 'swing' }, about: tr`An early spring round that has been sailed here several times. A light southerly that swings between the mountains. Sit still, keep the sail full and look for the next dark patch. Twice up and down, with a finish to windward.`, water: tr`Nearly flat`,
      marks: { 1: [0, -165], '2g': gate(0, 40) }, order: ['1', '2g', '1', '2g'], shape: tr`Up and down, twice, upwind finish` },
    { id: 'nechranice', since: 53, tough: .3, boats: 10, at: 'nechranice', area: tr`Inland waters`, name: 'EurILCA Europa Cup Czech Republic', place: tr`Yacht Club Nechranice, Czech Republic`, kn: 12, gust: 1.2, chop: .75, hills: .3, about: tr`The Czech round, in June in 2027, and in 2024 the national championship at the same time. The south-westerly comes over the fields in gusts and has the widest part of the reservoir to build a chop. Outer trapezoid course.`, water: tr`Small reservoir waves`,
      marks: trapezoid(200), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'warnemunde', since: 53, tough: .6, boats: 10, at: 'warnemunde', area: tr`Baltic Sea`, name: 'EurILCA Europa Cup Germany', place: tr`Warnemünde, Germany`, kn: 13, gust: 1, chop: 1.2, hills: .1, light: true, about: tr`The German round, part of Warnemünder Woche in July. Open water half a mile off the beach and a westerly with waves to match. Steer round them on the way up and ride them on the way down. Outer trapezoid course.`, water: tr`Baltic waves`,
      marks: trapezoid(250), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'dziwnow', since: 53, tough: .4, boats: 10, at: 'dziwnow', area: tr`Baltic Sea`, name: 'EurILCA Europa Cup Poland', place: tr`Dziwnów, Poland`, kn: 13, gust: 1, chop: 1.1, hills: .1, wind: { kind: 'side' }, about: tr`A summer round off a long Baltic beach, sailed here for several years. The westerly blows along the shore, and close to it there is less wind than further out. Inner trapezoid course.`, water: tr`Baltic waves`,
      marks: trapezoid(225), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'parnu', since: 53, tough: .5, boats: 10, at: 'parnu', area: tr`Baltic Sea`, name: 'EurILCA Europa Cup Estonia', place: tr`Pärnu, Estonia`, kn: 13, gust: 1.05, chop: 1, hills: .1, wind: { kind: 'turn', dir: 1 }, about: tr`New on the calendar for June 2027, when it hardly gets dark here. A sea breeze that turns to the right through the afternoon, so the right side often pays. Outer trapezoid course.`, water: tr`Short chop on a shallow bay`,
      marks: trapezoid(230), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'stockholm', since: 53, tough: .6, boats: 10, at: 'stockholm', area: tr`Baltic Sea`, name: 'EurILCA Europa Cup Sweden', place: tr`Saltsjöbaden, Stockholm, Sweden`, kn: 11, gust: 1.45, chop: .45, hills: .4, wind: { kind: 'swing' }, about: tr`The October round of 2027, sailed together with the Olympic Class Regatta of the Royal Swedish Yacht Club. Flat water, cold air and a wind that shifts all the time: tack on the headers. Inner trapezoid course.`, water: tr`Flat water, dark gusts`,
      marks: trapezoid(200), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'oeiras', since: 53, tough: .8, boats: 10, at: 'oeiras', area: tr`Mediterranean and Atlantic`, name: 'EurILCA Europa Cup Portugal', place: tr`Oeiras, Portugal`, kn: 16, gust: 1.2, chop: 1.25, hills: .5, light: true, flow: { kn: 1.1, to: -115, side: 0, tide: true }, about: tr`The season of 2027 opens here in January. A fresh wind off the land, a swell from the ocean and a tide that carries the whole fleet sideways. Aim above the mark, or below it, so that you end up at it. Outer trapezoid course.`, water: tr`Swell against the tide`,
      marks: trapezoid(240), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'portimao', since: 53, tough: .5, boats: 10, at: 'portimao', area: tr`Mediterranean and Atlantic`, name: 'EurILCA Europa Cup Portimão', place: tr`Portimão, Portugal`, kn: 12, gust: 1, chop: 1.2, hills: .4, light: true, about: tr`The round that opened the season in March 2026, below the cliffs of the Algarve. A moderate westerly and a long swell: on the run you can surf for a good part of the leg. Inner trapezoid course.`, water: tr`Atlantic swell`,
      marks: trapezoid(235), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'murcia', since: 53, tough: .5, boats: 10, at: 'murcia', area: tr`Mediterranean and Atlantic`, name: 'EurILCA Europa Cup Spain', place: tr`Los Alcázares, Murcia, Spain`, kn: 13, gust: .85, chop: .95, hills: .3, about: tr`The spring round on the Mar Menor, where the ILCA 4 youth championship of Europe was sailed in 2026 as well. A steady easterly and the short chop this lagoon is known for. Outer trapezoid course.`, water: tr`Short lagoon chop`,
      marks: trapezoid(230), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'arzachena', since: 53, tough: .6, boats: 10, at: 'arzachena', area: tr`Mediterranean and Atlantic`, name: 'EurILCA Europa Cup Sardinia', place: tr`Arzachena, Sardinia, Italy`, kn: 15, gust: 1.2, chop: .8, hills: .8, light: true, wind: { kind: 'side' }, about: tr`New on the calendar for the spring of 2027. The northerly funnels into the inlet between the hills, and one shore always has more of it than the other. Inner trapezoid course.`, water: tr`Small sea waves`,
      marks: trapezoid(225), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'malta', since: 53, tough: .7, boats: 10, at: 'malta', area: tr`Mediterranean and Atlantic`, name: 'EurILCA Europa Cup Malta', place: tr`Mellieħa Bay, Malta`, kn: 17, gust: 1.2, chop: 1.05, hills: .4, about: tr`The December round, a few days before Christmas. A fresh northerly with gusts, a swell that works its way into the bay, and a warm beach to come back to. Outer trapezoid course.`, water: tr`Short, steep waves`,
      marks: trapezoid(240), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'thessaloniki', since: 53, tough: .5, boats: 10, at: 'thessaloniki', area: tr`Aegean and Black Sea`, name: 'EurILCA Europa Cup Greece', place: tr`Kalamaria, Thessaloniki, Greece`, kn: 10, gust: 1.05, chop: .75, hills: .4, wind: { kind: 'turn' }, about: tr`The round of July 2026, sailed off Kalamaria just before the ILCA 6 youth championship of Europe. Light to moderate wind that is slow to settle, so look round before you pick a side. Inner trapezoid course.`, water: tr`Small sea waves`,
      marks: trapezoid(215), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'bodrum', since: 53, tough: .7, boats: 10, at: 'bodrum', area: tr`Aegean and Black Sea`, name: 'EurILCA Europa Cup Turkey', place: tr`Bodrum, Turkey`, kn: 15, gust: 1.4, chop: .65, hills: .8, light: true, wind: { kind: 'swing' }, about: tr`The round of September 2026, right below the castle. The northerly drops over the hills in puffs. Hike before they hit, ease the sheet, then pull it in again as the boat takes off. Outer trapezoid course.`, water: tr`Flat water, dark gusts`,
      marks: trapezoid(230), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'varna', since: 53, tough: .4, boats: 10, at: 'varna', area: tr`Aegean and Black Sea`, name: 'EurILCA Europa Cup Bulgaria', place: tr`Varna, Bulgaria`, kn: 12, gust: 1, chop: 1.05, hills: .4, light: true, about: tr`The Bulgarian round, in July in 2027. An easterly straight off the Black Sea, with waves that are a nuisance on the beat and a gift on the run. Inner trapezoid course.`, water: tr`Black Sea waves`,
      marks: trapezoid(230), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'constanta', since: 53, tough: .5, boats: 10, at: 'constanta', area: tr`Aegean and Black Sea`, name: 'EurILCA Europa Cup Romania', place: tr`Constanța, Romania`, kn: 13, gust: 1.05, chop: 1.2, hills: .2, light: true, about: tr`The Romanian round of May 2026, off the beaches north of the port. A north-easter and a short, steep sea. Keep the boat moving through it and do not pinch. Outer trapezoid course.`, water: tr`Black Sea waves`,
      marks: trapezoid(240), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'miami', tough: .8, boats: 10, at: 'miami', area: tr`Overseas`, name: 'Miami Sailing Week', place: tr`Biscayne Bay, Miami, United States`, kn: 14, gust: .9, chop: .85, hills: .06, light: true, flow: { kn: .45, to: -160, side: -.25, tide: true }, about: tr`March in warm water, out of Coconut Grove. The bay is so shallow that you see the bottom, and the easterly raises a short chop. The tide moves the water a little, too. Inner trapezoid course.`, water: tr`Warm, shallow chop`,
      marks: trapezoid(230), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` },
    { id: 'enoshima', tough: .8, boats: 10, at: 'enoshima', area: tr`Overseas`, name: 'Enoshima Olympic Week', place: tr`Enoshima, Sagami Bay, Japan`, kn: 14, gust: 1.05, chop: 1.35, hills: 1, light: true, flow: { kn: .9, to: -90, side: .25 }, wind: { kind: 'swing' }, about: tr`Raced since 1977 on the bay of two Olympic Games. The wind is fair, but the Pacific swell stops the boat if you steer badly. A current runs along the coast. Outer trapezoid course.`, water: tr`Pacific swell`,
      marks: trapezoid(255), order: ['1', '2', '3g', '2', '3'], shape: tr`Outer trapezoid (O2)` },
    { id: 'sydney', tough: .8, boats: 10, at: 'sydney', area: tr`Overseas`, name: 'NSW & ACT ILCA Championships', place: tr`Double Bay, Sydney Harbour, Australia`, kn: 17, gust: 1.2, chop: .8, hills: .6, light: true, flow: { kn: .7, to: -135, side: -.4, tide: true }, wind: { kind: 'side' }, about: tr`The state championships, held in November when the north-easter is strong. The headlands bend the wind and shelter one side of the harbour. The tide runs through the course, in or out. Inner trapezoid course.`, water: tr`Harbour chop and ferry waves`,
      marks: trapezoid(235), order: ['1', '4g', '1', '2', '3'], shape: tr`Inner trapezoid (I2)` }
  ];

  const mid = ([a, b]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], unit = (x, z) => { const d = hyp(x, z) || 1; return [x / d, z / d]; };
  /** Turns a race into legs. A line is crossed along n; a mark is rounded across the ray that points away from the course (o), in direction l. */
  function build(R) {
    const fin = R.finish || R.marks.finish || [PIN, BOAT],
      C = {
        id: R.id, race: R, pin: PIN, boat: BOAT, legs: [], floats: [], own: !!R.marks.finish,
        start: { k: 'line', a: PIN, b: BOAT, n: [0, -1], c: mid([PIN, BOAT]) }
      };
    const stops = R.order.map(id => {
      const m = R.marks[id];
      return m.gate ? { k: 'gate', id: id[0], a: m.gate[0], b: m.gate[1], c: mid(m.gate) } : { k: 'mark', id, c: m };
    });
    const d = [fin[1][0] - fin[0][0], fin[1][1] - fin[0][1]], n = unit(d[1], -d[0]); stops.push({ k: 'finish', a: fin[0], b: fin[1], n, c: mid(fin) });
    stops.forEach((s, i) => {
      if (s.k !== 'mark') return;
      const from = i ? stops[i - 1].c : C.start.c, to = stops[i + 1].c, i1 = unit(s.c[0] - from[0], s.c[1] - from[1]),
        i2 = unit(to[0] - s.c[0], to[1] - s.c[1]);
      s.o = unit(i1[0] - i2[0], i1[1] - i2[1]); s.l = [s.o[1], -s.o[0]];
    });
    C.legs = stops; const seen = new Set(), add = (p, id, small) => { const k = p.join(); if (!seen.has(k)) { seen.add(k); C.floats.push({ p, id, small }); } };
    seen.add(BOAT.join()); add(PIN, '', 1);
    for (const s of stops) {
      if (s.k === 'mark') add(s.c, s.id); else { add(s.a, s.k === 'gate' ? s.id : '', s.k !== 'gate'); add(s.b, s.k === 'gate' ? s.id : '', s.k !== 'gate'); }
    }
    return C;
  }
  const nameOf = s => s.k === 'finish' ? tr`Finish` : s.k === 'line' ? tr`Start line` : s.k === 'gate' ? tr`Gate ${s.id}` : tr`Mark ${s.id}`;
  const orderText = C => [tr`Start`, ...C.legs.map(s => s.k === 'finish' ? tr`Finish` : s.k === 'gate' ? tr`${s.id}s/${s.id}p` : s.id)].join(' – ');

  /** Did p0 → p1 go over the line a–b in direction n (1), against it (-1), or not at all (0)? */
  function crossed(L, x0, z0, x1, z1) {
    const s0 = (x0 - L.a[0]) * L.n[0] + (z0 - L.a[1]) * L.n[1], s1 = (x1 - L.a[0]) * L.n[0] + (z1 - L.a[1]) * L.n[1]; if (s0 <= 0 === s1 <= 0) return 0;
    const dx = L.b[0] - L.a[0], dz = L.b[1] - L.a[1], t = ((x1 - L.a[0]) * dx + (z1 - L.a[1]) * dz) / (dx * dx + dz * dz);
    return t > 0 && t < 1 ? (s1 > 0 ? 1 : -1) : 0;
  }
  /** Follows one boat round. o: { leg, ok, done, thru }. Returns what just happened: start, thru, back, wrong, leg, finish or ''. */
  /** How long the finish stays open after the first boat, in whole half minutes. A real championship gives 20 minutes for a race of about 50. */
  const window_ = first => Math.min(600, Math.max(120, Math.round(first * .6 / 30) * 30));
  function track(C, o, b, t) {
    const x0 = o.px ?? b.x, z0 = o.pz ?? b.z, x1 = b.x, z1 = b.z; o.px = x1; o.pz = z1; if (t < 0 || o.done) return '';
    if (!o.ok) { if (crossed(C.start, x0, z0, x1, z1) === 1) { o.ok = true; return 'start'; } return ''; }
    const s = C.legs[o.leg], next = () => { o.leg++; o.stage = 0; o.thru = 0; return 'leg'; };
    if (s.k === 'finish') { if (crossed(s, x0, z0, x1, z1) === 1) { o.done = t; return 'finish'; } return ''; }
    if (s.k === 'gate') {                                          // through from above, then back up outside either buoy
      const zz = s.c[1], inside = x1 > s.a[0] && x1 < s.b[0];
      if (z0 < zz && z1 >= zz && inside) { o.thru = 1; return 'thru'; }
      if (o.thru && z0 >= zz && z1 < zz) { if (inside) { o.thru = 0; return 'back'; } return next(); }
      return '';
    }
    const a = (x1 - s.c[0]) * s.o[0] + (z1 - s.c[1]) * s.o[1], l0 = (x0 - s.c[0]) * s.l[0] + (z0 - s.c[1]) * s.l[1],
      l1 = (x1 - s.c[0]) * s.l[0] + (z1 - s.c[1]) * s.l[1];
    if (a > 0 && a < 90) { if (l0 < 0 && l1 >= 0) return next(); if (l0 >= 0 && l1 < 0 && a < 14) return 'wrong'; }
    return '';
  }

  const CLOSE = 44 * D, WIDE = 48, OUT = Math.tan(48 * D);
  /** The points to steer for on one leg, from where the boat is now. */
  function points(s, x, z, thru) {
    if (s.k === 'line' || s.k === 'finish') {
      const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], len = hyp(dx, dz), pad = Math.min(.36, 11 / len),
        t = clamp(((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (len * len), pad, 1 - pad),
        at = d => [s.a[0] + dx * t + s.n[0] * d, s.a[1] + dz * t + s.n[1] * d];
      return (x - s.a[0]) * s.n[0] + (z - s.a[1]) * s.n[1] > 0 ? [at(-9), at(6)] : [at(6)];         // already past it: back first
    }
    if (s.k === 'gate') {
      const w = Math.abs(x - s.a[0]) < Math.abs(x - s.b[0]), m = w ? s.a : s.b, k = w ? -1 : 1, zz = m[1], off = (x - m[0]) * k,
        up = (x0, z0) => [x0 + k * (z0 - zz + 7) * OUT, zz - 7];
      if (thru)
        return off > 1.6 ? [up(x, z)] : [[m[0] + k * 4.5, zz + 6], up(m[0] + k * 4.5, zz + 6)];   // out past the buoy, then up on the tack that leads away
      const go = [clamp(x, s.a[0] + 7, s.b[0] - 7), zz + 2], turn = [[m[0] + k * 4.5, zz + 6], up(m[0] + k * 4.5, zz + 6)];
      return z > zz - 1 ? [[off > 0 ? m[0] + k * 7 : x, zz - 9], go, ...turn] : [go, ...turn];
    }
    const at = (o, l) => [s.c[0] + s.o[0] * o + s.l[0] * l, s.c[1] + s.o[1] * o + s.l[1] * l], a = (x - s.c[0]) * s.o[0] + (z - s.c[1]) * s.o[1],
      l = (x - s.c[0]) * s.l[0] + (z - s.c[1]) * s.l[1], turn = [at(clamp(a, 6, 9), .5), at(2, 8)];
    if (a > 1.8 && l < 0) return l < -30 ? [at(5, -10), ...turn] : turn;                       // past the mark on the right side: just turn
    if (a > -5 && l > -2) return [at(-7, l > 3 ? 3 : -4), at(5, -10), ...turn];               // wrong side: back round below it
    return [at(5, -10), ...turn];
  }
  /* In a current a boat gets to where she sails plus where the water carries her. T: the current, x and z in metres a second, and v, her speed close-hauled; null in still water. */
  const still = { x: 0, z: 0, v: 1 };
  /** The way over the ground of a boat that sails in direction a, for each second. */
  const over = (a, T) => [Math.sin(a) * T.v + T.x, -Math.cos(a) * T.v + T.z];
  /** What to steer at speed v to go over the ground in direction a: a little against the current. */
  const steer = (a, v, T) => T ? a - Math.asin(clamp((T.x * Math.cos(a) + T.z * Math.sin(a)) / v, -.9, .9)) : a;
  /** A way that can be sailed from p to q: straight, or tack by tack when q lies upwind. side: +1 heads right of the wind first. */
  function sail(p, q, up, side, out, wide = WIDE, mid = 0, T = null) {
    if (T) return set(p, q, up, side, out, wide, mid, T); let [x, z] = p; const ux = Math.sin(up), uz = -Math.cos(up);
    for (let n = 0; n < 9; n++) {
      const dx = q[0] - x, dz = q[1] - z, rel = wrap(Math.atan2(dx, -dz) - up); if (Math.abs(rel) >= CLOSE - .01 || hyp(dx, dz) < 1.5) break;
      /* a: how far on this tack to the layline. Turn earlier at the edge of the corridor */
      const fwd = dx * ux + dz * uz, lat = (dx * -uz + dz * ux) * side, a = (fwd / Math.cos(CLOSE) + lat / Math.sin(CLOSE)) / 2,
        go = Math.min(a, Math.max(0, (wide + mid * side + lat) / Math.sin(CLOSE)));
      if (go > (n ? .5 : 3)) { x += Math.sin(up + side * CLOSE) * go; z -= Math.cos(up + side * CLOSE) * go; out.push([x, z, 'tack']); } side = -side;
    }
    out.push([q[0], q[1]]); return side;
  }
  /** The same in a current. Both tacks are moved by the water, so the place to tack for the mark is another one than in still water. */
  function set(p, q, up, side, out, wide, mid, T) {
    let [x, z] = p;
    for (let n = 0; n < 9; n++) {
      const dx = q[0] - x, dz = q[1] - z, A = over(up + side * CLOSE, T), B = over(up - side * CLOSE, T), det = A[0] * B[1] - A[1] * B[0],
        a = (dx * B[1] - dz * B[0]) / det, b = (A[0] * dz - A[1] * dx) / det;      // a, b: seconds on this tack and on the other one
      if (hyp(dx, dz) < 1.5 || a < .05 || b < .05) break;
      const right = (A[0] * Math.cos(up) + A[1] * Math.sin(up)) * side, lat = (dx * Math.cos(up) + dz * Math.sin(up)) * side,
        go = Math.min(a, Math.max(0, wide + mid * side + lat) / Math.max(.1, right));
      if (go * hyp(...A) > (n ? .5 : 3)) { x += A[0] * go; z += A[1] * go; out.push([x, z, 'tack', up + side * CLOSE]); } side = -side;
    }
    out.push([q[0], q[1]]); return side;
  }
  /** At a windward mark that is left to port everybody with the right of way comes in on starboard tack. So a good sailor joins that line early, `join` metres before the mark, and not on port tack in front of the others. Null when that is behind her. */
  function approach(s, p, q, up, join, T) {
    const A = over(up - CLOSE, T || still), fwd = (q[0] - p[0]) * Math.sin(up) - (q[1] - p[1]) * Math.cos(up), a = Math.atan2(A[0], -A[1]);
    if (Math.abs(wrap(Math.atan2(s.l[0], -s.l[1]) - a)) > 75 * D && fwd < 60 || fwd < (join + 6) * Math.cos(CLOSE)) return null;
    return [q[0] - Math.sin(a) * join + 3 * Math.cos(up), q[1] + Math.cos(a) * join + 3 * Math.sin(up)];
  }
  /** The way from the boat to the next mark, round it, and a little on. o as in track(). wide, mid: the lane to keep to on a beat, in metres right of the mark. flip: tack first. T: the current. */
  function route(C, o, b, up, before, wide, mid = 0, flip = false, T = null) {
    const out = [[b.x, b.z]]; let side = (Math.sign(wrap(b.heading - up)) || 1) * (flip ? -1 : 1); if (o.done) return out;
    const legs = o.ok && !before ? C.legs.slice(o.leg, o.leg + 2) : [C.start, C.legs[0]];
    /* run: how far a boat moves sideways before she crosses the starting line, close-hauled on the tack she is on */
    legs.forEach((s, i) => {
      const p = out[out.length - 1], A = over(clamp(up + side * CLOSE, -1.2, 1.2), T || still),
        run = s.k === 'line' && p[1] > 0 ? A[0] / Math.max(.2, -A[1]) * (p[1] + 6) : 0, pts = points(s, p[0] + run, p[1], !i && o.thru);
      if (!i && o.join && s.k === 'mark') { const j = approach(s, p, pts[0], up, o.join, T); if (j) pts.unshift(j); }
      (i ? pts.slice(0, 1) : pts).forEach(q => {
        const a = out[out.length - 1];
        if (i) side = Math.sign(a[0] - (out[out.length - 2] || a)[0]) || side;
        side = sail(a, q, up, side, out, wide, mid, T);
      });
    });
    return out;
  }
  /** The whole course as one sailable line, for the preview. */
  function whole(C) {
    const out = [[8, 14]]; let side = 1;
    for (const s of [C.start, ...C.legs]) {
      const p = out[out.length - 1];
      points(s, p[0], p[1], 0).forEach(q => { side = sail(out[out.length - 1], q, 0, side, out); });
      if (s.k === 'gate') side = out[out.length - 1][0] < s.c[0] ? -1 : 1;
    }
    return out;
  }
  const away = (s, x, z) => {
    if (s.k === 'mark') return hyp(x - s.c[0], z - s.c[1]);
    if (s.k === 'gate') return hyp(x - clamp(x, s.a[0], s.b[0]), z - s.c[1]);
    const dx = s.b[0] - s.a[0], dz = s.b[1] - s.a[1], t = clamp(((x - s.a[0]) * dx + (z - s.a[1]) * dz) / (dx * dx + dz * dz), 0, 1);
    return hyp(x - s.a[0] - dx * t, z - s.a[1] - dz * t);
  };
  /** Point d metres along a line of points, with its direction. */
  function along(pts, d) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], n = hyp(b[0] - a[0], b[1] - a[1]);
      if (d <= n && n > 0) { const t = d / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], -(b[1] - a[1])), i]; }
      d -= n;
    }
    return null;
  }
  const lengthOf = pts => pts.reduce((s, p, i) => i ? s + hyp(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0, 0);

  /* ---------- the course from above: cards, preview and the chart in the race ---------- */
  function drawCourse(g, w, h, C, v = {}) {
    const pts = C.path || (C.path = whole(C)), big = v.big, pad = big ? 34 : 11; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of [...pts, ...C.floats.map(f => f.p), C.boat]) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    }
    if (v.route) z1 = Math.max(z1, 62);
    const s = Math.min((w - pad * 2) / (x1 - x0), (h - pad * 2) / (z1 - z0)), X = x => w / 2 + (x - (x0 + x1) / 2) * s,
      Z = z => h / 2 + (z - (z0 + z1) / 2) * s;
    if (v.under) v.under(X, Z, s, (x0 + x1) / 2, (z0 + z1) / 2);
    g.lineJoin = g.lineCap = 'round';
    const line = (p, col, wd, dash = []) => {
      g.strokeStyle = col; g.lineWidth = wd; g.setLineDash(dash); g.beginPath();
      p.forEach((q, i) => i ? g.lineTo(X(q[0]), Z(q[1])) : g.moveTo(X(q[0]), Z(q[1]))); g.stroke(); g.setLineDash([]);
    };
    line(pts, v.route ? 'rgba(255,255,255,.5)' : '#fff', big ? 3 : v.route ? 1.5 : 2);
    if (big) {
      const n = lengthOf(pts); g.fillStyle = '#fff';
      for (let d = 26 / s; d < n; d += 62 / s) { const a = along(pts, d); if (a) arrow(g, X(a[0]), Z(a[1]), a[2], 7); }
    }
    if (v.route) line(v.route, '#ff5a24', 3, [6, 5]);
    const now = v.leg, L = C.legs, tgt = now === undefined ? null : now < 0 ? C.start : L[now];
    line([C.pin, C.boat], tgt === C.start ? '#ff5a24' : '#102d38', big ? 4 : 2.5);
    if (C.own) { const f = L[L.length - 1]; line([f.a, f.b], tgt === f ? '#ff5a24' : '#102d38', big ? 4 : 2.5, tgt === f ? [] : [4, 4]); }
    const r = big ? 12 : v.num ? 7.5 : 4.5, on = f => tgt && (tgt.k === 'mark' ? tgt.c === f.p : tgt.k === 'gate' && (tgt.a === f.p || tgt.b === f.p));
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const f of C.floats) {
      const hot = on(f), R = f.small ? r * .42 : f.id && C.legs.some(q => q.k === 'gate' && (q.a === f.p || q.b === f.p)) ? r * .8 : r;
      g.fillStyle = hot ? '#ff5a24' : f.small ? '#102d38' : '#a8431f'; g.beginPath();
      g.arc(X(f.p[0]), Z(f.p[1]), hot ? R * 1.25 : R, 0, 7); g.fill();
      if (hot) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
      if (f.id && (big || v.num)) { g.fillStyle = '#fff'; g.font = `700 ${big ? 15 : 11}px Barlow, sans-serif`; g.fillText(f.id, X(f.p[0]), Z(f.p[1]) + .5); }
    }
    g.fillStyle = '#102d38'; const bx = X(C.boat[0]), bz = Z(C.boat[1]), k = big ? 6 : 3.4; g.fillRect(bx - k * .6, bz - k, k * 1.2, k * 2);
    if (big) {
      g.font = '600 15px Barlow, sans-serif'; g.fillStyle = '#102d38';
      const name = C.own ? tr`Start` : tr`Start and finish`, fits = bx + 18 + g.measureText(name).width < w;
      g.textAlign = fits ? 'left' : 'right'; g.fillText(name, fits ? bx + 12 : w - 8, fits ? bz : bz - 17);
      if (C.own) { const f = L[L.length - 1]; g.textAlign = 'center'; g.fillText(tr`Finish`, X(f.c[0]), Z(f.b[1]) + 15); }
      g.textAlign = 'left'; g.save(); g.translate(20, 14); g.beginPath(); g.moveTo(0, 28); g.lineTo(-8, 14); g.lineTo(8, 14);
      g.fill(); g.fillRect(-1.5, 0, 3, 15); g.restore(); g.fillText(tr`Wind`, 36, 27);
    }
    return { X, Z, s, pts };
  }
  function arrow(g, x, y, a, k) {
    g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -k); g.lineTo(k * .8, k * .6);
    g.lineTo(-k * .8, k * .6); g.fill(); g.restore();
  }

  /* ---------- on the water: arrows to follow, a lit line to cross, a beacon over the next mark ---------- */
  class Guide {
    constructor(scene) {
      const T = window.THREE,
        flat = (c, o) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, side: T.DoubleSide, fog: false });
      this.scene = scene; this.g = new T.Group(); scene.add(this.g);
      const sh = new T.Shape([[0, 2.1], [1.2, -.1], [1.2, -1.9], [0, .3], [-1.2, -1.9], [-1.2, -.1]].map(p => new T.Vector2(...p))),
        geo = new T.ShapeGeometry(sh).rotateX(-Math.PI / 2);
      this.arrows = new T.InstancedMesh(geo, Object.assign(flat(0xffb11f, 1), { polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -400 }), 22);
      this.dots = new T.InstancedMesh(new T.SphereGeometry(.26, 12, 8), new T.MeshBasicMaterial({ color: 0xffffff, fog: false }), 24);
      this.beams = [0, 1].map(() => {
        const m = new T.Mesh(new T.CylinderGeometry(1, 1, 26, 18, 1, true).translate(0, 13, 0), flat(0xff6a2a, .42));
        return m;
      });
      this.tag = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthTest: false, sizeAttenuation: false, fog: false }));
      this.tag.renderOrder = 9; this.tags = {};
      for (const m of [this.arrows, this.dots]) m.frustumCulled = false;
      this.arrows.renderOrder = 3; this.g.add(this.arrows, this.dots, ...this.beams, this.tag);
      this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.p = new T.Vector3(); this.k = new T.Vector3();
      this.e = new T.Euler(0, 0, 0, 'YXZ'); this.g.visible = false;
    }
    label(text) {
      if (this.tags[text]) return this.tags[text];
      const T = window.THREE, c = document.createElement('canvas'), g = c.getContext('2d'), wide = text.length > 1;
      c.width = wide ? 256 : 128; c.height = 128;
      g.fillStyle = '#ff5a24'; g.strokeStyle = '#fff'; g.lineWidth = 8; g.beginPath();
      g.roundRect(8, 8, c.width - 16, 112, 56); g.fill(); g.stroke(); g.fillStyle = '#fff';
      g.font = `700 ${wide ? 62 : 80}px "Barlow Semi Condensed", "Arial Narrow", sans-serif`; g.textAlign = 'center';
      g.textBaseline = 'middle'; g.fillText(text, c.width / 2, 68);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return this.tags[text] = [t, c.width / c.height];
    }
    /** s: what to make for. way: route() or null. */
    update(s, way, sea, time, green, tall, d = 0) {
      this.g.visible = !!s; if (!s) return; const T = window.THREE, { m, q, p, k, e } = this; let n = 0;
      if (way) {
        const run = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : time * 2.4 % 7;
        for (let d = 6 + run; n < 22 && d < 160; d += 7) {
          const a = along(way, d);
          if (!a) break;
          const y = sea.height(a[0], a[1]), dx = sea.height(a[0] + 1, a[1]) - sea.height(a[0] - 1, a[1]), size = Math.min(1, (d - 5) / 3) * (1 + d / 90);
          q.setFromEuler(e.set(0, -a[2], 0)); const f = Math.sin(a[2]) * dx * .5; q.setFromEuler(e.set(f, -a[2], 0));
          m.compose(p.set(a[0], y + .30 + d * .004, a[1]), q, k.set(size, size, size)); this.arrows.setMatrixAt(n++, m);
        }
      }
      this.arrows.count = n; this.arrows.instanceMatrix.needsUpdate = true; n = 0;
      if (s.a) {
        const len = hyp(s.b[0] - s.a[0], s.b[1] - s.a[1]), N = Math.min(24, Math.round(len / 3.4)); q.identity();
        for (let i = 1; i < N; i++) {
          const t = i / N, x = s.a[0] + (s.b[0] - s.a[0]) * t, z = s.a[1] + (s.b[1] - s.a[1]) * t;
          m.compose(p.set(x, sea.height(x, z) + .1, z), q, k.set(1, 1, 1)); this.dots.setMatrixAt(n++, m);
        }
        this.dots.material.color.set(s.k === 'line' ? green ? 0x35d07f : 0xff4326 : s.k === 'finish' ? 0x35d07f : 0xff8a3a);
      }
      this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true;
      const at = s.a ? [s.a, s.b] : [s.c];
      this.beams.forEach((b, i) => {
        b.visible = !!at[i];
        if (at[i]) { const f = clamp(d / 220, .1, .8); b.position.set(at[i][0], 1.8, at[i][1]); b.scale.set(f, 1, f); }
      });
      const [tex, r] = this.label(s.k === 'line' ? tr`Start` : s.k === 'finish' ? tr`Finish` : s.id), z = tall ? .075 : .062;
      if (this.tag.material.map !== tex) { this.tag.material.map = tex; this.tag.material.needsUpdate = true; }
      this.tag.scale.set(z * r, z, 1); this.tag.position.set(s.c[0], (s.a ? 2.4 : 2.8) + Math.min(7, d * .06), s.c[1]);
    }
  }

  const COURSES = Object.fromEntries(RACES.map(R => [R.id, build(R)]));
  Object.assign(window, {
    RACES, COURSES, COURSE: COURSES.club,
    Course: { track, window: window_, route, points, whole, along, steer, over, away, crossed, drawCourse, nameOf, orderText, lengthOf, Guide, arrow }
  });
})();
