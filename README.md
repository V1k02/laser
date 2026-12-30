# Catspaw

A single-handed dinghy sailing simulator in the browser, built with Three.js and Blender. An original game; the boat follows the proportions and rigging of an ILCA, with the ILCA 4 (4.7), 6 (Radial) or 7 (Standard) sail.

**Play:** https://v1k02.github.io/laser/

## The first visit

The game asks once whether you have sailed before. A newcomer goes straight to the first lesson with the sail set for them, and the main menu then offers the next lesson until the first twelve are done. Everybody else gets every rope in hand. Settings change it at any time.

## Controls

| Control | Keys |
|---|---|
| Steer | Left / Right or A / D |
| Mainsheet, or the rope you clicked | W / S or Up / Down |
| Back to the mainsheet | Space |
| Vang | R / F |
| Cunningham | T / G |
| Outhaul | Y / H |
| Hike right out while held | Shift |
| Move further out or in | E / Q |
| Daggerboard | B / N |
| Roll the boat, or push the boom out in irons (hold) | X |
| Next view, or chase, helm, sail and overhead view | C, or 1 to 4 |
| Pause, right a capsize | P, Space |

Every key can be changed in Settings, under Keys. `js/keys.js` holds the list, and every text that names a key asks it. In helm view the camera follows the mouse.

The buttons under the speed bring up each line: drag its handle down for more, up for less. You can also press the ropes and the daggerboard on the boat itself.

Race opens a list of regattas modelled on real events, grouped by water: Slnečné jazerá in Senec, Sĺňava in Piešťany, Liptovská Mara, the inland waters of Europe, the Adriatic, the Baltic, the Mediterranean and the Atlantic, the Aegean and the Black Sea, and overseas. Nineteen of them are modelled on the hosts of the EurILCA Europa Cup, from Koper and Pula to Pärnu and Bodrum. Each has its own wind, water, shore and course. Those at places that are still locked say what opens them and lead to the map. The names and clubs are real; the wind strengths are estimates, and the courses are standard shapes at a much shorter length, not the ones the clubs set. Picking one shows the course map before the start. While racing, a map, an arrow with the next mark and its distance, arrows on the water and a beacon show where to go; the arrows on the water are off at first and can be turned on in Settings, under Screen.

A race closes some time after the first boat is home: 60 % of her time, at least two minutes and at most ten. Whoever is still out then did not finish (DNF). Leaving a race that has started asks first and is noted as retired (RET). Neither earns coins.

Profile is a page in the manner of a sailing association website from about 2003: a sailor's card with a photo of your boat, every finished race, a ranking against the rivals, best times and training stars. The boat class is chosen there: all three share the hull, and only the sail (4.70, 5.76 or 7.06 m²) and the lower mast change. The ILCA 6 is the default. Its sail has blue corners and the ILCA 4 orange ones, as on the real sails; the ILCA 7 is all white. Rivals sail the same class as you, and best times are kept per class. Country letters and sail number entered there appear on the sail. It is stored in the browser, and in the player's account if they have one.

**Your sailor.** On the sailor's card or in Settings, Screen, you choose who sails your boat: a woman or a man, one of three faces each, six skin tones, six hair colours, and hair short or tied back. The boat in the club, in the shop and on the water shows it, and so do the others in an online race. The rivals are all kinds of people too.

With an account (email and password, on Firebase) progress follows the player to other devices, and Profile shows the other players and a ranking of clubs. The list of players reads the best fifty and the few next to you; a place further down is counted by the server. A player's best place at a regatta gives 10, 7, 5 or 3 points, and the best 21 regattas count, without the club race; a club has the points of its best five sailors, among the 300 best players. Races are sailed and scored in the player's own browser, so the server can only refuse impossible results, not prove that a race was really sailed.

Settings can hand the sheet, vang, cunningham, outhaul and hiking to the boat; moving one yourself takes it back. It has five sections: Sailing (automatic trim, coach tips, steering), Graphics (quality, sharpness, shadows, reflections), Controls (size, style, side and solidity), Keys (on a computer) and Screen (what is shown). Reset applies to the open section only.

Customise the layout (Settings, Screen) opens an editor over the sailing screen. Every piece can be dragged, made bigger or smaller (a slider, its corner, or two fingers) and hidden; the trim buttons move together or one by one. Edges catch when they come level with the margins or with another piece. Undo and Reset take changes back. A screen held upright and one held sideways have a layout each. The menu and the button that rights the boat can be moved, not hidden.

On a phone or tablet the mainsheet stays out for one thumb while the other steers, on a dial drawn straight on the water. The red grip follows the thumb, gently in the middle and fully at the ends, and springs back when let go; then the sailor holds the course. The little boat below shows what the rudder does. The ring outside turns with the bow and shows the no-go zone, the wind and, in a race, the next mark (orange). With "Steer with the tiller" in Settings the grip is the end of the tiller itself, and the boat turns the other way.

To tack, hold the turn until the bow passes through the wind; to gybe, until the boom comes across. Then let go, and the boat settles on the new side by itself.

Let go just past dead downwind, with the boom still on the old side, and you sail by the lee: with the boom right out and the vang loose the boat is 4 to 12 % faster than on a dead run, best at some 15° past. When the leech shakes you have gone too far, and a few degrees later the boom swings across.

## The map

On the chart table in the clubhouse lies a map of the world in relief, with a red pin in every place that is open and a white one in those that are not. Using it takes the camera down to the table and into the map, which is then a small world of its own: real heights, coasts, islands and sea depths, moving water, clouds with shadows and tiny sails. It is also under Map in both main menus and in the list of races.

Close by, a place comes to life. Woods and towns grow up from the land where they really stand, with the trees of that country, and a day passes in two minutes: golden evening, sunset, a night with lit windows, paper lanterns and the beam of the lighthouse, then mist on the water at dawn. Balloons drift over the lakes, dolphins jump at sea, gulls circle, and the sun or the moon lays its path on the water. A locked place sleeps in its morning mist. When it opens, the mist lifts, a whole day rushes past, and rockets go up over the lamps; places where you have won have them every night. With reduced motion switched on in the system it stays one calm evening.

Drag to move, use the wheel or two fingers to zoom, and twist two fingers or drag with the right button to turn. The arrow keys, + and - work too, and Esc goes back. The panel at the side can be put away with its arrow, or pulled down on a phone, and a button with the name of the place brings it back. Close to a place, the button at the top left leads to all destinations; further out it leaves the map. Where markers would lie on top of each other they join into one with a number, and choosing it flies closer until they part. Choosing one of the 34 places flies there, down to a detailed model of the water that is sailed on, and opens its card: country, description, difficulty, usual wind, water, regattas, and what opens it. From there you go to a regatta, or sail freely in light, usual or strong wind.

