// Start a film from the template: node new.mjs <id> ["Title"] [--look dots]   (run it in the project folder, or pass --root)
// The id is lower-case letters, digits and hyphens; the film lands in films/<id>/.
import { cp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { arg, positional, ROOT, SKILL } from './lib.mjs';

const [id, title = id] = positional;
if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) { console.error('usage: node new.mjs <id> ["Title"]   (id: lower-case letters, digits, hyphens)'); process.exit(1); }
const dir = join(ROOT, 'films', id);
if (existsSync(dir)) { console.error(`${dir} already exists`); process.exit(1); }
const look = arg('look'), template = join(SKILL, 'assets', look ? `template-${look}` : 'template');   // --look dots: the dots variant
if (!existsSync(template)) { console.error(`no look called "${look}" (there is: dots)`); process.exit(1); }
await cp(template, dir, { recursive: true });
for (const f of ['index.html', 'film.js']) {
  const p = join(dir, f);
  await writeFile(p, (await readFile(p, 'utf8')).replaceAll('__ID__', id).replaceAll('__TITLE__', title.replace(/[<&"'\\]/g, '')));
}
console.log(`Made ${dir}\nWatch it: node ${join(SKILL, 'scripts', 'serve.mjs')} and open /films/${id}/?play`);
