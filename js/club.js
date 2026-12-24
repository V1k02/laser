/* The profile: the player's page on a sailing association website that has not been redesigned since 2003.
   The player's own pages come from this browser: races sailed, best times and training stars. Players and clubs come from the shared register (online.js). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const time = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, day = d => { d = new Date(d); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; };
  const PAGES = [['card', "Sailor's card"], ['results', 'Results'], ['ranking', 'Me and my rivals'], ['records', 'Best times'], ['training', 'Training record'], ['players', 'Players'], ['clubs', 'Clubs'], ['edit', 'Edit my details'], ['account', 'Log in']];
  const SUB = { player: 'players', club: 'clubs' };                 // pages without a menu entry of their own, and the one they belong to
  const CLUBS = ['Jachtársky klub Tatran', 'Yacht Club Sĺňava Piešťany', 'Yachtclub Slávia STU'];   // offered while typing
  const LOGO = '<svg viewBox="0 0 120 84" aria-hidden="true"><circle cx="92" cy="17" r="12"/><path d="M6 36c9-8 18-8 27 0s18 8 27 0 18-8 27 0 18 8 27 0M18 54c8-7 16-7 24 0s16 7 24 0 16-7 24 0M32 71c7-6 14-6 21 0s14 6 21 0"/></svg>';
  const FIELDS = [['name', 'Name', 40], ['club', 'Club', 40], ['nat', 'Country letters', 6], ['num', 'Sail number', 12], ['motto', 'About me', 120]];
  const RIG = { 7: '7.06 m² sail. The fastest, and hard work above 15 knots.', 6: '5.76 m² sail. Good in most winds.', 4: '4.70 m² sail. The easiest in strong wind, slow in light wind.' };
  const O = window.Online;
  let game, page, arg, form = 'login';
  const place = L => L.o.indexOf('You') + 1, raceOf = id => window.RACES.find(R => R.id === id), nth = n => ['1st', '2nd', '3rd', '4th'][n - 1], name = () => game.profile.name || 'Unnamed sailor', starsOf = () => window.LEVELS.reduce((s, L) => s + (game.stars[L.id] || 0), 0);
  /** Performance class, as old sailing registers had it. */
  function grade() {
    const G = game.log, wins = G.filter(L => place(L) === 1), venues = new Set(wins.map(L => L.r)).size;
    return venues === window.RACES.length ? 'Master' : wins.length >= 5 ? 'I.' : G.length >= 5 && G.some(L => place(L) < 3) ? 'II.' : G.length ? 'III.' : 'None yet';
  }
  const table = (head, rows, empty) => rows.length ? `<table><thead><tr>${head.map(([t, c]) => `<th${c ? ` class="${c}"` : ''}>${t}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>` : `<p>${empty}</p>`;
  const resultRow = (L, i) => `<tr><td class="n w">${i}.</td><td class="n">${day(L.d)}</td><td>${esc((raceOf(L.r) || { name: L.r }).name)}${L.b ? ' <span class="new">BEST</span>' : ''}</td><td class="n w">${L.c || 7}</td><td class="n w">${L.k} kn</td><td class="n">${nth(place(L))}</td><td class="n">${time(L.t)}</td></tr>`;
  const RESULTS = [['No.', 'n w'], ['Date', 'n'], ['Regatta', ''], ['ILCA', 'n w'], ['Wind', 'n w'], ['Place', 'n'], ['Time', 'n']];
  const VIEW = {
    card() {
      const p = game.profile, G = game.log, c = n => G.filter(L => place(L) === n).length, s = starsOf(), rows = [['Name', esc(name())], ['Boat class', `<select id="rig" aria-label="Boat class">${Object.values(window.Phys.RIGS).reverse().map(R => `<option value="${R.id}"${R === game.me.rig ? ' selected' : ''}>${R.name}${R.id === '4' ? ' (4.7)' : R.id === '6' ? ' (Radial)' : ' (Standard)'}</option>`).join('')}</select><small>${RIG[game.me.rig.id]}</small>`], ['Club', esc(p.club || '-')], ['Sail number', `${esc(p.nat || '')} ${esc(p.num || '218604')}`], ['Performance class', grade()], ['Races sailed', G.length], ['1st / 2nd / 3rd', `${c(1)} / ${c(2)} / ${c(3)}`], ['Training stars', `${s} of ${window.LEVELS.length * 3}`], ['Registered since', G.length ? day(G[0].d) : day(Date.now())]];
      return `<div id="card2"><figure><img id="snap" alt="Your boat" src="${p.photo || ''}"><div>${esc(p.nat || '')} ${esc(p.num || '218604')} on the water</div><button class="old" data-do="photo">New photo</button></figure><table><tbody>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table></div>${p.motto ? `<h4>About me</h4><p>${esc(p.motto)}</p>` : ''}${p.name ? '' : '<p><button class="old" data-page="edit">Fill in my details</button></p>'}<h4>Latest results</h4>${table(RESULTS, G.map((L, i) => resultRow(L, i + 1)).reverse().slice(0, 5), 'No races sailed yet. Finish a race and it is listed here.')}`;
    },
    results() { const G = game.log; return `<p>${G.length ? `${G.length} finished race${G.length > 1 ? 's' : ''}, newest first.` : ''}</p>${table(RESULTS, G.map((L, i) => resultRow(L, i + 1)).reverse(), 'No races sailed yet. Finish a race and it is listed here.')}`; },
    ranking() {
      const G = game.log, num = { Tern: '207311', Dunlin: '199428', Plover: '212087', You: `${game.profile.nat || ''} ${game.profile.num || '218604'}` }, R = ['You', 'Tern', 'Dunlin', 'Plover'].map(n => { const p = G.map(L => L.o.indexOf(n) + 1); return { n, w: p.filter(x => x === 1).length, s: p.reduce((a, b) => a + b, 0) }; }).sort((a, b) => a.s - b.s || b.w - a.w);
      return `<p>Low points: 1 for a win, 2 for second and so on. The fewest points lead.</p>${table([['Rank', 'n'], ['Sail no.', 'n w'], ['Sailor', ''], ['Races', 'n'], ['Wins', 'n'], ['Points', 'n'], ['Average', 'n w']], G.length ? R.map((r, i) => `<tr${r.n === 'You' ? ' class="me"' : ''}><td class="n">${i + 1}.</td><td class="n w">${esc(num[r.n])}</td><td>${r.n === 'You' ? esc(name()) : r.n}</td><td class="n">${G.length}</td><td class="n">${r.w}</td><td class="n">${r.s}</td><td class="n w">${(r.s / G.length).toFixed(2)}</td></tr>`) : [], 'The ranking opens after your first finished race.')}
      <h4>Performance class</h4><table><tbody>${[['III.', 'One finished race'], ['II.', 'Five finished races, at least one in the top two'], ['I.', 'Five wins'], ['Master', 'A win at every regatta']].map(([k, v]) => `<tr${k === grade() ? ' class="me"' : ''}><td>${k}</td><td>${v}</td></tr>`).join('')}</tbody></table>`;
    },
    records() { return table([['Regatta', ''], ['Venue', 'w'], ['Sailed', 'n w'], ['Best place', 'n w'], ['ILCA 4', 'n'], ['ILCA 6', 'n'], ['ILCA 7', 'n']], window.RACES.map(R => { const G = game.log.filter(L => L.r === R.id), b = k => { const t = game.bests[game.bestKey(R.id, k)]; return `<td class="n">${t ? time(t) : '-'}</td>`; }; return `<tr><td>${esc(R.name)}</td><td class="w">${esc(R.place)}</td><td class="n w">${G.length ? G.length + '×' : '-'}</td><td class="n w">${G.length ? nth(Math.min(...G.map(place))) : '-'}</td>${b('4')}${b('6')}${b('7')}</tr>`; }), ''); },
    training() { return `<p>${starsOf()} of ${window.LEVELS.length * 3} stars.</p>${table([['No.', 'n'], ['Exercise', ''], ['Course', 'w'], ['Stars', '']], window.LEVELS.map(L => { const n = game.stars[L.id] || 0; return `<tr><td class="n">${L.n}.</td><td>${esc(L.name)}</td><td class="w">${esc(L.group)}</td><td class="meds" aria-label="${n} of 3 stars">${n ? '★'.repeat(n) : '-'}</td></tr>`; }), '')}`; },
    edit() {
      const known = [...new Set([...CLUBS, ...(O.table() ? O.clubs(O.table()).map(c => c.name) : [])])];
      return `<form id="sform" autocomplete="off"><table><tbody>${FIELDS.map(([k, n, m]) => `<tr><th><label for="f-${k}">${n}</label></th><td><input id="f-${k}" maxlength="${m}" value="${esc(game.profile[k] || '')}"${k === 'num' ? ' inputmode="numeric" placeholder="218604"' : k === 'nat' ? ' placeholder="SVK" autocapitalize="characters"' : k === 'club' ? ' list="known"' : ''}></td></tr>`).join('')}</tbody></table><datalist id="known">${known.map(c => `<option value="${esc(c)}">`).join('')}</datalist><button class="old" type="submit">Save</button><button class="old" type="button" data-page="card">Cancel</button></form><p>Country letters and sail number appear on your sail. ${O.user ? 'Everything on this page is shown to other players who are logged in.' : 'Your details stay in this browser unless you create an account.'}</p>`;
    },
    players() {
      return online(rows => `<p>${rows.length} registered sailor${rows.length > 1 ? 's' : ''}. ${SCORING}</p>${table([['Rank', 'n'], ['Sail no.', 'n w'], ['Sailor', ''], ['Club', ''], ['ILCA', 'n w'], ['Races', 'n w'], ['Wins', 'n w'], ['Points', 'n']], rows.map(p => `<tr${mine(p)}><td class="n">${p.rank}.</td><td class="n w">${sail(p)}</td><td>${sailor(p)}</td><td>${p.clubId ? club(p) : '-'}</td><td class="n w">${p.rig}</td><td class="n w">${p.races}</td><td class="n w">${p.wins}</td><td class="n">${p.points}</td></tr>`))}`);
    },
    clubs() {
      return online(rows => {
        const C = O.clubs(rows), me = O.clubId(game.profile.club);
        return `<p>A club has the points of its best ${O.COUNTED} sailors. ${SCORING}</p>${table([['Rank', 'n'], ['Club', ''], ['Sailors', 'n'], ['Best sailor', 'w'], ['Wins', 'n w'], ['Points', 'n']], C.map(c => `<tr${c.id === me ? ' class="me"' : ''}><td class="n">${c.rank}.</td><td>${club({ clubId: c.id, club: c.name })}</td><td class="n">${c.members.length}</td><td class="w">${sailor(c.members[0])}</td><td class="n w">${c.wins}</td><td class="n">${c.points}</td></tr>`), 'No clubs yet. Enter yours under Edit my details and it appears here.')}${me ? '' : '<p>You are not in a club. Open one and join it, or enter a new one.</p><button class="old" data-page="edit">Enter my club</button>'}`;
      });
    },
    club() {
      return online(rows => {
        const c = O.clubs(rows).find(c => c.id === arg); if (!c) return '<p>This club has no sailors any more.</p><button class="old" data-page="clubs">All clubs</button>';
        return `<table><tbody>${[['Rank', `${c.rank}.`], ['Points', c.points], ['Sailors', c.members.length], ['Race wins', c.wins]].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table><h4>Ranking in the club</h4>${table([['Rank', 'n'], ['Sail no.', 'n w'], ['Sailor', ''], ['ILCA', 'n w'], ['Overall', 'n'], ['Wins', 'n w'], ['Points', 'n']], c.members.map((p, i) => `<tr${mine(p)}><td class="n">${i + 1}.</td><td class="n w">${sail(p)}</td><td>${sailor(p)}</td><td class="n w">${p.rig}</td><td class="n">${p.rank}.</td><td class="n w">${p.wins}</td><td class="n">${p.points}</td></tr>`))}<p>The best ${O.COUNTED} count for the club.</p>${O.clubId(game.profile.club) === c.id ? '' : `<button class="old" data-do="join" data-arg="${esc(c.name)}">Join this club</button>`}<button class="old" data-page="clubs">All clubs</button>`;
      });
    },
    player() {
      return online(rows => {
        const p = rows.find(p => p.uid === arg); if (!p) return '<p>This sailor is no longer in the register.</p><button class="old" data-page="players">All players</button>';
        const times = window.RACES.map(R => [R, ['4', '6', '7'].map(k => p.bests[game.bestKey(R.id, k)])]).filter(([, t]) => t.some(Boolean));
        return `<div id="card2"><figure><img alt="Boat of ${esc(p.name)}" src="${boat(p)}"><div>${sail(p)} on the water</div></figure><table><tbody>${[['Name', esc(p.name)], ['Overall rank', `${p.rank}.`], ['Points', p.points], ['Club', p.clubId ? club(p) : '-'], ['Sail number', sail(p)], ['Boat class', 'ILCA ' + p.rig], ['Races sailed', p.races], ['1st / 2nd / 3rd', `${p.wins} / ${p.seconds} / ${p.thirds}`], ['Training stars', `${p.stars} of ${window.LEVELS.length * 3}`]].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table></div>${p.motto ? `<h4>About me</h4><p>${esc(p.motto)}</p>` : ''}
        <h4>Latest results</h4>${table([['Date', 'n'], ['Regatta', ''], ['ILCA', 'n w'], ['Wind', 'n w'], ['Place', 'n'], ['Time', 'n']], p.last.map(L => `<tr><td class="n">${day(L.d)}</td><td>${esc(raceOf(L.r).name)}</td><td class="n w">${L.c}</td><td class="n w">${L.k} kn</td><td class="n">${nth(L.p)}</td><td class="n">${time(L.t)}</td></tr>`), 'No races sailed yet.')}
        <h4>Best times</h4>${table([['Regatta', ''], ['ILCA 4', 'n'], ['ILCA 6', 'n'], ['ILCA 7', 'n']], times.map(([R, t]) => `<tr><td>${esc(R.name)}</td>${t.map(v => `<td class="n">${v ? time(v) : '-'}</td>`).join('')}</tr>`), 'No times yet.')}<p><button class="old" data-page="players">All players</button></p>`;
      });
    },
    account() {
      if (!O.on) return OFF; const u = O.user, field = (id, label, type, more) => `<tr><th><label for="${id}">${label}</label></th><td><input id="${id}" type="${type}" required ${more}></td></tr>`;
      if (u) return `<table><tbody><tr><th>Logged in as</th><td>${esc(u.email)}</td></tr><tr><th>Shown to others as</th><td>${esc(name())}</td></tr><tr><th>Progress</th><td>${O.state === 'saving' ? 'Saving...' : O.state === 'error' ? `Not saved. ${esc(O.trouble)}` : O.at ? `Saved to your account at ${new Date(O.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : 'Saved to your account'}</td></tr></tbody></table>
        <p>Other players see your name, club, sail number, About me and results. They never see your email.</p><div id="note"></div><button class="old" data-do="logout">Log out</button>
        <h4>Delete my account</h4><p>This removes you from the register and deletes your saved progress online. Results in this browser stay.</p><form id="delform"><table><tbody>${field('a-pass', 'Password', 'password', 'autocomplete="current-password"')}</tbody></table><button class="old" type="submit">Delete my account</button></form>`;
      const join = form === 'join';
      return `<p>${join ? 'With an account your progress follows you to other devices, and you are listed among the players and clubs.' : 'Log in to see the other players and the clubs, and to get your progress on this device.'}</p><form id="accform"><table><tbody>${join ? field('a-name', 'Name', 'text', `maxlength="40" autocomplete="nickname" value="${esc(game.profile.name || '')}"`) : ''}${field('a-mail', 'Email', 'email', 'autocomplete="email" autocapitalize="none"')}${field('a-pass', 'Password', 'password', join ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"')}</tbody></table>
        ${join ? '<p>Other players see your name, club, sail number, About me and results. A nickname is fine. They never see your email.</p>' : ''}<div id="note"></div><button class="old" type="submit">${join ? 'Create account' : 'Log in'}</button></form>
        <h4>${join ? 'Already registered?' : 'New here?'}</h4><p><button class="lnk" data-do="form" data-arg="${join ? 'login' : 'join'}">${join ? 'Log in' : 'Create an account'}</button></p>${join ? '' : '<p><button class="lnk" data-do="forgot">I forgot my password</button></p>'}`;
    }
  };
  const OFF = '<p>The online register is not connected yet. Accounts, players and clubs open as soon as it is.</p>', SCORING = 'Your best place at each regatta counts: 10 points for a win, 7, 5 and 3 after that. The club race does not count.';
  const sail = p => `${esc(p.nat)} ${esc(p.num || '218604')}`.trim(), mine = p => O.user && p.uid === O.user.uid ? ' class="me"' : '', link = (page, id, text) => `<button class="lnk" data-page="${page}" data-arg="${esc(id)}">${esc(text)}</button>`, sailor = p => link('player', p.uid, p.name), club = p => link('club', p.clubId, p.club);
  const boats = {}, boat = p => { const k = [p.rig, p.nat, p.num].join(); return boats[k] || (boats[k] = game.photoOf(p)); };
  let failed = '';
  /** A page made from the register: asks to log in, waits for it, or shows it. */
  function online(view) {
    if (!O.on) return OFF; if (!O.user) return O.loading && !O.auth ? '<p>Opening the register...</p>' : '<p>Players and clubs are for registered sailors.</p><button class="old" data-page="account">Log in or create an account</button>';
    const rows = O.table(); if (failed) { const why = failed; failed = ''; return `<p class="bad">${esc(why)}</p><button class="old" data-page="${page}" data-arg="${esc(arg || '')}">Try again</button>`; }
    if (!rows || Date.now() - O.rowsAt > 5 * 60e3) { if (!online.busy) online.busy = O.list().catch(e => { failed = O.say(e); }).then(() => { online.busy = null; fill(); }); if (!rows) return '<p>Opening the register...</p>'; }
    return view(rows);
  }
  function news() { const G = game.log, L = G[G.length - 1]; return L ? `${esc(name())} finished ${nth(place(L))} at ${esc((raceOf(L.r) || { name: L.r }).name)} in ${time(L.t)}` : 'Welcome aboard! Entries are open for all regattas'; }
  function title() { return page === 'player' ? ((O.table() || []).find(p => p.uid === arg) || { name: 'Sailor' }).name : page === 'club' ? (O.clubs(O.table() || []).find(c => c.id === arg) || { name: 'Club' }).name : page === 'account' ? (O.user ? 'My account' : form === 'join' ? 'Create an account' : 'Log in') : PAGES.find(q => q[0] === page)[1]; }
  const menu = () => PAGES.map(([k, n]) => `<button data-page="${k}"${k === (SUB[page] || page) ? ' aria-current="page"' : ''}>${k === 'account' && O.user ? 'My account' : n}</button>`).join('') + '<button data-do="races">Enter a regatta</button><button data-do="close">Main menu</button>';
  /** Draws the current page again in place, when something arrived from the register. */
  function fill() { if ($('site').hidden || !$('smain')) return; if (page === 'card' && !game.profile.photo) snap(); const body = VIEW[page](); $('smain').innerHTML = `<h2>${esc(title())}</h2>${body}`; $('snav').querySelector('div').innerHTML = menu(); }
  function show(p, a) {
    page = p; arg = a; const d = new Date(); $('site').innerHTML = `<div id="page"><div id="sbar"><span>${d.toLocaleDateString('en-GB', { weekday: 'long' })} ${day(d)}</span><span>catspaw sailing online</span></div>
      <div id="shead">${LOGO}<div><strong>Catspaw Sailing</strong><span>Register of sailors, results and rankings</span></div></div><div id="snews"><b>NEWS</b><div><span>${news()}</span></div></div>
      <div id="scols"><nav id="snav" aria-label="Profile pages"><h4>Menu</h4><div>${menu()}</div><div id="sbox"><h4>Visitors</h4><p>You are visitor no.</p><span id="count">${String(game.visits).padStart(6, '0').split('').map(c => `<i>${c}</i>`).join('')}</span></div></nav>
      <div id="smain"></div></div><div id="sfoot"><p>Best viewed at 800 × 600 with a fair wind</p><p>Last updated ${day(d)}</p></div></div>`;
    fill(); $('site').scrollTop = 0;
  }
  const note = (t, good) => { const n = $('note'); if (n) n.innerHTML = t ? `<p class="${good ? 'good' : 'bad'}" role="alert">${esc(t)}</p>` : ''; };
  /** Runs something that talks to the server, with the buttons off while it does. */
  async function work(what, after) {
    const B = [...$('smain').querySelectorAll('button,input')]; B.forEach(b => b.disabled = true); note('One moment...', true); work.on = true;
    try { await what(); work.on = false; after(); } catch (e) { work.on = false; console.warn('register:', e && e.code || e); B.forEach(b => b.disabled = false); note(O.say(e)); }
  }
  const LOOK = 3;                                                   // raise when the boat looks different, so saved photos are taken again
  function snap() { game.profile.photo = game.photo(); game.profile.look = LOOK; game.save(); }
  function save() {
    const v = k => $('f-' + k).value.trim(), p = game.profile; for (const [k, , m] of FIELDS) p[k] = v(k).slice(0, m); p.nat = p.nat.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3); p.num = p.num.replace(/\D/g, '').slice(0, 6); p.at = Date.now();
    game.view.setNumber(p.num || '218604', p.nat); snap(); show('card');
  }
  window.Clubhouse = {
    open(g) {
      game = g; const S = $('site'); g.visits++; if (!g.profile.photo || g.profile.look !== LOOK) snap(); else g.save(); S.hidden = false; show('card');
      S.onclick = e => { const b = e.target.closest('[data-page],[data-do]'); if (!b) return; if (b.dataset.page) { show(b.dataset.page, b.dataset.arg); (document.querySelector('#f-name') || document.querySelector('#snav [aria-current]')).focus({ preventScroll: true }); return; } const a = b.dataset.do; if (a === 'photo') { snap(); $('snap').src = game.profile.photo; } else if (a === 'form') { form = b.dataset.arg; show('account'); } else if (a === 'join') { game.profile.club = b.dataset.arg; game.profile.at = Date.now(); game.save(); fill(); }
        else if (a === 'logout') work(() => O.logout(), () => show('account')); else if (a === 'forgot') { const m = $('a-mail'); if (!m.value || !m.checkValidity()) { note('Type your email above first.'); m.focus(); } else work(() => O.forgot(m.value), () => { fill(); note('If there is an account with this email, a link to set a new password is on its way.', true); }); }
        else { this.close(); if (a === 'races') game.openRaces(); } };
      S.onchange = e => { if (e.target.id !== 'rig') return; game.setRig(e.target.value); game.profile.at = Date.now(); snap(); show('card'); $('rig').focus({ preventScroll: true }); };
      S.onsubmit = e => {
        e.preventDefault(); const v = id => $(id).value; if (e.target.id === 'sform') return save();
        if (e.target.id === 'delform') return work(() => O.remove(v('a-pass')), () => { form = 'login'; show('account'); note('Your account has been deleted.', true); });
        const mail = v('a-mail').trim(), pass = v('a-pass'), who = form === 'join' && v('a-name'); work(() => form === 'join' ? O.join(who, mail, pass) : O.login(mail, pass), () => { form = 'login'; show(who ? 'card' : 'players'); });
      }; document.querySelector('#snav [aria-current]').focus({ preventScroll: true });
    },
    /** Something changed online. Never pulls a form away from someone who is typing. */
    refresh() { if (!game || work.on || $('site').hidden || page === 'edit' || document.activeElement?.closest?.('#smain form')) return; if (!game.profile.photo) snap(); fill(); },
    close() { $('site').hidden = true; $('site').innerHTML = ''; }
  };
})();
