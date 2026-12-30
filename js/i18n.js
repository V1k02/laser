/* Languages. The page is written in English; js/sk.js and js/de.js hold the same text in Slovak and German, looked up by the English. Only the file of the chosen language is fetched.
 * tr`Gust in ${3}` looks up 'Gust in {}'. An entry is a text, with {} for the values in turn or {0}, {1} to pick them, or a function of the values.
 * A word that needs two translations carries a note: tr`Tack#corner` reads "Tack" in English. The language is chosen once, in the head of index.html, before anything else runs. */
(function () {
  'use strict';
  /* one more language: a file like js/de.js that fills window.XX, a line here, its two letters in the head of index.html, a button in #lang and #hello, and tests/lang.js */
  const KEY = 'catspaw-lang', LANGS = {
    en: { name: 'English', tag: 'en-GB' },
    sk: { name: 'Slovenčina', tag: 'sk-SK', comma: true },
    de: { name: 'Deutsch', tag: 'de-DE', comma: true }
  };
  const missing = new Set(), lang = LANGS[window.TONGUE] ? window.TONGUE : 'en', L = LANGS[lang];
  const fill = (t, v) => { let i = 0; return t.replace(/\{(\d*)\}/g, (_, n) => v[n === '' ? i++ : +n]); };
  function tr(s, ...v) {
    const key = typeof s === 'string' ? s : s.join('{}'); let t = lang === 'en' ? undefined : window[lang.toUpperCase()]?.[key];
    if (t === undefined) { if (lang !== 'en') missing.add(key); t = key.replace(/#\w+$/, ''); }
    return typeof t === 'function' ? t(...v) : v.length ? fill(t, v) : t;
  }
  /** A number with a fixed count of decimals, the way the language writes it. */
  const num = (x, d) => L.comma ? x.toFixed(d).replace('.', ',') : x.toFixed(d);
  /** A name in the middle of a sentence: small, but German writes its nouns large everywhere. */
  const low = t => lang === 'de' ? t : t.toLowerCase();
  /** The text that is already in the page: words between tags, and labels for screen readers. */
  function page(root) {
    const own = n => n.parentElement.closest('script,style,noscript,[data-lang]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, own), all = [];
    while (walk.nextNode()) all.push(walk.currentNode);
    for (const n of all) {
      const [, a, t, b] = n.data.match(/^(\s*)([^]*?)(\s*)$/);
      if (/[a-z]/i.test(t)) n.data = a + tr(t.replace(/\s+/g, ' ')) + b;
    }
    for (const e of root.querySelectorAll('[aria-label]:not([data-lang])')) e.setAttribute('aria-label', tr(e.getAttribute('aria-label')));
  }
  const file = to => `js/${to}.js`;
  /** Everything is written once, as the page loads, so a new language loads the page again. Without a connection its file may not be there: then nothing changes. */
  async function setLang(to) {
    if (to === lang || !LANGS[to]) return;
    try {
      if (to !== 'en' && location.protocol !== 'file:' && !(await fetch(file(to))).ok) throw new Error(to);
      localStorage.setItem(KEY, to);
    } catch (e) {
      for (const b of document.querySelectorAll(`[data-lang=${to}]`)) b.disabled = true;
      return;
    }
    location.reload();
  }
  Object.assign(window, { tr, num, low, LANG: { now: lang, tag: L.tag, all: LANGS, set: setLang, missing, page } });
  /* the texts come next, before any other script, and then the page is put into the language */
  if (lang !== 'en' && window.document?.write) document.write(`<script src="${file(lang)}"><\/script><script>LANG.page(document.body)<\/script>`);
})();
