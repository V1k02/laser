// node tools/unfold.js js/game.js …   Unfolds long lines of code: one statement in a row, long lists over several rows. Needs acorn (npm i acorn, outside the repository; NODE_PATH points to it).
// Only the space between the parts changes. The program is read before and after, and nothing is written unless both are the same.
const fs = require('fs'), acorn = require('acorn'), LONG = 160, FILL = 120;
const read = s => {
  const comments = [], tree = acorn.parse(s, { ecmaVersion: 'latest', sourceType: 'script', onComment: comments });
  return { tree, comments };
};
const bare = t => JSON.stringify(t, (k, v) => k === 'start' || k === 'end' ? undefined : v);
const kids = n => Object.keys(n).flatMap(k => { const v = n[k]; return Array.isArray(v) ? v.filter(q => q && q.type) : v && v.type ? [v] : []; });

/** One round over the whole text: every line that is too long is broken once, at its outermost place. */
function round(s) {
  const { tree, comments } = read(s), starts = [0]; for (let i = 0; i < s.length; i++) if (s[i] === '\n') starts.push(i + 1);
  const row = p => { let a = 0, b = starts.length - 1; while (a < b) { const m = a + b + 1 >> 1; starts[m] <= p ? a = m : b = m - 1; } return a; };
  const end = r => r + 1 < starts.length ? starts[r + 1] - 1 : s.length, text = r => s.slice(starts[r], end(r)), pad = r => text(r).match(/^ */)[0],
    first = (n, r) => n.start === starts[r] + pad(r).length;
  const long = new Set(); for (let r = 0; r < starts.length; r++) if (end(r) - starts[r] > LONG) long.add(r);
  const cuts = new Map(), cut = (r, list) => {
    list = list.filter(([p]) => p > starts[r] && p < end(r));
    if (list.length && !cuts.has(r)) { cuts.set(r, list); return true; }
    return false;
  };      // for each line the places and what goes there
  const after = (p, c) => { while (s[p] !== c) { p++; if (p > s.length) throw new Error('lost'); } return p; };
  /* several things in a row: those that are short and simple share a line */
  const fill = (list, r, room, simple, indent) => {
    const out = []; let from = starts[r] + (list.length ? 0 : 0), was = null;
    for (const n of list) {
      if (was) {
        const alone = !simple(was) || !simple(n) || n.end - from > room;
        if (alone) { out.push([n.start, indent]); from = n.start - indent.length; }
      } else from = n.start;
      was = n;
    }
    return out;
  };
  const small = n => (n.type === 'ExpressionStatement' || n.type === 'VariableDeclaration') && !/=>\s*\{|function|\n/.test(s.slice(n.start, n.end));

  function list(body, r, indent) { return fill(body.filter(n => row(n.start) === r), r, FILL, small, indent); }
  function visit(n, inText) {
    const r = row(n.start), here = long.has(r) && !cuts.has(r) && !inText;
    if (n.type === 'Program' || n.type === 'BlockStatement' || n.type === 'ClassBody' || n.type === 'StaticBlock') {
      const body = n.body; if (n.type !== 'Program' && body.length && !inText) {
        const a = row(n.start), b = row(body[0].start), z = row(n.end - 1), y = row(body[body.length - 1].end - 1);
        if (a === b && long.has(a) && !cuts.has(a)) {
          const add = [[body[0].start, pad(a) + '  '], ...list(body, a, pad(a) + '  ')];
          if (z === a) add.push([n.end - 1, pad(a)]);
          cut(a, add);
        }
        else if (z === y && long.has(z) && !cuts.has(z) && z !== a && first(body.filter(q => row(q.start) === z)[0] || n, z)) cut(z, [...list(body, z, pad(z)), [n.end - 1, pad(a)]]);
      }
      if (!inText)
        for (const r2 of new Set(body.map(q => row(q.start))))
          if (long.has(r2) && !cuts.has(r2)) {
            const here2 = body.filter(q => row(q.start) === r2);
            if (here2.length > 1 && first(here2[0], r2)) cut(r2, list(body, r2, pad(r2)));
          }
    }
    if (n.type === 'SwitchCase' && n.consequent.length && !inText && row(n.consequent[0].start) === r && long.has(r) && !cuts.has(r) && first(n, r))
      cut(r, [[n.consequent[0].start, pad(r) + '  '], ...list(n.consequent, r, pad(r) + '  ')]);
    if (n.type === 'IfStatement' && here && first(n, r) && row(n.end - 1) >= r) {
      const c = n.consequent, e = n.alternate, add = [];
      if (c.type !== 'BlockStatement' && row(c.start) === r) add.push([c.start, pad(r) + '  ']);
      if (e && c.type !== 'BlockStatement') {
        const w = s.indexOf('else', c.end);
        if (w > 0 && row(w) === r && !s.slice(c.end, w).trim()) add.push([w, pad(r)]);
      }
      if (add.length) cut(r, add);
    }
    if (/^(For|While)/.test(n.type) && here && first(n, r) && n.body.type !== 'BlockStatement' && row(n.body.start) === r)
      cut(r, [[n.body.start, pad(r) + '  ']]);
    for (const k of kids(n)) visit(k, inText || n.type === 'TemplateLiteral');
    /* what the statements themselves consist of, from the outside in, once nothing larger can be broken */
    if (cuts.has(r) || inText || !long.has(r)) return;
    const more = pad(r) + '  ', any = () => true, inner = (L, open) => {
      const on = L.filter(q => q && row(q.start) === r);
      return on.length > 1 ? fill(on, r, LONG - 20 - open, any, more) : [];
    };
    if (n.type === 'VariableDeclaration' && first(n, r) && n.declarations.length > 1) cut(r, inner(n.declarations, 0));
  }
  visit(tree, false);
  /* second choice: lists, calls and conditions that are still too long */
  const deep = (n, inText) => {
    if (inText) return; const r = row(n.start), at = q => q && row(q.start) === r && row(q.end - 1) === r;
    if (long.has(r) && !cuts.has(r) && n.end - n.start > LONG * .55) {
      const more = pad(r) + '  ', room = LONG - 20 - more.length, on = L => { const q = L.filter(Boolean); return q.length > 1 && q.every(at); };
      if ((n.type === 'ObjectExpression' && on(n.properties)) || (n.type === 'ArrayExpression' && on(n.elements) && !n.elements.includes(null))) {
        const L = n.properties || n.elements, c = fill(L, r, room, () => true, more);
        if (c.length || L.length > 1) cut(r, [[L[0].start, more], ...c, [n.end - 1, pad(r)]]);
      }
      else if (n.type === 'ConditionalExpression' && at(n)) cut(r, [n.consequent, n.alternate].map((q, i) => {
        let p = i ? n.consequent.end : n.test.end; p = after(p, i ? ':' : '?');
        return [p, more];
      }).filter(([p]) => !/\)|\/\//.test(s.slice(p - 3, p).replace(/\)/g, '').trim() + '')));
      else if (n.type === 'LogicalExpression' && at(n)) {
        const parts = [];
        (function flat(q) {
          if (q.type === 'LogicalExpression' && q.operator === n.operator && (q === n || s[q.start - 1] !== '(')) {
            flat(q.left); flat(q.right);
          } else parts.push(q);
        })(n);
        const c = fill(parts, r, room, () => true, more).map(([p]) => { let k = p; while (!/[&|?]/.test(s[k - 1])) k--; return [k - 2, more]; });
        cut(r, c);
      }
      else if (n.type === 'SequenceExpression' && at(n)) cut(r, fill(n.expressions, r, room, () => true, more));
    }
    for (const k of kids(n)) deep(k, n.type === 'TemplateLiteral');
  };
  deep(tree, false);
  if (!cuts.size) return s; let out = s; const all = [...cuts.values()].flat().sort((a, b) => b[0] - a[0]);
  const inside = p => comments.some(c => p > c.start && p < c.end);
  for (const [p, indent] of all) {
    if (inside(p)) continue;
    let a = p;
    while (out[a - 1] === ' ') a--;
    if (out[a - 1] === '\n') continue;
    out = out.slice(0, a) + '\n' + indent + out.slice(p);
  }
  return out;
}
/** A remark at the end of a line that is still too long goes above it, unless that line begins inside a text. */
function remarks(s) {
  const same = bare(read(s).tree), at = read(s).comments.filter(c => c.type === 'Line').map(c => c.start).reverse();
  for (const p of at) {
    const a = s.lastIndexOf('\n', p) + 1, z = s.indexOf('\n', p), line = s.slice(a, z), code = s.slice(a, p);
    if (line.length <= LONG || !code.trim()) continue;
    const next = s.slice(0, a) + line.match(/^ */)[0] + s.slice(p, z) + '\n' + code.trimEnd() + s.slice(z);
    try { if (bare(read(next).tree) === same) s = next; } catch { /* stays where it is */ }
  }
  return s;
}

for (const f of process.argv.slice(2)) {
  const old = fs.readFileSync(f, 'utf8'); let s = old, was, n = 0;
  do {
    was = s; s = round(s);
    if (bare(read(s).tree) !== bare(read(old).tree)) throw new Error(`${f}: not the same program, nothing written`);
  } while (s !== was && ++n < 60);
  s = remarks(s);
  if (bare(read(s).tree) !== bare(read(old).tree)) {
    if (process.env.BAD) fs.writeFileSync(process.env.BAD, s);
    throw new Error(`${f}: a remark broke the program, nothing written`);
  }
  const count = t => t.split('\n').filter(l => l.length > LONG).length, most = t => Math.max(...t.split('\n').map(l => l.length));
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, s); else if (s !== old) fs.writeFileSync(f, s);
  console.log(`${f}: lines over ${LONG}: ${count(old)} -> ${count(s)}, longest ${most(old)} -> ${most(s)}, lines ${old.split('\n').length} -> ${s.split('\n').length}, rounds ${n}`);
}
