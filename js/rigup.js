/* "Rig the boat": an exercise in the boat parts. Everything is taken off the boat, and the player puts it back in an order that works.
 * Any step is right as soon as what it needs is done, as on a real boat park; a wrong one says what is missing.
 * The order is that of a sailor who does it every week, checked against the class manual and the rigging sheets of sailing clubs. The boom lies on the stern until the vang holds it on its pin
 * (one club takes it off in just the reverse order), and the rudder travels under the traveller and is hung on in the water. Some sheets lead the outhaul before the strap, or hang the rudder on ashore: both work. */
(function () {
  'use strict';
  const P = window.Phys, { clamp, lerp, D } = P, $ = id => document.getElementById(id), V = (x, y, z) => new THREE.Vector3(x, y, z);
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches, ease = t => t * t * (3 - 2 * t);
  /* needs: what has to be done before. early: why it cannot be done yet. from: where the part comes from, metres. look: middle of the picture, its size, bearing and height of the eye. */
  const STEPS = [
    { id: 'joint', name: tr`Join the two halves of the mast`, needs: [], look: [[-1.2, -.3, -1.0], [7, 3], -118, 34],
      say: tr`The upper half slides into the lower one until the two marks line up. Wipe the joint clean first: with sand in it, the halves get stuck.` },
    { id: 'sail', name: tr`Slide the sail over the mast`, needs: ['joint'], look: [[-1.2, -.3, -1.6], [7, 4], -118, 44], early: tr`The sleeve goes over the whole mast in one go. Join the two halves first.`,
      say: tr`Put the battens in first, thin end toward the mast. Then pull the sleeve over the mast until the tip sits right in the closed end at the top.` },
    { id: 'up', name: tr`Stand the mast in the boat`, needs: ['sail'], look: [[-.35, 2.62, 0], [7.6, 5.4], -128, 10], early: tr`The sleeve is closed at the top, and nobody can reach up there once the mast stands. Do everything that belongs on the mast first.`,
      say: tr`Turn the bow into the wind and look up for power lines. Wipe the sand out of the mast step, lift the mast upright and lower it straight down. Hook on the thin cord that holds it, so that it cannot fall out in a capsize.` },
    { id: 'boom', name: tr`Put the boom on the mast`, needs: ['up'], from: [-1.1, .3, -.5], look: [[-.8, 1.0, 0], [4.4, 3], -122, 16], early: tr`The boom goes on a pin low down on the mast. The mast has to stand in the boat first.`,
      say: tr`Only its front end goes on, onto the pin on the mast. Lay the other end on the back of the boat. It stays there for now.` },
    { id: 'vang', name: tr`Attach the vang`, needs: ['boom'], from: [0, -.1, -.7], look: [[.7, .7, 0], [2.4, 1.8], -112, 10], early: tr`The vang goes between the mast and the boom. There is no boom yet.`,
      say: tr`Clip the lower end to the mast and push the upper end into its slot under the boom. From now on it keeps the boom from slipping off its pin. Leave it loose, so that you can still lift the boom.` },
    { id: 'strap', name: tr`Strap the sail to the boom`, needs: ['vang'], from: [0, .1, -.4], wait: .6, look: [[-.9, 1.0, 0], [3.4, 2.4], -128, 14], early: tr`First the boom has to be on the mast with the vang on it. Without the vang it can slip off its pin when you lift it.`,
      say: tr`Lift the back end of the boom up to the corner of the sail. Put the Velcro strap around the boom and through the ring in that corner, close, but loose enough to slide.` },
    { id: 'outhaul', name: tr`Rig the outhaul`, needs: ['vang'], from: [-.3, .2, -.5], look: [[-1.0, 1.05, 0], [2.6, 1.8], -122, 22], early: tr`The outhaul runs along the boom to the back corner of the sail. First the boom has to be on the mast with the vang on it.`,
      say: tr`Lead it from the end of the boom through the ring in the corner of the sail and back. Check that it is not caught under the strap. You can also do this before the strap. Both ways work.` },
    { id: 'cunningham', name: tr`Thread the cunningham`, needs: ['boom'], from: [.4, .1, -.6], look: [[.9, .85, 0], [2.2, 1.7], -84, 14], early: tr`The cunningham pulls the front corner of the sail down past the boom. Fit the boom first.`,
      say: tr`Lead it through the ring in the front corner of the sail and down beside the boom. Leave it loose until it is windy.` },
    { id: 'sheet', name: tr`Run the mainsheet`, needs: ['strap', 'outhaul', 'cunningham'], from: [0, .5, -.6], look: [[-.9, .8, 0], [3.8, 2.4], -138, 18], early: tr`Leave the mainsheet until near the end. Once it is on, the boom cannot swing freely, and the wind can push the boat off its trolley.`,
      say: tr`Lead it through the blocks on the boom and the traveller to the block in the cockpit, and tie a knot in its end. Pull the traveller tight. Keep the bow into the wind, because from now on the sail can pull.` },
    { id: 'rudder', name: tr`Put the rudder under the traveller`, needs: ['sheet'], from: [-.7, .35, 0], look: [[-1.7, .3, 0], [2.6, 1.8], -148, 30], early: tr`The tiller goes under the traveller. That rope has to be led and tight first.`,
      say: tr`Lay it on the back of the boat with the tiller under the traveller. There it cannot slide off on the way to the water, and the blade cannot hit the ground. You hang it on when the boat floats.` },
    { id: 'plug', name: tr`Close the drain plug and the bailer`, needs: [], look: [[-1.5, .15, 0], [2.4, 1.6], -160, 34], lit: 'bailer',
      say: tr`Screw the plug into the hole in the stern and close the bailer in the cockpit floor. If a hole stays open, water runs into the hull, and you only notice when the boat gets heavy.` },
    { id: 'launch', name: tr`Roll the boat into the water`, needs: ['plug', 'rudder'], look: [[-.35, 2.2, 0], [7.6, 5.6], -120, 10], early: tr`Everything is harder on the water. Finish the boat on land first: mainsheet, rudder under the traveller and drain plug.`,
      say: tr`Put on your life jacket, look at the forecast and tell somebody on shore where you are going. Then roll the boat in, bow into the wind, until it floats off the trolley.` },
    { id: 'board', name: tr`Slide the daggerboard in`, needs: ['launch'], from: [0, .9, 0], look: [[.2, .3, 0], [3.4, 2.4], -112, 12], early: tr`The boat stands on its trolley, so there is no room for the daggerboard under it. It goes in when the boat floats.`,
      say: tr`Slide it in partly and hook on its elastic cord, so that it stays where you put it and cannot float away. When the water is deep enough, push it right down.` },
    { id: 'hang', name: tr`Hang on the rudder`, needs: ['launch'], look: [[-1.9, .3, 0], [2.6, 1.8], -148, 18], early: tr`The rudder waits under the traveller until the boat floats, so that the blade cannot hit the ground.`,
      say: tr`Slide it back and hang it on the two pins at the stern until the clip snaps over, so that it cannot come off in a capsize. The tiller stays under the traveller. Push the blade down when the water is deep enough. You can also do this on land if the blade stays up.` }
  ];
  const LAND = -.53;                                                // the grass under the trolley
  const TILL = .335, FORE = .45;                                    // the tiller, metres up; how far forward the rudder lies while it waits
  const TIME = { up: 2.6, launch: 2.2, strap: 2.4, hang: 2 };       // seconds, others 1.3
  /** Where the mast lies before it stands: beside the boat, with its foot at the bow, turned so that the sail lies flat. */
  const lying = () => ({
    p: V(1.9, LAND + .05, -.95),
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)))
  });

  class RigUp {
    /** S: the room and the boat of js/parts.js. */
    constructor(S) { this.S = S; this.done = []; this.t = {}; this.missed = 0; this.age = 0; this.lay(S.view); this.ask(); }
    /** Puts every part into a holder of its own, so that it can be moved and hidden. The holders stay, but do nothing once everything is on. */
    lay(v) {
      const S = this.S; if (S.holders) { this.H = S.holders; this.extra = S.extra; this.half = S.half; return; }
      const H = this.H = S.holders = {}, put = (id, ...objects) => {
        for (const o of objects) {
          const L = H[id] ||= []; let g = L.find(q => q.parent === o.parent);
          if (!g) { g = new THREE.Group(); o.parent.add(g); L.push(g); }
          g.add(o);
        }
      }, r = n => v.rope[n].mesh, w = v.hw;
      put('mast', v.mast, v.vaneMount, v.vane); put('sail', v.sail, v.sleeve.mesh, r('leech'), ...v.tales.flatMap(q => [q.m, q.thru]), ...v.rings);
      put('boom', v.boom, w.aft, w.fwd); put('strap', r('clew')); put('outhaul', r('out1'), r('out2'), w.out1, w.out2, w.out3);
      put('vang', r('vang1'), r('vang2'), w.vfit, w.key, w.casc);
      put('cunningham', r('cun1'), r('cun2'), w.cunUp, w.cunLow);
      put('sheet', r('sheet'), r('trav'), w.trav, w.trav2); put('rudder', v.rudder, v.ext); put('board', v.board, r('hold'));
      /* the two halves of the mast share the corners of the whole one */
      const half = this.half = S.half = { whole: [], low: new THREE.Group(), top: new THREE.Group() };
      v.mast.add(half.low, half.top);
      v.mast.traverse(o => { if (o.isMesh && !o.userData.part) half.whole.push(o); });
      for (const o of half.whole) {
        const I = o.geometry.index, y = o.geometry.attributes.position;
        const cut = up => {
          const idx = [];
          for (let t = 0; t < I.count; t += 3) if (y.getY(I.getX(t)) > 2.82 === up) idx.push(I.getX(t), I.getX(t + 1), I.getX(t + 2));
          const g = new THREE.BufferGeometry();
          for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]);
          g.setIndex(idx);
          return g;
        };
        for (const [g, up] of [[half.low, false], [half.top, true]]) {
          const m = new THREE.Mesh(cut(up), o.material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
          m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); g.add(m);
        }
      }
      /* the trolley, and the water it rolls into */
      const steel = new THREE.MeshStandardMaterial({ color: 0xb9c0c2, roughness: .4, metalness: .6 }),
        trolley = window.Beach.trolley(steel, new THREE.MeshStandardMaterial({ color: 0x1d2022, roughness: .9 }));
      trolley.position.set(-.15, LAND, 0);
      const soft = from => {
        const c = document.createElement('canvas'), g = c.getContext('2d'), f = g.createRadialGradient(128, 128, 0, 128, 128, 128);
        c.width = c.height = 256; f.addColorStop(0, '#fff'); f.addColorStop(from, '#fff'); f.addColorStop(1, '#000');
        g.fillStyle = f; g.fillRect(0, 0, 256, 256);
        return new THREE.CanvasTexture(c);
      };
      const disc = (color, roughness, order, edge) => {
        const m = new THREE.Mesh(new THREE.CircleGeometry(7, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness, transparent: true, alphaMap: soft(edge), depthWrite: false }));
        m.renderOrder = order; m.receiveShadow = true; m.position.x = -.8; S.scene.add(m);
        return m;
      };
      const water = disc(0x2c8fa6, .22, 3, .35), grass = disc(0x4f7a35, 1, -1, .3); S.scene.add(trolley); this.extra = S.extra = { trolley, water, grass };
      const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 512;
      g.fillStyle = 'rgb(168,176,140)'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 26000; i++) {
        const v = 150 + 105 * Math.random(); g.fillStyle = `rgb(${v * .95},${v},${v * .8})`;
        g.fillRect(Math.random() * 512, Math.random() * 512, 2, 3 + 5 * Math.random());
      }
      grass.material.map = new THREE.CanvasTexture(c);
      Object.assign(grass.material.map, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
      grass.material.map.repeat.set(5, 5);
    }
    next() { return STEPS.filter(s => !this.done.includes(s.id)); }
    can(s) { return s.needs.every(n => this.done.includes(n)); }
    /** Three to choose from: the usual next step and two that cannot be done yet, if there are any. */
    ask() {
      const left = this.next(), right = left.find(s => this.can(s)); this.now = null; this.wrong = []; if (!right) return;
      const no = left.filter(s => !this.can(s)), n = this.done.length,
        two = no.length > 2 ? [no[n * 5 % Math.min(4, no.length)], no[(n * 5 + 1 + n % 2) % Math.min(4, no.length)]] : no,
        L = [...new Set(two)].filter(s => s !== right).slice(0, 2);
      if (!no.length) L.push(...left.filter(s => s !== right).slice(0, 1));                 // afloat: either may come first
      L.splice(n * 7 % 3 % (L.length + 1), 0, right); this.options = L;
    }
    pick(id) {
      const s = STEPS.find(q => q.id === id);
      if (this.now || !s) return;
      if (!this.can(s)) { if (!this.wrong.length) this.missed++; this.wrong.push(id); return false; }
      this.done.push(id); this.t[id] = RM ? 1 : 0; this.now = s; return true;
    }
    get over() { return this.done.length === STEPS.length && !this.now; }
    get aim() {
      const s = this.now || (this.over ? STEPS.find(q => q.id === 'launch') : this.done.length ? STEPS.find(q => q.id === this.done[this.done.length - 1]) : STEPS[0]);
      return s.look;
    }
    /** How far a step has got: 0 not begun, 1 finished. */
    at(id) { return this.t[id] === undefined ? 0 : ease(clamp(this.t[id], 0, 1)); }
    /** The boat as it stands there: nothing pulls on it. */
    pose(b, want) {
      const on = this.done.includes('sheet'), tied = clamp(this.at('strap') / .6, 0, 1), boom = this.done.includes('boom');
      Object.assign(want, { vang: .08, cunningham: 0, outhaul: .35, sheet: .5, tiller: .5, board: this.at('board') * .55 });
      b.load = .05; const swing = (on ? .05 : .09) * Math.sin(this.age * 1.3) + .03 * Math.sin(this.age * 2.9); b.aws = 3;
      /* until the strap holds them together, the boom lies on the stern and the sail swings above it */
      b.boom = boom ? lerp(.07, swing, tied) : swing; this.S.view.loose = tied < 1 ? { lay: boom ? 1 - tied : 0, swing: (2.2 * swing - (boom ? .07 : 0)) * (1 - tied) } : null;
      b.awa = .15 * Math.sin(this.age * .7);
      for (const q of b.st) q.fill = this.done.includes('up') ? .35 : .15;
    }
    tick(dt) {
      this.age += dt;
      for (const id in this.t) this.t[id] = Math.min(1, this.t[id] + dt / (TIME[id] || 1.3));
      const H = this.H, v = this.S.view, E = this.extra, off = V(0, 0, 0), LIE = this.lie ||= lying(), FOOT = V(1.12, .02, 0);
      const show = (id, on) => {
        for (const g of H[id]) g.visible = on;
      }, up = this.at('up'), q = LIE.q.clone().slerp(new THREE.Quaternion(), clamp(up * 1.5, 0, 1)), foot = LIE.p.clone().lerp(FOOT, clamp(up * 1.25 - .25, 0, 1));
      foot.y += 1.15 * Math.sin(Math.PI * clamp(up * 1.02, 0, 1)) ** .8;
      for (const s of STEPS)
        if (s.from) {
          const w = s.wait || 0, k = 1 - ease(clamp(((this.t[s.id] || 0) - w) / (1 - w), 0, 1)); show(s.id, this.t[s.id] !== undefined && this.t[s.id] >= w);
          for (const g of H[s.id]) g.position.set(s.from[0] * k, s.from[1] * k, s.from[2] * k);
        }
      this.stow();
      off.copy(foot).sub(FOOT.clone().applyQuaternion(q));
      for (const id of ['mast', 'sail']) for (const g of H[id]) { g.quaternion.copy(q); g.position.copy(off); }
      show('sail', this.t.sail !== undefined); const far = 1 - this.at('sail'); for (const g of H.sail) g.position.add(V(0, 6.4 * far, 0).applyQuaternion(q));
      const F = this.half; for (const o of F.whole) o.visible = false; F.low.visible = F.top.visible = true; F.top.position.y = 1.1 * (1 - this.at('joint'));
      v.vaneMount.visible = v.vane.visible = up > 0;
      this.turnBlade(1 - Math.min(this.at('board'), this.at('hang'))); const go = this.at('launch'); E.trolley.visible = go < 1;
      E.trolley.position.x = -.15 - 3.4 * go; E.water.material.opacity = .72 * go; E.water.visible = go > 0;
      E.water.position.y = lerp(LAND, .0, go);
      E.grass.visible = go < 1; E.grass.material.opacity = 1 - go; E.grass.position.y = LAND; this.S.floor.visible = false;
      for (const m of E.trolley.children) if (m.material.transparent = go > 0) m.material.opacity = 1 - go;
    }
    /** The rudder waits flat on the stern, turned about its tiller, which lies under the traveller. Then it goes back and up onto its pins. */
    stow() {
      const h = this.at('hang'), q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2 * (1 - ease(clamp(h * 1.6 - .3, 0, 1)))), out = Math.sin(Math.PI * h);
      const p = V(0, TILL, 0).sub(V(0, TILL, 0).applyQuaternion(q)).add(V(FORE * (1 - h) - .16 * out, .10 * out, 0));
      for (const g of this.H.rudder) { g.quaternion.copy(q); g.position.add(p); }
      this.S.view.ext.quaternion.setFromUnitVectors(V(1, 0, 0), V(1, -.02, .2).normalize().applyQuaternion(q.clone().invert()));      // nobody holds the extension: it lies forward beside the mainsheet block
    }
    /** The rudder blade turns about the bolt in the rudder head. k: 1 is up, 0 is down. */
    turnBlade(k) {
      const L = this.S.blade ||= (() => {
        const L = [];
        this.S.view.rudder.traverse(o => {
          if (o.isMesh && !o.userData.part && o.material.name === 'Foil') {
            const g = new THREE.Group(); g.position.set(-.103, .216, 0); o.parent.add(g); g.add(o); o.position.sub(g.position);
            L.push(g);
          }
        });
        return L;
      })();
      for (const g of L) g.rotation.z = -1.75 * k;
    }
    /** Everything back in its place for the boat parts. */
    end() {
      for (const id in this.H) for (const g of this.H[id]) { g.visible = true; g.position.set(0, 0, 0); g.quaternion.identity(); }
      for (const o of this.half.whole) o.visible = true;
      this.half.low.visible = this.half.top.visible = false;
      this.S.view.vaneMount.visible = this.S.view.vane.visible = true; this.S.view.loose = null; this.turnBlade(0);
      for (const k in this.extra) this.extra[k].visible = false;
      this.S.floor.visible = true;
    }

    /* ---------- the panel ---------- */
    html() {
      const n = this.done.length, N = STEPS.length, s = this.now;
      if (this.over)
        return `<h3 tabindex="-1">${tr`Ready to sail`}</h3><p>${this.missed ? tr`${N - this.missed} of ${N} steps right at the first try.` : tr`Every step right at the first try.`}</p><p>${tr`When you come back, take everything off in the opposite order, rinse it with fresh water and let the boat drain.`}</p><div class="rigs"><button data-go="land">${tr`Next: leave the beach`}</button><button data-go="again">${tr`Rig it again`}</button></div>`;
      if (s) return `<h3 tabindex="-1">${s.name}</h3><p class="ok">${tr`Right.`}</p><p>${s.say}</p>`;
      const last = this.wrong.length && STEPS.find(q => q.id === this.wrong[this.wrong.length - 1]);
      return `<h3 tabindex="-1">${n ? tr`What comes next?` : tr`Where do you begin?`}</h3><p>${n ? tr`Step ${n + 1} of ${N}` : tr`The boat stands on its trolley and the mast lies beside it on the grass. Put everything together in an order that works.`}</p><div class="rigs">${this.options.map(o => `<button data-step="${o.id}"${this.wrong.includes(o.id) ? ' class="no" disabled' : ''}>${o.name}</button>`).join('')}</div><p class="why" role="status">${last ? `<b>${tr`Not yet.`}</b> ${last.early}` : ''}</p>`;
    }
  }
  window.RigUp = Object.assign(RigUp, { STEPS });
})();