| Place | Opens by | or for |
|---|---|---|
| Senec, Piešťany | open from the start | |
| Nechranice | 6 training stars | 120 coins |
| Liptovská Mara | 3 finished races | 120 |
| Toruń canal | 12 training stars | 150 |
| Lake Lugano | 18 training stars | 180 |
| Lake Balaton | 5 nautical miles sailed | 180 |
| Koper | 5 finished races | 200 |
| Lake Neuchâtel | 7 finished races | 200 |
| Pula | first or second at 2 regattas | 240 |
| Mar Menor | 10 nautical miles sailed | 240 |
| Attersee | first or second at 3 regattas | 250 |
| Portorož | a win at a regatta | 250 |
| Thessaloniki | 24 training stars | 260 |
| Dziwnów | 15 nautical miles sailed | 260 |
| Varna | 14 finished races | 280 |
| Nida | 10 finished races | 300 |
| Stockholm | first or second at 4 regattas | 300 |
| Pärnu | 20 nautical miles sailed | 300 |
| Constanța | first or second at Varna | 320 |
| Portimão | 18 finished races | 340 |
| Hvar | first or second at Pula | 350 |
| Warnemünde | first or second at 5 regattas | 350 |
| Lake Garda | wins at 3 regattas | 400 |
| Kiel | 40 training stars | 400 |
| Arzachena | wins at 4 regattas | 420 |
| Bodrum | 10 knots of boat speed | 420 |
| Mellieħa Bay | wins at 5 regattas | 450 |
| Palma de Mallorca | 11 knots of boat speed | 450 |
| Hyères | first or second at Lake Garda | 500 |
| Oeiras | first or second at Portimão | 550 |
| Miami | wins at 6 regattas | 700 |
| Enoshima | first or second at 10 regattas | 800 |
| Sydney Harbour | wins at 9 regattas | 900 |

Anyone who has raced at a place before keeps it open. Rooms for online races can pick any regatta.

At a place you sail between its real shores: the land around the boat is made from the same heights and pictures, everything stands where it does in reality, and the course is laid so that the usual wind of the place comes from the top. The two smallest waters, Senec and the Toruń canal, are drawn about one and a half times larger so that a course fits in. Trees, houses and the towers of Miami and Sydney are placed by the picture, not by survey. The shore can be reached, and the boat then touches ground gently. Without a connection the usual coast is there instead.

## Rivals and championships

Before a race you choose how strong the others are (easy, medium or strong), how many boats start (4, 7 or 10) and whether it is a single race or a championship of three or five. A newcomer meets easy rivals; every regatta suggests a fleet, and the big ones send stronger sailors. Easy rivals start late, steer less exactly, read the wind badly and sail old boats; strong ones do hardly anything wrong. All of them sail with the same physics as you, and keep the same rules.

A championship is scored as in the racing rules: the place is the number of points, whoever does not finish a race properly gets one more than there are boats, the fewest points win, and from four races on everybody's worst one is crossed out. Every race has its own wind. You can stop after any race and go on another day. Finished championships are listed in the results.

## The start of a race

The launch gives the signals of a real race (rules 26 and 29.1), and the flags are also next to the clock on the screen. The preview of a race offers three lengths:

| Start | Class flag up | Flag P up | Flag P down | Gun, class flag down |
| --- | --- | --- | --- | --- |
| Short | already up | – | – | after 40 s |
| 3 min | 3 min, one sound | 2 min, one sound | 1 min, one long sound | one sound |
| 5 min | 5 min, one sound | 4 min, one sound | 1 min, one long sound | one sound |

If somebody is over the line too early, flag X goes up with one sound until they are all back, for four minutes at most. The class flag is white for the ILCA 7, green for the ILCA 6 and yellow for the ILCA 4, with the number in place of the class badge. During a long wait the rivals sail up and down behind the line and come back to their places in time. The wind at the gun is the same whatever the length of the wait, so best times and the ghost can be compared. The race of the week, championship races already under way and online races keep the start they have.

## Sound and the device

Sound is made in the browser, there are no sound files: wind and water, ropes, blocks and cleat, the boom, the sail, waves on the hull, the horn and the watch, gulls, halyards on the masts of the club. Settings, **Sound** has one volume for everything and one for each of the four parts. A new player is asked on the first card; a page may only make sound after a tap or a key, so a later visit starts with the first touch.

Settings, **Screen** sets the size of the texts (normal, large, largest) and strong contrast; until something is chosen there, both follow what the device is set to. In `index.html` every text size is multiplied by `--tx`, headings by `--th`.

Settings, **Screen** has the comforts of the device: the screen stays on while sailing, the phone vibrates in a gust, when boats touch, at the gun and in a capsize (not on an iPhone, which does not allow it), and the game can fill the screen (not on an iPhone either; add it to the home screen instead).

The game opens without a connection after the first visit. Training, free sailing and races against the computer work; online races and the register need a connection. With a connection the newest version is always used.

## The ghost, the race of the week and badges

Your best race on each course is kept in the browser. Switch on "Ghost of your best race" before a race and it is sailed again beside you, half see-through, in the same wind and against the same rivals. At every mark you hear how many seconds you are ahead or behind. The ghost touches nobody and takes nobody's wind.

Every Monday a new race of the week starts: the same regatta, wind and rivals for everybody, in the ILCA 6 and with a boat in good order. You may try as often as you like, and the best time counts. The club page lists everyone who is logged in. Beside it stand three goals for the week, each worth 40 coins and all three 60 more.

Badges show what you can do on the water, from the first win to races at 22 different regattas. They cannot be bought. Five of them bring something that has no price in the shop, such as the gold cap of a champion.

## Penalties, wind and the replay

An umpire watches every race. It knows the rules when boats meet (10 to 13), the limits on the boat with right of way (14 to 17), room at marks and at the start (18, 19), calling for room to tack (20), boats that start too early or are doing their turns (21), capsized boats (22), and pumping, rocking and sculling (42). Breaking one of them costs two penalty turns and touching a mark costs one; a turn is a tack and a gybe, both turning the same way. A boat that finishes with turns still to do is disqualified, unless it does them within 45 seconds and crosses the line again. Settings can switch the penalties off, except online, where every player's game judges that player's own boat.

Everybody waits below the line and sheets in so as to cross it just after the gun. The panel says when to go, and when to slow down because the wind would bring you there too soon.

