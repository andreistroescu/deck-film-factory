// The film as an MP4. Silent unless --audio is given. How a frame becomes film is in export.mjs.
//   node render.mjs [film] [--from seconds] [--to seconds] [--fps 30|60] [--small] [--audio track.wav] [--out file.mp4] [--force]
//     --fps 60    twice the frames, so fast moves are smoother
//     --small     the smallest file: x264 after the graphics card (slower); --crf 16 sets its quality
//     --quality 18  of the graphics card's encoder, lower is better     --capture gpu|shot   insist on one way
//     --scale 2   twice the size, with type drawn at that size
// It refuses to render in a fallback font or with a picture missing (--force renders anyway).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { arg, filmId, findFfmpeg, launch, openFilm, outDir, serve } from './lib.mjs';
import { DESCRIBE, exportFilm } from './export.mjs';

const id = filmId(), FFMPEG = findFfmpeg();
if (!FFMPEG) { console.error('FFmpeg not found. Put it on PATH, set FFMPEG to its executable, or add "ffmpeg" to film-factory.json. Stills and checks work without it.'); process.exit(1); }
const audio = arg('audio') ? resolve(String(arg('audio'))) : null;
if (audio && !existsSync(audio)) { console.error(`No audio file at ${audio}`); process.exit(1); }
const srv = await serve();
async function open(mode) {
  const browser = await launch({ film: mode === 'gpu' });
  try { return { ...await openFilm(browser, srv.url, id), close: browser.close }; } catch (e) { await browser.close(); throw e; }
}
let first = null;
try {
  first = await open(arg('capture') === 'shot' ? 'shot' : 'gpu');
  const { p, meta } = first;
  const blockers = [meta.fontsMissing.length && `fonts not loaded (${meta.fontsMissing.join(', ')})`, meta.missing.length && `pictures missing (${meta.missing.join(', ')})`,
    p.errors.length && `page errors (${[...new Set(p.errors)].join(' | ')})`].filter(Boolean);
  if (blockers.length && !arg('force')) { console.error(`Not rendering: ${blockers.join('; ')}. Fix it, or pass --force.`); process.exitCode = 1; }
  else {
    const fps = Number(arg('fps', meta.FPS)), total = Math.round(meta.DURATION * fps), from = Math.round(Number(arg('from', 0)) * fps), to = Math.min(total, Math.round(Number(arg('to', meta.DURATION)) * fps));
    const whole = from === 0 && to === total;
    const out = resolve(String(arg('out', join(await outDir(id), `${id}${whole ? '' : `-${(from / fps).toFixed(1)}-${(to / fps).toFixed(1)}s`}.mp4`))));
    const picture = audio ? out.replace(/\.mp4$/, '-picture.mp4') : out;
    const t0 = Date.now();
    const r = await exportFilm({
      open: async mode => { const f = first; first = null; return f ?? open(mode); },   // the page already open serves the first try
      ffmpeg: FFMPEG, out: picture, W: meta.W, H: meta.H, fps, from, to, selector: 'body', capture: arg('capture', 'auto'), quality: Number(arg('quality', 18)), small: !!arg('small'),
      crf: arg('crf', 16), preset: arg('preset', 'slow'), scale: Number(arg('scale', 1)), draw: `n => { window.__film.frame(n * ${meta.FPS / fps}); }`,
      progress(done) { const el = (Date.now() - t0) / 1000; if (done % 30 === 0) process.stdout.write(`\r${done}/${to - from} frames  ${(el / done).toFixed(3)} s/frame  about ${Math.round((to - from - done) * el / done)} s left   `); },
    });
    if (audio) execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', picture, '-i', audio, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out]);
    if (r.errors.length) console.log(`\npage errors:\n  ${[...new Set(r.errors)].join('\n  ')}`);
    console.log(`\n${DESCRIBE[r.mode]}${r.why ? ` (${r.why})` : ''}`);
    console.log(`${out}: ${to - from} frames at ${fps} a second, ${((to - from) / fps).toFixed(1)} s of ${meta.DURATION.toFixed(1)} s, ${meta.W * Number(arg('scale', 1))}x${meta.H * Number(arg('scale', 1))}, rendered in ${((Date.now() - t0) / 1000).toFixed(0)} s${audio ? ` (picture alone: ${picture})` : ', silent'}`);
  }
} finally { await first?.close(); await srv.close(); }
