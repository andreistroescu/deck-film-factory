// Optional: the dots look (inspired by Apple's 2013 "Intention" film). One field of dots lives for the whole film on a
// canvas behind the text. Every scene rearranges the same dots instead of bringing in new pictures: they trace
// outlines, heap up, fall, drift out of focus, send lines to one point, swell into a disc. The field also owns the
// ground, which is either light or dark and changes by a cut, a fade or a tilted sweep. Everything is worked out from
// the time alone, so any frame can be drawn on its own. How to direct it: references/variant-dots.md.
//
//   import { dotField, scatter, ring, heap, poly } from '/kit/dots.js';
//   const field = dotField({ W, H, count: 120, seed: 3, ground: 'light' });
//   field.to(0.2, ring(6, { x: W / 2, y: H / 2, R: 300, r: 5 }), { dur: 0.8 })     // where the dots are from 0.2 s on
//        .trace(0.6, poly(6, { x: W / 2, y: H / 2, R: 300 }), { dur: 1.2, out: 4 }) // an outline that draws itself
//        .ground(8.9, 'dark', { type: 'sweep' });
//   // in frame(t): field.draw(ctx, t);
import { clamp, lerp, inout, expo, random } from './film.js';

const TAU = Math.PI * 2;
const pick = (v, rnd) => (Array.isArray(v) ? lerp(v[0], v[1], rnd()) : v);

// ---- formations: where n dots go. Each returns a list of { x, y, r, a, z, d }; a field's other dots fade out. -----------
// r radius, a opacity, z how far out of focus (0 sharp, 1 a soft blob), d how many pixels it drifts while at rest.
// Sizes and blur can be a number or a [from, to] range drawn with the seed.
export function scatter(n, { x, y, w, h, r = [2, 6], a = 1, z = 0, d = 0, seed = 1 } = {}) {
  const rnd = random(seed); return Array.from({ length: n }, () => ({ x: x + (rnd() - 0.5) * w, y: y + (rnd() - 0.5) * h, r: pick(r, rnd), a: pick(a, rnd), z: pick(z, rnd), d }));
}
// a cloud that is dense in the middle and thins outwards: a burst, a swarm
export function cloud(n, { x, y, R, r = [1, 4], a = 1, z = 0, d = 0, seed = 1 } = {}) {
  const rnd = random(seed); return Array.from({ length: n }, () => { const th = rnd() * TAU, q = R * (rnd() + rnd() + rnd() - 1.5) / 1.5; return { x: x + Math.cos(th) * q * 1.6, y: y + Math.sin(th) * q, r: pick(r, rnd), a: pick(a, rnd), z: pick(z, rnd), d }; });
}
export function ring(n, { x, y, R, r = 5, turn = 0, a = 1 } = {}) {
  return Array.from({ length: n }, (_, i) => ({ x: x + Math.cos(turn + i / n * TAU) * R, y: y + Math.sin(turn + i / n * TAU) * R, r, a, z: 0, d: 0 }));
}
// a heap resting on a base line: the largest dots side by side in the middle of the bottom row, smaller ones in
// narrower rows on top of them
export function heap(n, { x, y, w, r = [5, 22], seed = 1 } = {}) {
  const rnd = random(seed), rs = Array.from({ length: n }, () => lerp(r[0], r[1], rnd() ** 2.2)).sort((p, q) => q - p), out = [];
  for (let i = 0, base = y, width = w; i < n; width *= 0.66) { let left = 0, right = 0, top = 0, k = 0;
    for (; i < n && (!k || left + right + 2 * rs[i] <= width); i++, k++) { const rad = rs[i], lift = rad * 0.5 * rnd(); top = Math.max(top, rad);
      if (!k) { out.push({ x, y: base - rad, r: rad, a: 1, z: 0, d: 0 }); left = right = rad; }
      else if (k % 2) { out.push({ x: x + right + rad * 0.9, y: base - rad - lift, r: rad, a: 1, z: 0, d: 0 }); right += rad * 1.8; }
      else { out.push({ x: x - left - rad * 0.9, y: base - rad - lift, r: rad, a: 1, z: 0, d: 0 }); left += rad * 1.8; } }
    base -= top * 1.35; }
  return out;
}
// every dot to one place; only the first stays visible (give it `r`)
export const gather = (n, { x, y, r = 8 } = {}) => Array.from({ length: n }, (_, i) => ({ x, y, r: i ? 0 : r, a: i ? 0 : 1, z: 0, d: 0 }));
// the corners of a regular outline, for trace(): poly(4) a square, poly(6) a hexagon, poly(64) a circle
export const poly = (sides, { x, y, R, turn = -Math.PI / 2 } = {}) => Array.from({ length: sides }, (_, i) => [x + Math.cos(turn + i / sides * TAU) * R, y + Math.sin(turn + i / sides * TAU) * R]);

