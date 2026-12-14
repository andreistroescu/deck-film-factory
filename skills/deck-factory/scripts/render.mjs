// The deck as a film. Without a take it rests at every pose for its hold; with one it replays a rehearsal press for
// press, voice included, at full quality. How a frame becomes film is in export.mjs.
//   node render.mjs [deck] [--take latest|<id>] [--from frame] [--to frame] [--fps 30|60] [--small] [--out file.mp4]
//     --fps 60    twice the frames, so fast moves are smoother (--from and --to count in this rate)
//     --small     the smallest file: x264 after the graphics card (slower); --crf 16 sets its quality
//     --quality 18  of the graphics card's encoder, lower is better     --capture gpu|shot   insist on one way
//     --scale 2   4K, with type drawn at that size
// Takes are recorded live with R and saved under out/<deck>/takes/.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { arg, deckId, findFfmpeg, launch, openDeck, outDir, ROOT, serve } from './lib.mjs';
import { DESCRIBE, exportFilm } from './export.mjs';

const id = deckId(), FFMPEG = findFfmpeg();
if (!FFMPEG) { console.error('FFmpeg not found. Put it on PATH, set FFMPEG to its executable, or add "ffmpeg" to deck-factory.json. Everything else works without it.'); process.exit(1); }
let take = null, takeDir = null;
if (arg('take')) {
  const all = join(ROOT, 'out', id, 'takes'), name = arg('take') === 'latest' || arg('take') === true ? (existsSync(all) ? readdirSync(all).sort().pop() : null) : String(arg('take'));
  takeDir = name && join(all, name);
  if (!takeDir || !existsSync(join(takeDir, 'take.json'))) { console.error(`No take ${name ?? ''} under ${all}`); process.exit(1); }
  take = JSON.parse(readFileSync(join(takeDir, 'take.json'), 'utf8'));
}
const srv = await serve();
async function open(mode) {
  const browser = await launch({ shots: mode === 'gpu' ? 'film' : true });
  try { return { ...await openDeck(browser, srv.url, id), close: browser.close }; } catch (e) { await browser.close(); throw e; }
}
let first = null;
try {
  first = await open(arg('capture') === 'shot' ? 'shot' : 'gpu');
  const { p, meta } = first;
  if (take && JSON.stringify(take.stops) !== JSON.stringify(meta.stops.map(s => s.t))) console.warn('The deck has changed since this take was recorded; presses may land on different poses.');
  const { duration } = await p.eval(t => window.__deck.film(t), take), fps = Number(arg('fps', meta.FPS)), frames = Math.round(duration * fps);
  const from = Number(arg('from', 0)), to = Math.min(frames, Number(arg('to', frames))), whole = from === 0 && to === frames;
  const out = String(arg('out', join(await outDir(id), `${id}${take ? `-take-${take.id}` : ''}${whole ? '' : `-f${from}-${to}`}.mp4`)));
  const silent = take?.voice && whole ? out.replace(/\.mp4$/, '-silent.mp4') : out;
  const t0 = Date.now();
  const r = await exportFilm({
    open: async mode => { const f = first; first = null; return f ?? open(mode); },   // the page already open serves the first try
    ffmpeg: FFMPEG, out: silent, W: meta.W, H: meta.H, fps, from, to, selector: '#stage', capture: arg('capture', 'auto'), quality: Number(arg('quality', 18)), small: !!arg('small'),
    crf: arg('crf', 16), preset: arg('preset', 'slow'), scale: Number(arg('scale', 1)),
    draw: `(n, reuse) => window.__deck.step(n * ${meta.FPS / fps}, reuse)`, reset: `() => { window.__deck.film(${JSON.stringify(take)}); }`,
    progress(done) { const el = (Date.now() - t0) / 1000; if (done % 30 === 0) process.stdout.write(`\r${done}/${to - from} frames  ${(el / done).toFixed(3)} s/frame  about ${Math.round((to - from - done) * el / done)} s left   `); },
  });
  if (silent !== out) {   // lay the recorded voice under the picture
    execFileSync(FFMPEG, ['-y', '-loglevel', 'error', '-i', silent, '-i', join(takeDir, take.voice), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out]);
  }
  if (r.errors.length) console.log(`\npage errors:\n  ${[...new Set(r.errors)].join('\n  ')}`);
  console.log(`\n${DESCRIBE[r.mode]}${r.why ? ` (${r.why})` : ''}`);
  console.log(`${out}: ${to - from} frames at ${fps} a second, ${((to - from) / fps).toFixed(1)} s of ${duration.toFixed(1)} s, rendered in ${((Date.now() - t0) / 1000).toFixed(0)} s (${r.drawn} drawn, ${r.reused} repeats)`);
} finally { await first?.close(); await srv.close(); }
