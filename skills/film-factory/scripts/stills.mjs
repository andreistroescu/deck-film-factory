// Look before rendering. Without flags: every scene twice, mid-entrance and at rest, on contact sheets.
//   node stills.mjs [film]                  → out/<film>/stills/<scene>-move.jpg, <scene>-rest.jpg, sheet-N.jpg
//   node stills.mjs [film] --at 2.2,14.5    → those moments (seconds)            → t-2.2.jpg …, sheet-at-N.jpg
//   node stills.mjs [film] --every 0.5 [--from 10 --to 16]   → a strip through time, to judge a move → strip-N.jpg
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { arg, filmId, launch, openFilm, outDir, serve, sheet } from './lib.mjs';

const id = filmId(), dir = await outDir(id, 'stills'), srv = await serve(), browser = await launch();
try {
  const { p, meta } = await openFilm(browser, srv.url, id);
  const ratio = meta.H / meta.W, cols = ratio > 1 ? 6 : 4, cw = ratio > 1 ? 320 : 480;
  const shoot = async (t, name) => {
    await p.eval(x => window.__film.at(x), t);
    await writeFile(join(dir, `${name}.jpg`), await p.shot('jpeg', 92));
    return { src: `/out/${id}/stills/${name}.jpg`, label: `${t.toFixed(2)} s · ${name}` };
  };
  const items = [];
  let out = 'sheet';
  if (arg('at')) { out = 'sheet-at'; for (const t of String(arg('at')).split(',').map(Number)) items.push(await shoot(t, `t-${t}`)); }
  else if (arg('every')) {
    out = 'strip';
    const step = Number(arg('every')), from = Number(arg('from', 0)), to = Math.min(meta.DURATION, Number(arg('to', meta.DURATION)));
    for (let t = from, n = 0; t < to - 1e-6; t += step, n++) items.push(await shoot(Math.round(t * 1000) / 1000, `strip-${String(n).padStart(3, '0')}`));
  } else for (const s of meta.scenes) { items.push(await shoot(Math.min(s.start + 0.45, s.rest), `${s.id}-move`)); items.push(await shoot(s.rest, `${s.id}-rest`)); }
  if (p.errors.length) console.log(`page errors:\n  ${[...new Set(p.errors)].join('\n  ')}`);
  const per = cols * 3;
  for (let n = 0; n * per < items.length; n++) await sheet(browser, srv.url, id, items.slice(n * per, n * per + per), join(dir, `${out}-${n + 1}.jpg`), { cols, cw, ratio });
  console.log(`${items.length} stills → ${dir}\nsheets → ${join(dir, `${out}-N.jpg`)} (${Math.ceil(items.length / per)})`);
} finally { await browser.close(); await srv.close(); }
