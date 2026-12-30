/* The profile: the player's page on a sailing association website that has not been redesigned since 2003.
   The player's own pages come from this browser: races sailed, best times and training stars. Players and clubs come from the shared register (online.js). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const time = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, day = d => {
    d = new Date(d);
    return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
  };
  const PAGES = [
    ['card', tr`Sailor's card`], ['results', tr`Results`], ['ranking', tr`Me and my rivals`], ['records', tr`Best times`],
    ['training', tr`Training record`], ['badges', tr`Badges`], ['week', tr`Race of the week`], ['players', tr`Players`],
    ['clubs', tr`Clubs`], ['edit', tr`Edit my details`], ['account', tr`Log in`], ['privacy', tr`Privacy`],
    ['about', tr`About the game`]
  ];
  const SUB = { player: 'players', club: 'clubs' };                 // pages without a menu entry of their own, and the one they belong to
  const CLUBS = ['Jachtársky klub Tatran', 'Yacht Club Sĺňava Piešťany', 'Yachtclub Slávia STU'];   // offered while typing
  const LOGO = '<svg viewBox="0 0 120 84" aria-hidden="true"><circle cx="92" cy="17" r="12"/><path d="M6 36c9-8 18-8 27 0s18 8 27 0 18-8 27 0 18 8 27 0M18 54c8-7 16-7 24 0s16 7 24 0 16-7 24 0M32 71c7-6 14-6 21 0s14 6 21 0"/></svg>';
  const FIELDS = [['name', tr`Name`, 40], ['club', tr`Club`, 40], ['nat', tr`Country letters`, 6], ['num', tr`Sail number`, 12], ['motto', tr`About me`, 120]];
  const RIG = {
    7: tr`7.06 m² sail. The fastest, and hard work above 15 knots.`, 6: tr`5.76 m² sail. Good in most winds.`,
    4: tr`4.70 m² sail. The easiest in strong wind, slow in light wind.`
  };
  const O = window.Online;
  let game, page, arg, form = 'login';
  const place = L => L.o.indexOf('You') + 1, raceOf = id => window.RACES.find(R => R.id === id), nth = n => window.Season.nth(n),
    name = () => game.profile.name || tr`Unnamed sailor`, starsOf = () => window.LEVELS.reduce((s, L) => s + (game.stars[L.id] || 0), 0);
  /** Performance class, as old sailing registers had it. */
  function grade() {
    const G = game.log.filter(L => !L.q), wins = G.filter(L => place(L) === 1 && L.l !== 0), venues = new Set(wins.map(L => L.r)).size;
    return venues >= 22
      ? tr`Master`
      : wins.length >= 5 ? 'I.' : G.length >= 5 && G.some(L => place(L) < 3) ? 'II.' : G.length ? 'III.' : tr`None yet`;
  }
  const table = (head, rows, empty) => rows.length
    ? `<table><thead><tr>${head.map(([t, c]) => `<th${c ? ` class="${c}"` : ''}>${t}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`
    : `<p>${empty}</p>`;
  const resultRow = (L, i, p = 0) => `<tr><td class="n w">${i}.</td><td class="n">${day(L.d)}</td><td>${esc((raceOf(L.r) || { name: L.r }).name)}${L.b ? ` <span class="new">${tr`BEST`}</span>` : ''}</td><td class="n w">${L.c || 7}</td><td class="n w">${tr`${L.k} kn`}</td><td class="n">${L.q ? `<abbr title="${[tr`Disqualified`, tr`Did not finish`, tr`Retired from the race`][L.q - 1] || ''}">${['DSQ', 'DNF', 'RET'][L.q - 1] || ''}</abbr>` : nth(p || place(L))}</td><td class="n">${time(L.t)}</td></tr>`;
  const RESULTS = [[tr`No.`, 'n w'], [tr`Date`, 'n'], [tr`Regatta`, ''], ['ILCA', 'n w'], [tr`Wind`, 'n w'], [tr`Place`, 'n'], [tr`Time`, 'n']];
  /** A pennant for each badge, in the colours of signal flags. */
  const PEN = [
    ['#1d4f9c', '#fff'], ['#c8261c', '#fff'], ['#fff', '#1d4f9c'], ['#f2c21b', '#1d4f9c'], ['#c8261c', '#f2c21b'], ['#f2c21b', '#c8261c'],
    ['#1b1d20', '#f2c21b'], ['#fff', '#c8261c'], ['#1d4f9c', '#f2c21b'], ['#f2c21b', '#1b1d20'], ['#c8261c', '#1d4f9c']
  ];
  const pennant = i => {
    const [a, b] = PEN[i % PEN.length],
      w = ['<path d="M6 6l20 6.6v10.8L6 30z"/>', '<circle cx="17" cy="18" r="6"/>', '<path d="M6 13.5l44 3v3l-44 3z"/>'][i % 3];
    return `<svg viewBox="0 0 56 36" aria-hidden="true"><path d="M4 2v33" stroke="#555" stroke-width="2.5"/><path fill="${a}" stroke="#333" stroke-width="1" d="M6 6l46 12L6 30z"/><g fill="${b}">${w}</g></svg>`;
  };
  const VIEW = {
    card() {
      const p = game.profile, G = game.log, c = n => G.filter(L => place(L) === n).length, s = starsOf(),
        rows = [
          [tr`Name`, esc(name())],
          [
            tr`Boat class`,
            `<select id="rig" aria-label="${tr`Boat class`}">${Object.values(window.Phys.RIGS).reverse().map(R => `<option value="${R.id}"${R === game.me.rig ? ' selected' : ''}>${R.name}${R.id === '4' ? ' (4.7)' : R.id === '6' ? ' (Radial)' : ' (Standard)'}</option>`).join('')}</select><small>${RIG[game.me.rig.id]}</small>`
          ],
          [tr`Club`, esc(p.club || '-')], [tr`Sail number`, `${esc(p.nat || '')} ${esc(p.num || '218604')}`],
          [tr`Performance class`, grade()], [tr`Races sailed`, G.length], [tr`1st / 2nd / 3rd`, `${c(1)} / ${c(2)} / ${c(3)}`],
          [tr`Training stars`, tr`${s} of ${window.LEVELS.length * 3}`],
          [
            tr`Badges`,
            `<span class="pens">${window.Week.BADGES.map((b, i) => window.Week.got(game, b.id) ? `<i title="${esc(b.name)}">${pennant(i)}</i>` : '').join('') || '-'}</span>`
          ],
          [tr`Registered since`, G.length ? day(G[0].d) : day(Date.now())]
        ];
      return `<div id="card2"><figure><img id="snap" alt="${tr`Your boat`}" src="${p.photo || ''}"><div>${tr`${`${esc(p.nat || '')} ${esc(p.num || '218604')}`.trim()} on the water`}</div><button class="old" data-do="photo">${tr`New photo`}</button> <button class="old" data-do="who">${tr`Choose your sailor`}</button></figure><table><tbody>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table></div>${p.motto ? `<h4>${tr`About me`}</h4><p>${esc(p.motto)}</p>` : ''}${window.Hello.guest(game) ? `<p>${tr`Your progress is saved only in this browser. If its data is cleared, it is gone.`} <button class="lnk" data-page="account" data-form="join">${tr`Create an account`}</button></p>` : ''}${p.name ? '' : `<p><button class="old" data-page="edit">${tr`Fill in my details`}</button></p>`}<h4>${tr`Latest results`}</h4>${table(RESULTS, G.map((L, i) => resultRow(L, i + 1)).reverse().slice(0, 5), tr`No races sailed yet. Finish a race and it is listed here.`)}`;
    },
    results() {
      const G = game.log, Q = game.cups, S = window.Season, L = window.Fleet.LEVELS, H = window.Reel?.heads || [];
      const again = q => `<td><button class="lnk" data-do="watch" data-arg="${q.d}">${tr`Watch`}</button></td>`;
      const reels = H.length ? `<h4>${tr`Watch again`}</h4><p>${tr`Your last ${window.Reel.MOST} races are kept in this browser.`}</p>${table([...RESULTS, ['', '']],
        H.map((q, i) => resultRow({ ...q, k: Math.round(q.kn) }, i + 1, q.p).replace(/<\/tr>$/, `${again(q)}</tr>`)))}` : '';
      const cups = Q.length
        ? `<h4>${tr`Championships`}</h4>${table([[tr`Date`, 'n'], [tr`Regatta`, ''], ['ILCA', 'n w'], [tr`Rivals`, 'w'], [tr`Races#count`, 'n w'], [tr`Place`, 'n'], [tr`Points`, 'n']], [...Q].reverse().map(q => `<tr><td class="n">${day(q.d)}</td><td>${esc((raceOf(q.r) || { name: q.r }).name)}</td><td class="n w">${q.c}</td><td class="w">${L[q.l].name}</td><td class="n w">${q.n}</td><td class="n">${tr`${S.nth(q.p)} of ${q.b}#place`}</td><td class="n">${q.s}</td></tr>`))}<h4>${tr`Races#count`}</h4>`
        : '';
      return `${cups}<p>${G.length ? G.length === 1 ? tr`One finished race.` : tr`${G.length} finished races, newest first.` : ''}</p>${table(RESULTS, G.map((L, i) => resultRow(L, i + 1)).reverse(), tr`No races sailed yet. Finish a race and it is listed here.`)}${reels}`;
    },
    ranking() {
      /* not everybody sails every race, so the average place counts */
      const G = game.log, num = Object.fromEntries(window.Fleet.BOATS); num.You = `${game.profile.nat || ''} ${game.profile.num || '218604'}`;
      const R = ['You', ...window.Fleet.BOATS.map(b => b[0])].map(n => {
        const p = G.map(L => L.o.indexOf(n) + 1).filter(x => x > 0);
        return { n, k: p.length, w: p.filter(x => x === 1).length, s: p.reduce((a, b) => a + b, 0) };
      }).filter(r => r.k).sort((a, b) => a.s / a.k - b.s / b.k || b.w - a.w);
      return `<p>${tr`Low points: 1 for a win, 2 for second and so on. The lowest average leads.`}</p>${table([[tr`Rank`, 'n'], [tr`Sail no.`, 'n w'], [tr`Sailor`, ''], [tr`Races#count`, 'n'], [tr`Wins`, 'n'], [tr`Points`, 'n w'], [tr`Average`, 'n']], G.length ? R.map((r, i) => `<tr${r.n === 'You' ? ' class="me"' : ''}><td class="n">${i + 1}.</td><td class="n w">${esc(num[r.n])}</td><td>${r.n === 'You' ? esc(name()) : r.n}</td><td class="n">${r.k}</td><td class="n">${r.w}</td><td class="n w">${r.s}</td><td class="n">${window.num(r.s / r.k, 2)}</td></tr>`) : [], tr`The ranking opens after your first finished race.`)}
      <h4>${tr`Performance class`}</h4><table><tbody>${[['III.', tr`One finished race`], ['II.', tr`Five finished races, at least one in the top two`], ['I.', tr`Five wins`], [tr`Master`, tr`A win at ${22} different regattas`]].map(([k, v]) => `<tr${k === grade() ? ' class="me"' : ''}><td>${k}</td><td>${v}</td></tr>`).join('')}</tbody></table>`;
    },
    records() {
      return table([
        [tr`Regatta`, ''], [tr`Venue`, 'w'], [tr`Sailed`, 'n w'], [tr`Best place`, 'n w'], ['ILCA 4', 'n'], ['ILCA 6', 'n'], ['ILCA 7', 'n']
      ], window.RACES.map(R => {
        const G = game.log.filter(L => L.r === R.id), b = k => {
          const t = game.bests[game.bestKey(R.id, k)];
          return `<td class="n">${t ? time(t) : '-'}</td>`;
        };
        return `<tr><td>${esc(R.name)}</td><td class="w">${esc(R.place)}</td><td class="n w">${G.length ? G.length + '×' : '-'}</td><td class="n w">${G.length ? nth(Math.min(...G.map(place))) : '-'}</td>${b('4')}${b('6')}${b('7')}</tr>`;
      }), '');
    },
    training() {
      return `<p>${tr`${starsOf()} of ${window.LEVELS.length * 3} stars.`}</p>${table([[tr`No.`, 'n'], [tr`Exercise`, ''], [tr`Course`, 'w'], [tr`Stars`, '']], window.LEVELS.map(L => { const n = game.stars[L.id] || 0; return `<tr><td class="n">${L.n}.</td><td>${esc(L.name)}</td><td class="w">${esc(L.group)}</td><td class="meds" aria-label="${tr`${n} of 3 stars`}">${n ? '★'.repeat(n) : '-'}</td></tr>`; }), '')}`;
    },
    badges() {
      const W = window.Week, B = W.BADGES, n = B.filter(b => W.got(game, b.id)).length, gear = b => Object.values(window.Shop.ITEM).find(I => I.badge === b.id);
      return `<p>${tr`${n} of ${B.length} badges.`} ${tr`They cannot be bought. Some bring something to wear or for the boat, which is then waiting in the shop.`}</p><ul class="bdg">${B.map((b, i) => {
        const on = W.got(game, b.id), k = Math.min(b.of, b.need(game)), I = gear(b);
        return `<li${on ? ' class="on"' : ''}>${pennant(i)}<div><b>${b.name}</b><span>${b.how}${I ? ` ${tr`Brings: ${low(window.Shop.SHELF.find(K => K.id === I.kind).name)} (${low(I.name)}).`}` : ''}</span><small>${on ? tr`Earned on ${day(game.badges[b.id])}` : b.of > 1 ? tr`${k} of ${b.of} so far` : tr`Not yet`}</small></div></li>`;
      }).join('')}</ul>`;
    },
    week() {
      const W = window.Week, n = W.now(), { R, how } = W.race(n), M = W.mine(game, n);
      const list = k => online(T => table([
        [tr`Rank`, 'n'], [tr`Sail no.`, 'n w'], [tr`Sailor`, ''], [tr`Club`, 'w'], [tr`Time`, 'n']
      ], T.map(p => `<tr${mine(p)}><td class="n">${p.rank}.</td><td class="n w">${sail(p)}</td><td>${sailor(p)}</td><td class="w">${p.clubId ? club(p) : '-'}</td><td class="n">${time(p.t)}</td></tr>`), tr`Nobody has finished it yet.`), 'week:' + k);
      return `<p>${W.span(n)}. ${W.ends()}.</p><table><tbody>${[[tr`Regatta`, `${esc(R.name)}, ${esc(R.place)}`], [tr`Wind`, tr`${how.kn} knots`], [tr`My best time`, M.t ? time(M.t) : '-'], [tr`My best place`, M.p ? nth(M.p) : '-']].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table><button class="old" data-do="week">${tr`Sail it`}</button>
      <h4>${tr`Results of this week`}</h4>${list(n)}${O.user ? `<h4>${tr`Last week: ${esc(W.race(n - 1).R.name)}`}</h4>${list(n - 1)}` : ''}`;
    },
    edit() {
      const known = [...new Set([...CLUBS, ...(O.table('clubs') ? O.clubs(O.table('clubs')).map(c => c.name) : [])])];
      return `<form id="sform" autocomplete="off"><table><tbody>${FIELDS.map(([k, n, m]) => `<tr><th><label for="f-${k}">${n}</label></th><td><input id="f-${k}" maxlength="${m}" value="${esc(game.profile[k] || '')}"${k === 'num' ? ' inputmode="numeric" placeholder="218604"' : k === 'nat' ? ' placeholder="SVK" autocapitalize="characters"' : k === 'club' ? ' list="known"' : ''}></td></tr>`).join('')}</tbody></table><datalist id="known">${known.map(c => `<option value="${esc(c)}">`).join('')}</datalist><button class="old" type="submit">${tr`Save`}</button><button class="old" type="button" data-page="card">${tr`Cancel`}</button></form><p>${tr`Country letters and sail number appear on your sail.`} ${O.user ? tr`Everything on this page is shown to other players who are logged in.` : tr`Your details stay in this browser unless you create an account.`}</p><div id="note"></div>`;
    },
    players() {
      const many = n => n === 1 ? tr`One registered sailor.` : n < O.MOST ? tr`${n} registered sailors.` : tr`More than ${O.MOST} registered sailors.`;
      return online(rows => `<p>${many(rows.total)} ${rows.total > rows.length ? tr`Here are the best ${O.BEST} and the sailors next to you.` : ''} ${SCORING} ${FAIR}</p>${table([[tr`Rank`, 'n'], [tr`Sail no.`, 'n w'], [tr`Sailor`, ''], [tr`Club`, ''], ['ILCA', 'n w'], [tr`Races#count`, 'n w'], [tr`Wins`, 'n w'], [tr`Points`, 'n']], rows.map(p => `${p.gap ? '<tr><td class="n" colspan="8">…</td></tr>' : ''}<tr${mine(p)}><td class="n">${ranked(p)}</td><td class="n w">${sail(p)}</td><td>${sailor(p)}</td><td>${p.clubId ? club(p) : '-'}</td><td class="n w">${p.rig}</td><td class="n w">${p.races}</td><td class="n w">${p.wins}</td><td class="n">${p.points}</td></tr>`))}`);
    },
    clubs() {
      return online(rows => {
        const C = O.clubs(rows), me = O.clubId(game.profile.club);
        return `<p>${tr`A club has the points of its best ${O.COUNTED} sailors.`} ${SCORING} ${FAIR}</p>${table([[tr`Rank`, 'n'], [tr`Club`, ''], [tr`Sailors`, 'n'], [tr`Best sailor`, 'w'], [tr`Wins`, 'n w'], [tr`Points`, 'n']], C.map(c => `<tr${c.id === me ? ' class="me"' : ''}><td class="n">${c.rank}.</td><td>${club({ clubId: c.id, club: c.name })}</td><td class="n">${c.members.length}</td><td class="w">${sailor(c.members[0])}</td><td class="n w">${c.wins}</td><td class="n">${c.points}</td></tr>`), tr`No clubs yet. Enter yours under Edit my details and it appears here.`)}${me ? '' : `<p>${tr`You are not in a club. Open one and join it, or enter a new one.`}</p><button class="old" data-page="edit">${tr`Enter my club`}</button>`}`;
      }, 'clubs');
    },
    club() {
      return online(rows => {
        const c = O.clubs(rows).find(c => c.id === arg);
        if (!c) return `<p>${tr`This club has no sailors any more.`}</p><button class="old" data-page="clubs">${tr`All clubs`}</button>`;
        return `<table><tbody>${[[tr`Rank`, `${c.rank}.`], [tr`Points`, c.points], [tr`Sailors`, c.members.length], [tr`Race wins`, c.wins]].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table><h4>${tr`Ranking in the club`}</h4>${table([[tr`Rank`, 'n'], [tr`Sail no.`, 'n w'], [tr`Sailor`, ''], ['ILCA', 'n w'], [tr`Overall`, 'n'], [tr`Wins`, 'n w'], [tr`Points`, 'n']], c.members.map((p, i) => `<tr${mine(p)}><td class="n">${i + 1}.</td><td class="n w">${sail(p)}</td><td>${sailor(p)}</td><td class="n w">${p.rig}</td><td class="n">${p.rank}.</td><td class="n w">${p.wins}</td><td class="n">${p.points}</td></tr>`))}<p>${tr`The best ${O.COUNTED} count for the club.`}</p>${O.clubId(game.profile.club) === c.id ? '' : `<button class="old" data-do="join" data-arg="${esc(c.name)}">${tr`Join this club`}</button>`}<button class="old" data-page="clubs">${tr`All clubs`}</button>`;
      }, 'clubs');
    },
    player() {
      return online(rows => {
        const p = rows.find(p => p.uid === arg);
        if (!p) return `<p>${tr`This sailor is no longer in the register.`}</p><button class="old" data-page="players">${tr`All players`}</button>`;
        const times = window.RACES.map(R => [R, ['4', '6', '7'].map(k => p.bests[game.bestKey(R.id, k)])]).filter(([, t]) => t.some(Boolean));
        return `<div id="card2"><figure><img alt="${tr`Boat of ${esc(p.name)}`}" src="${boat(p)}"><div>${tr`${sail(p)} on the water`}</div></figure><table><tbody>${[[tr`Name`, esc(p.name)], [tr`Overall rank`, ranked(p)], [tr`Points`, p.points], [tr`Club`, p.clubId ? club(p) : '-'], [tr`Sail number`, sail(p)], [tr`Boat class`, 'ILCA ' + p.rig], [tr`Races sailed`, p.races], [tr`1st / 2nd / 3rd`, `${p.wins} / ${p.seconds} / ${p.thirds}`], [tr`Training stars`, tr`${p.stars} of ${window.LEVELS.length * 3}`]].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</tbody></table></div>${p.motto ? `<h4>${tr`About me`}</h4><p>${esc(p.motto)}</p>` : ''}
        <h4>${tr`Latest results`}</h4>${table([[tr`Date`, 'n'], [tr`Regatta`, ''], ['ILCA', 'n w'], [tr`Wind`, 'n w'], [tr`Place`, 'n'], [tr`Time`, 'n']], p.last.map(L => `<tr><td class="n">${day(L.d)}</td><td>${esc(raceOf(L.r).name)}</td><td class="n w">${L.c}</td><td class="n w">${tr`${L.k} kn`}</td><td class="n">${nth(L.p)}</td><td class="n">${time(L.t)}</td></tr>`), tr`No races sailed yet.`)}
        <h4>${tr`Best times`}</h4>${table([[tr`Regatta`, ''], ['ILCA 4', 'n'], ['ILCA 6', 'n'], ['ILCA 7', 'n']], times.map(([R, t]) => `<tr><td>${esc(R.name)}</td>${t.map(v => `<td class="n">${v ? time(v) : '-'}</td>`).join('')}</tr>`), tr`No times yet.`)}${p.uid === O.user.uid ? '' : blame(p)}<p><button class="old" data-page="players">${tr`All players`}</button></p>`;
      }, 'uid:' + arg);
    },
    /** What is stored about a player, where, and how to get rid of it. Keep it true: whoever changes what the game sends or keeps changes this page too. */
    privacy() {
      const h = t => `<h4>${t}</h4>`, p = t => `<p>${t}</p>`, out = (url, t) => `<a href="https://${url}" target="_blank" rel="noopener">${t}</a>`;
      const kept = [
        [
          tr`Email and password`, tr`To log in, to confirm the address and to set a new password`,
          tr`Only you. The password is stored scrambled, nobody can read it`
        ],
        [tr`Internet address and kind of browser`, tr`Google uses them against misuse and keeps them for a few weeks`, tr`Google`],
        [tr`Name, country letters, sail number, club, About me, results, stars and best times`, tr`For the ranking`, tr`Everyone who is logged in`],
        [
          tr`Saved progress, and how your sailor looks`, tr`To have it on your other devices`,
          tr`You. The person who runs the game could open it to repair something`
        ],
        [
          tr`A report about a rude name: what was reported, the words, and the numbers of the two accounts`,
          tr`So that rude names can be taken down`, tr`The person who runs the game, who deletes it when it is dealt with`
        ],
        [
          tr`A fault of the game: the message, the place in the code, the version, the kind of browser and how often. Not whose it was`,
          tr`To repair it. You can switch this off in Settings, Screen`,
          tr`The person who runs the game, who deletes it when it is repaired`
        ],
      ];
      return p(tr`You can play without giving any details. There are no advertisements, nothing is sold, and nobody watches what you do in the game. This page says what is stored, where, and how to get rid of it.`)
        + h(tr`In your browser`) + p(tr`Your progress, your last ten races, settings and language stay in the storage of this browser, because the game needs them. There are no cookies for advertising or statistics. Clearing the browser's data for this site removes all of it.`)
        + p(tr`The browser also keeps the files of the game, so that it opens faster and works without a connection. They hold nothing about you. On phones and tablets it notes the time while the game is open, to see whether the browser had to close it for want of memory.`)
        + h(tr`When you open the game`) + p(tr`The game comes from GitHub Pages. GitHub notes the internet address of every visitor for security.`)
        + h(tr`With an account`) + table([[tr`What`, ''], [tr`What for`, ''], [tr`Who sees it`, '']], kept.map(r => `<tr>${r.map(t => `<td>${t}</td>`).join('')}</tr>`), '')
        + p(tr`Accounts run on Firebase, a service of Google. Google handles the login in the United States and takes part in the EU-U.S. Data Privacy Framework. The reason in law is that you asked for the account (Article 6(1)(b) of the GDPR). For protection against misuse it is a legitimate interest (Article 6(1)(f)).`)
        + (window.FIREBASE?.appCheck
          ? p(tr`When you log in or create an account, reCAPTCHA of Google checks that you are not a program. It looks at the browser and at how the page is used, under Google's own privacy policy.`)
          : '')
        + h(tr`In online races`) + p(tr`A free service called PeerJS introduces the players' browsers to each other. After that they talk to each other directly, so people in the room could find out your internet address. They see your name, sail number, boat and sailor. The game keeps nothing of it on a server. The browser of each player keeps its last ten races to watch again, with the names of the boats.`)
        + p(tr`An open room can be joined by anyone, a room with a code by those who have the code. If the free service does not answer, players with an account find each other through the game's own register. For that it holds what the two browsers need to connect, including the internet address, and deletes it a few seconds later. If the page is loaded again in the middle of a race, this browser remembers the room for three minutes.`)
        + h(tr`How long, and how to delete it`) + p(`${tr`An account stays until you delete it. Delete my account, on the page My account, removes you from the register and deletes the saved progress at once. Google removes the login from its backups within 180 days.`} <button class="lnk" data-page="account">${O.user ? tr`My account` : tr`Log in`}</button>`)
        + h(tr`Your rights`) + p(tr`You can see and change your details yourself under Edit my details. You can also ask for a copy, a correction or deletion, or object to the use. If something is wrong, you can complain to the data protection authority of your country. In Slovakia it is ${out('dataprotection.gov.sk', 'Úrad na ochranu osobných údajov')}.`)
        + h(tr`Under 16`) + p(tr`Ask your parent or guardian before you create an account, and use a nickname.`)
        + h(tr`Contact`) + p(tr`This is a hobby project. Write to the person who runs it at ${out('github.com/V1k02/laser/issues', 'github.com/V1k02/laser/issues')}. That page is public, so leave private details out and ask for another way to talk.`)
        + p(tr`Last changed on ${day(Date.UTC(2026, 11, 30))}.`);
    },
    about() {
      const h = t => `<h4>${t}</h4>`, p = t => `<p>${t}</p>`, out = (url, t) => `<a href="https://${url}" target="_blank" rel="noopener">${t}</a>`;
      return p(tr`Catspaw is a hobby project: a boat, a sail and the wind, as close to real sailing as a browser allows.`)
        + h(tr`Real names`) + p(tr`This game is independent. It has no connection with the ILCA class, the makers of the boat, or any club or regatta named in it, and none of them has approved it.`)
        + p(tr`Their names say which real event, club or water a race is modelled on, and belong to their owners. The courses, the wind, the rivals and the results in the game are made up. Real race documents always count more than what you read here.`)
        + p(tr`Is your name, club or regatta here and should not be? Write at ${out('github.com/V1k02/laser/issues', 'github.com/V1k02/laser/issues')}, and it will be taken out.`)
        + h(tr`Not a sailing course`) + p(tr`The game shows how things work. On real water you need lessons, a life jacket, clothes for the temperature of the water, the weather forecast and somebody who knows that you are out.`)
        + h(tr`Work of others`) + p(tr`Map: ${out('cloudless.eox.at', 'Sentinel-2 cloudless 2016')} by EOX IT Services GmbH and ${out('esa-worldcover.org', 'ESA WorldCover 2021')}, both CC BY 4.0, changed, with modified Copernicus Sentinel data. ${out('emodnet.ec.europa.eu', 'EMODnet')} Bathymetry, ${out('registry.opendata.aws/terrain-tiles', 'Terrain Tiles')}, Natural Earth.`)
        + p(tr`Letters: Barlow (Open Font License). Program parts: Three.js and PeerJS (MIT). Materials, plants and some objects of the club: Poly Haven and ambientCG (CC0). Sailors: made from MakeHuman (CC0).`);
    },
    account() {
      if (!O.on) return OFF;
      const u = O.user,
        field = (id, label, type, more) => `<tr><th><label for="${id}">${label}</label></th><td><input id="${id}" type="${type}" required ${more}></td></tr>`;
      if (u)
        return `<table><tbody><tr><th>${tr`Logged in as`}</th><td>${esc(u.email)}</td></tr><tr><th>${tr`Shown to others as`}</th><td>${esc(name())}</td></tr><tr><th>${tr`Progress`}</th><td>${O.state === 'saving' ? tr`Saving...` : O.state === 'error' ? `${tr`Not saved.`} ${esc(O.trouble)}` : O.at ? tr`Saved to your account at ${new Date(O.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : tr`Saved to your account`}</td></tr></tbody></table>
        <p>${tr`Other players see your name, club, sail number, About me and results. They never see your email.`}</p>${O.mute ? `<p class="bad">${tr`Your name, club and About me are not shown to other players, because they were reported as rude. If that is a mistake, write to the address on the page Privacy.`}</p>` : ''}${O.sure ? '' : `<p>${tr`Your email is not confirmed yet. Open the link in the message we sent you, and a forgotten password will never lock you out.`} <button class="lnk" data-do="confirm">${tr`Send the link again`}</button></p>`}<div id="note"></div><button class="old" data-do="logout">${tr`Log out`}</button>
        <h4>${tr`Delete my account`}</h4><p>${tr`This removes you from the register and deletes your saved progress online. Results in this browser stay.`}</p><form id="delform"><table><tbody>${field('a-pass', tr`Password`, 'password', 'autocomplete="current-password"')}</tbody></table><button class="old" type="submit">${tr`Delete my account`}</button></form>`;
      const join = form === 'join';
      return `<p>${join ? tr`With an account your progress follows you to other devices, and you are listed among the players and clubs.` : tr`Log in to see the other players and the clubs, and to get your progress on this device.`}</p><form id="accform"><table><tbody>${join ? field('a-name', tr`Name`, 'text', `maxlength="40" autocomplete="nickname" value="${esc(game.profile.name || '')}"`) : ''}${field('a-mail', tr`Email`, 'email', 'autocomplete="email" autocapitalize="none"')}${field('a-pass', tr`Password`, 'password', join ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"')}</tbody></table>
        ${join ? `<label class="tick"><input type="checkbox" id="a-age" required> ${tr`I am 16 or older, or my parent or guardian agrees to this account.`}</label>` : ''}${join ? `<p>${tr`Other players see your name, club, sail number, About me and results. A nickname is fine. They never see your email.`} <button class="lnk" type="button" data-page="privacy">${tr`What is stored, and where`}</button></p>` : ''}<div id="note"></div><button class="old" type="submit">${join ? tr`Create account` : tr`Log in`}</button></form>
        <h4>${join ? tr`Already registered?` : tr`New here?`}</h4><p><button class="lnk" data-do="form" data-arg="${join ? 'login' : 'join'}">${join ? tr`Log in` : tr`Create an account`}</button></p>${join ? '' : `<p><button class="lnk" data-do="forgot">${tr`I forgot my password`}</button></p>`}`;
    }
  };
  const OFF = `<p>${tr`The online register is not connected yet. Accounts, players and clubs open as soon as it is.`}</p>`,
    SCORING = tr`Your best place at each regatta counts: 10 points for a win, then 7, 5, 3, 2 and 1. Easy rivals give half. Your ${O.COUNT} best regattas are added up, without the club race.`,
    FAIR = tr`This is a friendly ranking: every player's own device reports the results, and nobody checks them.`;
  const ranked = p => p.rank ? `${p.rank}.` : `> ${O.MOST}.`;
  const sail = p => `${esc(p.nat)} ${esc(p.num || '218604')}`.trim(), mine = p => O.user && p.uid === O.user.uid ? ' class="me"' : '',
    link = (page, id, text) => `<button class="lnk" data-page="${page}" data-arg="${esc(id)}">${esc(text)}</button>`,
    sailor = p => link('player', p.uid, p.name), club = p => link('club', p.clubId, p.club);
  /** Something on a player's page is rude. The person who runs the game gets to see it, and here it disappears at once. */
  let naming = '';
  function blame(p) {
    if (p.hid) return `<p>${tr`You reported this sailor. Name, club and About me are hidden on this device.`}</p>`;
    if (naming !== p.uid) return `<p><button class="lnk" data-do="blame" data-arg="${esc(p.uid)}">${tr`Report a rude name or text`}</button></p>`;
    const what = [
      ['name', tr`Name`], ['club', tr`Club`], ['motto', tr`About me`], ['other', tr`Something else`]
    ].filter(([k]) => k === 'name' || k === 'other' || p[k]);
    return `<form id="blform"><h4>${tr`Report this sailor`}</h4><p>${tr`What is wrong?`}</p>${what.map(([k, n], i) => `<label class="tick"><input type="radio" name="bl" value="${k}"${i ? '' : ' checked'}> ${n}</label>`).join('')}<p>${tr`The person who runs the game looks at it. You will not see these words any more.`}</p><button class="old" type="submit">${tr`Report`}</button><button class="old" type="button" data-do="blame">${tr`Cancel`}</button></form>`;
  }
  const boats = {}, boat = p => { const k = [p.rig, p.nat, p.num].join(); return boats[k] || (boats[k] = game.photoOf(p)); };
  let failed = '';
  /** A page made from the register: asks to log in, waits for it, or shows it. */
  /** view: draws the page from the rows. what: which part of the register it needs, see Online.list. */
  function online(view, what = 'top') {
    if (!O.on) return OFF;
    if (!O.user)
      return O.loading && !O.auth
        ? `<p>${tr`Opening the register...`}</p>`
        : `<p>${tr`Players and clubs are for registered sailors.`}</p><button class="old" data-page="account">${tr`Log in or create an account`}</button>`;
    const rows = O.table(what);
    if (failed) {
      const why = failed; failed = '';
      return `<p class="bad">${esc(why)}</p><button class="old" data-page="${page}" data-arg="${esc(arg || '')}">${tr`Try again`}</button>`;
    }
    if (!O.fresh_(what)) {
      if (!online.busy) online.busy = O.list(what).catch(e => { failed = O.say(e); }).then(() => { online.busy = null; fill(); });
      if (!rows) return `<p>${tr`Opening the register...`}</p>`;
    }
    return view(rows);
  }
  function news() {
    const G = game.log, L = G[G.length - 1];
    return L && !L.q
      ? tr`${esc(name())} finished ${nth(place(L))} at ${esc((raceOf(L.r) || { name: L.r }).name)} in ${time(L.t)}`
      : tr`Welcome aboard! Entries are open for all regattas`;
  }
  function title() {
    return page === 'player'
      ? (O.user?.uid === arg ? O.me() : O.find(arg) || { name: tr`Sailor` }).name
      : page === 'club'
        ? (O.clubs(O.table('clubs') || []).find(c => c.id === arg) || { name: tr`Club` }).name
        : page === 'account' ? (O.user ? tr`My account` : form === 'join' ? tr`Create an account` : tr`Log in`) : PAGES.find(q => q[0] === page)[1];
  }
  const menu = () => PAGES.map(([k, n]) => `<button data-page="${k}"${k === (SUB[page] || page) ? ' aria-current="page"' : ''}>${k === 'account' && O.user ? tr`My account` : n}</button>`).join('') + `<button data-do="races">${tr`Enter a regatta`}</button><button data-do="close">${tr`Main menu`}</button>`;
  /** Draws the current page again in place, when something arrived from the register. */
  function fill() {
    if ($('site').hidden || !$('smain')) return;
    if (page === 'card' && !game.profile.photo) snap();
    const body = VIEW[page](); $('smain').innerHTML = `<h2>${esc(title())}</h2>${body}`;
    $('snav').querySelector('div').innerHTML = menu();
  }
  function show(p, a) {
    page = p; arg = a; const d = new Date();
    $('site').innerHTML = `<div id="page"><div id="sbar"><span>${d.toLocaleDateString(LANG.tag, { weekday: 'long' })} ${day(d)}</span><span>${tr`catspaw sailing online`}</span></div>
      <div id="shead">${LOGO}<div><strong>${tr`Catspaw Sailing`}</strong><span>${tr`Register of sailors, results and rankings`}</span></div></div><div id="snews"><b>${tr`NEWS`}</b><div><span>${news()}</span></div></div>
      <div id="scols"><nav id="snav" aria-label="${tr`Profile pages`}"><h4>${tr`Menu`}</h4><div>${menu()}</div><div id="sbox"><h4>${tr`Visitors`}</h4><p>${tr`You are visitor no.`}</p><span id="count">${String(game.visits).padStart(6, '0').split('').map(c => `<i>${c}</i>`).join('')}</span></div></nav>
      <div id="smain"></div></div><div id="sfoot"><p>${tr`Best viewed at 800 × 600 with a fair wind`}</p><p>${tr`Last updated ${day(d)}`}</p></div></div>`;
    fill(); $('site').scrollTop = 0;
    if (p === 'results') window.Reel?.list().then(() => { if (page === 'results' && !$('site').hidden) fill(); });
    if (p === 'account') O.recheck?.().catch(() => {});
  }
  const note = (t, good) => { const n = $('note'); if (n) n.innerHTML = t ? `<p class="${good ? 'good' : 'bad'}" role="alert">${esc(t)}</p>` : ''; };
  /** Runs something that talks to the server, with the buttons off while it does. */
  async function work(what, after) {
    const B = [...$('smain').querySelectorAll('button,input')]; B.forEach(b => b.disabled = true); note(tr`One moment...`, true); work.on = true;
    try {
      await what(); work.on = false; after();
    } catch (e) { work.on = false; console.warn('register:', e && e.code || e); B.forEach(b => b.disabled = false); note(O.say(e)); }
  }
  const LOOK = 3;                                                   // raise when the boat looks different, so saved photos are taken again
  function snap() { game.profile.photo = game.photo(); game.profile.look = LOOK; game.save(); }
  function save() {
    const v = k => $('f-' + k).value.trim(), p = game.profile, bad = FIELDS.find(([k]) => window.Words.rude(v(k)));
    if (bad) { note(tr`Please choose other words for: ${bad[1]}. Children play here too.`); $('f-' + bad[0]).focus(); return; }
    for (const [k, , m] of FIELDS) p[k] = v(k).slice(0, m);
    p.nat = p.nat.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3); p.num = p.num.replace(/\D/g, '').slice(0, 6);
    p.at = Date.now();
    game.view.setNumber(p.num || '218604', p.nat); snap(); show('card');
  }
  window.Clubhouse = {
    /** where: a page to open at, or 'join' for a new account. */
    open(g, where) {
      game = g; const S = $('site'); g.visits++;
      if (!g.profile.photo || g.profile.look !== LOOK) snap(); else g.save();
      S.hidden = false;
      if (where === 'join') { form = 'join'; where = 'account'; }
      show(VIEW[where] ? where : 'card');
      S.onclick = e => {
        const b = e.target.closest('[data-page],[data-do]');
        if (!b) return;
        if (b.dataset.page) {
          if (b.dataset.form) form = b.dataset.form;
          show(b.dataset.page, b.dataset.arg);
          (document.querySelector('#f-name') || document.querySelector('#snav [aria-current]')).focus({ preventScroll: true });
          return;
        }
        const a = b.dataset.do;
        if (a === 'week') { window.Clubhouse.close(); game.openRaces(); game.openBrief(window.Week.race().R.id, true); return; }
        if (a === 'who') return window.Shop.open(game, 'who');
        if (a === 'watch') return window.Reel.watch(+b.dataset.arg);
        if (a === 'photo') {
          snap(); $('snap').src = game.profile.photo;
        } else if (a === 'form') {
          form = b.dataset.arg; show('account');
        } else if (a === 'join') { game.profile.club = b.dataset.arg; game.profile.at = Date.now(); game.save(); fill(); }
        else if (a === 'blame') {
          naming = b.dataset.arg || ''; fill(); $('blform')?.querySelector('input').focus();
        } else if (a === 'confirm') work(() => O.confirm(), () => { fill(); note(tr`The link is on its way. Look among the unwanted messages too.`, true); });
        else if (a === 'logout') work(() => O.logout(), () => show('account')); else if (a === 'forgot') {
          const m = $('a-mail');
          if (!m.value || !m.checkValidity()) {
            note(tr`Type your email above first.`); m.focus();
          } else work(() => O.forgot(m.value), () => {
            fill(); note(tr`If there is an account with this email, a link to set a new password is on its way.`, true);
          });
        }
        else { this.close(); if (a === 'races') game.openRaces(); } };
      S.onchange = e => {
        if (e.target.id !== 'rig') return;
        game.setRig(e.target.value); game.profile.at = Date.now(); snap(); show('card');
        $('rig').focus({ preventScroll: true });
      };
      S.onsubmit = e => {
        e.preventDefault(); const v = id => $(id).value; if (e.target.id === 'sform') return save();
        if (e.target.id === 'delform')
          return work(() => O.remove(v('a-pass')), () => { form = 'login'; show('account'); note(tr`Your account has been deleted.`, true); });
        if (e.target.id === 'blform') {
          const r = O.find(arg), what = e.target.querySelector(':checked')?.value; naming = '';
          if (r) { window.Report.send({ uid: r.uid, ...r.raw }, what); O.unname(r.uid); fill(); }
          return;
        }
        if (form === 'join' && window.Words.rude(v('a-name'))) { note(tr`Please choose another name. Children play here too.`); $('a-name').focus(); return; }
        const mail = v('a-mail').trim(), pass = v('a-pass'), who = form === 'join' && v('a-name');
        work(() => form === 'join' ? O.join(who, mail, pass) : O.login(mail, pass), () => { form = 'login'; show(who ? 'card' : 'players'); });
      }; document.querySelector('#snav [aria-current]').focus({ preventScroll: true });
    },
    /** Something changed online. Never pulls a form away from someone who is typing. */
    refresh() {
      if (!game || work.on || $('site').hidden || page === 'edit' || page === 'privacy' || document.activeElement?.closest?.('#smain form')) return;
      if (!game.profile.photo || game.profile.look !== LOOK) snap();
      fill();
    },
    close() { $('site').hidden = true; $('site').innerHTML = ''; }
  };
})();
