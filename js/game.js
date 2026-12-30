/* Game loop, input, instruments, trim coach, racing and sound. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, lerp, smooth, wrap, D, KN } = P, $ = id => document.getElementById(id);
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CONTROLS = [
    { id: 'sheet', name: tr`Mainsheet`, short: tr`Sheet#button`, tip: tr`Boom angle. The last bit pulls the boom down and closes the leech.` },
    { id: 'vang', name: tr`Vang`, short: tr`Vang#button`, tip: tr`Holds the boom down: less twist, more mast bend, flatter sail.` },
    { id: 'cunningham', name: tr`Cunningham`, short: tr`Cunn.`, tip: tr`Luff tension: pulls the draft forward and opens the head.` },
    { id: 'outhaul', name: tr`Outhaul`, short: tr`Outhaul#button`, tip: tr`Foot tension: depth of the bottom third.` },
    { id: 'hike', name: tr`Hiking`, short: tr`Hike#button`, tip: tr`Body weight to windward. Moving it turns automatic hiking off.` },
    { id: 'board', name: tr`Daggerboard`, short: tr`Board#button`, tip: tr`Down to go upwind, part up when running.` }
  ];
  /** The two keys that work a line, more first, and how to say so. In hand: the line was clicked, so the mainsheet keys work it. Up lifts the daggerboard, although up is more on a rope. */
  const keysOf = (id, inHand) => id === 'sheet' || inHand ? ['in', 'out'] : [id + '+', id + '-'];
  const hintOf = (id, inHand) => {
    const [a, b] = keysOf(id, inHand).map(k => Keys.of(k));
    return id === 'sheet'
      ? tr`${a} in, ${b} out`
      : id === 'hike'
        ? tr`${a} out, ${b} in`
        : id === 'board' ? inHand ? tr`${a} up, ${b} down` : tr`${a} down, ${b} up` : inHand ? tr`${a} tighter, ${b} looser` : tr`${a} on, ${b} off`;
  };
  const SIT = .4;                                                   // hiking by hand: sitting upright on the side deck
  const TOUCH = matchMedia('(pointer: coarse)').matches;            // no keyboard to hand: the mainsheet stays out, ready for a thumb
  const lineOf = id => CONTROLS.find(c => c.id === id), colour = id => '#' + (window.LINE_COLORS[id] ?? 0x5d6b70).toString(16).padStart(6, '0');
  function targetSpeed(kn, twa, rig) {
    const T = window.TARGETS, K = T.kn[rig ? rig.id : '7'], f = (a, v) => {
      v = clamp(v, a[0], a[a.length - 1]); let i = 0;
      while (i < a.length - 2 && v > a[i + 1]) i++;
      return [i, (v - a[i]) / (a[i + 1] - a[i])];
    };
    const [i, u] = f(T.winds, kn), [j, v] = f(T.angles, Math.abs(twa) / D);
    return lerp(lerp(K[i][j], K[i][j + 1], v), lerp(K[i + 1][j], K[i + 1][j + 1], v), u);
  }

  /** How much of her speed takes a close-hauled boat towards the starting line, with the wind as it blows now: more when a shift lets her point at the line, less when it heads her. */
  const towards = (b, wind) => { const up = wind.dir(b.x); return .93 * Math.max(.3, Math.cos(up - (Math.sign(wrap(up - b.heading)) || 1) * 45 * D)); };
  /** The current where a boat is, and her speed close-hauled: what Course.route() has to know. Null in still water. */
  const tide = (wind, b) => {
    if (!wind.flow) return null;
    const f = wind.stream(b.x);
    return { x: f[0], z: f[1], v: Math.max(1, targetSpeed(wind.now * KN, 45 * D, b.rig) / KN) };
  };
  /** Seconds a boat needs from here to the starting line, close-hauled: the way upwind at her speed for this wind, and what she loses while she gets going. */
  function toLine(b, wind) {
    const v = Math.max(.4, targetSpeed(wind.now * KN, 45 * D, b.rig) / KN), kn = wind.now * KN * b.rig.k;
    return Math.max(0, b.z) / Math.max(.2, towards(b, wind) * v - (wind.flow ? wind.stream(b.x)[1] : 0)) + (clamp(9.4 - .4 * kn, 4, 7.2) + Math.max(0, 8 - kn) * .9) * clamp(1.05 - b.u / v, 0, 1);
  }
  /** In light wind the boats wait nearer to the line, or they would not reach it by the gun. */
  const nearer = wind => clamp(wind.mean * KN / 10, .5, 1);
  /** Where you wait for the start: from here a boat close-hauled on starboard tack crosses the line about its middle. The boats of an online race wait side by side, by their place in the room. */
  const waiting = (wind, slot) => { const z = 52 * nearer(wind); return upstream(wind, (slot === undefined ? 3 : -27 + slot * 11) + z + 6, z); };
  /** A current carries a waiting boat away: a good place is as far up the stream as she drifts until the gun. */
  const upstream = (wind, x, z) => { const f = wind.flow; return f ? [x - f.x * 44, Math.max(14, z - f.z * 32)] : [x, z]; };

  /* ---------- a rival: same physics, simple tactics ---------- */
  class Rival {
    /** level and tough: how well she sails, see js/fleet.js. */
    constructor(i, wind, rig, level, tough) {
      const how = this.how = Fleet.skill(i, level, tough), [at, back] = Fleet.SLOTS[i], z = back * nearer(wind),
        [x0, z0] = upstream(wind, at + z * 1.05 + 12, z);
      this.name = Fleet.BOATS[i][0]; this.i = i;
      this.b = new P.Boat({ x: x0, z: z0, heading: wind.from - 62 * D, skill: how.hike, rig });
      this.spot = [this.b.x, this.b.z];
      this.b.wear = Fleet.worn(how.old); this.b.settle(wind.from); this.leg = 0; this.done = 0; this.missed = 0;
      this.wear = false; this.trim = how.trim; this.lane = {}; this.keen = how.keen; this.join = how.join;
    }
    act(dt, wind, t, race) {
      const C = race.C, b = this.b, c = b.ctl; b.tug = b.past > 36;
      const up = wind.dir(b.x), U = race.ump, me = this.i + 1, others = U ? U.boats.filter((q, i) => i !== me && !q.o.gone).map(q => q.b) : [];
      const g = P.rigGuide(wind.now * KN, b.twa, b.rig), T = tide(wind, b);
      for (const k in g) c[k] += clamp(g[k] * (k === 'board' ? 1 : this.trim) - c[k], -.3 * dt, .3 * dt);
      if (b.capsized) { if (b.capsized > 3) b.rightUp(); return; }
      const mill = t < -46 && race.office ? this.mill(b, up, t) : null;
      // luff below the line, then sheet in so as to cross it just after the gun, and ease again if that would be too soon
      if (t < 0 && mill === null) {
        this.go = -t + this.how.late - toLine(b, wind) < (this.go ? 1.5 : 0);
        this.way = Course.route(C, this, b, up, true, undefined, 0, false, T); const a = Course.along(this.way, 7);
        const turned = Math.abs(wrap(b.heading - up + 62 * D)) < 40 * D;
        c.autoSheet = !turned || this.go && b.z > (.3 - t) * 1.12 * (towards(b, wind) * b.u - (T ? T.z : 0));
        if (!c.autoSheet) c.sheet += clamp((b.u < .4 ? .5 : .15) - c.sheet, -dt, .5 * dt);
        P.helm(b, this.clear(U, this.go ? a ? a[2] : up - 45 * D : up - 62 * D, up, dt));
        return;
      }
      if (this.dnf || this.done && t - this.done > 9) {
        c.autoSheet = false; c.sheet = Math.max(.15, c.sheet - dt); P.helm(b, this.clear(U, up - 62 * D, up, dt));
        return;
      }   // finished, or out of time: wait to one side
      c.autoSheet = true;
      let hd;
      if (mill !== null) { hd = mill; if (this.i % 3 === 1) { c.autoSheet = false; c.sheet += clamp(.42 - c.sheet, -dt, dt); } }
      else if (this.done) {
        const f = C.legs[C.legs.length - 1]; hd = Math.atan2(f.n[0], -f.n[1]);
        if (Math.abs(wrap(hd - up)) < 44 * D) hd = up + (Math.sign(wrap(b.heading - up)) || 1) * 44 * D;
      }
      else {                                                        // the same way round the player is shown, each with their own idea of when to tack
        this.look = (this.look ?? 0) - dt;
        if (this.look <= 0) {
          this.look = .15;
          const L = Tactics.advise(this.beat(C, wind) ? wind.plan : null, this.lane, b, C.legs[this.leg].c, up, wind.from, t, this.keen);
          this.way = Course.route(C, this, b, up, false, L.wide, L.mid + this.gut(wind.plan), L.flip && t > 9, T);
        }
        const a = Course.along(this.way, 7) || Course.along(this.way, 1);
        hd = a ? this.way[a[3]][3] ?? Course.steer(a[2], Math.max(1.2, b.u), T) : b.heading;
        if (Math.abs(wrap(hd - up)) < 60 * D) hd += (Math.sign(wrap(hd - up)) || 1) * (this.i % 3) * .8 * D;
        if (this.how.wander) hd += this.how.wander * Fleet.swing(this.i, t);
        if (!this.leg && t < 7 + this.i % 3 * 2 && Math.abs(b.x) < 40)
          hd = up + (Math.sign(wrap(b.heading - up)) || 1) * 44 * D;      // just started: first get up to speed
      }
      const round = Rules.spin(this, b, others, t, U && U.C.floats.map(f => f.p).concat([U.C.boat]));
      if (round !== null) { this.irons = 0; this.missed = 0; b.assist = Math.abs(b.twa) < 45 * D ? 1 : 0; P.helm(b, round); return; }      // a penalty to take
      hd = this.call(U, hd, up, t) ?? this.clear(U, hd, up, dt);
      /* a tack that will not go through: bear away and gybe round instead */
      const want = Math.sign(wrap(up - hd)), on = Math.sign(b.twa);
      if (this.wear) { if (on === want) this.wear = false; else hd = b.heading - on * .9; }
      else if (on !== want && Math.abs(b.twa) < 85 * D) {
        this.missed += dt;
        if (this.missed > (wind.now < 4.5 ? 11 : 6.5)) { this.wear = true; this.missed = 0; }
      }
      else this.missed = Math.max(0, this.missed - dt * 2);
      /* stopped head to wind: ease the sheet and fall off until the boat moves again */
      const A = Math.abs(b.twa); if (b.u < .3 && A < 40 * D) this.irons = on || 1; else if (b.u > .9 || A > 75 * D) this.irons = 0;
      b.assist = this.irons ? 1 : 0;
      if (this.irons) { c.autoSheet = false; c.sheet += clamp((A < 45 * D ? .2 : .6) - c.sheet, -.8 * dt, .4 * dt); hd = up - this.irons * 72 * D; }
      P.helm(b, hd - b.leeway * .7);
    }
    /** A long wait for the start: up and down behind the line like everybody else, and back to her own place in time. Returns a heading, or null when she is there. */
    mill(b, up, t) {
      const [x, z] = this.spot, right = b.x > x + 14, d = Math.hypot(x - b.x, z - b.z), way = this.way_ ??= this.i % 2 ? 1 : -1, end = 34 + this.i % 4 * 9;
      // she has to come to her place from the right, on starboard tack, the way she will start
      this.back ||= -t - 46 < (right ? d : x + 24 - b.x + d * .3 + 22) / 1.7 + 12;
      if (this.back) {
        if (d < 6 && this.home_) return null; if (b.x > x + 22) this.home_ = true;
        if (!this.home_) return up + (88 - clamp((b.z - z - 7) * 3, -30, 34)) * D;
        if (b.x < x - 4) { this.home_ = d < 14; return this.home_ ? null : up + 80 * D; }
        return up - clamp(Math.abs(wrap(Math.atan2(x - b.x, -(z - b.z)) - up)) / D, 55, 120) * D;
      }
      if (b.x * way > end + 6) this.way_ = -way;
      return up + this.way_ * (90 - clamp((b.z - z - 4) * 2.2, -28, 30)) * D;                      // reaching, and a little higher or lower to stay in her lane
    }
    /** Rule 20. Somebody has called for room to tack: she tacks as well, or answers "You tack" when she is far enough away to let the other one pass. Stuck herself, she calls. Returns a heading while a tack is to be made at once. */
    call(U, hd, up, t) {
      if (!U || this.done || U.only) return null; const me = this.i + 1, b = this.b, H = U.asked(me), s = Math.sign(b.twa) || 1;
      if (this.over) { if (t > this.over.end || b.capsized) this.over = null; else return up + this.over.side * 45 * D; }
      const go = () => { this.over = { side: s, end: t + 7 }; this.missed = 0; return up + s * 45 * D; };
      if (H) {
        if (t - H.t < .7 + this.i % 3 * .4) return null;                                                       // she has to hear it first
        const q = U.boats[H.by].b; if (Math.hypot(q.x - b.x, q.z - b.z) > 9 && this.slow !== true) { U.answer(me); return null; }
        if (U.beside(me).length && !U.called(me)) U.hail(me, true); return go();                               // passes it on to the next boat to windward
      }
      const C = U.called(me); if (C) return C.state === 'asked' ? null : go();
      if ((this.slow || Math.abs(this.dodge || 0) > .6) && t > 15 && t - (this.cried ?? -99) > 25 && U.may(me) >= 0) { this.cried = t; U.hail(me); }
      return null;
    }
    /** Not everybody reads the wind the same way: some have a favourite side. */
    beat(C, w) { return this.ok && Tactics.upwind(this.leg ? C.legs[this.leg - 1].c : C.start.c, C.legs[this.leg].c, w.from); }
    gut(q) { return q && this.i ? (this.gut_ ??= (Math.sin(q.seed * 91.7 + this.i * 57) * 30) * (1 - this.keen)) : 0; }
    /** The heading she wants, changed to keep clear of the others. Whoever makes her dodge although she is in the right has broken a rule, touch or not. */
    clear(U, hd, up, dt) {
      if (!U || this.done) return hd; this.see = (this.see ?? this.i % 3 * .05) - dt; const b = this.b, me = this.i + 1;
      if (this.see <= 0) {
        this.see = .15; const a = Rules.avoid(U, me, hd, up); this.dodge = wrap(a.hd - hd); this.slow = a.slow;
        if (!a.hard && Math.abs(this.dodge) > .15 && P.hulls(b, U.boats[0].b)[0] < .9) U.touch(me, 0, true);
      }
      if (this.slow) { b.ctl.autoSheet = false; b.ctl.sheet = Math.max(.25, b.ctl.sheet - 1.2 * dt); } return hd + (this.dodge || 0);
    }
  }

  /** The name under which this device keeps the coins that are not in the log (js/shop.js). A new player on the same device gets a new one. */
  const freshWallet = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  /* lines that can look after themselves; touching one by hand takes it back */
  const AUTO = { sheet: 'autoSheet', vang: 'autoVang', cunningham: 'autoCunningham', outhaul: 'autoOuthaul', hike: 'autoHike' };
  /* what the player can change about the screen; null means pick by screen size */
  const UI = {
    gfx: 'auto', sharp: 100, shadow: true, mirror: true, style: null, size: null, rope: null, pad: 100, solid: 100, flip: false,
    look: 'turn', tilt: false, tilt0: 0, club: null, hide: ['route'], lay: null, keys: {}, signs: {}, snd: false, vol: {}, awake: true,
    buzz: true, faults: true, text: null, hc: null, v: 2
  };      // v: settings from before the arrows were off by default have none
  // what Auto knows about each scene, and where that is kept: on this device only
  const SCENES = ['sea', 'race', 'club', 'map'], DETAIL = 'catspaw-detail';
  const GFX = {
    low: { sharp: 50, shadow: false, mirror: false }, medium: { sharp: 70, shadow: true, mirror: true },
    high: { sharp: 100, shadow: true, mirror: true }
  };
  const WINDS = [[6, tr`Light#wind`], [11, tr`Steady#wind`], [16, tr`Fresh#wind`], [21, tr`Strong#wind`]];
  const PARTS = [
    ...CONTROLS.map(c => [c.id, c.name]), ['guide', tr`Set for me`], ['air', tr`Wind dial`], ['cuts', tr`Sail from above`],
    ['details', tr`Speed details`], ['route', tr`Yellow arrows in races`]
  ];

  /** On a result: the coins it brought, and what is in the purse now. */
  const won = (e, n, g, note = '') => {
    e.hidden = !n;
    if (n)
      e.innerHTML = `${window.Shop.COIN}<span><b>${tr`You won ${window.Shop.coins(n)}`}</b><small>${[note, tr`You have ${window.Shop.coins(window.Shop.purse(g))} to spend in the shop`].filter(Boolean).join('. ')}</small></span>`;
  };

  class Game {
    constructor(models) {
      this.models = models;
      const r = this.renderer = new THREE.WebGLRenderer({ canvas: $('sea'), antialias: true, powerPreference: 'high-performance' });
      r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .92; r.shadowMap.enabled = true;
      r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = true;
      r.debug.checkShaderErrors = /^(localhost|127\.)/.test(location.hostname);      // asking after every shader makes the start slower
      this.scale = Math.min(devicePixelRatio || 1, 2);
      this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(46, 1, .12, 6000);
      this.world = new World(r, this.scene); this.world.cam = this.cam; this.world.addCoast(models);
      this.wind = new P.Wind(11, 0); this.wind.t = 20; this.sea = new P.Sea(this.wind);
      this.me = new P.Boat({ x: 30, z: 60, heading: -46 * D, rig: '6' }); this.me.settle(0); this.me.u = 2;
      this.view = new BoatView(this.world, models, { number: '218604', nat: '', rig: '6', accent: 0xc93a16, accentCss: '#c93a16' });
      this.rivals = []; this.pool = Fleet.BOATS.map(b => b.slice(1));
      this.placeCourse(); this.sound = new window.Sound(); this.sound.heard = () => this.hearing(); this.keys = {};
      this.steer = 0; this.time = 0; this.cams = { mode: 0, az: 0, el: 0, zoom: 1, h: this.me.heading };
      this.eye = new THREE.Vector3(); this.look = new THREE.Vector3();
      this.assist = { coach: true, push: false }; this.acc = 0; this.fps = 60; this.trail = []; this.stars = {};
      this.bests = {}; this.profile = {}; this.log = []; this.trip = { m: 0, v: 0 }; this.visits = 0; this.gain = {};
      this.have = {}; this.wallet = freshWallet();
      Object.assign(this.me.ctl, P.rigGuide(11, 46 * D, this.me.rig), {
        sheet: .84, autoHike: true, autoVang: false, autoCunningham: false, autoOuthaul: false
      });
      this.ui = { ...UI, hide: [...UI.hide], vol: {} }; window.Looks.begin(this); this.buildUI(); this.buildSettings();
      this.restore(); this.applyUI(); this.resize(); $('lighter').hidden = !window.Files.light;
      if (TOUCH) this.openRope('sheet', true);
      addEventListener('resize', () => { this.applyGfx(); this.resize(); });
      new ResizeObserver(() => this.resize()).observe($('sea'));
      this.renderer.domElement.addEventListener('webglcontextrestored', async () => {
        this.blank = true; this.world.revive(); await Promise.race([window.Files.refill(), new Promise(r => setTimeout(r, 8000))]);
        this.blank = false; window.Marina.revive?.();
      });      // nothing is drawn until the pictures are back: it would be black
      this.last = performance.now(); requestAnimationFrame(t => this.frame(t));
    }
    /* ---------- main menu: the boat sails itself behind it ---------- */
    goHome() {
      this.mustering = null; this.unscout(); window.Rooms?.leave(); this.leaveLevel();
      if (this.race) this.endRace();
      this.setPlace(null); this.mood = 0; this.sky(); this.menu(false); this.settings(false); this.setPause(false);
      $('card').hidden = true; this.keys = {}; this.sitUp(); this.hover(true); this.pad = undefined;
      this.turn = undefined;
      this.home = { sheet: this.me.ctl.sheet, side: Math.sign(this.me.twa) || 1, a: 0 }; this.cams.blend = 0; if (this.me.capsized) this.launchBoat();
      window.Shop.show(this); document.body.classList.add('home'); $('home').hidden = false; $('over').hidden = true;
      this.boxes(); window.Hello?.next(this); window.Ashore?.arrive(this);
    }
    /** Where the boat sails: a destination of js/places.js, or the home waters. Its own shores (js/shores.js) appear as soon as they are read, and without a connection the usual coast is there.
     *  kn: free sailing there, in so many knots. What the player had set for home comes back afterwards. */
    setPlace(p, kn) {
      p = p || null;
      {
        const F = p && kn && RACES.find(r => r.at === p.id && r.flow)?.flow;
        this.wind.flow = F ? Tactics.stream(F, F.tide && Math.random() < .5 ? -1 : 1, .65 + .35 * Math.random()) : null;
      }
      if (this.stay) { this.wind.gust = this.wind.chop = 1; const k = this.stay; this.stay = 0; this.setWind(k); }
      if (p && kn) { this.stay = Math.round(this.wind.mean * KN); this.wind.gust = p.gust; this.wind.chop = p.chop; this.setWind(kn); }
      if (p === (this.at || null)) return;
      this.at = p; this.world.setLand(null, !!p);
      if (p) {
        const q = this.scout(p); this.ahead = null;
        q.then(L => {
          if (this.at === p) this.world.setLand(L); else L.dispose();
        }, e => { console.warn('shores:', e); if (this.at === p) this.world.setLand(null); });
      }
    }
    launchBoat() {
      const m = this.me; m.reset(30, 60, this.wind.from - 46 * D); m.settle(this.wind.from); m.u = 2; this.turn = undefined;
      this.view.wake.clear(); this.cams.h = m.heading;
    }
    /** race: { C, net } to race, 'level' for a lesson, false to sail freely: at a destination (js/places.js) with so many knots, or on the home waters. */
    setSail(race, place, kn) {
      const H = this.home;
      if (!H) return;
      this.prime = null; window.Atlas?.close(true); this.arrivals(true);
      if (!race) this.mood = Math.random();
      if (!race || race === 'level') this.setPlace(race ? null : place, kn);
      if (!race) this.sky();
      this.settings(false); $('card').hidden = true; this.home = null; window.Ashore?.leave(); this.me.assist = 0;
      this.course = undefined;
      if (!this.me.ctl.autoSheet) this.me.ctl.sheet = H.sheet;
      document.body.classList.remove('home'); $('home').hidden = true; document.activeElement?.blur?.();
      const c = this.cams; c.mode = 0; c.az = c.el = 0; c.zoom = 1; $('cam').textContent = tr`Chase view`;
      if (race === 'level') return;
      const [ox, oz] = [this.me.x, this.me.z]; $('regattas').hidden = true;
      if (race)
        this.startRace(race.C, race.net, race.how);
      else {
        this.launchBoat();
        if (!this.me.ctl.autoSheet) this.me.ctl.sheet = this.me.idealSheet();
        if (place)
          this.say(tr`${place.name}. The wind is ${window.Atlas.from(place.from)}, ${kn} knots`, 6);
        else this.say(TOUCH
          ? tr`Drag the red grip to steer, the rope to trim`
          : tr`${Keys.of('left')} and ${Keys.of('right')} to steer, ${Keys.of('in')} and ${Keys.of('out')} for the mainsheet`, 6);
        this.nag();
      }
      if (this.homeCam)
        for (const v of this.homeCam.slice(0, 2)) {
          v.x += this.me.x - ox; v.z += this.me.z - oz;
        }   // the swing in starts beside the boat, wherever it was put
      c.jump = 1; c.blend = RM ? 0 : 1; c.first = null;
    }
    /** A boat that wants looking after says so, once, when the way out is clear. */
    nag() {
      const n = Math.round(window.Care.slower(this));
      if (this.assist.coach && n >= 4)
        setTimeout(() => {
          if (!this.home && !this.race && !this.level && this.msgT <= 0)
            this.say(tr`Dirt and wear make the boat about ${n}% slower. Look after her in the boathouse`, 7);
        }, 8000);
    }
    demo(dt) {
      const H = this.home, b = this.me, far = Math.hypot(b.x, b.z) > 260, out = Math.sin(this.wind.from - H.side * 75 * D) * b.x > 0;
      if (far && out) H.side *= -1;
      P.helm(b, this.wind.from - H.side * 75 * D); b.assist = Math.abs(b.twa) < 55 * D ? 1 : 0;
      b.ctl.sheet += clamp(b.idealSheet() - b.ctl.sheet, -.9 * dt, .55 * dt);
      if (b.capsized) this.launchBoat();
    }

    /* ---------- settings: every change shows straight away on the controls behind the sheet ---------- */
    buildSettings() {
      const row = (k, name, min, max) => `<label class="slide"><span>${name}</span><output id="o-${k}"></output><input type="range" id="u-${k}" min="${min}" max="${max}" step="5"></label>`;
      const seg = (k, name, opts) => `<div class="seg" role="radiogroup" aria-label="${name}"><span>${name}</span><div>${opts.map(([v, n]) => `<button role="radio" data-k="${k}" data-v="${v}">${n}</button>`).join('')}</div></div>`;
      $('setui').innerHTML = seg('style', tr`Trim buttons`, [['full', tr`Full#buttons`], ['compact', tr`Compact#buttons`]]) + row('size', tr`Button size`, 60, 130) + row('rope', tr`Rope size`, 60, 130) + row('pad', tr`Steering size`, 70, 140) + row('solid', tr`Panel solidity`, 35, 100) + seg('flip', tr`Buttons on the`, [['0', tr`Left#side`], ['1', tr`Right#side`]]) + `<div class="thumb">${seg('look', tr`Swipe left to look`, [['turn', tr`Left#look`], ['drag', tr`Right#look`]])}<p>${tr`In the club and while sailing. Up and down follow along.`}</p></div>`;
      $('setgfx').innerHTML = seg('gfx', tr`Quality`, [
        ['auto', tr`Auto#quality`], ['low', tr`Low#quality`], ['medium', tr`Mid#quality`], ['high', tr`High#quality`]
      ]) + row('sharp', tr`Sharpness`, 40, 100) + seg('shadow', tr`Shadows`, [['0', tr`Off#shown`], ['1', tr`On#shown`]]) + seg('mirror', tr`Reflections`, [['0', tr`Off#shown`], ['1', tr`On#shown`]]) + '<p id="gfxnow"></p>';
      $('u-sharp').addEventListener('input', e => this.setGfx('sharp', +e.target.value));
      $('setgfx').addEventListener('click', e => {
        const b = e.target.closest('[data-k]');
        if (b) this.setGfx(b.dataset.k, b.dataset.k === 'gfx' ? b.dataset.v : b.dataset.v === '1');
      });
      $('setread').innerHTML = seg('text', tr`Text size`, [['100', tr`Normal#text`], ['115', tr`Large#text`], ['130', tr`Largest#text`]])
        + seg('hc', tr`Strong contrast`, [['0', tr`Off#shown`], ['1', tr`On#shown`]]);
      $('setread').addEventListener('click', e => {
        const b = e.target.closest('[data-k]');
        if (!b) return;
        const k = b.dataset.k; this.ui[k] = k === 'hc' ? b.dataset.v === '1' : +b.dataset.v; this.applyUI();
        this.save();
      });
      $('setmenu').innerHTML = seg('club', tr`Main menu`, [['1', tr`3D club`], ['0', tr`Simple#menu`]]) + `<p>${tr`The 3D club loads about 14 MB the first time, 9 MB on a phone. A slow phone runs the simple menu more smoothly.`}</p>`;
      $('setmenu').addEventListener('click', e => {
        const b = e.target.closest('[data-k]');
        if (!b) return;
        this.ui.club = b.dataset.v === '1'; window.Files.light = false; $('lighter').hidden = true; this.applyUI(); this.save(); window.Ashore?.choice();
      });
      $('setshow').innerHTML = PARTS.map(([k, n]) => `<label class="p-${k}"><input type="checkbox" data-part="${k}">${n}</label>`).join('');
      $('setsnd').innerHTML = window.Sound.PARTS.map(([k, n]) => row('v-' + k, n, 0, 100)).join('') + `<p>${tr`Browsers let a page make sound only after the first tap or key. On an iPhone the switch on the side mutes the game too.`}</p>`;
      for (const [k] of window.Sound.PARTS) {
        $('u-v-' + k).addEventListener('input', e => { this.sound.setLevel(k, +e.target.value); this.applyUI(); });
        $('u-v-' + k).addEventListener('change', () => this.sample(k));
      }
      $('a-snd').addEventListener('change', e => { this.setSound(e.target.checked); if (e.target.checked) this.sample('race'); });
      for (const k of ['size', 'rope', 'pad', 'solid']) $('u-' + k).addEventListener('input', e => { this.ui[k] = +e.target.value; this.applyUI(); });
      $('setui').addEventListener('click', e => {
        const b = e.target.closest('[data-k]');
        if (!b) return;
        const k = b.dataset.k, v = k === 'flip' ? b.dataset.v === '1' : b.dataset.v;
        if (k === 'flip' && v !== this.ui.flip) window.Arrange.mirror(this);
        this.ui[k] = v; this.applyUI();
      });
      $('setlay').onclick = () => window.Arrange.open(this);
      $('setwho').onclick = () => { $('setdone').click(); window.Shop.open(this, 'who'); };
      $('setshow').addEventListener('change', e => {
        const k = e.target.dataset.part, h = new Set(this.ui.hide); e.target.checked ? h.delete(k) : h.add(k);
        this.ui.hide = [...h];
        if (this.line && h.has(this.line.id)) this.stowRope();
        this.applyUI();
      });
      $('reset').onclick = () => this.resetTab();
      const tabs = [...$('settabs').children]; $('settabs').onclick = e => { const b = e.target.closest('[role=tab]'); if (b) this.showTab(b.id.slice(2)); };
      $('settabs').addEventListener('keydown', e => {
        const i = tabs.indexOf(e.target), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (i < 0 || n === undefined) return;
        e.preventDefault(); const b = tabs[(n + tabs.length) % tabs.length]; this.showTab(b.id.slice(2)); b.focus();
      });
      this.showTab('sail');
      $('setdone').onclick = () => this.settings(false); $('set').onclick = $('set2').onclick = () => this.settings(true);
      $('sail').onclick = () => this.setSail(false); $('racing').onclick = () => this.openRaces();
      $('mapb').onclick = () => window.Atlas.open(this); $('prof').onclick = () => window.Clubhouse.open(this);
      $('hangar').onclick = () => window.Bench.open(this); $('learn').onclick = () => window.HowTo.open();
      $('gohome').onclick = () => this.quit(() => this.goHome());
      for (const b of $('lang').children) { b.setAttribute('aria-checked', b.dataset.lang === LANG.now); b.onclick = () => LANG.set(b.dataset.lang); }
      $('week').onclick = e => { if (e.target.closest('[data-week]')) this.openBrief(window.Week.race().R.id, true); };
      $('racelist').onclick = e => {
        const b = e.target.closest('[data-race],[data-map]');
        if (b) b.dataset.map ? this.showMap(b.dataset.map) : this.openBrief(b.dataset.race);
      };
      $('tomap').onclick = () => this.showMap();
      $('free').onclick = e => { if (e.target.closest('button')) { $('regattas').hidden = true; window.Clubhouse.open(this, 'about'); } };
      $('overn').onclick = $('resultn').onclick = e => this.showMap(e.currentTarget.dataset.id);
      $('racehome').onclick = () => { $('regattas').hidden = true; };
      $('bback').onclick = () => { if (window.Atlas?.on) $('regattas').hidden = true; else this.openRaces(); };
      $('bgo').onclick = () => { const K = this.pick; K.how = Season.go(this, K.R, K.how); this.setSail(K); };
      $('bfleet').onclick = e => { const b = e.target.closest('button'); if (b) Season.pick(this, this.pick.R, b); };
      $('cupgo').onclick = e => this.openBrief(e.currentTarget.dataset.race);
      $('overshare').onclick = () => window.Reel.now(this);
      $('again').onclick = () => {
        const R = this.race; $('over').hidden = true;
        R.net
          ? window.Rooms.open()
          : R.cup ? R.cup.over ? this.goHome() : this.startRace(R.C, null, Season.next(R.cup)) : this.startRace(R.C, null, R.how.fixed ? R.how : undefined);
      };
      $('overcup').onclick = () => { this.race.table = !this.race.table; this.overH = ''; this.standings(); };
      $('others').onclick = () => this.openRaces();
      $('sailon').onclick = () => { $('over').hidden = true; };
      $('showres').onclick = () => { $('over').hidden = false; this.standings(); };
      $('toreplay').onclick = () => this.replay(); window.Replay.boot(this);
      $('toschool').onclick = () => this.quit(() => this.openSchool());
      $('school').onclick = $('lessonx').onclick = $('tolevels').onclick = () => this.openSchool();
      $('ashore').onclick = () => { $('levels').hidden = true; };
      $('toparts').onclick = () => window.Parts.open(this);
      $('torig').onclick = () => window.Parts.open(this, false, true);
      $('purse').onclick = () => window.Shop.open(this);
      $('groups').onclick = e => { const b = e.target.closest('[data-n]'); if (b) this.openLevel(+b.dataset.n - 1); };
      $('watch').onclick = () => this.watchLevel(); $('tryit').onclick = $('redo').onclick = () => this.tryLevel();
      $('recap').onclick = () => this.openLevel(this.level.i);
      $('next').onclick = () => this.openLevel(this.level.i + 1);
      const hold = $('body');
      hold.addEventListener('pointerdown', e => { e.preventDefault(); hold.setPointerCapture(e.pointerId); this.body(true); });
      for (const k of ['pointerup', 'pointercancel']) hold.addEventListener(k, () => this.body(false));
      hold.addEventListener('contextmenu', e => e.preventDefault());
      $('winds').innerHTML = WINDS.map(([k, n]) => `<button role="radio" data-kn="${k}"><b>${n}</b><span>${tr`${k} kn`}</span></button>`).join('');
      $('winds').onclick = e => { const b = e.target.closest('[data-kn]'); if (b) this.setWind(+b.dataset.kn); };
    }
    /** Sound is off until the player turns it on, and then stays on for the next visits. */
    setSound(on) { on ? this.sound.start() : this.sound.stop(); this.ui.snd = this.sound.want; this.hearing(); this.save(); }
    hearing() {
      const on = this.sound.want; $('snd').setAttribute('aria-pressed', on);
      $('snd').textContent = on ? tr`Sound on` : tr`Sound off`; $('a-snd').checked = on;
      $('setsnd').classList.toggle('off', !on); window.Ashore?.sign?.();
    }
    showTab(id) {
      this.tab = id;
      for (const b of $('settabs').children) {
        const on = b.id === 't-' + id; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
        $('p-' + b.id.slice(2)).hidden = !on;
        if (on) $('reset').setAttribute('aria-label', tr`Reset ${low(b.textContent)}`);
      }
      $('setbody').scrollTop = 0;
    }
    /** Reset touches only the section on show. */
    resetTab() {
      if (this.tab === 'snd') { this.ui.vol = this.sound.vol = {}; if (this.sound.ac) this.sound.mix(); this.applyUI(); return; }
      const keys = {
        gfx: ['gfx', 'sharp', 'shadow', 'mirror'], ctl: ['style', 'size', 'rope', 'pad', 'solid', 'flip', 'look', 'tilt', 'tilt0'],
        show: ['hide', 'lay', 'club', 'text', 'hc']
      }[this.tab];
      if (this.tab === 'ctl' && this.ui.flip) window.Arrange.mirror(this);
      if (this.tab === 'keys') { Keys.ask(null); Keys.load({}); Keys.changed(); return; }
      if (keys) {
        for (const k of keys) this.ui[k] = k === 'hide' ? [...UI.hide] : UI[k];
        this.applyUI();
        if (this.tab === 'show') window.Ashore?.choice();
        return;
      }
      for (const e of $('p-sail').querySelectorAll('[type=checkbox]')) {
        e.checked = e.id === 'a-hike' || e.id === 'a-coach' || e.id === 'a-rules'; e.dispatchEvent(new Event('change'));
      }
    }
    settings(open) {
      Keys.ask(null);
      if (open === !$('settings').hidden) return;
      $('settings').hidden = !open; $('setwho').hidden = !this.home; document.body.classList.toggle('tuning', open);
      this.menu(false);
      if (open) {
        if (!this.me.capsized) this.boxes();
        this.wasPaused = this.paused;
        if (!this.home) this.setPause(true);
        $('setdone').focus({ preventScroll: true });
      } else { if (!this.home) this.setPause(!!this.wasPaused); this.save(); }
    }
    /* ---------- graphics: Auto starts sharp, or as it was on the last visit, and only gives something up if that really makes it smoother ---------- */
    dpr() { return Math.min(devicePixelRatio || 1, 3); }
    setGfx(k, v) {
      const u = this.ui; if (k === 'gfx') { u.gfx = v; Object.assign(u, GFX[v]); }
      else {
        if (u.gfx === 'auto') Object.assign(u, { sharp: Math.round(this.scale / this.dpr() * 20) * 5, shadow: this.auto.shadow, mirror: !!this.auto.mirror });
        u.gfx = 'custom'; u[k] = v;
      }
      this.applyUI();
    }
    applyGfx() {
      const u = this.ui, d = this.dpr(), auto = u.gfx === 'auto', key = [d, auto, !auto && [u.sharp, u.shadow, u.mirror]].join();
      if (key === this.gfxKey) return;
      this.gfxKey = key;
      this.autos = this.recall(Math.min(d, window.Files.light ? 1.5 : 2)); this.spot = this.scenery(); this.auto = this.autos[this.spot];
      this.tune = null; this.beat = this.pulse();
      this.useGfx(auto ? this.auto : { shadow: u.shadow, mirror: u.mirror ? .5 : 0, scale: Math.max(.4, d * u.sharp / 100) });
    }
    useGfx(q) { this.scale = window.Files.light ? Math.min(q.scale, 1.5) : q.scale; this.world.setQuality(q.shadow, q.mirror); this.resize(); }
    /** What Auto found out on earlier visits, so that a slow phone starts at the detail it can draw and not with ten slow seconds. Each scene has its own. top: the sharpest there is on this screen. */
    recall(top) {
      let m;
      try { m = JSON.parse(localStorage.getItem(DETAIL)); } catch (e) { /* then from the start */ }
      if (!m || m.top !== top) m = {};
      const day = t => t > 0 && t <= Date.now() ? t : 0, all = { top, shadow: m.shadow !== false, no: day(m.no) };
      for (const k of SCENES) {
        const q = m[k] || {};
        all[k] = {
          known: !!m[k], scale: q.scale >= Math.min(.8, top) && q.scale <= top ? q.scale : top, mirror: q.mirror === .25 ? .25 : .5,
          shadow: all.shadow, no: day(q.no)
        };
      }
      return all;
    }
    keepGfx() {
      const A = this.autos, m = { top: A.top, shadow: A.shadow, no: A.no }; this.auto.known = true;
      for (const k of SCENES) if (A[k].known) m[k] = { scale: Math.round(A[k].scale * 1000) / 1000, mirror: A[k].mirror, no: A[k].no };
      try { localStorage.setItem(DETAIL, JSON.stringify(m)); } catch (e) { /* private window */ }
    }
    scenery() { return window.Atlas?.on ? 'map' : window.Ashore?.on ? 'club' : this.rivals?.length ? 'race' : 'sea'; }
    /** Another scene comes on the screen: it is drawn at its own detail from the first picture on. */
    stand() {
      const s = this.scenery();
      if (s === this.spot) return;
      this.spot = s; const A = this.auto = this.autos[s]; this.tune = null; this.beat = this.pulse();
      if (this.ui.gfx !== 'auto') return;
      if (s === 'race' && !A.known) Object.assign(A, { scale: this.autos.sea.scale, mirror: this.autos.sea.mirror }); this.useGfx(A);
    }
    pulse() { return { n: -1, age: 0, rest: .3, L: [], sum: 0, good: 0, slow: 0, no: {} }; }
    /** The time between the pictures, in which the slowest fifth does not count: those were held up by something else. Looks at it every half second while a scene is new, later every one and a half. */
    listen(dt) {
      const B = this.beat, n = this.renderer.info.render.frame;
      if (n === B.n) { this.beat = Object.assign(this.pulse(), { n }); return; }      // a menu covers everything: nothing was drawn
      B.n = n; B.age += dt;
      if (B.rest > 0) { B.rest -= dt; return; }
      B.L.push(dt); B.sum += dt;
      if (B.sum < (B.age < 8 ? .5 : 1.5) || B.L.length < (B.sum > 1 ? 4 : 6)) return;
      if (window.Atlas?.held) return;      // another sharpness would be a jolt under the fingers: it waits until they let go
      const L = B.L.sort((a, b) => a - b), k = Math.ceil(L.length * .8), f = k / L.slice(0, k).reduce((a, b) => a + b, 0), s = B.sum;
      // while something is being made ready behind the scenes it is not all the drawing
      B.L = []; B.sum = 0; this.tuneGfx(this.work && f > 24 ? f * 1.25 : f, s);
    }
    /** f: pictures a second, over the last s seconds. A step down that gains nothing is taken back: the phone is capping the frame rate (battery saver), or it is not the drawing that takes the time. When it has run smoothly for a while a step up is tried, and if that is too much, not again for three days. */
    tuneGfx(f, s = .5) {
      const A = this.auto, B = this.beat, S = this.autos, top = S.top, low = Math.min(top, Math.max(1, this.dpr() * .5)), T = this.tune,
        water = this.spot === 'sea' || this.spot === 'race', late = t => Date.now() - t < 3 * 864e5;
      const set = q => {
        Object.assign(A, q);
        if (S.shadow !== A.shadow) { S.shadow = A.shadow; for (const k of SCENES) S[k].shadow = A.shadow; }
        this.useGfx(A); B.rest = .12;
      }, step = (k, q, up) => {
        this.tune = { from: { scale: A.scale, mirror: A.mirror, shadow: A.shadow }, was: f, k, up, q: k !== 'scale' || q.scale <= low };
        set(q);
      };
      const shade = (on, up) => {
        const t = this.tune = { wait: 1 };
        this.ready([this.scene], on).then(() => { if (this.tune !== t) return; if (!on) S.no = Date.now(); step('shadow', { shadow: on }, up); });
      };      // without shadows every shader is another one: they are made first, or it would stop for a second
      if (T && T.wait) return; B.good = f > 57 ? B.good + s : 0; B.slow = f < 38 ? B.slow + 1 : 0;
      if (T && T.from) {
        this.tune = null; const bad = T.up ? f < 54 : f < T.was * 1.08;
        if (bad) { set(T.from); if (T.up) { A.no = Date.now(); if (T.k === 'shadow') S.no = A.no; } else B.no[T.k] = T.q ? 1 : .5; } else if (!T.up) A.fell = 1;
        B.good = 0; this.keepGfx();
        if (bad && T.up) return;
        if (bad) f = T.was;
      }
      if (B.good > (A.fell ? 20 : 8) && !late(A.no)) {
        if (A.scale < low - .01) return step('scale', { scale: low }, 1);
        if (A.mirror < .5) return step('mirror', { mirror: .5 }, 1);
        if (water && !A.shadow && !late(S.no)) return shade(true, 1);
        if (A.scale < top - .01) return step('scale', { scale: Math.min(top, A.scale * 1.15) }, 1);
      }
      if (this.tune) { if (f > this.tune.hold * .75) return; this.tune = null; B.no = {}; } if (f >= 38 || B.age > 8 && B.slow < 2) return;
      const less = A.scale * clamp(Math.sqrt(f / 42), .65, .85);
      if (A.scale > low * 1.05 && B.no.scale !== 1)
        // a screen may show 30 a second until it gets a good deal easier: then all the way at once
        step('scale', { scale: B.no.scale || less < low * 1.05 ? low : less });
      else if (f < 29 && A.mirror > .3 && !B.no.mirror) step('mirror', { mirror: .25 });
      else if (f < 29 && water && A.shadow && !B.no.shadow) shade(false);
      else if (f < 24 && A.scale > .81 && !B.no.scale) step('scale', { scale: Math.max(.8, A.scale * .8) });
      else if (Object.keys(B.no).length) this.tune = { hold: f };
    }
    showGfx() {
      const u = this.ui, a = u.gfx === 'auto', A = this.auto,
        v = { gfx: u.gfx, shadow: +(a ? A.shadow : u.shadow), mirror: +!!(a ? A.mirror : u.mirror) },
        s = a ? Math.round(this.scale / this.dpr() * 100) : u.sharp;
      for (const b of document.querySelectorAll('#setgfx [data-k]')) b.setAttribute('aria-checked', b.dataset.v === String(v[b.dataset.k]));
      if (document.activeElement !== $('u-sharp') || a) $('u-sharp').value = s;
      $('o-sharp').textContent = s + '%';
      const c = this.renderer.domElement;
      $('gfxnow').textContent = tr`${c.width} × ${c.height} at ${Math.round(this.fps)} frames a second.` + (a ? ' ' + tr`Auto lowers detail only when the game runs slowly.` : '');
    }
    /** Size of the texts and contrast: as chosen, or as the device is set up. */
    legible() {
      const u = this.ui, H = document.documentElement; if (!this.usual_) {
        const e = document.createElement('span'); e.style.cssText = 'position:absolute;visibility:hidden;font-size:medium';
        document.body.append(e); let k = parseFloat(getComputedStyle(e).fontSize) / 16;
        if (TOUCH && CSS.supports('font', '-apple-system-body')) {
          e.style.font = '-apple-system-body'; k = Math.max(k, parseFloat(getComputedStyle(e).fontSize) / 17);
        }      // the text size chosen on an iPhone
        e.remove();
        this.usual_ = { text: k >= 1.24 ? 130 : k >= 1.1 ? 115 : 100, more: matchMedia('(prefers-contrast: more)') };
        this.usual_.more.addEventListener?.('change', () => this.applyUI());
      }
      const text = [100, 115, 130].includes(u.text) ? u.text : this.usual_.text, hc = u.hc ?? this.usual_.more.matches;
      H.style.setProperty('--tx', text / 100); H.classList.toggle('hc', hc); H.classList.toggle('big', text > 100);
      for (const b of document.querySelectorAll('#setread [data-k]'))
        b.setAttribute('aria-checked', b.dataset.k === 'text' ? +b.dataset.v === text : b.dataset.v === (hc ? '1' : '0'));
    }
    applyUI() {
      this.legible();
      this.applyGfx(); this.showGfx();
      const u = this.ui, small = this.small.matches, off = k => !window.Arrange.on && u.hide.includes(k),
        v = {
          style: u.style ?? (small ? 'compact' : 'full'), size: u.size ?? (small ? 90 : 100), rope: u.rope ?? (small ? 80 : 100), pad: u.pad,
          solid: u.solid, flip: u.flip, look: u.look
        },
        S = document.body.style, C = document.body.classList;
      for (const [k, n] of [['size', '--k'], ['rope', '--p'], ['pad', '--g'], ['solid', '--o']]) {
        S.setProperty(n, v[k] / 100); $('u-' + k).value = v[k]; $('o-' + k).textContent = v[k] + '%';
      }
      for (const [k] of window.Sound.PARTS) { const n = this.sound.level(k); $('u-v-' + k).value = n; $('o-v-' + k).textContent = n + '%'; }
      window.Device.show(u); window.Report.show(u); window.Stick.sign();
      C.toggle('compact', v.style === 'compact'); C.toggle('flip', v.flip);
      for (const b of document.querySelectorAll('#setui [data-k]'))
        b.setAttribute('aria-checked', b.dataset.v === (b.dataset.k === 'flip' ? (v.flip ? '1' : '0') : v[b.dataset.k]));
      const club = window.Ashore?.wanted(this);
      for (const b of document.querySelectorAll('#setmenu [data-k]')) b.setAttribute('aria-checked', b.dataset.v === (club ? '1' : '0'));
      for (const e of document.querySelectorAll('[data-part]')) e.checked = !u.hide.includes(e.dataset.part);
      for (const c of CONTROLS) $('c-' + c.id).hidden = off(c.id);
      $('guide').hidden = off('guide'); C.toggle('no-details', u.hide.includes('details'));
      for (const k of ['air', 'cuts', 'speed', 'pull', 'chart', 'tiller', 'clock', 'nav', 'words']) C.toggle('no-' + k, off(k));
      if (small || off('air')) $('windhome').before($('windset')); else $('windbox').append($('windset')); window.Arrange.apply(this);
    }
    /* ---------- training: explain, show, try ---------- */
    /** The map of the destinations, over the menu. id: a place to fly to. */
    showMap(id) {
      if (!this.home) this.goHome();
      for (const k of ['regattas', 'levels', 'over', 'result']) $(k).hidden = true;
      window.Atlas.open(this, { id });
    }
    /** The button under a result that leads to what has just opened. */
    news(el, A) {
      el.hidden = !A || !A.length;
      if (el.hidden) return;
      el.dataset.id = A[0].id; const t = tr`New on the map: ${A.map(p => p.name).join(', ')}`;
      if (el.textContent !== t) el.textContent = t;
    }
    openRaces() {
      this.goHome(); Season.resume(this); $('week').innerHTML = window.Week.card(this);
      const card = R => {
        const C = COURSES[R.id], b = this.bests[this.bestKey(R.id)];
        const X = window.Places, p = X && !X.raceOpen(this, R) && X.BY[R.at];
        if (p)
          return `<button class="reg shut" data-map="${p.id}"><canvas id="rc-${R.id}" aria-hidden="true"></canvas><span><b>${R.name}</b><small>${R.place}</small><small class="why"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7.5a5 5 0 0 1 10 0V10h1.5v10h-13V10zm2.2 0h5.6V7.5a2.8 2.8 0 0 0-5.6 0z"/></svg>${tr`Locked`}. ${X.goal(this, p).text}</small></span></button>`;
        return `<button class="reg" data-race="${R.id}"><canvas id="rc-${R.id}" aria-hidden="true"></canvas><span><b>${R.name}</b><small>${R.place}</small><small>${R.kn ? tr`${R.kn} knots` : tr`Your wind`}. ${R.shape}</small>${b ? `<em>${tr`${this.me.rig.name} best ${mmss(b)}`}</em>` : ''}</span></button>`;
      };
      $('racelist').innerHTML = [...new Set(RACES.map(R => R.area))].map(a => `<h3>${a}</h3><div class="regs">${RACES.filter(R => R.area === a).map(card).join('')}</div>`).join('');
      $('brief').hidden = $('room').hidden = true; $('racepick').hidden = false; $('regattas').hidden = false;
      $('regattas').scrollTop = 0; this.pick = null;
      for (const R of RACES) { const q = this.ctx('rc-' + R.id); if (q) Course.drawCourse(...q, COURSES[R.id]); }
      { const q = this.ctx('rc-week'); if (q) Course.drawCourse(...q, COURSES[window.Week.race().R.id]); }
      $('racelist').querySelector('button').focus({ preventScroll: true });
    }
    /** Best times are kept per class; the ILCA 7 ones keep the plain name they always had. */
    bestKey(id, rig = this.me.rig.id) { return rig === '7' ? id : `${id}/${rig}`; }
    /** Sail, lower mast and class. Rivals follow in the next race. */
    setRig(id) { this.me.setRig(id); this.profile.rig = this.me.rig.id; }
    openBrief(id, week) {                                                // from the list of races, or from the map, which stays open below
      $('regattas').hidden = false; $('room').hidden = true; $('bback').textContent = window.Atlas?.on ? tr`Back to the map` : tr`All races`;
      const R = RACES.find(r => r.id === id), C = COURSES[id], W = week ? window.Week.race() : null, how = Season.plan(this, R, W), { kn, seed } = how,
        b = W ? window.Week.mine(this).t : this.bests[this.bestKey(id)];
      this.muster(window.Places.of(R), how.boats - 1, this.ghostKey(id, how), how);
      const q = Tactics.plan(R, seed, how.plain); this.pick = { R, C, t: 0, seed, kn, how, W };
      Season.choice(this, R, W);
      $('brief').querySelector('h2').textContent = R.name; $('bplace').textContent = R.place;
      $('babout').textContent = R.about; $('border').textContent = Course.orderText(C);
      $('bfacts').innerHTML = [
        [tr`Wind`, `${tr`${kn} knots`}, ${R.gust > 1.3 ? tr`very shifty` : R.gust > 1.1 ? tr`gusty` : tr`steady`}`],
        [tr`Forecast`, `${Tactics.forecast(q)}${this.assist.coach ? `<small>${Tactics.tip(q)}</small>` : ''}`], [tr`Water`, R.water],
        [tr`Distance`, tr`about ${Math.round(Course.lengthOf(Course.whole(C)) / 50) * 50} m`],
        [tr`Class`, W ? P.RIGS[how.rig].name : tr`${this.me.rig.name}, change it in Profile`],
        [tr`Your best`, b ? mmss(b) : tr`Not sailed yet`]
      ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
      $('blegs').innerHTML = [tr`Cross the start line at the gun`, ...C.legs.map((s, i) => {
        const from = i ? C.legs[i - 1].c : C.start.c, a = Math.abs(P.wrap(Math.atan2(s.c[0] - from[0], -(s.c[1] - from[1])))) / D,
          to = s.k === 'finish' ? tr`the finish line#to` : s.k === 'gate' ? tr`gate ${s.id}#to` : tr`mark ${s.id}#to`,
          how = a < 44 ? tr`Beat to ${to}` : a > 150 ? tr`Run to ${to}` : tr`Reach to ${to}`;
        return s.k === 'finish' ? how : s.k === 'gate' ? tr`${how}: go between the buoys, then round either one` : tr`${how}, keep it on your left`;
      })].map(t => `<li>${t}</li>`).join('');
      $('racepick').hidden = true; $('brief').hidden = false; $('regattas').scrollTop = 0; $('bgo').focus({ preventScroll: true });
    }
    /** Each race has its own wind; the one in the preview is the one that is sailed. */
    seedOf(R) { return this.seed ?? Math.floor(Math.random() * 600); }
    /** The preview: a boat sails the course on the map while the leg it is on lights up in the list. */
    brief(dt) {
      const K = this.pick, q = K && this.ctx('bmap');
      if (!q) return;
      const M = Course.drawCourse(...q, K.C, { big: 1 }), n = Course.lengthOf(M.pts);
      K.t = RM ? 0 : (K.t + dt / 16) % 1.12;
      const a = Course.along(M.pts, Math.max(.1, Math.min(K.t, .999) * n)), o = K.o && K.t > K.was ? K.o : K.o = { leg: 0, ok: false, done: 0 };
      if (!a) return;
      if (K.t > (K.was ?? 0))
        for (let d = (K.was || 0) * n; d < Math.min(1, K.t) * n; d += .5) {
          const p = Course.along(M.pts, d);
          if (p) Course.track(K.C, o, { x: p[0], z: p[1] }, 1);
        }
      K.was = K.t;
      const on = o.done ? K.C.legs.length : o.ok ? o.leg + 1 : 0;
      if (!RM && on !== K.on) { K.on = on; [...$('blegs').children].forEach((e, i) => e.classList.toggle('on', i === on)); }
      if (!RM) {
        const [g] = q; g.fillStyle = '#c93a16'; g.strokeStyle = '#fff'; g.lineWidth = 2.5;
        Course.arrow(g, M.X(a[0]), M.Z(a[1]), a[2], 13); g.stroke();
      }
    }
    /** The list opens at the level the player was in last, or at the top: the first time, and with top. */
    openSchool(top) {
      this.goHome(); const last = !top && this.lastLevel; let up = !last, group = '', h = '';
      for (const L of window.LEVELS) {
        const s = this.stars[L.id] || 0;
        if (L.group !== group) { h += `${group ? '</div>' : ''}<h3>${group = L.group}</h3><div class="cards">`; }
        h += `<button class="lev${last === L.n || up && !s ? ' up' : ''}" data-n="${L.n}"><span class="no">${L.n}</span><b>${L.name}</b><span class="got" aria-label="${tr`${s} of 3 stars`}">${star(s)}</span><small>${L.line}</small></button>`;
        if (!s) up = false;
      }
      $('groups').innerHTML = h + '</div>'; $('levels').hidden = false; $('levels').scrollTop = 0;
      const at = document.querySelector('.lev.up'); at?.focus({ preventScroll: true });
      if (last) at.scrollIntoView({ block: 'center' });
    }
    openLevel(i) {
      const L = window.LEVELS[i]; if (!L) return this.openSchool(); this.enterLevel(i); this.menu(false); this.stowRope(); this.setPause(false);
      $('lesson').querySelector('h2').textContent = L.name; $('why').textContent = L.why;
      if (L.legend)
        $('why').insertAdjacentHTML('beforeend', `<ul class="flaglist">${L.legend.map(([f, t]) => `<li>${window.Signals.svg(f, this.me.rig.id)}<span>${t}</span></li>`).join('')}</ul>`);
      $('steps').innerHTML = L.steps.map((s, k) => `<li data-n="${k + 1}">${s}</li>`).join('');
      $('next').textContent = window.LEVELS[i + 1] ? tr`Next level` : tr`All levels`;
      $('tolevels').hidden = !window.LEVELS[i + 1];
      this.level.mode = 'read'; this.level.run = new window.LevelRun(this, L, false); this.lessonPanel(true); $('lbody').scrollTop = 0; this.fresh();
    }
    enterLevel(i) {
      if (this.home) this.setSail('level'); if (this.race) this.endRace(); $('levels').hidden = $('result').hidden = true; const L = window.LEVELS[i];
      if (!this.level)
        this.keep = {
          ctl: { ...this.me.ctl }, kn: Math.round(this.wind.mean * KN), floats: this.floats, launch: [this.launch.x, this.launch.z],
          flow: this.wind.flow
        };
      const K = this.keep; this.level = { i, L }; this.lastLevel = L.n;
      if (Math.round(this.wind.mean * KN) !== L.kn) this.setWind(L.kn);
      this.mood = 0; this.sky();
      this.buoys = this.buoys || [0, 1].map(() => { const o = this.floats[1].o.clone(true); this.scene.add(o); return { o, x: 0, z: 0 }; });
      for (const f of [...K.floats, ...this.buoys]) f.o.visible = false;
      this.floats = L.line_ ? [K.floats[0]] : (L.marks || []).map(([x, z], k) => Object.assign(this.buoys[k], { x, z }));
      for (const f of this.floats) f.o.visible = true;
      [this.launch.x, this.launch.z] = L.line_ ? K.launch : [5000, 5000]; this.launch.o.visible = !!L.line_;
      if (!this.pointer) {
        this.pointer = new THREE.Mesh(new THREE.ConeGeometry(.55, 1.3, 20).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xff6a2a }));
        this.scene.add(this.pointer);
      }
      this.setBeach(!!L.beach); $('recap').hidden = false; $('race').textContent = tr`Restart`; document.body.classList.add('level');
    }
    /** The shore of the lesson about landing. */
    setBeach(on) {
      if (on === !!this.beach) return;
      if (on) {
        this.beach = new window.Beach(this.world); this.scene.add(this.beach.group);
      } else { this.scene.remove(this.beach.group); this.beach.dispose(); this.beach = null; }
    }
    leaveLevel() {
      if (!this.level) return;
      this.setBeach(false); const K = this.keep, m = this.me;
      for (const f of this.floats) f.o.visible = false;
      this.floats = K.floats;
      for (const f of this.floats) f.o.visible = true;
      [this.launch.x, this.launch.z] = K.launch; this.launch.o.visible = true; this.pointer.visible = false;
      document.body.classList.remove('level'); this.level = null; this.traffic([]);
      this.wind.plan = this.wind.sent = this.wind.swell = null; this.wind.flow = K.flow;
      this.wind.hit = this.wind.gust = 1; this.lessonPanel(false); $('result').hidden = $('recap').hidden = true;
      $('race').textContent = tr`Race`; m.reset(30, 60, this.wind.from - 46 * D); m.settle(this.wind.from); m.u = 2;
      Object.assign(m.ctl, K.ctl); this.keep = null; this.setWind(K.kn); this.view.wake.clear();
      if (TOUCH) this.openRope('sheet', true);
    }
    lessonPanel(open, watching) {
      $('lesson').hidden = !open; document.body.classList.toggle('lesson', open);
      $('lesson').classList.toggle('watching', !!watching);
      $('watch').textContent = watching ? tr`From the start` : this.level && this.level.seen ? tr`Watch again` : tr`Watch it`;
      $('watch').classList.toggle('main', !(this.level && this.level.seen));
      $('tryit').classList.toggle('main', !!(this.level && this.level.seen));
    }
    fresh() {
      this.acc = 0; this.keys = {}; this.pad = undefined; this.touched = false; this.msgT = 0; this.view.wake.clear();
      const c = this.cams; c.h = this.me.heading; c.mode = 0; c.az = c.el = 0;
      const look = this.level && this.level.L.view; this.glance = !!(look && look.az);
      if (this.glance) c.az = look.az * D * this.level.run.k;
      c.zoom = (!$('lesson').hidden && this.w <= 600 ? 1.6 : 1) * (look ? look.zoom : this.rivals.length ? 1.35 : 1);
      if (this.rivals.length) c.el = look ? look.el : .12;
      c.jump = 1; c.blend = 0; $('cam').textContent = tr`Chase view`;
    }
    watchLevel() {
      const V = this.level; V.mode = 'watch'; V.end = 0; V.run = new window.LevelRun(this, V.L, true, true);
      this.lessonPanel(true, true); $('lbody').scrollTop = 0; this.fresh();
    }
    tryLevel() {
      const V = this.level; V.mode = 'try'; V.end = 0; V.run = new window.LevelRun(this, V.L, false); this.body(false);
      this.lessonPanel(false); $('result').hidden = true; this.setPause(false); this.fresh();
      const m = V.L.manual || [];
      if (m.length && m[0] !== 'board') this.openRope(m[0], true); else { if (this.line) this.line.id = 'sheet'; this.stowRope(true); }
      document.activeElement?.blur?.();
    }
    levelFrame(run) {                                                // before the physics: who has the helm
      const V = this.level, R = V.run;
      if (V.mode === 'watch') {
        if (R.act(run)) {
          V.seen = true; V.mode = 'shown'; this.pad = undefined; this.body(false); this.lessonPanel(true);
          $('steps').querySelectorAll('.on').forEach(e => e.classList.remove('on'));
        } else if (R.stepN !== V.li) {
          V.li = R.stepN; [...$('steps').children].forEach((e, k) => e.classList.toggle('on', k === R.stepN));
          $('steps').children[R.stepN]?.scrollIntoView({ block: 'nearest' });
        }
      }
      if (V.mode !== 'watch') V.li = -1;
    }
    levelAfter(run) {
      const V = this.level, R = V.run;
      if (V.mode === 'read' || V.mode === 'shown') { if (this.wind.plan) this.wind.plan.gun += run; return; }      // the wind waits, too
      const over = R.step(run);
      if (V.L.count) {
        if (!V.office || R.clock < V.office.t) V.office = new window.Signals.Office(40);
        this.signal(V.office.step(R.clock, R.early && R.crossed === undefined && this.me.z < 2.3 ? 1 : 0), true);
        this.watchTick(-R.clock);
      }
      if (over && V.mode === 'try') { V.end += run; if (V.end > 1.3) this.levelDone(); }
    }
    levelDone() {
      const V = this.level, [n, text] = V.run.result(); V.mode = 'done'; const had = this.stars[V.L.id] || 0;
      this.stars[V.L.id] = Math.max(had, n); this.body(false);
      const W = window.Week, G = W.note(this, { stars: n }), B = W.award(this); this.save();
      won($('levelwon'), window.Shop.STAR * (this.stars[V.L.id] - had), this);
      if (G.length || B.length)
        this.say([...G.map(q => `${tr`Goal of the week reached`}: ${q.text()}`), ...B.map(b => `${tr`New badge`}: ${b.name}`)].join('. '), 6);
      window.Hello?.warn($('resultk'), this); this.news($('resultn'), this.arrivals(true));
      $('stars').innerHTML = star(n); $('stars').setAttribute('aria-label', tr`${n} of 3 stars`);
      $('result').querySelector('h2').textContent = n === 3 ? tr`Perfect` : n === 2 ? tr`Nicely done` : tr`You did it`;
      $('resultt').textContent = text; $('result').hidden = false; $('next').focus({ preventScroll: true });
    }
    /** Both ends of the starting line on that drawing: the buoy, the launch and the flags that fly on it. */
    planLine(g, X, Z) {
      const C = window.COURSE, x = X(C.boat[0]), z = Z(C.boat[1]), up = this.flying() || {}, box = (c, a, b, w, h) => {
        g.fillStyle = c; g.fillRect(x + a, z + b, w, h);
      };
      g.fillStyle = '#e2571b'; g.beginPath(); g.arc(X(C.pin[0]), Z(C.pin[1]), 5, 0, 7); g.fill(); g.fillStyle = '#fbfaf6';
      g.strokeStyle = '#102d38'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, z, 5, 10, 0, 0, 7); g.fill();
      g.stroke();
      ['class', 'P', 'X'].filter(k => up[k]).forEach((k, n) => {
        const y = -30 - n * 20; box('#102d38', -.8, y, 1.6, 22); box('#102d38', 0, y - 1, 24, 17);
        if (k === 'class')
          box(window.Signals.CLASS[this.me.rig.id][0], 1, y, 22, 15);
        else if (k === 'P') {
          box('#1c4fa3', 1, y, 22, 15); box('#fff', 8, y + 4.5, 8, 6);
        } else { box('#fff', 1, y, 22, 15); box('#1c4fa3', 10, y, 4, 15); box('#1c4fa3', 1, y + 5.500, 22, 4); }
      });
    }
    /** The manoeuvre from above, wind from the top, boat drawn oversize. */
    plan() {
      const q = this.ctx('plan'), V = this.level; if (!q) return; const [g, w, h] = q, R = V.run, L = V.L, b = this.me, O = this.nearest();
      if (O && !L.span) {
        const d = Math.hypot(O.x - b.x, O.z - b.z), to = [(b.x + O.x) / 2, (b.z + O.z) / 2, clamp(d * 1.5 + 14, 34, 110)], v = R.pan || (R.pan = to);
        to.forEach((x, k) => { v[k] += (x - v[k]) * .12; });
      }
      const s = Math.min(w, h * 1.25) / (L.span || (O ? R.pan[2] : 46)), c = L.mid || (O ? R.pan : [b.x, b.z]), X = x => w / 2 + (x - c[0]) * s,
        Z = z => h / 2 + (z - c[1]) * s;
      const U = this.wind.dir(b.x), W = L.wind, seg = (x, z, a, d) => { g.moveTo(X(x), Z(z)); g.lineTo(X(x + Math.sin(a) * d), Z(z - Math.cos(a) * d)); };
      if (W && W.side) {
        const d = R.k, q = g.createLinearGradient(X(-70 * d), 0, X(70 * d), 0); q.addColorStop(0, 'rgba(16,70,90,0)');
        q.addColorStop(1, 'rgba(16,70,90,.42)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
      }
      g.strokeStyle = 'rgba(16,45,56,.16)'; g.lineWidth = 1; const st = 10 * s;
      for (let y = ((h / 2 - c[1] * s) % st + st) % st; y < h; y += st) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      for (let x = ((w / 2 - c[0] * s) % st + st) % st; x < w; x += st) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      if (L.stream) this.currents(g, w, h, X(0), s);
      if (L.swell) for (let y = 0; y < h; y += 3) {                  // the crests, light, and the troughs, dark
        const q = this.sea.height(b.x, c[1] + (y - h / 2) / s) / this.sea.hs;
        g.fillStyle = q > 0 ? `rgba(255,255,255,${Math.min(.6, q * 1.1)})` : `rgba(16,70,90,${Math.min(.3, -q * .5)})`;
        g.fillRect(0, y, w, 3);
      }
      if (L.beach)
        for (const [m, col] of [[-11.5, 'rgba(232,214,170,.38)'], [0, '#dcc894'], [14, '#7d9a5b']]) {      // where the daggerboard would touch, sand, grass
        g.fillStyle = col; g.beginPath(); g.moveTo(w, 0);
        for (let y = 0; y <= h; y += 6) g.lineTo(X(window.Beach.edge(c[1] + (y - h / 2) / s) + m), y);
        g.lineTo(w, h); g.fill();
      }
      if (L.line_) {
        g.strokeStyle = '#102d38'; g.setLineDash([6, 4]); g.lineWidth = 2; g.beginPath(); g.moveTo(X(-38), Z(0));
        g.lineTo(X(40), Z(0)); g.stroke(); g.setLineDash([]); this.planLine(g, X, Z);
      }
      g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath();
      R.trail.forEach(([x, z], k) => k ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.stroke();
      if (W && L.marks && !L.rungs) {
        const [x, z] = L.marks[0], u = this.wind.dir(x); g.strokeStyle = '#102d38'; g.lineWidth = 1.2; g.setLineDash([3, 4]);
        g.beginPath();
        for (const a of [134, -134]) seg(x, z, u + a * D, 160);
        g.stroke(); g.setLineDash([]);
      }      // from these lines on she can point at the buoy
      if (L.rungs)
        this.rungs(L, R).at.forEach(([x, z], n) => {
          g.strokeStyle = n ? '#fff' : '#0b5f9e'; g.lineWidth = 2; g.beginPath(); seg(x, z, U + 90 * D, 55);
          seg(x, z, U - 90 * D, 55); g.stroke();
        });
      for (const [x, z] of L.marks || []) { g.fillStyle = '#e2571b'; g.beginPath(); g.arc(X(x), Z(z), 7, 0, 7); g.fill(); }
      if (L.zone) {
        g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath();
        g.arc(X(L.marks[0][0]), Z(L.marks[0][1]), L.zone * s, 0, 7); g.stroke(); g.setLineDash([]);
      }
      const k = L.flow ? clamp(h * .2, 27, 40) : O ? clamp(s * 1.75, 7, 16) : L.marks || L.line_ ? clamp(h * .085, 11, 16) : clamp(h * .13, 17, 25);
      if (O && L.shade) {
        const q = L.shade === 'me' ? b : R.o.b, S = P.shadow(q), G = g.createLinearGradient(X(q.x), Z(q.z), X(q.x + S.dx * S.len), Z(q.z + S.dz * S.len)),
          at = (d, c) => [X(q.x + S.dx * d + S.dz * c), Z(q.z + S.dz * d - S.dx * c)];
        G.addColorStop(0, 'rgba(214,40,24,.5)'); G.addColorStop(1, 'rgba(214,40,24,0)'); g.fillStyle = G; g.beginPath();
        g.moveTo(...at(1, 1.2)); g.lineTo(...at(S.len, S.half(S.len) * 1.2));
        g.lineTo(...at(S.len, -S.half(S.len) * 1.2)); g.lineTo(...at(1, -1.2)); g.fill();
      }
      this.rivals.forEach((r, i) => {
        const o = r.b; g.save(); g.translate(X(o.x), Z(o.z)); g.rotate(o.heading); g.fillStyle = this.pool[i][2];
        g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, -k * 1.5);
        g.bezierCurveTo(k * .5, -k * .8, k * .55, k * .2, k * .4, k * 1.1); g.lineTo(-k * .4, k * 1.1);
        g.bezierCurveTo(-k * .55, k * .2, -k * .5, -k * .8, 0, -k * 1.5); g.fill(); g.stroke(); g.strokeStyle = '#fff';
        g.lineWidth = 2; g.beginPath(); g.moveTo(0, -k * .85);
        g.lineTo(Math.sin(o.boom) * k * 1.7, -k * .85 + Math.cos(o.boom) * k * 1.7); g.stroke(); g.restore();
      });
      g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(b.heading); if (L.flow) this.flow(g, k);
      const tilt = Math.sin(b.heel); g.save(); g.translate(-tilt * k * .5, 0); g.scale(Math.max(.45, Math.cos(b.heel)), 1);
      g.fillStyle = '#fbfaf6'; g.strokeStyle = '#102d38'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -k * 1.5);
      g.bezierCurveTo(k * .5, -k * .8, k * .55, k * .2, k * .4, k * 1.1); g.lineTo(-k * .4, k * 1.1);
      g.bezierCurveTo(-k * .55, k * .2, -k * .5, -k * .8, 0, -k * 1.5); g.fill(); g.stroke(); g.restore();
      g.strokeStyle = '#102d38'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, k * 1.1);
      g.lineTo(Math.sin(b.rudder) * k * .7, k * 1.1 + Math.cos(b.rudder) * k * .7); g.stroke();
      const y0 = -k * .85, x0 = b.capsized ? -tilt * k * .35 : tilt * k * .5, len = k * 1.9, dir = b.st[2].dir || 1;
      g.strokeStyle = '#c93a16'; g.lineWidth = 3.4; g.beginPath();
      for (let t = 0; t <= 1.001; t += .1) {
        const f = .6 * t * (1 - t) * len * dir * b.st[2].fill;
        g.lineTo(x0 + Math.sin(b.boom) * len * t + Math.cos(b.boom) * f, y0 + Math.cos(b.boom) * len * t - Math.sin(b.boom) * f);
      }
      g.stroke();
      if (!b.capsized) {
        g.fillStyle = '#0f5a68'; g.beginPath();
        g.arc(-tilt * k * .5 + clamp(b.crewY, -1.2, 1.2) * k * .75, k * .25, k * .24, 0, 7); g.fill();
      }
      g.restore();
      g.fillStyle = '#102d38'; g.save(); g.translate(18, 21); g.rotate(U - this.wind.from); g.beginPath(); g.moveTo(0, 13);
      g.lineTo(-7, -1); g.lineTo(7, -1); g.fill(); g.fillRect(-1.5, -13, 3, 13); g.restore();
      g.font = '600 13px Barlow, sans-serif'; g.textBaseline = 'middle'; g.fillText(tr`Wind`, 32, 20);
      if (V.mode === 'watch' && R.fast > 1.3) {
        const x = w - 30, y = h - 18; g.fillStyle = '#102d38';
        for (const o of [0, 10]) { g.beginPath(); g.moveTo(x + o, y - 7); g.lineTo(x + o + 10, y); g.lineTo(x + o, y + 7); g.fill(); }
      }      // playing fast
      const roll = Math.round(Math.abs(b.heel) / D);
      if (L.body === 'roll' || L.gusts) { g.textAlign = 'right'; g.fillText(tr`Heel ${Math.min(90, roll)}°`, w - 10, 20); g.textAlign = 'left'; }
    }
    /** The air round the sail, in the frame of the drawn boat. On a dead run it stops at the sail and spills round both edges, on a reach it leaves at the leech, by the lee it runs from the leech to the mast. */
    flow(g, k) {
      const b = this.me, len = k * 1.9, x0 = Math.sin(b.heel) * k * .5, y0 = -k * .85, ex = Math.sin(b.boom), ey = Math.cos(b.boom),
        fx = Math.sin(b.awa), fy = -Math.cos(b.awa), n = ey * fx - ex * fy > 0 ? 1 : -1, nx = ey * n, ny = -ex * n, A = Math.abs(b.awa) / D;
      const split = .5 + .75 * b.rev - (b.past ? 0 : .8 * (1 - smooth(140, 168, A))), t = RM ? 0 : this.time,
        at = (c, h) => [x0 + (ex * c + nx * h) * len, y0 + (ey * c + ny * h) * len],
        free = Math.min(1, b.rev + (b.past ? 0 : 1 - smooth(140, 168, A)));      // split: where along the boom the air parts. free: does it run on, or pile up?
      g.save(); g.lineCap = 'round'; g.strokeStyle = g.fillStyle = '#1f62b0';
      for (let i = 0; i < 7; i++) {
        const c = -.12 + i * .2, out = c < split ? -1 : 1, edge = out < 0 ? -.13 : 1.13, h = .10 + .05 * Math.abs(c - edge), S = at(c, h),
          E = at(edge, .1), F = d => [fx * d * len, fy * d * len], up = F(1.25), near = F(.3), off = F(-.42);
        g.globalAlpha = .75; g.lineWidth = 2; g.setLineDash([9, 7]); g.lineDashOffset = -t * 42; g.beginPath();
        g.moveTo(S[0] + up[0], S[1] + up[1]); g.lineTo(S[0] + near[0], S[1] + near[1]); g.stroke();
        g.globalAlpha = lerp(.38, 1, free); g.lineWidth = lerp(1.6, 3, free); g.lineDashOffset = -t * lerp(14, 72, free);
        g.beginPath(); g.moveTo(S[0] + near[0], S[1] + near[1]);
        g.quadraticCurveTo(...S, (S[0] + E[0]) / 2, (S[1] + E[1]) / 2); const T = at(edge + out * .12, 0);
        g.quadraticCurveTo(...E, ...T);
        g.quadraticCurveTo(...at(edge + out * .3, -.12), T[0] + ex * out * .3 * len + off[0], T[1] + ey * out * .3 * len + off[1]);
        g.stroke();
        if (i === (out < 0 ? 0 : 6) || Math.abs(c - split) < .1) {
          g.setLineDash([]);
          window.Course.arrow(g, T[0] + ex * out * .3 * len + off[0], T[1] + ey * out * .3 * len + off[1], Math.atan2(ex * out * .3 + fx * -.42, -(ey * out * .3 + fy * -.42)), 6);
        }
      }
      g.restore();
    }
    levelHud() {
      const V = this.level, on = !!V && V.mode === 'try', R = V && V.run, T = $('task'); T.hidden = !on; if (V && !$('lesson').hidden) this.plan();
      const b = this.me, irons = Math.abs(b.twa) < 32 * D && b.sog < .8 || b.push,
        show = !b.capsized && !this.home && (on ? !!V.L.body : !V && TOUCH && !!(this.turn || b.body || irons && !this.race)), B = $('body');
      B.hidden = !show;
      if (show) {
        const byHand = TOUCH || Keys.none('roll'),
          txt = irons
            ? byHand ? tr`Hold to push the boom out` : tr`Hold ${Keys.of('roll')} to push the boom out`
            : byHand ? tr`Hold to roll` : tr`Hold ${Keys.of('roll')} to roll`;
        if (B.textContent !== txt) B.textContent = txt;
        B.classList.toggle('on', b.body === 1 || !!b.push);
      }
      const G = on ? V.L.goals[Math.min(R.i, V.L.goals.length - 1)] : null, P0 = G && G.mark !== undefined && !R.finished ? V.L.marks[G.mark] : null;
      if (this.pointer) { this.pointer.visible = !!P0; if (P0) this.pointer.position.set(P0[0], 3.6 + (RM ? 0 : .3 * Math.sin(this.time * 2.4)), P0[1]); }
      if (!on) return '';
      const n = V.L.goals.length,
        t = R.finished ? tr`Done#task` : `${n > 1 ? `${R.i + 1}/${n}  ` : ''}${G.t}${P0 ? `, ${Math.round(R.dist(G.mark))}\u00a0m` : ''}`;
      if (T.firstChild.textContent !== t) T.firstChild.textContent = t;
      T.lastChild.style.setProperty('--v', (R.finished ? 100 : R.progress * 100).toFixed(0) + '%');
      T.lastChild.hidden = !(G.hold || G.bar);
      return R.finished ? tr`Well done` : R.tip;
    }
    layCourse(C) {
      window.COURSE = C; for (const f of this.marks) f.o.visible = false;
      this.floats = C.floats.map(({ p, small }, i) => {
        const f = this.marks[i] || (this.marks[i] = this.newMark()); [f.x, f.z] = p; f.o.visible = true;
        f.o.scale.setScalar(small ? .7 : 1);
        return f;
      });
    }
    placeCourse() {
      const m = this.models, put = (o, [x, z]) => {
        const c = o.clone(true);
        c.traverse(q => { if (q.isMesh) q.castShadow = q.receiveShadow = true; });
        this.scene.add(c);
        return { o: c, x, z };
      };
this.newMark = () => put(m.Mark, [0, 0]); this.marks = []; this.layCourse(COURSES.club);
      this.launch = put(m.Launch, COURSE.boat); this.launch.o.rotation.order = 'YZX';
      this.guide = new Course.Guide(this.scene); this.tails = new window.Tails(this.world);
      this.mast = new window.Signals.Mast(this.launch.o);
    }

    /* ---------- interface ---------- */
    buildUI() {
      $('lines').innerHTML = CONTROLS.map(c => `<button class="line" id="c-${c.id}" style="--c:${colour(c.id)}" title="${c.tip}" aria-label="${c.name}" aria-pressed="false"><span class="name"><span class="long">${c.name}</span><span class="brief">${c.short}</span></span><small></small><span class="track"><i id="g-${c.id}"></i></span></button>`).join('');
      for (const c of CONTROLS) $('c-' + c.id).onclick = () => this.toggleRope(c.id);
      $('stow').onclick = () => this.stowRope(); Keys.boot(this);
      document.addEventListener('click', e => {
        if (e.detail && !this.home) e.target.closest?.('#left button,#top button,#say button')?.blur();
      });      // or Space would press the same button again
      $('menu').onclick = () => this.menu(!$('more').classList.contains('open'));
      /* on a phone the wind setting moves into Settings, out of the way of the ropes */
      this.small = matchMedia('(max-width:600px),(max-height:500px)'); this.small.addEventListener('change', () => this.applyUI());
      const cord = $('cord'), down = e => {
        const r = cord.getBoundingClientRect();
        return (e.clientY - r.top) * cord.clientHeight / (r.height || 1);
      }, haul = e => { const y = down(e); this.setCtl(this.line.id, (y - this.line.grab - this.run()[0]) / this.run()[1]); };
      cord.addEventListener('pointerdown', e => {
        const L = this.line;
        if (!L) return;
        e.preventDefault(); cord.setPointerCapture(e.pointerId); L.pin = true; const y = down(e) - this.gripY();
        L.grab = Math.abs(y) < 44 ? y : 0; L.held = true; haul(e);
      });
      cord.addEventListener('pointermove', e => { if (this.line && this.line.held) haul(e); });
      for (const k of ['pointerup', 'pointercancel']) cord.addEventListener(k, () => { if (this.line) this.line.held = false; });
      cord.addEventListener('wheel', e => {
        e.preventDefault();
        if (this.line) this.setCtl(this.line.id, this.me.ctl[this.line.id] + e.deltaY * .0006);
      }, { passive: false });
      const flags = { ...Object.fromEntries(Object.entries(AUTO).map(([id, f]) => ['a-' + id, v => this.me.ctl[f] = v])), 'a-coach': v => this.assist.coach = v, 'a-push': v => this.assist.push = v, 'a-rules': v => {
        this.assist.rules = v;
        if (this.race && this.race.ump) { this.race.ump.easy = !this.race.net && !v; if (!v && !this.race.net) this.race.owe = 0; }
      } };
      for (const k in flags) $(k).addEventListener('change', e => { flags[k](e.target.checked); this.save(); });
      $('wind').addEventListener('input', e => this.setWind(+e.target.value));
      $('race').onclick = () => this.level
        ? this.tryLevel()
        : this.quit(() => this.race && this.race.net || window.Rooms.room ? window.Rooms.open() : this.openRaces());
      $('cam').onclick = () => this.nextCam();
      $('help').onclick = () => { window.HowTo.open(); this.menu(false); };
      window.HowTo.boot();
      $('snd').onclick = () => this.setSound(!this.sound.want);
      $('pause').onclick = () => this.setPause(!this.paused); $('righting').onclick = () => this.me.rightUp(); $('hail').onclick = () => this.shout();
      $('guide').onclick = () => {
        const g = P.rigGuide(this.me.tws * KN, this.me.twa, this.me.rig);
        for (const k in g) this.me.ctl[k] = g[k];
        this.me.ctl.sheet = this.me.idealSheet();
      };
      addEventListener('keydown', e => {
        if (window.Arrange.on) { window.Arrange.key(e); return; }
        if (e.ctrlKey || e.metaKey || e.altKey) return; if (!e.target.closest?.('input,select,textarea')) Keys.learn(e);
        if (e.code === 'Space' && e.target.closest?.('button,input')) return; if (e.code === 'Escape' && e.repeat) return;      // one press, one step back
        if (window.Parts?.on) { window.Parts.key(e); return; }
        if (window.Shop.on) { window.Shop.key(e); return; }
        if (window.Bench.on) { window.Bench.key(e); return; }
        if (window.Replay.on) { window.Replay.key(e); return; }
        if (window.Atlas?.on && $('regattas').hidden) { window.Atlas.key(e); return; }
        if (!$('trouble').hidden) { if (e.code === 'Escape') window.Report.close(); return; }
        if (!$('keep').hidden) { if (e.code === 'Escape') $('klater').click(); return; }
        if (!$('quit').hidden) { if (e.code === 'Escape') $('qstay').click(); return; }
        if (e.code === 'Escape' && !$('levels').hidden) { $('levels').hidden = true; return; }
        if (!$('site').hidden) { if (e.code === 'Escape') window.Clubhouse.close(); return; }
        if (!$('regattas').hidden) {
          if (e.code === 'Escape' && !$('room').hidden) { if (!window.Rooms.room) $('rback').click(); return; }
          if (e.code === 'Escape') $('brief').hidden ? $('regattas').hidden = true : $('bback').click();
          return;
        }
        if (e.code === 'Escape' && !$('over').hidden) { $('over').hidden = true; return; }
        if (!$('levels').hidden || !$('lesson').hidden || !$('result').hidden) return;
        if (window.Ashore?.on && $('settings').hidden && $('card').hidden) { window.Ashore.key(e); return; }
        if (this.home || !$('settings').hidden) {
          if (e.code === 'Enter' && this.home && $('settings').hidden && $('card').hidden && !e.target.closest?.('button,input')) this.setSail(false);
          if (e.code === 'Escape') { $('settings').hidden ? $('card').hidden = true : this.settings(false); }
          return;
        }
        const on = id => Keys.has(id, e.code); if (Keys.any(e.code)) { e.preventDefault(); this.keys[e.code] = 1; }
        if (e.repeat) return;
        const up = on('up') && !!this.me.capsized;
        for (const id of ['roll', 'view', 'view0', 'view1', 'view2', 'view3', 'pause', 'up', 'back', 'hail'])
          if (on(id) && !(up && id === 'back')) this.press(id);
        if (e.code === 'Escape') { $('card').hidden = true; this.menu(false); this.stowRope(); }
      });
      addEventListener('keyup', e => { this.keys[e.code] = 0; if (Keys.has('roll', e.code) && !this.home && !this.showing()) this.body(false); });
      addEventListener('blur', () => { this.keys = {}; if (!this.showing()) this.body(false); });
      document.addEventListener('visibilitychange', () => { this.last = performance.now(); this.keys = {}; if (document.hidden) this.save(); });
      /* tiller pad */
      const pad = $('tiller'); if (TOUCH) window.Helm.attach(this, pad); else this.dragPad(pad);
      /* look around */
      const s = $('sea'), pts = new Map(); let pinch = 0, tap = null;
      s.addEventListener('pointerdown', e => {
        tap = pts.size ? null : [e.clientX, e.clientY]; pts.set(e.pointerId, [e.clientX, e.clientY]);
        s.setPointerCapture(e.pointerId);
      });
      s.addEventListener('pointermove', e => {
        const q = pts.get(e.pointerId);
        if (e.pointerType === 'mouse') { this.mouse = [e.clientX, e.clientY]; if (!q) this.hover(); }
        if (!q) return;
        if (tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 6) tap = null;
        const dx = e.clientX - q[0], dy = e.clientY - q[1]; q[0] = e.clientX; q[1] = e.clientY;
        if (pts.size === 2) {
          const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (pinch) this.cams.zoom = clamp(this.cams.zoom * pinch / d, .35, 4);
          pinch = d;
          return;
        }
        if (this.cams.mode === 1 && this.mouse && e.pointerType === 'mouse') return;      // there the view follows the mouse by itself
        /* the view turns the way the finger or the mouse goes; a finger can drag the picture instead (Settings, Controls) */
        const c = this.cams, w = e.pointerType !== 'mouse' && this.ui.look === 'drag' ? -1 : 1; c.az += dx * .0055 * w;
        c.el = clamp(c.el + dy * .004 * w, -.9, 1.1);
        if (c.mode === 1) c.az = clamp(c.az, -3.1, 3.1);
      });
      for (const k of ['pointerup', 'pointercancel'])
        s.addEventListener(k, e => {
          pts.delete(e.pointerId); pinch = 0;
          if (tap && k === 'pointerup') {
            const id = this.pickLine(e.clientX, e.clientY, e.pointerType === 'mouse' ? this.reach() : 20);
            if (id)
              this.openRope(id, true);
            else if ($('more').classList.contains('open')) this.menu(false); else if (!(TOUCH && this.line && this.line.id === 'sheet')) this.stowRope();
          }
          tap = null;
        });
      s.addEventListener('pointerleave', () => this.hover(true));
      s.addEventListener('dblclick', () => { this.cams.az = this.cams.el = 0; this.cams.zoom = 1; });
      s.addEventListener('wheel', e => { e.preventDefault(); this.cams.zoom = clamp(this.cams.zoom * Math.exp(e.deltaY * .001), .35, 4); }, { passive: false });
    }
    /** The steering pad of a computer. On a phone or tablet it is a dial, js/helm.js. */
    /** What a key or a button of a game controller does once, at the moment it goes down. */
    press(id) {
      if (id === 'roll')
        this.body(true);
      else if (id === 'view') this.nextCam(); else if (/^view\d$/.test(id)) this.setCam(+id[4]); else if (id === 'pause') this.setPause(!this.paused);
      else if (id === 'up') {
        if (this.me.capsized && this.readyToRight()) this.me.rightUp();
      } else if (id === 'back') this.openRope('sheet', TOUCH); else if (id === 'hail') this.shout();
    }
    dragPad(pad) {
      const mv = e => { const r = pad.getBoundingClientRect(); this.pad = clamp(((e.clientX - r.left) / r.width - .5) * 2.3, -1, 1); };
      pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); mv(e); e.preventDefault(); });
      pad.addEventListener('pointermove', e => { if (this.pad !== undefined) mv(e); });
      for (const k of ['pointerup', 'pointercancel']) pad.addEventListener(k, () => { this.pad = undefined; });
    }
    /* ---------- the rope in your hands: press a control line and pull its tail down to tighten, let it up to loosen ---------- */
    openRope(id, pin) {
      const L = this.line; if (L && L.id === id) { if (pin && !L.pin) { L.pin = true; this.ropeKeys(); } L.idle = 0; return; }
      if (L && L.held) return;
      const q = lineOf(id); this.line = { id, pin, idle: 0, grab: 0, held: false, col: colour(id) };
      $('pullname').innerHTML = `<span class="long">${q.name}</span><span class="brief">${q.short}</span>`; this.ropeKeys();
      $('pull').hidden = false; this.view.glow(id, this.over); this.pressed();
    }
    /** The rope that was clicked is the one in hand; otherwise it is the mainsheet. */
    inHand() { return this.line && this.line.pin ? this.line.id : 'sheet'; }
    ropeKeys() {
      const L = this.line;
      if (!L) return;
      const own = L.pin && L.id !== 'sheet', t = hintOf(L.id, own); $('pullkeys').textContent = t;
      $('pullback').textContent = own && !Keys.none('back') ? tr`${Keys.of('back')}: mainsheet` : '';
      $('cord').setAttribute('aria-label', tr`${lineOf(L.id).name}. Drag down for more, up for less, or press ${t}.`);
    }
    /** Writes the keys the player has chosen into everything that names one. */
    nameKeys() {
      for (const c of CONTROLS) $('c-' + c.id).querySelector('small').textContent = keysOf(c.id).map(k => Keys.of(k)).join(' / ');
      for (const e of document.querySelectorAll('[data-keys]')) e.textContent = e.dataset.keys.split(' ').map(k => Keys.of(k)).join(', ');
      const k = id => Keys.of(id);
      $('righting').textContent = TOUCH || Keys.none('up') ? tr`Right the boat` : tr`Right the boat (${k('up')})`;
      $('steerkeys').textContent = tr`Steer: ${k('left')} ${k('right')} or drag`;
      window.HowTo.again(); this.ropeKeys();
    }
    stowRope(all) {
      if (!this.line) return;
      const id = this.line.id; this.line = undefined;
      if (TOUCH && id !== 'sheet' && !(this.level && this.me.ctl.autoSheet) && !all) return this.openRope('sheet', true);
      $('pull').hidden = true; this.view.glow(this.over); this.pressed();
    }
    toggleRope(id) { this.line && this.line.id === id && this.line.pin ? this.stowRope() : this.openRope(id, true); }
    pressed() { for (const { id } of CONTROLS) $('c-' + id).setAttribute('aria-pressed', !!this.line && this.line.id === id); }
    menu(open) { $('more').classList.toggle('open', open); $('menu').setAttribute('aria-expanded', open); }
    /** Where the handle travels on the rope: first position and length. */
    run() { const h = $('cord').clientHeight, a = Math.min(74, h * .30); return [a, Math.max(20, h - a - Math.min(40, h * .17))]; }
    gripY() { const [a, l] = this.run(); return a + this.me.ctl[this.line.id] * l; }
    /** Which control line on the boat is under the pointer, if any. */
    pickLine(px, py, reach) {
      let best = reach, id = null;
      const v = this._pv || (this._pv = new THREE.Vector3()), to = p => {
        v.copy(p); this.view.g.localToWorld(v); v.project(this.cam);
        return v.z < 1 ? [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h] : null;
      };
      for (const k in this.view.lines) {
        const pts = this.view.lines[k].map(to);
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          if (!a || !b) continue;
          const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1),
            d = Math.hypot(a[0] + dx * t - px, a[1] + dy * t - py);
          if (d < best) { best = d; id = k; }
        }
      }
      return id;
    }
    /** How near a rope the mouse has to be, in pixels. From the helm the ropes are close, and the view moves with the mouse. */
    reach() { return this.cams.mode === 1 ? 16 : 9; }
    /** Shows which rope a click would take. */
    hover(off) {
      off = off || !!this.home;
      const m = !off && this.mouse, id = m ? this.pickLine(m[0], m[1], this.reach()) : null, T = $('ropename');
      if (m) T.style.transform = `translate(${Math.min(m[0] + 16, this.w - 130)}px,${Math.min(m[1] + 18, this.h - 40)}px)`;
      if (off) this.away = true; else this.away = false;
      if (id === (this.over || null)) return;
      this.over = id || undefined; $('sea').style.cursor = id ? 'pointer' : ''; T.hidden = !id;
      if (id) T.textContent = lineOf(id).name;
      this.view.glow(this.line && this.line.id, this.over);
    }
    drawRope(dt) {
      const L = this.line; if (!L) return; L.idle += dt; if (!L.pin && L.idle > 2.2) return this.stowRope();
      const q = this.ctx('cord');
      if (!q) return;
      const [g, w, h] = q, v = this.me.ctl[L.id], x = w / 2, y = this.gripY(), pct = Math.round(v * 100), [y0, len] = this.run(),
        auto = this.me.ctl[AUTO[L.id]], txt = pct + '%' + (auto ? ' ' + tr`auto` : '');
      if (L.txt !== txt) { L.txt = txt; $('pullv').textContent = txt; $('cord').setAttribute('aria-valuenow', pct); }
      const ideal = L.id === 'sheet' ? this.me.idealSheet() : P.rigGuide(this.me.tws * KN, this.me.twa, this.me.rig)[L.id];
      g.lineCap = 'round'; g.lineJoin = 'round'; const kx = Math.min(1, w / 104); g.translate(x * (1 - kx), 0);
      g.scale(kx, 1);   // narrow rope: squeeze, never clip
      if (this.assist.coach && ideal !== undefined) {                                      // where the coach would cleat it
        const ty = y0 + ideal * len; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 46, ty);
        g.lineTo(x - 26, ty); g.moveTo(x + 26, ty); g.lineTo(x + 46, ty); g.stroke();
      }
      if (L.id === 'board') return this.drawBoard(g, x, y, w, h, L.held);
      /* slack rope hangs in a lazy curve, a loaded one is straight */
      const sway = 9 * (1 - v) * (1 - v),
        px = s => x + sway * Math.sin((s - 40) / Math.max(30, y - 40) * Math.PI * 2 + (RM ? 0 : Math.sin(this.time * 1.6) * .3)) * (s > 40 && s < y ? 1 : 0);
      const path = (a, b) => { g.beginPath(); for (let s = a; s <= b; s += 3) s === a ? g.moveTo(px(s), s) : g.lineTo(px(s), s); g.lineTo(px(b), b); };
      const cord = (a, b) => {
        path(a, b); g.strokeStyle = 'rgba(6,30,38,.55)'; g.lineWidth = 15; g.stroke(); path(a, b); g.strokeStyle = L.col; g.lineWidth = 12; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 2; g.beginPath();
        for (let s = b - ((b - y) % 9 + 9) % 9; s > a + 3; s -= 9) { const c = px(s); g.moveTo(c - 4.5, s + 2.5); g.lineTo(c + 4.5, s - 3.5); }
        g.stroke();
      };
      cord(-8, y);
      /* cam cleat */
      g.save(); g.translate(x, 0); g.scale(y0 / 74, y0 / 74); g.translate(-x, 0);
      g.fillStyle = '#c3cacb'; g.beginPath(); g.roundRect(x - 34, 16, 68, 9, 4); g.fill(); g.beginPath(); g.roundRect(x - 34, 47, 68, 9, 4); g.fill();
      for (const s of [-1, 1]) {
        g.save(); g.translate(x + s * 20, 36); g.rotate(s * (L.held ? .5 : .12)); g.fillStyle = '#14191b'; g.beginPath();
        g.ellipse(0, 0, 12, 15, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5;
        for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(-s * 11, i * 5); g.lineTo(-s * 5, i * 5 + 2); g.stroke(); }
        g.restore();
      }
      g.restore();
      /* handle and tail */
      g.strokeStyle = L.col; g.lineWidth = 8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 3, y + 22, x - 5, y + 33); g.stroke();
      g.fillStyle = 'rgba(6,30,38,.45)'; g.beginPath(); g.roundRect(x - 36, y - 9, 72, 23, 11); g.fill();
      g.fillStyle = L.held ? '#fff' : '#f3f1ea'; g.beginPath(); g.roundRect(x - 36, y - 12, 72, 23, 11); g.fill();
      g.fillStyle = L.col; g.beginPath(); g.roundRect(x - 9, y - 14, 18, 27, 6); g.fill();
    }
    /** The daggerboard slides down through its slot in the deck. */
    drawBoard(g, x, y, w, h, held) {
      const deck = h - Math.min(26, h * .13);
      g.fillStyle = 'rgba(6,30,38,.45)'; g.beginPath(); g.roundRect(x - 24, y, 52, h, 6); g.fill(); g.fillStyle = '#dfe5e4';
      g.beginPath(); g.roundRect(x - 26, y, 52, h, 6); g.fill();
      g.fillStyle = 'rgba(16,45,56,.16)'; g.fillRect(x + 12, y, 14, h); g.strokeStyle = 'rgba(16,45,56,.4)'; g.lineWidth = 2;
      for (let s = y + 26; s < deck; s += 22) { g.beginPath(); g.moveTo(x - 26, s); g.lineTo(x - 14, s); g.stroke(); }
      g.fillStyle = 'rgba(12,80,96,.82)'; g.fillRect(-w, deck, w * 3, h - deck); g.fillStyle = '#f3f1ea';
      g.fillRect(-w, deck - 7, w * 3, 8); g.fillStyle = '#14191b'; g.fillRect(x - 32, deck - 7, 64, 8);
      g.fillStyle = held ? '#fff' : '#f3f1ea'; g.beginPath(); g.roundRect(x - 38, y - 12, 76, 23, 11); g.fill();
      g.fillStyle = '#5d6b70'; g.beginPath(); g.roundRect(x - 13, y - 5, 26, 9, 4); g.fill();
    }
    setCtl(id, v) {
      const c = this.me.ctl;
      if (id === 'hike') this.lean = null;
      c[id] = clamp(v, 0, 1);
      if (c[AUTO[id]]) { c[AUTO[id]] = false; $('a-' + id).checked = false; }
    }
    /** Hiking for as long as the key is held: right out, and back when it is let go. Back to the boat's own hiking if that is on, or else to sitting on the side deck. */
    leanOut(dt, on) {
      const c = this.me.ctl; if (on && !this.lean) { this.lean = { auto: c.autoHike }; c.autoHike = false; } const L = this.lean; if (!L) return;
      if (on)
        c.hike += clamp(1 - c.hike, 0, 2.4 * dt);
      else if (L.auto) this.sitUp(); else { c.hike += clamp(SIT - c.hike, -2.4 * dt, 2.4 * dt); if (Math.abs(c.hike - SIT) < .005) this.sitUp(); }
    }
    sitUp() { const L = this.lean; if (!L) return; this.lean = null; if (L.auto) this.me.ctl.autoHike = true; else this.me.ctl.hike = SIT; }
    showing() { return !!this.level && this.level.mode === 'watch'; }
    /** Body weight and hands: rolls the boat through a tack or gybe or, stopped head to wind, pushes the boom out. */
    body(on) {
      const b = this.me; if (!on) { b.push = 0; b.roll(false); return; }
      if (b.capsized) return; if (Math.abs(b.twa) < 32 * D && b.sog < .8) b.push = b.boom < 0 ? -1 : 1; else b.roll(true);
    }
    /** Vang, cunningham and outhaul follow the rig guide for the wind and course, at the pace of a pair of hands. */
    autoTrim(dt) {
      const b = this.me, c = b.ctl;
      if (b.capsized || !(c.autoVang || c.autoCunningham || c.autoOuthaul)) return;
      const g = P.rigGuide(b.tws * KN, b.twa, b.rig);
      for (const id of ['vang', 'cunningham', 'outhaul']) if (c[AUTO[id]]) c[id] += clamp(g[id] - c[id], -.3 * dt, .3 * dt);
    }
    setWind(kn) {
      const w = this.wind; w.set(kn);
      if (w.alive !== null) w.alive = w.t;
      this.felt = null; $('wind').value = kn; $('windv').textContent = tr`${kn} kn`;
      for (const b of $('winds').children) b.setAttribute('aria-checked', +b.dataset.kn === kn);
      clearTimeout(this.wt);
      this.wt = setTimeout(() => { this.sea.build(this.wind); this.sky(true); this.save(); }, 120);
    }
    /** The sky that goes with the wind and the place (js/skies.js). this.mood is the number it is chosen by: a race's own, or a new one for every sail; 0, the usual sky, in the menu and in the lessons. */
    sky(slow) { const kn = Math.round(this.wind.mean * KN); this.world.setSky(window.Skies.pick(kn, this.mood, this.at?.id), kn, slow); }
    setPause(p) { if (this.race && this.race.net) p = false; this.paused = p; $('pause').textContent = p ? tr`Resume` : tr`Pause`; }
    nextCam() { this.setCam((this.cams.mode + 1) % 4); }
    setCam(i) {
      const c = this.cams; c.mode = i; c.mx = c.my = 0; this.hover(true); this.mouse = null; c.az = c.el = 0; c.zoom = 1;
      c.jump = 1; $('cam').textContent = [tr`Chase view`, tr`Helm view`, tr`Sail view`, tr`Overhead`][c.mode];
    }
    say(t, s = 4) { this.msg = t; this.msgT = s; }
    state() {
      const m = this.me;
      return {
        ctl: this.keep
          ? { ...this.keep.ctl, tiller: 0 }
          : { ...m.ctl, tiller: 0, sheet: this.home ? this.home.sheet : m.ctl.sheet, ...(this.lean && this.lean.auto ? { autoHike: true } : {}) },
        kn: this.keep
          ? this.keep.kn
          : this.race && (this.race.C.race.kn || this.race.net || this.race.cup || this.race.how?.fixed)
            ? this.race.kn0
            : this.stay || Math.round(this.wind.mean * KN),
        trip: this.trip, stars: this.stars, coach: this.assist.coach, push: this.assist.push, rules: this.assist.rules, ui: this.ui,
        bests: this.bests, profile: this.profile, log: this.log, visits: this.visits, gain: this.gain, have: this.have,
        wallet: this.wallet, care: window.Care.tidy(this.care), cups: this.cups, week: this.week, badges: this.badges,
        play: this.play, met: this.met, kept: this.kept, pos: [m.x, m.z, m.heading, m.u]
      };
    }
    /** The boat and the sailor wear what was bought. */
    dressed() { this.view.wear(window.Shop.look(window.Shop.kit(this))); this.view.crew(window.Crew.who(this)); this.soil(); }
    /** The dirt and the wear on the hull. The club's boats for the levels are clean. */
    soil() { this.soiled = !this.lent(); this.view.grime(this.lent() || !this.care ? window.Grime.CLEAN : this.care.p); }
    /** here: only in this browser, not in the account yet. */
    save(here) {
      try { const { pos, ...s } = this.state(); localStorage.setItem('catspaw', JSON.stringify(s)); } catch (e) { /* storage is optional */ }
      if (!here) window.Online?.dirty();
    }
    /** Takes over the player's details and results as they are in the account. */
    adopt(s) {
      const { photo, look, num, nat, rig } = this.profile; this.profile = { ...s.profile }; this.log = s.log;
      this.stars = s.stars; this.bests = s.bests; this.gain = s.gain; this.have = s.have;
      if (s.trip) this.trip = s.trip;
      if (!Object.keys(this.gain).length) this.wallet = freshWallet();
      window.Care.begin(this, s.care); this.cups = Season.tidy(s.cups); this.week = window.Week.tidy(s.week);
      this.badges = window.Week.tidyBadges(s.badges); window.Week.award(this);
      if (!this.log.length) { window.Ghost.clear(); window.Reel?.clear(); }
      if (this.home)
        this.setRig(P.RIGS[this.profile.rig] ? this.profile.rig : '6');
      else this.profile.rig = this.ownRig || this.me.rig.id;   // never change the sail under way
      const q = this.profile;
      if (photo && q.num === num && q.nat === nat && q.rig === rig) { q.photo = photo; q.look = look; }
      this.view.setNumber(q.num || '218604', q.nat || ''); this.dressed(); this.save(); window.Shop.show(this);
    }
    /** The boxes in Settings follow what the boat does by itself. A lesson has its own way, and the player's comes back afterwards. */
    boxes() { for (const id in AUTO) $('a-' + id).checked = !!this.me.ctl[AUTO[id]]; }
    restore() {
      let s = {}; try { s = JSON.parse(localStorage.getItem('catspaw')) || {}; } catch (e) { /* storage is optional */ }
      const h = window.claude && window.claude.hot; if (h && h.data && h.data.ctl) s = h.data;
      if (s.ctl) for (const k in this.me.ctl) if (typeof s.ctl[k] === typeof this.me.ctl[k]) this.me.ctl[k] = s.ctl[k];
      if (s.pos) {
        [this.me.x, this.me.z, this.me.heading, this.me.u] = s.pos; const sh = this.me.ctl.sheet;
        this.me.settle(this.wind.from); this.me.ctl.sheet = sh;
      }
      if (s.ui) for (const k in UI) if (k in s.ui) this.ui[k] = s.ui[k];
      if (!Array.isArray(this.ui.hide)) this.ui.hide = [...UI.hide];
      this.ui.lay = window.Arrange.clean(this.ui.lay);
      if (!this.ui.vol || typeof this.ui.vol !== 'object') this.ui.vol = {};
      this.sound.vol = this.ui.vol;
      if (this.ui.snd) this.sound.later();
      if (s.ui && !s.ui.v && !this.ui.hide.includes('route')) this.ui.hide.push('route');
      this.ui.v = UI.v; Keys.load(this.ui.keys, this.ui.signs); Keys.changed(); Keys.note();
      this.assist.coach = s.coach ?? true; this.assist.push = s.push ?? false; this.assist.rules = s.rules ?? true;
      this.bests = s.bests && typeof s.bests === 'object' ? s.bests : s.best ? { club: s.best } : {};
      this.stars = s.stars && typeof s.stars === 'object' ? s.stars : {};
      this.kept = +s.kept || 0; this.cups = Season.tidy(s.cups); this.week = window.Week.tidy(s.week);
      this.badges = window.Week.tidyBadges(s.badges); this.play = Season.tidyPlay(s.play);
      this.met = 'met' in s ? s.met : Object.keys(s).length ? 'old' : ''; this.boxes();
      $('a-coach').checked = this.assist.coach; $('a-push').checked = this.assist.push;
      $('a-rules').checked = this.assist.rules;
      this.profile = s.profile && typeof s.profile === 'object' ? s.profile : {};
      this.setRig(P.RIGS[this.profile.rig] ? this.profile.rig : '6'); this.log = Array.isArray(s.log) ? s.log : [];
      for (const k of ['gain', 'have']) this[k] = s[k] && typeof s[k] === 'object' && !Array.isArray(s[k]) ? s[k] : {};
      if (typeof s.wallet === 'string') this.wallet = s.wallet;
      this.dressed(); window.Week.award(this); this.visits = +s.visits || 0;
      if (s.trip) this.trip = { m: +s.trip.m || 0, v: +s.trip.v || 0 };
      window.Care.begin(this, s.care); this.view.setNumber(this.profile.num || '218604', this.profile.nat || '');
      this.setWind(clamp(s.kn || 11, 4, 24)); if (h && h.snapshot) h.snapshot(() => this.state());
    }
    resize() {
      const w = innerWidth, h = innerHeight; if (w === this.w && h === this.h && this.scale === this.ps) return; this.w = w; this.h = h; this.ps = this.scale;
      this.renderer.setPixelRatio(this.scale); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 60 : 46;
      this.cam.updateProjectionMatrix(); this.world.spray.material.uniforms.uS.value = h * this.scale;
    }

    /** Destinations that have opened since the last look. told: they are shown some other way than on the water. */
    arrivals(told) {
      const X = window.Places;
      if (!X) return [];
      const now = X.ALL.filter(p => X.open(this, p)), old = this.opened, A = old ? now.filter(p => !old.includes(p)) : [];
      this.opened = now;
      if (A.length) {
        this.save();
        if (!told) this.say(A.length === 1 ? tr`New on the map: ${A[0].name}` : tr`New on the map: ${A.map(p => p.name).join(', ')}`, 7);
      }
      return A;
    }

    /* ---------- racing ---------- */
    /** how: { level, boats, kn, seed, cup } from js/season.js; without it the rivals are as the player chose them last. net: an online race (js/rooms.js). The other boats are the players in it, and the clock, the wind and the waves are the ones they all share. */
    startRace(C = COURSES.club, net, how) {
      if (this.race) this.endRace();
      const V = C.race; this.setPlace(window.Places?.of(V)); const kn0 = Math.round(this.wind.mean * KN);
      this.wind.gust = V.gust; this.wind.chop = V.chop; how = net ? {} : { ...(how || Season.fleet(this, V)) };
      how.seed ??= this.seed ?? this.seedOf(V); this.wind.plan = Tactics.plan(V, net ? net.seed : how.seed, how.plain);
      this.wind.flow = this.wind.plan.flow; this.seed = undefined;
      if (how.rig && how.rig !== this.me.rig.id) { this.ownRig = this.me.rig.id; this.me.setRig(how.rig); }
      this.world.setHills(V.hills, !!V.light); this.layCourse(C);
      this.setWind(net ? V.kn || net.kn : how.kn || V.kn || kn0);
      $('wind').disabled = !!(V.kn || net || how.cup || how.fixed);
      this.mood = window.Skies.dice(net ? net.seed : how.seed); this.sky();
      const len = net ? 40 : window.Signals.LENGTHS.includes(how.start) ? how.start : 40;
      this.likeAll(net ? net.seed : how.seed, len - 40); how.kn = Math.round(this.wind.mean * KN);
      if (net)
        this.meet(net);
      else while (this.rivals.length < how.boats - 1) {
        const i = this.rivals.length, n = this.pool[i][0], r = new Rival(i, this.wind, this.me.rig.id, how.level, V.tough);
        r.view = this.mate(i, this.me.rig.id); r.view.setNumber(n, ''); r.view.wear();
        r.view.crew(window.Looks.rival(i)); r.view.g.visible = r.view.wake.mesh.visible = true; r.view.wake.clear();
        this.rivals.push(r);
      }
      this.wind.plan.gun = this.wind.t + len; const m = this.me, at = waiting(this.wind, net ? net.slot : undefined);
      this.turn = undefined; m.reset(...at, this.wind.from - 60 * D); const c = { ...m.ctl }; m.settle(this.wind.from);
      m.ctl.sheet = c.autoSheet ? m.ctl.sheet : .5; this.view.wake.clear();
      this.prime = null;
      this.shadow(!net && how.ghost !== 0 && (how.ghost || how.week !== undefined) ? window.Ghost.get(this.ghostKey(C.id, how), !how.plain) : null);
      if (this.rivals.some(r => !r.view.ripe) || this.shade && !this.rvg.ripe) this.curtain();
      this.race = { C, kn0, net, how, cup: net ? null : how.cup, office: new window.Signals.Office(len), t: -len, leg: 0, ok: false, done: 0, order: [] };
      this.acc = 0; document.body.classList.toggle('versus', !!net);
      $('again').textContent = net ? tr`Back to the room` : how.cup ? tr`Next race` : tr`Race again`;
      this.cams.h = m.heading; this.cams.jump = 1; $('race').textContent = tr`Leave race`;
      document.body.classList.add('racing'); $('over').hidden = true; this.setPause(false);
      if (this.shade)
        this.say(tr`The half see-through boat is you in your best race, ${mmss(this.shade.q.t)}. The wind is the same as then.`, 8);
      else {
        this.say(Tactics.forecast(this.wind.plan), 9);
        if (this.assist.coach) this.race.tip = 10 - len;
      }      // what it means follows when that has been read
      if (net && net.back) this.comeBack(net.back);
    }
    /** The page was loaded again in the middle of an online race: on from where the boat was last, at the time it is now. */
    comeBack(q) {
      const R = this.race, m = this.me, T = Math.min(q.now, 3600), h = 1 / 30;
      if (T < -38) return;
      for (let t = -40; t < T; t += h) { this.wind.step(h); this.sea.step(h, this.wind); }
      R.t = T; R.office.step(T); Object.assign(m, q.b, { u: 0, v: 0, r: 0, p: 0 });
      Object.assign(m.ctl, q.ctl, { tiller: 0 });
      Object.assign(R, { leg: Math.min(q.leg, R.C.legs.length - 1), ok: q.ok, thru: q.thru, owe: q.owe, dsq: q.dsq });
      this.cams.h = m.heading; this.view.wake.clear(); this.say(tr`You are back in the race`, 4);
    }
    /** A boat lent by the club, always clean and in good order: in the levels, in the race of the week and in online races. */
    lent() { return !!this.level || !!this.race && (!!this.race.net || this.race.how.week !== undefined); }
    /** The race from above, with everybody's track (js/replay.js). */
    replay() {
      const R = this.race;
      if (!R || !R.rec) return;
      this.keys = {}; this.sortOrder();
      window.Replay.open(R.rec, ['#c93a16', ...this.rivals.map((r, i) => this.pool[i][2])], tr`Replay: ${R.C.race.name}`, R.order);
    }
    /** The same number gives the same gusts and the same waves: for everybody in an online race and in the race of the week, and for a race against one's own best. */
    likeAll(seed, early = 0) {
      const w = this.wind, run = w.mean * .8 * (seed - early); w.t = seed - early;
      w.drift = [Math.sin(w.from + Math.PI) * run, -Math.cos(w.from + Math.PI) * run]; this.sea.build(w);
      this.sea.c.forEach((c, i) => { c.ph = i * 2.1; });
    }
    ghostKey(id, how) { return how && how.week !== undefined ? window.Week.key(how.week) : this.bestKey(id); }
    /** The player's best race as a boat beside them; q: from Ghost.get(), or nothing. */
    shadow(q) {
      this.shade = q ? new window.Ghost.Shade(q, this.wind) : null; if (!q) { if (this.rvg) this.rvg.g.visible = false; return; }
      const o = this.view.opt, v = this.phantom(q.c); v.setNumber(o.number, o.nat); v.crew(o.who); v.g.visible = true;
    }
    phantom(rig) {
      if (!this.rvg) { const o = this.view.opt; this.rvg = new BoatView(this.world, this.models, { ...o, rig, kit: null, mate: true }); this.rvg.ghostly(); }
      return this.rvg;
    }
    /** The boats of an online race, each in its own place below the line. */
    meet(net) {
      const w = this.wind, up = w.from - 60 * D;
      this.ownRig = this.me.rig.id; if (net.rig) this.me.setRig(net.rig);
      net.crew.forEach((s, i) => {
        const n = this.pool[i][0], rig = net.rig || s.rig, r = new window.Remote(s, ...waiting(w, s.slot), up, rig, w.from); r.view = this.mate(i, rig);
        r.view.setNumber(s.num || n, s.nat); r.view.wear(window.Shop.look(s.kit)); r.view.crew(s.who);
        r.view.g.visible = r.view.wake.mesh.visible = true; r.view.wake.clear(); this.rivals.push(r);
      });
      $('tags').innerHTML = this.rivals.map((r, i) => `<b style="border-color:${this.pool[i][2]}">${window.Room.esc(r.name)}</b>`).join('');
    }
    /** A player has gone: their boat leaves the water, their result stays. */
    part(r) { r.gone = true; r.view.g.visible = r.view.wake.mesh.visible = false; }
    others() { return this.rivals.filter(r => !r.gone).map(r => r.b); }
    /** Online the finishing times arrive in any order. */
    sortOrder() {
      const R = this.race;
      if (R.net)
        R.order = [
          [R.dsq || R.dnf ? 0 : R.done, 'You'], ...this.rivals.map(r => [r.dsq || r.dnf ? 0 : r.done, r.name])
        ].filter(a => a[0]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    }
    endRace() {
      const R = this.race;
      if (!R) return;
      if (R.done && R.reel !== 2) window.Reel?.keep(this);
      if (this.ownRig) { this.me.setRig(this.ownRig); this.ownRig = null; }
      this.shadow(null);
      if (R.net) { R.net.out(); $('tags').innerHTML = ''; document.body.classList.remove('versus'); }
      this.rivals.forEach(r => { r.view.g.visible = r.view.wake.mesh.visible = false; });
      this.rivals = []; this.race = null; $('race').textContent = tr`Race`; document.body.classList.remove('racing');
      $('over').hidden = true; $('wind').disabled = false;
      this.wind.gust = this.wind.chop = 1; this.wind.plan = this.wind.flow = null; this.world.setHills(1, true);
      this.layCourse(COURSES.club); this.guide.update(null);
      this.setWind(R.C.race.kn || R.net || R.cup || R.how?.fixed ? R.kn0 : Math.round(this.wind.mean * KN));
    }
    /** The umpire, the wind memory and the recorder of this race, made on the first step. */
    office() {
      const R = this.race, boats = [{ o: R, b: this.me, name: 'You' }, ...this.rivals.map(r => ({ o: r, b: r.b, name: r.name }))];
      R.calls = []; R.avg = this.wind.from; R.tac = {};
      R.ump = new Rules.Umpire(R.C, boats, e => this.umpired(e), !!R.net, () => this.world?.land);
      R.ump.easy = !R.net && this.assist.rules === false;
      if (window.Track) R.rec = new window.Track(R.C, boats, this.wind, R.t);
      R.swims = R.fouls = 0;
      if (!R.net) R.path = new window.Ghost.Rec(this.me);
    }
    /** A decision of the umpire, told to the player when it concerns them. */
    umpired(e) {
      const R = this.race, W = Rules.WHY[e.why]; R.calls.push(e);
      if (!e.i && e.turns && !R.done) { R.fouls++; window.Device.nudge('foul'); }
      const two = n => n === 1 ? tr`one penalty turn` : tr`${n} penalty turns`;
      if (e.k === 'done') { if (!e.i) this.say(e.left ? tr`One turn done. Keep turning the same way` : tr`Penalty done. Sail on`, 4); return; }
      if (e.k === 'pushed') { if (!e.i) this.say(tr`You were pushed onto the mark. No penalty`, 4); return; }
      if (e.k === 'mark') { if (!e.i) this.say(e.turns ? tr`You touched the mark: ${two(e.turns)}` : tr`You touched the mark`, 5); return; }
      if (this.called(e)) return;
      if (!e.i) this.say(e.turns ? tr`${W[0]}: ${two(e.turns)}` : W[0], 6); else if (!e.j) this.say(e.turns ? tr`${W[1]}: ${two(e.turns)} for her` : W[1], 5);
    }
    /** What is called across the water, and the warning before a penalty for luffing. True when that was all. */
    called(e) {
      const R = this.race, name = i => this.rivals[i - 1]?.name || '';
      if (e.k === 'luff') { this.say(tr`You came from behind to leeward. Bear away to your own course, do not push her up`, 4); return true; }
      if (e.k === 'hail') {
        if (!e.i) { this.say(tr`You call: “Room to tack!”`, 3); R.hail = R.t; }
        else if (!e.j) { this.say(tr`${name(e.i)} calls: “Room to tack!” Tack now, or answer her and keep clear`, 6); window.Device.nudge('foul'); }
        return true;
      }
      if (e.k === 'you') {
        if (!e.i) {
          this.say(tr`You answer: “You tack!” Now keep clear of her`, 4); R.you = R.t;
        } else if (!e.j) this.say(tr`${name(e.i)} answers: “You tack!” Tack now, she keeps clear`, 5);
        return true;
      }
      if (e.k === 'now') {
        if (!e.i && !R.net?.dead && this.race.ump.called(0)?.state === 'turns') this.say(tr`She is tacking. Tack now as well`, 4);
        return true;
      }
      return false;
    }
    /** The button on the water: call for room to tack, or answer such a call. */
    shout() {
      const V = this.level; if (V && V.L.hail && V.run && !this.paused) { if (V.run.hail()) this.say(tr`You call: “Room to tack!”`, 3); return; }
      const U = this.race?.ump; if (!U || this.race.done || this.paused) return; if (U.asked(0)) { U.answer(0); return; }
      if (!U.hail(0))
        this.say(U.stopped(0) === null
          ? tr`Call for room to tack only when you are close-hauled and soon have to avoid something`
          : tr`Nobody is in your way. Just tack`, 4);
    }
    raceStep(dt) {
      const R = this.race, C = R.C, before = R.t;
      if (!R.ump) this.office();
      R.t += dt;
      if (R.tip !== undefined && R.t > R.tip) {
        R.tip = undefined; const T = this.w > 600 && this.h > 500 ? Tactics.tip(this.wind.plan) : Tactics.drift(this.wind.flow);
        if (T) this.say(T, 10);
      }
      if (R.net) this.overheard();
      R.ump.step(R.t, dt);
      if (R.rec) { R.rec.step(R.t); if (R.done) window.Reel?.mind(this); }
      if (R.path && !R.done) R.path.step(R.t, R.leg);
      if (this.shade) this.shade.step(dt, R.t, this.wind, this.sea);
      if (!!this.me.capsized !== !!R.wet) { R.wet = !!this.me.capsized; if (R.wet) R.swims++; }
      for (const b of [this.me]) if (before < 0 && R.t >= 0) this.say(b.z < 0 ? tr`Over early. Go back below the line` : tr`Start!`, 4);
      const e = Course.track(C, R, this.me, R.t), s = C.legs[R.leg];
      if (e === 'start') {
        R.late = Math.round(R.t * 10) / 10; this.say(tr`Clean start`, 3);
      } else if (e === 'thru') this.say(tr`Through the gate`, 3); else if (e === 'back') this.say(tr`Go round the outside of a buoy, not back through the gate`, 5);
      else if (e === 'wrong') this.say(tr`Wrong way round. Keep the mark on your left`, 5); else if (e === 'leg') {
        R.mark ??= 1 + this.rivals.filter(r => r.leg > 0 || r.done).length;
        const d = this.shade ? this.shade.gap(R.leg - 1, R.t) : null;
        this.say(d === null
          ? tr`Rounded. Next: ${low(Course.nameOf(s))}`
          : `${tr`Rounded. Next: ${low(Course.nameOf(s))}`}. ${this.lead(d)}`, d === null ? 4 : 5);
      } else if (e === 'finish') this.cross(R, 'You');
      this.signal(R.office.step(R.t, this.early())); this.watchTick(-R.t);
      if (R.held && !R.done && R.owe && R.t - R.held > 45) { R.done = R.held; R.dsq = true; this.finish(); }
      if (!R.closed) this.window();
      if (!R.net)
        for (const r of this.rivals)
          if (r.dnf)
            continue;
          // over early: back below the line first, like you
          else if (Course.track(C, r, r.b, R.t) === 'finish') this.cross(r, r.name); else if (!r.ok && R.t > 60 && r.b.z < 0) r.ok = true;
    }
    /** Online: the others' calls come with the news of their boats. */
    overheard() {
      const U = this.race.ump; this.rivals.forEach((r, i) => {
        if (r.hail && !r.hailed && !r.gone) U.hail(i + 1, true); if (r.you && !r.said && !r.gone) U.answer(i + 1); r.hailed = r.hail; r.said = r.you;
      });
    }
    /** How many boats crossed before the gun and have not been back behind the line since. */
    early() {
      const R = this.race;
      return R.t < 0 || R.t > 300 ? 0 : (!R.ok && !R.done && this.me.z < 0 ? 1 : 0) + this.rivals.filter(r => !r.gone && !r.ok && !r.done && r.b.z < 0).length;
    }
    /** What the race office shows and sounds. now: from Signals.Office. In a lesson with a start there is only the horn. */
    signal(now, quiet) {
      const R = this.race, m = this.me, L = this.launch, far = Math.hypot(L.x - m.x, L.z - m.z),
        side = Math.sin(Math.atan2(L.x - m.x, -(L.z - m.z)) - this.cams.h - (this.cams.az || 0));
      for (const [k, horn] of now) {
        if (horn) this.sound.horn(horn, far, side); if (k === 'start') window.Device.nudge('horn'); if (quiet || !R) continue; const n = R.office.len / 60;
        if (k === 'warning') this.say(`${tr`${n} minutes to the start: the class flag goes up.`} ${Tactics.forecast(this.wind.plan)}`, 9);
        else if (k === 'preparatory') this.say(tr`Flag P goes up: from now on you are racing, and the rules of racing hold`, 6);
        else if (k === 'minute') this.say(tr`One minute to go: flag P comes down`, 5);
        else if (k === 'recall') this.say(!R.ok && m.z < 0
          ? tr`Flag X: you were over the line too early. Sail back below it, then start`
          : tr`Flag X: somebody was over the line too early. Not you, sail on`, 6);
      }
    }
    /** Which flags are up on the launch just now. */
    flying() { const V = this.level; return this.race ? this.race.office.up : V && V.L.count && V.office && V.mode !== 'read' ? V.office.up : null; }
    /** The sailor's watch: every minute, and the last seconds one by one. t: seconds to the start. */
    watchTick(t) {
      const n = Math.ceil(t);
      if (n === this.sec) return;
      const was = this.sec; this.sec = n;
      if (was === undefined || was !== n + 1) return;
      if (n > 0 && (n <= 5 || n === 10 || n === 20 || n === 30 || n % 60 === 0)) this.sound.beep(n % 60 === 0);
    }
    /** The first boat home starts the clock for the others (rule 35): whoever is not in when it runs out did not finish. Without any boat home the race ends after half an hour. */
    window() {
      const R = this.race, home = [R, ...this.rivals].map(o => o.done && !o.dsq && !o.dnf ? o.done : Infinity), first = Math.min(...home),
        who = home.indexOf(first);
      if (first < Infinity && !R.first) {
        R.first = first;
        if (!R.done && who) this.say(tr`${this.rivals[who - 1].name} has finished. The race closes in ${mmss(Course.window(first))}`, 6);
      }
      R.end = first < Infinity ? first + Course.window(first) : 1800; if (R.t < R.end) return;
      R.closed = true; if (!R.net) for (const r of this.rivals) if (!r.done) r.dnf = true;
      if (!R.done) { R.done = R.end; R.dnf = true; R.owe = 0; this.finish(); }
    }
    /** Leaving a race that has started counts as retired, so the game asks first. then: what the player wanted to do. */
    quit(then) {
      const R = this.race;
      if (!R || R.done || R.t < 0) return then();
      this.menu(false); const was = this.paused;
      if (!R.net) this.setPause(true);
      this.keys = {};
      const shut = () => { $('quit').hidden = true; if (this.race === R) this.setPause(was); };
      $('quit').hidden = false;
      $('qstay').onclick = () => { shut(); $('sea').focus?.({ preventScroll: true }); };
      $('qgo').onclick = () => { shut(); this.retire(); then(); };
      $('qstay').focus({ preventScroll: true });
    }
    retire() {
      const R = this.race;
      if (!R || R.net || R.done) return;
      this.enter({ ...this.entry([...R.order, ...this.behind(), 'You'], R.t), q: 3 }); window.Shop.trim(this, 1000);
      this.save();
    }
    /** The rivals that are still sailing, the leader first. */
    behind() { return this.rivals.filter(r => !r.done && !r.dsq).sort((a, b) => this.prog(b.b, b) - this.prog(a.b, a)).map(r => r.name); }
    /** Seconds before or behind the ghost. */
    lead(d) {
      return d > 0
        ? tr`${window.num(d, 1)} s ahead of your best race`
        : d < 0 ? tr`${window.num(-d, 1)} s behind your best race` : tr`Level with your best race`;
    }
    /** A line for the logbook. l: how strong the rivals were, unless medium. s: seconds after the gun, f: rules broken, w: the week whose race it was. q: 1 disqualified, 2 did not finish, 3 retired. */
    entry(o, t) {
      return {
        r: this.race.C.id, c: this.me.rig.id, d: Date.now(), t: Math.round(t * 10) / 10, k: Math.round(this.wind.mean * KN), o, b: 0,
        ...(this.race.how?.level !== undefined && this.race.how.level !== 1 ? { l: this.race.how.level } : {}),
        ...(this.race.net ? {} : { s: this.race.late, f: this.race.fouls || 0 }),
        ...(this.race.how?.week !== undefined ? { w: this.race.how.week } : {})
      };
    }
    /** Into the logbook, and onto the table of the championship it belongs to. */
    enter(L) { const R = this.race; this.log.push(L); if (R.cup) Season.add(this, R.cup, L); }
    /** Over the finishing line. With a penalty still to do she has not finished (rule 44.2): turns first, then back to the course side and over the line again. */
    cross(o, name) {
      const R = this.race;
      if (o.owe) {
        o.held = o.held || o.done; o.done = 0;
        if (o === R) this.say(tr`You still have a penalty to do. Turn, go back to the course side and cross the line again`, 8);
        return;
      }
      R.order.push(name); const f = R.C.legs[R.C.legs.length - 1].c;
      this.sound.horn(o === R ? .8 : .3, Math.hypot(f[0] - this.me.x, f[1] - this.me.z));
      if (o === R) {      // a sound for every boat that finishes
        this.sortOrder(); this.finish(); }
    }
    finish() {
      const had = window.Shop.earned(this), R = this.race, id = R.C.id, t = R.done, wk = R.how.week, key = this.bestKey(id), old = this.bests[key],
        bad = R.dsq || R.dnf, place = R.order.indexOf('You') + 1;
      if (wk !== undefined)
        R.better = !bad && window.Week.sailed(this, wk, t, place);
      else { R.better = !bad && (!old || t < old); if (R.better) this.bests[key] = t; }
      if (this.shade && !bad && t < this.shade.q.t) R.shade = this.shade.q.t - t;
      if (!R.net && !bad) window.Ghost.keep(this.ghostKey(id, R.how), R.path, t, this.me.rig.id, R.how);
      if (!R.net)
        this.enter({ ...this.entry([...R.order, ...this.behind(), ...(bad ? ['You'] : [])], t), b: R.better ? 1 : 0, ...(bad ? { q: R.dsq ? 1 : 2 } : {}) });
      else if (!bad && this.rivals.length) this.care.n[this.wallet] = (this.care.n[this.wallet] || 0) + 1,
        window.Shop.add(this, window.Shop.net(this.rivals.filter(r => !r.gone && !(r.done && r.done < R.done)).length));
      R.goals = window.Week.note(this, {
        fine: !bad, late: R.late, fouls: R.fouls, boats: this.rivals.length + 1, place, level: R.how.level, mark: R.mark,
        kn: Math.round(this.wind.mean * KN), swims: R.swims, week: wk !== undefined, cup: !!(R.cup && R.cup.over)
      });
      R.badges = window.Week.award(this);
      R.coins = window.Shop.earned(this) - had;
      R.fresh = !R.net && !bad && R.order[0] === 'You' && this.log.filter(L => L.r === id && window.Shop.wins(L)).length === 1;
      window.Shop.trim(this, 1000); this.save(); R.opened = this.arrivals(true); R.show = 2.2;
      const pos = R.order.indexOf('You');
      if (bad) return this.say(R.dsq ? tr`Disqualified: the penalty turns were not done` : tr`The race is closed. You did not finish in time`, 6);
      this.say([
        tr`Finished first`, tr`Finished second`, tr`Finished third`, tr`Finished fourth`, tr`Finished fifth`, tr`Finished sixth`,
        tr`Finished seventh`, tr`Finished eighth`, tr`Finished ninth`, tr`Finished tenth`
      ][pos], 4);
    }
    /** Goals of the week and badges that this race has brought. */
    merits() {
      const R = this.race, e = $('overg'), W = window.Week,
        L = [...(R.goals || []).map(q => `${tr`Goal of the week reached`}: ${q.text()}`), ...(R.badges || []).map(B => `${tr`New badge`}: ${B.name}`)];
      if (R.shade && R.better) L.unshift(tr`${window.num(R.shade, 1)} s faster than your best race`);
      e.hidden = !L.length; const h = L.map(t => `<p>${t}</p>`).join('');
      if (e.innerHTML !== h) e.innerHTML = h;
    }
    /** The parts of the result card that belong to a championship. */
    cupCard() {
      const R = this.race, Q = R.cup, b = $('overcup'); b.hidden = !Q || !Q.races.length;
      if (b.hidden) return;
      const t = R.table ? tr`Result of this race` : Season.word(Q);
      if (b.textContent !== t) b.textContent = t;
      const next = Q.over ? tr`Main menu` : tr`Race ${Q.races.length + 1} of ${Q.n}`; if ($('again').textContent !== next) $('again').textContent = next;
      if (Q.over && !R.told) {
        R.told = 1; R.table = true; const [p] = Season.stand(Q);
        this.say(p === 1 ? tr`You won the championship` : tr`The championship is over. You are ${Season.nth(p)}`, 6);
      }
    }
    /** Result card: rivals still out on the course are filled in as they finish. */
    standings() {
      const Q = this.race.cup; this.cupCard(); $('over').classList.toggle('many', this.rivals.length > 5 || !!Q);
      if (Q && this.race.table && this.race.filled) {
        const h = Season.sheet(Q), [p] = Season.stand(Q);
        if (this.overH === h) return;
        this.overH = h; $('overl').hidden = true; $('overs').hidden = false; $('overs').innerHTML = h;
        $('overt').textContent = `${this.race.C.race.name}. ${Season.word(Q)}`;
        if (Q.over) $('over').querySelector('h2').textContent = p === 1 ? tr`Champion` : tr`${nth(p)} of ${Q.boats} overall`; return;
      }
      $('overl').hidden = false; $('overs').hidden = true;
      this.sortOrder();
      const R = this.race, pos = R.order.indexOf('You') + 1, best = this.bests[this.bestKey(R.C.id)], out = this.behind(),
        rival = n => this.rivals.find(r => r.name === n), at = n => n === 'You' ? R.done : rival(n).done;
      $('over').querySelector('h2').textContent = R.dsq
        ? tr`Disqualified`
        : R.dnf ? tr`Did not finish` : pos === 1 ? tr`You won` : tr`${nth(pos)} of ${this.rivals.length + 1}#place`;
      $('overt').textContent = R.dsq
        ? tr`You crossed the line without doing your penalty turns. The result does not count`
        : R.dnf
          ? tr`The race closed ${mmss(Course.window(R.first || 0))} after the first boat. Every race has a time limit like this`
          : R.better ? tr`${R.C.race.name}: ${mmss(R.done)}, your best time here` : tr`${R.C.race.name}: ${mmss(R.done)}. Your best is ${mmss(best)}`;
      const bad = [...(R.dnf || R.dsq ? ['You'] : []), ...this.rivals.filter(r => r.dsq || r.dnf && r.done).map(r => r.name)],
        fate = r => r.dsq ? tr`Disqualified` : r.gone ? tr`Left the race` : r.dnf ? tr`Did not finish` : tr`Still racing`,
        h = [...R.order, ...out, ...bad].map(n => `<li${n === 'You' ? ' class="me"' : ''}><span>${n === 'You' ? tr`You` : R.net ? window.Room.esc(n) : n}</span><span>${bad.includes(n) || out.includes(n) ? fate(n === 'You' ? R : rival(n)) : mmss(at(n))}</span></li>`).join('');
      if (this.overH !== h) {
        $('overl').innerHTML = this.overH = h; const me = $('overl').querySelector('.me'), L = $('overl');
        if (me && L.scrollHeight > L.clientHeight) L.scrollTop = me.offsetTop - L.offsetTop - L.clientHeight / 2;
      }
      won($('overc'), R.coins, this, R.fresh ? tr`${window.Shop.FIRST} of them for your first win here` : '');
      this.news($('overn'), R.opened); this.merits();
      if (!R.warned) { R.warned = 1; window.Hello?.warn($('overk'), this); }
      if (!R.filled) { R.filled = true; if (Q && R.table) this.standings(); }
    }
    /** The usual wind of the last two and a half minutes: what a sailor carries in their head. */
    usual() { const w = this.wind; if (this.level) return w.from; let s = 0; for (let k = 0; k <= 30; k++) s += w.shift(w.t - k * 5); return w.from + s / 31; }
    /** Where to go now: name, distance, what to do, and the way there. With the coach on, the arrows play the wind too. */
    guidance() {
      const R = this.race, b = this.me, w = this.wind, up = w.dir(b.x), s = R.ok ? R.C.legs[R.leg] : R.C.start;
      if (R.done) return null;
      const C = R.C, coach = this.assist?.coach !== false && !!w.plan, d = Course.away(s, b.x, b.z);
      const spare = -R.t - toLine(b, w), wait = !R.ok && (R.wait = spare > (R.wait === false ? 4 : -1.2)),
        // seconds left over before the gun if she went now: go when there are none, slow down when the wind brings her there too soon
        early = !R.ok && !wait && (R.early = spare > (R.early ? -1.1 : -.4));
     
      const from = R.leg ? C.legs[R.leg - 1].c : C.start.c, leg = R.ok && Tactics.upwind(from, s.c, w.from),
        T = Tactics.advise(coach && leg ? w.plan : null, R.tac || {}, b, s.c, up, this.usual(), R.t), q = w.plan;
      const F = tide(w, b), way = Course.route(C, R, b, up, R.t < 0, T.wide, T.mid, T.flip, F), a = Course.along(way, 8) || Course.along(way, 2),
        hd = a && (way[a[3]][3] ?? Course.steer(a[2], Math.max(1.2, b.u), F)),
        rel = Math.abs(wrap(Math.atan2((way[1] || [b.x])[0] - b.x, -((way[1] || [0, b.z])[1] - b.z)) - up)),
        beat = way.some((p, i) => i && i < 3 && p[2]),
        zig = !this.ui || this.ui.hide.includes('route') ? tr`Upwind: zigzag towards it` : tr`Upwind: follow the arrows`;
      let sub;
      this.lifted = leg && beat && Math.abs(b.twa) < 65 * D ? T.lift : null;
      if (!R.ok) {
        const n = Math.round(w.shift(w.plan ? w.plan.gun : w.t) / D);
        sub = R.t < 0
          ? b.z < 1
            ? tr`Too close. Drop back below the line`
            : R.t < -70
              ? R.t % 24 < -12 ? tr`Sail along the line and look which end is nearer the wind` : tr`Stay near the line, and keep clear of the others`
              : wait
                ? coach && R.t > -26 && Math.abs(n) > 2
                  ? n < 0 ? tr`The buoy end of the line is ${-n}° nearer the wind` : tr`The launch end of the line is ${n}° nearer the wind`
                  : tr`Wait below the line until the gun`
                : early
                  ? b.ctl.autoSheet ? tr`Too early. Turn up a little to slow down` : tr`Too early. Ease the sheet to slow down`
                  : tr`Sheet in and head for the line`
          : b.z < 0 ? tr`Go back below the line, then cross it` : tr`Cross between the buoy and the launch`;
      }
      else if (s.k === 'gate' && R.thru) sub = tr`Now turn up round either buoy`; else if (s.k === 'gate' && d < 45) sub = tr`Sail between the two buoys`; else if (s.k === 'mark' && d < 26) sub = tr`Turn round it, keep it on your left`;
      else if (beat) {
        const c = way[1], near = c[2] && Math.hypot(c[0] - b.x, c[1] - b.z) < 14, L = Math.round(Math.abs(T.lift)),
          to = q && q.dir * Tactics.heads(b, up) > 0 && way[1][2] && Math.hypot(way[1][0] - b.x, way[1][1] - b.z) > 14;
        sub = !leg || !coach ? near ? tr`Tack now` : zig
          : T.flip && c[2] ? tr`Headed ${L}°. Tack now` : near ? tr`Tack now` : q.kind === 'swing' ? T.lift > 2.5 ? tr`Lifted ${L}°. Stay on this tack` : zig
          : to
            ? q.kind === 'turn'
              ? q.dir > 0 ? tr`Go right first: the wind is turning that way` : tr`Go left first: the wind is turning that way`
              : q.dir > 0 ? tr`Go right: there is more wind there` : tr`Go left: there is more wind there`
            : zig;
      } else sub = s.k === 'finish' ? tr`Cross between the ends of the line` : rel > 2.3 ? tr`Downwind: sail straight for it` : tr`Reach: sail straight for it`;
      if (R.owe) {                                                  // the penalty comes first
        const m = R.m || {}, close = this.others().some(o => Math.hypot(o.x - b.x, o.z - b.z) < 9);
        sub = m.half
          ? m.seq.k === 'tack' ? tr`Now the gybe. Keep turning the same way` : tr`Now the tack. Keep turning the same way`
          : R.taking ? tr`Keep turning the same way` : close ? tr`Get clear of the other boats first` : tr`Turn right round: a tack and a gybe, all one way`;
        return { s, d, sub, way: R.taking || wait ? null : way, dir: R.taking || wait ? null : hd, owe: R.owe };
      }
      return { s, d, sub, early, way: wait ? null : way, dir: wait ? null : hd };
    }
    /** Who had to keep clear (Racing Rules of Sailing 10 to 13), for the message after a contact. */
    blame(a, b) {
      const T = q => (Math.abs(q.twa) > 120 * D ? -Math.sign(q.boom) : Math.sign(q.twa)) || 1,
        fore = (p, q) => (p.x - q.x) * Math.sin(q.heading) - (p.z - q.z) * Math.cos(q.heading), who = q => q === a,
        me = this.turn && this.turn.kind === 'tack' && this.turn.over;
      if (me) return tr`Contact. While tacking you keep clear of everybody`;
      if (T(a) !== T(b))
        return T(a) < 0 ? tr`Contact. You were on port tack, so you had to keep clear` : tr`Contact. She was on port tack and had to keep clear`;
      if (fore(a, b) < -3.9) return tr`Contact. The boat behind keeps clear, and that was you`;
      if (fore(b, a) < -3.9) return tr`Contact. The boat behind keeps clear, and that was her`;
      return ((a.x - b.x) * Math.cos(b.heading) + (a.z - b.z) * Math.sin(b.heading)) * T(b) > 0
        ? tr`Contact. The windward boat keeps clear, and that was you`
        : tr`Contact. The windward boat keeps clear, and that was her`;
    }
    /** It leaves its mark on the player's own boat (js/care.js). */
    bumped(how) {
      if (this.time - (this.knocked ?? -9) > 1.2 && !this.home) {
        how === 'ground' ? this.sound.puff('boat', 'bandpass', 380, 1.5, .3, .5) : this.sound.knock(.7);
        window.Device.nudge('hit');
      }
      this.knocked = this.time;
      if (!this.home && !this.level) window.Care.hurt(this, how, this.at?.id);
    }
    collide(dt) {
      const all = [this.me, ...this.others()], ids = [0, ...this.rivals.map((r, i) => r.gone ? 0 : i + 1).filter(Boolean)];
      for (let i = 0; i < all.length; i++) {
        const a = all[i], sh = Math.sin(a.heading), ch = Math.cos(a.heading);
        for (let j = i + 1; j < all.length; j++) {
          const b = all[j];
          if (Math.hypot(b.x - a.x, b.z - a.z) > 5) continue;
          const [g, ux, uz] = P.hulls(a, b);
          if (g < 0) {
            const k = Math.min(-g * .5, 1.5 * dt + .01); a.x -= ux * k; a.z -= uz * k; b.x += ux * k; b.z += uz * k;
            a.u *= 1 - dt * 1.5; b.u *= 1 - dt * 1.5;
            if (!i) this.bumped('boat');
            if (this.race) { const U = this.race.ump; if (U) U.touch(ids[i], ids[j]); } else if (!i) this.say(this.blame(a, b), 3);
          }
        }
        for (const f of [...this.floats, this.launch]) {
          const big = f === this.launch, R = big ? 3.3 : 1.0;
          if (Math.abs(a.x - f.x) > 7 || Math.abs(a.z - f.z) > 7) continue;
          const k = clamp((f.x - a.x) * sh - (f.z - a.z) * ch, -1.9, 1.9), dx = a.x + sh * k - f.x, dz = a.z - ch * k - f.z, d = Math.hypot(dx, dz) || .01;
          if (d < R) {
            a.x += dx / d * (R - d); a.z += dz / d * (R - d); a.u *= 1 - dt * 3;
            if (!i) this.bumped('hit');
            if (this.race) {
              const U = this.race.ump, C = this.race.C;
              if (U) U.hit(ids[i], big ? C.boat : C.floats[this.floats.indexOf(f)].p);
            } else if (!i) { this.touched = true; this.say(big ? tr`You hit the launch` : tr`You touched the mark`, 2); }
          }
        }
        const land = this.world?.land, d = land ? land.dist(a.x, a.z) : 99;
        if (d < 9) {
          const [x, z] = land.away(a.x, a.z), k = Math.min(9 - d, (1.2 + a.u) * dt * 1.6 + .02); a.x += x * k; a.z += z * k;
          a.u *= 1 - dt * 1.6;
          if (!i) this.bumped('ground'), this.say(tr`Shallow water. The daggerboard touches the ground. Turn away from the shore`, 2);
        }
        const rr = Math.hypot(a.x, a.z), out = land ? 3200 : 820;
        if (rr > out) { a.x *= out / rr; a.z *= out / rr; if (!i) this.say(tr`Shoal water. Turn back toward the course`, 2); }
      }
    }

    /* ---------- input to controls ---------- */
    /** Hands steady on the tiller: keep the heading you let go on, with only a gentle correction. trim: the helm she needs to go straight at all, when she is heeled or the sail pulls her round. By the lee he steers back a little whenever a wave or a gust would let the wind in behind the leech. */
    hold() {
      const b = this.me, trim = clamp(b.bal / (38 * D), -.2, .2);
      if (Math.abs(b.r) > .22 || this.course === undefined) { this.course = b.heading; return clamp(trim - b.r * .9, -.4, .4); }
      const back = b.past > 0 ? Math.max(0, b.past - P.leeLimit(b.shape.leech) + 13) * Math.sign(b.boom) * D : 0;
      return clamp(trim + (2.0 * wrap(this.course - back - b.heading) - 1.0 * b.r) / (.5 + .4 * Math.max(.5, b.u)), -.4, .4);
    }
    /** Tacks and gybes. Once the turn is committed, letting go of the helm finishes it on the new side. The sheet is the player's: unless it is on auto, nothing here touches it.
     *  A tack is over when the bow is through the wind, a gybe when the boom is across. Letting go in between, the wind already past the stern, is sailing by the lee: that course is held like any other. */
    turning(dt, s) {
      const b = this.me, A = Math.abs(b.twa) / D, side = A > 100 ? b.face : Math.sign(b.twa) || 1; let T = this.turn;
      if (A > 120 && this.wasFace && b.face !== this.wasFace && !T && !b.body && this.wasPast > 20)
        this.say(tr`The boom swung across. That was too far past the wind`, 4);
      this.wasFace = b.face; this.wasPast = b.past; b.tug = false;
      if (!T && s && !b.capsized) {
        const kind = s === side && A < 32 ? 'tack' : s === -side && A > 155 ? 'gybe' : '';
        if (kind) { T = this.turn = { kind, s, side, from: this.lastA ?? A, t: 0, v: Math.max(.6, b.way), told: b.past > 0 }; }
        else this.lastA = A;                                        // the angle the trim was set for
      } else if (!T) this.lastA = A;
      if (!T) { b.assist = 0; return; }
      T.t += dt; const over = side !== T.side, up = T.kind === 'tack', end = () => { this.turn = undefined; b.assist = 0; };
      if (b.capsized || s === -T.s || T.t > 14) return end();
      if (!up && !over) {
        if (s && !T.sure && b.past > (T.t > .8 ? lerp(36, 24, smooth(12, 18, b.tws * KN)) : 36)) { T.sure = true; T.pull = Math.abs(b.boom) > 45 * D; }
        b.tug = !!T.pull;
        if (s && !T.sure && !T.told && b.past > 6) { T.told = true; this.say(tr`Past dead downwind. Let go to sail by the lee, or keep turning to gybe`, 3); }
      }      // turning on, he pulls the boom over before the wind throws it, sooner in a strong wind. Sheeted in it comes by itself
      if (over && !T.over) {
        T.over = true;
        if (s) this.say(up ? tr`Through the wind. Let go and the boat settles on the new tack` : tr`Gybed. Let go and the boat settles on the new side`, 2.5);
      }
      if (!s && !T.go) {
        if (!T.over && !T.sure && !(up && A < 14 && b.r * T.s > .1)) return end();
        T.go = true; T.want = T.over || T.sure ? up ? Math.max(A, 46) : Math.min(A, 165) : up ? 46 : 165;
      }
      /* out of a tack a few degrees low, for speed, then up to close-hauled as it comes back */
      if (T.go) T.course = b.windFrom + T.side * (up ? Math.max(T.want, 46 + 8 * (1 - smooth(.66, .92, b.sog / T.v))) : T.want) * D;
      if (s) T.go = false;
      b.assist = 1;
      if (!T.go) return;
      const e = wrap(T.course - b.heading); T.ok = Math.abs(e) < 5 * D && Math.abs(b.heel) < 12 * D ? (T.ok || 0) + dt : 0;
      if (T.ok > 1.2) {
        this.course = T.course; end(); return;
      }
      const hard = lerp(.9, .5, smooth(2.5, 5, b.u));                // at speed a hard counter-steer trips the boat
      return clamp(((up ? 4 : 2.6) * e - 1.3 * b.r) * 2 / (Math.max(.8, b.u) + .6), -hard, hard);
    }
    input(dt) {
      const k = this.keys, c = this.me.ctl; const on = id => Keys.held(id, k);
      let s = (on('right') ? 1 : 0) - (on('left') ? 1 : 0);
      if (this.assist.push) s = -s;
      const helm = this.pad !== undefined ? this.pad * (this.assist.push ? -1 : 1) : s, auto = this.turning(dt, Math.abs(helm) > .3 ? Math.sign(helm) : 0);
      /* luffing up for a tack the rudder only follows the boat round: a little at first, more once the sail starts to flap */
      const m = this.me, A = Math.abs(m.twa) / D, luff = helm * m.twa > 0 && A < 62; this.luffT = luff ? (this.luffT || 0) + dt : 0;
      const full = lerp(1, .8, smooth(.8, 1.4, m.u)),
        most = luff
          ? Math.max(lerp(.3, full, smooth(.1, 1.9, this.luffT)), lerp(full, .3, smooth(18, 34, A)), 1 - smooth(.8, 1.4, m.u))
          : this.turn && this.turn.kind === 'tack' ? full : 1;
      const t = this.pad !== undefined ? clamp(helm, -most, most) : s ? s * Math.min(most, lerp(.95, .72, smooth(1.5, 4, this.me.u))) : auto ?? this.hold(),
        rate = t ? 2.6 : 3.4;
      if (s || this.pad !== undefined) this.course = undefined;
      c.tiller += clamp(t - c.tiller, -rate * dt, rate * dt);
      for (const q of CONTROLS) {
        const [more, less] = keysOf(q.id), mine = this.inHand() === q.id, flip = q.id === 'board';
        let up = q.id !== 'sheet' && on(more), dn = q.id !== 'sheet' && on(less);
        if (mine) { up = up || on(flip ? 'out' : 'in'); dn = dn || on(flip ? 'in' : 'out'); }
        if ((up || dn) && (q.id !== 'sheet' || this.line && this.line.id === q.id)) this.openRope(q.id, false);
        if (up || dn)
          // stiff blocks: the rope comes in slowly
          this.setCtl(q.id, c[q.id] + (up ? 1 : -1) * dt * Math.max(...[more, less, ...(mine ? ['in', 'out'] : [])].map(id => Keys.much(id, k))) * (q.id === 'sheet' ? (dn ? .75 : .45) : .5) * (up && q.id !== 'board' && !this.level && this.fitness ? this.fitness.haul : 1));
      }
      this.leanOut(dt, on('lean') && !this.me.capsized);
    }

    /* ---------- the coach reads the same strip data the forces come from, and compares the trim with the best one for this wind and course ---------- */
    advice() {
      const b = this.me, c = b.ctl, A = Math.abs(b.awa) / D, T = Math.abs(b.twa) / D, st = b.st, sh = b.shape, lee = -b.windward * b.heel / D,
        kn = (b.tws + this.wind.now) / 2 * KN, g = P.rigGuide(kn, b.twa, b.rig), off = k => c[k] - g[k];
      if (b.capsized && b.capsized < 5 && !b.righting && b.why)
        return {
          roll: tr`Death roll. Downwind in a strong wind: sheet in a little, vang on, some daggerboard down`,
          boom: tr`The boom dug into the water, so you could not ease. Less vang on a reach`,
          gybe: tr`Knocked over in the gybe. Go in fast and flat, then steer back under the sail`,
          power: tr`Blown over. Ease the sheet sooner, and tighten the cunningham, vang and outhaul`
        }[b.why];
      const over = b.capsized ? Math.abs(b.heel) / D : 0, press = TOUCH || Keys.none('up');
      if (b.righting < 0) return tr`Lean back. From upside down the boat comes round slowly at first`;
      if (over > 165)
        return press
          ? tr`Upside down. Press the button to stand on the edge and lean back on the daggerboard`
          : tr`Upside down. Press ${Keys.of('up')} to stand on the edge and lean back on the daggerboard`;
      if (over > 96 && !b.righting)
        return press
          ? tr`The mast is sinking and the boat turns over. Press the button`
          : tr`The mast is sinking and the boat turns over. Press ${Keys.of('up')}`;
      if (b.capsized)
        return b.righting
          ? tr`Coming up. Keep the sheet loose`
          : TOUCH || Keys.none('up') ? tr`Capsized. Press the button to right the boat` : tr`Capsized. Climb on the daggerboard and press ${Keys.of('up')}`;
      if (T < 26 && b.u < .9) return tr`In irons. Hold the helm over and ease the sheet to fall off`;
      if (this.race && b.dirty > .13)
        return T < 75
          ? tr`Dirty wind from another boat. Tack for clear air`
          : T > 110 ? tr`Somebody is taking your wind. Turn up or gybe` : tr`You are in somebody’s wind shadow. Turn up and get out of it`;
      if (b.past > 4) {                                             // by the lee
        if (b.past > P.leeLimit(sh.leech) - 9) return tr`The leech is shaking. Steer back a little, or the boom swings across`;
        if (c.sheet > .32) return tr`Running. Ease the sheet right out`;
        if (sh.leech > .5) return tr`By the lee. Ease the vang, so the leech can open`;
        if (c.board > .75) return tr`Running. Lift the daggerboard part way`;
        return b.rev > .55 || b.past > 20
          ? tr`By the lee, and fast. The wind crosses the sail from the leech to the mast`
          : tr`Just past dead downwind. A little further and the sail starts to pull`;
      }
      if (b.flap > .5) return T < 38 ? tr`Pinching. Bear away until the sail fills` : tr`Sail is luffing. Sheet in`;
      if (b.dip > .04)
        return c.vang > .45 ? tr`The boom is in the water. Ease the vang, so it can lift` : tr`The boom is in the water. Hike hard and turn away from the wind`;
      if (b.rock > .2 && b.sway > .16)
        return c.sheet < .14
          ? tr`Rolling. Sheet in a little and pull on the vang`
          : off('vang') < -.1 ? tr`Rolling. More vang` : tr`Rolling. Push the daggerboard down a little`;
      if (lee > 13)
        return off('cunningham') < -.15 || off('vang') < -.15
          ? tr`Overpowered. Cunningham and vang on, dump some sheet`
          : T > 75 ? tr`Overpowered. Ease the sheet and turn away from the wind` : tr`Overpowered. Ease the sheet and feather up`;
      const best = b.idealSheet();
      if (A < 112 && st[2].sep > .55 && st[3].sep > .5 && c.sheet > best + .05) return tr`Stalled low down. Ease the mainsheet`;
      if (T > 125 && c.sheet > Math.max(.32, best + .08)) return tr`Running. Ease the sheet right out`;
      if (T > 125 && c.board > .75) return tr`Running. Lift the daggerboard part way`;
      if (T > 145 && kn > 16 && off('board') < -.25) return tr`Strong wind. Leave some daggerboard down, or she starts to roll`;
      if (T < 110 && off('board') < -.2) return T < 60 ? tr`Sliding sideways. Daggerboard fully down` : tr`Sliding sideways. Daggerboard further down`;
      if (lee > 7 && Math.abs(b.crewY) < 1) return tr`Hike harder to flatten the boat`;
      if (T < 60 && sh.thin > .5 && c.sheet > best + .04) return tr`Light air. Ease the sheet until the blocks are apart`;
      if (T < 70 && kn < 6 && lee < 1 && !c.autoHike) return tr`Light air. Sit further in, so she heels a few degrees`;
      if (T < 110 && off('cunningham') < -.22) return tr`Draft has blown aft. Pull on the cunningham`;
      if (T < 125 ? off('vang') < -.2 : kn > 14 && off('vang') < -.2)
        return T < 125 ? tr`Head is falling open. More vang` : tr`Strong wind. More vang keeps her steady`;
      if (off('vang') > .22) return T < 125 ? tr`Top of the leech is hooked. Ease the vang` : tr`Running. Ease the vang, so the leech can open`;
      if (off('cunningham') > .28) return T < 110 ? tr`Draft too far forward. Ease the cunningham` : tr`Off the wind. Let the cunningham go`;
      if (T < 110 && off('outhaul') < -.25) return T < 80 ? tr`Foot is too full for upwind. Outhaul on` : tr`Too much power low down. Outhaul on`;
      if (off('outhaul') > .28) return tr`Foot is flat. Ease the outhaul for power`;
      if (T > 32 && b.sog * KN < targetSpeed(b.tws * KN, b.twa, b.rig) * .55)
        return b.flap > .2 ? tr`Sail is luffing. Sheet in` : tr`Building speed. Hold her steady`;      // no praise for a boat that hardly moves
      return b.puff > .45 ? tr`Gust. Hike, ease, then trim back in` : tr`In the groove`;
    }

    /** Shows the button for "Room to tack!" while it may be called, and for the answer while somebody waits for it. */
    voice() {
      const U = !this.paused && this.race && !this.race.done && this.race.ump, el = $('hail'), now = this.time, V = this.level;
      if (V && V.L.hail && V.mode === 'try' && !this.paused && V.run.asked === undefined) {
        this.word = 'room'; this.wordT = this.heard = now;
      } else if (!U) { el.hidden = true; return; }
      if (now - (this.heard ?? -9) > .2 || now < this.heard) {
        this.heard = now; const k = U.asked(0) ? 'you' : U.may(0) >= 0 ? 'room' : '';
        if (k) { this.word = k; this.wordT = now; } else if (now - this.wordT > .8) this.word = '';
      }
      const k = this.word; el.hidden = !k;
      if (!k) return;
      const t = k === 'you' ? tr`“You tack!”` : tr`“Room to tack!”`, s = TOUCH || Keys.none('hail') ? t : `${t} (${Keys.of('hail')})`;
      if (el.textContent !== s) el.textContent = s; el.classList.toggle('on', k === 'you');
    }

    /* ---------- frame ---------- */
    frame(now) {
      requestAnimationFrame(t => this.frame(t));
      const gap = (now - this.last) / 1000, dt = Math.min(.1, gap), V = this.level; this.last = now;
      this.gap = Math.min(1, gap);
      if (dt <= 0 || this.blank) return;
      window.Stick?.step(dt); window.Ashore?.sync();
      if (window.Parts?.on || window.Shop.on) { (window.Shop.on ? window.Shop : window.Parts).frame(dt); return; }
      if (window.Bench.on && !window.Bench.club) { window.Bench.frame(dt); return; }
      this.stand();
      if (window.Replay.on && window.Replay.kept && !this.race?.net) { window.Replay.frame(dt); return; }      // a race from before
      window.Ashore?.tend(dt);
      if (window.Atlas?.on) { window.Atlas.frame(dt); if (!$('brief').hidden && !$('regattas').hidden) this.brief(dt); this.pace(dt); return; }
      if (window.Ashore?.on) { if (!$('brief').hidden && !$('regattas').hidden) this.brief(dt); window.Ashore.frame(dt); this.shown(); this.pace(dt); return; }
      const seen = $('site').hidden && !window.Ashore?.waiting;
      if (seen && !this.hot) {
        if (!this.first) $('rigging').hidden = false;
        this.warm(true);
        return;
      }      // the clock stands still behind the curtain until the water can be drawn
      if (V && V.mode === 'watch' && !this.paused) {
        const all = dt * V.run.pace(dt), n = Math.ceil(all * 40);
        for (let k = 0; k < n; k++) this.advance(all / n);
        this.ran = all;
      }      // in small steps, so that the helm keeps up when it runs fast
      else this.advance(this.race && this.race.net
        ? this.race.net.due(this.race.t, this.acc)
        : this.paused || window.Replay.on && this.race && this.race.rec.over ? 0 : dt);
      if (window.Replay.on) { this.race ? window.Replay.frame(dt) : window.Replay.close(); return; }
      if (seen) { this.unseen(); this.draw(this.ran, dt); this.shown(); }      // nothing to be seen behind the loading screen of the club
      if (this.cams.mode === 1 && this.mouse && !this.away && !this.home && (this.fc || 0) % 4 === 0)
        this.hover();      // the ropes move under a mouse that stands still
      this.pace(dt);
    }
    /** The first picture is there: whatever covered it goes. */
    shown() {
      if (this.first) { this.first(); this.first = null; }
      const e = $('rigging');
      if (!e.hidden && !e.className) { e.className = 'off'; setTimeout(() => { e.hidden = true; e.className = ''; }, 300); }
    }
    /** Keeps it smooth on slower machines. */
    pace(dt) {
      this.fps += (1 / dt - this.fps) * (1 - Math.exp(-dt * 2.5)); this.fc = (this.fc || 0) + 1;
      if (this.ui.gfx === 'auto' && !document.hidden)
        this.listen(this.gap || dt);      // the real time: the game itself never takes a longer step than a tenth of a second
      if (this.fc % 20 === 0 && !$('settings').hidden) this.showGfx();
    }
    /** The average wind changes in free sailing and in some races. The number on the screen follows it, and the coach says so when it matters for the sail. */
    airs(run) {
      const w = this.wind, free = !this.race && !this.level && !this.home; if (!free) w.alive = null; else if (w.alive === null) w.alive = w.t;
      if ((this.aired = (this.aired || 0) - run) > 0 || this.level || this.home) return; this.aired = 1;
      const kn = Math.round(w.now * KN), t = tr`${kn} kn`; if ($('windv').textContent !== t) $('windv').textContent = t;
      const F = this.felt ||= { v: w.now, t: this.time }, d = w.now / F.v - 1; if (Math.abs(d) < .13 || this.time - F.t < 40) return;
      this.felt = null;
      if (this.assist.coach && $('tell').hidden)
        this.say(d > 0 ? tr`The wind has grown to ${kn} knots. Flatten the sail` : tr`The wind is down to ${kn} knots. Give the sail more shape`, 6);
    }
    /** Moves everything on the water by so many seconds. */
    advance(run) {
      const V = this.level, m0 = this.me; this.time += run; this.ran = run;
      if (run) {
        const still = V && this.rivals.length && (V.mode === 'read' || V.mode === 'shown')
          ? [m0, ...this.others()].map(b => [b, b.x, b.z])
          : null;      // while the player reads, the boats sail on the spot
        if (V) this.levelFrame(run);
        this.home ? this.demo(run) : this.input(run); this.autoTrim(run); this.acc += run; const h = 1 / 120;
        this.airs(run); this.wind.boats = this.rivals.length ? [this.me, ...this.others()] : null;
        m0.wear = this.home || this.lent() ? null : this.fitness;
        if ((this.smear = (this.smear || 0) - run) < 0 || this.soiled === this.lent()) { this.smear = 3; this.soil(); }
        while (this.acc >= h) {
          this.acc -= h; this.wind.step(h); this.sea.step(h, this.wind); this.me.step(h, this.wind, this.sea);
          for (const r of this.rivals) if (!r.gone) { r.act(h, this.wind, this.race && this.race.t, this.race); r.b.step(h, this.wind, this.sea); }
          if (this.race) this.raceStep(h);
        }
        if (still) for (const [b, x, z] of still) { b.x = x; b.z = z; }
        this.collide(run);
        if (!this.home && !V && !m0.capsized) {
          const T = this.trip, u = Math.abs(m0.u); T.m += u * run;
          this.pacev = (this.pacev ?? u) + (u - (this.pacev ?? u)) * Math.min(1, run);
          T.v = Math.max(T.v, Math.round(Math.min(this.pacev, u) * KN * 10) / 10);
          if ((this.lookout = (this.lookout || 0) + run) > 5) {
            this.lookout = 0;
            if (!this.race) this.arrivals();
            const G = window.Week.along(this);
            if (G.length) { this.save(); this.say(`${tr`Goal of the week reached`}: ${G[0].text()}`, 6); }
          }
          window.Care.sail(this, m0, run, { at: this.at?.id, kn: m0.tws * KN });
        }
        if (V && this.level === V) this.levelAfter(run);
        this.effects(run);
      }
    }
    /** What the player hears and feels on the water. */
    listenTo(m, dt) {
      const S = this.sound;
      if (this.paused && !this.home && $('settings').hidden) { if (!this.muted) S.hush(); this.muted = true; return; }
      this.muted = false; S.update(m, this.time);
      if (this.home || !this.ran) return;
      const up = this.cams.h + (this.cams.az || 0), near = S.on ? this.rivals.filter(r => !r.gone).map(r => {
        const x = r.b.x - m.x, z = r.b.z - m.z;
        return [r.b, Math.hypot(x, z), Math.sin(Math.atan2(x, -z) - up)];
      }).sort((a, b) => a[1] - b[1]) : null;
      S.boat(m, { dt: this.ran, others: near });
      if (!!m.capsized !== !!this.wasOver) { this.wasOver = !!m.capsized; if (m.capsized) window.Device.nudge('over'); }
      if (!m.capsized) window.Device.feel(m.tws, this.ran);
    }
    /** So that the player hears what a slider changes. */
    sample(k) {
      const S = this.sound;
      if (!S.on) return;
      if (k === 'all' || k === 'race')
        S.horn(.4);
      else if (k === 'wind') {
        S.puff('wind', 'bandpass', 600, .7, .16, 1.6, { rise: .5, to: 420 });
        S.puff('wind', 'lowpass', 1100, .3, .2, 1.4, { at: .3, rise: .4 });
      }
      else if (k === 'boat') {
        for (let i = 0; i < 9; i++) setTimeout(() => S.tooth(.8), i * 45);
        setTimeout(() => S.cleat(), 480);
      } else { S.halyard(.02); setTimeout(() => S.gull(.8, .3), 250); }
    }
    effects(dt) {
      for (const b of [this.me, ...this.others()]) {
        if (b.capsized) continue;
        if (b.dip > 0 && b.u > .6) {                                 // the end of the boom drags through the water
          const f = 1.08 - b.rig.foot * Math.cos(b.boom), s = b.rig.foot * Math.sin(b.boom) * Math.cos(b.heel) + .95 * Math.sin(b.heel),
            sh = Math.sin(b.heading), ch = Math.cos(b.heading), x = b.x + sh * f + ch * s, z = b.z - ch * f + sh * s,
            y = this.sea.height(x, z), out = Math.sign(b.boom);
          for (let k = Math.floor((20 + 110 * b.dip) * Math.min(1, b.u / 3) * dt + Math.random()); k > 0; k--) {
            const a = Math.random(), v = (.4 + a) * out, w = b.u * (.15 + .5 * Math.random());
            this.world.emit(x + (Math.random() - .5) * .3, y + .04, z + (Math.random() - .5) * .3, sh * w + ch * v, .8 + Math.random() * (1 + 1.6 * b.dip), -ch * w + sh * v);
          }
        }
        if (b.spray < .06) continue;
        const n = b.spray * 90 * dt; let k = Math.floor(n + Math.random());
        const sh = Math.sin(b.heading), ch = Math.cos(b.heading);
        while (k-- > 0) {
          const s = Math.random() < .5 ? 1 : -1, f = 1.0 + Math.random() * .8, w = .30 + (1.8 - f) * .35, v = .7 + Math.random() * 1.6 * (.5 + b.spray);
          this.world.emit(b.x + sh * f + ch * s * w, b.y + .10, b.z - ch * f + sh * s * w, sh * b.u * .7 + ch * s * v, .7 + Math.random() * 2.0 * (.4 + b.spray), -ch * b.u * .7 + sh * s * v);
        }
      }
    }
    /** Makes what is in these groups ready on the graphics card before it is drawn for the first time: the shaders, for the picture and for the mirror image, with or without shadows, and the pictures on it. In small pieces between the frames, so that nothing stutters; in larger ones while the player waits for it (rush). */
    async ready(groups, shadow = this.world.light.castShadow, still = () => true) {      // still: false when nobody wants it any more
      this.work = (this.work || 0) + 1; try {
      const R = this.renderer, done = new Set(), pics = new Set(), mirror = this.ui.gfx === 'auto' || !!this.world.mirror;
      let t = performance.now();
      const pic = v => { if (v && v.isTexture && !v.isRenderTargetTexture && !v.isCubeTexture && v.version && v.image) pics.add(v); };
      const least = () => this.rush ? 30 : $('brief').hidden ? 4 : 8, all = []; let slice = 0;
      const rest = () => {      // where a picture takes long the pieces between them grow too: a slow computer would do nothing but wait
        const a = performance.now(); if (a - t < Math.max(slice, least())) return null;
        return new Promise(r => setTimeout(() => { t = performance.now(); slice = Math.min(40, (t - a - 24) * .5); r(); }, this.rush ? 0 : 12));
      };
      for (const g of groups) g.traverse(o => { if (o.material) all.push(o); });
      for (const o of all) {
        if (!still()) return; const M = [o.material].flat(),
          key = [M.map(m => m.uuid), !!o.isSkinnedMesh, !!o.isInstancedMesh, !!o.instanceColor, Object.keys(o.geometry.attributes)].join();
        if (done.has(key)) continue;
        done.add(key);
        for (const m of M) { for (const k in m) pic(m[k]); for (const k in m.uniforms) pic(m.uniforms[k].value); }
        for (const w of mirror ? [false, true] : [false]) { this.world.as(w, shadow, () => R.compile(o, this.cam, this.scene)); await rest(); }
      }
      const end = performance.now() + 8000;
      for (const p of [...R.info.programs]) {
        while (still() && !p.isReady() && performance.now() < end) await new Promise(r => setTimeout(r, 12));
        if (!still()) return; p.getUniforms(); p.getAttributes(); await rest();
      }
      for (const v of pics) { if (!still()) return; R.initTexture(v); await rest(); } if (!this.rush && shadow === this.world.light.castShadow) (this.prime ||= []).push(...all);
      } finally { this.work--; }
    }
    /** The last bit happens only when something is drawn: a few of the things that are ready are drawn under the next picture, where nobody sees them, wherever they are. */
    unseen() {
      if (!this.prime?.length) return false;
      const some = this.prime.splice(0, 24), was = new Map(), keep = o => was.has(o) || was.set(o, [o.visible, o.frustumCulled]), W = this.world,
        buf = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      this.scene.traverse(o => { if (o.material) { keep(o); o.visible = false; } });
      for (const o of some) { keep(o); o.frustumCulled = false; for (let q = o; q; q = q.parent) { keep(q); q.visible = true; } }
      this.renderer.shadowMap.needsUpdate = true; W.renderReflection(this.cam, buf.x, buf.y, []);
      this.renderer.render(this.scene, this.cam);
      for (const [o, [v, c]] of was) { o.visible = v; o.frustumCulled = c; }
      return true;
    }
    /** Makes the water and the boats ready: while the player is at the club, or behind the curtain (rush). */
    warm(rush) {
      if (rush) this.rush = true;
      return this.warming ||= this.ready([this.scene]).catch(e => console.warn('warm:', e)).then(() => { this.rush = false; this.hot = true; });
    }
    /** A race or a level that began before its boats were ready: the curtain stays down until they are. */
    curtain() { this.hot = false; this.warming = null; for (const r of this.rivals) r.view.ripe = 1; if (this.rvg) this.rvg.ripe = 1; }
    /** The boat of another sailor, built when it is first needed. */
    mate(i, rig) {
      const [n, a, c, v] = this.pool[i];
      return this['rv' + i] ||= new BoatView(this.world, this.models, { number: n, rig, accent: a, accentCss: c, vest: v, panel: a, mate: true, fine: i < 3 });
    }
    /** The other boats and the shores of a race, made ready one after the other while the player reads about it: the start does not stutter then. */
    async muster(at, n = 3, key, how) {
      const pause = ms => new Promise(r => setTimeout(r, ms)), id = this.mustering = {};
      if (at && at !== this.at) window.Shores.read(at).catch(() => {});      // on its way while the rest is made ready
      await pause(350); if (this.mustering === id && window.Ashore?.on && !$('brief').hidden) window.Marina.doze(); await this.warm();
      if (this.mustering !== id) return;
      if (at && at !== this.at) this.scout(at);
      await Promise.race([window.Looks.load(this), pause(6000)]);      // who sails the others
      for (let i = 0; i < n && this.mustering === id; i++)
        if (!this['rv' + i]) {
          const v = this.mate(i, this.me.rig.id); v.crew(window.Looks.rival(i));
          if (!this.rivals.some(r => r.view === v)) v.g.visible = v.wake.mesh.visible = false;
          await pause(20); await this.ready([v.g, v.wake.mesh]); v.ripe = 1;
        }
      const q = how && (how.ghost || how.week !== undefined) && this.mustering === id && !this.rvg && window.Ghost.get(key);
      if (q) { const v = this.phantom(q.c); v.g.visible = !!this.shade; await pause(20); await this.ready([v.g]); v.ripe = 1; }
    }
    /** The shores of a destination, on their way or built already. */
    scout(p) {
      const a = this.ahead;
      if (a && a.p === p) return a.q;
      this.unscout();
      const n = { p, off: false }, q = n.q = window.Shores.make(this.world, p).then(async L => { await this.ready([L.group], undefined, () => !n.off); return L; });
      q.catch(() => {});
      this.ahead = n;
      return q;
    }
    unscout() { if (this.ahead) this.ahead.off = true, this.ahead.q.then(L => L.dispose(), () => {}); this.ahead = null; }
    /** Only the boats nearest to the eye are drawn in full: a big fleet costs no more than a small one. Beyond 60 m nobody can tell, whatever the number. */
    crowd() {
      if (!this.rivals.length) return; const c = this.cam.position, zoom = this.cam.zoom * 46 / this.cam.fov, near = this.world.light.castShadow ? 3 : 2;
      const by = this.rivals.filter(r => !r.gone && r.view.few).map(r => [Math.hypot(r.b.x - c.x, r.b.z - c.z) / zoom - (r.view.few.on ? 0 : 3), r.view]).sort((a, b) => a[0] - b[0]);
      by.forEach(([d, v], i) => v.simple(d > 60 || i >= near && d > 9));
    }
    /** The ghost fades when it is over, and when it is so close that it would hide the player's own boat. */
    drawShade(run) {
      const S = this.shade, v = this.rvg, b = S.b, d = Math.hypot(b.x - this.me.x, b.z - this.me.z),
        want = S.over || this.race && this.race.t < -40 ? 0 : .3 + .7 * clamp((d - 1.5) / 4, 0, 1);
      S.seen = (S.seen ?? want) + (want - (S.seen ?? want)) * Math.min(1, run * 2.5);
      v.g.visible = S.seen > .02; if (!v.g.visible) return; v.faint(S.seen); v.update(b, run, true); v.wake.mesh.visible = false;
    }
    draw(run, dt) {
      if (!this.hot && !this.warming) {
        this.renderer.compile(this.scene, this.cam); this.warming = Promise.resolve(); this.hot = true;
      }      // nobody waited: at least all shaders side by side, not each when its turn comes
      const m = this.me, boats = [m, ...this.others()];
      this.view.update(m, run || 1e-4, true); this.crowd();
      if (this.shade) this.drawShade(run || 1e-4);
      this.rivals.forEach((r, i) => r.gone || r.view.update(r.b, run || 1e-4, Math.hypot(r.b.x - m.x, r.b.z - m.z) < 70 || (this.fc + i) % 3 === 0));
      const F = this.wind.flow;
      for (const f of this.floats) {
        f.o.position.set(f.x, this.sea.height(f.x, f.z) - .05, f.z);
        f.o.rotation.set((this.sea.height(f.x, f.z + .6) - this.sea.height(f.x, f.z - .6)) * -.5 + (F ? F.z * .42 : 0), 0, .05 * Math.sin(this.time * 1.1 + f.x) - (F ? F.x * .42 : 0));
      }      // in a current they lean over, held by their line
      this.tails.update(F
        ? [...this.floats.map(f => [f.x, f.z, .6 * f.o.scale.x]), ...(this.launch.o.visible ? [[this.launch.x, this.launch.z, 1.1]] : [])]
        : [], this.wind);
      this.mast.tick(Math.min(dt, .1), this.flying(), this.wind.now, this.me.rig.id);
      const L = this.launch, hy = (d, e) => this.sea.height(L.x + d, L.z + e);
      L.o.position.set(L.x, (hy(0, -2.6) + hy(0, 2.6) + hy(0, 0)) / 3, L.z);
      L.o.rotation.set(Math.atan2(hy(-1, 0) - hy(1, 0), 3), Math.PI / 2 - this.wind.from, Math.atan2(hy(0, -2.6) - hy(0, 2.6), 5.2) * .7);
      this.camera(dt); this.world.land?.tick(this.cam.position);
      if (!$('brief').hidden) this.brief(dt);
      const N = this.nav = this.race ? this.guidance() : null;
      if (this.race)
        this.guide.update(N && N.s, this.ui.hide.includes('route') ? null : N && N.way, this.sea, this.time, this.race.t >= 0, this.w < this.h, N && N.d);
      this.world.sync(run, this.wind, this.sea, m, boats);
      if (this.level && this.rivals.length) this.levelWater();
      this.renderer.shadowMap.needsUpdate = true;
      const buf = this.renderer.getDrawingBufferSize(this._sz || (this._sz = new THREE.Vector2()));
      this.world.renderReflection(this.cam, buf.x, buf.y, [
        this.view.wake.mesh, this.view.small, this.guide.g, ...(this.water ? [this.water.g] : []),
        ...this.rivals.flatMap(r => [r.view.wake.mesh, r.view.small])
      ]);
      this.renderer.render(this.scene, this.cam); if (this.race && this.race.net || this.level && this.rivals.length) this.tags(); this.listenTo(m, dt);
      this.drawRope(dt); if (TOUCH) window.Helm.draw(this, dt); if ((this.uiN = (this.uiN || 0) + 1) % 3 === 0) this.hud(dt * 3);
    }
    /** The other boats of a level (js/school.js). */
    traffic(boats, L) {
      this.rivals.forEach(r => { r.view.g.visible = r.view.wake.mesh.visible = false; }); this.rivals = boats;
      boats.forEach((r, i) => {
        const n = this.pool[i][0]; r.view = this.mate(i, r.b.rig.id); r.view.crew(window.Looks.rival(i));
        r.view.setNumber(n, ''); r.view.g.visible = r.view.wake.mesh.visible = true; r.view.wake.clear();
      });
      if (boats.some(r => !r.view.ripe)) this.curtain();
      $('tags').innerHTML = boats.map((r, i) => `<b style="border-color:${this.pool[i][2]}">${r.q.tag}<span></span></b>`).join('');
      if (!this.water && boats.length) this.water = new window.SchoolWater(this.scene); if (this.water) this.water.update(null, null);
    }
    /** The boat to watch: the nearest one that still matters. */
    nearest() {
      const b = this.me, d = o => Math.hypot(o.x - b.x, o.z - b.z), L = this.rivals.filter(r => !r.passed);
      return (L.length ? L : this.rivals).map(r => r.b).sort((p, q) => d(p) - d(q))[0];
    }
    levelWater() {
      const { L, run } = this.level, z = L.zone; this.beach?.tick(this.time, this.sea);
      this.water.update(L.shade === 'me' ? this.me : L.shade ? run.o.b : null, z ? [...L.marks[0], z] : null, this.sea, L.rungs && this.rungs(L, run));
    }
    /** Lines square to the wind, through both boats or both ends of the line. */
    rungs(L, run) {
      const b = this.me, o = run.o.b, C = window.COURSE;
      return { up: this.wind.dir(b.x), at: L.rungs === 'marks' ? L.marks : L.rungs === 'ends' ? [C.pin, C.boat] : [[b.x, b.z], [o.x, o.z]] };
    }
    /** The names of the other boats over them. In a level a boat outside the picture gets its label at the edge. */
    tags() {
      const v = this.tagV || (this.tagV = new THREE.Vector3()), T = $('tags').children; let x0 = 0, x1 = this.w;
      const low = this.level && this.w <= 600;
      if (low && $('lesson').hidden)
        x0 = Math.min($('lines').getBoundingClientRect().right, this.w * .3);
      else if (this.level && !low) {
        const L = $('left').getBoundingClientRect(), R = $('lesson').getBoundingClientRect();
        if (getComputedStyle($('left')).visibility !== 'hidden') x0 = Math.min(L.right, this.w * .4);
        x1 = R.width ? R.left : $('air').getBoundingClientRect().left || x1;
      }
      this.rivals.forEach((r, i) => {
        const e = T[i];
        if (!e) return;
        if (this.level) {
          const d = Math.round(Math.hypot(r.b.x - this.me.x, r.b.z - this.me.z)), t = `${d}\u00a0m`;
          if (e.lastChild.textContent !== t) e.lastChild.textContent = t;
        }
        const high = m => {
          v.set(r.b.x + Math.cos(r.b.heading) * Math.sin(r.b.heel) * m, r.b.y + m * Math.cos(r.b.heel), r.b.z + Math.sin(r.b.heading) * Math.sin(r.b.heel) * m);
          far = v.distanceTo(this.cam.position); v.project(this.cam);
          return (1 - v.y) / 2 * this.h;
        };
        let far, y = high(6.1);
        if (y < (low ? 205 : 110) || v.z > 1) y = high(2.6);
        if (low) y = Math.max(y, 215);      // over the masthead, or on the sail when that is off the screen
        const X = (v.x + 1) / 2 * this.w, on = !r.gone && v.z < 1 && X > x0 && X < x1 && y > 60 && y < this.h && far < 320,
          side = this.level && !r.passed && !on && far < 200 ? Math.sign(v.set(r.b.x, r.b.y, r.b.z).applyMatrix4(this.cam.matrixWorldInverse).x) || 1 : 0;
        e.classList.toggle('l', side < 0); e.classList.toggle('r', side > 0);
        e.hidden = !on && !side;
        if (side)
          e.style.transform = `translate(${side < 0 ? x0 + 8 : x1 - 8}px,${(this.h * .3 + i * 36).toFixed(0)}px) translate(${side < 0 ? 0 : -100}%,0)`;
        else if (on) e.style.transform = `translate(${(this.level ? clamp(X, x0 + 80, x1 - 80) : X).toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
      });
    }
    /** Somebody else's boat, for their card. */
    photoOf(p) {
      const m = this.me, v = this.view, own = [m.rig.id, v.opt.number, v.opt.nat]; m.setRig(p.rig);
      v.setNumber(p.num || '218604', p.nat); v.wear(); v.crew(window.Looks.FIRST); v.grime(window.Grime.CLEAN);
      const url = this.photo(); m.setRig(own[0]); v.setNumber(own[1], own[2]); this.dressed();
      return url;
    }
    /** A portrait of the boat for the sailor's card: one 4:3 picture, squeezed onto the canvas and stretched back when copied. */
    photo() {
      const b = this.me, w = b.windward || 1, a = b.heading + Math.PI * .5 * w + .5 * w, C = this.cam, c = document.createElement('canvas'),
        el = this.renderer.domElement, keep = [C.aspect, C.fov], buf = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      c.width = 320; c.height = 240;
      C.position.set(b.x + Math.sin(a) * 9.5, b.y + 1.9, b.z - Math.cos(a) * 9.5); C.up.set(0, 1, 0);
      C.lookAt(b.x, b.y + 2.9, b.z); C.clearViewOffset(); C.aspect = 4 / 3; C.fov = 40; C.updateProjectionMatrix();
      C.updateMatrixWorld(); C.matrixWorldInverse.copy(C.matrixWorld).invert();
      this.view.update(b, 1e-4, true); this.world.sync(0, this.wind, this.sea, b, [b]);
      this.renderer.shadowMap.needsUpdate = true;
      this.world.renderReflection(C, buf.x, buf.y, [this.view.wake.mesh, this.view.small, this.guide.g]);
      this.renderer.render(this.scene, C);
      c.getContext('2d').drawImage(el, 0, 0, 320, 240); [C.aspect, C.fov] = keep; C.updateProjectionMatrix(); return c.toDataURL('image/jpeg', .82);
    }
    camera(dt) {
      if (this.glance) {
        const V = this.level, c = this.cams;
        if (!V) this.glance = false; else if (V.run.last) { c.az -= c.az * Math.min(1, dt * 1.4); if (Math.abs(c.az) < .01) { c.az = 0; this.glance = false; } }
      }      // a level may begin with a look to the side, until the first turn
      const c = this.cams, b = this.me, k = c.jump ? 1 : 1 - Math.exp(-dt * (RM ? 9 : 3.2));
      if (c.jump) this.ws = this.wv = b.windward;
      c.jump = 0; c.h += wrap(b.heading - c.h) * k;
      const kw = 1 - Math.exp(-dt * 1.7); this.ws = lerp(this.ws ?? b.windward, b.windward, kw);      /* to the new windward side with a soft start and end */
      const w = this.wv = lerp(this.wv ?? b.windward, this.ws, kw), g = this.view.g, y = b.y; this.world.sky.visible = true;
      const set = (az, el, d, ty, fwd = 0) => {
        const a = c.h + Math.PI + az + c.az, e = clamp(el + c.el, .03, 1.5); d *= c.zoom;
        const tx = b.x + Math.sin(c.h) * fwd, tz = b.z - Math.cos(c.h) * fwd;
        this.eye.set(tx + Math.sin(a) * Math.cos(e) * d, y * .4 + ty + Math.sin(e) * d, tz - Math.cos(a) * Math.cos(e) * d);
        this.look.set(tx, y * .4 + ty, tz); this.cam.up.set(0, 1, 0);
      };
      const narrow = this.w < this.h ? 1.25 : 1, H = this.home;
      if (H) {                                                      // main menu: a slow turn around the boat, which sits clear of the text
        H.a += (RM ? 0 : dt) * .05;
        const wide = this.w > this.h, a = b.heading + Math.PI - w * (.95 + .55 * Math.sin(H.a)), d = wide ? 8.6 : 15,
          ox = this.h <= 500 ? 0 : wide ? -this.w * .19 : 0;
        this.eye.set(b.x + Math.sin(a) * d, y * .4 + 1.25 + .35 * Math.sin(H.a * 1.7), b.z - Math.cos(a) * d);
        this.look.set(b.x, y * .4 + 2.5, b.z);
        this.eye.y = Math.max(this.eye.y, this.sea.height(this.eye.x, this.eye.z) + .4); this.cam.up.set(0, 1, 0);
        this.cam.position.copy(this.eye); this.cam.lookAt(this.look);
        this.cam.setViewOffset(this.w, this.h, ox, wide ? 0 : this.h * .10, this.w, this.h); this.cam.updateMatrixWorld();
        this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert();
        this.homeCam = [this.eye.clone(), this.look.clone(), ox];
        return;
      }
      let az = -w * .52; if (this.level && this.rivals.length) {      // turn toward the other boat, unless she is behind
        const o = this.nearest(), rel = wrap(Math.atan2(o.x - b.x, b.z - o.z) - c.h), to = Math.abs(rel) < 2.1 ? clamp(rel * .62, -.85, .85) : az;
        c.turn = lerp(c.turn ?? to, to, 1 - Math.exp(-dt * 1.2)); az = c.turn;
      } else c.turn = undefined;
      if (c.mode === 0) set(az, .15, 9.4 * narrow, 2.05, .2);
      else if (c.mode === 2) set(w * .34, -.02, 6.6 * narrow, 2.9, -.1);
      else if (c.mode === 3) set(0, 1.28, 34, 0, 6);
      else {
        const s = this.view.sailor, e = g.localToWorld(s.head.clone()); this.eye.copy(e);
        let ma = 0, me = 0; if (this.mouse) {                        // look where the mouse points: gently in the middle, right round to the side at the edge
          const x = clamp(this.mouse[0] / this.w * 2 - 1, -1, 1), q = clamp(this.mouse[1] / this.h * 2 - 1, -1, 1), f = 1 - Math.exp(-dt * 11);
          c.mx = lerp(c.mx || 0, 1.1 * x + .8 * x * x * x, f); c.my = lerp(c.my || 0, q < 0 ? -.95 * q : -1.15 * q, f);
          ma = c.mx; me = c.my;
        }
        const a = b.heading + c.az + ma - .42 * w, el = clamp(c.el * -1 + .10 + me, -1.35, 1.35);
        this.look.set(e.x + Math.sin(a) * Math.cos(el), e.y + Math.sin(el), e.z - Math.cos(a) * Math.cos(el));
        this.cam.up.set(Math.cos(b.heading) * Math.sin(b.heel) * .5, 1, Math.sin(b.heading) * Math.sin(b.heel) * .5).normalize();
      }
      const head = this.view.g.getObjectByName('Head'); if (head) head.scale.setScalar(c.mode === 1 ? .001 : 1);
      this.eye.y = Math.max(this.eye.y, this.sea.height(this.eye.x, this.eye.z) + .28); let slide = 0;
      if (c.blend > 0 && this.homeCam) {
        c.blend = Math.max(0, c.blend - dt / 1.8); const q = smooth(0, 1, c.blend), [e, l, o] = this.homeCam;
        if (c.first) { const s = c.first; e.x += b.x - s[0]; l.x += b.x - s[0]; e.z += b.z - s[1]; l.z += b.z - s[1]; }
        c.first = [b.x, b.z]; this.eye.lerp(e, q); this.look.lerp(l, q); slide = o * q;
      } else c.first = null;
      this.cam.position.copy(this.eye); this.cam.lookAt(this.look);
      const lift = c.mode === 1 ? 0 : this.w < this.h ? .05 : .03;
      const panel = $('lesson').hidden ? 0 : 1, low = this.w <= 600;
      this.cam.setViewOffset(this.w, this.h, slide + (panel && !low ? Math.min(this.w * .24, 215) : 0), this.h * (lift + (panel && low ? .24 : 0)), this.w, this.h);
      this.cam.updateMatrixWorld(); this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert();
    }

    hud(dt) {
      if (window.Arrange.on) return; if (this.ui.lay) window.Arrange.watch();
      const b = this.me, c = b.ctl, kn = b.sog * KN, tg = targetSpeed(b.tws * KN, b.twa, b.rig), pct = clamp(kn / Math.max(tg, .5) * 100, 0, 130),
        lee = -b.windward * b.heel / D;
      $('kn').textContent = num(kn, 1); $('pct').style.width = Math.min(100, pct) + '%';
      $('pctv').textContent = Math.abs(b.twa) < 28 * D ? tr`No-go zone` : tr`${Math.round(pct)}% of target`;
      $('heel').textContent = Math.abs(Math.round(b.heel / D)) + '°' + (Math.abs(b.heel) < 1.5 * D ? '' : ' ' + (lee > 0 ? tr`leeward` : tr`windward`));
      $('vmg').textContent = num(b.vmg.toFixed(1) === '-0.0' ? 0 : b.vmg * KN, 1);
      $('twa').textContent = Math.abs(Math.round(b.twa / D)) + '°';
      const word = b.past > 6 ? tr`By the lee` : tr`Wind angle`, label = $('twa').previousElementSibling;
      if (label.textContent !== word) label.textContent = word;
      const C = this.view.compass, cp = !!C && C.g.visible;
      if ($('hdg').hidden === cp) $('hdg').hidden = $('hdgt').hidden = !cp;
      if (cp) $('hdg').textContent = String(C.n).padStart(3, '0') + '°';
      $('tws').textContent = (b.tws * KN).toFixed(0);
      const g = P.rigGuide(b.tws * KN, b.twa, b.rig); g.sheet = b.idealSheet(); if (c.autoHike) c.hike = clamp((b.crewY * b.face + .25) / 1.41, 0, 1);
      for (const q of CONTROLS) {
        $('c-' + q.id).style.setProperty('--v', Math.round(c[q.id] * 100) + '%'); const gg = $('g-' + q.id);
        gg.hidden = !this.assist.coach || g[q.id] === undefined;
        if (!gg.hidden) gg.style.left = (g[q.id] * 100).toFixed(1) + '%';
      }
      $('stick').style.transform = `rotate(${c.tiller * 34}deg)`;
      this.msgT = (this.msgT || 0) - dt; const adv = this.advice();
      if (adv !== this.advN) { this.advN = adv; this.advT = 0; }
      this.advT += dt;
      if (this.advT > .6) this.advShow = adv;
      const task = this.levelHud(), inLevel = !!this.level, urgent = b.capsized && !(inLevel && this.level.L.over),
        line = urgent
          ? adv
          : inLevel ? task : this.msgT > 0 ? this.msg : this.assist.coach && !(this.race && (this.w <= 600 || this.h <= 500)) ? this.advShow || '' : '';
      if ($('tell').textContent !== line) $('tell').textContent = line;
      $('tell').hidden = !line; $('righting').hidden = !b.capsized || !!b.righting || inLevel && !this.readyToRight();
      this.voice();
      const R = this.race, tick = inLevel && this.level.mode === 'try' && this.level.L.count ? this.level.run : null;
      $('clock').hidden = !R && !tick; const flags = window.Signals.row(this.flying() || {}, b.rig.id);
      if (flags !== this.flagN) {
        $('flags').innerHTML = this.flagN = flags;
        for (const e of $('flags').children) if (!(this.flagL || []).includes(e.outerHTML)) e.classList.add('new');
        this.flagL = [...$('flags').children].map(e => e.outerHTML.replace(' class="new"', ''));
      }
      if (tick) $('ctime').textContent = tick.clock < 0 ? tr`Gun in ${Math.ceil(-tick.clock)}` : tr`${num(tick.clock, 1)} s after the gun`;
      $('nav').hidden = !this.nav;
      if (R) {
        this.sortOrder();
        const t = R.done || R.t, all = [[this.prog(b, R), 'You'], ...this.rivals.map(r => [this.prog(r.b, r), r.name])].sort((a, z) => z[0] - a[0]),
          pos = R.dsq || R.dnf ? 0 : R.done ? R.order.indexOf('You') + 1 : all.findIndex(a => a[1] === 'You') + 1, N = this.nav;
        $('ctime').textContent = t < 0
          ? tr`Start in ${mmss(Math.ceil(-t))}`
          : R.first && !R.done
            ? tr`${nth(pos)} of ${this.rivals.length + 1}, closes in ${mmss(Math.max(0, R.end - t))}#place`
            : `${mmss(t)}, ${pos ? tr`${nth(pos)} of ${this.rivals.length + 1}#place` : R.dsq ? tr`Disqualified` : tr`Did not finish`}`;
        $('clock').classList.toggle('late', !!R.first && !R.done && R.end - t < 60);
        $('showres').hidden = !R.done || R.show > 0 || !$('over').hidden;
        if (N) {
          const v = this.cam.getWorldDirection(this.camD || (this.camD = new THREE.Vector3())),
            top = this.cams.mode === 3 ? this.cams.h + this.cams.az : Math.atan2(v.x, -v.z);
          $('navarrow').style.visibility = N.dir === null || N.dir === undefined ? 'hidden' : '';
          $('navarrow').style.transform = `rotate(${wrap((N.dir || 0) - top).toFixed(2)}rad)`;
          const n = N.owe ? N.owe === 1 ? tr`Penalty: 1 turn` : tr`Penalty: ${N.owe} turns` : `${Course.nameOf(N.s)}, ${Math.round(N.d)}\u00a0m`;
          $('nav').classList.toggle('owe', !!N.owe);
          if ($('navto').textContent !== n) $('navto').textContent = n;
          const sub = this.stuck(dt, pct) ? this.advShow : N.sub;
          if ($('navsub').textContent !== sub) $('navsub').textContent = sub;
        }
        if (R.show > 0 && (R.show -= dt) <= 0) $('over').hidden = false; if (!$('over').hidden) this.standings();
      }
      for (const id in AUTO) { if (!b.capsized) $('a-' + id).checked = !!c[AUTO[id]]; $('c-' + id).toggleAttribute('data-auto', !!c[AUTO[id]]); }
      if (!R) $('showres').hidden = true;
      const W = R ? !R.done : inLevel && !!this.level.L.wind; $('lift').hidden = $('veer').hidden = !W;
      if (W) { this.showLift(); this.veer(); }
      this.showFlow(); this.dial(); this.sections(); this.chart();
    }
    /** A phone has no room for the coach's line in a race. When the boat hardly moves on the course, his advice takes the place of the way to go. */
    stuck(dt, pct) {
      const R = this.race, b = this.me, N = this.nav,
        slow = this.assist.coach && (this.w <= 600 || this.h <= 500) && R.t > 0 && !R.done && !N.owe && !b.capsized && (pct < 45 || b.u < .5);
      this.slowT = slow ? (this.slowT || 0) + dt : 0; return this.slowT > 2 && !!this.advShow;
    }
    /** In the capsize level the ropes come first. */
    readyToRight() { const V = this.level; return !(V && V.L.over && V.mode === 'try') || V.run.i > 2; }
    prog(b, o) {
      if (o.done) return 1e6 - o.done;
      const C = this.race.C;
      return (o.ok ? 1000 : 0) + o.leg * 1000 + (o.thru ? 300 : 0) - Course.away(o.ok ? C.legs[o.leg] : C.start, b.x, b.z);
    }
    ctx(id) {
      const c = $(id), r = this.dpr() * (c.k || 1), w = c.clientWidth, h = c.clientHeight;
      if (!w) return null;
      if (c.width !== (w * r | 0) || c.height !== (h * r | 0)) { c.width = w * r | 0; c.height = h * r | 0; }
      const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h);
      return [g, w, h];
    }
    dial() {                                                        // bow up: true wind, apparent wind, boom
      const q = this.ctx('dial'); if (!q) return; const [g, w, h] = q, b = this.me, r = Math.min(w, h) / 2 - 13; g.translate(w / 2, h / 2);
      const at = (a, d) => [Math.sin(a) * d, -Math.cos(a) * d];
      g.fillStyle = 'rgba(201,58,22,.16)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, b.twa - Math.PI / 2 - 40 * D, b.twa - Math.PI / 2 + 40 * D); g.fill();
      g.strokeStyle = 'rgba(16,45,56,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke();
      for (let i = 0; i < 24; i++) {
        const a = i * 15 * D, [x, y] = at(a, r), [u, v] = at(a, r - (i % 6 ? 4 : 9)); g.beginPath(); g.moveTo(x, y);
        g.lineTo(u, v); g.stroke();
      }
      const k = r * .62; g.fillStyle = '#fbfaf6'; g.strokeStyle = '#102d38'; g.lineWidth = 1.6; g.beginPath();
      g.moveTo(0, -k); g.bezierCurveTo(k * .30, -k * .55, k * .36, k * .1, k * .25, k * .72);
      g.lineTo(-k * .25, k * .72); g.bezierCurveTo(-k * .36, k * .1, -k * .30, -k * .55, 0, -k); g.fill(); g.stroke();
      const mx = -k * .5, L = k * 1.12, sh = b.shape; g.lineWidth = 3; g.strokeStyle = '#c93a16'; g.beginPath(); g.moveTo(0, mx);
      const a = b.boom, dir = (b.st[2].dir || 1);
      for (let t = 0; t <= 1.001; t += .1) {
        const f = P.camberAt(sh, .3) * 4 * t * (1 - t) * L * dir * b.st[2].fill;
        g.lineTo(Math.sin(a) * L * t + Math.cos(a) * f, mx + Math.cos(a) * L * t - Math.sin(a) * f);
      }
      g.stroke();
      g.strokeStyle = '#102d38'; g.lineWidth = 3.4;
      const [rx, ry] = [Math.sin(b.rudder) * k * .3, Math.cos(b.rudder) * k * .3]; g.beginPath(); g.moveTo(0, k * .72);
      g.lineTo(rx, k * .72 + ry); g.stroke();
      const arrow = (ang, col, s) => {
        g.save(); g.rotate(ang); g.fillStyle = col; g.beginPath(); g.moveTo(0, -r + 15 * s); g.lineTo(-7 * s, -r - 6 * s);
        g.lineTo(7 * s, -r - 6 * s); g.fill(); g.restore();
      };
      if (this.race) {
        const u = wrap(this.usual() - b.heading); g.strokeStyle = 'rgba(16,45,56,.55)'; g.lineWidth = 2; g.beginPath();
        g.moveTo(...at(u, r + 8)); g.lineTo(...at(u, r - 12)); g.stroke();
      }      /* the usual wind: which side of it the wind is now */
      arrow(b.twa, '#102d38', 1.15); arrow(b.awa, '#1f62b0', .95);
    }
    /** The current: how strong, and an arrow for where it takes the boat, seen from the boat like everything on this dial. */
    showFlow() {
      const F = this.wind.flow, e = $('flow');
      if (e.hidden !== !F) e.hidden = !F;
      if (!F) return;
      const [x, z] = this.wind.stream(this.me.x), t = tr`Current ${num(Math.hypot(x, z) * KN, 1)} kn`;
      if (e.lastChild.textContent !== t) e.lastChild.textContent = t;
      e.firstChild.style.transform = `rotate(${Math.round(wrap(Math.atan2(x, -z) - this.me.heading) / D)}deg)`;
    }
    /** The last two minutes of wind direction: left of the middle is a wind turned left. */
    showLift() {
      const b = this.me, R = this.race, up = this.wind.dir(b.x), L = R && R.t < -30 ? 0 : wrap(up - this.usual()) / D,
        li = Math.abs(b.twa) < 65 * D ? Math.round(-L * Tactics.heads(b, up)) : 0,
        t = li > 1 ? tr`Lifted ${li}°` : li < -1 ? tr`Headed ${-li}°` : tr`Usual wind#lift`;
      if ($('lift').textContent !== t) { $('lift').textContent = t; $('lift').className = li > 1 ? 'up' : li < -1 ? 'down' : ''; }
    }
    veer() {
      const q = this.ctx('veer');
      if (!q) return;
      const [g, w, h] = q, W = this.wind, x0 = this.me.x, mid = this.usual() + W.bend(x0),
        X = t => w / 2 + clamp(wrap(W.dir(x0, t) - mid) / D / 16, -1, 1) * (w / 2 - 6), n = 40, span = 100;
      g.font = '500 12px Barlow, sans-serif'; g.textBaseline = 'top';
      g.strokeStyle = 'rgba(16,45,56,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
      g.fillStyle = '#49616a'; g.textAlign = 'left'; g.fillText(tr`Left#wind`, 0, h - 13); g.textAlign = 'right';
      g.fillText(tr`Right#wind`, w, h - 13);
      g.strokeStyle = '#1c6f80'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
      for (let i = 0; i <= n; i++) { const y = 5 + i / n * (h - 7), x = X(W.t - i / n * span); i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke(); g.fillStyle = '#102d38'; g.beginPath(); g.arc(X(W.t), 5, 4.5, 0, 7); g.fill();
      /* the same in words, for a screen reader: now, and half a minute ago */
      if ((this.veerSaid = (this.veerSaid ?? 0) - 1) > 0) return; this.veerSaid = 20; const at = t => {
        const a = Math.round(wrap(W.dir(x0, t) - mid) / D); return a > 0 ? tr`${a}° right` : a < 0 ? tr`${-a}° left` : tr`the usual direction`;
      }, said = tr`The wind over the last ${span} seconds, compared with its usual direction. Now: ${at(W.t)}. 30 s ago: ${at(W.t - 30)}`; if ($('veer').getAttribute('aria-label') !== said) $('veer').setAttribute('aria-label', said);
    }
    sections() {                                                    // the sail cut at three heights, seen from above
      const q = this.ctx('cuts');
      if (!q) return;
      const [g, w, h] = q, b = this.me, sh = b.shape, rows = [[5, tr`Head#section`], [3, tr`Middle#section`], [1, tr`Foot#section`]], rh = h / 3,
        dir = b.windward > 0 ? 1 : -1;
      g.font = '500 13px Barlow, sans-serif'; g.textBaseline = 'middle';
      rows.forEach(([i, name], n) => {
        const s = b.rig.strips[i], o = b.st[i], x0 = 58, L = (w - x0 - 12) * lerp(.62, 1, s.c / 2.5), y = rh * (n + .5) + 9,
          up = y + Math.min(0, rh / 2 - 24), tall = 1.25 * Math.min(1, h / 130), f = P.camberAt(sh, s.h), p = sh.draft,
          tw = P.twistAt(sh, s.h) * .9;
        const bad = o.fill < .55 ? tr`luffing` : o.sep > .5 && Math.abs(b.awa) < 115 * D ? tr`stalled` : '';
        g.fillStyle = '#102d38'; g.fillText(name, 0, up - 6); g.fillStyle = bad ? '#b8301c' : 'rgba(16,45,56,.72)';
        g.fillText(bad || `${(f * 100).toFixed(0)}%`, 0, up + 9);
        g.save(); g.translate(x0, y); g.rotate(-tw * .55); g.strokeStyle = 'rgba(16,45,56,.3)'; g.lineWidth = 1; g.beginPath();
        g.moveTo(0, 0); g.lineTo(L, 0); g.stroke();
        g.strokeStyle = bad ? '#b8301c' : '#1c6f80'; g.lineWidth = 3; g.beginPath();
        for (let u = 0; u <= 1.001; u += .04) {
          const z = u < p ? (2 * p * u - u * u) / (p * p) : (1 - 2 * p + 2 * p * u - u * u) / ((1 - p) * (1 - p)),
            fl = (1 - o.fill) * Math.sin(u * 9 - this.time * 16 + i) * .05 * u;
          const Y = -(f * z * Math.max(o.fill, .15) + fl) * L * tall; u ? g.lineTo(u * L, Y) : g.moveTo(0, Y);
        }
        g.stroke();
        g.fillStyle = '#c93a16'; g.beginPath(); g.arc(p * L, -f * L * tall * Math.max(o.fill, .15), 4, 0, 7); g.fill(); g.restore();
      });
    }
    /** Where the water goes, on a chart: small arrows that move with it, longer where it runs harder. x0: where the middle of the course is drawn, s: how large a metre is. */
    currents(g, w, h, x0, s) {
      const F = this.wind.flow, a = Math.atan2(F.x, -F.z), go = RM ? 15 : this.time * 5 % 38; g.save();
      g.strokeStyle = 'rgba(12,86,104,.62)'; g.lineWidth = 1.4; g.lineCap = 'round';
      for (let i = -2; i < w / 38 + 2; i++) for (let j = -2; j < h / 38 + 2; j++) {
        const p = i * 38 + 12 + Math.sin(a) * go, q = j * 38 + (i & 1) * 19 - Math.cos(a) * go; if (p < 4 || q < 4 || p > w - 4 || q > h - 4) continue;
        const n = 5 + 15 * Math.hypot(...this.wind.stream((p - x0) / s)); g.globalAlpha = Math.sin(go / 38 * Math.PI);
        g.save(); g.translate(p, q); g.rotate(a); g.beginPath(); g.moveTo(0, n / 2); g.lineTo(0, -n / 2);
        g.moveTo(-2.6, 3 - n / 2); g.lineTo(0, -n / 2); g.lineTo(2.6, 3 - n / 2); g.stroke(); g.restore();
      } g.restore();
    }
    chart() {
      const q = this.ctx('chart'); if (!q) return; const [g, w, h] = q, race = this.race, m = this.me; let s, X, Z;
      const water = (cx, cz) => {
        const st = race || this.world.land ? 5 : 9; const land = this.world.land;
        for (let y = 0; y < h; y += st)
          for (let x = 0; x < w; x += st) {
            const px = (x + st / 2 - w / 2) / s + cx, pz = (y + st / 2 - h / 2) / s + cz;
            if (land && land.dist(px, pz) < 0) { g.fillStyle = '#a9a678'; g.fillRect(x, y, st, st); continue; }
            const f = this.wind.puff(px, pz);
            g.fillStyle = f > 0 ? `rgba(8,48,66,${f * (race ? .22 : .55)})` : `rgba(255,255,255,${-f * .3})`;
            g.fillRect(x, y, st, st);
          }
      };
      if (race)
        ({ X, Z } = Course.drawCourse(g, w, h, race.C, { num: 1, leg: race.done ? undefined : race.ok ? race.leg : -1, route: this.nav && this.nav.way || [], under: (x, z, k, cx, cz) => {
          s = k; water(cx, cz);
        } }));
      else {
        s = Math.min(w, h) / (this.world.land ? 900 : 340); X = x => w / 2 + (x - m.x) * s; Z = z => h / 2 + (z - m.z) * s; water(m.x, m.z);
        g.strokeStyle = 'rgba(16,45,56,.75)'; g.setLineDash([4, 3]);
        if (!this.level || this.level.L.line_) { g.beginPath(); g.moveTo(X(-38), Z(0)); g.lineTo(X(40), Z(0)); g.stroke(); }
        g.setLineDash([]);
        for (const f of this.floats) {
          if (!this.level && f === this.floats[0]) continue;
          g.fillStyle = '#a8431f'; g.beginPath(); g.arc(X(f.x), Z(f.z), 4, 0, 7); g.fill();
        }
      }
      if (this.wind.flow) this.currents(g, w, h, X(0), s);
      const tri = (b, c, z) => {
        g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(b.heading); g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, -z); g.lineTo(z * .55, z * .7); g.lineTo(-z * .55, z * .7); g.closePath(); g.fill();
        g.stroke(); g.restore();
      };
      if (this.shade && !this.shade.over) { g.globalAlpha = .55; tri(this.shade.b, '#eef6f8', race ? 6 : 6); g.globalAlpha = 1; }
      this.rivals.forEach((r, i) => r.gone || tri(r.b, this.pool[i][2], race ? 5 : 6)); tri(m, '#c93a16', race ? 9 : 8);
    }
  }
  const star = n => [1, 2, 3].map(k => `<svg viewBox="0 0 24 24"${k <= n ? ' class="y"' : ''} aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z"/></svg>`).join('');
  const nth = n => window.Season.nth(n);
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  window.Game = Game; window.Rival = Rival; window.waiting = waiting; window.targetSpeed = targetSpeed; window.AUTO_LINES = AUTO; window.TOUCH_UI = TOUCH;
})();
