/* When the game does not start: says why in plain words, and tries again. Written in old JavaScript on purpose, because a browser that is too old for the rest still has to read this. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); }, lost = 0, why = '', KEY = 'catspaw-retry';
  function tries(n) { try { if (n === undefined) return +sessionStorage.getItem(KEY) || 0; if (n) sessionStorage.setItem(KEY, n); else sessionStorage.removeItem(KEY); } catch (e) { /* storage is optional */ } return 0; }
  function draws() { try { var g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; var x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return true; } catch (e) { return false; } }
  function modern() { try { new Function('var a={b:1};a?.b;a.c??=2;'); return 'noModule' in document.createElement('script'); } catch (e) { return false; } }

  function show(kind, e) {
    var L = $('load'); if (!L || why === kind) return; why = kind; var all = L.querySelectorAll('[data-why]'), i;
    for (i = 0; i < all.length; i++) all[i].hidden = all[i].getAttribute('data-why') !== kind;
    if (kind !== 'slow') L.className = 'stop'; $('retry').hidden = kind === 'old'; $('fault').hidden = kind !== 'other';
    if (kind === 'other') $('fault').textContent = String(e && e.message || e || '').slice(0, 300) + ' · ' + navigator.userAgent.slice(0, 160);
    if (kind !== 'slow' && kind !== 'old') $('retry').focus();
  }
  function kindOf(e) {
    var t = String(e && e.message || e || ''); if (!modern()) return 'old'; if (navigator.onLine === false || lost) return 'net';
    if (/WebGL/i.test(t) || !draws()) return 'gl'; return /fetch|import|network|load failed|timed? ?out|\.(js|bin|json|webp)\b/i.test(t) ? 'net' : 'other';
  }
  /* the second time in a row everything that was kept is thrown away first, in case that is what is broken */
  function again() {
    var n = tries() + 1, go = function () { location.reload(); }; tries(n); $('retry').disabled = true; if (n < 2 || navigator.onLine === false || !window.caches) return go(); setTimeout(go, 2500);
    Promise.all([caches.keys().then(function (a) { return Promise.all(a.filter(function (k) { return /^catspaw-/.test(k); }).map(function (k) { return caches.delete(k); })); }),
      navigator.serviceWorker ? navigator.serviceWorker.getRegistration().then(function (r) { return r && r.unregister(); }) : 0]).then(go, go);
  }
  window.Boot = { whole: function () { if (lost || !window.Game || !window.Files) throw new Error('js/ is not complete'); }, fail: function (e) { show(kindOf(e), e); }, kindOf: kindOf, done: function () { tries(0); } };
  $('retry').onclick = again;
  addEventListener('online', function () { if (why === 'net') location.reload(); });
  addEventListener('error', function (e) { if (e.target && e.target.tagName === 'SCRIPT' && !/\/js\/[a-z]{2}\.js$/.test(e.target.src)) lost++; }, true);      // a script that did not arrive; without the words of a language it runs in English
  document.addEventListener('DOMContentLoaded', function () { if ($('load') && (lost || !window.Game || !window.Files)) window.Boot.fail(); });
  setTimeout(function () { if ($('load') && !why) show('slow'); }, 25000);
})();
