/* The first visit asks one question, so that a newcomer starts in the first lesson with the sail set for them, and a sailor gets every rope.
 * game.met keeps the answer: '' not asked yet, 'new' or 'old'. Whoever played before this question existed counts as 'old'.
 * It also asks about sound: a page may only sound after a tap, and this is the first one. Whoever played before keeps the sound they had.
 * After that a newcomer finds the next lesson in the main menu until the basics are done. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const BASICS = 12;                                                // the first three groups of lessons: first steps, turning, around the buoys
  const AUTO = ['autoSheet', 'autoVang', 'autoCunningham', 'autoOuthaul', 'autoHike'];
  let game;

  function open(g) {
    game = g; if (game.met) return;
    for (const b of $('hello').querySelectorAll('[data-lang]')) b.setAttribute('aria-checked', b.dataset.lang === LANG.now);
    $('hello').hidden = false; $('hnew').focus({ preventScroll: true }); addEventListener('keydown', guard, true);
  }
  /** The keys stay in the question: the club behind it is already awake. */
  function guard(e) {
    if (e.code === 'Escape') answer('old');
    if (!/^(Tab|Enter|Space|Arrow)/.test(e.code) || e.code === 'Escape') { e.stopPropagation(); e.preventDefault(); } else e.stopPropagation();
  }
  function answer(met) {
    removeEventListener('keydown', guard, true); $('hello').hidden = true; game.met = met;
    if (met === 'new') { for (const k of AUTO) game.me.ctl[k] = true; game.boxes(); }
    game.setSound($('hsnd').checked); game.save(true); next(game);
    if (met === 'new') game.openLevel(0); else if ($('cwait').hidden === false) $('csimple').focus({ preventScroll: true });
  }

  /** What a newcomer should do next: { text, go }, or null. */
  function plan(g) {
    if (g.met !== 'new') return null; const i = window.LEVELS.slice(0, BASICS).findIndex(L => !g.stars[L.id]);
    if (i >= 0) return { text: tr`Next lesson: ${window.LEVELS[i].name}`, go: () => g.openLevel(i) };
    return g.me.ctl.autoSheet ? { text: tr`Ready to trim the sail yourself?`, go: () => { g.settings(true); g.showTab('sail'); } } : null;
  }
  function next(g) {
    game = g; const p = plan(g);
    for (const id of ['cnext', 'hnext']) { $(id).hidden = !p; if (p) { $(id).textContent = p.text; $(id).onclick = p.go; } }
  }

  /* ---------- a guest's progress lives in one browser only ---------- */
  const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  const APP = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  /** Something to lose, and no account that keeps it. Asked again when there is three times as much. */
  function guest(g) { const O = window.Online, n = window.Shop.earned(g); return O.on && !O.user && !O.known && n > 0 && n >= (g.kept || 0) * 3; }
  /** The browser may promise not to clear the game away when space is short. Firefox asks the player about it, so there it waits for a click. */
  function hold(asked) {
    if (!asked && (hold.done || /firefox/i.test(navigator.userAgent))) return;
    hold.done = true;
    navigator.storage?.persist?.().catch(() => {});
  }
  /** The line on a result card: el is a button. */
  function warn(el, g) {
    game = g; const on = guest(g); el.hidden = !on;
    if (on) { hold(); el.textContent = tr`Saved only in this browser. Keep your progress`; el.onclick = keep; }
  }
  function keep() { hold(true); $('kios').hidden = !IOS || APP; $('keep').hidden = false; $('kjoin').focus({ preventScroll: true }); }
  function kept(join) {
    $('keep').hidden = true; game.kept = window.Shop.earned(game); game.save();
    for (const id of ['overk', 'resultk']) $(id).hidden = true;
    if (join) { game.goHome(); $('result').hidden = true; window.Clubhouse.open(game, 'join'); }
  }
  $('kjoin').onclick = () => kept(true); $('klater').onclick = () => kept(false);

  $('hnew').onclick = () => answer('new'); $('hold').onclick = () => answer('old');
  $('hello').addEventListener('click', e => { const b = e.target.closest('[data-lang]'); if (b) LANG.set(b.dataset.lang); });
  window.Hello = { open, next, plan, answer, guest, warn, kept };
})();
