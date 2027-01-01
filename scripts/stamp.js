// Lists the app's files and a hash of their contents in sw.js, so devices pick up each new version.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../public/', import.meta.url);
export function stamped() {
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => `${f.parentPath}/${f.name}`.replaceAll('//', '/').replace(root.pathname.replace(/\/$/, ''), ''))
    .filter((f) => !['/sw.js', '/_headers', '/404.html'].includes(f) && !f.includes('/.')).sort();
  const sw = readFileSync(new URL('sw.js', root), 'utf8');
  const logic = sw.replace(/^const (VERSION|FILES) = .*\n/gm, '');
  // Saved pages keep the headers they arrived with, so new headers need a new version too.
  const hash = createHash('sha256').update(logic).update(readFileSync(new URL('_headers', root)));
  for (const f of files) hash.update(f).update(readFileSync(new URL(`.${f}`, root)));
  const list = files.map((f) => (f === '/index.html' ? '/' : f));
  return { current: sw, next: sw.replace(/^const VERSION = .*$/m, `const VERSION = 'app-${hash.digest('hex').slice(0, 12)}';`).replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(list)};`) };
}
if (process.argv[1] === new URL(import.meta.url).pathname) writeFileSync(new URL('sw.js', root), stamped().next);