Every race also has a wind to read. It swings back and forth, keeps turning one way, or is stronger on one side of the course. The preview gives the forecast, and with the coach on, the arrows and hints follow it. In about a third of the races it also builds or fades by up to a quarter, the waves follow, and the lines have to be set again. Free sailing has a wind that comes and goes about the strength you picked.

At four places the water moves as well: an ocean current along the coast at Enoshima, and the tide at Sydney, Miami and Oeiras, which runs one way in one race and the other way in the next. It carries every boat alike. The buoys lean and leave a tail, small arrows drift over the chart, and a line under the wind says how strong it is and where it goes, seen from your boat. The suggested course, the turning points for a mark and the place to wait before the start allow for it. A best time from before that is still raced in the conditions it was sailed in.

After the finish, Replay shows every track on a map, with your own coloured by where it gained or lost on the boat you compare with, the gap to the leader over time, and the moments that decided it. The gap is counted in seconds to go; on a beat it is measured on lines square to the wind of that moment, so the parts add up to the difference between the finishing times.

## Online races

Races, Race online. There are two ways in.

- **With a code.** One player makes a room and sends the others its code or link. That player picks the regatta, the wind and the class, starts the race, and can let anyone in or take somebody out.
- **Quick start.** It goes into an open room, or opens one. The race there starts by itself soon after the second boat has come, and every quarter of an hour another regatta is on. The meeting time is every full hour: shortly before it the start waits for the hour. While you wait you can go sailing.

Up to six boats race in the same wind and waves, all on clean boats of the club. There is no pause, and online races give no ranking points.

