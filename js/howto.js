/* "How to sail": nine small cards, each with a drawing and a few sentences. Previous, Next, the arrow keys or a swipe turn them; the way out is always in sight. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), INK = '#102d38', RED = '#c8371b', D = Math.PI / 180;
  let at = 0, seen = false;

  /* ---------- drawing: 240 x 180, the wind always from the top ---------- */
  /** A boat from above. way: where the bow points, boom: how far the sail swings out, both in degrees to the right. */
  const boat = (x, y, way, boom, k = 1, slack = 0) => {
    const a = (180 - boom) * D, l = 25, q = [Math.sin(a) * l, -8 - Math.cos(a) * l],
      m = [q[0] / 2 + Math.cos(a) * -5 * Math.sign(boom || 1), (q[1] - 8) / 2 + Math.sin(a) * -5 * Math.sign(boom || 1)];
    const sail = slack
      ? `M0-8q${q[0] * .2 + 4} ${(q[1] + 8) * .2 + 3} ${q[0] * .4} ${(q[1] + 8) * .4}t${q[0] * .35} ${(q[1] + 8) * .35}t${q[0] * .25} ${(q[1] + 8) * .25}`
      : `M0-8Q${m[0]} ${m[1]} ${q[0]} ${q[1]}`;
    return `<g transform="translate(${x} ${y}) rotate(${way}) scale(${k})"><path d="M0-21C6-11 8.5 4 6 17H-6C-8.5 4-6-11 0-21Z" fill="#fff" stroke="${INK}" stroke-width="1.6"/><path d="${sail}" fill="none" stroke="${RED}" stroke-width="3.4" stroke-linecap="round"/></g>`;
  };
  const arrow = (d, col = INK, w = 3) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#ht-${col === INK ? 'i' : 'r'})"/>`;
  const wind = (...xs) => xs.map(x => arrow(`M${x} 6v18`, INK, 3.4)).join(''),
    word = (x, y, t, col = INK, s = 13) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${s}" font-weight="600" fill="${col}">${t}</text>`;
  const buoy = (x, y) => `<circle cx="${x}" cy="${y}" r="6.5" fill="#f0661f" stroke="${INK}" stroke-width="1.5"/>`,
    dash = d => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="1 6" stroke-linecap="round"/>`;
  const art = s => `<svg viewBox="0 0 240 180" aria-hidden="true"><defs><marker id="ht-i" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M0 0 8 4 0 8Z" fill="${INK}"/></marker><marker id="ht-r" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M0 0 8 4 0 8Z" fill="${RED}"/></marker></defs>${s}</svg>`;

  const touch = () => matchMedia('(pointer: coarse)').matches,
    key = (...ids) => window.Keys.none(ids[0]) ? '' : ids.map(i => `<kbd>${window.Keys.of(i)}</kbd>`).join(' ');
  const line = (name, col, t, ...ids) => `<li style="--c:${col}"><b>${name}</b><span>${t}</span><i class="keys">${key(...ids)}</i></li>`;

  const CARDS = [
    { name: tr`Where the wind comes from`, art: () => wind(36, 204) + `<path d="M120 172 60 101A93 93 0 0 1 180 101Z" fill="#e9a08c" opacity=".55"/>${word(120, 106, tr`no-go zone`, '#7d2412')}` + dash('M58 160 86 128M150 78 108 36') + buoy(100, 26) + boat(120, 150, 45, 10, .95) + `<g stroke="#4c7480" stroke-width="1.6" fill="none" stroke-linecap="round">${[[196, 120], [206, 128], [190, 134], [212, 138], [200, 144]].map(([x, y]) => `<path d="M${x} ${y}q4-4 8 0t8 0"/>`).join('')}</g>`,
      text: () => [
        tr`The wind blows from the top of the chart. Within about 40° of it a sail only shakes, so nobody can sail straight into the wind.`,
        tr`To get there, sail in a zigzag as close to it as you can.`, tr`Dark ruffled patches on the water are gusts.`
      ] },
    { name: tr`Steering`, art: () => wind(120) + boat(120, 96, 0, 20, 1.25) + arrow('M106 60Q84 40 58 48') + arrow('M134 60Q156 40 182 48') + `<path d="M62 158A120 120 0 0 1 178 158" fill="none" stroke="${INK}" stroke-width="3" opacity=".35"/><circle cx="120" cy="145" r="11" fill="${RED}" stroke="#fff" stroke-width="3"/>`,
      text: () => [
        touch()
          ? tr`Drag the red grip at the bottom. Let go, and the boat holds her course.`
          : tr`Steer with ${key('left')} ${key('right')}. Let go, and the boat holds her course.`,
        tr`The rudder brakes, so turn gently and not more often than you need to.`,
        touch()
          ? tr`In Settings you can also steer by tilting the phone, or with the tiller as on a real boat.`
          : tr`In Settings you can also steer with the tiller as on a real boat, where she turns the other way.`
      ] },
    { name: tr`The mainsheet`, art: () => wind(120) + boat(44, 88, 80, 74, 1.1, 1) + boat(120, 88, 80, 42, 1.1) + boat(196, 88, 80, 8, 1.1) + word(44, 146, tr`shakes`, '#7d2412') + word(120, 146, tr`just right`, '#0c5a68') + word(196, 146, tr`stalled`, '#7d2412') + `<g stroke="${INK}" stroke-width="1.6" fill="none" opacity=".55"><path d="M186 112c-9 1-9 9-2 9s6-7 1-6M170 116c-7 1-7 7-2 7s5-5 1-5"/></g>`,
      text: () => [
        tr`Let it out until the front of the sail shakes. Then pull it in until that just stops.` + ` <span class="keys">${key('in')} ${key('out')}</span>`,
        tr`Pulled in too far, the air leaves the sail and the boat slows down.`,
        tr`All the way in, the boom bends down until the two blocks meet. In very light wind leave a gap between them.`
      ] },
    { name: tr`The other ropes`, art: () => `<g transform="translate(18 6)"><path d="M86 146V172L106 170V146" fill="#8b979b" stroke="${INK}" stroke-width="1.4"/><path d="M8 138 198 140 192 154C150 161 60 161 26 153Z" fill="#fff" stroke="${INK}" stroke-width="1.6"/><path d="M62 140V4" stroke="${INK}" stroke-width="3.4"/><path d="M64 8C96 40 134 86 166 118L64 124Z" fill="#fff" stroke="${INK}" stroke-width="1.6"/><path d="M62 128 176 122" stroke="${INK}" stroke-width="3.4"/><path d="M64 138 92 127" stroke="#b3271d" stroke-width="5" stroke-linecap="round"/><path d="M57 138V104" stroke="#1f7a35" stroke-width="5" stroke-linecap="round"/><path d="M128 117.500 170 115" stroke="#1d5fb0" stroke-width="5" stroke-linecap="round"/></g>`,
      text: () => [
        `<ul class="ropes">${line(tr`Vang`, '#b3271d', tr`On in a strong wind, eased on a reach.`, 'vang+', 'vang-')}${line(tr`Cunningham`, '#1f7a35', tr`On in a strong wind. Off in light wind and downwind.`, 'cunningham+', 'cunningham-')}${line(tr`Outhaul`, '#1d5fb0', tr`Tight upwind and in a strong wind, eased on reaches and runs.`, 'outhaul+', 'outhaul-')}${line(tr`Daggerboard`, '#5d6b70', tr`Down upwind, part up on a run.`, 'board+', 'board-')}</ul>`,
        tr`Press the button under the speed, or the rope itself on the boat. Drag its handle down for more, up for less.`
      ] },
    { name: tr`Tacking and gybing`, art: () => wind(120) + `<path d="M120 34v138" stroke="${INK}" opacity=".18" stroke-width="2"/>` + dash('M22 104C40 74 52 62 60 58M60 58C70 62 88 78 100 104') + boat(22, 118, 45, 12, .8) + boat(60, 58, 0, 0, .8, 1) + boat(101, 118, 135 - 180, -12, .8) + word(60, 164, tr`tack`) + dash('M138 84C152 112 166 122 180 122M180 122C194 122 210 110 222 84') + boat(138, 72, 140, 70, .8) + boat(180, 124, 180, 0, .8) + boat(222, 72, 220, -70, .8) + word(180, 164, tr`gybe`),
      text: () => [
        tr`To tack, turn into the wind and keep turning until the bow is through it. Then let go.`,
        tr`To gybe, turn away from the wind until the boom swings across. Then let go.`,
        tr`She settles on the new side by herself. In a strong wind ease the mainsheet a little for a tack and pull it in again as she speeds up.`
      ] },
    { name: tr`Downwind`, art: () => wind(60, 180) + boat(60, 88, 180, 84, 1.15) + boat(180, 88, 196, 84, 1.15) + arrow('M154 40Q146 74 168 92T214 118', RED, 2.6) + word(60, 146, tr`straight run`) + word(180, 146, tr`by the lee`, '#0c5a68'),
      text: () => [
        tr`Let the sheet right out and lift the daggerboard part way.`,
        tr`Steer a little past dead downwind, and the wind crosses the sail from the back edge to the mast. That is sailing by the lee, and it is faster than a straight run.`,
        tr`Go too far, and the boom comes across.`
      ] },
    { name: tr`Your weight`, art: () => `<path d="M0 132q15-6 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0v48H0Z" fill="#8fb9bd"/><g transform="translate(120 122) rotate(7)"><path d="M-40-8H40L26 8Q0 14-26 8Z" fill="#fff" stroke="${INK}" stroke-width="1.6"/><path d="M0-8V-108" stroke="${INK}" stroke-width="3.4"/><path d="M0-104Q22-62 12-22" fill="none" stroke="${RED}" stroke-width="3.6"/><path d="M-22-12-52-26" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="M-52-26-72-46" stroke="#c8371b" stroke-width="11" stroke-linecap="round"/><circle cx="-80" cy="-55" r="8" fill="#e6b08c" stroke="${INK}" stroke-width="1.4"/></g>` + arrow('M10 26h36') + arrow('M50 92v26', RED),
      text: () => [
        tr`Leaning out keeps the boat flat, and a flat boat is a fast one. It happens by itself until you do it by hand.` + ` <span class="keys">${key('hike+', 'hike-')}</span>`,
        tr`In light wind, roll her through a tack: hold the roll button while the bow goes through the wind, and let go when the boom is across.` + ` <span class="keys">${key('roll')}</span>`,
        touch() || window.Keys.none('up') ? tr`After a capsize a button appears that rights the boat.` : tr`After a capsize ${key('up')} rights the boat.`
      ] },
    { name: tr`In a race`, art: () => wind(120) + boat(66, 118, 45, 12, 1.05) + boat(174, 118, -45, -12, 1.05) + dash('M84 98 116 62M156 98 126 62') + word(56, 164, tr`keeps clear`, '#7d2412') + word(182, 164, tr`right of way`, '#0c5a68'),
      text: () => [
        tr`Be just behind the line, at full speed, when the horn sounds for the start.`,
        tr`With the wind from the right side of your boat you have right of way over boats with the wind from the left. On the same side, the boat further downwind has it.`,
        touch()
          ? tr`If the shore is ahead and a boat is in the way of your tack, press the button and call “Room to tack!”. For a broken rule you do penalty turns.`
          : tr`If the shore is ahead and a boat is in the way of your tack, press ${key('hail')} and call “Room to tack!”. For a broken rule you do penalty turns.`
      ] },
    { name: tr`The screen helps`, art: () => `<g transform="translate(20 30)"><rect width="96" height="52" rx="6" fill="#fbfaf6" stroke="${INK}" stroke-opacity=".3"/><text x="10" y="22" font-size="13" font-weight="600" fill="${INK}">${tr`Vang`}</text><rect x="10" y="32" width="76" height="6" rx="3" fill="#cfd6d2"/><rect x="10" y="32" width="38" height="6" rx="3" fill="#b3271d"/><path d="M62 28v14" stroke="${INK}" stroke-width="4" stroke-linecap="round"/></g>` + arrow('M112 118Q92 112 84 82') + `<path d="M140 8C172 46 206 104 222 152L140 164Z" fill="#fff" stroke="${INK}" stroke-width="1.6"/><path d="M150 82h24M152 118h24" stroke="${RED}" stroke-width="4" stroke-linecap="round"/><path d="M150 90h24M152 126h24" stroke="#1f7a35" stroke-width="4" stroke-linecap="round"/>`,
      text: () => [
        tr`The dark tick on each button is the setting the coach suggests. “Set for me” sets them all.`,
        tr`Red and green telltales on the sail stream straight back when the air flows well.`,
        tr`Training teaches all of this step by step, in ${(window.LEVELS || []).length} levels.` + (touch()
          ? ''
          : ` <span class="keys">${tr`${key('view')} changes the view and ${key('pause')} pauses. You can change every key in Settings.`}</span>`)
      ] }
  ];

  function draw() {
    const C = CARDS[at], n = CARDS.length; $('hwh').textContent = C.name;
    $('hwbody').innerHTML = `<figure>${art(C.art())}</figure><div>${C.text().map(t => /^<ul/.test(t) ? t : `<p>${t}</p>`).join('')}</div>`;
    $('hwbody').scrollTop = 0;
    $('hwn').textContent = tr`${at + 1} of ${n}`; $('hwback').disabled = !at; $('hwnext').textContent = at === n - 1 ? tr`Got it` : tr`Next`;
  }
  const go = d => { if (at + d >= CARDS.length) return close(); at = Math.max(0, at + d); draw(); };
  function open() { if (!$('card').hidden) return close(); at = 0; draw(); $('card').hidden = false; $('hwnext').focus({ preventScroll: true }); }
  function close() {
    const had = $('card').contains(document.activeElement); $('card').hidden = true;
    if (had && window.game?.home) $('learn').focus({ preventScroll: true });
  }

  window.HowTo = {
    CARDS, open, close, go, /** The names of the keys have changed. */ again() { if (seen && !$('card').hidden) draw(); },
    boot() {
      seen = true; $('close').onclick = close; $('hwnext').onclick = () => go(1);
      $('hwback').onclick = () => { go(-1); if ($('hwback').disabled) $('hwnext').focus({ preventScroll: true }); };
      const c = $('card'); let x = null, y = 0;
      c.addEventListener('pointerdown', e => { x = e.pointerType === 'mouse' ? null : e.clientX; y = e.clientY; });
      c.addEventListener('pointerup', e => {
        if (x === null) return;
        const dx = e.clientX - x, dy = e.clientY - y; x = null;
        if (Math.abs(dx) > 46 && Math.abs(dx) > 1.6 * Math.abs(dy) && !(dx < 0 && at === CARDS.length - 1)) go(dx < 0 ? 1 : -1);
      });
      c.addEventListener('keydown', e => {
        const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!d) return;
        e.preventDefault(); e.stopPropagation();
        if (d < 0 || at < CARDS.length - 1) go(d);
      });
    }
  };
})();
