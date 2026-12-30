// node tests/run.js [quick|browser|name …]   Runs the tests side by side and says in the end what failed. quick (the usual choice): everything that needs only Node, about a minute.
// browser: those with a real browser; needs Playwright, and serves the game itself. A name runs that one, for example: node tests/run.js words "layout use"
const { spawn } = require('child_process'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), root = path.join(__dirname, '..');
const QUICK = ['words', 'lang', 'names', 'files check', 'signals', 'rules', 'rigup', 'looks', 'flow', 'turtle', 'skies', 'coins', 'cup', 'week', 'register', 'care', 'hike', 'rooms', 'replay garda', 'school', 'helm', 'lee', 'real', 'race garda', 'race slovan', 'START=300 BOATS=10 LEVEL=2 race kiel'];
const BROWSER = ['start en', 'start sk', 'start de', 'offline', 'steer en', 'boot', 'stick', 'reel', 'layout de screens', 'layout sk use', 'memory', 'smooth warm', 'load store', 'load gaps', 'boathouse sk', 'online room', 'online heir', 'online open', 'clubesc', 'club en', 'map de rest', 'map sk fingers'];
const PORT = new Set(['start', 'steer', 'boot', 'stick', 'reel', 'layout', 'memory', 'smooth', 'load', 'boathouse', 'online', 'clubesc', 'club', 'map']);
const TYPE = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', woff2: 'font/woff2', png: 'image/png', webp: 'image/webp', svg: 'image/svg+xml', json: 'application/json', webmanifest: 'application/manifest+json' };
const want = process.argv.slice(2), list = !want.length || want[0] === 'quick' ? QUICK : want[0] === 'browser' ? BROWSER : want;

const server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u.endsWith('/') ? u + 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream', 'content-length': fs.statSync(f).size }); fs.createReadStream(f).pipe(r);
});
const run = (job, port) => new Promise(done => {
  const w = job.split(' '), env = { ...process.env }; while (/^[A-Z]+=/.test(w[0])) { const [k, v] = w.shift().split('='); env[k] = v; }
  const [name, ...more] = w, t0 = Date.now(), p = spawn(process.execPath, [path.join(__dirname, name + '.js'), ...(PORT.has(name) ? [port] : []), ...more], { env, cwd: root }); let out = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { out += d; }); const stop = setTimeout(() => { out += '\nTIME IS UP'; p.kill(); }, 6 * 60e3);
  p.on('close', code => { clearTimeout(stop); done({ job, ok: code === 0 && !/^\s*FAIL|FAILED\b|TIME IS UP/m.test(out), s: Math.round((Date.now() - t0) / 1000), out }); });
});
(async () => {
  await new Promise(f => server.listen(0, '127.0.0.1', f)); const port = server.address().port, todo = [...list], bad = [], many = list.some(j => PORT.has(j.split(' ')[0]) || j === 'offline') ? 2 : Math.max(2, Math.min(4, os.cpus().length));
  await Promise.all(Array.from({ length: many }, async () => {
    while (todo.length) { const q = await run(todo.shift(), port); console.log(`${q.ok ? 'ok  ' : 'FAIL'} ${q.job} (${q.s} s)`); if (!q.ok) bad.push(q); }
  }));
  for (const q of bad) console.log(`\n===== ${q.job}\n${q.out.split('\n').filter(l => !/^\s*ok\b/.test(l)).slice(-40).join('\n')}`);
  console.log(bad.length ? `\n${bad.length} of ${list.length} FAILED` : `\nall ${list.length} ok`); server.closeAllConnections(); server.close(); process.exit(bad.length ? 1 : 0);
})();