export function dotField({ W, H, count = 120, seed = 1, ground = 'light', light = '217,217,217', dark = '34,34,34' } = {}) {
  const tone = { light, dark }, ink = g => (g === 'light' ? dark : light);
  const keys = [], grounds = [{ t: -1e9, to: ground, type: 'cut', dur: 0 }], traces = [], links = [], rays = [], ripples = [];
  let finals = null;
  const api = {
    // From second t the dots head for `form`: a list from the makers above, or a function (i, was) => state that
    // changes where each dot already is (a fall: i => ({ y: H + 80 })). `stagger` delays each dot by its number;
    // dur 0 places them at once.
    to(t, form, { dur = 0.8, ease = inout, stagger = 0 } = {}) { keys.push({ t, form, dur, ease, stagger: typeof stagger === 'function' ? stagger : i => i * stagger }); finals = null; return api; },
    // the ground becomes 'light' or 'dark': type 'cut', 'fade', or 'sweep' (a tilted edge crosses; dots change ink as it passes)
    ground(t, to, { type = 'cut', dur = type === 'cut' ? 0 : 0.6 } = {}) { grounds.push({ t, to, type, dur }); grounds.sort((a, b) => a.t - b.t); return api; },
    // an outline that draws itself through `pts` from t over `dur`, a dot riding its tip, and fades at `out`
    trace(t, pts, { dur = 1.2, out = Infinity, closed = true, w = 1.5, head = 4, a = 0.55 } = {}) {
      const p = closed ? [...pts, pts[0]] : pts, seg = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]));
      traces.push({ t, p, seg, total: seg.reduce((s, x) => s + x, 0), dur, out, w, head, a }); return api; },
    // a line between dots i and j, growing from i at `at` and leaving at `out`
    link(i, j, { at = 0, dur = 0.4, out = Infinity, w = 1.5, a = 0.8 } = {}) { links.push({ i, j, at, dur, out, w, a }); return api; },
    // a line from every visible dot to dot k: many into one
    rays(k, { at = 0, dur = 0.9, out = Infinity, w = 1, a = 0.3 } = {}) { rays.push({ k, at, dur, out, w, a }); return api; },
    // rings spreading from a place, or from dot `dot`: a touch
    ripple(t, { x, y, dot, R = 140, n = 2, dur = 1.1, w = 2 } = {}) { ripples.push({ t, x, y, dot, R, n, dur, w }); return api; },
    // an iris: dot `dot` opens until it covers the frame, and at t + dur the ground becomes `to` (the dot's own tone) and the dot is gone
    iris(t, dot, to, { dur = 0.6 } = {}) { const end = Math.round((t + dur) * 1e6) / 1e6; api.to(t, i => (i === dot ? { r: Math.hypot(W, H) } : {}), { dur, ease: x => x ** 3 }); api.to(end, i => (i === dot ? { r: 0, a: 0 } : {}), { dur: 0 }); return api.ground(end, to); },
    state, draw,
  };

  function resolve() {
    keys.sort((a, b) => a.t - b.t);
    let was = Array.from({ length: count }, () => ({ x: W / 2, y: H / 2, r: 0, a: 0, z: 0, d: 0 }));
    finals = keys.map(k => (was = was.map((s, i) => ({ ...s, ...(typeof k.form === 'function' ? k.form(i, s) : k.form[i] ?? { a: 0 }) }))));
  }
  // where every dot is at second t
  function state(t) {
    if (!finals) resolve();
    const now = Array.from({ length: count }, () => ({ x: W / 2, y: H / 2, r: 0, a: 0, z: 0, d: 0 }));
    keys.forEach((k, n) => { if (t < k.t) return; const to = finals[n];
      for (let i = 0; i < count; i++) { const q = t - k.t - k.stagger(i), p = k.dur > 0 ? k.ease(clamp(q / k.dur)) : q >= 0 ? 1 : 0; if (p <= 0) continue; const s = now[i], e = to[i];
        s.x = lerp(s.x, e.x, p); s.y = lerp(s.y, e.y, p); s.r = lerp(s.r, e.r, p); s.a = lerp(s.a, e.a, p); s.z = lerp(s.z, e.z, p); s.d = lerp(s.d, e.d, p); } });
    now.forEach((s, i) => { if (s.d) { s.x += Math.sin(t * 0.5 + i * 1.7) * s.d; s.y += Math.cos(t * 0.4 + i * 2.3) * s.d; } });
    return now;
  }

  const gone = (t, out) => 1 - clamp((t - out) / 0.4);
  function paint(g, t, dots, col) {
    const stroke = (a, w) => { g.strokeStyle = `rgba(${col},${a})`; g.lineWidth = w; };
    for (const tr of traces) { const p = inout(clamp((t - tr.t) / tr.dur)), o = gone(t, tr.out); if (p <= 0 || o <= 0) continue;
      let left = p * tr.total, hx = tr.p[0][0], hy = tr.p[0][1]; stroke(tr.a * o, tr.w); g.beginPath(); g.moveTo(hx, hy);
      for (let i = 0; i < tr.seg.length && left > 0; i++) { const q = Math.min(1, left / tr.seg[i]); hx = lerp(tr.p[i][0], tr.p[i + 1][0], q); hy = lerp(tr.p[i][1], tr.p[i + 1][1], q); g.lineTo(hx, hy); left -= tr.seg[i]; }
      g.stroke(); if (tr.head) { g.fillStyle = `rgba(${col},${o})`; g.beginPath(); g.arc(hx, hy, tr.head, 0, TAU); g.fill(); } }
    for (const r of rays) { const o = gone(t, r.out), e = dots[r.k]; if (t <= r.at || o <= 0) continue;
      dots.forEach((s, i) => { if (i === r.k || s.a < 0.02) return; const p = expo(clamp((t - r.at - (i % 40) * 0.012) / r.dur)); if (p <= 0) return;
        stroke(r.a * o * s.a, r.w); g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(lerp(s.x, e.x, p), lerp(s.y, e.y, p)); g.stroke(); }); }
    for (const l of links) { const p = expo(clamp((t - l.at) / l.dur)), o = gone(t, l.out); if (p <= 0 || o <= 0) continue; const s = dots[l.i], e = dots[l.j];
      stroke(l.a * o, l.w); g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(lerp(s.x, e.x, p), lerp(s.y, e.y, p)); g.stroke(); }
    for (const s of dots) { if (s.a < 0.01 || s.r < 0.05) continue;
      if (s.z < 0.03) { g.fillStyle = `rgba(${col},${s.a})`; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); continue; }
      const R = s.r * (1 + s.z * 1.6), a = s.a * (1 - 0.55 * s.z), grad = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, R);     // out of focus: larger, fainter, soft at the rim
      grad.addColorStop(0, `rgba(${col},${a})`); grad.addColorStop(Math.max(0, 1 - s.z * 0.8), `rgba(${col},${a})`); grad.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = grad; g.beginPath(); g.arc(s.x, s.y, R, 0, TAU); g.fill(); }
    for (const rp of ripples) { const x = rp.dot === undefined ? rp.x : dots[rp.dot].x, y = rp.dot === undefined ? rp.y : dots[rp.dot].y;
      for (let k = 0; k < rp.n; k++) { const q = (t - rp.t - k * 0.22) / rp.dur; if (q <= 0 || q >= 1) continue; stroke((1 - q) * 0.8, rp.w); g.beginPath(); g.arc(x, y, expo(q) * rp.R, 0, TAU); g.stroke(); } }
  }

  // Draw the whole frame: the ground, then lines, dots and rings in the ground's opposite ink.
  function draw(g, t) {
    const dots = state(t), n = grounds.findLastIndex(k => t >= k.t), k = grounds[n], from = grounds[n - 1]?.to ?? k.to, p = k.dur ? clamp((t - k.t) / k.dur) : 1;
    const full = (ground, col) => { g.fillStyle = `rgb(${ground})`; g.fillRect(0, 0, W, H); paint(g, t, dots, col); };
    if (p >= 1 || k.type === 'cut') return full(tone[k.to], ink(k.to));
    if (k.type === 'fade') { const mix = (a, b) => a.split(',').map((v, i) => Math.round(lerp(+v, +b.split(',')[i], p))).join(','); return full(mix(tone[from], tone[k.to]), mix(ink(from), ink(k.to))); }
    full(tone[from], ink(from));                                           // a sweep: the new ground comes up from the lower right under a tilted edge
    const e = inout(p), lean = H * 0.55, edge = lerp(W + lean, -lean, e);
    g.save(); g.beginPath(); g.moveTo(edge + lean, 0); g.lineTo(W + lean * 2, 0); g.lineTo(W + lean * 2, H); g.lineTo(edge - lean, H); g.closePath(); g.clip();
    full(tone[k.to], ink(k.to)); g.restore();
  }
  return api;
}
