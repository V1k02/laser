/* What the phone, tablet or computer can do for the game: keep the screen on while sailing, give a nudge, fill the screen, and open without a connection. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), doc = document, root = doc.documentElement;
  const APP = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  let game, lock = null, asking = false, still = 0, offline = false;

  /* ---------- the screen stays on ---------- */
  /** On the water, in a replay, in a lesson or waiting in an online room. A paused game lets the screen go dark after three minutes. */
  function wanted() { return !!game && !doc.hidden && game.ui.awake !== false && (!!window.Rooms?.room || !game.home && still < 180); }
  async function watch() {
    if (!navigator.wakeLock) return; const on = wanted();
    if (!on && lock) { const l = lock; lock = null; l.release().catch(() => {}); }
    if (on && !lock && !asking) {
      asking = true;
      try {
        const l = await navigator.wakeLock.request('screen'); lock = l;
        l.addEventListener('release', () => { if (lock === l) lock = null; });
        if (!wanted()) watch();
      } catch (e) { /* battery saver, or not now */ }
      asking = false;
    }
  }

  /* ---------- a nudge ---------- */
  const shakes = typeof navigator.vibrate === 'function' && matchMedia('(pointer: coarse)').matches; let last = -1e9;
  /** k: how strong a reason. One that comes on the heels of another is left out. */
  const NUDGE = { gust: [18, 40, 26], hit: [70], over: [40, 50, 120], horn: [160], foul: [40, 60, 40] };
  function nudge(k) {
    if (!(shakes || window.Stick?.on) || !game || game.ui.buzz === false || doc.hidden) return;
    const t = performance.now();
    if (t - last < (k === 'gust' ? 5000 : 700)) return;
    last = t;
    if (window.Stick?.on) return window.Stick.shake(k);
    try { navigator.vibrate(NUDGE[k]); } catch (e) { /* not allowed here */ }
  }
  /** A gust reaches the boat: the wind is clearly above what it was over the last seconds. */
  let calm = 0;
  function feel(w, dt) {
    calm += (w - (calm || w)) * Math.min(1, dt / 5);
    if (!calm) calm = w;
    if (w > calm * 1.17 && w - calm > .9) { nudge('gust'); calm = w; }
  }

  /* ---------- the whole screen ---------- */
  const can = !APP && !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled) && !!(root.requestFullscreen || root.webkitRequestFullscreen),
    full = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
  async function fill() {
    try {
      if (full())
        await (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
      else {
        await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
        navigator.keyboard?.lock?.(['Escape']).catch(() => {});
      }
    } catch (e) { /* the browser does not want to */ }      // Escape goes on closing menus; held down it leaves the full screen
  }
  const word = () => full() ? tr`Leave full screen` : tr`Full screen`;
  function sign() {
    for (const id of ['fill', 'fill2']) { const b = $(id); if (b) { b.hidden = !can; b.textContent = word(); b.setAttribute('aria-pressed', full()); } }
  }

  /* ---------- without a connection ---------- */
  /** Keeps the page on the device, see sw.js. Not on a developer's own server, where old files would only get in the way; ?offline tries it there. */
  function worker() {
    const S = navigator.serviceWorker; if (!S || !(location.protocol === 'https:' || /[?&]offline\b/.test(location.search))) return;
    S.addEventListener('message', e => { if (e.data?.k === 'files') { offline = !!e.data.all; ready(); } });
    S.register('sw.js').then(() => S.ready).then(r => {
      const list = [
        location.href, ...performance.getEntriesByType('resource').map(q => q.name),
        ...[...doc.querySelectorAll('script[src],link[href]')].map(e => e.src || e.href),
        ...FONTS.map(f => new URL(`fonts/${f}.woff2`, location.href).href)
      ];
      r.active?.postMessage({ k: 'files', list });
    }).catch(() => {});
  }
  const FONTS = [
    'barlow-500', 'barlow-500-ext', 'barlow-600', 'barlow-600-ext', 'barlow-semi-600', 'barlow-semi-600-ext', 'barlow-semi-700',
    'barlow-semi-700-ext'
  ];
  function ready() {
    const e = $('offnote');
    if (e) { e.hidden = !offline; e.textContent = tr`The game is on this device: you can sail and train without a connection. Races against others need one.`; }
  }

  window.Device = {
    nudge, feel, fill, word, can, shakes, get full() { return full(); }, get offline() { return offline; },
    boot(g) {
      game = g; $('w-awake').hidden = !navigator.wakeLock; $('w-buzz').hidden = !shakes; sign(); ready();
      for (const id of ['fill', 'fill2']) $(id).onclick = () => { game.menu(false); fill(); };
      for (const k of ['fullscreenchange', 'webkitfullscreenchange']) doc.addEventListener(k, sign);
      for (const [id, k] of [['a-awake', 'awake'], ['a-buzz', 'buzz']])
        $(id).addEventListener('change', e => { g.ui[k] = e.target.checked; g.save(); watch(); if (k === 'buzz') nudge('hit'); });
      doc.addEventListener('visibilitychange', () => { g.sound.awake(); watch(); });
      setInterval(() => { still = g.paused && !g.home ? still + 5 : 0; watch(); }, 5000); setTimeout(worker, 4000);
    },
    show(u) { $('a-awake').checked = u.awake !== false; $('a-buzz').checked = u.buzz !== false; }
  };
})();
