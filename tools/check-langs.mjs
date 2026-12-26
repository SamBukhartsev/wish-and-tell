// Checks that every language has every UI string and the same content shape as English.
// Run: node tools/check-langs.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const src = readFileSync(root + 'src/i18n.js', 'utf8');
const codes = [...src.matchAll(/\{ code: '([a-z]{2})'/g)].map((m) => m[1]);
const used = new Set();
const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const p = d + '/' + e.name;
  if (e.isDirectory()) { if (!p.includes('/data') && !p.includes('/vendor')) walk(p); }
  else if (p.endsWith('.js')) for (const m of readFileSync(p, 'utf8').matchAll(/\bt\(\s*'([^']+)'/g)) used.add(m[1]);
});
walk(root + 'src');
const dyn = { 'ai.err.': ['none', 'key', 'quota', 'model', 'credits', 'bad', 'network', 'timeout', 'aborted', 'server', 'empty', 'blocked', 'parse', 'busy', 'bug', 'auth'], 'ai.p.': ['puter', 'gemini', 'openrouter', 'openai', 'anthropic', 'groq', 'mistral', 'deepseek', 'xai', 'custom'], 'mode.': ['interview', 'guess', 'self', 'challenge', 'reply', 'interview.d', 'guess.d', 'self.d'], 'rel.': ['partner', 'friend', 'family', 'colleague', 'other'], 'style.': ['clay', 'water', 'book', 'night'], 'vault.type.': ['thing', 'experience', 'diy'], 'ai.task.': ['portrait', 'gifts', 'q', 'test'] };
for (const [p, l] of Object.entries(dyn)) { used.delete(p); l.forEach((x) => used.add(p + x)); }
used.delete('ai.steps.');
const en = (await import(root + 'src/data/content/en.js')).default;
let bad = 0;
const say = (code, msg) => { bad++; console.log(`${code}: ${msg}`); };
const braces = (s) => (String(s).match(/\{[a-z]+\}/g) || []).sort().join(',');
for (const code of codes) {
  if (!existsSync(root + `src/data/ui/${code}.js`) || !existsSync(root + `src/data/content/${code}.js`)) { say(code, 'files missing'); continue; }
  const ui = (await import(root + `src/data/ui/${code}.js`)).default;
  const enUi = (await import(root + 'src/data/ui/en.js')).default;
  const miss = [...used].filter((k) => !(k in ui));
  if (miss.length) say(code, 'UI missing: ' + miss.join(' '));
  for (const [k, v] of Object.entries(enUi)) {
    if (!(k in ui) || typeof v !== 'string' || typeof ui[k] !== 'string') continue;
    const extra = braces(ui[k]).split(',').filter((x) => x && !braces(v).split(',').includes(x));
    if (extra.length) say(code, `UI ${k}: unknown placeholder ${extra.join(' ')}`); // a translation may drop a name, never invent one
  }
  const c = (await import(root + `src/data/content/${code}.js`)).default;
  for (const id of Object.keys(en.q)) {
    const q = c.q?.[id];
    if (!q) { say(code, 'question missing ' + id); continue; }
    if (q[1].length !== en.q[id][1].length) say(code, `${id}: ${q[1].length} options`);
    if (!!q[2] !== !!en.q[id][2]) say(code, `${id}: talk prompt ${q[2] ? 'extra' : 'missing'}`);
  }
  for (const part of ['decks', 'tags', 'values', 'gifts', 'clues', 'together', 'titles', 'about', 'reflect', 'steps', 'solo']) {
    for (const k of Object.keys(en[part])) {
      if (!(k in (c[part] || {}))) say(code, `${part}.${k} missing`);
      else if (Array.isArray(en[part][k]) && part !== 'titles' && c[part][k].length !== en[part][k].length) say(code, `${part}.${k}: ${c[part][k].length} items`);
      else if (part === 'about' && braces(c.about[k]) !== braces(en.about[k])) say(code, `about.${k} placeholders`);
    }
  }
  for (const part of ['talk', 'clarify', 'angles']) if ((c[part] || []).length !== en[part].length) say(code, `${part}: ${(c[part] || []).length} items`);
  // gender templates must have three parts
  const all = JSON.stringify(c) + JSON.stringify(ui);
  for (const m of all.matchAll(/\{([^{}]*\|[^{}]*)\}/g)) if (m[1].split('|').length !== 3) say(code, 'gender template needs 3 forms: {' + m[1] + '}');
}
console.log(bad ? `${bad} problem(s)` : `all ${codes.length} languages complete`);
process.exit(bad ? 1 : 0);
