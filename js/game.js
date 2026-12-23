/* Game loop, input, instruments, trim coach, racing and sound. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, lerp, smooth, wrap, D, KN } = P, $ = id => document.getElementById(id);
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CONTROLS = [
    { id: 'sheet', name: 'Mainsheet', short: 'Sheet', keys: ['KeyW', 'KeyS'], hint: 'W in, S out', tip: 'Boom angle. The last bit pulls the boom down and closes the leech.' },
    { id: 'vang', name: 'Vang', short: 'Vang', keys: ['KeyR', 'KeyF'], hint: 'R on, F off', tip: 'Holds the boom down: less twist, more mast bend, flatter sail.' },
    { id: 'cunningham', name: 'Cunningham', short: 'Cunn.', keys: ['KeyT', 'KeyG'], hint: 'T on, G off', tip: 'Luff tension: pulls the draft forward and opens the head.' },
    { id: 'outhaul', name: 'Outhaul', short: 'Outhaul', keys: ['KeyY', 'KeyH'], hint: 'Y on, H off', tip: 'Foot tension: depth of the bottom third.' },
    { id: 'hike', name: 'Hiking', short: 'Hike', keys: ['KeyE', 'KeyQ'], hint: 'E out, Q in', tip: 'Body weight to windward. Moving it turns automatic hiking off.' },
    { id: 'board', name: 'Daggerboard', short: 'Board', keys: ['KeyB', 'KeyN'], hint: 'B down, N up', tip: 'Down to go upwind, part up when running.' }
  ];
  const TOUCH = matchMedia('(pointer: coarse)').matches;            // no keyboard to hand: the mainsheet stays out, ready for a thumb
  const lineOf = id => CONTROLS.find(c => c.id === id), colour = id => '#' + (window.LINE_COLORS[id] ?? 0x5d6b70).toString(16).padStart(6, '0');
  const COURSE = {
    pin: [-38, 0], boat: [40, 0],
    marks: [{ p: [0, -260], o: [0, -1], n: 'windward mark' }, { p: [-140, -120], o: [-1, 0], n: 'wing mark' }, { p: [0, 48], o: [0, 1], n: 'leeward mark' }]
  };
  COURSE.marks.forEach(m => m.l = [m.o[1], -m.o[0]]);

  function targetSpeed(kn, twa) {
    const T = window.TARGETS, f = (a, v) => { v = clamp(v, a[0], a[a.length - 1]); let i = 0; while (i < a.length - 2 && v > a[i + 1]) i++; return [i, (v - a[i]) / (a[i + 1] - a[i])]; };
    const [i, u] = f(T.winds, kn), [j, v] = f(T.angles, Math.abs(twa) / D);
    return lerp(lerp(T.kn[i][j], T.kn[i][j + 1], v), lerp(T.kn[i + 1][j], T.kn[i + 1][j + 1], v), u);
  }

  /* ---------- a rival: same physics, simple tactics ---------- */
  class Rival {
    constructor(i, wind) {
      this.name = ['Tern', 'Dunlin', 'Plover'][i]; this.i = i;
      this.b = new P.Boat({ x: -26 + i * 21, z: 40 + (i % 2) * 11, heading: wind.from - 48 * D, skill: [1, .97, .92][i] });
      this.b.settle(wind.from); this.side = -1; this.leg = 0; this.stage = 0; this.since = 0; this.done = 0; this.missed = 0; this.wear = false; this.trim = [1, .94, .88][i];
    }
    act(dt, wind, t, race) {
      const b = this.b, c = b.ctl, up = wind.from + wind.shift(); this.since += dt;
      const g = P.rigGuide(wind.mean * KN, b.twa); for (const k in g) c[k] += clamp(g[k] * (k === 'board' ? 1 : this.trim) - c[k], -.3 * dt, .3 * dt);
      if (b.capsized) { if (b.capsized > 3) b.rightUp(); return; }
      if (t < 0) {                                                  // hold below the line, then sheet in to hit it at the gun
        const run = b.z / Math.max(.7, Math.min(1.5, wind.mean * .28)) + 3 + this.i * 1.3, go = -t < run;
        c.autoSheet = go; if (!go) c.sheet = Math.max(.15, c.sheet - dt); P.helm(b, up - (go ? 45 : 62) * D); return;
      }
      c.autoSheet = true;
      let aim;
      if (this.leg < 3) { const m = COURSE.marks[this.leg], [mx, mz] = m.p; aim = this.stage ? [mx + m.o[0] * 6 + m.l[0] * 7, mz + m.o[1] * 6 + m.l[1] * 7] : [mx + m.o[0] * (2 + this.i) - m.l[0] * 7, mz + m.o[1] * (2 + this.i) - m.l[1] * 7]; }
      else aim = [clamp(b.x, -26, 26), this.done ? -120 : -8];
      const dx = aim[0] - b.x, dz = aim[1] - b.z, dist = Math.hypot(dx, dz), brg = Math.atan2(dx, -dz), rel = wrap(brg - up), close = 42 * D;
      if (this.leg < 3 && !this.stage && dist < 6) this.stage = 1;
      let hd = brg;
      if (Math.abs(rel) < close) {
        const out = Math.abs(b.x) > 95 && Math.sign(b.x) === this.side;
        if (!this.wear && this.since > 7 && (rel * this.side < -close + 3 * D || out || (this.since > 34 + this.i * 9 && dist > 60))) { this.side *= -1; this.since = 0; }
        hd = up + this.side * (43 + this.i * .8) * D;
      } else this.side = Math.sign(rel) || 1;
      /* a tack that will not go through: bear away and gybe round instead */
      const want = Math.sign(wrap(up - hd)), on = Math.sign(b.twa);
      if (this.wear) { if (on === want) this.wear = false; else hd = b.heading - on * .9; }
      else if (on !== want && Math.abs(b.twa) < 85 * D) { this.missed += dt; if (this.missed > (wind.mean < 4.5 ? 11 : 6.5)) { this.wear = true; this.missed = 0; } }
      else this.missed = Math.max(0, this.missed - dt * 2);
      P.helm(b, hd - b.leeway * .7);
    }
  }

  /* ---------- sound: filtered noise only ---------- */
  class Sound {
    constructor() { this.on = false; }
    start() {
      if (!this.ac) {
        const ac = this.ac = new (window.AudioContext || window.webkitAudioContext)(), n = ac.sampleRate * 3, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        const ch = (type, f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(ac.destination); s.start(0, Math.random() * 2); return { b, g }; };
        this.wind = ch('bandpass', 420, .7); this.water = ch('lowpass', 700, .3); this.flap = ch('bandpass', 190, .8);
      }
      this.ac.resume(); this.on = true;
    }
    stop() { this.on = false; if (this.ac) this.ac.suspend(); }
    update(b, t) {
      if (!this.on) return; const s = (p, v) => p.setTargetAtTime(v, this.ac.currentTime, .08);
      s(this.wind.g.gain, clamp(b.aws * b.aws * .0011, 0, .16)); s(this.wind.b.frequency, 260 + b.aws * 42);
      s(this.water.g.gain, clamp(Math.abs(b.u) * .035, 0, .22)); s(this.water.b.frequency, 380 + Math.abs(b.u) * 260);
      this.flap.g.gain.setTargetAtTime(clamp(b.flap * b.aws * .06, 0, .5) * Math.max(0, Math.sin(t * 34) * .7 + Math.sin(t * 21)), this.ac.currentTime, .012);
    }
  }

  /* lines that can look after themselves; touching one by hand takes it back */
  const AUTO = { sheet: 'autoSheet', vang: 'autoVang', cunningham: 'autoCunningham', outhaul: 'autoOuthaul', hike: 'autoHike' };
  /* what the player can change about the screen; null means pick by screen size */
  const UI = { gfx: 'auto', sharp: 100, shadow: true, mirror: true, style: null, size: null, rope: null, pad: 100, solid: 100, flip: false, hide: [] };
  const GFX = { low: { sharp: 50, shadow: false, mirror: false }, medium: { sharp: 70, shadow: true, mirror: true }, high: { sharp: 100, shadow: true, mirror: true } };
  const WINDS = [[6, 'Light'], [11, 'Steady'], [16, 'Fresh'], [21, 'Strong']];
  const PARTS = [...CONTROLS.map(c => [c.id, c.name]), ['guide', 'Set for me'], ['air', 'Wind dial'], ['cuts', 'Sail from above'], ['details', 'Speed details']];

  class Game {
    constructor(models) {
      this.models = models;
      const r = this.renderer = new THREE.WebGLRenderer({ canvas: $('sea'), antialias: true, powerPreference: 'high-performance' });
      r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = .92; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.autoClear = true;
      this.scale = Math.min(devicePixelRatio || 1, 2);
      this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(46, 1, .12, 6000);
      this.world = new World(r, this.scene); this.world.cam = this.cam; this.world.addCoast(models);
      this.wind = new P.Wind(11, 0); this.wind.t = 20; this.sea = new P.Sea(this.wind);
      this.me = new P.Boat({ x: 30, z: 60, heading: -46 * D }); this.me.settle(0); this.me.u = 2;
      this.view = new BoatView(this.world, models, { number: '218604', accent: 0xc93a16, accentCss: '#c93a16' });
      this.rivals = []; this.pool = [['207311', 0x1b5fa8, '#1b5fa8', 0xd9a514], ['199428', 0x2c7a46, '#2c7a46', 0xd8dcda], ['212087', 0x6b2f7a, '#6b2f7a', 0x2f7f8e]];
      this.placeCourse(); this.sound = new Sound(); this.keys = {}; this.steer = 0; this.time = 0; this.cams = { mode: 0, az: 0, el: 0, zoom: 1, h: this.me.heading }; this.eye = new THREE.Vector3(); this.look = new THREE.Vector3();
      this.assist = { coach: true, push: false }; this.acc = 0; this.fps = 60; this.trail = []; this.stars = {};
      Object.assign(this.me.ctl, P.rigGuide(11, 46 * D), { sheet: .84, autoHike: true, autoVang: false, autoCunningham: false, autoOuthaul: false });
      this.ui = { ...UI, hide: [] }; this.buildUI(); this.buildSettings(); this.restore(); this.applyUI(); this.resize(); if (TOUCH) this.openRope('sheet', true); addEventListener('resize', () => { this.applyGfx(); this.resize(); }); new ResizeObserver(() => this.resize()).observe($('sea'));
      this.last = performance.now(); requestAnimationFrame(t => this.frame(t));
    }
    /* ---------- main menu: the boat sails itself behind it ---------- */
    goHome() {
      this.leaveLevel(); if (this.race) this.endRace(); this.menu(false); this.settings(false); this.setPause(false); $('card').hidden = true; this.keys = {}; this.pad = undefined; this.turn = undefined;
      this.home = { sheet: this.me.ctl.sheet, side: Math.sign(this.me.twa) || 1, a: 0 }; this.cams.blend = 0; if (this.me.capsized) this.launchBoat();
      document.body.classList.add('home'); $('home').hidden = false; $('best').textContent = this.best ? `Best race ${mmss(this.best)}` : '';
    }
    launchBoat() { const m = this.me; m.reset(30, 60, this.wind.from - 46 * D); m.settle(this.wind.from); m.u = 2; this.turn = undefined; this.view.wake.clear(); this.cams.h = m.heading; }
    setSail(race) {
      const H = this.home; if (!H) return; this.settings(false); $('card').hidden = true; this.home = null; this.me.assist = 0; this.course = undefined; if (!this.me.ctl.autoSheet) this.me.ctl.sheet = H.sheet;
      document.body.classList.remove('home'); $('home').hidden = true; document.activeElement?.blur?.();
      const c = this.cams; c.mode = 0; c.az = c.el = 0; c.zoom = 1; $('cam').textContent = 'Chase view';
      if (race === 'level') return; if (race) this.startRace(); else { this.launchBoat(); if (!this.me.ctl.autoSheet) this.me.ctl.sheet = this.me.idealSheet(); this.say(TOUCH ? 'Drag the pad to steer, the rope to trim' : 'Left and Right to steer, Up and Down for the mainsheet', 6); }
      c.jump = 1; c.blend = RM ? 0 : 1;
    }
    demo(dt) {
      const H = this.home, b = this.me, far = Math.hypot(b.x, b.z) > 260, out = Math.sin(this.wind.from - H.side * 75 * D) * b.x > 0; if (far && out) H.side *= -1;
      P.helm(b, this.wind.from - H.side * 75 * D); b.assist = Math.abs(b.twa) < 55 * D ? 1 : 0; b.ctl.sheet += clamp(b.idealSheet() - b.ctl.sheet, -.9 * dt, .55 * dt); if (b.capsized) this.launchBoat();
    }

    /* ---------- settings: every change shows straight away on the controls behind the sheet ---------- */
    buildSettings() {
      const row = (k, name, min, max) => `<label class="slide"><span>${name}</span><output id="o-${k}"></output><input type="range" id="u-${k}" min="${min}" max="${max}" step="5"></label>`;
      const seg = (k, name, opts) => `<div class="seg" role="radiogroup" aria-label="${name}"><span>${name}</span><div>${opts.map(([v, n]) => `<button role="radio" data-k="${k}" data-v="${v}">${n}</button>`).join('')}</div></div>`;
      $('setui').innerHTML = seg('style', 'Trim buttons', [['full', 'Full'], ['compact', 'Compact']]) + row('size', 'Button size', 60, 130) + row('rope', 'Rope size', 60, 130) + row('pad', 'Steering pad size', 70, 140) + row('solid', 'Panel solidity', 35, 100) + seg('flip', 'Buttons on the', [['0', 'Left'], ['1', 'Right']]);
      $('setgfx').innerHTML = seg('gfx', 'Quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Mid'], ['high', 'High']]) + row('sharp', 'Sharpness', 40, 100) + seg('shadow', 'Shadows', [['0', 'Off'], ['1', 'On']]) + seg('mirror', 'Reflections', [['0', 'Off'], ['1', 'On']]) + '<p id="gfxnow"></p>';
      $('u-sharp').addEventListener('input', e => this.setGfx('sharp', +e.target.value));
      $('setgfx').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) this.setGfx(b.dataset.k, b.dataset.k === 'gfx' ? b.dataset.v : b.dataset.v === '1'); });
      $('setshow').innerHTML = PARTS.map(([k, n]) => `<label class="p-${k}"><input type="checkbox" data-part="${k}">${n}</label>`).join('');
      for (const k of ['size', 'rope', 'pad', 'solid']) $('u-' + k).addEventListener('input', e => { this.ui[k] = +e.target.value; this.applyUI(); });
      $('setui').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; this.ui[b.dataset.k] = b.dataset.k === 'flip' ? b.dataset.v === '1' : b.dataset.v; this.applyUI(); });
      $('setshow').addEventListener('change', e => { const k = e.target.dataset.part, h = new Set(this.ui.hide); e.target.checked ? h.delete(k) : h.add(k); this.ui.hide = [...h]; if (this.line && h.has(this.line.id)) this.stowRope(); this.applyUI(); });
      $('reset').onclick = () => this.resetTab();
      const tabs = [...$('settabs').children]; $('settabs').onclick = e => { const b = e.target.closest('[role=tab]'); if (b) this.showTab(b.id.slice(2)); };
      $('settabs').addEventListener('keydown', e => { const i = tabs.indexOf(e.target), n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (i < 0 || n === undefined) return; e.preventDefault(); const b = tabs[(n + tabs.length) % tabs.length]; this.showTab(b.id.slice(2)); b.focus(); });
      this.showTab('sail');
      $('setdone').onclick = () => this.settings(false); $('set').onclick = $('set2').onclick = () => this.settings(true);
      $('sail').onclick = () => this.setSail(false); $('racing').onclick = () => this.setSail(true); $('learn').onclick = () => { $('card').hidden = false; }; $('gohome').onclick = () => this.goHome();
      $('school').onclick = $('toschool').onclick = $('lessonx').onclick = $('tolevels').onclick = () => this.openSchool(); $('ashore').onclick = () => { $('levels').hidden = true; };
      $('groups').onclick = e => { const b = e.target.closest('[data-n]'); if (b) this.openLevel(+b.dataset.n - 1); };
      $('watch').onclick = () => this.watchLevel(); $('tryit').onclick = $('redo').onclick = () => this.tryLevel(); $('recap').onclick = () => this.openLevel(this.level.i); $('next').onclick = () => this.openLevel(this.level.i + 1);
      const hold = $('body'); hold.addEventListener('pointerdown', e => { e.preventDefault(); hold.setPointerCapture(e.pointerId); this.body(true); }); for (const k of ['pointerup', 'pointercancel']) hold.addEventListener(k, () => this.body(false)); hold.addEventListener('contextmenu', e => e.preventDefault());
      $('winds').innerHTML = WINDS.map(([k, n]) => `<button role="radio" data-kn="${k}"><b>${n}</b><span>${k} kn</span></button>`).join(''); $('winds').onclick = e => { const b = e.target.closest('[data-kn]'); if (b) this.setWind(+b.dataset.kn); };
    }
    showTab(id) {
      this.tab = id; for (const b of $('settabs').children) { const on = b.id === 't-' + id; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('p-' + b.id.slice(2)).hidden = !on; if (on) $('reset').setAttribute('aria-label', 'Reset ' + b.textContent.toLowerCase()); }
      $('setbody').scrollTop = 0;
    }
    /** Reset touches only the section on show. */
    resetTab() {
      const keys = { gfx: ['gfx', 'sharp', 'shadow', 'mirror'], ctl: ['style', 'size', 'rope', 'pad', 'solid', 'flip'], show: ['hide'] }[this.tab];
      if (keys) { for (const k of keys) this.ui[k] = k === 'hide' ? [] : UI[k]; this.applyUI(); return; }
      for (const e of $('p-sail').querySelectorAll('[type=checkbox]')) { e.checked = e.id === 'a-hike' || e.id === 'a-coach'; e.dispatchEvent(new Event('change')); }
    }
    settings(open) {
      if (open === !$('settings').hidden) return; $('settings').hidden = !open; document.body.classList.toggle('tuning', open); this.menu(false);
      if (open) { this.wasPaused = this.paused; if (!this.home) this.setPause(true); $('setdone').focus({ preventScroll: true }); } else { if (!this.home) this.setPause(!!this.wasPaused); this.save(); }
    }
    /* ---------- graphics: Auto starts sharp and only gives something up if that really makes it smoother ---------- */
    dpr() { return Math.min(devicePixelRatio || 1, 3); }
    setGfx(k, v) {
      const u = this.ui; if (k === 'gfx') { u.gfx = v; Object.assign(u, GFX[v]); }
      else { if (u.gfx === 'auto') Object.assign(u, { sharp: Math.round(this.scale / this.dpr() * 20) * 5, shadow: this.auto.shadow, mirror: !!this.auto.mirror }); u.gfx = 'custom'; u[k] = v; }
      this.applyUI();
    }
    applyGfx() {
      const u = this.ui, d = this.dpr(), auto = u.gfx === 'auto', key = [d, auto, !auto && [u.sharp, u.shadow, u.mirror]].join(); if (key === this.gfxKey) return; this.gfxKey = key;
      this.auto = { shadow: true, mirror: .5, scale: Math.min(d, 2) }; this.tune = null; this.useGfx(auto ? this.auto : { shadow: u.shadow, mirror: u.mirror ? .5 : 0, scale: Math.max(.4, d * u.sharp / 100) });
    }
    useGfx(q) { this.scale = q.scale; this.world.setQuality(q.shadow, q.mirror); this.resize(); }
    /** Every second or two on Auto. A step that gains nothing is taken back: the phone is capping the frame rate (battery saver), not struggling. */
    tuneGfx() {
      const A = this.auto, d = this.dpr(), top = Math.min(d, 2), low = Math.min(top, Math.max(1, d * .5)), f = this.fps, T = this.tune;
      if (T && T.from) { if (f < T.was * 1.08) { this.auto = T.from; this.useGfx(T.from); this.tune = { hold: f }; return; } this.tune = null; }
      if (this.tune && f > this.tune.hold * .75) return;
      const from = { ...A }, step = () => { this.tune = { from, was: f }; this.dropped = 1; this.useGfx(A); };
      if (f < 38 && A.scale > low + .01) { A.scale = Math.max(low, A.scale * .85); step(); }
      else if (f < 30 && A.mirror > .3) { A.mirror = .25; step(); }
      else if (f < 30 && A.shadow) { A.shadow = false; step(); }
      else if (f < 24 && A.scale > .8) { A.scale = Math.max(.8, A.scale * .8); step(); }
      else if (f > 57 && A.scale < top && !this.dropped) { A.scale = Math.min(top, A.scale * 1.08); this.useGfx(A); }
    }
    showGfx() {
      const u = this.ui, a = u.gfx === 'auto', A = this.auto, v = { gfx: u.gfx, shadow: +(a ? A.shadow : u.shadow), mirror: +!!(a ? A.mirror : u.mirror) }, s = a ? Math.round(this.scale / this.dpr() * 100) : u.sharp;
      for (const b of document.querySelectorAll('#setgfx [data-k]')) b.setAttribute('aria-checked', b.dataset.v === String(v[b.dataset.k])); if (document.activeElement !== $('u-sharp') || a) $('u-sharp').value = s; $('o-sharp').textContent = s + '%';
      const c = this.renderer.domElement; $('gfxnow').textContent = `${c.width} × ${c.height} at ${Math.round(this.fps)} frames a second.${a ? ' Auto lowers detail only when the game runs slowly.' : ''}`;
    }
    applyUI() {
      this.applyGfx(); this.showGfx();
      const u = this.ui, small = this.small.matches, v = { style: u.style ?? (small ? 'compact' : 'full'), size: u.size ?? (small ? 90 : 100), rope: u.rope ?? (small ? 80 : 100), pad: u.pad, solid: u.solid, flip: u.flip }, S = document.body.style, C = document.body.classList;
      for (const [k, n] of [['size', '--k'], ['rope', '--p'], ['pad', '--g'], ['solid', '--o']]) { S.setProperty(n, v[k] / 100); $('u-' + k).value = v[k]; $('o-' + k).textContent = v[k] + '%'; }
      C.toggle('compact', v.style === 'compact'); C.toggle('flip', v.flip);
      for (const b of document.querySelectorAll('#setui [data-k]')) b.setAttribute('aria-checked', b.dataset.v === (b.dataset.k === 'flip' ? (v.flip ? '1' : '0') : v[b.dataset.k]));
      for (const e of document.querySelectorAll('[data-part]')) e.checked = !u.hide.includes(e.dataset.part);
      for (const c of CONTROLS) $('c-' + c.id).hidden = u.hide.includes(c.id); $('guide').hidden = u.hide.includes('guide'); for (const k of ['air', 'cuts', 'details']) C.toggle('no-' + k, u.hide.includes(k));
      (small || u.hide.includes('air') ? $('windhome') : $('chart')).before($('windset'));
    }
    /* ---------- training: explain, show, try ---------- */
    openSchool() {
      this.goHome(); let up = true, group = '', h = '';
      for (const L of window.LEVELS) { const s = this.stars[L.id] || 0; if (L.group !== group) { h += `${group ? '</div>' : ''}<h3>${group = L.group}</h3><div class="cards">`; } h += `<button class="lev${up && !s ? ' up' : ''}" data-n="${L.n}"><span class="no">${L.n}</span><b>${L.name}</b><span class="got" aria-label="${s} of 3 stars">${star(s)}</span><small>${L.line}</small></button>`; if (!s) up = false; }
      $('groups').innerHTML = h + '</div>'; $('levels').hidden = false; $('levels').scrollTop = 0; document.querySelector('.lev.up')?.focus({ preventScroll: true });
    }
    openLevel(i) {
      const L = window.LEVELS[i]; if (!L) return this.openSchool(); this.enterLevel(i); this.menu(false); this.stowRope(); this.setPause(false);
      $('lesson').querySelector('h2').textContent = L.name; $('why').textContent = L.why; $('steps').innerHTML = L.steps.map((s, k) => `<li data-n="${k + 1}">${s}</li>`).join(''); $('next').textContent = window.LEVELS[i + 1] ? 'Next level' : 'All levels';
      this.level.mode = 'read'; this.level.run = new window.LevelRun(this, L, false); this.lessonPanel(true); $('lbody').scrollTop = 0; this.fresh();
    }
    enterLevel(i) {
      if (this.home) this.setSail('level'); if (this.race) this.endRace(); $('levels').hidden = $('result').hidden = true; const L = window.LEVELS[i];
      if (!this.level) this.keep = { ctl: { ...this.me.ctl }, kn: Math.round(this.wind.mean * KN), floats: this.floats, launch: [this.launch.x, this.launch.z] };
      const K = this.keep; this.level = { i, L }; if (Math.round(this.wind.mean * KN) !== L.kn) this.setWind(L.kn);
      this.buoys = this.buoys || [0, 1].map(() => { const o = this.floats[1].o.clone(true); this.scene.add(o); return { o, x: 0, z: 0 }; });
      for (const f of [...K.floats, ...this.buoys]) f.o.visible = false; this.floats = L.line_ ? [K.floats[0]] : (L.marks || []).map(([x, z], k) => Object.assign(this.buoys[k], { x, z })); for (const f of this.floats) f.o.visible = true;
      [this.launch.x, this.launch.z] = L.line_ ? K.launch : [5000, 5000]; this.launch.o.visible = !!L.line_;
      if (!this.pointer) { this.pointer = new THREE.Mesh(new THREE.ConeGeometry(.55, 1.3, 20).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: 0xff6a2a })); this.scene.add(this.pointer); }
      $('recap').hidden = false; $('race').textContent = 'Restart'; document.body.classList.add('level');
    }
    leaveLevel() {
      if (!this.level) return; const K = this.keep, m = this.me; for (const f of this.floats) f.o.visible = false; this.floats = K.floats; for (const f of this.floats) f.o.visible = true; [this.launch.x, this.launch.z] = K.launch; this.launch.o.visible = true; this.pointer.visible = false;
      document.body.classList.remove('level'); this.level = null; this.wind.hit = this.wind.gust = 1; this.lessonPanel(false); $('result').hidden = $('recap').hidden = true; $('race').textContent = 'Start race'; m.reset(30, 60, this.wind.from - 46 * D); m.settle(this.wind.from); m.u = 2; Object.assign(m.ctl, K.ctl); this.keep = null; this.setWind(K.kn); this.view.wake.clear(); if (TOUCH) this.openRope('sheet', true);
    }
    lessonPanel(open, watching) { $('lesson').hidden = !open; document.body.classList.toggle('lesson', open); $('lesson').classList.toggle('watching', !!watching); $('watch').textContent = watching ? 'From the start' : this.level && this.level.seen ? 'Watch again' : 'Watch it'; $('watch').classList.toggle('main', !(this.level && this.level.seen)); $('tryit').classList.toggle('main', !!(this.level && this.level.seen)); }
    fresh() { this.acc = 0; this.keys = {}; this.pad = undefined; this.touched = false; this.msgT = 0; this.view.wake.clear(); const c = this.cams; c.h = this.me.heading; c.mode = 0; c.az = c.el = 0; c.zoom = !$('lesson').hidden && this.w <= 600 ? 1.6 : 1; c.jump = 1; c.blend = 0; $('cam').textContent = 'Chase view'; }
    watchLevel() { const V = this.level; V.mode = 'watch'; V.end = 0; V.run = new window.LevelRun(this, V.L, true); this.lessonPanel(true, true); $('lbody').scrollTop = 0; this.fresh(); }
    tryLevel() { const V = this.level; V.mode = 'try'; V.end = 0; V.run = new window.LevelRun(this, V.L, false); this.body(false); this.lessonPanel(false); $('result').hidden = true; this.setPause(false); this.fresh(); const m = V.L.manual || []; if (m.length && m[0] !== 'board') this.openRope(m[0], true); else { if (this.line) this.line.id = 'sheet'; this.stowRope(true); } document.activeElement?.blur?.(); }
    levelFrame(run) {                                                // before the physics: who has the helm
      const V = this.level, R = V.run;
      if (V.mode === 'watch') { if (R.act(run)) { V.seen = true; V.mode = 'shown'; this.pad = undefined; this.body(false); this.lessonPanel(true); $('steps').querySelectorAll('.on').forEach(e => e.classList.remove('on')); } else if (R.stepN !== V.li) { V.li = R.stepN; [...$('steps').children].forEach((e, k) => e.classList.toggle('on', k === R.stepN)); $('steps').children[R.stepN]?.scrollIntoView({ block: 'nearest' }); } }
      if (V.mode !== 'watch') V.li = -1;
    }
    levelAfter(run) {
      const V = this.level, R = V.run; if (V.mode === 'read' || V.mode === 'shown') return;
      if (R.step(run) && V.mode === 'try') { V.end += run; if (V.end > 1.3) this.levelDone(); }
    }
    levelDone() {
      const V = this.level, [n, text] = V.run.result(); V.mode = 'done'; this.stars[V.L.id] = Math.max(this.stars[V.L.id] || 0, n); this.body(false); this.save();
      $('stars').innerHTML = star(n); $('stars').setAttribute('aria-label', `${n} of 3 stars`); $('result').querySelector('h2').textContent = n === 3 ? 'Perfect' : n === 2 ? 'Nicely done' : 'You did it'; $('result').querySelector('p').textContent = text; $('result').hidden = false; $('next').focus({ preventScroll: true });
    }
    /** The manoeuvre from above, wind from the top, boat drawn oversize. */
    plan() {
      const q = this.ctx('plan'), V = this.level; if (!q) return; const [g, w, h] = q, R = V.run, L = V.L, b = this.me, s = Math.min(w, h * 1.25) / (L.span || 46), c = L.mid || [b.x, b.z], X = x => w / 2 + (x - c[0]) * s, Z = z => h / 2 + (z - c[1]) * s;
      g.strokeStyle = 'rgba(16,45,56,.16)'; g.lineWidth = 1; const st = 10 * s; for (let y = ((h / 2 - c[1] * s) % st + st) % st; y < h; y += st) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } for (let x = ((w / 2 - c[0] * s) % st + st) % st; x < w; x += st) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      if (L.line_) { g.strokeStyle = '#102d38'; g.setLineDash([6, 4]); g.lineWidth = 2; g.beginPath(); g.moveTo(X(-38), Z(0)); g.lineTo(X(40), Z(0)); g.stroke(); g.setLineDash([]); }
      g.lineJoin = g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); R.trail.forEach(([x, z], k) => k ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.stroke();
      for (const [x, z] of L.marks || []) { g.fillStyle = '#e2571b'; g.beginPath(); g.arc(X(x), Z(z), 7, 0, 7); g.fill(); }
      const k = L.marks || L.line_ ? clamp(h * .085, 11, 16) : clamp(h * .13, 17, 25); g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(b.heading);
      const tilt = Math.sin(b.heel); g.save(); g.translate(-tilt * k * .5, 0); g.scale(Math.max(.45, Math.cos(b.heel)), 1); g.fillStyle = '#fbfaf6'; g.strokeStyle = '#102d38'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -k * 1.5); g.bezierCurveTo(k * .5, -k * .8, k * .55, k * .2, k * .4, k * 1.1); g.lineTo(-k * .4, k * 1.1); g.bezierCurveTo(-k * .55, k * .2, -k * .5, -k * .8, 0, -k * 1.5); g.fill(); g.stroke(); g.restore();
      g.strokeStyle = '#102d38'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, k * 1.1); g.lineTo(Math.sin(b.rudder) * k * .7, k * 1.1 + Math.cos(b.rudder) * k * .7); g.stroke();
      const y0 = -k * .85, x0 = b.capsized ? -tilt * k * .35 : tilt * k * .5, len = k * 1.9, dir = b.st[2].dir || 1; g.strokeStyle = '#c93a16'; g.lineWidth = 3.4; g.beginPath(); for (let t = 0; t <= 1.001; t += .1) { const f = .6 * t * (1 - t) * len * dir * b.st[2].fill; g.lineTo(x0 + Math.sin(b.boom) * len * t + Math.cos(b.boom) * f, y0 + Math.cos(b.boom) * len * t - Math.sin(b.boom) * f); } g.stroke();
      if (!b.capsized) { g.fillStyle = '#0f5a68'; g.beginPath(); g.arc(-tilt * k * .5 + clamp(b.crewY, -1.2, 1.2) * k * .75, k * .25, k * .24, 0, 7); g.fill(); } g.restore();
      g.fillStyle = '#102d38'; for (const x of [18]) { g.beginPath(); g.moveTo(x, 34); g.lineTo(x - 7, 20); g.lineTo(x + 7, 20); g.fill(); g.fillRect(x - 1.5, 8, 3, 13); } g.font = '600 13px Barlow, sans-serif'; g.textBaseline = 'middle'; g.fillText('Wind', 32, 20);
      const roll = Math.round(Math.abs(b.heel) / D); if (L.body === 'roll' || L.gusts) { g.textAlign = 'right'; g.fillText(`Heel ${Math.min(90, roll)}°`, w - 10, 20); g.textAlign = 'left'; }
    }
    levelHud() {
      const V = this.level, on = !!V && V.mode === 'try', R = V && V.run, T = $('task'); T.hidden = !on; if (V && !$('lesson').hidden) this.plan();
      const b = this.me, irons = Math.abs(b.twa) < 32 * D && b.sog < .8 || b.push, show = !b.capsized && !this.home && (on ? !!V.L.body : !V && TOUCH && !!(this.turn || b.body || irons && !this.race)), B = $('body');
      B.hidden = !show; if (show) { const txt = `Hold ${TOUCH ? '' : 'X '}to ${irons ? 'push the boom out' : 'roll'}`; if (B.textContent !== txt) B.textContent = txt; B.classList.toggle('on', b.body === 1 || !!b.push); }
      const G = on ? V.L.goals[Math.min(R.i, V.L.goals.length - 1)] : null, P0 = G && G.mark !== undefined && !R.finished ? V.L.marks[G.mark] : null;
      if (this.pointer) { this.pointer.visible = !!P0; if (P0) this.pointer.position.set(P0[0], 3.6 + (RM ? 0 : .3 * Math.sin(this.time * 2.4)), P0[1]); }
      if (!on) return ''; const n = V.L.goals.length, t = R.finished ? 'Done' : `${n > 1 ? `${R.i + 1}/${n}  ` : ''}${G.t}${P0 ? `, ${Math.round(R.dist(G.mark))}\u00a0m` : ''}`; if (T.firstChild.textContent !== t) T.firstChild.textContent = t;
      T.lastChild.style.setProperty('--v', (R.finished ? 100 : R.progress * 100).toFixed(0) + '%'); T.lastChild.hidden = !(G.hold || G.bar); return R.finished ? 'Well done' : R.tip;
    }
    placeCourse() {
      const m = this.models, put = (o, [x, z]) => { const c = o.clone(true); c.traverse(q => { if (q.isMesh) q.castShadow = q.receiveShadow = true; }); this.scene.add(c); return { o: c, x, z }; };
      this.floats = [put(m.Mark, COURSE.pin), ...COURSE.marks.map(k => put(m.Mark, k.p))]; this.floats[0].o.scale.setScalar(.7);
      this.launch = put(m.Launch, COURSE.boat); this.launch.o.rotation.order = 'YZX';
    }

    /* ---------- interface ---------- */
    buildUI() {
      $('lines').innerHTML = CONTROLS.map(c => `<button class="line" id="c-${c.id}" style="--c:${colour(c.id)}" title="${c.tip}" aria-label="${c.name}" aria-pressed="false"><span class="name"><span class="long">${c.name}</span><span class="brief">${c.short}</span></span><small>${c.keys.map(k => k.slice(3)).join(' / ')}</small><span class="track"><i id="g-${c.id}"></i></span></button>`).join('');
      for (const c of CONTROLS) $('c-' + c.id).onclick = () => this.toggleRope(c.id);
      $('stow').onclick = () => this.stowRope(); if (TOUCH) $('righting').textContent = 'Right the boat';
      $('menu').onclick = () => this.menu(!$('more').classList.contains('open'));
      /* on a phone the wind setting moves into Settings, out of the way of the ropes */
      this.small = matchMedia('(max-width:600px),(max-height:500px)'); this.small.addEventListener('change', () => this.applyUI());
      const cord = $('cord'), haul = e => { const y = e.clientY - cord.getBoundingClientRect().top; this.setCtl(this.line.id, (y - this.line.grab - this.run()[0]) / this.run()[1]); };
      cord.addEventListener('pointerdown', e => { const L = this.line; if (!L) return; e.preventDefault(); cord.setPointerCapture(e.pointerId); L.pin = true; const y = e.clientY - cord.getBoundingClientRect().top - this.gripY(); L.grab = Math.abs(y) < 44 ? y : 0; L.held = true; haul(e); });
      cord.addEventListener('pointermove', e => { if (this.line && this.line.held) haul(e); });
      for (const k of ['pointerup', 'pointercancel']) cord.addEventListener(k, () => { if (this.line) this.line.held = false; });
      cord.addEventListener('wheel', e => { e.preventDefault(); if (this.line) this.setCtl(this.line.id, this.me.ctl[this.line.id] + e.deltaY * .0006); }, { passive: false });
      const flags = { ...Object.fromEntries(Object.entries(AUTO).map(([id, f]) => ['a-' + id, v => this.me.ctl[f] = v])), 'a-coach': v => this.assist.coach = v, 'a-push': v => this.assist.push = v };
      for (const k in flags) $(k).addEventListener('change', e => { flags[k](e.target.checked); this.save(); });
      $('wind').addEventListener('input', e => this.setWind(+e.target.value));
      $('race').onclick = () => this.level ? this.tryLevel() : this.race ? this.endRace() : this.startRace(); $('cam').onclick = () => this.nextCam(); $('help').onclick = $('close').onclick = () => { $('card').hidden = !$('card').hidden; this.menu(false); };
      $('snd').onclick = () => { this.sound.on ? this.sound.stop() : this.sound.start(); $('snd').setAttribute('aria-pressed', this.sound.on); $('snd').textContent = this.sound.on ? 'Sound on' : 'Sound off'; };
      $('pause').onclick = () => this.setPause(!this.paused); $('righting').onclick = () => this.me.rightUp();
      $('guide').onclick = () => { const g = P.rigGuide(this.me.tws * KN, this.me.twa); for (const k in g) this.me.ctl[k] = g[k]; this.me.ctl.sheet = this.me.idealSheet(); };
      const code = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'Space', ...CONTROLS.flatMap(c => c.keys)]);
      addEventListener('keydown', e => {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === 'Space' && e.target.closest?.('button,input')) return;
        if (e.code === 'Escape' && !$('levels').hidden) { $('levels').hidden = true; return; }
        if (!$('levels').hidden || !$('lesson').hidden || !$('result').hidden) return;
        if (this.home || !$('settings').hidden) { if (e.code === 'Enter' && this.home && $('settings').hidden && $('card').hidden && !e.target.closest?.('button,input')) this.setSail(false); if (e.code === 'Escape') { $('settings').hidden ? $('card').hidden = true : this.settings(false); } return; }
        if (code.has(e.code)) { e.preventDefault(); this.keys[e.code] = 1; }
        if (e.repeat) return;
        if (e.code === 'KeyX') this.body(true); if (e.code === 'KeyC') this.nextCam(); if (e.code === 'KeyP') this.setPause(!this.paused); if (e.code === 'Space' && this.readyToRight()) this.me.rightUp(); if (e.code === 'Escape') { $('card').hidden = true; this.menu(false); this.stowRope(); }
      });
      addEventListener('keyup', e => { this.keys[e.code] = 0; if (e.code === 'KeyX' && !this.home && !this.showing()) this.body(false); }); addEventListener('blur', () => { this.keys = {}; if (!this.showing()) this.body(false); });
      document.addEventListener('visibilitychange', () => { this.last = performance.now(); this.keys = {}; if (document.hidden) this.save(); });
      /* tiller pad */
      const pad = $('tiller'), mv = e => { const r = pad.getBoundingClientRect(); this.pad = clamp(((e.clientX - r.left) / r.width - .5) * 2.3, -1, 1); };
      pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); mv(e); e.preventDefault(); }); pad.addEventListener('pointermove', e => { if (this.pad !== undefined) mv(e); });
      for (const k of ['pointerup', 'pointercancel']) pad.addEventListener(k, () => { this.pad = undefined; });
      /* look around */
      const s = $('sea'), pts = new Map(); let pinch = 0, tap = null;
      s.addEventListener('pointerdown', e => { tap = pts.size ? null : [e.clientX, e.clientY]; pts.set(e.pointerId, [e.clientX, e.clientY]); s.setPointerCapture(e.pointerId); });
      s.addEventListener('pointermove', e => {
        const q = pts.get(e.pointerId); if (!q) { if (e.pointerType === 'mouse') s.style.cursor = this.pickLine(e.clientX, e.clientY, 9) ? 'pointer' : ''; return; } if (tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 6) tap = null; const dx = e.clientX - q[0], dy = e.clientY - q[1]; q[0] = e.clientX; q[1] = e.clientY;
        if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.cams.zoom = clamp(this.cams.zoom * pinch / d, .35, 4); pinch = d; return; }
        this.cams.az -= dx * .0055; this.cams.el = clamp(this.cams.el + dy * .004, -.9, 1.1);
      });
      for (const k of ['pointerup', 'pointercancel']) s.addEventListener(k, e => { pts.delete(e.pointerId); pinch = 0; if (tap && k === 'pointerup') { const id = this.pickLine(e.clientX, e.clientY, e.pointerType === 'mouse' ? 9 : 20); if (id) this.openRope(id, true); else if ($('more').classList.contains('open')) this.menu(false); else if (!(TOUCH && this.line && this.line.id === 'sheet')) this.stowRope(); } tap = null; });
      s.addEventListener('dblclick', () => { this.cams.az = this.cams.el = 0; this.cams.zoom = 1; });
      s.addEventListener('wheel', e => { e.preventDefault(); this.cams.zoom = clamp(this.cams.zoom * Math.exp(e.deltaY * .001), .35, 4); }, { passive: false });
    }
    /* ---------- the rope in your hands: press a control line and pull its tail down to tighten, let it up to loosen ---------- */
    openRope(id, pin) {
      const L = this.line; if (L && L.id === id) { L.pin = L.pin || pin; L.idle = 0; return; }
      if (L && L.held) return;
      const q = lineOf(id); this.line = { id, pin, idle: 0, grab: 0, held: false, col: colour(id) };
      $('pullname').innerHTML = `<span class="long">${q.name}</span><span class="brief">${q.short}</span>`; $('pullkeys').textContent = id === 'sheet' ? 'Up in, Down out' : q.hint; $('pull').hidden = false; $('cord').setAttribute('aria-label', `${q.name}. Drag down for more, up for less, or press ${q.hint}.`); this.view.glow(id); this.pressed();
    }
    stowRope(all) { if (!this.line) return; const id = this.line.id; this.line = undefined; if (TOUCH && id !== 'sheet' && !(this.level && this.me.ctl.autoSheet) && !all) return this.openRope('sheet', true); $('pull').hidden = true; this.view.glow(); this.pressed(); }
    toggleRope(id) { this.line && this.line.id === id && this.line.pin ? this.stowRope() : this.openRope(id, true); }
    pressed() { for (const { id } of CONTROLS) $('c-' + id).setAttribute('aria-pressed', !!this.line && this.line.id === id); }
    menu(open) { $('more').classList.toggle('open', open); $('menu').setAttribute('aria-expanded', open); }
    /** Where the handle travels on the rope: first position and length. */
    run() { const h = $('cord').clientHeight, a = Math.min(74, h * .30); return [a, Math.max(20, h - a - Math.min(40, h * .17))]; }
    gripY() { const [a, l] = this.run(); return a + this.me.ctl[this.line.id] * l; }
    /** Which control line on the boat is under the pointer, if any. */
    pickLine(px, py, reach) {
      let best = reach, id = null; const v = this._pv || (this._pv = new THREE.Vector3()), to = p => { v.copy(p); this.view.g.localToWorld(v); v.project(this.cam); return v.z < 1 ? [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h] : null; };
      for (const k in this.view.lines) {
        const pts = this.view.lines[k].map(to);
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i]; if (!a || !b) continue; const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(a[0] + dx * t - px, a[1] + dy * t - py);
          if (d < best) { best = d; id = k; }
        }
      }
      return id;
    }
    drawRope(dt) {
      const L = this.line; if (!L) return; L.idle += dt; if (!L.pin && L.idle > 2.2) return this.stowRope();
      const q = this.ctx('cord'); if (!q) return; const [g, w, h] = q, v = this.me.ctl[L.id], x = w / 2, y = this.gripY(), pct = Math.round(v * 100), [y0, len] = this.run(), auto = this.me.ctl[AUTO[L.id]], txt = pct + '%' + (auto ? ' auto' : '');
      if (L.txt !== txt) { L.txt = txt; $('pullv').textContent = txt; $('cord').setAttribute('aria-valuenow', pct); }
      const ideal = L.id === 'sheet' ? this.me.idealSheet() : P.rigGuide(this.me.tws * KN, this.me.twa)[L.id];
      g.lineCap = 'round'; g.lineJoin = 'round'; const kx = Math.min(1, w / 104); g.translate(x * (1 - kx), 0); g.scale(kx, 1);   // narrow rope: squeeze, never clip
      if (this.assist.coach && ideal !== undefined) {                                      // where the coach would cleat it
        const ty = y0 + ideal * len; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 46, ty); g.lineTo(x - 26, ty); g.moveTo(x + 26, ty); g.lineTo(x + 46, ty); g.stroke();
      }
      if (L.id === 'board') return this.drawBoard(g, x, y, w, h, L.held);
      /* slack rope hangs in a lazy curve, a loaded one is straight */
      const sway = 9 * (1 - v) * (1 - v), px = s => x + sway * Math.sin((s - 40) / Math.max(30, y - 40) * Math.PI * 2 + (RM ? 0 : Math.sin(this.time * 1.6) * .3)) * (s > 40 && s < y ? 1 : 0);
      const path = (a, b) => { g.beginPath(); for (let s = a; s <= b; s += 3) s === a ? g.moveTo(px(s), s) : g.lineTo(px(s), s); g.lineTo(px(b), b); };
      const cord = (a, b) => {
        path(a, b); g.strokeStyle = 'rgba(6,30,38,.55)'; g.lineWidth = 15; g.stroke(); path(a, b); g.strokeStyle = L.col; g.lineWidth = 12; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,.42)'; g.lineWidth = 2; g.beginPath(); for (let s = b - ((b - y) % 9 + 9) % 9; s > a + 3; s -= 9) { const c = px(s); g.moveTo(c - 4.5, s + 2.5); g.lineTo(c + 4.5, s - 3.5); } g.stroke();
      };
      cord(-8, y);
      /* cam cleat */
      g.save(); g.translate(x, 0); g.scale(y0 / 74, y0 / 74); g.translate(-x, 0);
      g.fillStyle = '#c3cacb'; g.beginPath(); g.roundRect(x - 34, 16, 68, 9, 4); g.fill(); g.beginPath(); g.roundRect(x - 34, 47, 68, 9, 4); g.fill();
      for (const s of [-1, 1]) { g.save(); g.translate(x + s * 20, 36); g.rotate(s * (L.held ? .5 : .12)); g.fillStyle = '#14191b'; g.beginPath(); g.ellipse(0, 0, 12, 15, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(-s * 11, i * 5); g.lineTo(-s * 5, i * 5 + 2); g.stroke(); } g.restore(); }
      g.restore();
      /* handle and tail */
      g.strokeStyle = L.col; g.lineWidth = 8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 3, y + 22, x - 5, y + 33); g.stroke();
      g.fillStyle = 'rgba(6,30,38,.45)'; g.beginPath(); g.roundRect(x - 36, y - 9, 72, 23, 11); g.fill(); g.fillStyle = L.held ? '#fff' : '#f3f1ea'; g.beginPath(); g.roundRect(x - 36, y - 12, 72, 23, 11); g.fill();
      g.fillStyle = L.col; g.beginPath(); g.roundRect(x - 9, y - 14, 18, 27, 6); g.fill();
    }
    /** The daggerboard slides down through its slot in the deck. */
    drawBoard(g, x, y, w, h, held) {
      const deck = h - Math.min(26, h * .13);
      g.fillStyle = 'rgba(6,30,38,.45)'; g.beginPath(); g.roundRect(x - 24, y, 52, h, 6); g.fill(); g.fillStyle = '#dfe5e4'; g.beginPath(); g.roundRect(x - 26, y, 52, h, 6); g.fill();
      g.fillStyle = 'rgba(16,45,56,.16)'; g.fillRect(x + 12, y, 14, h); g.strokeStyle = 'rgba(16,45,56,.4)'; g.lineWidth = 2; for (let s = y + 26; s < deck; s += 22) { g.beginPath(); g.moveTo(x - 26, s); g.lineTo(x - 14, s); g.stroke(); }
      g.fillStyle = 'rgba(12,80,96,.82)'; g.fillRect(-w, deck, w * 3, h - deck); g.fillStyle = '#f3f1ea'; g.fillRect(-w, deck - 7, w * 3, 8); g.fillStyle = '#14191b'; g.fillRect(x - 32, deck - 7, 64, 8);
      g.fillStyle = held ? '#fff' : '#f3f1ea'; g.beginPath(); g.roundRect(x - 38, y - 12, 76, 23, 11); g.fill(); g.fillStyle = '#5d6b70'; g.beginPath(); g.roundRect(x - 13, y - 5, 26, 9, 4); g.fill();
    }
    setCtl(id, v) { const c = this.me.ctl; c[id] = clamp(v, 0, 1); if (id === 'sheet' && this.turn) this.turn.sheet = undefined; if (c[AUTO[id]]) { c[AUTO[id]] = false; $('a-' + id).checked = false; } }
    showing() { return !!this.level && this.level.mode === 'watch'; }
    /** Body weight and hands: rolls the boat through a tack or gybe or, stopped head to wind, pushes the boom out. */
    body(on) {
      const b = this.me; if (!on) { b.push = 0; b.roll(false); return; }
      if (b.capsized) return; if (Math.abs(b.twa) < 32 * D && b.sog < .8) b.push = b.boom < 0 ? -1 : 1; else b.roll(true);
    }
    /** Vang, cunningham and outhaul follow the rig guide for the wind and course, at the pace of a pair of hands. */
    autoTrim(dt) {
      const b = this.me, c = b.ctl; if (b.capsized || !(c.autoVang || c.autoCunningham || c.autoOuthaul)) return; const g = P.rigGuide(b.tws * KN, b.twa);
      for (const id of ['vang', 'cunningham', 'outhaul']) if (c[AUTO[id]]) c[id] += clamp(g[id] - c[id], -.3 * dt, .3 * dt);
    }
    setWind(kn) { this.wind.set(kn); $('wind').value = kn; $('windv').textContent = kn + ' kn'; for (const b of $('winds').children) b.setAttribute('aria-checked', +b.dataset.kn === kn); clearTimeout(this.wt); this.wt = setTimeout(() => { this.sea.build(this.wind); this.world.u.uOvercast.value = smooth(13, 24, kn) * .75; this.world.light.intensity = 3.3 - 1.5 * smooth(13, 24, kn); this.world.bakeEnv(); this.save(); }, 120); }
    setPause(p) { this.paused = p; $('pause').textContent = p ? 'Resume' : 'Pause'; }
    nextCam() { const c = this.cams; c.mode = (c.mode + 1) % 4; c.az = c.el = 0; c.zoom = 1; c.jump = 1; $('cam').textContent = ['Chase view', 'Helm view', 'Sail view', 'Overhead'][c.mode]; }
    say(t, s = 4) { this.msg = t; this.msgT = s; }
    state() { const m = this.me; return { ctl: this.keep ? { ...this.keep.ctl, tiller: 0 } : { ...m.ctl, tiller: 0, sheet: this.home ? this.home.sheet : m.ctl.sheet }, kn: this.keep ? this.keep.kn : Math.round(this.wind.mean * KN), stars: this.stars, coach: this.assist.coach, push: this.assist.push, ui: this.ui, best: this.best || 0, pos: [m.x, m.z, m.heading, m.u] }; }
    save() { try { const { pos, ...s } = this.state(); localStorage.setItem('catspaw', JSON.stringify(s)); } catch (e) { /* storage is optional */ } }
    restore() {
      let s = {}; try { s = JSON.parse(localStorage.getItem('catspaw')) || {}; } catch (e) { /* storage is optional */ }
      const h = window.claude && window.claude.hot; if (h && h.data && h.data.ctl) s = h.data;
      if (s.ctl) for (const k in this.me.ctl) if (typeof s.ctl[k] === typeof this.me.ctl[k]) this.me.ctl[k] = s.ctl[k];
      if (s.pos) { [this.me.x, this.me.z, this.me.heading, this.me.u] = s.pos; const sh = this.me.ctl.sheet; this.me.settle(this.wind.from); this.me.ctl.sheet = sh; }
      if (s.ui) for (const k in UI) if (k in s.ui) this.ui[k] = s.ui[k]; if (!Array.isArray(this.ui.hide)) this.ui.hide = [];
      this.assist.coach = s.coach ?? true; this.assist.push = s.push ?? false; this.best = s.best || 0; this.stars = s.stars && typeof s.stars === 'object' ? s.stars : {};
      for (const id in AUTO) $('a-' + id).checked = !!this.me.ctl[AUTO[id]]; $('a-coach').checked = this.assist.coach; $('a-push').checked = this.assist.push;
      this.setWind(clamp(s.kn || 11, 4, 24)); if (h && h.snapshot) h.snapshot(() => this.state());
    }
    resize() {
      const w = innerWidth, h = innerHeight; if (w === this.w && h === this.h && this.scale === this.ps) return; this.w = w; this.h = h; this.ps = this.scale;
      this.renderer.setPixelRatio(this.scale); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 60 : 46;
      this.cam.updateProjectionMatrix(); this.world.spray.material.uniforms.uS.value = h * this.scale;
    }

    /* ---------- racing ---------- */
    startRace() {
      while (this.rivals.length < 3) { const i = this.rivals.length, [n, a, c, v] = this.pool[i], r = new Rival(i, this.wind); r.view = this['rv' + i] || (this['rv' + i] = new BoatView(this.world, this.models, { number: n, accent: a, accentCss: c, vest: v, panel: a })); r.view.g.visible = r.view.wake.mesh.visible = true; r.view.wake.clear(); this.rivals.push(r); }
      const m = this.me; this.turn = undefined; m.reset(20, 52, this.wind.from - 60 * D); const c = { ...m.ctl }; m.settle(this.wind.from); m.ctl.sheet = c.autoSheet ? m.ctl.sheet : .5; this.view.wake.clear();
      this.race = { t: -40, leg: 0, ok: false, done: 0, order: [] }; this.cams.h = m.heading; this.cams.jump = 1; $('race').textContent = 'Leave race'; this.say('Stay below the line until the gun', 6);
    }
    endRace() { this.rivals.forEach(r => { r.view.g.visible = r.view.wake.mesh.visible = false; }); this.rivals = []; this.race = null; $('race').textContent = 'Start race'; }
    raceStep(dt) {
      const R = this.race, before = R.t; R.t += dt;
      if (before < 0 && R.t >= 0) { this.say(this.me.z < 0 ? 'Over early. Go back below the line' : 'Start!', 4); }
      const track = (b, o, me) => {
        const px = o.px ?? b.x, pz = o.pz ?? b.z; o.px = b.x; o.pz = b.z; if (R.t < 0 || o.done) return;
        const lineX = b.x > COURSE.pin[0] && b.x < COURSE.boat[0], cross = pz >= 0 && b.z < 0 && lineX;
        if (!o.ok) { if (cross || (!me && b.z < 0)) { o.ok = true; if (me) this.say('Clean start. Beat up to the windward mark'); } return; }
        if (o.leg < 3) {
          const m = COURSE.marks[o.leg], a = (b.x - m.p[0]) * m.o[0] + (b.z - m.p[1]) * m.o[1], l0 = (px - m.p[0]) * m.l[0] + (pz - m.p[1]) * m.l[1], l1 = (b.x - m.p[0]) * m.l[0] + (b.z - m.p[1]) * m.l[1];
          if (a > 0 && a < 70 && l0 < 0 && l1 >= 0) { o.leg++; o.stage = 0; if (me) this.say(['', 'Round. Reach to the wing mark, ease the outhaul', 'Gybe round, then on to the leeward mark', 'Harden up. Finish between the pin and the launch'][o.leg], 5); }
        } else if (cross) { o.done = R.t; R.order.push(me ? 'You' : o.name); if (me) this.finish(); }
      };
      track(this.me, R, true); for (const r of this.rivals) track(r.b, r, false);
    }
    finish() {
      const R = this.race, n = R.order.length, t = R.done, better = !this.best || t < this.best; if (better) this.best = t; this.save();
      this.say(`Finished ${['first', 'second', 'third', 'fourth'][n - 1]} in ${mmss(t)}${better ? ', your best time' : `. Best ${mmss(this.best)}`}`, 14);
    }
    collide(dt) {
      const all = [this.me, ...this.rivals.map(r => r.b)];
      for (let i = 0; i < all.length; i++) {
        const a = all[i];
        for (let j = i + 1; j < all.length; j++) { const b = all[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .01; if (d < 2.7) { const k = (2.7 - d) * .5, ux = dx / d, uz = dz / d; a.x -= ux * k; a.z -= uz * k; b.x += ux * k; b.z += uz * k; a.u *= 1 - dt * 1.5; b.u *= 1 - dt * 1.5; if (!i) this.say('Contact. Starboard tack has right of way', 2); } }
        for (const f of [...this.floats, this.launch]) { const big = f === this.launch, R = big ? 3.9 : 1.45, dx = a.x - f.x, dz = a.z - f.z, d = Math.hypot(dx, dz) || .01; if (d < R) { a.x += dx / d * (R - d); a.z += dz / d * (R - d); a.u *= 1 - dt * 3; if (!i) { this.touched = true; this.say(big ? 'You hit the launch' : 'You touched the mark', 2); } } }
        const rr = Math.hypot(a.x, a.z); if (rr > 820) { a.x *= 820 / rr; a.z *= 820 / rr; if (!i) this.say('Shoal water. Turn back toward the course', 2); }
      }
    }

    /* ---------- input to controls ---------- */
    /** Hands steady on the tiller: keep the heading you let go on, with only a gentle correction. */
    hold() {
      const b = this.me; if (Math.abs(b.r) > .22 || this.course === undefined) { this.course = b.heading; return clamp(-b.r * .9, -.35, .35); }
      return clamp((2.0 * wrap(this.course - b.heading) - 1.0 * b.r) / (.5 + .4 * Math.max(.5, b.u)), -.3, .3);
    }
    /** Tacks and gybes. Once the turn is committed, letting go of the helm finishes it on the new side, with the sheet eased as needed. */
    turning(dt, s) {
      const b = this.me, c = b.ctl, side = Math.sign(b.twa) || 1, A = Math.abs(b.twa) / D; let T = this.turn;
      if (!T && s && !b.capsized) {
        const kind = s === side && A < 32 ? 'tack' : s === -side && A > 155 ? 'gybe' : '';
        if (kind) { T = this.turn = { kind, s, side, sheet: c.sheet, from: this.lastA ?? A, t: 0 }; }
        else this.lastA = A;                                        // the angle the trim was set for
      } else if (!T) this.lastA = A;
      if (!T) { b.assist = 0; return; }
      T.t += dt; const over = side !== T.side, up = T.kind === 'tack', end = () => { this.turn = undefined; b.assist = 0; };
      if (b.capsized || s === -T.s || T.t > 14) return end();
      if (over && !T.over) { T.over = true; if (s) this.say(up ? 'Through the wind. Let go and the boat settles on the new tack' : 'Gybed. Let go and the boat settles on the new side', 2.5); }
      if (!s && !T.go) {
        if (!T.over && !(up && A < 14 && b.r * T.s > .1)) return end();
        T.go = true; const want = up ? Math.max(A, 46) : Math.min(A, 165); T.course = b.windFrom + T.side * (T.over ? want : up ? 46 : 165) * D;
      }
      if (s) T.go = false;
      b.assist = 1;
      if (T.sheet !== undefined && !c.autoSheet) c.sheet += clamp(Math.min(T.sheet, b.idealSheet()) - c.sheet, -.9 * dt, .4 * dt);
      if (!T.go) return;
      const e = wrap(T.course - b.heading); T.ok = Math.abs(e) < 5 * D && Math.abs(b.heel) < 12 * D ? (T.ok || 0) + dt : 0;
      if (T.ok > 1.2 && (T.sheet === undefined || c.autoSheet || Math.abs(c.sheet - Math.min(T.sheet, b.idealSheet())) < .06)) {
        this.course = T.course; end(); return;
      }
      const hard = lerp(.9, .5, smooth(2.5, 5, b.u));                // at speed a hard counter-steer trips the boat
      return clamp((2.6 * e - 1.3 * b.r) * 2 / (Math.max(.8, b.u) + .6), -hard, hard);
    }
    input(dt) {
      const k = this.keys, c = this.me.ctl; let s = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0); if (this.assist.push) s = -s;
      const helm = this.pad !== undefined ? this.pad * (this.assist.push ? -1 : 1) : s, auto = this.turning(dt, Math.abs(helm) > .3 ? Math.sign(helm) : 0);
      const t = this.pad !== undefined ? this.pad * (this.assist.push ? -1 : 1) : s ? s * lerp(.95, .72, smooth(1.5, 4, this.me.u)) : auto ?? this.hold(), rate = t ? 2.6 : 3.4;
      if (s || this.pad !== undefined) this.course = undefined;
      c.tiller += clamp(t - c.tiller, -rate * dt, rate * dt);
      for (const q of CONTROLS) {
        const up = k[q.keys[0]] || (q.id === 'sheet' && k.ArrowUp), dn = k[q.keys[1]] || (q.id === 'sheet' && k.ArrowDown);
        if ((up || dn) && (q.id !== 'sheet' || this.line && this.line.id === q.id)) this.openRope(q.id, false);
        if (up || dn) this.setCtl(q.id, c[q.id] + (up ? 1 : -1) * dt * (q.id === 'sheet' ? (dn ? .75 : .45) : .5));
      }
    }

    /* ---------- the coach reads the same strip data the forces come from ---------- */
    advice() {
      const b = this.me, c = b.ctl, A = Math.abs(b.awa) / D, T = Math.abs(b.twa) / D, st = b.st, sh = b.shape, g = P.rigGuide(b.tws * KN, b.twa), lee = -b.windward * b.heel / D;
      if (b.capsized) return b.righting ? 'Coming up. Keep the sheet loose' : TOUCH ? 'Capsized. Press the button to right the boat' : 'Capsized. Climb on the daggerboard and press Space';
      if (T < 26 && b.u < .9) return 'In irons. Hold the helm over and ease the sheet to fall off';
      if (b.flap > .5) return T < 38 ? 'Pinching. Bear away until the sail fills' : 'Sail is luffing. Sheet in';
      if (lee > 13) return c.cunningham < .7 || c.vang < .6 ? 'Overpowered. Cunningham and vang on, dump some sheet' : 'Overpowered. Ease the sheet and feather up';
      if (A < 112 && st[2].sep > .55 && st[3].sep > .5) return 'Stalled low down. Ease the mainsheet';
      if (T > 125 && c.sheet > .32) return 'Running. Ease the sheet right out';
      if (T > 125 && c.board > .75) return 'Running. Lift the daggerboard part way';
      if (T < 80 && c.board < .8) return 'Sliding sideways. Daggerboard fully down';
      if (lee > 7) return 'Hike harder to flatten the boat';
      if (A < 100 && st[5].fill < .55 && st[2].fill > .85) return 'Head is falling open. More vang';
      if (A < 100 && st[5].sep > .5 && st[2].sep < .3) return 'Top of the leech is hooked. Ease the vang';
      if (T < 95 && sh.draft > .462) return 'Draft has blown aft. Pull on the cunningham';
      if (T < 95 && sh.draft < .345) return 'Draft too far forward. Ease the cunningham';
      if (T < 80 && c.outhaul - g.outhaul < -.33) return 'Foot is too full for upwind. Outhaul on';
      if (c.outhaul - g.outhaul > .36) return 'Foot is flat. Ease the outhaul for power';
      return b.puff > .45 ? 'Gust. Hike, ease, then trim back in' : 'In the groove';
    }

    /* ---------- frame ---------- */
    frame(now) {
      requestAnimationFrame(t => this.frame(t));
      const dt = Math.min(.1, (now - this.last) / 1000), V = this.level; this.last = now; if (dt <= 0) return;
      const run = this.paused ? 0 : dt * (V && V.mode === 'watch' ? V.L.slow || .85 : 1); this.time += run;
      if (run) {
        if (V) this.levelFrame(run); this.home ? this.demo(run) : this.input(run); this.autoTrim(run); this.acc += run; const h = 1 / 120;
        while (this.acc >= h) {
          this.acc -= h; this.wind.step(h); this.sea.step(h); this.me.step(h, this.wind, this.sea);
          for (const r of this.rivals) { r.act(h, this.wind, this.race.t, this.race); r.b.step(h, this.wind, this.sea); }
          if (this.race) this.raceStep(h);
        }
        this.collide(run); if (V && this.level === V) this.levelAfter(run); this.effects(run);
      }
      this.draw(run, dt);
      this.fps += (1 / dt - this.fps) * .04; this.fc = (this.fc || 0) + 1;                 // keep it smooth on slower machines
      if (this.fc % 90 === 0 && this.fc > 170 && !document.hidden && this.ui.gfx === 'auto') this.tuneGfx();
      if (this.fc % 20 === 0 && !$('settings').hidden) this.showGfx();
    }
    effects(dt) {
      for (const b of [this.me, ...this.rivals.map(r => r.b)]) {
        if (b.capsized || b.spray < .06) continue; const n = b.spray * 90 * dt; let k = Math.floor(n + Math.random()); const sh = Math.sin(b.heading), ch = Math.cos(b.heading);
        while (k-- > 0) { const s = Math.random() < .5 ? 1 : -1, f = 1.0 + Math.random() * .8, w = .30 + (1.8 - f) * .35, v = .7 + Math.random() * 1.6 * (.5 + b.spray); this.world.emit(b.x + sh * f + ch * s * w, b.y + .10, b.z - ch * f + sh * s * w, sh * b.u * .7 + ch * s * v, .7 + Math.random() * 2.0 * (.4 + b.spray), -ch * b.u * .7 + sh * s * v); }
      }
    }
    draw(run, dt) {
      const m = this.me, boats = [m, ...this.rivals.map(r => r.b)];
      this.view.update(m, run || 1e-4, true); this.rivals.forEach((r, i) => r.view.update(r.b, run || 1e-4, Math.hypot(r.b.x - m.x, r.b.z - m.z) < 70 || (this.fc + i) % 3 === 0));
      for (const f of this.floats) { f.o.position.set(f.x, this.sea.height(f.x, f.z) - .05, f.z); f.o.rotation.set((this.sea.height(f.x, f.z + .6) - this.sea.height(f.x, f.z - .6)) * -.5, 0, .05 * Math.sin(this.time * 1.1 + f.x)); }
      const L = this.launch, hy = (d, e) => this.sea.height(L.x + d, L.z + e); L.o.position.set(L.x, (hy(0, -2.6) + hy(0, 2.6) + hy(0, 0)) / 3, L.z); L.o.rotation.set(Math.atan2(hy(-1, 0) - hy(1, 0), 3), Math.PI / 2 - this.wind.from, Math.atan2(hy(0, -2.6) - hy(0, 2.6), 5.2) * .7);
      this.camera(dt); this.world.sync(run, this.wind, this.sea, m, boats);
      this.renderer.shadowMap.needsUpdate = true;
      const buf = this.renderer.getDrawingBufferSize(this._sz || (this._sz = new THREE.Vector2())); this.world.renderReflection(this.cam, buf.x, buf.y, [this.view.wake.mesh, ...this.rivals.map(r => r.view.wake.mesh)]);
      this.renderer.render(this.scene, this.cam); this.sound.update(m, this.time);
      this.drawRope(dt); if ((this.uiN = (this.uiN || 0) + 1) % 3 === 0) this.hud(dt * 3);
    }
    camera(dt) {
      const c = this.cams, b = this.me, k = c.jump ? 1 : 1 - Math.exp(-dt * (RM ? 9 : 3.2)); c.jump = 0; c.h += wrap(b.heading - c.h) * k;
      const w = this.wv = lerp(this.wv ?? b.windward, b.windward, 1 - Math.exp(-dt * 1.4)), g = this.view.g, y = b.y; this.world.sky.visible = true;
      const set = (az, el, d, ty, fwd = 0) => {
        const a = c.h + Math.PI + az + c.az, e = clamp(el + c.el, .03, 1.5); d *= c.zoom;
        const tx = b.x + Math.sin(c.h) * fwd, tz = b.z - Math.cos(c.h) * fwd;
        this.eye.set(tx + Math.sin(a) * Math.cos(e) * d, y * .4 + ty + Math.sin(e) * d, tz - Math.cos(a) * Math.cos(e) * d); this.look.set(tx, y * .4 + ty, tz); this.cam.up.set(0, 1, 0);
      };
      const narrow = this.w < this.h ? 1.25 : 1, H = this.home;
      if (H) {                                                      // main menu: a slow turn around the boat, which sits clear of the text
        H.a += (RM ? 0 : dt) * .05; const wide = this.w > this.h, a = b.heading + Math.PI - w * (.95 + .55 * Math.sin(H.a)), d = wide ? 8.6 : 15, ox = this.h <= 500 ? 0 : wide ? -this.w * .19 : 0; this.eye.set(b.x + Math.sin(a) * d, y * .4 + 1.25 + .35 * Math.sin(H.a * 1.7), b.z - Math.cos(a) * d); this.look.set(b.x, y * .4 + 2.5, b.z);
        this.eye.y = Math.max(this.eye.y, this.sea.height(this.eye.x, this.eye.z) + .4); this.cam.up.set(0, 1, 0); this.cam.position.copy(this.eye); this.cam.lookAt(this.look);
        this.cam.setViewOffset(this.w, this.h, ox, wide ? 0 : this.h * .10, this.w, this.h); this.cam.updateMatrixWorld(); this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert(); this.homeCam = [this.eye.clone(), this.look.clone(), ox]; return;
      }
      if (c.mode === 0) set(-w * .52, .15, 9.4 * narrow, 2.05, .2);
      else if (c.mode === 2) set(w * .34, -.02, 6.6 * narrow, 2.9, -.1);
      else if (c.mode === 3) set(0, 1.28, 34, 0, 6);
      else {
        const s = this.view.sailor, e = s.head.clone(); e.y += .06; e.x -= .02; g.localToWorld(e); this.eye.copy(e);
        const a = b.heading + c.az - .42 * w, el = c.el * -1 + .10; this.look.set(e.x + Math.sin(a) * Math.cos(el), e.y + Math.sin(el), e.z - Math.cos(a) * Math.cos(el)); this.cam.up.set(Math.cos(b.heading) * Math.sin(b.heel) * .5, 1, Math.sin(b.heading) * Math.sin(b.heel) * .5).normalize();
      }
      const head = this.view.g.getObjectByName('Head'); if (head) head.scale.setScalar(c.mode === 1 ? .001 : 1);
      this.eye.y = Math.max(this.eye.y, this.sea.height(this.eye.x, this.eye.z) + .28); let slide = 0;
      if (c.blend > 0 && this.homeCam) { c.blend = Math.max(0, c.blend - dt / 1.8); const q = smooth(0, 1, c.blend), [e, l, o] = this.homeCam; if (c.first) { const s = c.first; e.x += b.x - s[0]; l.x += b.x - s[0]; e.z += b.z - s[1]; l.z += b.z - s[1]; } c.first = [b.x, b.z]; this.eye.lerp(e, q); this.look.lerp(l, q); slide = o * q; } else c.first = null;
      this.cam.position.copy(this.eye); this.cam.lookAt(this.look);
      const lift = c.mode === 1 ? 0 : this.w < this.h ? .05 : .03; const panel = $('lesson').hidden ? 0 : 1, low = this.w <= 600; this.cam.setViewOffset(this.w, this.h, slide + (panel && !low ? Math.min(this.w * .24, 215) : 0), this.h * (lift + (panel && low ? .24 : 0)), this.w, this.h); this.cam.updateMatrixWorld(); this.cam.matrixWorldInverse.copy(this.cam.matrixWorld).invert();
    }

    hud(dt) {
      const b = this.me, c = b.ctl, kn = b.sog * KN, tg = targetSpeed(b.tws * KN, b.twa), pct = clamp(kn / Math.max(tg, .5) * 100, 0, 130), lee = -b.windward * b.heel / D;
      $('kn').textContent = kn.toFixed(1); $('pct').style.width = Math.min(100, pct) + '%'; $('pctv').textContent = Math.abs(b.twa) < 28 * D ? 'No-go zone' : `${Math.round(pct)}% of target`;
      $('heel').textContent = Math.abs(Math.round(b.heel / D)) + '°' + (Math.abs(b.heel) < 1.5 * D ? '' : lee > 0 ? ' leeward' : ' windward'); $('vmg').textContent = b.vmg.toFixed(1) === '-0.0' ? '0.0' : (b.vmg * KN).toFixed(1); $('twa').textContent = Math.abs(Math.round(b.twa / D)) + '°'; $('tws').textContent = (b.tws * KN).toFixed(0);
      const g = P.rigGuide(b.tws * KN, b.twa); g.sheet = b.idealSheet(); if (c.autoHike) c.hike = clamp((b.crewY * b.face + .25) / 1.41, 0, 1);
      for (const q of CONTROLS) { $('c-' + q.id).style.setProperty('--v', Math.round(c[q.id] * 100) + '%'); const gg = $('g-' + q.id); gg.hidden = !this.assist.coach || g[q.id] === undefined; if (!gg.hidden) gg.style.left = (g[q.id] * 100).toFixed(1) + '%'; }
      $('stick').style.transform = `rotate(${c.tiller * 34}deg)`;
      this.msgT = (this.msgT || 0) - dt; const adv = this.advice(); if (adv !== this.advN) { this.advN = adv; this.advT = 0; } this.advT += dt; if (this.advT > .6) this.advShow = adv;
      const task = this.levelHud(), inLevel = !!this.level, urgent = b.capsized && !(inLevel && this.level.L.over), line = urgent ? adv : inLevel ? task : this.msgT > 0 ? this.msg : this.assist.coach ? this.advShow || '' : ''; if ($('tell').textContent !== line) $('tell').textContent = line; $('tell').hidden = !line; $('righting').hidden = !b.capsized || !!b.righting || inLevel && !this.readyToRight();
      const R = this.race, tick = inLevel && this.level.mode === 'try' && this.level.L.count ? this.level.run : null; $('clock').hidden = !R && !tick; if (tick) $('clock').textContent = tick.clock < 0 ? `Gun in ${Math.ceil(-tick.clock)}` : `${tick.clock.toFixed(1)} s after the gun`;
      if (R) { const t = R.done || R.t, all = [[this.prog(b, R), 'You'], ...this.rivals.map(r => [this.prog(r.b, r), r.name])].sort((a, z) => z[0] - a[0]), pos = R.done ? R.order.indexOf('You') + 1 : all.findIndex(a => a[1] === 'You') + 1; $('clock').textContent = `${t < 0 ? 'Start in ' : ''}${mmss(Math.abs(t))}${t >= 0 ? `, ${['1st', '2nd', '3rd', '4th'][pos - 1]} of 4` : ''}${t >= 0 && !R.done ? ', next: ' + (!R.ok ? 'start line' : R.leg < 3 ? COURSE.marks[R.leg].n : 'finish') : ''}`; }
      for (const id in AUTO) { if (!b.capsized) $('a-' + id).checked = !!c[AUTO[id]]; $('c-' + id).toggleAttribute('data-auto', !!c[AUTO[id]]); }
      this.dial(); this.sections(); this.chart();
    }
    /** In the capsize level the ropes come first. */
    readyToRight() { const V = this.level; return !(V && V.L.over && V.mode === 'try') || V.run.i > 2; }
    prog(b, o) { if (o.done) return 1e6 - o.done; const t = o.leg < 3 ? COURSE.marks[o.leg].p : [clamp(b.x, -38, 40), 0]; return (o.ok ? 1000 : 0) + o.leg * 1000 - Math.hypot(b.x - t[0], b.z - t[1]); }
    ctx(id) { const c = $(id), r = this.dpr(), w = c.clientWidth, h = c.clientHeight; if (!w) return null; if (c.width !== (w * r | 0) || c.height !== (h * r | 0)) { c.width = w * r | 0; c.height = h * r | 0; } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; }
    dial() {                                                        // bow up: true wind, apparent wind, boom
      const q = this.ctx('dial'); if (!q) return; const [g, w, h] = q, b = this.me, r = Math.min(w, h) / 2 - 13; g.translate(w / 2, h / 2);
      const at = (a, d) => [Math.sin(a) * d, -Math.cos(a) * d];
      g.fillStyle = 'rgba(201,58,22,.16)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, b.twa - Math.PI / 2 - 40 * D, b.twa - Math.PI / 2 + 40 * D); g.fill();
      g.strokeStyle = 'rgba(16,45,56,.35)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); for (let i = 0; i < 24; i++) { const a = i * 15 * D, [x, y] = at(a, r), [u, v] = at(a, r - (i % 6 ? 4 : 9)); g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke(); }
      const k = r * .62; g.fillStyle = '#fbfaf6'; g.strokeStyle = '#102d38'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -k); g.bezierCurveTo(k * .30, -k * .55, k * .36, k * .1, k * .25, k * .72); g.lineTo(-k * .25, k * .72); g.bezierCurveTo(-k * .36, k * .1, -k * .30, -k * .55, 0, -k); g.fill(); g.stroke();
      const mx = -k * .5, L = k * 1.12, sh = b.shape; g.lineWidth = 3; g.strokeStyle = '#c93a16'; g.beginPath(); g.moveTo(0, mx);
      const a = b.boom, dir = (b.st[2].dir || 1); for (let t = 0; t <= 1.001; t += .1) { const f = P.camberAt(sh, .3) * 4 * t * (1 - t) * L * dir * b.st[2].fill; g.lineTo(Math.sin(a) * L * t + Math.cos(a) * f, mx + Math.cos(a) * L * t - Math.sin(a) * f); } g.stroke();
      g.strokeStyle = '#102d38'; g.lineWidth = 3.4; const [rx, ry] = [Math.sin(b.rudder) * k * .3, Math.cos(b.rudder) * k * .3]; g.beginPath(); g.moveTo(0, k * .72); g.lineTo(rx, k * .72 + ry); g.stroke();
      const arrow = (ang, col, s) => { g.save(); g.rotate(ang); g.fillStyle = col; g.beginPath(); g.moveTo(0, -r + 15 * s); g.lineTo(-7 * s, -r - 6 * s); g.lineTo(7 * s, -r - 6 * s); g.fill(); g.restore(); }; arrow(b.twa, '#102d38', 1.15); arrow(b.awa, '#1f62b0', .95);
    }
    sections() {                                                    // the sail cut at three heights, seen from above
      const q = this.ctx('cuts'); if (!q) return; const [g, w, h] = q, b = this.me, sh = b.shape, rows = [[5, 'Head'], [3, 'Middle'], [1, 'Foot']], rh = h / 3, dir = b.windward > 0 ? 1 : -1; g.font = '500 13px Barlow, sans-serif'; g.textBaseline = 'middle';
      rows.forEach(([i, name], n) => {
        const s = P.strips[i], o = b.st[i], x0 = 58, L = (w - x0 - 12) * lerp(.62, 1, s.c / 2.5), y = rh * (n + .5) + 9, f = P.camberAt(sh, s.h), p = sh.draft, tw = P.twistAt(sh, s.h) * .9;
        const bad = o.fill < .55 ? 'luffing' : o.sep > .5 && Math.abs(b.awa) < 115 * D ? 'stalled' : '';
        g.fillStyle = '#102d38'; g.fillText(name, 0, y - 6); g.fillStyle = bad ? '#b8301c' : 'rgba(16,45,56,.72)'; g.fillText(bad || `${(f * 100).toFixed(0)}%`, 0, y + 9);
        g.save(); g.translate(x0, y); g.rotate(-tw * .55); g.strokeStyle = 'rgba(16,45,56,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke();
        g.strokeStyle = bad ? '#b8301c' : '#1c6f80'; g.lineWidth = 3; g.beginPath(); for (let u = 0; u <= 1.001; u += .04) { const z = u < p ? (2 * p * u - u * u) / (p * p) : (1 - 2 * p + 2 * p * u - u * u) / ((1 - p) * (1 - p)), fl = (1 - o.fill) * Math.sin(u * 9 - this.time * 16 + i) * .05 * u; const Y = -(f * z * Math.max(o.fill, .15) + fl) * L * 1.25; u ? g.lineTo(u * L, Y) : g.moveTo(0, Y); } g.stroke();
        g.fillStyle = '#c93a16'; g.beginPath(); g.arc(p * L, -f * L * 1.25 * Math.max(o.fill, .15), 4, 0, 7); g.fill(); g.restore();
      });
    }
    chart() {
      const q = this.ctx('chart'); if (!q) return; const [g, w, h] = q, race = this.race, m = this.me; let s, cx, cz;
      if (race) { s = Math.min(w / 270, h / 360); cx = -25; cz = -105; } else { s = Math.min(w, h) / 340; cx = m.x; cz = m.z; }
      const X = x => w / 2 + (x - cx) * s, Z = z => h / 2 + (z - cz) * s, st = 9;
      for (let y = 0; y < h; y += st) for (let x = 0; x < w; x += st) { const f = this.wind.puff((x + st / 2 - w / 2) / s + cx, (y + st / 2 - h / 2) / s + cz); g.fillStyle = f > 0 ? `rgba(8,48,66,${f * .55})` : `rgba(255,255,255,${-f * .3})`; g.fillRect(x, y, st, st); }
      g.strokeStyle = 'rgba(16,45,56,.75)'; g.setLineDash([4, 3]); if (!this.level || this.level.L.line_) { g.beginPath(); g.moveTo(X(-38), Z(0)); g.lineTo(X(40), Z(0)); g.stroke(); } g.setLineDash([]);
      (this.level ? this.floats.map(f => ({ p: [f.x, f.z] })) : COURSE.marks).forEach((k, i) => { g.fillStyle = race && race.ok && race.leg === i ? '#ff5a24' : '#a8431f'; g.beginPath(); g.arc(X(k.p[0]), Z(k.p[1]), race && race.leg === i ? 5.5 : 4, 0, 7); g.fill(); });
      const tri = (b, c, z) => { g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(b.heading); g.fillStyle = c; g.strokeStyle = '#fff'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, -z); g.lineTo(z * .55, z * .7); g.lineTo(-z * .55, z * .7); g.closePath(); g.fill(); g.stroke(); g.restore(); };
      this.rivals.forEach((r, i) => tri(r.b, this.pool[i][2], 6)); tri(m, '#c93a16', 8);
    }
  }
  const star = n => [1, 2, 3].map(k => `<svg viewBox="0 0 24 24"${k <= n ? ' class="y"' : ''} aria-hidden="true"><path d="M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z"/></svg>`).join('');
  const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  window.Game = Game; window.Rival = Rival; window.COURSE = COURSE; window.targetSpeed = targetSpeed; window.AUTO_LINES = AUTO; window.TOUCH_UI = TOUCH;
})();
