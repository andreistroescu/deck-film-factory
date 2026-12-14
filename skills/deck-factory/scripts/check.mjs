// The gates a deck passes before anyone presents it: node check.mjs [deck] [--budget 34]
//   loads       it comes up with no errors on the page
//   offline     it asks for nothing outside this machine (venue Wi-Fi is not part of the plan)
//   same pose   a rest pose looks the same whatever was shown before it (no state hiding outside time). A graphics
//               card may round a few edge pixels of very large type by a level or two between two drawings of the
//               same thing; that is not a difference, so a pose has changed only when enough pixels have moved enough
//   clicker     next alone walks every pose in order to the end, a burst of presses never skips one, back returns,
//               a reload comes back to the same pose
//   frame time  how long frames take while beats play on this machine; a beat whose slowest 5% of frames run over the
//               budget (ms; 34 is 30 frames a second) is a warning
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';
import { arg, deckId, launch, openDeck, serve, sleep } from './lib.mjs';

const id = deckId(), budget = Number(arg('budget', 34));
const srv = await serve(), browser = await launch();
const results = [];
const gate = (name, ok, detail = '', warn = false) => { results.push({ name, ok, warn }); console.log(`${ok ? 'pass' : warn ? 'WARN' : 'FAIL'}  ${name}${detail ? `: ${detail}` : ''}`); };
const hash = buf => createHash('sha1').update(buf).digest('hex');
// a screenshot as raw pixels (8-bit RGB or RGBA, not interlaced: what the browser hands over)
function pixels(png) {
  let o = 8, w = 0, h = 0, type = 0; const parts = [];
  while (o < png.length) {
    const len = png.readUInt32BE(o), kind = png.toString('latin1', o + 4, o + 8), data = png.subarray(o + 8, o + 8 + len);
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9]; if (data[8] !== 8 || data[12] !== 0 || (type !== 2 && type !== 6)) throw new Error('a screenshot in a PNG form this check does not read'); }
    else if (kind === 'IDAT') parts.push(data); else if (kind === 'IEND') break;
    o += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3, row = w * bpp, raw = inflateSync(Buffer.concat(parts)), out = Buffer.alloc(h * row);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], src = y * (row + 1) + 1, dst = y * row;
    for (let x = 0; x < row; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0, b = y ? out[dst + x - row] : 0, c = x >= bpp && y ? out[dst + x - row - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[dst + x] = v & 255;
    }
  }
  return { w, h, bpp, data: out };
}
// How many pixels of two screenshots are apart, or 0 when the two are the same picture. Measured on this kit's decks:
// a graphics card redrawing the same thing leaves a few dozen pixels off by a level or two of 255, while the faintest
// real fault seen (text a fraction of a pixel out of place) moves thousands of pixels by 4 to 12 levels. So a pixel
// counts from 4 levels up, and the picture has changed when over 50 such pixels have, or over 8 have by more than 24.
function apart(one, two) {
  const a = pixels(one), b = pixels(two);
  if (a.w !== b.w || a.h !== b.h) return Infinity;
  let soft = 0, hard = 0;   // the browser writes a screenshot with or without an alpha channel, so step each by its own
  for (let i = 0, j = 0; i < a.data.length; i += a.bpp, j += b.bpp) {
    const d = Math.max(Math.abs(a.data[i] - b.data[j]), Math.abs(a.data[i + 1] - b.data[j + 1]), Math.abs(a.data[i + 2] - b.data[j + 2]));
    if (d > 3) { soft++; if (d > 24) hard++; }
  }
  return soft > 50 || hard > 8 ? soft : 0;
}
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };
try {
  // ---- as the tools see it: every pose, twice, in two orders ----
  const { p, meta } = await openDeck(browser, srv.url, id);
  const n = meta.stops.length, pose = async i => { await p.eval(x => window.__deck.pose(x), i); return p.shot('png'); };
  const first = []; for (let i = 0; i < n; i++) first.push(await pose(i));
  const marks = first.map(hash), moved = new Map();   // then backwards, then leaping about: each pose must come out the same every time
  const again = async i => {
    const shot = await pose(i); if (hash(shot) === marks[i]) return;
    const px = apart(first[i], shot); if (px) moved.set(i, Math.max(px, moved.get(i) ?? 0));
  };
  for (let i = n - 1; i >= 0; i--) await again(i);
  for (const i of [...Array(n).keys()].sort((a, b) => (a * 7 + 3) % n - (b * 7 + 3) % n || a - b)) await again(i);
  gate('loads', p.errors.length === 0, [...new Set(p.errors)].join(' | '));
  const outside = [...new Set(p.requests.map(u => { try { return new URL(u); } catch { return null; } }).filter(u => u && /^https?:$/.test(u.protocol) && !['localhost', '127.0.0.1'].includes(u.hostname)).map(u => u.hostname))];
  gate('offline', outside.length === 0, outside.length ? `asks for ${outside.join(', ')}; bring those files into the deck folder` : '');
  gate('same pose', moved.size === 0, moved.size ? `these poses depend on what was shown before: ${[...moved].sort((a, b) => a[0] - b[0]).map(([i, px]) => `${i} (${px} pixels apart)`).join(', ')}` : `${n} poses, three orders`);
  const same = marks.flatMap((h, i) => (i && h === marks[i - 1] ? [i] : []));
  if (same.length) gate('every press shows something', false, `pose ${same.join(', ')} looks the same as the one before it`, true);
  await p.close();

  // ---- as the audience sees it: live, driven by the two keys a clicker has ----
  const live = await openDeck(browser, srv.url, id, { tool: false }), q = live.p;
  const state = () => q.eval(() => window.__deck.state());
  const atRest = async () => { await sleep(60); return q.waitFor(() => { const s = window.__deck.state(); return s.moving ? null : s; }, 60000); };
  const start = (await state()).target, order = [start];
  for (let i = start; i < n - 1; i++) { await q.key('PageDown'); order.push((await atRest()).target); }
  await q.key('PageDown'); await sleep(200);
  const end = await state(), walked = order.every((v, i) => v === start + i) && end.target === n - 1 && !end.moving;
  const stats = await q.eval(() => window.__deck.stats());
  const hashAtEnd = await q.eval(() => location.hash);
  await q.key('PageUp'); await atRest(); await sleep(300);   // the address follows on the next frame
  await q.eval(() => { window.__ready = false; });
  await q.reload(); await q.waitFor(() => window.__ready === true);
  const reload = (await state()).target === Math.max(n - 2, 0);
  await q.key('Home'); await atRest();
  for (let i = 0; i < 4; i++) await q.key('PageDown');
  const burst = (await atRest()).target;
  await q.key('PageDown'); await sleep(120); await q.key('PageUp');
  const back = (await atRest()).target;
  gate('clicker', walked && burst === 1 && back === 1 && reload && hashAtEnd === `#${n - 1}`,
    [!walked && `next alone did not walk every pose (${order.join(' ')}, ended at ${end.target})`, burst !== 1 && `four fast presses from the start landed on pose ${burst}, not 1`,
      back !== 1 && `back during a beat landed on pose ${back}, not 1`, !reload && 'a reload did not return to its pose', hashAtEnd !== `#${n - 1}` && 'the address does not follow the pose'].filter(Boolean).join('; ') || `${n - 1} presses`);
  // frame time: the gap between frames while each beat plays
  const beats = Object.entries(stats).map(([k, v]) => ({ i: Number(k), p95: pct(v.gaps, 0.95), draw: pct(v.draws, 0.95), n: v.gaps.length })).filter(b => b.n >= 5);
  const slow = beats.filter(b => b.p95 > budget).sort((a, b) => b.p95 - a.p95);
  const all = Object.values(stats).flatMap(v => v.gaps);
  gate('frame time', slow.length === 0, `on this machine a frame takes ${pct(all, 0.5).toFixed(0)} ms (median), 95% within ${pct(all, 0.95).toFixed(0)} ms, ${(100 * all.filter(g => g > 20).length / Math.max(all.length, 1)).toFixed(0)}% late for a 60 Hz screen`
    + (slow.length ? `; beats that drop below 30 a second: ${slow.slice(0, 5).map(b => `to pose ${b.i} (${meta.stops[b.i].label}) ${b.p95.toFixed(0)} ms, of which drawing ${b.draw.toFixed(0)} ms`).join('; ')}` : ''), true);
  if (q.errors.length) gate('live errors', false, [...new Set(q.errors)].join(' | '));
} finally { await browser.close(); await srv.close(); }
const failed = results.filter(r => !r.ok && !r.warn).length, warned = results.filter(r => !r.ok && r.warn).length;
console.log(failed ? `\n${failed} gate${failed > 1 ? 's' : ''} failed` : `\nAll gates passed${warned ? ` (${warned} warning${warned > 1 ? 's' : ''})` : ''}`);
process.exit(failed ? 1 : 0);
