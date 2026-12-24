/* The profile: the player's page on a sailing association website that has not been redesigned since 2003.
   Everything on it comes from this browser: races sailed, best times and training stars. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const time = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, day = d => { d = new Date(d); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; };
  const PAGES = [['card', "Sailor's card"], ['results', 'Results'], ['ranking', 'Ranking'], ['records', 'Best times'], ['training', 'Training record'], ['edit', 'Edit my details']];
  const LOGO = '<svg viewBox="0 0 120 84" aria-hidden="true"><circle cx="92" cy="17" r="12"/><path d="M6 36c9-8 18-8 27 0s18 8 27 0 18-8 27 0 18 8 27 0M18 54c8-7 16-7 24 0s16 7 24 0 16-7 24 0M32 71c7-6 14-6 21 0s14 6 21 0"/></svg>';
  const FIELDS = [['name', 'Name', 40], ['club', 'Club', 40], ['nat', 'Country letters', 6], ['num', 'Sail number', 12], ['motto', 'About me', 120]];
  const RIG = { 7: '7.06 m² sail. The fastest, and hard work above 15 knots.', 6: '5.76 m² sail. Good in most winds.', 4: '4.70 m² sail. The easiest in strong wind, slow in light wind.' };
  let game, page;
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
      return `<form id="sform" autocomplete="off"><table><tbody>${FIELDS.map(([k, n, m]) => `<tr><th><label for="f-${k}">${n}</label></th><td><input id="f-${k}" maxlength="${m}" value="${esc(game.profile[k] || '')}"${k === 'num' ? ' inputmode="numeric" placeholder="218604"' : k === 'nat' ? ' placeholder="SVK" autocapitalize="characters"' : ''}></td></tr>`).join('')}</tbody></table><button class="old" type="submit">Save</button><button class="old" type="button" data-page="card">Cancel</button></form><p>Country letters and sail number appear on your sail. Your details stay in this browser and are not sent anywhere.</p>`;
    }
  };
  function news() { const G = game.log, L = G[G.length - 1]; return L ? `${esc(name())} finished ${nth(place(L))} at ${esc((raceOf(L.r) || { name: L.r }).name)} in ${time(L.t)}` : 'Welcome aboard! Entries are open for all regattas'; }
  function show(p) {
    page = p; const d = new Date(); $('site').innerHTML = `<div id="page"><div id="sbar"><span>${d.toLocaleDateString('en-GB', { weekday: 'long' })} ${day(d)}</span><span>catspaw sailing online</span></div>
      <div id="shead">${LOGO}<div><strong>Catspaw Sailing</strong><span>Register of sailors, results and rankings</span></div></div><div id="snews"><b>NEWS</b><div><span>${news()}</span></div></div>
      <div id="scols"><nav id="snav" aria-label="Profile pages"><h4>Menu</h4><div>${PAGES.map(([k, n]) => `<button data-page="${k}"${k === p ? ' aria-current="page"' : ''}>${n}</button>`).join('')}<button data-do="races">Enter a regatta</button><button data-do="close">Main menu</button></div><div id="sbox"><h4>Visitors</h4><p>You are visitor no.</p><span id="count">${String(game.visits).padStart(6, '0').split('').map(c => `<i>${c}</i>`).join('')}</span></div></nav>
      <div id="smain"><h2>${PAGES.find(q => q[0] === p)[1]}</h2>${VIEW[p]()}</div></div><div id="sfoot"><p>Best viewed at 800 × 600 with a fair wind</p><p>Last updated ${day(d)}</p></div></div>`;
    $('site').scrollTop = 0;
  }
  const LOOK = 2;                                                   // raise when the boat looks different, so saved photos are taken again
  function snap() { game.profile.photo = game.photo(); game.profile.look = LOOK; game.save(); }
  function save() {
    const v = k => $('f-' + k).value.trim(), p = game.profile; for (const [k, , m] of FIELDS) p[k] = v(k).slice(0, m); p.nat = p.nat.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3); p.num = p.num.replace(/\D/g, '').slice(0, 6);
    game.view.setNumber(p.num || '218604', p.nat); snap(); show('card');
  }
  window.Clubhouse = {
    open(g) {
      game = g; const S = $('site'); g.visits++; if (!g.profile.photo || g.profile.look !== LOOK) snap(); else g.save(); S.hidden = false; show('card');
      S.onclick = e => { const b = e.target.closest('[data-page],[data-do]'); if (!b) return; if (b.dataset.page) { show(b.dataset.page); (document.querySelector('#f-name') || document.querySelector('#snav [aria-current]')).focus({ preventScroll: true }); return; } const a = b.dataset.do; if (a === 'photo') { snap(); $('snap').src = game.profile.photo; } else { this.close(); if (a === 'races') game.openRaces(); } };
      S.onchange = e => { if (e.target.id !== 'rig') return; game.setRig(e.target.value); snap(); show('card'); $('rig').focus({ preventScroll: true }); };
      S.onsubmit = e => { e.preventDefault(); save(); }; document.querySelector('#snav [aria-current]').focus({ preventScroll: true });
    },
    close() { $('site').hidden = true; $('site').innerHTML = ''; }
  };
})();
