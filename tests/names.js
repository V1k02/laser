// node tests/names.js   A method and a value with the same name on one object: the value replaces the method the first time it is set, and the next call fails
const fs = require('fs'), dir = require('path').join(__dirname, '..', 'js'); let bad = 0, seen = 0;
for (const f of fs.readdirSync(dir)) {
  if (!f.endsWith('.js') || f === 'models.js' || f === 'sk.js' || f === 'de.js') continue; const s = fs.readFileSync(`${dir}/${f}`, 'utf8');
  for (const c of s.split(/\n(?=  class )/).filter(c => /^  class /.test(c))) {
    const body = c.split(/\n  }\r?\n/)[0], name = body.match(/class (\w+)/)[1], own = new Set([...body.matchAll(/^    (?:static |async |\*)*(\w+)\([^\n]*\) \{/gm)].map(m => m[1])); seen += own.size;
    for (const m of body.matchAll(/\bthis\.(\w+)\s*=(?!=)/g)) if (own.has(m[1])) { bad++; console.log(`FAIL ${f}, ${name}: ${m[1]}() is a method, and this.${m[1]} is set as a value`); }
  }
}
console.log(bad ? `${bad} FAILED` : `all ok, ${seen} methods`); process.exitCode = bad ? 1 : 0;
