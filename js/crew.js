/* The panel where the player chooses who sails their boat (js/looks.js knows the people). It uses the room and the boat of the shop (js/shop.js), but nothing here costs anything. */
(function () {
  'use strict';
  const PIC = 128, L = window.Looks, tones = () => L.SKIN.map((c, i) => [c, tr`Skin ${i + 1} of ${L.SKIN.length}, from light to dark`]);
  const NAME = { w: n => tr`Woman, face ${n}`, m: n => tr`Man, face ${n}` },
    hairs = () => [tr`Black#hair`, tr`Dark brown#hair`, tr`Brown#hair`, tr`Red#hair`, tr`Blond#hair`, tr`Grey#hair`];
  let G, S, box, ok = null, faces = {}, todo = [], target = null;

  /** What the profile says, or the sailor everybody begins with. */
  const who = g => L.clean(g.profile.who);
  /** Small pictures of the six, one with every frame. */
  function portrait(face) {
    const v = S.view, r = G.renderer, keep = v.who, e = new THREE.PerspectiveCamera(17, 1, .05, 9), was = r.getRenderTarget(),
      sky = S.scene.background, b = v.sailor.b.Head;
    v.crew(L.usual(face)); v.g.updateMatrixWorld(true);
    const head = b.bone.getWorldPosition(new THREE.Vector3()), q = b.bone.getWorldQuaternion(new THREE.Quaternion()),
      f = new THREE.Vector3(1, 0, 0).applyQuaternion(q).setY(0).normalize(), s = new THREE.Vector3(-f.z, 0, f.x);
    head.y += .055;
    e.position.copy(head).addScaledVector(f, .92).addScaledVector(s, .46 * -S.w).add(new THREE.Vector3(0, .02, 0));
    e.lookAt(head); e.updateMatrixWorld();
    const n = r.getPixelRatio(), size = r.getSize(new THREE.Vector2()), el = r.domElement, c = document.createElement('canvas');
    c.width = c.height = PIC; S.scene.background = new THREE.Color(0x9fb9ba);
    const view = Math.min(Math.floor(Math.min(size.x, size.y)), Math.ceil(PIC * 2 / n)); r.setRenderTarget(null);
    r.setViewport(0, 0, view, view); r.setScissor(0, 0, view, view); r.setScissorTest(true); r.render(S.scene, e);
    r.setScissorTest(false); r.setViewport(0, 0, size.x, size.y);
    c.getContext('2d').drawImage(el, 0, el.height - Math.round(view * n), Math.round(view * n), Math.round(view * n), 0, 0, PIC, PIC);
    r.setRenderTarget(was); S.scene.background = sky; v.crew(keep || L.FIRST);
    faces[face] = c.toDataURL('image/webp', .86);
    const i = box?.querySelector(`[data-v="${face}"] img`); if (i) { i.src = faces[face]; i.hidden = false; }
  }
  const row = (key, title, items) => `<fieldset data-k="${key}"><legend>${title}</legend><div role="radiogroup" aria-label="${title}">${items.join('')}</div></fieldset>`,
    one = (v, on, name, inside, extra = '') => `<button role="radio" data-v="${v}" aria-checked="${on}" tabindex="${on ? 0 : -1}" aria-label="${name}" title="${name}"${extra}>${inside}</button>`;
  function draw() {
    const w = who(G), dye = c => ` style="--dye:${c}"`;
    box.innerHTML = ok === false ? `<p>${tr`The other sailors could not be loaded. Check your connection and open this page again.`}</p>` : !L.ready ? `<p role="status">${tr`The sailors are coming aboard...`}</p>` :
      row('face', tr`Sailor#figure`, L.FACES.map(f => one(f, f === w.face, NAME[f[0]](f[1]), `<img alt="" width="${PIC}" height="${PIC}"${faces[f] ? ` src="${faces[f]}"` : ' hidden'}>`)))
      + row('skin', tr`Skin`, tones().map(([c, n], i) => one(i, i === w.skin, n, '', dye(c)))) + row('hair', tr`Hair colour`, hairs().map((n, i) => one(i, i === w.hair, n, '', dye(L.HAIR[i]))))
      + row('tied', tr`Hair`, [[false, tr`Short`], [true, tr`Tied back`]].map(([v, n]) => one(v, v === w.tied, n, n)));
  }
  /** A new face comes with the skin and hair that go with it, until the player has chosen those themselves. */
  function choose(key, v) {
    const p = G.profile, own = p.who && p.who.own, w = who(G);
    let n = { ...w, [key]: key === 'face' ? v : key === 'tied' ? v === 'true' : +v };
    if (key === 'face' && !own) n = L.usual(v);
    p.who = { ...L.clean(n), ...(own || key !== 'face' ? { own: true } : {}) }; p.at = Date.now(); p.look = 0; G.save(); G.dressed(); S.view.crew(p.who);
    const f = document.activeElement?.dataset?.v === v; draw(); if (f) box.querySelector(`[data-k="${key}"] [data-v="${v}"]`)?.focus({ preventScroll: true });
  }
  function open(game, room, panel) {
    G = game; S = room; S.view.crew(who(G)); if (box !== panel) {
      box = panel; box.onclick = e => { const b = e.target.closest('[data-v]'); if (b) choose(b.closest('[data-k]').dataset.k, b.dataset.v); };
      box.onkeydown = e => {
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], b = d && e.target.closest('[data-v]');
        if (!b) return;
        e.preventDefault(); const B = [...b.parentNode.children], n = B[(B.indexOf(b) + d + B.length) % B.length];
        n.focus(); choose(n.closest('[data-k]').dataset.k, n.dataset.v);
      };
    }
    ok = null; draw(); L.load(G).then(y => { ok = y; if (y && !todo.length) todo = L.FACES.filter(f => !faces[f]); draw(); });
  }
  /** Before the picture of this frame is drawn. */
  const frame = () => { if (todo.length && L.ready) portrait(todo.shift()); };
  window.Crew = { open, frame, who };
})();
