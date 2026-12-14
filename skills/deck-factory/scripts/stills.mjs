// Every rest pose as a picture, contact sheets to look them over, and a handout with the speaker notes.
//   node stills.mjs [deck] [--only 3,7] [--idle 0]
//   → out/<deck>/stills/NN.jpg (also the presenter window's "next press" pictures), sheet-N.jpg, out/<deck>/handout.pdf
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { arg, deckId, launch, openDeck, outDir, serve } from './lib.mjs';

const id = deckId(), only = arg('only') ? String(arg('only')).split(',').map(Number) : null, idle = Number(arg('idle', 0));
const dir = await outDir(id, 'stills'), srv = await serve(), browser = await launch({ shots: true });
const two = n => String(n).padStart(2, '0'), esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
try {
  const { p, meta } = await openDeck(browser, srv.url, id);
  const list = meta.stops.map((s, i) => ({ ...s, i })).filter(s => !only || only.includes(s.i));
  for (const s of list) {
    await p.eval((i, sec) => window.__deck.pose(i, sec), s.i, idle);
    await writeFile(join(dir, `${two(s.i)}.jpg`), await p.shot('jpeg', 92));
  }
  if (p.errors.length) console.log(`page errors:\n  ${[...new Set(p.errors)].join('\n  ')}`);
  await p.close();
  console.log(`${list.length} stills → ${dir}`);
  if (only) process.exitCode = 0;
  else {
    // contact sheets: twelve poses a sheet, numbered as the presses are
    const q = await browser.page(), per = 12, cw = 640, ch = Math.round(cw * meta.H / meta.W), lab = 34;
    for (let n = 0; n * per < list.length; n++) {
      const part = list.slice(n * per, n * per + per), rows = Math.ceil(part.length / 4);
      const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#222;display:grid;grid-template-columns:repeat(4,${cw}px);font:600 18px/${lab}px system-ui,sans-serif;color:#fff}
figure{margin:0}img{display:block;width:${cw}px;height:${ch}px}figcaption{height:${lab}px;padding:0 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}</style>
${part.map(s => `<figure><img src="/out/${id}/stills/${two(s.i)}.jpg"><figcaption>${s.i} · ${esc(s.label)}</figcaption></figure>`).join('')}`;
      await writeFile(join(dir, 'sheet.html'), html);
      await q.size(cw * 4, rows * (ch + lab));
      await q.goto(`${srv.url}/out/${id}/stills/sheet.html`);
      await q.waitFor(() => [...document.images].every(i => i.complete));
      await writeFile(join(dir, `sheet-${n + 1}.jpg`), await q.shot('jpeg', 85));
    }
    // the handout: three poses a page with what is said over each
    const html = `<!doctype html><meta charset="utf-8"><title>${esc(meta.title)}</title><style>@page{size:A4;margin:14mm}
body{margin:0;font:10.5pt/1.4 system-ui,"Segoe UI",Helvetica,Arial,sans-serif;color:#111}h1{font-size:15pt;margin:0 0 8mm}
article{display:grid;grid-template-columns:100mm 1fr;gap:7mm;break-inside:avoid;margin-bottom:8mm}img{width:100mm;border:.3mm solid #999;display:block}
b{display:block;font-size:9pt;color:#555;margin-bottom:1.5mm}p{margin:0;white-space:pre-wrap}</style><h1>${esc(meta.title)}</h1>
${list.map(s => `<article><img src="/out/${id}/stills/${two(s.i)}.jpg"><div><b>${s.i} · ${esc(s.label)}</b><p>${esc(s.notes || '')}</p></div></article>`).join('')}`;
    await writeFile(join(dir, 'handout.html'), html);
    await q.goto(`${srv.url}/out/${id}/stills/handout.html`);
    await q.waitFor(() => [...document.images].every(i => i.complete));
    const pdf = join(await outDir(id), 'handout.pdf');
    await writeFile(pdf, await q.pdf());
    console.log(`sheets → ${join(dir, 'sheet-N.jpg')}\nhandout → ${pdf}`);
  }
} finally { await browser.close(); await srv.close(); }
