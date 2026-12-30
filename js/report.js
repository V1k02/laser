/* What the person who runs the game gets to hear: names that other players find rude, and faults in the game.
 * A reported name disappears at once on the device of whoever reported it. A fault is written down with the place in the code, the version and the kind of
 * browser, and with nothing about the player. It is only sent by players with an account who have not switched it off; anybody can copy it from Settings.
 * Both need firestore.rules with `reports` and `errors`; as long as older rules are published they wait in the browser. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), KEYS = { mail: 'catspaw-reports', hid: 'catspaw-hidden', bugs: 'catspaw-errors' };
  const store = { get(k, or) {
    try { const v = JSON.parse(localStorage.getItem(KEYS[k])); return v && typeof v === 'object' ? v : or; } catch (e) { return or; }
  }, set(k, v) { try { localStorage.setItem(KEYS[k], JSON.stringify(v)); } catch (e) { /* storage is optional */ } } };
  const ISSUES = 'https://github.com/V1k02/laser/issues/new', WHAT = ['name', 'club', 'motto', 'other'], A_DAY = 5, KEPT = 10;
  let game = null;

  /** A short mark of a text. */
  const mark = t => {
    let a = 0x811c9dc5, b = 5381;
    for (const c of t) { a = Math.imul(a ^ c.codePointAt(0), 0x01000193); b = Math.imul(b, 33) + c.codePointAt(0) | 0; }
    return (a >>> 0).toString(36) + (b >>> 0).toString(36);
  };

  /* ---------- names ---------- */
  const words = r => [r.name, r.club, r.motto].join('\n');
  /** Has this player reported what the other one is called? It shows again when the other one has changed it. */
  const hidden = r => store.get('hid', {})[r.uid] === mark(words(r));
  /** Keeps the report until it could be sent. what: one of WHAT. */
  function send(r, what) {
    const H = store.get('hid', {}); H[r.uid] = mark(words(r)); store.set('hid', Object.fromEntries(Object.entries(H).slice(-200)));
    const M = store.get('mail', []);
    store.set('mail', [
      ...(Array.isArray(M) ? M : []).filter(q => q.of !== r.uid),
      { of: r.uid, what: WHAT.includes(what) ? what : 'other', name: r.name, club: r.club, motto: r.motto }
    ].slice(-20));
    return post();
  }

  /* ---------- faults ---------- */
  /** The version is the moment the host got this page. */
  const version = () => { const d = new Date(document.lastModified); return isNaN(d) ? '?' : d.toISOString().slice(0, 16).replace(/[-:T]/g, ''); };
  const browser = () => {
    const u = navigator.userAgent || '', [, n, v] = u.match(/(Edg|OPR|SamsungBrowser|Firefox|FxiOS|CriOS|Chrome|Version)\/(\d+)/) || [, 'Browser', '?'];
    return `${{ Edg: 'Edge', OPR: 'Opera', FxiOS: 'Firefox', CriOS: 'Chrome', Version: 'Safari' }[n] || n} ${v}, ${/iPhone|iPad|iPod/.test(u) || /Mac/.test(u) && navigator.maxTouchPoints > 1 ? 'iOS' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : /CrOS/.test(u) ? 'ChromeOS' : /Linux/.test(u) ? 'Linux' : '?'}`;
  };
  /** Nothing that could say who it was: addresses keep only their file, and anything like an email or a long number goes. */
  const wash = t => String(t ?? '').replace(/\b[a-z][\w+.-]*:\/\/[^\s)]*/gi, u => u.replace(/[?#][^:)\s]*/, '').split('/').pop()).replace(/[^\s@]+@[^\s@]+/g, '…').replace(/["'“][^"'”]{40,}["'”]/g, '"…"').replace(/\d{6,}/g, '…').replace(/\s+/g, ' ').trim();
  /** The first place in our own files that the stack names. */
  const spot = (stack, file, line, col) => {
    const m = String(stack || '').match(/([\w-]+\.js|index\.html)(?:\?[^:\s)]*)?:(\d+)(?::(\d+))?/);
    return m ? `${m[1]}:${m[2]}${m[3] ? ':' + m[3] : ''}` : file ? wash(file).slice(-40) + `:${line || 0}:${col || 0}` : '?';
  };
  const OURS = /\.js:|index\.html:/;
  function caught(m, at) {
    m = wash(m).slice(0, 200); at = at.slice(0, 80);
    if (!m || /ResizeObserver loop|^Script error\.?$/.test(m) || !OURS.test(at)) return;      // faults of extensions and of the browser itself are not ours
    const L = store.get('bugs', []), B = Array.isArray(L) ? L : [], was = B.find(q => q.m === m && q.at === at && q.v === version());
    if (was) { was.n++; was.d = Date.now(); } else B.push({ m, at, v: version(), n: 1, d: Date.now() });
    store.set('bugs', B.slice(-KEPT)); clearTimeout(caught.timer); caught.timer = setTimeout(post, 5000);
  }
  if (typeof addEventListener === 'function') {
    addEventListener('error', e => { if (e.message) caught(e.message, spot(e.error && e.error.stack, e.filename, e.lineno, e.colno)); });
    addEventListener('unhandledrejection', e => {
      const r = e.reason;
      if (r && r.name !== 'AbortError' && r.name !== 'NotAllowedError') caught(r.message || r, spot(r.stack));
    });
  }

  /* ---------- on its way ---------- */
  let busy = null;
  /** Sends what is waiting. Never disturbs the player: what does not go now goes next time. */
  function post() {
    return busy || (busy = (async () => {
      const O = window.Online, F = O && O.F, u = O && O.user; if (!F || !u) return false; let all = true;
      for (const q of [...store.get('mail', [])]) {
        try {
          await F.setDoc(F.doc(O.db, 'reports', `${u.uid}_${q.of}`), { ...q, by: u.uid, made: F.serverTimestamp() });
          store.set('mail', store.get('mail', []).filter(p => p.of !== q.of));
        } catch (e) { all = false; }
      }
      if (game && game.ui.faults === false) return all;
      const day = new Date().toISOString().slice(0, 10), B = store.get('bugs', []);
      let sent = B.filter(q => q.sent === day).length;
      for (const q of B) {
        if (q.sent || sent >= A_DAY) continue;
        const on = browser(), id = `${q.v}-${mark([q.m, q.at, on].join('\n'))}`.toLowerCase().replace(/[^a-z0-9-]/g, '0');
        try {
          await F.setDoc(F.doc(O.db, 'errors', id), { m: q.m, at: q.at, v: q.v, on, n: F.increment(1), made: F.serverTimestamp() }, { merge: true });
          q.sent = day; sent++;
        } catch (e) { all = false; break; }
      }
      const now = store.get('bugs', []);
      for (const q of now) { const s = B.find(p => p.sent && p.m === q.m && p.at === q.at && p.v === q.v); if (s) q.sent = s.sent; }
      if (now.length) store.set('bugs', now);
      return all;
    })().catch(() => false).finally(() => { busy = null; }));
  }

  /* ---------- "Something does not work" ---------- */
  function text() {
    const g = game, B = store.get('bugs', []), W = window;
    return [
      `Catspaw ${version()}`, browser(),
      `${W.innerWidth} x ${W.innerHeight} @${Math.round((W.devicePixelRatio || 1) * 10) / 10}${g ? `, graphics ${g.ui.gfx}` : ''}`,
      ...(Array.isArray(B) ? B : []).slice(-3).map(q => `${q.m} (${q.at}${q.n > 1 ? `, ${q.n}x` : ''})`)
    ].join('\n');
  }
  function open() {
    $('trtext').value = text(); $('trcopy').textContent = tr`Copy`; $('trouble').hidden = false;
    $('trgo').href = `${ISSUES}?body=${encodeURIComponent(`${tr`What happened, and what did you do just before?`}\n\n\n\n---\n${text()}`)}`;
    $('trclose').focus({ preventScroll: true });
  }
  const close = () => { $('trouble').hidden = true; };

  window.Report = {
    WHAT, hidden, send, post, text, open, close, wash, caught, version, mark,
    boot(g) {
      game = g;
      $('a-fault').addEventListener('change', e => { g.ui.faults = e.target.checked; g.save(); });
      $('trouble1').onclick = open; $('trclose').onclick = close;
      $('trcopy').onclick = async () => {
        try { await navigator.clipboard.writeText($('trtext').value); $('trcopy').textContent = tr`Copied`; } catch (e) { $('trtext').select(); }
      };
    },
    show(u) { $('a-fault').checked = u.faults !== false; }
  };
})();
