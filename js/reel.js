/* The last races, kept in this browser to be watched again, and a picture of a result to send to somebody.
 * A race is a Track of js/replay.js: twice a second twelve numbers for every boat. Written as differences in two bytes each and zipped, seven boats need about 50 KB. */
(function () {
  'use strict';
  const MOST = 10, NAME = 'catspaw-races', clamp = (v, a, b) => Math.min(b, Math.max(a, v)), $ = id => document.getElementById(id);
  /* x, z, heading, leg and what is going on in one number, wind speed, dirty air and whose, speed, angle to the wind; and by how much each is multiplied */
  const BY = [25, 25, 1e4, 1, 1e3, 1e3, 1, 1e3, 1e4], N = BY.length, clip = v => clamp(Math.round(v), -32768, 32767);

  /** A finished race as something that can be stored: a head that can be read at once, and the numbers. more: place, time and so on, for the list. */
  function pack(T, colours, more) {
    const n = T.t.length, B = T.boats.length, a = new Int16Array(n * 4 + n * N * B); let o = 0;
    const put = f => {
      let was = 0;
      for (let k = 0; k < n; k++) { const v = f(k); a[o++] = v - was; was = v; }
    };      // differences, which wrap round and come back right
    const time = k => Math.round(T.t[k] * 1000), turn = k => Math.round(T.shift[k] * 1e5); put(k => time(k) & 0xffff);
    put(k => time(k) >> 16); put(k => turn(k) & 0xffff); put(k => turn(k) >> 16);
    for (const q of T.boats) {
      const F = q.f,
        row = [
          k => F[k][0], k => F[k][1], k => Math.atan2(Math.sin(F[k][2]), Math.cos(F[k][2])),
          k => F[k][3] + 32 * F[k][4] + 64 * F[k][5] + 128 * F[k][6], k => F[k][7], k => F[k][8], k => F[k][9], k => F[k][10],
          k => F[k][11]
        ];
      row.forEach((f, c) => put(k => clip(f(k) * BY[c])));
    }
    const C = T.C, only = ({ k, id, c, a, b, small }) => ({ k, id, c, a, b, small });
    return {
      head: {
        v: 1, n, r: C.id, kn: T.kn, mean: T.wind.mean, from: T.from, plan: T.plan ? { ...T.plan } : null, c: T.rig.id,
        course: { legs: C.legs.map(only), floats: C.floats, boat: C.boat, pin: C.pin, own: C.own, start: { c: C.start.c } },
        boats: T.boats.map((q, i) => ({
          name: i ? q.name : 'You', at: q.at, start: q.start, done: q.done, dnf: q.dnf, dsq: q.dsq, gone: q.gone, leg: q.leg,
          col: colours[i]
        })),
        ...more
      },
      bytes: new Uint8Array(a.buffer)
    };
  }
  /** Back to what js/replay.js shows. Null if it is not whole. */
  function unpack(H, bytes) {
    const P = window.Phys, B = H?.boats?.length;
    if (!H || H.v !== 1 || !B || bytes.length !== 2 * H.n * (4 + N * B) || !P.RIGS[H.c]) return null;
    const n = H.n, a = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length >> 1); let o = 0;
    const get = () => { const out = new Int16Array(n); let was = 0; for (let k = 0; k < n; k++) { was += a[o++]; out[k] = was; } return out; };
    const [t0, t1, s0, s1] = [get(), get(), get(), get()],
      both = (l, h, by) => Array.from({ length: n }, (_, k) => (h[k] * 65536 + (l[k] & 0xffff)) / by),
      wind = Object.assign(Object.create(P.Wind.prototype), { mean: H.mean, from: H.from, plan: H.plan });
    const T = Object.assign(Object.create(window.Track.prototype), {
      C: { ...H.course, id: H.r, race: (window.COURSES[H.r] || { race: { name: H.r } }).race }, wind, kn: H.kn, plan: H.plan, from: H.from,
      t: both(t0, t1, 1000), shift: both(s0, s1, 1e5), over: true, rig: P.RIGS[H.c], ver: 0
    });
    T.boats = H.boats.map(q => {
      const c = BY.map(get), f = Array.from({ length: n }, (_, k) => {
        const s = c[3][k];
        return [
          c[0][k] / 25, c[1][k] / 25, c[2][k] / 1e4, s & 31, s >> 5 & 1, s >> 6 & 1, s >> 7 & 3, c[4][k] / 1e3, c[5][k] / 1e3, c[6][k],
          c[7][k] / 1e3, c[8][k] / 1e4
        ];
      });
      return { ...q, at: q.at.map(v => v ?? undefined), f };
    });
    return T;
  }
  const through = async (bytes, S) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(S)).arrayBuffer());

  /* ---------- the browser's database ---------- */
  let door = null;
  const open = () => door ||= new Promise((ok, no) => {
    if (!window.indexedDB) return no(new Error('no database'));
    const q = indexedDB.open(NAME, 1); q.onupgradeneeded = () => q.result.createObjectStore('races', { keyPath: 'd' });
    q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); q.onblocked = () => no(new Error('blocked'));
  });
  const work = async (mode, f) => {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction('races', mode), r = f(t.objectStore('races')); t.oncomplete = () => ok(r?.result);
      t.onerror = t.onabort = () => no(t.error);
    });
  };

  const Reel = window.Reel = {
    pack, unpack, MOST, game: null, heads: null,
    /** What is there, the newest first; only the heads. */
    async list() {
      try {
        const all = await work('readonly', s => s.getAll());
        this.heads = all.filter(q => q.head?.v === 1).sort((a, b) => b.d - a.d).map(q => ({ ...q.head, d: q.d }));
      } catch (e) { this.heads = []; }
      return this.heads;
    },
    /** Called while the race runs on: keeps it soon after the player is in, and once more with the last boats. */
    mind(game) {
      const R = game.race, T = R.rec, now = !R.done || !T ? 0 : T.over ? 2 : R.t > R.done + 3 ? 1 : 0;
      if (now > (R.reel || 0)) { R.reel = now; this.keep(game); }
    },
    /** The oldest one goes when there are too many. */
    keep(game) {
      const R = game.race, T = R?.rec;
      if (!R || !R.done || !T || T.t.length < 40 || !window.indexedDB || R.kept === T.t.length) return;
      R.kept = T.t.length; R.day ||= Date.now();
      const d = R.day, colours = this.colours(game), more = { ...this.score(R), net: R.net ? 1 : 0 };
      const job = async () => {
        const { head, bytes } = pack(T, colours, more), zip = typeof CompressionStream === 'function',
          bin = zip ? await through(bytes, new CompressionStream('gzip')) : bytes;
        await work('readwrite', s => {
          s.put({ d, head, zip, bin }); const q = s.getAllKeys();
          q.onsuccess = () => q.result.sort((a, b) => b - a).slice(MOST).forEach(k => s.delete(k));
        });
      }, soon = window.requestIdleCallback || (f => setTimeout(f, 60)); return new Promise(ok => soon(() => job().then(() => ok(true), e => {
        console.warn('replay not kept:', e); ok(false);
      })));
    },
    /** Time, place and number of boats. q: 1 disqualified, 2 did not finish. */
    score: R => ({ t: R.done, q: R.dsq ? 1 : R.dnf ? 2 : 0, p: R.dsq || R.dnf ? 0 : R.order.indexOf('You') + 1, b: R.rec.boats.length }),
    colours: game => ['#c93a16', ...game.rivals.map((r, i) => game.pool[i][2])],
    async load(d) {
      const q = await work('readonly', s => s.get(d));
      return q ? unpack(q.head, new Uint8Array(q.zip ? await through(q.bin, new DecompressionStream('gzip')) : q.bin)) : null;
    },
    async watch(d) {
      let T = null;
      try { T = await this.load(d); } catch (e) { console.warn('replay:', e); }
      if (!T) return false;
      const L = T.boats.map((q, i) => ({ q, i })), by = q => q.dsq || q.dnf || !q.done ? 1e9 : q.done;
      L.sort((a, b) => by(a.q) - by(b.q)); const h = this.heads?.find(q => q.d === d);
      window.Replay.open(T, T.boats.map(q => q.col), tr`Replay: ${T.C.race.name}`, L.map(q => q.q.name), h ? this.facts(h) : null); return true;
    },
    async drop(d) { await work('readwrite', s => s.delete(d)).catch(() => {}); return this.list(); },
    async clear() { await work('readwrite', s => s.clear()).catch(() => {}); this.heads = []; },
    /** What stands on the picture: H is a head from the list. */
    facts(H) { return { name: (window.COURSES[H.r]?.race || { name: H.r }).name, t: H.t, q: H.q, p: H.p, b: H.b, c: H.c, kn: H.kn }; },

    /* ---------- the picture ---------- */
    /** 1200 x 630, the size that messengers show whole. Nobody's name is on it. */
    draw(T, colours, F) {
      const c = document.createElement('canvas'); c.width = 1200; c.height = 630;
      const g = c.getContext('2d'), W = 420, INK = '#102d38', HEAD = '"Barlow Semi Condensed", "Arial Narrow", sans-serif',
        BODY = 'Barlow, "Segoe UI", sans-serif';
      g.save(); g.translate(W, 0); g.beginPath(); g.rect(0, 0, 1200 - W, 630); g.clip(); window.Replay.picture(T, colours, g, 1200 - W, 630); g.restore();
      g.fillStyle = '#0b4a58'; g.fillRect(0, 0, W, 630); g.save(); g.translate(40, 36); g.scale(.62, .62);
      g.fillStyle = '#ff6a3c'; g.strokeStyle = '#ff6a3c'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath();
      g.arc(92, 17, 12, 0, 7); g.fill();
      for (const d of ['M6 36c9-8 18-8 27 0s18 8 27 0 18-8 27 0 18 8 27 0', 'M18 54c8-7 16-7 24 0s16 7 24 0 16-7 24 0', 'M32 71c7-6 14-6 21 0s14 6 21 0'])
        g.stroke(new Path2D(d));
      g.restore();
      const fit = (t, size, font, most) => { do { g.font = `700 ${size}px ${font}`; size -= 2; } while (g.measureText(t).width > most && size > 16); };
      g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.font = `700 44px ${HEAD}`; g.fillText('Catspaw', 128, 78);
      const big = F.q === 1 ? tr`Disqualified` : F.q ? tr`Did not finish` : tr`${window.Season.nth(F.p)} of ${F.b}#place`;
      fit(big, 96, HEAD, W - 76); g.fillText(big, 38, 238);
      g.font = `600 34px ${BODY}`; const words = F.name.split(' '), rows = [''];
      for (const w of words) {
        const t = (rows[rows.length - 1] + ' ' + w).trim();
        if (g.measureText(t).width > W - 76 && rows[rows.length - 1]) rows.push(w); else rows[rows.length - 1] = t;
      }
      rows.slice(0, 3).forEach((t, i) => g.fillText(t, 40, 304 + i * 42));
      const y = 304 + Math.min(3, rows.length) * 42;
      if (!F.q) { g.font = `700 60px ${HEAD}`; g.fillText(`${Math.floor(F.t / 60)}:${String(Math.floor(F.t % 60)).padStart(2, '0')}`, 38, y + 48); }
      g.globalAlpha = .86; g.font = `500 27px ${BODY}`;
      g.fillText(`ILCA ${F.c}, ${tr`${Math.round(F.kn)} kn`}`, 40, y + (F.q ? 10 : 96)); g.font = `500 24px ${BODY}`;
      g.fillText((location.host + location.pathname).replace(/index\.html$|\/$/g, ''), 40, 590); g.globalAlpha = 1;
      return c;
    },
    /** Shows the picture with the ways to send or keep it. */
    async share(T, colours, F) {
      await document.fonts?.ready;
      const c = this.draw(T, colours, F), blob = await new Promise(f => c.toBlob(f, 'image/png'));
      if (!blob) return;
      const file = new File([blob], `catspaw-${T.C.id}.png`, { type: 'image/png' }), data = { files: [file] }, url = URL.createObjectURL(blob),
        box = $('share'), back = document.activeElement;
      $('sharepic').src = url;
      $('sharepic').alt = [F.name, F.q ? '' : `${Math.floor(F.t / 60)}:${String(Math.floor(F.t % 60)).padStart(2, '0')}`].filter(Boolean).join(', ');
      $('sharego').hidden = !navigator.canShare?.(data); $('sharesave').href = url; $('sharesave').download = file.name;
      box.hidden = false; ($('sharego').hidden ? $('sharesave') : $('sharego')).focus({ preventScroll: true });
      const shut = () => {
        box.hidden = true; URL.revokeObjectURL(url); removeEventListener('keydown', key, true);
        if (back?.isConnected) back.focus({ preventScroll: true });
      }, key = e => { if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); shut(); } };
      addEventListener('keydown', key, true); $('shareno').onclick = shut;
      $('sharego').onclick = async () => { try { await navigator.share(data); shut(); } catch (e) { /* changed their mind */ } };
    },
    /** From the result of a race. */
    now(game) {
      const R = game.race;
      if (R?.rec) this.share(R.rec, this.colours(game), { name: R.C.race.name, ...this.score(R), c: R.rec.rig.id, kn: R.rec.kn });
    }
  };
})();
