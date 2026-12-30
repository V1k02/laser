// npx firebase-tools emulators:exec --project demo-catspaw "node tests/account.js"
// An account from beginning to end in a browser, against the Firebase emulators and the real firestore.rules: joining, the email to confirm, reporting a rude name, a fault on its way,
// and words that the author takes down. Serves the game itself. Needs Playwright and Java.
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'); let bad = 0; const ok = (c, ...a) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', ...a); };
const TYPE = { html: 'text/html', js: 'text/javascript', woff2: 'font/woff2', png: 'image/png', webp: 'image/webp' }, server = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = path.join(root, u.endsWith('/') ? u + 'index.html' : u); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('no emulator, see the top of this file');
  await new Promise(f => server.listen(0, '127.0.0.1', f)); const b = await chromium.launch({ channel: 'chromium', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await (await b.newContext({ viewport: { width: 800, height: 600 }, locale: 'en-GB' })).newPage();
  await p.route('**/js/firebase-config.js*', r => r.fulfill({ contentType: 'text/javascript', body: "window.FIREBASE = { apiKey: 'x', authDomain: 'x', projectId: 'demo-catspaw', appId: '1:1:web:1', emulator: true };" }));
  await p.addInitScript(() => { if (!localStorage.getItem('catspaw')) localStorage.setItem('catspaw', JSON.stringify({ met: 'old', ui: { club: false, gfx: 'low', sharp: 50, shadow: false, mirror: false, v: 2 } })); });
  await p.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.game && !document.getElementById('load'), null, { timeout: 40000 });
  const q = await p.evaluate(async () => {
    // what tests/register.js left in the same emulator does not count
    const admin = async (path, method = 'GET', body) => (await fetch(`http://127.0.0.1:8080/v1/projects/demo-catspaw/databases/(default)/documents/${path}`, { method, headers: { authorization: 'Bearer owner', 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json(), all = async c => (await admin(c)).documents || [];
    const had = new Set([...await all('reports'), ...await all('errors')].map(d => d.name));
    const O = Online, t = Date.now(), wait = ms => new Promise(f => setTimeout(f, ms)), r = {}; await O.join('Eva', `a${t}@example.com`, 'password1'); r.saved = O.state; r.unsure = O.sure; await wait(800);
    const mails = ((await (await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-catspaw/oobCodes')).json()).oobCodes || []).filter(c => c.email === `a${t}@example.com`); r.mails = mails.map(c => c.requestType).join(); await fetch(mails[0].oobLink); O.asked = 0; await O.recheck(); r.sure = O.sure;
    const A = O.user.uid, find = () => O.find(A); await O.logout(); await O.join('Peter', `b${t}@example.com`, 'password1'); await O.list('top', true); const a = find(); r.name = a.name; r.sent = await Report.send({ uid: A, ...a.raw }, 'name'); r.left = localStorage.getItem('catspaw-reports'); await O.list('top', true); r.after = find().name;
    /* eighty sailors with more points: the best fifty are read, then the three in front of this one */
    const num = n => ({ integerValue: String(n) }), text = s => ({ stringValue: s }), week = Week.key(Week.now()), had80 = await O.table('top').total;
    await Promise.all(Array.from({ length: 80 }, (_, i) => admin(`players?documentId=x${t}-${i}`, 'POST', { fields: { name: text('S' + i), club: text(i < 7 ? 'Alfa' : ''), clubId: text(i < 7 ? 'alfa' : ''), rig: text('6'), races: num(30), wins: num(0), points: num(200 - i), bests: { mapValue: { fields: i < 60 ? { [week]: num(300 + i) } : {} } } } })));
    const top = await O.list('top', true), own = top.findIndex(q => q.uid === O.user.uid); r.top = [top.length >= 54 && top.length <= 57, top[49].name, top[50].gap, top.slice(50, 53).map(q => q.name).join(), own, top[own].rank, top[own - 1].rank, top.total === had80 + 80].join(' ');
    const clubs = O.clubs(await O.list('clubs')); r.club = clubs.find(c => c.id === 'alfa')?.members.length; const fast = await O.list('week:' + Week.now()); r.week = `${fast.length} ${fast[0].name} ${fast[49].name}`;
    Clubhouse.open(game, 'players'); await wait(300); r.page = document.querySelectorAll('#smain tbody tr').length - top.length; Clubhouse.open(game, 'player'); const one = await O.list(`uid:x${t}-70`); r.one = `${one[0].name} ${one[0].rank}`; Clubhouse.close();
    Report.caught('test is broken', 'game.js:1:2'); r.fault = await Report.post();
    const fresh = async c => (await all(c)).filter(d => !had.has(d.name)); r.reports = (await fresh('reports')).map(d => d.fields.name.stringValue).join(); r.errors = (await fresh('errors')).map(d => Object.keys(d.fields).sort().join() + ' ' + d.fields.m.stringValue).join();
    await admin(`blocked?documentId=${O.user.uid}`, 'POST', { fields: { why: { stringValue: 'test' } } }); game.profile.motto = 'New text'; game.profile.at = Date.now(); await O.sync().catch(() => {}); r.mute = O.mute; r.state = O.state; const me = await O.player(O.user.uid); r.seen = `${me.name}/${me.motto}`; r.mine = game.profile.name; await O.remove('password1'); r.gone = !O.user; return r;
  });
  ok(q.saved === 'saved', 'joining saves the game'); ok(!q.unsure && q.mails === 'VERIFY_EMAIL', 'an email to confirm the address is sent', q.mails); ok(q.sure, 'opening its link is noticed'); ok(q.name === 'Eva', 'another player is listed'); ok(q.sent && q.left === '[]' && q.reports === 'Eva', 'a report arrives', q.reports); ok(q.after === 'Unnamed sailor', 'and the name is gone for whoever reported it');
  ok(q.fault && q.errors === 'at,m,made,n,on,v test is broken', 'a fault arrives, without whose it was', q.errors); ok(q.mute && q.state === 'saved' && q.seen === 'Unnamed sailor/' && q.mine === 'Peter', 'words taken down: the game goes on saving, others see no words', q.seen); ok(q.gone, 'the account can be deleted');
  ok(q.top === 'true S49 true S77,S78,S79 53 81 80 true', 'the ranking: the best fifty and the neighbours, with their true places', q.top); ok(q.page === 1, 'the page shows them with a gap', q.page); ok(q.club === 7 && q.week === '50 S0 S49', 'clubs and the race of the week read their own part', q.club, q.week); ok(q.one === 'S70 71', 'the page of one sailor has the place too', q.one);
  console.log(bad ? `${bad} FAILED` : 'all ok'); await b.close(); server.closeAllConnections(); server.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 500)); process.exit(1); });
