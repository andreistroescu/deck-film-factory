// Start a deck from the template: node new.mjs <id> ["Title"]   (run it in the project folder, or pass --root)
// The id is lower-case letters, digits and hyphens; the deck lands in decks/<id>/.
import { cp, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { positional, ROOT, SKILL } from './lib.mjs';

const [id, title = id] = positional;
if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) { console.error('usage: node new.mjs <id> ["Title"]   (id: lower-case letters, digits, hyphens)'); process.exit(1); }
const dir = join(ROOT, 'decks', id);
if (existsSync(dir)) { console.error(`${dir} already exists`); process.exit(1); }
await cp(join(SKILL, 'assets', 'template'), dir, { recursive: true });
for (const f of ['index.html', 'deck.js']) {
  const p = join(dir, f);
  await writeFile(p, (await readFile(p, 'utf8')).replaceAll('__ID__', id).replaceAll('__TITLE__', title.replace(/[<&"'\\]/g, '')));
}
console.log(`Made ${dir}\nServe the project (node ${join(SKILL, 'scripts', 'serve.mjs')}) and open /decks/${id}/`);
