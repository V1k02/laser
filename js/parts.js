/* Boat parts: the boat on its own in a quiet room. Turn it, tap any part, read what it is for, and work the ones that move.
 * The boat never sails here; its controls are set by hand, so world space is boat space: +X bow, +Y up, +Z starboard. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, lerp, D } = P, $ = id => document.getElementById(id), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches, NU = 20;
  const REST = { sheet: .80, vang: .45, cunningham: .2, outhaul: .5, board: 1, tiller: .5 };

  /* Where a part is found in the model. h: fittings moulded into the hull mesh, by material and position; s: patches of the sail, as fractions of the foot and the luff. */
  const h = (mats, f) => ({ in: 'HullMesh', mats, f }), of = (name, mats, f) => ({ in: name, mats, f }), rope = (...r) => ({ rope: r }),
    s = (f, cut) => ({ cloth: f, cut }), hw = (...n) => ({ hw: n });   // f picks the triangles roughly, cut trims them to the line
  // slope: from the daggerboard down to the cockpit, LEDGE_Z in assemblemodels.py
  const seat = (x, y, z) => x < .02 && x > -1.42 && Math.abs(z) > .28 && y > .235, slope = x => .230 + (x + .044) * .173;
  /* view: how many metres to show, then the bearing and height to look from, in degrees. 180 is from astern, -90 from port. */
  const PARTS = [
    { group: tr`Hull` },
    { id: 'hull', name: tr`Hull`, src: [
      h('Gelcoat Stripe'), h('Deck', (x, y, z) => !seat(x, y, z)), h('Nonskid', (x, y, z) => y > .2 && !seat(x, y, z))
    ], big: 1, at: () => V(.9, .12, -.62), view: [5, -72, 9],
      does: tr`The body of the boat. It is hollow and sealed, so it floats even upside down.`, use: tr`It is quickest when it is level, or heeled just a little upwind. Never drag it over sand or stones: carry it or use a trolley.` },
    { id: 'deck', name: tr`Side deck`, src: [h('Deck Nonskid', (x, y, z) => seat(x, y, z))], big: 1, at: () => V(-.55, .35, -.5), view: [2.6, -118, 38],
      does: tr`This is your seat. The rounded edge lets you lean out over the water without it digging into your legs.`, use: tr`Sit on the windward side, opposite the sail, just behind the front of the cockpit. Slide out as the wind gets stronger.` },
    { id: 'cockpit', name: tr`Cockpit`, src: [h('Nonskid', (x, y) => y < .2), h('Cockpit')], at: () => V(-.42, .09, .14), view: [2.2, -140, 48],
      does: tr`The well in the middle for your feet and the spare rope.`, use: tr`Keep the end of the mainsheet loose on the floor and out from under your feet, so it can run out in a gust.` },
    { id: 'rails', name: tr`Grab rails`, src: [h('RailGrey'), h('Steel', (x, y, z) => x < -.15 && x > -1.05 && Math.abs(z) > .24)], at: () => V(-.6, .245, .288), view: [1.8, -65, 34],
      does: tr`Two plastic strips under the edges of the cockpit, one on each side.`, use: tr`Hold one to pull yourself back in after a capsize, or to keep your place in big waves.` },
    { id: 'strap', name: tr`Hiking strap`, src: [h('Webbing'), h('Rope', x => x > -1.36), h('Steel', (x, y) => x < -1.34 && x > -1.38)], at: () => V(-.7, .2, 0), view: [1.9, -130, 42],
      does: tr`Holds your feet, so you can lean your whole body out to keep the boat flat.`, use: tr`Hook both feet under it before you lean back. You can adjust it: looser upwind, so you can lean right out, and tighter downwind, so it holds you firmly. Check its knots before you go out, because it holds all your weight.` },
    { id: 'bailer', name: tr`Self-bailer`, src: [h('Steel', (x, y) => x > -1.3 && x < -1 && y < .16)], at: () => V(-1.17, .1, 0), view: [1, -150, 52],
      does: tr`A small hatch in the floor that sucks water out of the cockpit while the boat is moving.`, use: tr`Push it down once you are sailing. Pull it up before you stop or land, or water comes in and the beach breaks it.` },
    { id: 'case', name: tr`Daggerboard case`, src: [
      h('Trunk'), h('Deck', (x, y, z) => y < slope(x) + .02 && x > .05 && x < .49 && Math.abs(z) < .036),
      h('BlackPlastic', (x, y, z) => x > .04 && x < .08)
    ], at: () => V(.468, .335, 0), view: [1.3, -120, 45],
      does: tr`The slot through the hull that the daggerboard slides in.`, use: tr`Rinse sand out of it after sailing. Sand in here scratches the board and makes it stick.` },
    { id: 'step', name: tr`Mast step`, src: [h('BlackPlastic', (x, y, z) => x > 1.04 && x < 1.2 && Math.abs(z) < .07)], at: () => V(1.12, .4, -.05), view: [1.1, -110, 38],
      does: tr`The hole in the deck that the foot of the mast stands in. Nothing else holds the mast up.`, use: tr`Clean the hole and the end of the mast before you rig. Grit in here slowly grinds through the hull.` },
    { id: 'cleats', name: tr`Cleats and deck blocks`, src: [h('Steel BlackPlastic', (x, y, z) => x > .6 && x < 1.04 && Math.abs(z) < .06)], at: () => V(.665, .385, .024), view: [1.1, -130, 45],
      does: tr`The blocks lead the outhaul and the cunningham back to you. The cleats grip the ropes and hold them.`, use: tr`Pull the rope towards you and down into the jaws to lock it. Pull it up and out to let it go.` },
    { id: 'eye', name: tr`Bow eye`, src: [h('BlackPlastic', x => x > 1.7)], at: () => V(1.81, .41, 0), view: [1.1, -50, 28],
      does: tr`A loop at the front of the boat, usually made of plastic.`, use: tr`Tie the bow to the trailer here, so the boat cannot slip off. Sometimes the elastic that holds the daggerboard goes here too. Do not tow the boat by it, it can tear out. For a tow, tie the mainsheet around the bottom of the mast.` },

    { group: tr`Steering and foils` },
    { id: 'tiller', name: tr`Tiller`, src: [of('Rudder', 'Carbon BlackPlastic Rope')], at: v => v.rudder.localToWorld(V(.62, .35, 0)), view: [2.5, -158, 34], ctl: 'tiller', ends: [tr`Left#to`, tr`Right#to`],
      does: tr`The stick that turns the rudder. The boat turns the opposite way to the tiller.`, use: tr`Push it to the left and the boat goes right. Move it gently, because a hard push works like a brake.` },
    { id: 'ext', name: tr`Tiller extension`, src: [{ in: 'TillerExt' }], at: v => v.ext.localToWorld(V(.75, 0, 0)), view: [2, -140, 38],
      does: tr`A long handle on a joint. With it you can steer while you lean out over the side.`, use: tr`Hold it across your body in the hand nearer the back of the boat, like a microphone. The other hand has the mainsheet.` },
    { id: 'rudder', name: tr`Rudder`, src: [of('Rudder', 'Foil')], at: v => v.rudder.localToWorld(V(-.22, -.12, 0)), view: [2.2, -140, 6], ctl: 'tiller', ends: [tr`Left#to`, tr`Right#to`],
      does: tr`The blade in the water at the back. It steers the boat, and it needs speed to work.`, use: tr`Fix the blade all the way down before you go on the water, with its rope tight, so that it cannot lift. Hang the rudder on when the boat floats. If the tiller suddenly feels heavy, the blade has probably come up.` },
    { id: 'head', name: tr`Rudder head`, src: [of('Rudder', 'Aluminium')], at: v => v.rudder.localToWorld(V(-.105, .22, -.014)), view: [1.3, -140, 14],
      does: tr`The metal frame that holds the rudder blade and the tiller.`, use: tr`Push the tiller right through it and put the pin in, so that it cannot slide out.` },
    { id: 'pintles', name: tr`Rudder fittings`, src: [h('Steel BlackPlastic', x => x < -2.05), of('Rudder', 'Steel', x => x > -.09)], at: () => V(-2.14, .235, -.012), view: [1, -112, 12],
      does: tr`The hinge the rudder hangs on. The pins on the rudder are pintles and the rings on the hull are gudgeons.`, use: tr`Drop the pins into the rings and check that the clip has snapped over. Without the clip the rudder falls off in a capsize.` },
    { id: 'board', name: tr`Daggerboard`, src: [{ in: 'Daggerboard' }], at: v => v.board.localToWorld(V(-.12, -.50, 0)), view: [3, -100, 5], ctl: 'board', ends: [tr`Up#board`, tr`Down#board`],
      does: tr`The fin under the boat. It stops the wind pushing the boat sideways, and you stand on it to right the boat after a capsize.`, use: tr`All the way down to sail upwind, about half up to sail downwind. Pull it out before you reach the beach.` },

    { group: tr`Mast and boom` },
    { id: 'mast', name: tr`Lower mast`, src: [of('Mast', 'Aluminium BlackPlastic', (x, y) => y < 2.82)], at: v => v.mastAt(.62, v.b), view: [4.2, -105, 10],
      does: tr`The bottom half of the mast. It bends when you pull the vang or the mainsheet hard, and that makes the sail flatter.`, use: tr`It is the part that changes between the classes. The ILCA 4 and 6 use shorter ones than the ILCA 7.` },
    { id: 'top', name: tr`Upper mast`, src: [of('Mast', 'Aluminium BlackPlastic', (x, y) => y >= 2.82)], at: v => v.mastAt(v.b.rig.mast - .9, v.b), view: [4.2, -105, 4],
      does: tr`The top half of the mast. It pushes into the lower mast and is the same in all three classes.`, use: tr`Push it all the way in and wrap tape around the joint, so it cannot twist or pull apart in a capsize.` },
    { id: 'boom', name: tr`Boom`, src: [of('Boom', 'Aluminium')], at: v => v.boom.localToWorld(V(-2.1, .0, .03)), view: [3.6, -112, 14], ctl: 'sheet', ends: [tr`Out#sheet`, tr`In#sheet`],
      does: tr`Holds the bottom of the sail out. It swings across the boat every time you tack or gybe.`, use: tr`Duck when you turn. In a gybe it comes over fast, so get your head down before it moves.` },
    { id: 'goose', name: tr`Gooseneck`, src: [of('Boom', 'Steel', x => x > -.1), of('Mast', 'Steel', (x, y) => y > .85)], at: v => v.boom.localToWorld(V(-.055, .024, 0)), view: [1.1, -105, 16], ctl: 'sheet', ends: [tr`Out#sheet`, tr`In#sheet`],
      does: tr`The joint between the mast and the boom. It lets the boom swing and lift.`, use: tr`Slide the boom onto the pin after the sail is up, then rig the vang to hold it there.` },
    { id: 'blocks', name: tr`Boom blocks`, src: [hw('aft', 'fwd'), of('Boom', 'Steel', (x, y) => y < 0 && x < -1)], at: v => v.lines.sheet[1].clone(), view: [2.6, -140, 12],
      does: tr`Pulleys that lead the mainsheet along the boom. They make the sail easier to pull in.`, use: tr`Check that the rope runs freely through both before you launch. When the back one touches the traveller block, the sail is all the way in.` },

    { group: tr`Sail` },
    { id: 'sail', name: tr`Sail`, src: [s()], big: 1, at: v => v.at(10, 15), view: [6.6, -98, 6], ctl: 'sheet', ends: [tr`Out#sheet`, tr`In#sheet`],
      does: v => tr`The engine of the boat: it turns wind into speed. An ILCA ${v.b.rig.id} sail like this one has an area of ${num(v.b.rig.area, 2)} m².`, use: tr`Let it out until the front edge starts to flap, then pull it in until it just stops. Do that again each time you change direction.` },
    { id: 'luff', name: tr`Luff and sleeve`, src: [{ rope: ['sleeve'] }], at: v => v.mastAt(2.9, v.b), view: [4.4, -80, 6],
      does: tr`The luff is the front edge of the sail. It has a sleeve that slides over the mast like a sock.`, use: tr`Watch it when you sail upwind. If it starts to flap, turn away from the wind a little or pull the sail in.` },
    { id: 'leech', name: tr`Leech`, src: [rope('leech'), s(u => u > .9, 'u > .965')], at: v => v.at(NU, 20), view: [4.6, -125, 6], ctl: 'vang', ends: [tr`Open#leech`, tr`Closed#leech`],
      does: tr`The back edge of the sail, where the wind leaves it.`, use: tr`In light and medium wind, tighten the vang a little to close it for more power and pointing. In strong wind keep the vang tight and pull the cunningham hard: that opens the top, and gusts spill out there.` },
    { id: 'foot', name: tr`Foot`, src: [s((u, y) => y < 2 / 34, 'y < .034')], at: v => v.at(10, 1), view: [3, -108, 12], ctl: 'outhaul', ends: [tr`Round#foot`, tr`Flat#foot`],
      does: tr`The bottom edge of the sail, along the boom. Only its two ends are attached.`, use: tr`The outhaul sets how round it is. Rounder gives more power, flatter is better in strong wind.` },
    { id: 'headc', name: tr`Head#corner`, src: [s((u, y) => y > .85, 'y > .895 + .02 * u')], at: v => v.at(8, 32), view: [2.2, -100, 0],
      does: tr`The top corner of the sail. It is closed, so it sits on the tip of the mast.`, use: tr`Push the mast right up into it when you rig, or the bottom of the sail will not reach the boom.` },
    { id: 'tack', name: tr`Tack#corner`, src: [s((u, y) => u < .3 && y < .16, 'u / .21 + y / .115 < 1.0')], at: v => v.at(1, 1), view: [1.7, -100, 12],
      does: tr`The front bottom corner of the sail, where mast and boom meet. Turning through the wind is called a tack too.`, use: tr`The cunningham goes through the metal ring here.` },
    { id: 'clew', name: tr`Clew`, src: [s((u, y) => u > .68 && y < .18, '(1.0 - u) / .23 + y / .135 < 1.0')], at: v => v.at(18, 1), view: [2, -125, 10], ctl: 'outhaul', ends: [tr`Loose#rope`, tr`Tight#rope`],
      does: tr`The back bottom corner of the sail. The outhaul pulls on it.`, use: tr`Strap it close to the boom with a Velcro strap or a short rope, loose enough to still slide.` },
    { id: 'battens', name: tr`Battens`, src: [s((u, y) => [[.26, .65], [.49, .59], [.72, .51]].some(([q, p]) => Math.abs(y - q) < .034 && u > p), '(abs(y - .26) < .0085 && u > .70) || (abs(y - .49) < .0085 && u > .64) || (abs(y - .72) < .0085 && u > .56)')], at: v => v.at(17, 16), view: [4, -112, 4],
      does: tr`Thin strips in pockets that hold the back edge of the sail in shape.`, use: tr`Slide them in with the thin, bendy end towards the mast, and make sure the pocket holds them in.` },
    { id: 'window', name: tr`Window`, src: [s((u, y) => u > .1 && u < .61 && y > .06 && y < .235, 'length(max(abs(vec2((u - .36) / 2.0, y - .1475)) - vec2(.0775, .035), 0.0)) < .0225')], at: v => v.at(7, 5), view: [2.4, -100, 6],
      does: tr`Lets you see through the sail.`, use: tr`Look through it often for boats and buoys on the other side. Roll the sail instead of folding it, so the window does not crack.` },
    { id: 'vane', name: tr`Wind vane`, src: [{ in: 'VaneMount' }, { in: 'Vane' }], at: v => v.vane.position.clone(), view: [1.6, -65, 14],
      does: tr`A light arrow in front of the mast. It points to where the wind on the boat comes from.`, use: tr`Look at it when you turn and when you sail downwind, where the telltales help less. It shows the apparent wind, so it moves when you speed up.` },
    { id: 'tales', name: tr`Telltales`, src: [{ tales: 1 }], at: v => v.taleAt(2), view: [2.8, -95, 4],
      does: tr`Light strips of wool on both sides of the sail. They show how the wind flows over it. The far one shows faintly through the cloth.`, use: tr`Upwind, both should stream straight back. If the one on your side lifts, turn away from the wind. If the far one drops, turn towards it.` },

    { group: tr`Ropes` },
    { id: 'sheet', name: tr`Mainsheet`, src: [rope('sheet')], line: 1, at: v => v.lines.sheet[0].clone().lerp(v.lines.sheet[1], .5), view: [3.4, -138, 18], ctl: 'sheet', ends: [tr`Out#sheet`, tr`In#sheet`],
      does: tr`The rope you use the most. It pulls the sail in and lets it out.`, use: tr`Keep it in your hand all the time. Pull in to go upwind and let out to go downwind. In a gust, let some out to stay flat.` },
    { id: 'ratchet', name: tr`Ratchet block`, src: [
      hw('ratchet'), h('Steel', (x, y, z) => x > -.05 && x < .02 && Math.abs(z) < .06 && y > .24)
    ], at: v => v.lines.sheet[4].clone(), view: [1.2, -128, 26],
      does: tr`A pulley that turns one way and grips the other way. It takes a lot of the pull off your hand.`, use: tr`Switch it on when it is windy. Switch it off in light wind, so the rope can run out easily.` },
    { id: 'trav', name: tr`Traveller`, src: [
      rope('trav'), h('Rope', x => x < -1.36), h('BlackPlastic', x => x < -1.36 && x > -2.05)
    ], line: 1, at: v => v.lines.trav.clone(), view: [2, -150, 28],
      does: tr`The rope that crosses the back of the boat, over the tiller. The mainsheet slides along it from side to side.`, use: tr`Pull it very tight and lock it in its cleat. Then the boom can go down low and out to the side when you pull the sail in.` },
    { id: 'tblock', name: tr`Traveller block`, src: [hw('trav', 'trav2')], at: v => v.trav.position.clone(), view: [1.1, -140, 16], ctl: 'sheet', ends: [tr`Out#sheet`, tr`In#sheet`],
      does: tr`Two pulleys joined together. One runs along the traveller and the other carries the mainsheet.`, use: tr`It has to slide across by itself when you tack. If it sticks, check that the traveller is tight and not twisted.` },
    { id: 'vang', name: tr`Vang`, src: [
      rope('vang1', 'vang2'), hw('vfit', 'key', 'casc'), of('Boom', 'Steel', (x, y) => x < -.4 && x > -.7),
      of('Mast', 'Steel', (x, y) => y < .6)
    ], line: 1, at: v => v.lines.vang[0].clone().lerp(v.lines.vang[1], .5), view: [2.1, -112, 10], ctl: 'vang', ends: [tr`Loose#rope`, tr`Tight#rope`],
      does: tr`Pulls the boom down, so the sail keeps its shape when it is let out. Many people call it the kicker.`, use: tr`Loose in light wind, tight in strong wind. Ease it before you turn downwind: a tight vang makes the boat hard to turn, and in strong wind it can capsize you or bend the mast. Downwind, more vang is steadier, less is faster.` },
    { id: 'cunningham', name: tr`Cunningham`, src: [rope('cun1', 'cun2'), hw('cunUp', 'cunLow'), { ring: 0 }], line: 1, at: v => v.lines.cunningham[2].clone().lerp(v.lines.cunningham[3], .35), view: [2, -84, 14], ctl: 'cunningham', ends: [tr`Loose#rope`, tr`Tight#rope`],
      does: tr`Pulls the front edge of the sail down. That moves the power forward and lets the top of the sail open.`, use: tr`Leave it loose until there is too much wind. Pull it on hard when you cannot hold the boat flat. Always let it off downwind: in strong wind a tight one can roll you into a capsize or tear the sail.` },
    { id: 'outhaul', name: tr`Outhaul`, src: [
      rope('out1', 'out2', 'clew'), hw('out1', 'out2', 'out3'), of('Boom', 'BlackPlastic', (x, y) => y > .025 && x < -1), { ring: 1 }
    ], line: 1, at: v => v.boom.localToWorld(V(-2.3, .036, 0)), view: [3, -118, 20], ctl: 'outhaul', ends: [tr`Loose#rope`, tr`Tight#rope`],
      does: tr`Pulls the back corner of the sail along the boom. It makes the bottom of the sail flat or round.`, use: tr`Tight only in strong wind, looser in medium wind and looser still in light wind. Ease it when you turn downwind and tighten it again upwind.` }
  ];
  const LIST = PARTS.filter(p => p.id), GROUPS = PARTS.filter(p => p.group).map(p => p.group);
  { let g = ''; for (const p of PARTS) p.group ? g = p.group : p.in = g; }

  let G, S, fit = null, from = false, on = false, pick = null, over = null, want = {}, ctl = {}, seen = null, wander = true;
  const cam = { az: -128, el: 12, size: 1, to: null, T: null, off: [0, 0], free: [1, 1], zoom: 1, pan: [0, 0, 0], home: true };

  /* ---------- the room and the boat in it ---------- */
  /** A place to look at the boat out of the water: a coloured background, a lamp, a floor, and a boat of its own. The shop uses it too. */
  function studio(game, sky = [[0, '#0b3f4c'], [.55, '#2a7f8e'], [.72, '#1c6776'], [1, '#07303b']], ground = 0x3f9aa8) {
    const scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(30, 1, .05, 120), sun = V(-.45, .75, -.62).normalize();
    const c = document.createElement('canvas'); c.width = 8; c.height = 512;
    const g = c.getContext('2d'), f = g.createLinearGradient(0, 0, 0, 512); sky.forEach(q => f.addColorStop(...q));
    g.fillStyle = f; g.fillRect(0, 0, 8, 512);
    const bg = new THREE.CanvasTexture(c); bg.colorSpace = THREE.SRGBColorSpace; scene.background = bg;
    scene.environment = game.world.env; scene.environmentIntensity = .8;
    const light = new THREE.DirectionalLight(0xfff3e0, 3); light.position.copy(sun).multiplyScalar(16);
    light.target.position.set(0, 2, 0); light.castShadow = true; light.shadow.mapSize.set(2048, 2048);
    light.shadow.bias = -.0004; light.shadow.normalBias = .018;
    Object.assign(light.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 34 });
    scene.add(light, light.target);
    const r = document.createElement('canvas'); r.width = r.height = 256;
    const q = r.getContext('2d'), k = q.createRadialGradient(128, 128, 0, 128, 128, 128);
    [[0, '#fff'], [.45, '#999'], [1, '#000']].forEach(p => k.addColorStop(...p)); q.fillStyle = k;
    q.fillRect(0, 0, 256, 256);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
      color: ground, roughness: .9, transparent: true, alphaMap: new THREE.CanvasTexture(r), depthWrite: false
    }));
    floor.position.y = -.98; floor.receiveShadow = true; floor.renderOrder = -1; scene.add(floor);
    const view = new BoatView({ scene, sun, cam: eye, u: game.world.u }, game.models, { ...game.view.opt });
    view.wake.update = () => {};
    view.wake.mesh.visible = false; view.close = true;
    return { scene, eye, view, light, floor };
  }
  function build(game) {
    const { scene, eye, view, light, floor } = studio(game);
    view.g.children[1].visible = false;
    view.sailor.pose = function () {
      this.handA.set(-.12, .43, -.52); this.handF.set(-.22, .25, -.05);
    };   // nobody aboard: the extension lies on the side deck, the sheet on the floor
    view.taleAt = i => { const a = view.tales[i].m.geometry.attributes.position.array; return V(a[0], a[1], a[2]); };
    S = { scene, eye, view, light, floor, ray: new THREE.Raycaster(), solid: [], meshes: [], n: 0, own: {} };
    /* one shell per part: the same moving vertices, only its own triangles. Hidden until chosen, but always there to be tapped. */
    const u = S.u = { uA: { value: 1 }, uPad: { value: .003 } },
      mat = (ghost, cut) => new THREE.ShaderMaterial({ uniforms: { ...u, uG: { value: ghost ? .30 : 1 } }, transparent: true, depthTest: !ghost, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: 'uniform float uPad; varying vec3 vN; varying vec2 vU; void main(){ vU = uv; vN = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * uPad, 1.0); }',
      fragmentShader: `uniform float uA, uG; varying vec3 vN; varying vec2 vU; void main(){ ${cut ? `float u = vU.x, y = vU.y; if (!(${cut})) discard;` : ''} float n = length(vN), l = n > .01 ? .72 + .28 * abs(vN.z) / n : 1.0; gl_FragColor = vec4(vec3(1.0, .42, .13) * l, uA * uG); }` });
    S.mats = [mat(true), mat(false)];
    const shell = (p, mesh, keep, cut) => {
      const from = mesh.geometry, I = from.index, A = from.attributes.position, geo = new THREE.BufferGeometry(); let idx = I;
      if (keep) { idx = []; for (let t = 0; t < I.count; t += 3) { const v = [I.getX(t), I.getX(t + 1), I.getX(t + 2)]; if (keep(v, A)) idx.push(...v); } }
      geo.setIndex(idx); geo.setAttribute('position', A);
      if (from.attributes.normal) geo.setAttribute('normal', from.attributes.normal);
      if (cut) geo.setAttribute('uv', from.attributes.uv);
      geo.boundingSphere = new THREE.Sphere(V(0, 0, 0), 50);
      if (keep && mesh.parent.name === 'HullMesh')
        geo.boundingSphere.setFromPoints(idx.map(i => V().fromBufferAttribute(A, i)));   // the hull never changes shape, so its parts can be ruled out quickly
      const M = cut ? [mat(true, cut), mat(false, cut)] : S.mats;
      for (const m of M) {
        const o = new THREE.Mesh(geo, m); o.frustumCulled = false; o.visible = false; o.renderOrder = 5;
        o.position.copy(mesh.position); o.quaternion.copy(mesh.quaternion); o.scale.copy(mesh.scale);
        mesh.parent.add(o); p.shells.push(o); o.userData.part = p;
        if (m === M[1]) S.meshes.push(o);
      }
      if (geo.index.count === 0) console.warn('no such part:', p.id);
    };
    const meshes = o => { const a = []; o.traverse(m => m.isMesh && !m.userData.part && a.push(m)); return a; }, cloth = view.sail.children[0];
    const found = {};
    for (const n of ['HullMesh', 'Boom', 'Mast', 'Rudder', 'TillerExt', 'Daggerboard', 'VaneMount', 'Vane']) found[n] = meshes(view.g.getObjectByName(n));
    const centre = f => (v, A) => f((A.getX(v[0]) + A.getX(v[1]) + A.getX(v[2])) / 3, (A.getY(v[0]) + A.getY(v[1]) + A.getY(v[2])) / 3, (A.getZ(v[0]) + A.getZ(v[1]) + A.getZ(v[2])) / 3),
      uv = cloth.geometry.attributes.uv,
      patch = f => v => f((uv.getX(v[0]) + uv.getX(v[1]) + uv.getX(v[2])) / 3, (uv.getY(v[0]) + uv.getY(v[1]) + uv.getY(v[2])) / 3);
    for (const p of LIST) {
      p.shells = [];
      for (const q of p.src) {
        if (q.in) for (const m of found[q.in]) { if (!q.mats || q.mats.split(' ').includes(m.material.name)) shell(p, m, q.f && centre(q.f)); }
        else if (q.rope) for (const n of q.rope) shell(p, n === 'sleeve' ? view.sleeve.mesh : view.rope[n].mesh);
        else if ('cloth' in q) shell(p, cloth, q.cloth && patch(q.cloth), q.cut);
        else if (q.tales) for (const t of view.tales) shell(p, t.m); else if (q.hw) for (const n of q.hw) for (const m of meshes(view.hw[n])) shell(p, m); else shell(p, view.rings[q.ring]);
      }
      p.rank = p.big
        ? 0
        : 'cloth' in p.src[0]
          ? 1
          : ['mast', 'top', 'boom', 'luff', 'board', 'rudder', 'cockpit'].includes(p.id) ? 1 : 2;   // 2: small enough to need a generous tap
      const d = p.dot = document.createElement('i'); d.hidden = true; $('pdots').append(d);
    }
    S.solid = S.meshes.filter(m => ['hull', 'deck', 'sail'].includes(m.userData.part.id));
  }
  /** Sets the boat as the sliders say. Nothing blows it about, so only the parts that were moved move. */
  function rig(dt) {
    const v = S.view, b = v.b, k = RM ? 1 : 1 - Math.exp(-dt * 7), loose = {}; if (fit) { fit.pose(b, loose); want = loose; }
    for (const q in ctl) ctl[q] += ((want[q] ?? REST[q]) - ctl[q]) * k;
    Object.assign(b.ctl, ctl, { tiller: 0 }); P.sailShape(b.ctl, b.load, b.shape);
    if (!fit) b.boom = P.sheetLimit(ctl.sheet);
    b.rudder = -(ctl.tiller * 2 - 1) * 34 * D;
    v.update(b, dt, true); v.lines.trav = V(-1.62, .300, -.24); fit?.tick(dt);
  }

  /* ---------- finding what was tapped ---------- */
  const toRay = (x, y) => { const r = S.ray; r.setFromCamera(new THREE.Vector2(x / G.w * 2 - 1, 1 - y / G.h * 2), S.eye); return r; };
  function hit(x, y) {
    const a = toRay(x, y).intersectObjects(S.meshes, false);
    if (!a.length) return null;
    let best = a[0];
    for (const q of a) { if (q.distance > a[0].distance + .05) break; if (q.object.userData.part.rank > best.object.userData.part.rank) best = q; }
    return best.object.userData.part;
  }
  /** The part under the finger. Ropes and small fittings may be missed by a little, and the dots are always on top. */
  function find(x, y, touch) {
    let near = touch ? 24 : 13, got = null;
    for (const p of LIST) if (p.show) { const d = Math.hypot(p.sx - x, p.sy - y); if (d < near) { near = d; got = p; } }
    if (got) return got;
    const mid = hit(x, y); if (mid && mid.rank > 1) return mid;
    for (const r of touch ? [8, 16] : [6])
      for (let i = 0, n = touch ? 8 : 4; i < n; i++) {
        const a = i / n * 6.283, p = hit(x + Math.cos(a) * r, y + Math.sin(a) * r);
        if (p && p.rank > 1) return p;
      }
    return mid;
  }

  /* ---------- camera: turns around the chosen part, clear of the panel ---------- */
  const HOME = { size: [7.6, 5.4], at: () => V(-.35, 2.62, 0) };
  const REACH = [[-2.5, 2.3], [-.7, 5.6], [-1.6, 1.6]]; // how far the view can be moved from the middle of the boat, in metres
  const CLOSE = .6;                                     // how near a pinch can bring the camera, in metres
  /** A pinch begins: turn and zoom around what is between the fingers from now on, not the middle of the boat. The picture does not move. */
  function hold(x, y) {
    if (!cam.T) return; cam.to = null; cam.home = wander = false; const q = toRay(x, y).intersectObjects(S.meshes, false)[0]; if (!q) return;
    const f = S.eye.getWorldDirection(V()), deep = Math.max(.3, q.point.sub(S.eye.position).dot(f)), by = deep - cam.d * cam.zoom;
    cam.zoom = deep / cam.d; cam.pan = cam.pan.map((c, i) => c + f.getComponent(i) * by);
  }
  /** Moves the view by pixels, so the boat follows the fingers, and zooms around the point (x, y) between them. */
  function slide(dx, dy, x, y, s = 1) {
    if (!cam.T) return;
    const z = clamp(cam.zoom * s, Math.min(.3, CLOSE / cam.d, cam.zoom), Math.max(1.8, cam.zoom)), m = S.eye.matrixWorld.elements,
      px = 2 * Math.tan(15 * D) * cam.d / G.h, by = px * (cam.zoom - z), u = (x - G.w / 2 + cam.off[0]) * by - dx * px * z,
      v = (y - G.h / 2 + cam.off[1]) * by - dy * px * z;
    cam.zoom = z; cam.home = wander = false;
    for (const i of [0, 1, 2]) {
      const c = cam.T.getComponent(i); const at = c + cam.pan[i];
      cam.pan[i] = clamp(at + m[i] * u - m[4 + i] * v, Math.min(REACH[i][0], at), Math.max(REACH[i][1], at)) - c;
    }
  }
  function look(dt) {
    const aim = fit && fit.aim, e = S.eye, w = G.w, h = G.h, box = $('ppanel').getBoundingClientRect(), side = box.width < w * .7,
      k = RM || cam.jump ? 1 : 1 - Math.exp(-dt * 5), top = side ? 0 : $('phead').offsetHeight * .7;
    cam.jump = false;
    const free = side ? [box.left / w, 1] : [1, (box.top - top) / h], off = side ? [(w - box.left) / 2, 0] : [0, (h - box.top - top) / 2];
    for (const i of [0, 1]) { cam.free[i] += (free[i] - cam.free[i]) * k; cam.off[i] += (off[i] - cam.off[i]) * k; }
    const T = aim ? V(...aim[0]) : pick ? pick.at(S.view) : HOME.at(),
      z = aim ? aim[1] : pick ? [pick.view[0] * (pick.view[0] > 4 ? 1.1 : .95), pick.view[0]] : HOME.size, t = 2 * Math.tan(15 * D);
    if (!cam.T) cam.T = T.clone();
    cam.T.lerp(T, k);
    if (pick && pick.big && pick.id === 'sail') cam.T.lerp(HOME.at(), k);
    const d = Math.max(z[0] / (t * cam.free[1]), z[1] / (t * (w / h) * cam.free[0])); cam.d = cam.d === undefined ? d : cam.d + (d - cam.d) * k;
    if (cam.to) { cam.az += (cam.to[0] - cam.az) * k; cam.el += (cam.to[1] - cam.el) * k; } else if (wander && !RM && !pick) cam.az += dt * 5;
    if (cam.home) for (const i of [0, 1, 2]) cam.pan[i] -= cam.pan[i] * k;
    const a = cam.az * D, l = cam.el * D, r = cam.d * cam.zoom, C = cam.T.clone().add(V(...cam.pan));
    e.position.set(C.x + Math.cos(a) * Math.cos(l) * r, Math.max(-.85, C.y + Math.sin(l) * r), C.z + Math.sin(a) * Math.cos(l) * r);
    e.lookAt(C);
    e.aspect = w / h; e.setViewOffset(w, h, cam.off[0], cam.off[1], w, h); e.updateMatrixWorld();
  }
  /** Dots mark what can be tapped: only parts in sight, and never two on top of each other. */
  function dots() {
    if (fit) { for (const p of LIST) if (!p.dot.hidden) p.dot.hidden = true; $('ptag').hidden = true; return; }
    const w = G.w, h = G.h, e = S.eye, gap = TOUCH ? 34 : 26, box = $('ppanel').getBoundingClientRect(), head = $('phead').getBoundingClientRect(), taken = [];
    for (let i = 0; i < 4; i++) {
      const p = LIST[S.n++ % LIST.length], A = p.at(S.view), d = A.distanceTo(e.position), r = S.ray;
      r.set(e.position, A.clone().sub(e.position).normalize()); r.far = d - .09;
      p.clear = !r.intersectObjects(S.solid.filter(m => m.userData.part !== p), false).length; r.far = Infinity;
    }
    for (const p of LIST) {
      const A = p.at(S.view).project(e); p.sx = (A.x + 1) / 2 * w; p.sy = (1 - A.y) / 2 * h;
      p.can = A.z < 1 && p.sx > 12 && p.sy > 12 && p.sx < w - 12 && p.sy < h - 12
        && !(p.sx > box.left - 8 && p.sx < box.right + 8 && p.sy > box.top - 8 && p.sy < box.bottom + 8)
        && !(p.sy < head.bottom && p.sx < head.right && p.sx > head.left);
    }
    const line = [...LIST].sort((a, b) => (b === pick) - (a === pick) || !!b.show - !!a.show || b.rank - a.rank);
    for (const p of line) {
      const ok = p.can && (p === pick || p.clear && !taken.some(q => Math.hypot(q.sx - p.sx, q.sy - p.sy) < gap));
      if (ok) taken.push(p);
      p.show = ok; p.dot.hidden = !ok;
      if (ok) p.dot.style.transform = `translate(${p.sx.toFixed(1)}px,${p.sy.toFixed(1)}px)`;
      p.dot.className = p === pick ? 'on' : p === over ? 'over' : '';
    }
    const p = over && over !== pick && over.can ? over : pick && pick.can ? pick : null, t = $('ptag'); t.hidden = !p;
    if (p) {
      if (t.textContent !== p.name) t.textContent = p.name;
      const x = clamp(p.sx, t.offsetWidth / 2 + 8, w - t.offsetWidth / 2 - 8);
      t.style.transform = `translate(${x.toFixed(1)}px,${p.sy.toFixed(1)}px) translate(-50%,-190%)`;
    }
  }
  const TOUCH = matchMedia('(pointer: coarse)').matches;

  /* ---------- the panel ---------- */
  function light() { for (const p of LIST) { const v = p === pick || p === over; if (p.lit !== v) { p.lit = v; p.shells.forEach(o => o.visible = v); } } }
  function choose(p, still) {
    if (p === pick && p) return; pick = p; over = null; want = {}; wander = false; cam.zoom = 1; cam.home = true; light(); const B = $('pbody');
    if (!p) { cam.to = still ? null : [near(-128), 12]; list(); return; }
    seen.add(p.id); if (!still) cam.to = [near(p.view[1]), p.view[2]]; else cam.to = null;
    const c = p.ctl && Math.round(REST[p.ctl] * 100), hue = p.ctl && window.LINE_COLORS[p.ctl]; $('ppanel').className = 'pan one';
    B.innerHTML = `<h3 tabindex="-1">${p.name}</h3><p>${typeof p.does === 'function' ? p.does(S.view) : p.does}</p><h4>${tr`How to use it`}</h4><p>${p.use}</p>`;
    B.scrollTop = 0; $('pfoot').hidden = false; $('pwork').hidden = !p.ctl;
    if (p.ctl) {
      const s = $('pslide'), w = $('pwork'); [w.firstElementChild.textContent, w.lastElementChild.textContent] = p.ends;
      w.style.setProperty('--c', hue ? '#' + hue.toString(16).padStart(6, '0') : 'var(--sea)'); s.value = c;
      s.setAttribute('aria-label', tr`Try it: ${p.name}, ${low(p.ends[0])} to ${low(p.ends[1])}`);
      s.oninput = () => { want[p.ctl] = s.value / 100; };
    }
  }
  function list() {
    $('ppanel').className = 'pan all'; $('pfoot').hidden = $('pwork').hidden = true;
    $('pbody').innerHTML = `<h3 tabindex="-1">${TOUCH ? tr`Tap any part of the boat` : tr`Click any part of the boat`}</h3><p>${TOUCH ? tr`Drag to turn it. Use two fingers to move it and pinch to zoom.` : tr`Drag to turn it, drag with the right button to move it and scroll to zoom.`} ${tr`You can also pick a part here.`}</p><button id="prig"><b>${tr`Rig the boat`}</b> ${tr`Take it all apart and put it together again.`}</button>${GROUPS.map(g => `<h4>${g}</h4><div class="chips">${LIST.filter(p => p.in === g).map(p => `<button data-part="${p.id}"${seen.has(p.id) ? ' class="seen"' : ''}>${p.name}</button>`).join('')}</div>`).join('')}`;
    $('pbody').scrollTop = 0;
  }
  /** The bearing nearest to where the camera is, so it never swings the long way round. */
  const near = az => az + Math.round((cam.az - az) / 360) * 360;
  const step = n => choose(LIST[(LIST.indexOf(pick) + n + LIST.length) % LIST.length]);

  /* ---------- putting the boat together (js/rigup.js) ---------- */
  function rigUp(yes) {
    if (fit) fit.end();
    fit = null; $('pnext').textContent = tr`Next`; want = {}; pick = over = null; light(); const b = S.view.b;
    b.load = .45; b.aws = 5;
    for (const q of b.st) q.fill = 1;
    if (yes) { fit = new window.RigUp(S); aimed = null; fitted(); } else { $('phead').firstElementChild.textContent = tr`Boat parts`; choose(null); }
    $('pbody').querySelector('h3').focus({ preventScroll: true });
  }
  let aimed = null;
  /** Its panel, and the camera to the step. */
  function fitted() {
    $('phead').firstElementChild.textContent = tr`Rig the boat`; $('ppanel').className = 'pan one rig';
    $('pbody').innerHTML = fit.html(); $('pbody').scrollTop = 0; $('pwork').hidden = true; $('pfoot').hidden = false;
    $('pnext').hidden = !fit.now; $('pnext').textContent = tr`Next step`;
    const a = fit.aim; if (a !== aimed) { aimed = a; cam.to = [near(a[2]), a[3]]; cam.zoom = 1; cam.home = true; wander = false; }
    const lit = fit.now && LIST.find(p => p.id === fit.now.lit); for (const p of LIST) p.shells.forEach(o => { o.visible = p === lit; });
  }
  function tried(id) {
    const ok = fit.pick(id); fitted();
    if (ok) { $('pnext').focus({ preventScroll: true }); } else $('pbody').querySelector('.rigs button:not([disabled])')?.focus({ preventScroll: true });
  }
  function onward() { fit.ask(); fitted(); $('pbody').querySelector(fit.over ? 'h3' : '.rigs button').focus({ preventScroll: true }); }

  function hands() {
    const v = $('pview'), F = new Map(); let moved = 0, wide = 0, shift = false;
    const gap = () => { const [a, b] = [...F.values()]; return Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])); };
    v.onpointerdown = e => {
      v.setPointerCapture(e.pointerId); F.set(e.pointerId, [e.clientX, e.clientY]);
      shift = e.pointerType === 'mouse' && (e.button > 0 || e.shiftKey);
      if (F.size === 1)
        moved = 0;
      else { moved = 99; wide = F.size === 2 ? gap() : 0; if (wide) { const [a, b] = [...F.values()]; hold((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } }
    };
    v.onpointermove = e => {
      const f = F.get(e.pointerId); if (!f) { if (e.pointerType === 'mouse') S.mouse = [e.clientX, e.clientY]; return; }
      const dx = e.clientX - f[0], dy = e.clientY - f[1]; moved += Math.abs(dx) + Math.abs(dy); F.set(e.pointerId, [e.clientX, e.clientY]);
      if (F.size === 2) {
        const [a, b] = [...F.values()], n = gap();
        if (wide) slide(dx / 2, dy / 2, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, wide / n);
        wide = n;
      }
      else if (shift) slide(dx, dy, 0, 0);
      else if (moved > 6) { cam.to = null; wander = false; cam.az += dx * .35; cam.el = clamp(cam.el + dy * .3, -14, 82); }
    };
    v.onpointerup = e => {
      if (F.has(e.pointerId) && F.size === 1 && !shift && moved <= (e.pointerType === 'mouse' ? 6 : 12)) {
        const p = find(e.clientX, e.clientY, e.pointerType !== 'mouse');
        if (fit) ; else if (p) choose(p); else if (pick) choose(null);
      }
      F.delete(e.pointerId); wide = 0;
    };
    v.onpointercancel = e => { F.delete(e.pointerId); wide = 0; }; v.onpointerleave = () => { S.mouse = null; if (over) { over = null; light(); } };
    v.oncontextmenu = e => e.preventDefault();
    v.addEventListener('wheel', e => {
      e.preventDefault(); wander = false;
      cam.zoom = clamp(cam.zoom * Math.exp(e.deltaY * .0012), Math.min(.3, cam.zoom), Math.max(1.8, cam.zoom));
    }, { passive: false });
    $('pbody').onclick = e => {
      const r = e.target.closest('[data-step],[data-go],#prig');
      if (r) {
        r.id
          ? rigUp(true)
          : r.dataset.step
            ? tried(r.dataset.step)
            : r.dataset.go === 'again' ? rigUp(true) : (window.Parts.close(true), G.openLevel(window.LEVELS.findIndex(l => l.id === 'leave-and-land')));
        return;
      }
      const b = e.target.closest('[data-part]');
      if (b) { choose(LIST.find(p => p.id === b.dataset.part)); $('pbody').querySelector('h3').focus({ preventScroll: true }); }
    };
    $('pprev').onclick = () => step(-1); $('pnext').onclick = () => fit ? onward() : step(1);
    $('pall').onclick = () => fit ? rigUp(false) : choose(null); $('pback').onclick = () => window.Parts.close();
  }

  window.Parts = {
    LIST, studio,
    get on() { return on; },
    open(game, home, assemble) {
      from = home; $('pback').textContent = home ? tr`Main menu` : tr`Training`;
      G = game; if (!S) { build(game); hands(); seen = new Set(); }
      const v = S.view, o = game.view.opt; v.b = new P.Boat({ rig: game.me.rig.id, heading: Math.PI / 2 });
      Object.assign(v.b, { u: 0, aws: 5, load: .45, boom: .2, st: v.b.st.map(q => ({ ...q, fill: 1, sep: 0, dir: 1 })) });
      v.setNumber(o.number, o.nat); v.wear(o.kit);
      ctl = { ...REST }; pick = over = null; wander = true;
      Object.assign(cam, { az: -128, el: 12, to: null, zoom: 1, pan: [0, 0, 0], home: true, T: null, d: undefined, jump: true });
      S.light.castShadow = game.world.light.castShadow; S.scene.environment = game.world.env;
      $('levels').hidden = true; $('parts').hidden = false; on = true; list(); light(); game.sound.hush();
      if (assemble) { rigUp(true); return; }
      $('pbody').querySelector('h3').focus({ preventScroll: true });
    },
    close(quiet) {
      if (fit) { fit.end(); fit = null; $('pnext').textContent = tr`Next`; $('phead').firstElementChild.textContent = tr`Boat parts`; }
      on = false; $('parts').hidden = true;
      if (!from && !quiet) G.openSchool(true);
    },
    key(e) {
      if (fit) {
        if (e.code === 'Escape') rigUp(false);
      } else if (e.code === 'Escape') pick ? choose(null) : this.close(); else if (e.target.id !== 'pslide' && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
        e.preventDefault(); step(e.code === 'ArrowRight' ? 1 : -1);
      }
    },
    frame(dt) {
      rig(dt); look(dt); S.rest = (S.rest || 0) - dt;
      if (S.mouse && !TOUCH && !fit && S.rest <= 0) {
        S.rest = .08; const p = find(...S.mouse); S.mouse = null;
        if (p !== over) { over = p; light(); $('pview').style.cursor = p ? 'pointer' : ''; }
      }
      S.t = (S.t || 0) + dt; const p = pick || over;
      if (p) {
        S.u.uA.value = (p.big ? .42 : 'cloth' in p.src[0] ? .62 : .92) * (RM ? 1 : .86 + .14 * Math.sin(S.t * 4));
        S.u.uPad.value = p.line || p.src[0].rope ? .004 : .0015;
      }
      dots(); const r = G.renderer; r.shadowMap.needsUpdate = true; r.render(S.scene, S.eye);
    },
    choose, find, rigUp, state: () => ({ pick, over, S, cam, ctl, fit })
  };
})();
