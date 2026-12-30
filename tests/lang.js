// node tests/lang.js [list]   Every English text in the page and the scripts must have a Slovak and a German one that take the same values, and nothing in js/sk.js and js/de.js may be left over.
// "list" prints the texts, one per line
const fs = require('fs'), dir = require('path').join(__dirname, '..'); globalThis.window = globalThis; require('../js/sk.js'); require('../js/de.js');
const found = new Map(), add = (k, where) => { if (!found.has(k)) found.set(k, where); };
/** Collects tr`...` templates, also the ones inside the values of others. */
function scan(s, where) {
  const tpl = i => { let key = ''; for (;;) { const c = s[i]; if (c === undefined) throw Error('open template in ' + where); if (c === '\\') { key += JSON.parse(`"${s[i + 1] === 'u' ? s.slice(i, i += 6) : (i += 2, s[i - 1] === '`' ? '`' : '\\' + s[i - 1])}"`); continue; } if (c === '`') return [key, i + 1]; if (c === '$' && s[i + 1] === '{') { let d = 1, j = i + 2; while (d) { if (s[j] === '`') { j = tpl(j + 1)[1]; continue; } if (s[j] === "'") { j = s.indexOf("'", j + 1) + 1; continue; } if (s[j] === '{') d++; if (s[j] === '}') d--; j++; } key += '{}'; i = j; continue; } key += c; i++; } };
  for (const m of s.matchAll(/\btr`/g)) add(tpl(m.index + 3)[0], where);
}
for (const f of ['keys', 'howto', 'arrange', 'fleet', 'game', 'school', 'hello', 'season', 'week', 'races', 'tactics', 'rules', 'replay', 'reel', 'parts', 'rigup', 'crew', 'club', 'online', 'rooms', 'room', 'meet', 'post', 'sound', 'signals', 'device', 'stick', 'report', 'shop', 'care', 'bench', 'marina', 'ashore', 'places', 'atlas', 'wonder', 'globe', 'shores', 'relief']) scan(fs.readFileSync(`${dir}/js/${f}.js`, 'utf8'), f);
const html = fs.readFileSync(dir + '/index.html', 'utf8'), body = html.slice(html.indexOf('<body')); scan(body, 'page');
const mark = body.replace(/<(script|noscript)[^]*?<\/\1>/g, '').replace(/<button role="radio" data-lang[^]*?<\/button>/g, '');
for (const m of mark.matchAll(/aria-label="([^"]*)"/g)) add(m[1], 'page'); for (const t of mark.replace(/<[^>]*>/g, '\n\n').split('\n\n')) { const k = t.replace(/\s+/g, ' ').trim(); if (/[a-z]/i.test(k)) add(k, 'page'); }
if (process.argv[2] === 'list') { for (const [k, w] of found) console.log(w + '\t' + k); process.exit(); }
let bad = 0; const no = (...a) => { bad++; console.log('FAIL', ...a); }, holes = t => (t.match(/\{\d*\}/g) || []).length;
for (const [name, T, file] of [['Slovak', SK, 'sk'], ['German', DE, 'de']]) {
  /* the second of two entries with the same key would win silently */
  const once = new Set(); for (const m of fs.readFileSync(`${dir}/js/${file}.js`, 'utf8').matchAll(/^ {4}('(?:[^'\\]|\\.)*'): /gm)) once.has(m[1]) ? no(`twice in ${name}:`, m[1]) : once.add(m[1]);
  for (const [k, w] of found) {
    const t = T[k]; if (t === undefined) no(`no ${name} for (${w}):`, k);
    else if (typeof t === 'function' ? t.length > holes(k) : holes(t) !== holes(k)) no(`different values in ${name}:`, k, '|', String(t));
    else if (typeof t === 'string' && !t.trim()) no(`empty in ${name}:`, k);
  }
  for (const k in T) if (!found.has(k)) no(`not used any more in ${name}:`, k);
}
console.log(bad ? `${bad} FAILED` : `all ok, ${found.size} texts`); process.exitCode = bad ? 1 : 0;
