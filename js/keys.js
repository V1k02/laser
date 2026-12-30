/* The keys: what each one does, what is printed on it, and the page in Settings where the player changes them. A key is known by its place on the keyboard (KeyboardEvent.code). */
(function () {
  'use strict';
  const ACTIONS = [
    [tr`Steering`, [['left', tr`Steer left`, 'ArrowLeft', 'KeyA'], ['right', tr`Steer right`, 'ArrowRight', 'KeyD']]],
    [
      tr`Mainsheet, or the rope you clicked`,
      [['in', tr`Pull in`, 'KeyW', 'ArrowUp'], ['out', tr`Let out`, 'KeyS', 'ArrowDown'], ['back', tr`Back to the mainsheet`, 'Space']]
    ],
    [
      tr`Body`,
      [
        ['lean', tr`Hike while held`, 'ShiftLeft', 'ShiftRight'], ['hike+', tr`Move further out`, 'KeyE'], ['hike-', tr`Move in`, 'KeyQ'],
        ['roll', tr`Roll, or push the boom out`, 'KeyX']
      ]
    ],
    [
      tr`Each rope directly`,
      [
        ['vang+', tr`Vang on#key`, 'KeyR'], ['vang-', tr`Vang off#key`, 'KeyF'], ['cunningham+', tr`Cunningham on#key`, 'KeyT'],
        ['cunningham-', tr`Cunningham off#key`, 'KeyG'], ['outhaul+', tr`Outhaul on#key`, 'KeyY'],
        ['outhaul-', tr`Outhaul off#key`, 'KeyH'], ['board+', tr`Daggerboard down`, 'KeyB'], ['board-', tr`Daggerboard up`, 'KeyN']
      ]
    ],
    [
      tr`Views`,
      [
        ['view', tr`Next view`, 'KeyC'], ['view0', tr`Chase view`, 'Digit1'], ['view1', tr`Helm view`, 'Digit2'],
        ['view2', tr`Sail view`, 'Digit3'], ['view3', tr`Overhead`, 'Digit4']
      ]
    ],
    [tr`Game`, [['pause', tr`Pause`, 'KeyP'], ['up', tr`Right a capsized boat`, 'Space'], ['hail', tr`Call “Room to tack!”, or answer it`, 'KeyV']]]
  ];
  const START = {}, NAME = {}; for (const [, list] of ACTIONS) for (const [id, name, a, b = ''] of list) { START[id] = [a, b]; NAME[id] = name; }
  const PAIR = { back: 'up', up: 'back' };                            // one key may do both: a boat lying on its side has no mainsheet to go back to
  const SIGN = {
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: tr`Space#key`, Enter: 'Enter', CapsLock: 'Caps Lock', Minus: '-',
    Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', IntlBackslash: '\\', Semicolon: ';', Quote: "'", Backquote: '`',
    Comma: ',', Period: '.', Slash: '/', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', NumpadMultiply: 'Num *', NumpadDivide: 'Num /',
    NumpadDecimal: 'Num .', NumpadEnter: 'Num Enter', PageUp: 'Page Up', PageDown: 'Page Down'
  };
  const NEVER = /^(Escape|Tab|Control|Alt|Meta|OS|F\d|ContextMenu|Print|Pause|NumLock|ScrollLock|Backspace|Delete|Audio|Media|Browser|Launch|Power|Fn|Lang|Kana|Unidentified|$)/;
  const $ = id => document.getElementById(id);

  window.Keys = {
    on: { ...START }, seen: {}, game: null, wait: null,
    /** The player's own choices, only where they differ from the start. */
    own() { return Object.fromEntries(Object.entries(this.on).filter(([id, k]) => k.join() !== START[id].join())); },
    load(own, seen) {
      this.on = { ...START }; const ok = k => typeof k === 'string' && k.length < 20 && (k === '' || !NEVER.test(k));
      for (const id in own || {}) if (START[id] && Array.isArray(own[id]) && own[id].length === 2 && own[id].every(ok)) this.on[id] = [...own[id]];
      for (const k in seen || {}) if (typeof seen[k] === 'string' && /^\S{1,2}$/u.test(seen[k])) this.seen[k] = seen[k];
    },
    has(id, code) { return this.on[id].includes(code); },
    held(id, keys) { return this.much(id, keys) > 0; },
    /** How far it is pressed, 0 to 1: a trigger of a game controller can be half in (js/stick.js). */
    much(id, keys) { const [a, b] = this.on[id]; return keys[a] || keys[b] ? 1 : keys['pad:' + id] || 0; },
    none(id) { return !this.on[id][0] && !this.on[id][1] && !(window.Stick?.on && window.Stick.of(id)); },
    any(code) { return Object.values(this.on).some(k => k.includes(code)); },
    /** What is printed on a key. Letters differ between keyboards: where an English one has Y, a Slovak one has Z. */
    sign(code, side) {
      if (/^Digit|^Numpad\d/.test(code)) return code.replace('Digit', '').replace('Numpad', 'Num ');
      if (/^Shift/.test(code)) return !side ? 'Shift' : code === 'ShiftLeft' ? tr`Left Shift` : tr`Right Shift`;
      return this.seen[code] || SIGN[code] || code.replace(/^Key/, '');
    },
    /** The key for an action, to write into a sentence. */
    of(id) {
      if (window.Stick?.on) { const t = window.Stick.of(id); if (t !== undefined) return t; }
      const k = this.on[id][0] || this.on[id][1];
      return k ? this.sign(k) : '–';
    },
    /** Learns what is printed on a key from what it types. */
    learn(e) {
      if (!/^Key|^Bracket|^Semi|^Quote|^Back[sq]|^Intl|^Comma|^Period|^Slash|^Minus|^Equal/.test(e.code) || !/^[^\s]$/u.test(e.key || '')
        || e.shiftKey && !/^\p{L}$/u.test(e.key))
        return;
      const s = e.key.toUpperCase(); if (s.length > 2 || this.sign(e.code) === s) return; this.seen = { ...this.seen, [e.code]: s }; this.changed();
    },
    changed() { const g = this.game; if (!g) return; g.ui.keys = this.own(); g.ui.signs = this.seen; g.nameKeys(); this.show(); },
    /** Gives a key to an action and takes it away from whatever had it. */
    give(id, slot, code) {
      const lost = [];
      for (const o in this.on)
        if (code && o !== id && o !== PAIR[id] && this.has(o, code)) { this.on[o] = this.on[o].map(k => k === code ? '' : k); lost.push(o); }
      const k = this.on[id].map((c, i) => i !== slot && c === code ? '' : c); k[slot] = code; this.on[id] = k; this.changed(); return lost;
    },

    /* ---------- the page in Settings ---------- */
    boot(game) {
      this.game = game; const box = $('setkeys');
      box.innerHTML = ACTIONS.map(([g, list]) => `<h3>${g}</h3>` + list.map(([id, name]) => `<div class="bind"><span>${name}</span><button data-bind="${id}" data-slot="0"></button><button data-bind="${id}" data-slot="1"></button></div>`).join('')).join('');
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-bind]');
        if (b) this.ask(this.wait && this.wait.b === b ? null : b); else this.ask(null);
      });
      addEventListener('keydown', e => this.take(e), true);
      addEventListener('pointerdown', e => { if (this.wait && !e.target.closest?.('[data-bind]')) this.ask(null); }, true);
      addEventListener('blur', () => this.ask(null));
      addEventListener('keyup', e => {
        if (this.spent === e.code) { this.spent = null; e.preventDefault(); e.stopImmediatePropagation(); }
      }, true);      // or letting go of Space would press the button again
      navigator.keyboard?.getLayoutMap?.().then(m => {
        const s = { ...this.seen };
        for (const [c, k] of m) if (/^\S{1,2}$/u.test(k) && !/^Digit/.test(c)) s[c] = k.toUpperCase().slice(0, 2);
        this.seen = s; this.changed();
      }).catch(() => { /* not every browser tells */ });
    },
    show() {
      for (const b of document.querySelectorAll('[data-bind]')) {
        const k = this.on[b.dataset.bind][+b.dataset.slot], w = this.wait && this.wait.b === b, t = w ? tr`Press a key` : k ? this.sign(k, true) : '+';
        b.textContent = t; b.classList.toggle('wait', !!w); b.classList.toggle('free', !w && !k);
        b.setAttribute('aria-label', `${NAME[b.dataset.bind]}: ${w ? t : k ? t : tr`no key`}`);
      }
    },
    note(t) { $('keynote').textContent = t || tr`Click a key to change it. Esc cancels, Delete removes the key.`; },
    ask(b) { if (!b && !this.wait) return; this.wait = b ? { b, id: b.dataset.bind, slot: +b.dataset.slot } : null; this.note(); this.show(); },
    take(e) {
      const w = this.wait; if (!w) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; this.spent = e.code;
      if (e.code === 'Escape') return this.ask(null);
      if (e.code === 'Delete' || e.code === 'Backspace') { this.wait = null; this.give(w.id, w.slot, ''); return this.note(); }
      if (NEVER.test(e.code)) return this.note(tr`That key cannot be used. Press another one.`);
      this.wait = null; this.learn(e); const lost = this.give(w.id, w.slot, e.code), s = this.sign(e.code, true);
      this.note(lost.length ? tr`${s} is now “${NAME[w.id]}”. It no longer does “${NAME[lost[0]]}”.` : tr`${s} is now “${NAME[w.id]}”.`);
    }
  };
})();
