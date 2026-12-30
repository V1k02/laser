/* Steering with a thumb: a dial drawn straight on the water. A red grip runs on an arc, the boat below shows what the rudder really does, and the
 * ring outside turns with the bow: the no-go zone, the wind and the next mark. So the thumb always sees where the turn is taking it.
 * The grip follows the thumb and springs back to the middle; there, or let go, the sailor holds the course. Steering with the tiller (Settings, Sailing) it is the end
 * of the tiller itself. */
(() => {
  const P = window.Phys, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), D = Math.PI / 180, R = 150, OUT = 184, TURN = 46 * D, SHOW = 50 * D,
    SEE = 92 * D;     // px at size 1: the grip's arc, the ring; how far each reaches on the screen, and how much of the world the ring shows
  const W = 290, REACH = R * Math.sin(TURN), REST = .07, INK = '#0b3540', CLOTH = '#fbfaf6';
  /* gentle in the middle, where upwind sailing happens, and everything the rudder has at the end */
  const curve = x => x * (.55 + .45 * x * x);
  const back = v => { let x = v; for (let i = 0; i < 6; i++) x -= (curve(x) - v) / (.55 + 1.35 * x * x); return clamp(x, -1, 1); };

  const Helm = window.Helm = {
    x: 0, grab: 0, held: false, used: false, glow: 0, key: '', quiet: matchMedia('(prefers-reduced-motion: reduce)').matches,
    /** The thumb. Taken near the grip it does not jump; anywhere else on the dial the grip comes to the thumb. */
    attach(game, pad) {
      const at = e => {
        const r = pad.getBoundingClientRect();
        return (e.clientX - r.left - r.width / 2) / (REACH * Helm.size() * r.width / (pad.offsetWidth || r.width));
      };
      const put = v => { Helm.to = clamp(v, -1, 1); game.pad = Math.abs(Helm.to) < REST ? undefined : curve(Helm.to); };
      let id = null;
      pad.addEventListener('pointerdown', e => {
        if (id !== null) return; id = e.pointerId; pad.setPointerCapture(id); e.preventDefault();
        const x = at(e); Helm.grab = Math.abs(x - Helm.x) < .32 ? Helm.x - x : 0; Helm.held = Helm.used = true; put(x + Helm.grab);
      });
      pad.addEventListener('pointermove', e => { if (e.pointerId === id) put(at(e) + Helm.grab); });
      for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'])
        pad.addEventListener(k, e => { if (e.pointerId !== id) return; id = null; Helm.held = false; game.pad = undefined; });
    },
    size() { const c = document.getElementById('helm'); return (c.clientWidth || W) / W; },
    /** Each frame. Nothing is drawn again while nothing has moved. */
    draw(game, dt) {
      const el = document.getElementById('helm'), w = el.clientWidth; if (!w) return; const b = game.me, push = game.assist.push, quiet = Helm.quiet;
      const down = id => window.Keys.held(id, game.keys) ? 1 : 0,
        want = Helm.held
          ? Helm.to
          : push ? back(clamp(-b.ctl.tiller, -1, 1)) : game.pad !== undefined ? back(clamp(game.pad, -1, 1)) : .8 * (down('right') - down('left'));
      Helm.x += (want - Helm.x) * (1 - Math.exp(-dt * (Helm.held ? 32 : 14)));
      Helm.glow += ((Helm.held ? 1 : 0) - Helm.glow) * (1 - Math.exp(-dt * 14));
      const hint = !Helm.used && !quiet ? .5 + .5 * Math.sin(game.time * 3.4) : Helm.used ? 0 : 1, wind = !game.ui.hide.includes('air'),
        N = game.race && !game.race.done && game.nav, mark = N && N.dir !== null && N.dir !== undefined ? P.wrap(N.dir - b.heading) : null;
      const key = [
        Helm.x.toFixed(3), Helm.glow.toFixed(2), hint.toFixed(2), b.rudder.toFixed(2), b.heading.toFixed(3), b.twa.toFixed(2),
        mark && mark.toFixed(2), wind, push, w, devicePixelRatio
      ].join();
      if (key === Helm.key) return;
      Helm.key = key;
      const q = game.ctx('helm');
      if (!q) return;
      const g = q[0], s = w / W; g.scale(s, s); g.translate(W / 2, 10 + OUT); g.lineCap = 'round'; g.lineJoin = 'round';
      const on = (a, r) => [Math.sin(a) * r, -Math.cos(a) * r], arc = (r, a, z) => {
        g.beginPath(); g.arc(0, 0, r, a - Math.PI / 2, z - Math.PI / 2);
      }, fade = a => clamp((SHOW - Math.abs(a)) / (9 * D), 0, 1);

      /* the ring: the world around the bow, drawn a little tighter than it is, so that both close-hauled courses fit */
      const K = SHOW / SEE, ends = (c, o) => {
        const l = g.createLinearGradient(-OUT * Math.sin(SHOW), 0, OUT * Math.sin(SHOW), 0);
        for (const [t, k] of [[0, 0], [.13, 1], [.87, 1], [1, 0]]) l.addColorStop(t, `rgba(${c},${o * k})`);
        return l;
      };
      g.lineCap = 'butt'; g.lineWidth = 15; g.strokeStyle = ends('9,49,60', .4); arc(OUT, -SHOW, SHOW); g.stroke();
      if (wind) {
        const m = b.twa * K, a = Math.max(m - 40 * D * K, -SHOW), z = Math.min(m + 40 * D * K, SHOW);
        if (z > a) { g.strokeStyle = ends('226,82,44', .9); arc(OUT, a, z); g.stroke(); }
      }
      g.lineCap = 'round';
      const first = Math.ceil((b.heading - SEE) / (10 * D));
      for (let i = first; i * 10 * D < b.heading + SEE; i++) {
        const a = (i * 10 * D - b.heading) * K, big = i % 3 === 0; g.globalAlpha = fade(a) * (big ? .95 : .55);
        g.lineWidth = big ? 2 : 1.4; g.strokeStyle = CLOTH; g.beginPath(); g.moveTo(...on(a, OUT + (big ? 5 : 3)));
        g.lineTo(...on(a, OUT - (big ? 5 : 3))); g.stroke();
      }
      g.globalAlpha = 1;
      if (wind) for (const [a, d] of [[b.twa * K, 1], [P.wrap(b.twa + Math.PI) * K, -1]]) {       // it blows in at the one, out at the other
        if (Math.abs(a) > SHOW) continue;
        g.save(); g.rotate(a); g.translate(0, -OUT); g.scale(1, d); g.fillStyle = CLOTH; g.strokeStyle = INK;
        g.lineWidth = 2; g.beginPath(); g.moveTo(0, 11); g.lineTo(-8, -7); g.lineTo(0, -3.5); g.lineTo(8, -7);
        g.closePath(); g.stroke(); g.fill(); g.restore();
      }
      if (mark !== null) {
        const a = clamp(mark * K, -SHOW, SHOW), [x, y] = on(a, OUT); g.globalAlpha = Math.abs(mark * K) > SHOW ? .75 : 1;
        g.fillStyle = '#ff9a2e'; g.strokeStyle = CLOTH; g.lineWidth = 2.5; g.beginPath(); g.arc(x, y, 7, 0, 7);
        g.fill(); g.stroke(); g.globalAlpha = 1;
      }
      g.fillStyle = CLOTH; g.beginPath(); g.moveTo(0, -OUT + 10); g.lineTo(-5.5, -OUT + 18); g.lineTo(5.5, -OUT + 18);
      g.closePath(); g.fill();          // the bow

      /* the groove, and how far the helm is over */
      const a = Helm.x * TURN; g.lineWidth = 40; g.strokeStyle = 'rgba(251,250,246,.30)'; arc(R, -TURN, TURN); g.stroke();
      g.lineWidth = 37; g.strokeStyle = 'rgba(9,49,60,.62)'; arc(R, -TURN, TURN); g.stroke();
      g.strokeStyle = 'rgba(251,250,246,.5)'; g.lineWidth = 1.6;
      for (const t of [-1, -.5, 0, .5, 1]) {
        const l = t ? 4 : 8; g.beginPath(); g.moveTo(...on(t * TURN, R + l)); g.lineTo(...on(t * TURN, R - l)); g.stroke();
      }
      if (Math.abs(a) > .01) { g.lineWidth = 6; g.strokeStyle = 'rgba(251,250,246,.9)'; arc(R, Math.min(0, a), Math.max(0, a)); g.stroke(); }
      if (hint)
        for (const d of [-1, 1])
          for (const i of [0, 1]) {
            const [x, y] = on(d * (15 + i * 5 + hint * 2) * D, R); g.save(); g.translate(x, y); g.rotate(d * (15 + i * 5) * D);
            g.globalAlpha = (i ? .5 : .95) * (.45 + .55 * hint); g.strokeStyle = CLOTH; g.lineWidth = 3; g.beginPath();
            g.moveTo(-3 * d, -6); g.lineTo(3 * d, 0); g.lineTo(-3 * d, 6); g.stroke(); g.restore();
          }

      if (push) Helm.stick(g, a); else Helm.boat(g, b);
      Helm.grip(g, ...on(a, R), a);
    },
    /** The boat from above. Her rudder moves as the real one does: the other way from the bow. */
    boat(g, b) {
      g.save(); g.translate(0, -OUT + 97); g.fillStyle = CLOTH; g.strokeStyle = INK; g.lineWidth = 2;
      g.save(); g.translate(0, 27); g.rotate(-b.rudder); g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 13);
      g.strokeStyle = 'rgba(9,49,60,.55)'; g.lineWidth = 7; g.stroke(); g.strokeStyle = '#ff7a4d'; g.lineWidth = 4;
      g.stroke(); g.restore();
      g.beginPath(); g.moveTo(0, -31); g.bezierCurveTo(8, -20, 11.5, -6, 11, 5); g.bezierCurveTo(10.8, 14, 9.5, 21, 8, 27);
      g.lineTo(-8, 27); g.bezierCurveTo(-9.5, 21, -10.8, 14, -11, 5); g.bezierCurveTo(-11.5, -6, -8, -20, 0, -31);
      g.closePath(); g.stroke(); g.fill();
      g.fillStyle = 'rgba(16,45,56,.20)'; g.beginPath(); g.roundRect(-5, 1, 10, 18, 4); g.fill(); g.strokeStyle = INK;
      g.lineWidth = 2; g.beginPath(); g.moveTo(0, -7); g.lineTo(0, -4); g.stroke();
      g.save(); g.translate(0, 27); g.rotate(-b.rudder); g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -19);
      g.stroke(); g.restore(); g.restore();
    },
    /** Steering as on the water: the grip is the end of the tiller itself. */
    stick(g, a) {
      g.save(); g.rotate(a); const c = g.createLinearGradient(-7, 0, 7, 0); c.addColorStop(0, '#0d1b21');
      c.addColorStop(.38, '#4b6068'); c.addColorStop(.6, '#1a2b32'); c.addColorStop(1, '#0a161b');
      g.fillStyle = c; g.strokeStyle = 'rgba(251,250,246,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-6.5, 0);
      g.lineTo(-4.5, -R); g.lineTo(4.5, -R); g.lineTo(6.5, 0); g.closePath(); g.stroke(); g.fill(); g.restore();
    },
    grip(g, x, y, a) {
      const k = Helm.glow, r = 21 + 3 * k; g.save(); g.translate(x, y);
      if (k > .01) { g.fillStyle = `rgba(251,250,246,${(.26 * k).toFixed(3)})`; g.beginPath(); g.arc(0, 0, r + 9 * k, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(4,30,38,.38)'; g.beginPath(); g.arc(0, 3, r + 2.5, 0, 7); g.fill(); g.fillStyle = CLOTH;
      g.beginPath(); g.arc(0, 0, r + 2.5, 0, 7); g.fill();
      const c = g.createRadialGradient(-r * .35, -r * .45, r * .1, 0, 0, r); c.addColorStop(0, '#ef6a41');
      c.addColorStop(.55, '#d0431c'); c.addColorStop(1, '#b03310'); g.fillStyle = c; g.beginPath();
      g.arc(0, 0, r, 0, 7); g.fill();
      g.rotate(a); g.lineWidth = 2.4;
      for (const d of [-6, 0, 6]) {
        const l = d ? 5.5 : 7.5; g.strokeStyle = 'rgba(94,22,2,.45)'; g.beginPath(); g.moveTo(d + 1.2, -l + 1);
        g.lineTo(d + 1.2, l + 1); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.94)'; g.beginPath(); g.moveTo(d, -l);
        g.lineTo(d, l); g.stroke();
      }
      g.restore();
    }
  };
  Helm.curve = curve; Helm.back = back;
})();
