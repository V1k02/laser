/* Languages. The page is written in English; js/sk.js holds the same text in Slovak, looked up by the English.
 * tr`Gust in ${3}` looks up 'Gust in {}'. A Slovak entry is a text, with {} for the values in turn or {0}, {1} to pick them, or a function of the values.
 * A word that needs two translations carries a note: tr`Tack#corner` reads "Tack" in English. The language is chosen once, before anything else runs. */
(function () {
  'use strict';
  const KEY = 'catspaw-lang', LANGS = { en: 'English', sk: 'Slovenčina' }, missing = new Set(); let lang = 'en';
  try { lang = localStorage.getItem(KEY) || (/^sk\b/i.test(navigator.language || '') ? 'sk' : 'en'); } catch (e) { /* storage is optional */ }
  if (!LANGS[lang]) lang = 'en';
  const fill = (t, v) => { let i = 0; return t.replace(/\{(\d*)\}/g, (_, n) => v[n === '' ? i++ : +n]); };
  function tr(s, ...v) {
    const key = typeof s === 'string' ? s : s.join('{}'); let t = lang === 'sk' ? window.SK[key] : undefined;
    if (t === undefined) { if (lang === 'sk') missing.add(key); t = key.replace(/#\w+$/, ''); }
    return typeof t === 'function' ? t(...v) : v.length ? fill(t, v) : t;
  }
  /** A number with a fixed count of decimals, the way the language writes it. */
  const num = (x, d) => lang === 'sk' ? x.toFixed(d).replace('.', ',') : x.toFixed(d);
  /** The text that is already in the page: words between tags, and labels for screen readers. */
  function page(root) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, n => n.parentElement.closest('script,style,[data-lang]')
      ? NodeFilter.FILTER_REJECT
      : NodeFilter.FILTER_ACCEPT),
      all = [];
    while (walk.nextNode()) all.push(walk.currentNode);
    for (const n of all) { const [, a, t, b] = n.data.match(/^(\s*)([^]*?)(\s*)$/); if (/[a-z]/i.test(t)) n.data = a + tr(t.replace(/\s+/g, ' ')) + b; }
    for (const e of root.querySelectorAll('[aria-label]')) e.setAttribute('aria-label', tr(e.getAttribute('aria-label')));
  }
  /** Everything is written once, as the page loads, so a new language loads the page again. */
  function setLang(to) { if (to === lang || !LANGS[to]) return; try { localStorage.setItem(KEY, to); } catch (e) { return; } location.reload(); }
  Object.assign(window, { tr, num, LANG: { get now() { return lang; }, all: LANGS, set: setLang, missing, page } });
  if (lang !== 'en' && window.document && document.body) { document.documentElement.lang = lang; page(document.body); }
})();
