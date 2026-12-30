/* Accounts, the shared register of players and saving to the account, on Firebase. The library is only fetched when it is needed.
   players/{uid} is what others see; saves/{uid} is the full progress, readable by its owner alone. */
(function () {
  'use strict';
  const CDN = 'https://www.gstatic.com/firebasejs/13.5.1/', MARK = 'catspaw-account', MOST = 300, FRESH = 5 * 60e3, BEST = 50, NEAR = 3;
  // points for the best place at a regatta, half of them against easy rivals; sailors who count for a club
  const POINTS = [0, 10, 7, 5, 3, 2, 1], COUNTED = 5;
  const store = { get() {
    try { return localStorage.getItem(MARK); } catch (e) { return null; }
  }, set(v) { try { v ? localStorage.setItem(MARK, v) : localStorage.removeItem(MARK); } catch (e) { /* storage is optional */ } } };
  const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {}, sorted = o => Object.fromEntries(Object.keys(o).sort().map(k => [k, o[k]]));
  const tidy = (t, n) => String(t ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n).trim();
  /** One id for "JK Tatran Senec", "jk tatran  senec" and "JK Tatrán Senec". */
  const clubId = t => tidy(t, 40).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const place = L => L.o.indexOf('You') + 1;

  /** Whole numbers above zero under short names: everything else in the box is damaged. */
  const coins = o => Object.fromEntries(Object.entries(obj(o)).filter(([k, n]) => k.length < 40 && Number.isInteger(n) && n > 0 && n < 1e7));
  /** The part of the game that belongs to the player, always written the same way so that two copies can be compared. */
  function pack(g) {
    const { photo, look, ...profile } = obj(g.profile);
    return {
      profile: sorted(profile),
      log: (Array.isArray(g.log) ? g.log : []).filter(L => L && Array.isArray(L.o) && L.o.includes('You')).sort((a, b) => a.d - b.d).slice(-1000),
      stars: sorted(obj(g.stars)), bests: sorted(obj(g.bests)), gain: sorted(coins(g.gain)), have: sorted(coins(g.have)),
      trip: { m: Math.round((+obj(g.trip).m || 0) / 10) * 10, v: +obj(g.trip).v || 0 }, care: window.Care.tidy(g.care),
      cups: window.Season.tidy(g.cups), week: window.Week.tidy(g.week), badges: window.Week.tidyBadges(g.badges)
    };
  }
  /** Two copies of the same player, from two devices: nothing that was sailed is lost, and the newer details win. */
  function merge(a, b) {
    a = pack(a); b = pack(b);
    const newer = (b.profile.at || 0) > (a.profile.at || 0) || (!a.profile.at && !a.profile.name) ? b.profile : a.profile,
      log = new Map([...b.log, ...a.log].map(L => [L.d + L.r, L])), cups = new Map([...b.cups, ...a.cups].map(q => [q.d + q.r, q])),
      stars = { ...b.stars }, bests = { ...b.bests }, gain = { ...b.gain }, have = { ...b.have };
    for (const k in a.stars) stars[k] = Math.max(stars[k] || 0, a.stars[k]); for (const k in a.bests) bests[k] = Math.min(bests[k] || Infinity, a.bests[k]);
    for (const k in a.gain) gain[k] = Math.max(gain[k] || 0, a.gain[k]);
    for (const k in a.have) have[k] = Math.max(have[k] || 0, a.have[k]);      // coins of online races, one total per device, and what was bought (js/shop.js)
    return pack({
      profile: newer, log: [...log.values()], stars, bests, gain, have,
      trip: { m: Math.max(a.trip.m, b.trip.m), v: Math.max(a.trip.v, b.trip.v) }, care: window.Care.merge(a.care, b.care),
      cups: [...cups.values()], week: window.Week.merge(a.week, b.week), badges: window.Week.mergeBadges(a.badges, b.badges)
    });
  }
  /** The best place at each regatta counts, for so many regattas: the published rules let through 210 points. The club race does not: everyone picks their own wind there. */
  const COUNT = 21;
  function points(log) {
    const best = {};
    for (const L of log)
      if (!L.q && L.r !== 'club' && window.RACES.some(R => R.id === L.r))
        best[L.r] = Math.max(best[L.r] || 0, Math.floor((POINTS[place(L)] || 0) / (L.l === 0 ? 2 : 1)));
    return Object.values(best).sort((a, b) => b - a).slice(0, COUNT).reduce((s, n) => s + n, 0);
  }
  /* 3 stars for each level. Published rules may be older than the newest levels and refuse more than 87 or 54, see write() */
  const STARS = 150, OLD = [87, 54];
  /* The same goes for the regattas: rules from the time of 13 of them refuse more than 120 points and 60 best times. tight: keep to that. */
  const POINTS0 = 120, BESTS0 = 60;
  /* The published rules let through 66 best times. The race of the week travels with them, under a name of its own (js/week.js); this week's and the last. Then the times in the player's own class, and the others as far as there is room. */
  const BESTS = 66;
  function times(s, most) {
    const W = window.Week, n = W.now(), now = [n, n - 1].filter(k => s.week[k] && s.week[k].t).map(k => [W.key(k), s.week[k].t]);
    const rig = s.profile.rig || '7', own = ([k]) => (k.split('/')[1] || '7') === rig ? 0 : 1;
    return Object.fromEntries([...now, ...Object.entries(s.bests).sort((a, b) => own(a) - own(b)).slice(0, most - now.length)]);
  }
  /** Everybody who has sailed the race of week n, fastest first. */
  const weekly = (rows, n) => rows.filter(r => r.bests[window.Week.key(n)] > 60).map(r => ({ ...r, t: r.bests[window.Week.key(n)] })).sort((a, b) => a.t - b.t || a.name.localeCompare(b.name)).map((r, i) => ({ ...r, rank: i + 1 }));
  /** mute: the words of this player are not shown to others, see firestore.rules, `blocked`. */
  function card(g, most = STARS, tight, mute) {
    const s = pack(g), p = s.profile, G = s.log, n = k => G.filter(L => place(L) === k).length,
      free = (t, n) => mute ? '' : window.Words.clean(tidy(t, n)), club = clubId(p.club) ? free(p.club, 40) : '';
    return { name: free(p.name, 40) || 'Unnamed sailor', nat: String(p.nat || '').replace(/[^A-Z]/g, '').slice(0, 3), num: String(p.num || '').replace(/\D/g, '').slice(0, 6), club, clubId: clubId(club), motto: free(p.motto, 120), rig: ['4', '6', '7'].includes(p.rig) ? p.rig : '6',
      races: G.length, wins: n(1), seconds: n(2), thirds: n(3), points: tight ? Math.min(POINTS0, points(G)) : points(G), stars: Math.min(most, window.LEVELS.reduce((t, L) => t + (s.stars[L.id] || 0), 0)), bests: times(s, tight ? BESTS0 : BESTS), last: G.slice(-5).reverse().map(L => ({ r: L.r, c: L.c || '7', d: L.d, t: L.t, k: L.k, p: place(L) })) };
  }
  /** Other people's data: only the types expected here come through. */
  function read(uid, d) {
    const raw = { name: tidy(d.name, 40), club: tidy(d.club, 40), motto: tidy(d.motto, 120) }, hid = !!window.Report?.hidden({ uid, ...raw }),
      free = (t, n) => hid ? '' : window.Words.clean(tidy(t, n));
    const int = v => Math.max(0, Math.floor(+v) || 0), c = free(d.club, 40);
    return { uid, name: (n => n && n !== 'Unnamed sailor' ? n : tr`Unnamed sailor`)(free(d.name, 40)), nat: tidy(d.nat, 3), num: tidy(d.num, 6), club: c, clubId: clubId(c), motto: free(d.motto, 120), raw, hid, rig: ['4', '6', '7'].includes(d.rig) ? d.rig : '6', races: int(d.races), wins: int(d.wins), seconds: int(d.seconds), thirds: int(d.thirds), points: int(d.points), stars: int(d.stars),
      bests: Object.fromEntries(Object.entries(obj(d.bests)).filter(([, t]) => +t > 0).map(([k, t]) => [k, +t])), last: (Array.isArray(d.last) ? d.last : []).slice(0, 5).map(obj).filter(L => window.RACES.some(R => R.id === L.r)).map(L => ({
        r: L.r, c: ['4', '6', '7'].includes(L.c) ? L.c : '7', d: int(L.d), t: int(L.t), k: int(L.k), p: Math.min(10, Math.max(1, int(L.p)))
      })) };
  }
  const rank = rows => [...rows].sort((a, b) => b.points - a.points || b.wins - a.wins || a.races - b.races || a.name.localeCompare(b.name)).map((r, i) => ({ ...r, rank: i + 1 }));
  /** Clubs by the points of their best five sailors. */
  function clubs(rows) {
    const by = new Map(); for (const r of rank(rows)) if (r.clubId) by.has(r.clubId) ? by.get(r.clubId).push(r) : by.set(r.clubId, [r]);
    return [...by].map(([id, members]) => ({
      id, name: members[0].club, members, points: members.slice(0, COUNTED).reduce((s, r) => s + r.points, 0),
      wins: members.reduce((s, r) => s + r.wins, 0)
    }))
      .sort((a, b) => b.points - a.points || b.wins - a.wins || b.members.length - a.members.length || a.name.localeCompare(b.name)).map((c, i) => ({ ...c, rank: i + 1 }));
  }

  const SAY = {
    'auth/invalid-credential': tr`Wrong email or password.`, 'auth/wrong-password': tr`Wrong email or password.`,
    'auth/user-not-found': tr`Wrong email or password.`, 'auth/invalid-email': tr`That is not a valid email address.`,
    'auth/missing-password': tr`Type your password.`,
    'auth/email-already-in-use': tr`There is already an account with this email. Log in instead.`,
    'auth/weak-password': tr`Use a password of at least 8 characters.`,
    'auth/password-does-not-meet-requirements': tr`That password is too simple. Use a longer one.`,
    'auth/too-many-requests': tr`Too many tries. Wait a few minutes and try again.`,
    'auth/network-request-failed': tr`No connection. Check the internet and try again.`,
    'auth/operation-not-allowed': tr`Email accounts are not switched on in the Firebase project yet.`,
    gone: tr`This account was deleted from another device. Your results are still in this browser.`,
    'auth/user-disabled': tr`This account has been closed.`,
    'permission-denied': tr`The register refused this. Log out, log in and try again.`,
    'resource-exhausted': tr`The register is busy today. Try again tomorrow.`
  };
  const Online = window.Online = {
    user: null, state: '', at: 0, sets: {}, trouble: '',
    get on() { return !!(window.FIREBASE && window.FIREBASE.apiKey); },
    get known() { return !!store.get(); },                          // somebody has an account in this browser
    say: e => SAY[e && e.code] || SAY[String(e && e.code).replace('firestore/', '')] || tr`Something went wrong. Check the connection and try again.`,
    changed() { const C = window.Clubhouse; if (C) C.refresh(); },
    /** On page load: only someone who has an account here needs the library. */
    boot(game) { this.game = game; if (this.on && store.get()) this.load().catch(() => {}); },
    load() {
      return this.loading || (this.loading = (async () => {
        const cfg = window.FIREBASE, [A, U, F] = await Promise.all(['app', 'auth', 'firestore-lite'].map(n => import(`${CDN}firebase-${n}.js`))),
          app = A.initializeApp(cfg);
        if (cfg.appCheck) await this.check(app, cfg.appCheck).catch(() => {});
        this.U = U; this.F = F;
        this.auth = U.initializeAuth(app, { persistence: [U.indexedDBLocalPersistence, U.browserLocalPersistence] });
        this.db = F.getFirestore(app);
        if (cfg.emulator) {
          U.connectAuthEmulator(this.auth, 'http://127.0.0.1:9099', { disableWarnings: true });
          F.connectFirestoreEmulator(this.db, '127.0.0.1', 8080);
        }
        await this.auth.authStateReady(); if (this.auth.currentUser) await this.enter(this.auth.currentUser).catch(() => {}); this.changed();
      })().catch(e => { this.loading = null; throw e; }));
    },
    /** App Check: Google's word that the request comes from this page and not from a program. It has to be set up in the console first, see README. */
    async check(app, key) {
      const C = await import(`${CDN}firebase-app-check.js`);
      C.initializeAppCheck(app, { provider: new C.ReCaptchaEnterpriseProvider(key), isTokenAutoRefreshEnabled: true });
    },
    /** Has the player opened the link in the email? Without it a forgotten password cannot be helped, and nothing else depends on it. */
    get sure() { return !this.user || !!this.user.emailVerified || !this.user.email; },
    async confirm() { this.auth.languageCode = window.LANG?.now || 'en'; await this.U.sendEmailVerification(this.user); },
    async recheck() {
      const u = this.user;
      if (!u || this.sure || Date.now() - (this.asked || 0) < 8000) return;
      this.asked = Date.now(); await u.reload();
      if (u.emailVerified) this.changed();
    },
    /** Signed in: bring this browser and the account together. Progress left here by a different account is not mixed in. */
    async enter(u) {
      const was = store.get(); this.user = u; this.last = ''; this.sets = {}; this.fresh = !!was && was !== u.uid;
      await this.sync(); store.set(u.uid); window.Report?.post();
    },
    async login(email, password) {
      await this.load(); await this.enter((await this.U.signInWithEmailAndPassword(this.auth, email, password)).user);
      this.changed();
    },
    async join(name, email, password) {
      await this.load(); const { user } = await this.U.createUserWithEmailAndPassword(this.auth, email, password); const g = this.game, was = store.get();
      if (was) { store.set(null); g.adopt(pack({})); }
      g.profile.name = tidy(name, 40); g.profile.at = Date.now(); await this.enter(user); this.changed();
      this.confirm().catch(() => {});
    },
    async forgot(email) { await this.load(); this.auth.languageCode = window.LANG?.now || 'en'; await this.U.sendPasswordResetEmail(this.auth, email); },
    /** Saves first, then clears this browser, so that the next person here starts clean. */
    async logout() {
      await this.sync(); this.user = null; this.mute = false; await this.U.signOut(this.auth); store.set(null);
      this.sets = {}; this.state = ''; this.game.adopt(pack({})); this.changed();
    },
    async remove(password) {
      const { U, F } = this, u = this.user;
      await U.reauthenticateWithCredential(u, U.EmailAuthProvider.credential(u.email, password));
      clearTimeout(this.timer); await this.busy; this.user = null;
      try {
        const b = F.writeBatch(this.db); b.delete(F.doc(this.db, 'players', u.uid)); b.delete(F.doc(this.db, 'saves', u.uid));
        await b.commit(); await U.deleteUser(u);
      } catch (e) { this.user = u; throw e; }
      store.set(null); this.sets = {}; this.state = ''; this.changed();
    },
    /** Called on every save of the game; writes a few seconds later, and only if something about the player changed. */
    dirty() { if (!this.user || this.fresh) return; clearTimeout(this.timer); this.timer = setTimeout(() => this.sync().catch(() => {}), 4000); },
    sync() { return this.busy = (this.busy || Promise.resolve()).catch(() => {}).then(() => this.write()); },
    async write() {
      const { F, db, game, user, fresh } = this; if (!user) return; if (!fresh && JSON.stringify(pack(game)) === this.last) return; this.state = 'saving';
      try {
        const all = await F.runTransaction(db, async t => {
          const ref = F.doc(db, 'saves', user.uid), was = await t.get(ref); let cloud = {};
          if (was.exists()) try { cloud = JSON.parse(was.data().data); } catch (e) { /* unreadable: this copy replaces it */ }
          if (!was.exists() && store.get() === user.uid) throw { code: 'gone' };   // deleted from another device: do not bring it back
          const m = fresh ? pack(cloud) : merge(game, cloud);
          t.set(ref, { data: JSON.stringify(m), updated: F.serverTimestamp() });
          t.set(F.doc(db, 'players', user.uid), { ...card(m, this.most, this.tight, this.mute), updated: F.serverTimestamp() });
          return m;
        });
        if (this.user !== user) return;
        const now = fresh ? all : merge(game, all); this.fresh = false; this.last = JSON.stringify(all);
        if (fresh || JSON.stringify(now) !== JSON.stringify(pack(game))) game.adopt(now);
        this.state = 'saved'; this.at = Date.now(); this.trouble = '';
      } catch (e) {
        if (e && e.code === 'permission-denied' && !this.mute && this.user === user
          && await F.getDoc(F.doc(db, 'blocked', user.uid)).then(s => s.exists(), () => false)) {
          this.mute = true;
          return this.write();
        }
        const now0 = card(game, this.most);
        if (e && e.code === 'permission-denied' && !this.tight && this.user === user && (now0.points > POINTS0 || Object.keys(now0.bests).length > BESTS0)) {
          this.tight = true;
          return this.write();
        }
        const less = OLD.find(n => n < (this.most || STARS) && n < card(game, this.most).stars);
        if (e && e.code === 'permission-denied' && less && this.user === user) { this.most = less; return this.write(); }
        if (e && e.code === 'gone' && this.user === user) {
          this.user = null; this.state = ''; this.sets = {}; store.set(null);
          this.U.signOut(this.auth).catch(() => {});
          this.changed();
        }
        this.state = 'error'; this.trouble = this.say(e); throw e; }
    },
    /** Reads a part of the register, not more than what is shown, and at most every five minutes. what: 'top' the best fifty and the sailors next to this one, 'clubs' the best three hundred,
     *  'week:n' the fastest of one race of the week, 'uid:…' one sailor. */
    async list(what = 'top', force) {
      if (!force && this.fresh_(what)) return this.table(what);
      const { F } = this, P = F.collection(this.db, 'players'), [kind, id] = what.split(':'), S = { at: Date.now(), rows: [], near: [] };
      const some = async (...q) => (await F.getDocs(F.query(P, ...q))).docs.map(d => read(d.id, d.data())), by = (k, way) => F.orderBy(k, way);
      // counted by the server; the rules ask for a limit
      const above = async n => (await F.getCount(F.query(P, F.where('points', '>', n), F.limit(MOST)))).data().count;
      if (kind === 'top') {
        const n = this.me().points; [S.rows, S.all, S.ahead] = await Promise.all([some(by('points', 'desc'), F.limit(BEST)), above(-1), above(n)]);
        if (S.ahead >= BEST) {
          const [up, down] = await Promise.all([
            some(F.where('points', '>', n), by('points', 'asc'), F.limit(NEAR)),
            some(F.where('points', '<=', n), by('points', 'desc'), F.limit(NEAR + 1))
          ]);
          S.near = [up.reverse(), down];
        }
      } else if (kind === 'clubs') S.rows = await some(by('points', 'desc'), F.limit(MOST));
      else if (kind === 'week') {
        const k = new F.FieldPath('bests', window.Week.key(+id));
        S.rows = await some(F.where(k, '>', 60), F.orderBy(k, 'asc'), F.limit(BEST));
      }
      else if (kind === 'uid') { const r = id === this.user.uid ? this.me() : await this.player(id); if (r) { S.rows = [r]; S.ahead = await above(r.points); } }
      this.sets[what] = S; return this.table(what);
    },
    fresh_(what) { const S = this.sets[what]; return !!S && Date.now() - S.at < FRESH; },
    /** This player as others see them, up to date. */
    me() { return read(this.user.uid, card(this.game, STARS, false, this.mute)); },
    /** What list() has read, with places; null if it has not. After the best fifty come the sailors next to this one: the first of them has `gap`. */
    table(what = 'top') {
      const S = this.sets[what];
      if (!S || !this.user) return null;
      const me = this.me(), not = r => r.uid !== me.uid, [kind, id] = what.split(':'), exact = r => S.ahead < MOST ? r : 0;
      if (kind === 'uid') return id === me.uid ? [{ ...me, rank: exact(S.ahead + 1) }] : S.rows.map(r => ({ ...r, rank: exact(S.ahead + 1) }));
      if (kind === 'week') return weekly([...S.rows.filter(not), me], +id);
      const all = rank([...S.rows.filter(not), me]); if (kind === 'clubs') return all; all.total = Math.max(S.all, all.length); if (!S.near.length) return all;
      const best = rank(S.rows.filter(not)), seen = new Set(best.map(r => r.uid)), up = S.near[0].filter(r => not(r) && !seen.has(r.uid)),
        down = S.near[1].filter(r => not(r) && !seen.has(r.uid)).slice(0, NEAR), from = S.ahead + 1 - up.length;
      const near = [...up, me, ...down].map((r, i) => ({ ...r, rank: exact(from + i), gap: !i && from > best.length + 1 })), out = [...best, ...near];
      out.total = Math.max(S.all, S.ahead + 1);
      return out;
    },
    /** A sailor who stands on one of the lists that were read. */
    find(uid) { for (const S of Object.values(this.sets)) for (const r of [...S.rows, ...S.near.flat()]) if (r.uid === uid) return r; return null; },
    /** Somebody whose words were reported is shown without them from now on. */
    unname(uid) {
      for (const S of Object.values(this.sets)) {
        const f = q => q.uid === uid ? read(q.uid, { ...q, ...q.raw }) : q; S.rows = S.rows.map(f);
        S.near = S.near.map(a => a.map(f));
      }
    },
    async player(uid) { const s = await this.F.getDoc(this.F.doc(this.db, 'players', uid)); return s.exists() ? read(uid, s.data()) : null; },
    pack, merge, card, read, rank, weekly, clubs, clubId, points, tidy, COUNTED, COUNT, MOST, BEST
  };
  if (typeof document !== 'undefined' && document.addEventListener)
    document.addEventListener('visibilitychange', () => { if (document.hidden && Online.user) Online.sync().catch(() => {}); });
})();