The browsers connect to each other with [PeerJS](https://peerjs.com). Its free public server only introduces them; the race itself goes directly between the players, through the browser that leads the room. People in a room could find out each other's internet address.

- A connection that breaks does not end the race. The boat sails on, the seat stays free for a minute, and the browser finds the room again by itself, also after the page was loaded again.
- When the player who leads the room leaves or drops out, the next in the list takes over in the middle of the race, and the code stays the same.
- To use your own PeerJS server, set `window.PEER_SERVER = { host, port, path }` in `js/firebase-config.js`, or several in `window.PEER_SERVERS`, which are tried one after the other (`{}` is the public one).
- If none of them answers, players with an account find each other through Firestore (`js/post.js`). This needs the rules for `meet` in `firestore.rules`.

## Training

Forty-three levels, from finding the wind and leaving a beach to roll tacks, riding waves and sailing by the lee. Each one explains a skill, shows it being sailed, then hands you the boat and scores your attempt. The demonstrations are not recordings: a virtual player sails them through the same controls and physics as you. Long straight stretches play up to three times as fast, marked with two arrows on the small map; turns never do.

Four groups are sailed among other boats. Right of way covers the Racing Rules of Sailing 2025-2028: port and starboard (10), windward and leeward (11), clear astern (12), tacking (13), avoiding contact and changing course (14, 16), room at a mark (18), no room at the start, and calling for room to tack (20). Two levels are about the start itself: holding a place on the line in a full fleet, and going back when flag X shows that you started too early. Race situations covers dirty wind, the lee bow, and attack and defence downwind. A boat that should have kept clear, but made the other one avoid her, has to start again. Penalties covers one turn for touching a buoy, two for a foul, and a penalty at the finish (31, 44). Wind and tactics covers tacking on shifts, sailing toward a wind that keeps turning, the side with more wind, the better end of the starting line, and the better buoy of a gate. There another boat makes the opposite choice, and lines on the water, square to the wind, show who is ahead. The level about waves has a long swell of its own (`Sea.roll` in `js/physics.js`), sized so that the chosen sail can catch it. In the level about the windy side the dark water is drawn more plainly than it looks in reality.

Boats take each other's wind everywhere, in races too. The shadow lies opposite the *apparent* wind of the boat that makes it, ten boat lengths long in light air and five in a strong wind, and a boat close ahead to leeward heads you. In training the shadow is drawn on the water in red. See `shadow` and `spoil` in `js/physics.js`.

## Coins and the shop

Sailing pays in coins. A regatta gives 60, 40, 25 or 10 for first to fourth place and 60 more for the first win there, and with more than four boats every place is paid, from 60 down to 5; easy rivals and the club race give half, strong rivals half as much again; a championship of five races gives 150, 100, 70, 40 or 20 on top, one of three gives three fifths of that; every star in training gives 10; an online race gives 10 for finishing and 20 for every boat beaten. Results from before there were coins count too. The race and level results say what was won.

They are spent in the chandlery: life jackets, wetsuits, caps, sunglasses, mainsheets, hull colours, wind vanes, tiller extensions, a digital compass, and everything to look after the boat with. Everything can be tried on before it is bought, and is seen on the boat in the game, in the club and by the others in an online race. Nothing in the shop makes the boat faster than new, because the class is a strict one-design. The compass is the one thing that does something: it shows the heading, on the deck and beside the speed, and a heading that changes on a beat is a wind shift. The class rules have allowed digital compasses [since 2018](https://ilcasailing.org/new-class-rules-for-2018/), if they work by magnetism only.

The chandlery stands to the left of the clubhouse. It is also on the purse in the corner of both main menus.

## The boathouse

The boat gets dirty and wears with every hour on the water, and a neglected boat is a slow one. Four numbers say how she is: hull cleanliness, hull condition, foil condition and rigging condition. The dirt and the scratches can be seen on the hull wherever the boat is.

| | What wears it | What it costs | What helps |
|---|---|---|---|
| Hull cleanliness | mud and a greasy film; twice as fast on muddy water (Sĺňava, Balaton, Nida), half as fast again at sea | friction | rinse, then wash with soap |
| Hull condition | chips (collisions), scratches, chalky gelcoat; faster in salt water | friction | fill, wet sand, polish; wax keeps dirt off |
| Foil condition | nicks from the bottom, worn edges, dull sides | more drag, an earlier stall | fill, wet sand, polish |
| Rigging condition | grit and dried salt in the blocks, worn ropes; faster at sea, in strong wind and with a flogging sail | vang, cunningham and outhaul move slowly and do not pull all the way, the sheet comes in slowly | rinse, dry spray, new ropes |

A filthy, worn-out boat loses about a tenth of her speed, less while the waves carry her; a little dirt costs next to nothing. Training is sailed on the club's boats, which are always in order, and so are the rivals'.

The boathouse stands on the grass by the covered boats and faces the clubhouse; in the simple menu it has a button. Take a tool and work with it: rub the hull with the sponge, tap a chip to fill it, pull a new line in along the old one. Holding the space bar works by itself. The work has an order, as in a real workshop: wash before filling, fill before sanding, sand before polishing. The sponge, the bucket and the hose come with the boat. Soap, sandpaper, polish, wax, fillers, spray and ropes are used up; a brush, a sanding block and a polishing machine are bought once and make the work quicker. The shelves show what you own, the slate says what to do next, and the logbook keeps hours, distance, races, the last cleaning and every job done.

The jobs and their order follow Rooster's guides to [winter maintenance](https://www.roostersailing.com/blogs/boat-maintenance-tips/marks-guide-7-essential-tips-and-checks-for-winter-dinghy-maintenance), [cleaning and repairing a hull](https://roostersailing.com/blogs/boat-maintenance-tips/boatprep101-part-2-hull-cleaning-and-repairing), [repairing a daggerboard](https://www.roostersailing.com/blogs/boat-maintenance-tips/how-to-repair-a-laser-daggerboard) and [foil repair](https://www.roostersailing.com/blogs/boat-maintenance-tips/rs-aero-foil-repair-step-by-step-guide), and Cruising World on [gelcoat](https://www.cruisingworld.com/restoring-your-gelcoat/). That a slimy film adds a good part to the friction of a smooth hull has been [measured](https://pubmed.ncbi.nlm.nih.gov/17852068/) [often](https://meetings-archive.aps.org/dfd/2015/g24/10). How fast the boat wears is shortened for a game: an hour of sailing here is worth many real ones.

## The club

The main menu is a small sailing club by a lake that you walk around in: the mouse looks around as in a first-person game, W A S D or the arrow keys walk, and a click uses what the dot points at or walks there. The first click takes the cursor; Esc gives it back and opens the menu. On a phone, tap the ground, or put a thumb on the stick in the bottom left corner to walk, and swipe to look around: a swipe to the left looks left, or right if you choose so in Settings, Controls (this counts for the views while sailing too). What you can use carries a label: your own rigged boat on its trolley (Set sail), the hull on trestles (Boat parts), the chalkboard (wind), and in the clubhouse the race calendar, the training board, the notice board (How to sail), the computer (Profile), the radio (Race online), the panel by the door (Settings) and the bell. In the shop the counter and every shelf open the part of the shop they belong to. The boards show your own times, stars and wind. The Menu button lists everything without walking.

The grounds are there to stroll in. The dock can be walked to its far end and out on all its arms. West of the shop a signpost shows the way along the shore, past an old boat and a willow, to a fire place with a view of the lake; a rose arch leads to a hammock and to the garden walk behind the houses. Labels lead to the dock, the garden and the fire place; clicking one walks there.

Settings, Screen, Main menu switches between the club and the simple menu. The simple menu also comes by itself if the club cannot load, on a connection that asks to save data, and when the page is opened as a file. The club can be seen after about 8 MB the first time (6 MB on a phone); the shop, the boathouse and the full-size pictures of what stands further away follow. On later visits it comes from the browser's own store.

## Code

- `js/physics.js`: wind, waves, sail shape and boat dynamics. The sail is split into seven strips, each with its own depth, draft position, twist and angle of attack.
  - Speed (`hullDrag`, `heelDrag`, `section`): the drag of the hull comes from two towing tanks ([Day and Nixon 2014](https://strathprints.strath.ac.uk/46407/7/Day_Nixon_IJSCT_2014_Measurement_and_prediction_of_the_resistance_of_a_laser_sailing.pdf), [Lindstrand Levin and Peter 2014](https://odr.chalmers.se/items/eb4167c0-4e0c-47cb-bf3e-3360c56d8bda)), planing from [tests of a skiff at full size](https://strathprints.strath.ac.uk/69827/1/Day_etal_JST_2019_Hydrodynamic_testing_of_a_high_performance_skiff_at_model_and_full_scale.pdf), the righting moment from the shape of the hull, and the force of the stalled sail from a [wind-tunnel test of the ILCA 7 sail](https://research.chalmers.se/publication/546299/file/546299_Fulltext.pdf). An ILCA 7 with an 80 kg sailor makes good, in knots on flat water:

    | Wind | 6 | 8 | 10 | 12 | 16 | 20 |
    | --- | --- | --- | --- | --- | --- | --- |
    | Upwind, real | 2.7 | 3.3 | 3.6 | 3.7 | 3.8 | 3.9 |
    | Upwind, here | 2.5 | 3.2 | 3.6 | 3.8 | 3.9 | 3.9 |
    | Downwind, real | 3.0 | 3.8 | 4.6 | 5.2 | | |
    | Downwind, here | 2.8 | 3.7 | 4.4 | 5.0 | | |

    The real numbers are from [A. Day's performance model of the Laser](https://strathprints.strath.ac.uk/59980/1/Day_OE_2017_Performance_prediction_for_sailing_dinghies.pdf), which he checked against GPS tracks of races; the last one upwind is from a [measured polar](https://repository.tudelft.nl/record/uuid:2b697477-7d59-4083-b51d-70c0d3137261). Waves slow her a little upwind and carry her downwind.
  - Vang, cunningham and outhaul (`sailShape`, `stallAt`, `rigGuide`): a tight vang keeps the mast bent and the boom down when the sheet is eased, so the whole sail eases as one instead of flogging at the top. The cunningham brings the draft forward and opens the head, the outhaul flattens the foot, and a flat sail has a lower maximum lift and stays quiet at a smaller angle. Each one has a best place for every wind and course, which the coach shows. In 20 knots upwind, leaving one of them off costs an ILCA 7 7 to 10 % of her speed to windward, and leaving all three off more than a third; in 6 knots pulling them all on costs a quarter. With all three on, a hiked-out sailor holds an ILCA 7 without flapping to about 20 knots, an ILCA 6 to about 23 and an ILCA 4 past 24. It follows the [ILCA coaching course on trim](https://media.sailing.org/sailing/wp-content/uploads/2025/10/22112005/ILCA-Trim.pdf), [ILCA](https://ilcasailing.org/lasers-in-strong-wind/), the [ILCA 7 settings of the Sailing Store](https://thesailingstore.com/how-to/ilca-7-sail-settings/), [Laser Radial tips](https://cdn.revolutionise.com.au/site/egrowoiiv2sb0vuz.pdf) and [A. Day's model](https://strathprints.strath.ac.uk/59980/1/Day_OE_2017_Performance_prediction_for_sailing_dinghies.pdf).
  - Light air: pulled in block to block the leech closes and the boat slows, so the sheet is eased a little; a few degrees of heel to leeward help.
  - Strong wind off the wind: running with the sail right out, the vang off and the daggerboard up, the boat starts to roll and goes over ([how sailors stop it](https://internationalsailingacademy.com/tips-tricks/preventing-capsizing-deathrolling)). On a reach a tight vang holds the end of the boom down until it digs into the water, and then the sail cannot be eased. After a capsize the coach says which of these it was. Righting her takes four seconds. If nobody stands on the daggerboard she turns upside down after 9 to 20 seconds, sooner in a strong wind, and then it takes more than twice as long.
  - By the lee (`leeFlow`, `leeLimit`): past dead downwind the wind crosses the sail from the leech to the mast and pulls harder. How far past, how loose the vang and where it ends follow [Steve Cockerill](https://www.yachtsandyachting.com/news/245173/Technique-Downwind-Sailing), [Doug Peckover](https://fleet20.blogspot.com/2011/11/downwind-part-5-speed-sailing-by-lee.html) and [SailZing](https://sailzing.com/?p=12775). The size of the gain is a judgement: coaches report a lot, while a [wind-tunnel test of the ILCA 7 sail](https://research.chalmers.se/publication/546299/file/546299_Fulltext.pdf) found none in steady air, but went only 10° past.
- `js/rig.js`: bending mast, cloth sail, ropes, telltales and the sailor.
- `js/skies.js`: five skies and when they come: fair, hazy, late in the day, deep blue and grey. The wind, the place and the number of the race choose; lessons and the menu keep the usual one.
- `js/world.js`: sky, sea, coast, wakes and spray.
- Nothing may stutter when a scene opens. `ready()` in `js/game.js` makes shaders (the mirror image in the water needs its own, and so does a picture without shadows), sends pictures to the graphics card and draws each thing once out of sight, a few milliseconds at a time: the water while the player is at the club, the rivals and the shores of a race while its preview is read. If the player is faster, a curtain with the name of the game covers the wait and the clock stands still. New things that are first drawn while sailing should go through it. Background work at the club stops while the player sails.
- Graphics on Auto (`listen()` and `tuneGfx()` in `js/game.js`) measures the time between pictures every half second when a scene opens and takes detail away within a second or two if the phone is too slow. It takes a step back if it gained nothing, tries to get sharper again after a while of smooth running, and remembers what it found for the club, the map, the water and a race in `localStorage` (`catspaw-detail`), so the next visit starts there.
- `js/game.js`: input, instruments, trim coach, race flow and rivals.
- `js/fleet.js`: the nine rivals, how well they sail at each level, and the points of a series.
- `js/season.js`: the choice before a race, and championships from the first race to the table.
- `js/ghost.js`: the player's best race on each course, written down twice a second, kept in the browser and sailed again.
- `js/week.js`: the race of the week, the goals and the badges. All of it follows from the date, so nothing has to be fetched.
- `js/boot.js`: when the game does not start, it says why (old browser, no 3D, a file that did not arrive, slow, anything else) and tries again; the second time it throws the kept files away first.
- `js/howto.js`: "How to sail", nine small cards with drawings.
- `js/stick.js`: game controllers and steering by tilting the phone. A controller moves the focus in menus, works like its own set of keys on the water and walks in the club.
- `js/reel.js`: the last ten races, kept in the browser's database to be watched again from the profile, and the picture of a result to send to somebody (no names of others on it).
- `js/helm.js`: the steering dial of phones and tablets.
- `js/arrange.js`: the player's own layout and its editor. Until something is moved the style sheet places everything (`body` without the class `laid`); after that each piece is fixed at its distance from the nearest edges. A new piece of the sailing screen needs a line in the list at the top and a place in the `.laid` rules of `index.html`.
- `js/i18n.js`: the languages. Any text shown to the player is written as ``tr`Gust in ${n}` `` and looked up by the English in `js/sk.js` or `js/de.js`; a word that needs two translations carries a note, as in ``tr`Tack#corner` ``. EN / SK / DE on the main menu switches, and the choice is remembered in the browser. A newcomer gets the language of the browser if the game has it. Only the file of the chosen language is fetched.
- `js/sk.js`, `js/de.js`: all of it in Slovak and in German, each with the sailing glossary it follows at the top. Correct a translation here.
- One more language: a file like `js/de.js` that fills `window.XX`, a line in `LANGS` in `js/i18n.js`, its two letters in the head of `index.html`, a button in `#lang` and `#hello`, a line in `<noscript>`, and its name in `tests/lang.js`, which then lists every text that is still missing.
- `js/races.js`: the regattas, their courses, mark rounding, the route shown to the player, and the course map.
- `js/places.js`: the destinations: where they are, their wind, what opens them. What a place asks for is counted from the race log, the stars and the distance sailed each time, so two devices agree; only what was paid for is stored.
- `js/atlas.js`: the page of the map: markers, card, flights, hands and keys. It also saves waiting: what a place needs is fetched as soon as somebody points at it, on a computer a few more open places follow while nothing else is loading (`quiet`, together no more than about 7 MB, and nothing when the browser asks to save data), and while the player looks at a place from above its shores are already built (`moor`), so the button leads straight onto the water.
- `js/globe.js`: draws the map. Sheets of finer and finer data lie in each other (world, Europe or a region, the wider area, the water itself) and fade in on the way down; hills are drawn higher from far away than from close up. The first time a sheet comes with the picture of half the size, and the sharp one takes its place when it has arrived.
- `js/wonder.js`: the magic close by: the light of the hour and the long shadows of the hills, mist and clouds, trees, houses and lamps set out in small steps while the map is in flight, everything that moves, rockets, and the soft picture with its glow (left out when the graphics quality is low). From far away none of it is drawn. Mist and clouds break up over water (`sea` in `shell`, `hides`), so that a bay or a lake can always be seen. `brew` makes all shaders of the map side by side in the background when it opens, and the soft picture waits until its own are ready, so the flight down to a place never stops for them.
- `js/beach.js`: the beach of the lesson about leaving and landing.
- `js/rigup.js`: "Rig the boat" in the boat parts: the steps, what each one needs first, and the parts flying into place. The boom first lies on the stern with only its front end on the mast; vang, strap, outhaul, cunningham and mainsheet follow, and the rudder, fully built with its blade fixed down, waits under the traveller until the boat floats.
- `js/shores.js`: the land around the boat at a destination, from the two finest sheets. Mountains up to 50 km away are drawn near and small, in exactly the same place in the picture. `chart` tells the game how far the shore is. `plants` finds the woods in the satellite picture; they get crowns, a height and, near the water, single trees. The materials are used again from place to place, or the graphics card would have to work out the same shaders each time.
- `js/relief.js`: the map on the chart table; `js/ashore.js` (`dive`, `rise`) moves the camera to it and back.
- `atlas/`: what `tools/atlas` makes: for every sheet a picture with the light in it (`.webp`, and `-s` for phones) and its heights, depths and distances to the shore (`.bin`), listed in `atlas.json`; `-l` says where woods and towns are around a place. 50 MB in all. The map opens after 1.9 MB (the world and Europe, their sharp pictures follow with 1.2 MB more); a place takes about 0.8 MB until it can be seen and 0.6 MB more for its sharp pictures.
- `js/tactics.js`: the wind plan of each race, the forecast, and how the coach and the rivals read it.
- `js/rules.js`: the umpire, penalty turns, and how rivals keep clear.
- `js/replay.js`: the recording of a race, the analysis of gains and losses, and the replay page.
- `js/school.js`: the training levels, the boats sailing in them, demonstrations and scoring.
- `js/parts.js`: Boat parts, at the top of Training. The boat on its own, every part tappable, with its name, purpose and use. A part is a set of triangles of the model, picked by material and position in the `PARTS` list, so changing `blender/models.glb` can move a part out of its rule; the console then warns.
- `js/club.js`: the profile pages, and the privacy page. Whoever changes what the game stores or sends has to change that page too.
- `js/room.js`: an online race: who is in the room, the messages between browsers, the shared clock, the other players' boats, and who takes over when somebody goes.
- `js/rooms.js`: the page for it, open rooms, and finding a room again after a broken connection.
- `js/meet.js`, `js/post.js`: how the browsers find each other: PeerJS, and the spare way through Firestore.
- `js/online.js`: accounts, saving to the account, players and clubs. `js/firebase-config.js` names the Firebase project; `firestore.rules` decides who may read and write what.
- `js/shop.js`: coins and the shop. The balance is not stored but counted from the race log and the stars (`earned`) less what was paid (`have`), so two devices can be merged without losing or doubling anything; only the coins of online races, which are not in the log, are kept as one total per device (`gain`). `SHELF` lists what is for sale, and `wear` in `js/rig.js` puts it on a boat.
- `js/looks.js`: the people who can sail the boat. All of them are the sailor of `models.bin` with his points moved and another picture on the head, so kit, movements and the light version for far off are the same for everybody. `js/crew.js` is the panel where the player chooses; it uses the room of the shop.
- `js/care.js`: the condition of the player's boat: how each kind of water wears it (`WATER`, `LIFE`), what that does to the physics (`wear`, read by `js/physics.js`), what is on the shelf (`GOODS`), the jobs and their order (`JOBS`), the logbook, and merging two devices.
- `js/bench.js`: the workbench: the hull, the foils and the lines laid out, the tools, the hands, the logbook. Every hand's breadth of a surface has its own dirt in a small map, which the tools wipe. `js/grime.js` draws dirt and wear on the hull and the foils, on the water as well.
- `js/light.js`: which triangles are left of a boat that is far off or one of many. Written by `blender/light.mjs` over the points of `js/models.bin`: a tenth of the triangles, at most 10 mm off. Only the nearest three boats are drawn in full, so ten cost little more than four did.
- `js/sound.js`: every sound, made with Web Audio, and the volumes
- `js/signals.js`: the race office: which flag goes up when, the horn, the flags on the clock and the waving ones on the launch
- `js/device.js`: screen that stays on, vibration, full screen, and the copy for offline play
- `sw.js`: the service worker behind it. It keeps the page, scripts, Three.js and fonts; an old page never gets new scripts. It is only registered on https, or anywhere with `?offline`
- `js/words.js`: the sieve for rude names
- `js/report.js`: reports about names and faults of the game, and the text for "Something does not work?"
- `js/files.js`: fetches the big files (the boats, `club/`, `atlas/`) and keeps them. The first ones are on their way before the rest of the game is there, and the club is unpacked, its pictures are put on the graphics card and its shaders are made while the last of them arrive. Every file has a mark made from its contents, so after an update only what has changed is fetched again. The list of marks is written by `node tests/files.js`; run it whenever one of these files changes.
- `js/unpack.js`: opens the squeezed geometry, in a worker. `blender/squeeze.mjs` is the other direction. Every point is stored as the difference from what its neighbours suggest, which makes the club a third smaller without losing anything; the boats are rounded to 0.03 mm.
- `js/models.bin`: the boats and the sailor. `js/models.js` is the same for a page opened straight from disk.
- `js/looks.bin` and `js/looks.webp`: the shapes and faces of the other sailors, 270 kB together. They are fetched when somebody needs them.
- `fonts/`: Barlow and Barlow Semi Condensed ([SIL Open Font License](fonts/OFL.txt)), here so that the first picture does not wait for another server.
- `icons/share.jpg`: the picture that messengers show with a link to the game. The addresses at the top of `index.html` (`canonical`, `og:url`, `og:image`) have to change if the game moves.
- `lib/`: [Three.js](https://threejs.org) 0.170 and [PeerJS](https://peerjs.com) 1.5.5, unchanged, each with its MIT licence. They are here so that opening the game asks no other server than its own.
- `js/hello.js`: the question on the first visit, the next lesson for a newcomer, and what a guest is told about keeping their progress.
- `js/marina.js`: draws the club. It takes `club/`, adds the baked light to Three.js materials, and draws the sun with one still shadow map (it moves along when the player leaves the yard for the meadow), the water with its mirror image, haze, light shafts, flags, gulls, butterflies, and the glow around bright things. It is only started when the club is shown.
- `js/ashore.js`: the player in the club: walking (a grid of floor heights, and the shortest way on it), the things to use, what is written on the boards, the menu and the loading screen.
- `club/`: what `blender/club` makes: `club.bin` (geometry), `club.json` (what is where), light maps, and textures in two sizes, `hi` for computers and `lo` for phones. What stands in the shop and in the boathouse are parcels of their own (`shop`, `works`), fetched once the club is on the screen; the doors stay shut until then.
- `blender/build_models.py`: builds every model and exports `models.glb`. The fittings, foils and spars follow the measurement diagrams of the ILCA class rules. It prints where the fixed fittings ended up (`DECKBLOCK`, `CLEAT`, `SHEETEYE`, `TRAVEYE`, `BOARD`, `TAILS`); if they move, copy the numbers to `AT` and `TAIL` in `js/rig.js`. The cockpit and the slope in front of it are cut in one piece (`build_cockpit_cut`), and `build_edge` rolls the deck over the sides. The wind vane is two objects, the clamp and the arrow; its place (`VANE_X`, `VANE_Z`) is repeated as `VANE` in `js/rig.js`.
- `blender/sailor.py`: the sailor, called by `build_models.py`. It poses the body in `sailor_base.npz`, cuts and sews the kit around it (wetsuit, lifejacket, gloves, boots, cap, glasses, watch), then paints one 2048 pixel picture for all of it: colour, normals, roughness, and two masks that tell the game where the lifejacket and wetsuit take the colours of the boat. The pictures are left in `blender/textures` to look at. The outlines at the top of the kit section are in metres on the standing figure; change one and rebuild.
- `blender/make_sailor_base.py`: makes `sailor_base.npz` and `sailor_skin.jpg`: an athletic man of 1.80 m from the MakeHuman base mesh and skin, both public domain (CC0). Only needed to change his build or face; the file says where to get the sources.
- `blender/make_sailor_looks.py`: makes `looks.bin` and `looks.webp` from the same public domain sources. Run it again when the sailor in `models.bin` has changed; `tests/looks.js` notices.
- `blender/club/`: builds the club. `kit.py` has the building blocks and materials, `site_.py` the ground, quay, slipway and jetty, `house.py` the clubhouse, `shop.py` the chandlery and everything in it, `hangar.py` the boathouse, `boats.py`, `props.py` and `trees.py` the rest. `garden.py` is everything that grows and stands around the yard: the meadow, flower beds, rose arch, fire place, rocks and the edge of the wood; where paths, beds, mown grass and trees are is listed in `site_.py`, and the game's ground, the flowers and the walking grid all follow from it. `plants.py` draws the picture of sixteen plants that the flowers and grasses are cut from. `bake.py` works out the light of the sky, the lamps and everything they reach, `sky.py` paints the far shore, `pack.py` and `pack.mjs` write `club/`.
- `js/rig.js`, `Sailor`: how he sits, hikes, crosses the boat and holds the sheet and the extension. Hands close round the rope or the extension and the arm follows (`hold`).
  - He sits on the side deck in all conditions and moves out to the gunwale to hike (`seat`, `onDeck`).
  - A tack or gybe is one continuous movement (`move` counts it from 0 to 1, `pose` draws it): he stays on the deck until the boom comes, ducks under it, steps across facing forward with the extension behind his back, sits down on the new side and only then swaps hands. It follows [ILCA](https://ilcasailing.org/tacking-a-laser/), the [Laser training manual](https://www.callalajuniorsailingschool.org/Laser_manual.pdf) and [Rooster](https://europe.roostersailing.com/blogs/technique-tips/tacking-the-technical-stuff).
- `js/rig.js`, `rigging()`: every rope, led over its blocks in the order of the Laser rigging guide. Loose blocks are copies of the `Block...` models, turned to the pull of the rope each frame.

## Connect Firebase

Until this is done the game works as before, and the online pages say that they are not connected.

1. At https://console.firebase.google.com create a project. Google Analytics is not needed, and the free Spark plan is enough.
2. Authentication, Get started, Email/Password: enable it.
3. Firestore Database, Create database: pick a European location and production mode. In its Rules tab, replace everything with the contents of `firestore.rules` and publish.
4. Project settings, Your apps, the web icon `</>`: register an app without hosting and copy the `firebaseConfig` object into `js/firebase-config.js` in place of `null`. These values are meant to be public.

After `firestore.rules` changes it has to be published again in the Rules tab. The game keeps working with the older rules; what is new in them waits until they are there.

**Rude names.** `js/words.js` stops rude words before they reach the register or an online room. What gets through can be reported on a player's page. Reports are in the collection `reports` of the console: `of` is the account, and `name`, `club` and `motto` are the words at that moment. To take them down, add a document `blocked/<the account in of>` with any field, and delete `players/<the account>`: the player comes back with their results as "Unnamed sailor", without club and text, until the document in `blocked` is deleted. Delete the report when it is dealt with.

**Faults of the game** are in the collection `errors`: the message, the place in the code, the version (the time the page was put online), the kind of browser, and how often it happened. They come from players with an account who have not switched it off, and hold nothing about the player. Delete them when they are repaired.

**App Check** (optional) keeps programs out that only pretend to be the game. In the Google Cloud console make a reCAPTCHA Enterprise key for websites with your domain, register the web app with it under App Check in the Firebase console, and add `appCheck: 'the site key'` to `js/firebase-config.js`. The privacy page then mentions it by itself. Look at the numbers in the console for some days before you turn on enforcement for Firestore and Authentication.

## Run and test

Serve the folder with any static server, or open `index.html` from disk; from disk Three.js comes from a CDN, so you need to be online.

`node tests/run.js` runs everything that needs only Node, side by side, in about half a minute. `node tests/run.js browser` does the same with the tests in a real browser and serves the game itself. Both run on GitHub after every push (`.github/workflows/tests.yml`), with the attacks on the database rules. One by one:

```
node tests/polar.js polar        # speed at each wind strength and angle
node tests/polar.js controls     # effect of each control
node tests/polar.js manoeuvres   # tacks and gybes
node tests/hike.js               # hiking by hand and automatically
node tests/helm.js               # tacks, gybes and sailing by the lee as a player does them
node tests/real.js               # the boat against a real one: speeds, what each line does, what goes wrong in a strong wind
node tests/lee.js                # by the lee against a dead run and a broad reach
node tests/school.js              # sails every training level
node tests/rigup.js              # rigging the boat: there is always a step that can be done, and a wrong one says why
node tests/rules.js              # the umpire: situations for every rule it knows, and what it must not punish
node tests/race.js garda         # one regatta: three rivals, and a boat that only follows the arrows (no name runs all)
BOATS=10 LEVEL=2 node tests/race.js garda   # the same with a bigger fleet and strong rivals (0 easy, 1 medium)
START=300 node tests/race.js garda           # with the start of five minutes
node tests/cup.js                # rivals and championships: levels, points, the race left out, ties, coins
node tests/week.js               # race of the week, goals, badges, and the ghost sails the same way again
RIG=7 node tests/helm.js         # the same with another sail: 4, 6 (default) or 7; works for every test above
node tests/replay.js             # a recorded race: the gains and losses add up to the gap at the finish
node tests/boot.js 8123          # what is said when the game cannot start, and that trying again works (the same needs)
node tests/stick.js 8123         # a made-up game controller in the menus, on the water and in the club, and a tilted phone (the same needs)
node tests/reel.js 8123          # a race kept in the browser, watched again from the profile, and its picture (the same needs)
node tests/steer.js 8123 en      # steering with a thumb: real touches on a phone and a tablet, and that nothing covers the dial (needs Playwright, and a web server on that port)
node tests/layout.js 8123 en     # the player's own layout: real fingers and a mouse move, resize and hide pieces, and untouched ones stay put on nine screens (needs Playwright, and a web server on that port)
node tests/start.js 8123 en      # the first visit, a race that closes by itself or is left, a guest's progress and the privacy page (Playwright and a web server)
node tests/smooth.js 8123        # nothing stutters at the start: Auto graphics on pretended phones, and no shader or picture is made at the moment something is first drawn (needs Playwright, and a web server on that port)
node tests/names.js              # no method is overwritten by a value of the same name
node tests/lang.js               # every text has a Slovak and a German translation, and none is left over
node tests/rooms.js              # online races: a room and a whole race over slow links, with clocks that disagree, broken connections and a change of lead
node tests/online.js 8123        # the same between real browsers, with a meeting server of its own (add room, heir, load, open, away or post for one part)
node tests/club.js 8123 en       # the club in a browser: every place can be walked to and opens (needs Playwright, and a web server on that port)
node tests/memory.js 8123        # a phone held sideways: no picture stays in memory twice, the club makes room for a race and comes back, and the game recovers when the browser closed the page (needs Playwright, and a web server on that port)
node tests/map.js 8123 en        # the map in a browser: markers, flights, hands, unlocking and paying, a race and free sailing at a place, and no connection; add fingers or rest for one half of it
node tests/clubesc.js 8123       # the same with a captured mouse: every page gives the cursor back, and Esc leads straight back to the view
node tests/signals.js            # the start of a race: every signal at the right second, the recall, the same wind at the gun after any wait
node tests/offline.js            # opens without a host, with a slow one, and after an update; serves the game itself
node tests/load.js 8123          # loading: first and later visits, after an update, without a store, without workers, and when a file does not come
node tests/files.js check        # the marks of the big files are up to date
node tests/register.js           # accounts: merging two devices, points, clubs
node tests/care.js               # the boat's condition: what each water does to it, what every job puts right, two devices, and what neglect costs in speed
node tests/boathouse.js 8123 en  # the workbench in a browser: every job from filthy to new, the shelf and the logbook (Playwright and a web server)
node tests/coins.js              # coins: what sailing pays, what is left after buying, two devices, other players' gear
node tests/flow.js               # moving water and a wind that builds: what a current does to a boat, the way round the course, the forecast, the same for everybody
node tests/turtle.js             # upside down: when it happens and how long it takes to come up again
node tests/skies.js              # which sky comes with which wind
node tests/looks.js              # the sailors one can choose from: shapes, pictures, and what other players may send
npx firebase-tools emulators:exec --project demo-catspaw "node tests/register.js"   # the same, and attacks on firestore.rules (needs Java)
npx firebase-tools emulators:exec --project demo-catspaw "node tests/account.js"    # an account in a browser: joining, confirming, reporting, being taken down
node tests/words.js              # rude names are stopped, harmless ones are not
node tests/make_targets.js > js/targets.js   # after changing the physics: target speeds for each sail
NODE_PATH=/folder/with/acorn/node_modules node tools/unfold.js js/game.js      # unfolds long lines of code, and checks that the program is still the same
```

To rebuild the models:

```
blender --background --factory-startup --python blender/build_models.py -- blender   # or, after `pip install bpy pillow`: python3 blender/build_models.py -- blender
node blender/squeeze.mjs
node blender/light.mjs               # the light boats; needs meshoptimizer, see the top of the file
node tests/files.js
node tests/make_targets.js > js/targets.js
```

To rebuild the club (Blender 5 as a Python module, about an hour, most of it light):

```
pip install bpy pillow numpy; (cd some/folder && npm install sharp meshoptimizer)
export CLUB_SRC=some/folder/src CLUB_OUT=some/folder/out CLUB_NPM=some/folder; mkdir -p $CLUB_OUT; cd blender/club
python3 fetch.py                  # textures, props and sky, about 265 MB
python3 build_club.py model leaves plants      # the last two draw the pictures of leaves and plants again
python3 build_club.py model shop; python3 build_club.py look alone st_door 32 960   # the shop alone, to work on it
python3 build_club.py model hangar; python3 build_club.py look alone h_in 32 960   # the boathouse alone; bake new works 192 384 lights it
python3 build_club.py look house 32 960   # a picture, to check
python3 build_club.py bake 224 256         # everything; bake shop 224 256 lights only the shop again, a quarter of an hour
                                           # bake new 144 176: only what was added or moved since lit_base.blend (a copy of an earlier lit.blend), and the ground
python3 build_club.py export; node pack.mjs; python3 sky.py; node ../../tests/files.js
```

The textures, some of the props (life jackets, sofa, chairs, picnic tables, lamps, rocks and others), most plants of the garden and the sky of the club are from [Poly Haven](https://polyhaven.com) and [ambientCG](https://ambientcg.com), all CC0. The old yacht photographs and charts on the walls of the shop are from the [Library of Congress](https://www.loc.gov), with no known restrictions on publication.

To rebuild the map (downloads about 2 GB of open data the first time, and keeps it in the folder given):

```
pip install numpy scipy pillow rasterio shapely
ATLAS_CACHE=some/folder python3 -I tools/atlas/build.py all       # or the names of single sheets, such as garda garda-w; cover: only the woods and towns
node tools/atlas/table.js table.png; python3 tools/atlas/table.py table.png      # the map on the chart table
node tests/files.js
```

## Names, and what belongs to whom

Catspaw is independent. It has no connection with the ILCA class, the makers of the boat, or the clubs, regattas and places it names, and none of them has approved it. The names say which real event or water a race is modelled on and belong to their owners; courses, wind, rivals and results are made up. The game says the same under Races and on the page About the game.

No licence has been chosen for the code and the pictures of this repository, so all rights are reserved: it can be read, but not copied into other work without asking. Parts by others keep their own licences: the fonts (`fonts/OFL.txt`), `lib/` (MIT), the CC0 material of the club and the sailors, and the map data below.

## Map data

- Colours: [Sentinel-2 cloudless 2016](https://cloudless.eox.at) by EOX IT Services GmbH, CC BY 4.0, contains modified Copernicus Sentinel data 2016; changed in colour and combined with land cover.
- Land cover and shores: [ESA WorldCover 2021](https://esa-worldcover.org), © ESA WorldCover project, contains modified Copernicus Sentinel data (2021) processed by the ESA WorldCover consortium, CC BY 4.0.
- Sea depth in Europe: [EMODnet Bathymetry](https://emodnet.ec.europa.eu/en/bathymetry) Consortium. The depth of lakes, and of the Mar Menor, is worked out from the distance to the shore and the greatest known depth. None of it is for navigation.
- Heights, and sea depth elsewhere: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), with [these sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- Coasts of the world view: [Natural Earth](https://www.naturalearthdata.com), public domain.
