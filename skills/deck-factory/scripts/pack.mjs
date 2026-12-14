// A deck you can hand to someone: node pack.mjs [deck]
//   out/<deck>/standalone/  (and <deck>-standalone.zip)  Opens by double-clicking index.html in Chrome or Edge. Nothing
//       to install. Clicker, full screen, presenter window with notes all work; recording a take does not. Made only
//       for decks that are markup, styles, pictures and fonts: one that fetches data, plays a recording or uses
//       three.js needs the server, and the tool says so.
//   out/<deck>/portable/    The deck, the kit and a server: everything works, and the presenting laptop needs Node
//       as well as the browser. Start it with start.cmd (Windows) or start.sh (macOS, Linux).
import { chmod, cp, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import * as zlib from 'node:zlib';
import { deckId, KIT, outDir, ROOT, SKILL } from './lib.mjs';

const { deflateRawSync } = zlib;
const crc32 = zlib.crc32 ?? (buf => {   // Node before 22.2 has no crc32 of its own
  let c = ~0; for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); }
  return ~c >>> 0;
});

const id = deckId(), out = await outDir(id), deckDir = join(ROOT, 'decks', id), stills = join(ROOT, 'out', id, 'stills');
const KEYS = 'Clicker: next, back, blank (or the keyboard: Right / Space / Page Down, Left / Page Up, B).\nF full screen · W presenter window with notes · Home and End jump to the first and last pose.';

// ---- portable: with its own server -------------------------------------------------------------------------------
{
  const dir = join(out, 'portable');
  await rm(dir, { recursive: true, force: true });
  await cp(deckDir, join(dir, 'decks', id), { recursive: true });
  await cp(KIT, join(dir, 'kit'), { recursive: true });
  for (const f of ['lib.mjs', 'serve.mjs']) await cp(join(SKILL, 'scripts', f), join(dir, 'tools', f));
  if (existsSync(stills)) await cp(stills, join(dir, 'out', id, 'stills'), { recursive: true, filter: s => !/\.html$/.test(s) && !/sheet-\d+\.jpg$/.test(s) });
  await writeFile(join(dir, 'start.cmd'), '@echo off\r\ncd /d "%~dp0"\r\nnode tools\\serve.mjs --open\r\n');
  await writeFile(join(dir, 'start.sh'), '#!/bin/sh\ncd "$(dirname "$0")" && node tools/serve.mjs --open\n');
  await chmod(join(dir, 'start.sh'), 0o755).catch(() => {});
  await writeFile(join(dir, 'README.txt'), `${id}\n\nNeeds Node 22 or later and Chrome or Edge. Start with start.cmd (Windows) or ./start.sh (macOS, Linux).\n\n${KEYS}\nR records a take.\n`);
  console.log(`portable   → ${dir}  (needs Node on the presenting laptop)`);
}

