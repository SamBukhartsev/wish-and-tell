// Writes the offline file list and a content hash into sw.js. Run: node tools/build-sw.mjs
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const include = ['index.html', 'config.js', 'manifest.webmanifest', 'styles', 'src', 'assets/icons', 'assets/fonts'];
const files = [];
const walk = (p) => { const s = statSync(p); if (s.isDirectory()) readdirSync(p).sort().forEach((n) => walk(join(p, n))); else files.push(relative(root, p)); };
include.forEach((p) => walk(join(root, p)));
// Other languages and the Hebrew fonts are cached the first time someone uses them, so a visitor
// doesn't download all 17 languages up front.
const onDemand = (f) => /^src\/data\/(ui|content)\/(?!en\.js$)/.test(f) || /(assistant|frank-ruhl)/.test(f);
const list = files.filter((f) => !f.endsWith('.md') && !f.endsWith('.txt') && !f.includes('LICENSE') && !onDemand(f));
const all = files.filter((f) => !f.endsWith('.md') && !f.endsWith('.txt') && !f.includes('LICENSE'));
const hash = createHash('sha256');
all.forEach((f) => hash.update(f).update(readFileSync(join(root, f))));
const version = hash.digest('hex').slice(0, 10);
const sw = readFileSync(join(root, 'sw.js'), 'utf8')
  .replace(/const VERSION = '[^']*';/, `const VERSION = '${version}';`)
  .replace(/const FILES = \[[^\]]*\];/s, () => `const FILES = [\n${list.map((f) => `  './${f}',`).join('\n')}\n];`);
writeFileSync(join(root, 'sw.js'), sw);
console.log(`sw.js: ${list.length} files precached (${all.length - list.length} on demand), version ${version}`);
