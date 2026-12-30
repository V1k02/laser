/* A game controller, and steering by tilting the phone. On the water every button has its own job; in a menu the cross moves from button to button; in the club
 * the sticks walk and look around. Whatever was touched last counts: with a controller in hand the tips name its buttons, after a key or a click the keys again. */
(function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), D = Math.PI / 180, $ = id => document.getElementById(id);
  /* the numbers of the standard layout (w3.org/TR/gamepad) */
  const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, LT = 6, RT = 7, VIEW = 8, MENU = 9, LS = 10, RS = 11, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
  const NAMES = {
    xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', tr`View#button`, 'Menu', 'LS', 'RS'],
    sony: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3'],
    nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'LS', 'RS']
  };
  const CROSS = { [UP]: '↑', [DOWN]: '↓', [LEFT]: '←', [RIGHT]: '→' };
  /* what a button does on the water; the names are those of js/keys.js */
  const JOB = { in: RT, out: LT, lean: A, up: A, back: B, roll: X, view: Y, 'hike+': UP, 'hike-': DOWN, hail: LEFT, pause: MENU };
  const ROPES = ['sheet', 'vang', 'cunningham', 'outhaul', 'board'], REST = .13;
  /** Without the play in the middle of a stick; gentle at first, everything at the end. */
  const past = v => Math.abs(v) < REST ? 0 : (Math.abs(v) - REST) / (1 - REST) * Math.sign(v), curve = x => x * (.5 + .5 * x * x);
  const kind = id => /054c|sony|playstation|dualshock|dualsense|wireless controller/i.test(id)
    ? 'sony'
    : /057e|nintendo|joy-con|switch/i.test(id) ? 'nintendo' : 'xbox';

  /* ---------- where the cross goes in a menu ---------- */
  /** The best button in a direction: the nearest one ahead, and rather one straight ahead than one to the side. Rectangles as from getBoundingClientRect. */
  function next(from, all, dx, dy) {
    let best = -1, low = Infinity; const cx = (from.left + from.right) / 2, cy = (from.top + from.bottom) / 2;
    all.forEach((r, i) => {
      const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2, ahead = (x - cx) * dx + (y - cy) * dy; if (ahead < 4) return;
      const gap = dx ? (dx > 0 ? r.left - from.right : from.left - r.right) : (dy > 0 ? r.top - from.bottom : from.top - r.bottom);
      if (gap < -.5 * Math.min(dx ? r.right - r.left : r.bottom - r.top, dx ? from.right - from.left : from.bottom - from.top)) return;
      const side = dx ? Math.max(0, r.top - from.bottom, from.top - r.bottom) : Math.max(0, r.left - from.right, from.left - r.right),
        off = dx ? Math.abs(y - cy) : Math.abs(x - cx);
      const s = Math.max(0, gap) + ahead * .15 + side * 2.4 + off * .25; if (s < low) { low = s; best = i; }
    });
    return best;
  }
  const FIND = 'button,a[href],input,select,textarea,summary,[tabindex="0"]',
    MENUS = [
      'share', 'hello', 'trouble', 'keep', 'quit', 'settings', 'card', 'room', 'regattas', 'levels', 'result', 'lesson', 'over', 'site',
      'parts', 'shop', 'atlas', 'replay', 'clist', 'cwinds', 'home'
    ];
  const box = e => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/auto|scroll/.test(s.overflowY + s.overflowX) && (p.scrollHeight > p.clientHeight + 2 || p.scrollWidth > p.clientWidth + 2)) return p;
    }
    return null;
  };
  const top = (e, r) => {
    const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
    const t = document.elementFromPoint(x, y);
    return !!t && (e.contains(t) || t.contains(e) && t !== document.body || t.closest('label')?.contains(e));
  };
  /** Everything that can be pressed now: not covered by a panel, or only scrolled out of sight. */
  function within(root) {
    return [...root.querySelectorAll(FIND)].filter(e => {
      if (e.disabled || e.tabIndex < 0 && !e.classList.contains('cpin') || e.closest('[hidden],[inert]')) return false;
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || getComputedStyle(e).visibility === 'hidden') return false;
      if (top(e, r)) return true;
      const b = box(e);
      if (!b) return false;
      const q = b.getBoundingClientRect(), x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
      return (x < q.left || x > q.right || y < q.top || y > q.bottom) && top(b, q);
    });
  }

  const Stick = window.Stick = {
    game: null, pad: null, on: false, was: [], mine: false, wait: {}, next, past, curve, kind, NAMES, lean: null, zero: 0,
    boot(game) {
      this.game = game;
      const off = e => { if (e.isTrusted && this.on) this.use(false); };
      for (const k of ['keydown', 'pointerdown', 'mousemove']) addEventListener(k, off, true);
      addEventListener('gamepadconnected', e => {
        this.there = true; this.sign();
        if (e.gamepad.mapping === 'standard') game.say(tr`Game controller connected`, 4);
      });
      addEventListener('gamepaddisconnected', () => { this.use(false); this.sign(); if (!game.home && game.race && !game.race.net) game.setPause(true); });
      this.there = !!this.read(); this.sign(); $('a-tilt')?.addEventListener('change', e => this.tilt(e.target.checked));
      $('tiltset')?.addEventListener('click', () => { if (this.raw !== undefined) { game.ui.tilt0 = Math.round(this.raw); game.save(); this.sign(); } });
      if (game.ui.tilt) {
        this.listen();
        if (window.DeviceOrientationEvent?.requestPermission) {
          const ask = () => { removeEventListener('click', ask, true); this.allow(); };
          addEventListener('click', ask, true);
        }
      }      // an iPhone asks again after every start, and only at a touch
    },
    read() {
      if (!navigator.getGamepads) return null;
      try { return [...navigator.getGamepads()].find(p => p && p.connected && p.mapping === 'standard') || null; } catch (e) { return null; }
    },
    use(on) {
      if (this.on === on) return;
      this.on = on; document.body.classList.toggle('padded', on);
      if (!on && this.mine) { this.game.pad = undefined; this.mine = false; }
      this.game.nameKeys();
    },
    /** The name of a button of this controller, for a job of js/keys.js. */
    of(id) {
      const N = NAMES[kind(this.pad?.id || '')];
      if (id === 'left') return tr`left stick`;
      if (id === 'right') return '';
      const b = JOB[id];
      return b === undefined ? undefined : CROSS[b] || N[b];
    },
    /** Which menu lies on top, if any. */
    menu() {
      return $('more').classList.contains('open') ? 'more' : window.Bench?.on ? 'bench' : window.Arrange?.on ? 'arrange' : MENUS.find(i => {
        const e = $(i);
        return e && e.getClientRects().length > 0 && !(i === 'home' && (!this.game.home || window.Ashore?.on));
      }) || null;
    },

    /** Each frame, before anything else moves. */
    step(dt) {
      const g = this.game; if (!g) return; const p = this.there ? this.read() : null; this.pad = p; let x = 0;
      if (p) {
        const v = p.buttons.map(b => b.pressed ? Math.max(b.value, .5) : b.value), hit = i => v[i] > .4 && !(this.was[i] > .4), ax = p.axes.map(past);
        if (v.some(q => q > .3) || ax.some(q => Math.abs(q) > .25)) this.use(true);
        if (this.on) {
          const m = this.menu();
          if (m)
            this.browse(m, v, hit, ax, dt);
          else if (window.Ashore?.on) this.walk(v, hit, ax, dt); else if (!g.home) { x = curve(clamp(ax[0] || 0, -1, 1)); this.sail(v, hit, ax, dt); }
        }
        this.was = v;
      }
      if (g.ui.tilt && this.lean !== null && !x && !g.home && !this.menu()) {
        const t = clamp((this.lean - (g.ui.tilt0 || 0)) / 24, -1, 1), q = Math.abs(t) < .09 ? 0 : (Math.abs(t) - .09) / .91 * Math.sign(t);
        x = curve(q) * (g.assist.push ? -1 : 1);
      }      // a tilted phone is a steering wheel, also for those who steer with the tiller
      if (window.Helm?.held) this.mine = false; else if (x) { g.pad = x; this.mine = true; } else if (this.mine) { g.pad = undefined; this.mine = false; }
    },
    sail(v, hit, ax, dt) {
      const g = this.game, k = g.keys, c = g.cams, set = (id, q) => { if (q > .06) k['pad:' + id] = q; else delete k['pad:' + id]; }; if (g.showing()) return;
      set('in', v[RT]); set('out', v[LT]); set('hike+', v[UP]); set('hike-', v[DOWN]); set('lean', g.me.capsized ? 0 : v[A]);
      if (hit(A) && g.me.capsized) g.press('up');
      if (hit(B)) g.press('back');
      if (hit(Y)) g.press('view');
      if (hit(LEFT)) g.press('hail');
      if (hit(MENU)) g.press('pause');
      if (hit(RIGHT)) $('guide').click();
      if (hit(VIEW)) g.menu(true);
      if (hit(X)) g.press('roll'); if (this.was[X] > .4 && v[X] <= .4) g.body(false);
      for (const [b, d] of [[LB, -1], [RB, 1]])
        if (hit(b)) { const i = ROPES.indexOf(g.line ? g.line.id : 'sheet'); g.openRope(ROPES[(i + d + ROPES.length) % ROPES.length], true); }
      const lx = ax[2] || 0, ly = ax[3] || 0;
      if (lx || ly) { c.az += lx * 2.2 * dt; c.el = clamp(c.el + ly * 1.3 * dt, -.9, 1.1); if (c.mode === 1) c.az = clamp(c.az, -3.1, 3.1); }
      if (hit(RS)) { c.az = c.el = 0; c.zoom = 1; }
    },
    walk(v, hit, ax, dt) {
      const Q = window.Ashore; Q.hand(ax[0] || 0, ax[1] || 0, ax[2] || 0, ax[3] || 0, v[RT] > .4 || v[LS] > .4, dt);
      if (hit(A) || hit(X)) Q.act();
      if (hit(B) || hit(MENU) || hit(VIEW)) this.esc();
    },
    /** Moves the focus. A slider is moved by left and right instead. */
    browse(m, v, hit, ax, dt) {
      const root = m === 'more' ? $('more') : document, W = this.wait,
        held = [
          [0, -1, v[UP] > .4 || ax[1] < -.55], [0, 1, v[DOWN] > .4 || ax[1] > .55], [-1, 0, v[LEFT] > .4 || ax[0] < -.55],
          [1, 0, v[RIGHT] > .4 || ax[0] > .55]
        ].find(q => q[2]),
        at = document.activeElement;
      if (hit(MENU) && this.game.paused && !this.game.home) { this.game.press('pause'); return; }
      if (hit(B) || hit(VIEW) && m === 'more') { if (m === 'more') this.game.menu(false); else this.esc(); return; }
      if (hit(A)) {
        const all = within(root);
        if (!all.includes(at)) return this.first(all);
        if (/^(text|email|password|search|number|tel|url)$/.test(at.type || '')) return;
        this.sound(); at.click();
        return;
      }
      const z = (v[LT] || 0) - (v[RT] || 0);
      if (Math.abs(z) > .1)
        document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.dispatchEvent(new WheelEvent('wheel', { deltaY: z * 900 * dt, bubbles: true, cancelable: true }));
      if (ax[3] && at) { const b = box(at) || (at.scrollHeight > at.clientHeight + 2 ? at : null); if (b) b.scrollTop += ax[3] * 900 * dt; }
      for (const [b, d] of [[LB, -1], [RB, 1]])
        if (hit(b)) {
          const T = [...document.querySelectorAll('[role=tab]')].filter(e => !e.closest('[hidden]') && e.getBoundingClientRect().width > 4 && top(e, e.getBoundingClientRect())),
            i = T.findIndex(e => e.getAttribute('aria-selected') === 'true');
          if (T.length) { const t = T[(i + d + T.length) % T.length]; t.click(); t.focus(); }
        }
      if (!held) { W.t = 0; W.n = 0; return; } W.t -= dt; if (W.n && W.t > 0) return; W.t = W.n ? .12 : .36; W.n = (W.n || 0) + 1; const [dx, dy] = held;
      if (dx && at && at.type === 'range') {
        at.value = +at.value + dx * (+at.step || 1) * Math.max(1, Math.round((at.max - at.min) / (+at.step || 1) / 25));
        at.dispatchEvent(new Event('input', { bubbles: true }));
        at.dispatchEvent(new Event('change', { bubbles: true }));
        return;
      }
      if (dx && at && at.getAttribute('role') === 'slider') {
        const code = dx > 0 ? 'ArrowRight' : 'ArrowLeft';
        at.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
        return;
      }
      const all = within(root), i = all.indexOf(at);
      if (i < 0) return this.first(all);
      const R = all.map(e => e.getBoundingClientRect()), j = next(R[i], R, dx, dy);
      if (j >= 0) this.go(all[j]);
    },
    first(all) {
      const e = ['sail', 'again', 'bgo', 'qstay'].map($).find(q => all.includes(q))
        || all.find(q => q.getAttribute('aria-selected') === 'true' || q.getAttribute('aria-checked') === 'true') || all[0];
      if (e) this.go(e);
    },
    go(e) { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); },
    esc() {
      (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true, cancelable: true }));
    },
    sound() { /* the click of the button itself is enough */ },
    /** The controller shakes where a phone would. */
    shake(k) {
      const m = this.on && this.pad?.vibrationActuator;
      if (!m?.playEffect) return;
      const [duration, weakMagnitude, strongMagnitude] = {
        gust: [160, .35, 0], hit: [180, .3, .7], over: [420, .5, .8], horn: [260, .5, .2], foul: [220, .4, .4]
      }[k] || [120, .3, 0];
      m.playEffect('dual-rumble', { duration, weakMagnitude, strongMagnitude }).catch(() => {});
    },

    /* ---------- tilting ---------- */
    can: typeof DeviceOrientationEvent !== 'undefined' && matchMedia('(pointer: coarse)').matches,
    async allow() {
      const E = window.DeviceOrientationEvent;
      if (!E?.requestPermission) return true;
      try { return await E.requestPermission() === 'granted'; } catch (e) { return false; }
    },
    async tilt(on) {
      const g = this.game;
      if (on && !await this.allow()) {
        g.ui.tilt = false; this.no = true;
      } else { g.ui.tilt = on; this.no = false; if (on) this.listen(); else this.lean = null; }
      g.save(); this.sign();
    },
    listen() {
      if (this.ears) return;
      this.ears = e => {
        if (e.beta === null || e.gamma === null || !this.game.ui.tilt) return;
        const r = this.raw = roll(e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0);
        this.lean = this.lean === null ? r : this.lean + (r - this.lean) * .35;
      };
      addEventListener('deviceorientation', this.ears);
    },
    /** How far the device is turned like a steering wheel, in degrees, right side down is more than 0; whether it is held upright or lies almost flat. */
    roll: (b, c, s) => roll(b, c, s),

    /* ---------- Settings ---------- */
    sign() {
      const g = this.game, box = $('setstick');
      if (!g || !box) return;
      const p = this.read(), N = NAMES[kind(p?.id || '')],
        jobs = [
          [tr`Left stick`, tr`Steer#stick`], [`${N[RT]} / ${N[LT]}`, tr`Pull in / let out the rope in hand`],
          [`${N[LB]} / ${N[RB]}`, tr`Another rope`], [N[B], tr`Back to the mainsheet`],
          [N[A], tr`Hike while held; right a capsized boat`], ['↑ / ↓', tr`Move further out / in`],
          [N[X], tr`Roll, or push the boom out`], ['←', tr`Call “Room to tack!”, or answer it`], ['→', tr`Set for me`],
          [tr`Right stick`, tr`Look around`], [N[Y], tr`Next view`], [N[MENU], tr`Pause`], [N[VIEW], tr`Menu`]
        ];
      box.querySelector('p').textContent = p
        ? tr`Connected. It works on the water, in the menus and in the club.`
        : tr`Connect one by cable or Bluetooth and press any button on it.`;
      box.querySelector('dl').innerHTML = jobs.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
      $('tiltbox').hidden = !this.can; $('a-tilt').checked = !!g.ui.tilt; $('tiltset').hidden = !g.ui.tilt;
      $('tiltnote').textContent = this.no
        ? tr`The phone did not allow it. Allow motion and orientation for this page and try again.`
        : tr`Hold the phone like a steering wheel. The dial on the water still works.`;
    }
  };
  function roll(beta, gamma, angle) {
    const b = beta * D, c = gamma * D, a = angle * D, ux = -Math.cos(b) * Math.sin(c), uy = Math.sin(b);
    return -Math.asin(clamp(ux * Math.cos(a) - uy * Math.sin(a), -1, 1)) / D;
  }
})();