// ---- standalone: one page that runs from a folder ------------------------------------------------------------------
// A page opened from a folder cannot load modules or fetch files, so the deck's code and the kit's are joined into one
// ordinary script: each module becomes a function that hands back what it exported.
class NotStandalone extends Error {}
const where = (spec, from) => (spec.startsWith('/kit/') ? join(KIT, spec.slice(5)) : spec.startsWith('/') ? join(ROOT, spec) : /^\.\.?\//.test(spec) ? resolve(dirname(from), spec) : null);
async function join1(entry, source) {   // entry: where the code lives (for its relative imports); source: its text, if not that file's
  const done = new Map(), order = [];
  async function load(file, text) {
    if (done.has(file)) return; done.set(file, null);
    let src = text ?? await readFile(file, 'utf8'); const deps = [], names = [];
    if (file.startsWith(deckDir + sep) && /\bfetch\s*\(|\bimport\s*\(|new\s+Worker\b/.test(src)) throw new NotStandalone(`${relative(ROOT, file)} loads things while it runs (fetch, import() or a worker)`);
    if (file === join(KIT, 'clip.js')) throw new NotStandalone('it plays a recording (clip.js fetches its frames)');
    src = src.replace(/^import\s+(?:\{([^}]*)\}|\*\s+as\s+([\w$]+))\s+from\s+['"]([^'"]+)['"];?[ \t]*$/gm, (m, list, star, spec) => {
      const dep = where(spec, file); if (!dep) throw new NotStandalone(`it imports "${spec}", which is not a file of the deck or the kit`);
      deps.push(dep);
      return star ? `const ${star} = await __m[${JSON.stringify(dep)}];` : `const { ${list.split(',').map(s => s.trim()).filter(Boolean).map(s => s.replace(/\s+as\s+/, ': ')).join(', ')} } = await __m[${JSON.stringify(dep)}];`;
    });
    src = src.replace(/^export\s+(async\s+function|function|const|let|class)\s+([A-Za-z_$][\w$]*)/gm, (m, kind, name) => { names.push(name); return `${kind} ${name}`; });
    if (/^\s*(import|export)\b/m.test(src)) throw new Error(`${relative(ROOT, file)}: an import or export written in a way the packer does not read (keep each on one line: import { a, b } from '…'; export const / function …)`);
    for (const d of deps) await load(d);
    done.set(file, { src, names }); order.push(file);
  }
  await load(entry, source);
  const body = order.map(f => `__m[${JSON.stringify(f)}] = (async () => {\n${done.get(f).src}\nreturn { ${done.get(f).names.join(', ')} };\n})();`).join('\n');
  // the names in __m are only labels now; shorten them so no folder of this machine travels with the deck
  const label = new Map(order.map((f, i) => [JSON.stringify(f), JSON.stringify(`m${i}`)]));
  let code = body; for (const [long, short] of label) code = code.split(long).join(short);
  return `(async () => { const __m = {};\n${code}\nawait __m[${label.get(JSON.stringify(entry))}];\n})().catch(e => { console.error(e); const p = document.createElement('pre'); p.textContent = 'This deck could not start.\\n\\n' + (e && e.stack || e); p.style.cssText = 'position:fixed;inset:0;z-index:99999;margin:0;background:#111;color:#ff8a80;padding:24px;font:14px/1.5 monospace;white-space:pre-wrap'; document.body.append(p); });`.replace(/<\/script/gi, '<\\/script');
}
const moduleTag = /<script\s+type="module"(?:\s+src="([^"]+)")?\s*>([\s\S]*?)<\/script>/;

let standalone = null;
try {
  const dir = join(out, 'standalone');
  let html = await readFile(join(deckDir, 'index.html'), 'utf8');
  if (/type=["']importmap["']/.test(html)) throw new NotStandalone('it uses an import map (a library such as three.js)');
  const tag = html.match(moduleTag); if (!tag?.[1]) throw new Error('index.html has no <script type="module" src="…">');
  const entry = resolve(deckDir, tag[1]);
  const script = await join1(entry);
  for (const m of [...html.matchAll(/<link\s+rel="stylesheet"\s+href="\/kit\/([^"]+)"\s*\/?>/g)]) {   // the kit's styles go into the page
    const css = await readFile(join(KIT, m[1]), 'utf8');
    html = html.replace(m[0], () => `<style>\n${css}</style>`);
  }
  html = html.replace(moduleTag, () => `<script>window.__deckPaths = { presenter: 'presenter.html', stills: 'stills/' };\n${script}\n</script>`);
  const stray = html.replace(/<script>[\s\S]*?<\/script>/g, '').match(/["'(]\/(?:kit|out|decks)\/[^"')]*/);
  if (stray) throw new NotStandalone(`its page still points at ${stray[0].slice(1)}`);
  const kitPresenter = await readFile(join(KIT, 'presenter.html'), 'utf8');
  const pscript = await join1(join(KIT, 'presenter.inline.js'), kitPresenter.match(moduleTag)[2]);   // its script, as if it were a file beside keys.js
  const presenter = kitPresenter.replace(moduleTag, () => `<script>\n${pscript}\n</script>`);

  await rm(dir, { recursive: true, force: true });
  await cp(deckDir, dir, { recursive: true, filter: s => !/\.(js|mjs)$/.test(s) });
  await writeFile(join(dir, 'index.html'), html);
  await writeFile(join(dir, 'presenter.html'), presenter);
  if (existsSync(stills)) await cp(stills, join(dir, 'stills'), { recursive: true, filter: s => !/\.html$/.test(s) && !/sheet-\d+\.jpg$/.test(s) });
  const handout = join(out, 'handout.pdf'); if (existsSync(handout)) await cp(handout, join(dir, 'notes.pdf'));
  const title = (html.match(/<title>([^<]*)<\/title>/)?.[1] ?? id).trim();
  await writeFile(join(dir, 'READ ME FIRST.txt'), `${title}\r\n\r\nIf this came as a zip, extract the whole folder first (on Windows: right-click the zip, Extract All). Opening\r\nindex.html from inside the zip does not work, because its pictures and fonts stay behind.\r\n\r\nTo present: open index.html in Chrome or Edge (double-click it; if another browser opens, right-click it and choose\r\nOpen with). Nothing to install, and it does not need the internet.\r\n\r\n${KEYS.replace(/\n/g, '\r\n')}\r\n\r\nIn a video call, share that browser window. Press W first if you want your notes: a second window opens with the\r\nnote for the pose on screen and a picture of what the next press brings. Keep it on your side, and do not share it.\r\nThe keys work from either window.\r\n\r\nA press plays a short piece of motion and then the picture waits for you, however long you talk. Pressing again\r\nwhile it moves only finishes it sooner: you cannot skip a pose by accident. If anything looks wrong, reload the page:\r\nit comes back to the same pose.${existsSync(handout) ? '\r\n\r\nnotes.pdf has every pose with its speaker note, to read beforehand or print.' : ''}\r\n`);
  standalone = dir;
} catch (e) {
  if (!(e instanceof NotStandalone)) throw e;
  console.log(`standalone → not made: ${e.message}. Use the portable folder, or host the deck as static files.`);
}

// ---- and a zip of it, to send ------------------------------------------------------------------------------------
if (standalone) {
  const files = [];
  async function walk(d) { for (const e of await readdir(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) await walk(p); else files.push(p); } }
  await walk(standalone);
  const parts = [], central = []; let offset = 0;
  for (const f of files.sort()) {
    const data = await readFile(f), name = Buffer.from(`${id}/${relative(standalone, f).split(sep).join('/')}`, 'utf8'), packed = deflateRawSync(data, { level: 9 }), small = packed.length < data.length;
    const body = small ? packed : data, t = (await stat(f)).mtime;
    const time = (t.getHours() << 11) | (t.getMinutes() << 5) | (t.getSeconds() >> 1), date = ((t.getFullYear() - 1980) << 9) | ((t.getMonth() + 1) << 5) | t.getDate();
    const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6); head.writeUInt16LE(small ? 8 : 0, 8); head.writeUInt16LE(time, 10); head.writeUInt16LE(date, 12);
    head.writeUInt32LE(crc32(data), 14); head.writeUInt32LE(body.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(name.length, 26);
    const cen = Buffer.alloc(46); cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); head.copy(cen, 8, 6, 30); cen.writeUInt32LE(offset, 42);
    parts.push(head, name, body); central.push(cen, name); offset += 30 + name.length + body.length;
  }
  const dirSize = central.reduce((s, b) => s + b.length, 0), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dirSize, 12); end.writeUInt32LE(offset, 16);
  const zip = join(out, `${id}-standalone.zip`);
  await writeFile(zip, Buffer.concat([...parts, ...central, end]));
  console.log(`standalone → ${standalone}  (opens by double-clicking index.html; nothing to install)\n             ${zip}  (${((await stat(zip)).size / 1024).toFixed(0)} KB, ${files.length} files)`);
}
